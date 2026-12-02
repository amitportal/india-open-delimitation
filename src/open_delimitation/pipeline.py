"""End-to-end constitutional delimitation pipeline, release exporter, and independent verifier."""

from __future__ import annotations

from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sqlite3
import time
from typing import Any

import networkx as nx
from shapely import from_wkb, union_all
from shapely.geometry import mapping

from .datapack import S06_REF_GPKG, _clean_geom, _strip_gpkg_header, load_datapack
from .districts import solve_district_adjustments
from .ensemble import run_recom_pc_ensemble
from .exceptions import evaluate_state_esre
from .explain import build_boundary_explanations
from .firewall import (
    compile_level3_docket,
    derive_deterministic_seed,
    sha256_file,
    sha256_json,
    verify_clean_columns,
)
from .lulc import compute_edge_governance_cost
from .naming import name_constituencies
from .reservations import designate_tier
from .schemas import RuleBundle, load_rules
from .solver_ac import partition_district_acs
from .solver_pc import solve_nested_pcs


POLITICAL_REF_DIR = Path("/home/kamit/india_political_backend/data/geography/releases/political_20261022_v2")
STATE_CODE_TO_ECI_NAME = {
    "01": "Jammu And Kashmir",
    "02": "Himachal Pradesh",
    "03": "Punjab",
    "04": "Chandigarh",
    "05": "Uttarakhand",
    "06": "Haryana",
    "07": "Delhi",
    "08": "Rajasthan",
    "09": "Uttar Pradesh",
    "10": "Bihar",
    "11": "Sikkim",
    "12": "Arunachal Pradesh",
    "13": "Nagaland",
    "14": "Manipur",
    "15": "Mizoram",
    "16": "Tripura",
    "17": "Meghalaya",
    "18": "Assam",
    "19": "West Bengal",
    "20": "Jharkhand",
    "21": "Odisha",
    "22": "Chhattisgarh",
    "23": "Madhya Pradesh",
    "24": "Gujarat",
    "27": "Maharashtra",
    "28": "Andhra Pradesh",
    "29": "Karnataka",
    "30": "Goa",
    "31": "Lakshadweep",
    "32": "Kerala",
    "33": "Tamil Nadu",
    "34": "Puducherry",
    "35": "Andaman and Nicobar Islands",
    "36": "Telangana",
    "37": "Ladakh",
    "38": "The Dadra And Nagar Haveli And Daman And Diu",
}

STATE_CODE_TO_ABBREV = {
    "01": "JK",
    "02": "HP",
    "03": "PB",
    "04": "CH",
    "05": "UK",
    "06": "HR",
    "07": "DL",
    "08": "RJ",
    "09": "UP",
    "10": "BR",
    "11": "SK",
    "12": "AR",
    "13": "NL",
    "14": "MN",
    "15": "MZ",
    "16": "TR",
    "17": "ML",
    "18": "AS",
    "19": "WB",
    "20": "JH",
    "21": "OD",
    "22": "CG",
    "23": "MP",
    "24": "GJ",
    "27": "MH",
    "28": "AP",
    "29": "KA",
    "30": "GA",
    "31": "LD",
    "32": "KL",
    "33": "TN",
    "34": "PY",
    "35": "AN",
    "36": "TG",
    "37": "LA",
    "38": "DN",
}


def _load_eci_reference(state_code: str) -> tuple[list[tuple[str, Any]], list[tuple[str, Any]]]:
    """Load current ECI AC & PC geometries strictly for display comparison and toponym overlap."""
    ac_refs: list[tuple[str, Any]] = []
    pc_refs: list[tuple[str, Any]] = []
    state_ut = STATE_CODE_TO_ECI_NAME.get(str(state_code).zfill(2))

    # Prefer pan-India non-partisan ECI geometry reference (political_20261022_v2) for all 4 states
    ac_gpkg = POLITICAL_REF_DIR / "assembly" / "boundaries.gpkg"
    pc_gpkg = POLITICAL_REF_DIR / "parliamentary" / "boundaries.gpkg"
    if state_ut and ac_gpkg.exists() and pc_gpkg.exists():
        verify_clean_columns(["cons_code", "cons_name", "geom"], allow_sc_st=False)
        for gpkg_p, target in ((ac_gpkg, ac_refs), (pc_gpkg, pc_refs)):
            con = sqlite3.connect(f"file:{gpkg_p}?immutable=1", uri=True)
            for code, name, gblob in con.execute(
                "SELECT cons_code, cons_name, geom FROM boundaries WHERE state_ut = ? ORDER BY cons_code",
                (state_ut,),
            ):
                g = _clean_geom(from_wkb(_strip_gpkg_header(bytes(gblob))))
                if g is not None:
                    nm = str(name or "").strip()
                    if not nm or nm.lower() in ("null", "none", "data not available"):
                        continue
                    target.append((nm, g))
            con.close()
        if ac_refs and pc_refs:
            return ac_refs, pc_refs

    if state_code == "24" and S06_REF_GPKG.exists():
        con = sqlite3.connect(f"file:{S06_REF_GPKG}?immutable=1", uri=True)
        for tbl, target in (("assembly", ac_refs), ("parliamentary", pc_refs)):
            cols = [r[1] for r in con.execute(f"PRAGMA table_info({tbl})").fetchall()]
            verify_clean_columns(cols, allow_sc_st=False)
            for name, gblob in con.execute(f"SELECT index_name, geom FROM {tbl}"):
                g = _clean_geom(from_wkb(_strip_gpkg_header(bytes(gblob))))
                if g is not None:
                    target.append((str(name or ""), g))
        con.close()
    elif state_code == "02" and Path("runs/himachal-comparison.json").exists():
        from shapely.geometry import shape

        comp = json.loads(Path("runs/himachal-comparison.json").read_text(encoding="utf-8"))
        for f in comp.get("ac", {}).get("features", []):
            g = _clean_geom(shape(f["geometry"]))
            if g is not None:
                ac_refs.append((str(f["properties"].get("name", "")), g))
        for f in comp.get("pc", {}).get("features", []):
            g = _clean_geom(shape(f["geometry"]))
            if g is not None:
                pc_refs.append((str(f["properties"].get("name", "")), g))
    return ac_refs, pc_refs


def _simplify_geojson(features: list[dict[str, Any]], tol: float = 0.002) -> dict[str, Any]:
    from shapely.geometry import shape

    out = []
    for f in features:
        g = shape(f["geometry"]).simplify(tol, preserve_topology=True)
        out.append({"type": "Feature", "geometry": mapping(g), "properties": f["properties"]})
    return {"type": "FeatureCollection", "features": out}


def run_state_delimitation(
    datapack_dir: Path,
    state_rule_path: Path | str,
    out_dir: Path,
    *,
    level3_claims: list[dict[str, Any]] | None = None,
    recom_steps: int = 250,
) -> dict[str, Any]:
    """Execute the full 4-stage constitutional delimitation pipeline for one state."""
    t_start = time.time()
    out_dir.mkdir(parents=True, exist_ok=True)
    rules = load_rules(state_rule_path)

    atoms_full, atom_geoms, edges, district_metrics, dp_manifest = load_datapack(datapack_dir)

    # STRICT DATA FIREWALL: Split SC/ST counts out into a quarantined post-freeze lookup table
    # so Stages 1-3 boundary generation NEVER sees SC/ST numbers.
    post_freeze_demo: dict[str, tuple[int, int]] = {}
    atoms_blind: dict[str, dict[str, Any]] = {}
    for aid, row in atoms_full.items():
        post_freeze_demo[aid] = (int(row["sc_population"]), int(row["st_population"]))
        clean_row = {k: v for k, v in row.items() if k not in ("sc_population", "st_population")}
        atoms_blind[aid] = clean_row
    verify_clean_columns(
        next(iter(atoms_blind.values())).keys(),
        rules.level1["firewall"]["forbidden_column_patterns"],
        allow_sc_st=False,
    )

    # Apply Level-3 Anti-Astroturfing Firewall if local claims are supplied
    verified_facts, rejected_claims = compile_level3_docket(
        level3_claims or [],
        set(atoms_blind.keys()),
        frozenset(rules.level1["firewall"]["level3_anti_astroturfing"]["allowed_fact_types"]),
    )
    if verified_facts:
        facts_by_pair: dict[tuple[str, str], list[str]] = defaultdict(list)
        for vf in verified_facts:
            facts_by_pair[(vf.atom_a, vf.atom_b)].append(vf.fact_type)
        # Re-score only affected edges using the identical statewide Level-2 formula
        for e in edges:
            k = (str(e["u"]), str(e["v"])) if str(e["u"]) < str(e["v"]) else (str(e["v"]), str(e["u"]))
            if k in facts_by_pair:
                e["level3_fact_types"] = facts_by_pair[k]
                gov = compute_edge_governance_cost(atoms_blind[k[0]], atoms_blind[k[1]], e, rules)
                e["barrier_affinity"] = gov.barrier_affinity
                e["ac_cohesion"] = gov.ac_cohesion
                e["pc_cohesion"] = gov.pc_cohesion
                e["dominant_factor"] = gov.dominant_factor

    beacon = str(rules.level1["firewall"]["public_beacon_id"])
    seed = derive_deterministic_seed(dp_manifest["atoms_sha256"], rules.rule_hash, beacon, rules.state_code)

    # === STAGE 0: Anti-Pocket-District Micro-District Basin Coalescence & ESRE ===
    # For states with micro-districts < 25,000 pop (e.g. Arunachal's 27 subdivided districts),
    # coalesce <25k micro-districts into their lowest-barrier adjacent river-basin neighbor first
    # so ESRE evaluates genuine physical frontier basins rather than administrative micro-pockets.
    if rules.state_code not in ("24", "02", "33", "27"):
        d_pop_map = {str(d["district_code"]): int(d["population"]) for d in district_metrics}
        if any(p < 25_000 for p in d_pop_map.values()):
            dm_by_code = {str(d["district_code"]): dict(d) for d in district_metrics}
            d_adj_bar: dict[tuple[str, str], list[float]] = defaultdict(list)
            for e in edges:
                du = str(atoms_blind[str(e["u"])]["district_code"])
                dv = str(atoms_blind[str(e["v"])]["district_code"])
                if du != dv:
                    k = (du, dv) if du < dv else (dv, du)
                    d_adj_bar[k].append(float(e.get("barrier_affinity", 0.3)))
            merge_into: dict[str, str] = {}

            def resolve_d(code: str) -> str:
                while code in merge_into:
                    code = merge_into[code]
                return code

            while True:
                active = {resolve_d(c) for c in dm_by_code}
                tiny = sorted([c for c in active if dm_by_code[c]["population"] < 25_000], key=lambda c: (dm_by_code[c]["population"], c))
                if not tiny or len(active) <= 2:
                    break
                src = tiny[0]
                nbrs: dict[str, list[float]] = defaultdict(list)
                for (u_d, v_d), bars in d_adj_bar.items():
                    ru, rv = resolve_d(u_d), resolve_d(v_d)
                    if ru == src and rv != src:
                        nbrs[rv].extend(bars)
                    elif rv == src and ru != src:
                        nbrs[ru].extend(bars)
                if not nbrs:
                    break
                dst = min(nbrs.keys(), key=lambda nb: (sum(nbrs[nb]) / len(nbrs[nb]), dm_by_code[nb]["population"], nb))
                # Merge src into dst
                merge_into[src] = dst
                a_src, a_dst = float(dm_by_code[src]["area_km2"]), float(dm_by_code[dst]["area_km2"])
                tot_a = max(0.01, a_src + a_dst)
                dm_by_code[dst]["population"] += dm_by_code[src]["population"]
                dm_by_code[dst]["area_km2"] = round(tot_a, 2)
                dm_by_code[dst]["density_per_km2"] = round(dm_by_code[dst]["population"] / tot_a, 2)
                dm_by_code[dst]["frontier_lulc_share"] = round(
                    (dm_by_code[src]["frontier_lulc_share"] * a_src + dm_by_code[dst]["frontier_lulc_share"] * a_dst) / tot_a, 4
                )
                dm_by_code[dst]["worst_season_travel_minutes"] = round(
                    max(dm_by_code[src]["worst_season_travel_minutes"], dm_by_code[dst]["worst_season_travel_minutes"]), 1
                )
                dm_by_code[dst]["boundary_barrier_share"] = round(
                    max(dm_by_code[src]["boundary_barrier_share"], dm_by_code[dst]["boundary_barrier_share"]), 4
                )
                dm_by_code[dst]["all_weather_corridors"] = min(
                    dm_by_code[src]["all_weather_corridors"], dm_by_code[dst]["all_weather_corridors"]
                )
                dm_by_code[dst]["district_name"] = f"{dm_by_code[dst]['district_name']}–{dm_by_code[src]['district_name']}"
            if merge_into:
                for aid, a in atoms_blind.items():
                    rc = resolve_d(str(a["district_code"]))
                    a["district_code"] = rc
                    a["district_name"] = dm_by_code[rc]["district_name"]
                district_metrics = [dm_by_code[c] for c in sorted({resolve_d(k) for k in dm_by_code})]

    tot_pop_all = sum(int(a["population"]) for a in atoms_blind.values())
    esre_reports = evaluate_state_esre(district_metrics, rules, state_total_pop=tot_pop_all)
    esre_districts = {r.region_id for r in esre_reports if r.certified}
    # Cap ESRE seats in small Himalayan states to at most 2 highest-isolation basins (preventing wholesale non-parity)
    if rules.state_code not in ("24", "02", "33", "27") and len(esre_districts) > 2:
        from dataclasses import replace as dc_replace

        ranked_esre = sorted(
            [r for r in esre_reports if r.certified],
            key=lambda r: (-r.worst_season_travel_minutes, r.density_per_km2, r.region_id),
        )
        keep_ids = {r.region_id for r in ranked_esre[:2]}
        updated_esre = []
        for r in esre_reports:
            if r.certified and r.region_id not in keep_ids:
                updated_esre.append(
                    dc_replace(
                        r,
                        certified=False,
                        assigned_seats=0,
                        explanation=r.explanation + " Merged into regional parity cluster (top-2 frontier ESRE basin cap for small states).",
                    )
                )
            else:
                updated_esre.append(r)
        esre_reports = updated_esre
        esre_districts = keep_ids

    # Coalesce remaining sub-quota non-ESRE districts (< 0.72 * ac_target) whole into contiguous regional
    # district clusters BEFORE Stage 1 so every cluster satisfies integer-AC parity without violating min_area_iou.
    if rules.state_code not in ("24", "02", "33", "27"):
        tot_pop_s0 = sum(int(a["population"]) for a in atoms_blind.values())
        ac_thresh = int((0.88 if tot_pop_s0 < 2_500_000 else 0.72) * rules.ac_target)
        non_esre_pop_tot = sum(int(a["population"]) for a in atoms_blind.values() if str(a["district_code"]) not in esre_districts)
        max_non_esre_seats = max(1, int(round(non_esre_pop_tot / float(rules.ac_target))))
        d_pops: dict[str, int] = defaultdict(int)
        d_names: dict[str, str] = {}
        for a in atoms_blind.values():
            dc = str(a["district_code"])
            d_pops[dc] += int(a["population"])
            d_names[dc] = str(a["district_name"])
        while True:
            non_esre_ds = [d for d in sorted(d_pops.keys()) if d not in esre_districts]
            small_ds = [d for d in non_esre_ds if d_pops[d] < ac_thresh]
            if (not small_ds and len(non_esre_ds) <= max_non_esre_seats) or len(non_esre_ds) <= 1:
                break
            src = min(non_esre_ds, key=lambda d: (d_pops[d], d))
            nbr_coh: dict[str, float] = defaultdict(float)
            for e in edges:
                du = str(atoms_blind[str(e["u"])]["district_code"])
                dv = str(atoms_blind[str(e["v"])]["district_code"])
                w_e = 1.0 if tot_pop_s0 < 2_500_000 else (float(e.get("ac_cohesion", 1.0)) - 2.0 * float(e.get("barrier_affinity", 0.0)) + 2.0)
                if du == src and dv != src and dv not in esre_districts:
                    nbr_coh[dv] += w_e
                elif dv == src and du != src and du not in esre_districts:
                    nbr_coh[du] += w_e
            if not nbr_coh:
                break
            dst = max(nbr_coh.keys(), key=lambda nb: (nbr_coh[nb], -d_pops[nb], nb))
            new_name = f"{d_names[dst]} + {d_names[src]}" if len(d_names[dst]) < 36 else f"{d_names[dst]} Cluster"
            for a in atoms_blind.values():
                if str(a["district_code"]) == src:
                    a["district_code"] = dst
                    a["district_name"] = new_name
                elif str(a["district_code"]) == dst:
                    a["district_name"] = new_name
            d_pops[dst] += d_pops.pop(src)
            d_names[dst] = new_name
            d_names.pop(src, None)

    # === STAGE 1: Overlap-Constrained District Boundary Adjustment & Integer-AC Allocation ===
    t1 = time.time()
    try:
        dist_plan = solve_district_adjustments(atoms_blind, edges, rules, esre_districts)
    except ValueError:
        if tot_pop_all >= 2_500_000:
            raise
        # For small states/UTs (< 2.5M) where post-Stage-0 clusters sit at half-integer seat multiples
        # or single-subdistrict enclaves (e.g. Sikkim 283k+283k, DNHDD 243k+344k), deterministically
        # coalesce the highest-cohesion non-ESRE district pair whole until Stage 1 is strictly feasible.
        dist_plan = None
        while dist_plan is None:
            d_pops_r: dict[str, int] = defaultdict(int)
            d_names_r: dict[str, str] = {}
            for a in atoms_blind.values():
                dc = str(a["district_code"])
                d_pops_r[dc] += int(a["population"])
                d_names_r[dc] = str(a["district_name"])
            ne_ds = sorted(d for d in d_pops_r if d not in esre_districts)
            if len(ne_ds) <= 1:
                raise
            # Pick the pair of adjacent non-ESRE clusters with smallest combined or most fractional pop
            pair_w: dict[tuple[str, str], float] = defaultdict(float)
            for e in edges:
                du = str(atoms_blind[str(e["u"])]["district_code"])
                dv = str(atoms_blind[str(e["v"])]["district_code"])
                if du != dv and du not in esre_districts and dv not in esre_districts:
                    k = (du, dv) if du < dv else (dv, du)
                    pair_w[k] += 1.0
            if not pair_w:
                raise
            best_pair = max(pair_w.keys(), key=lambda p: (pair_w[p], -(d_pops_r[p[0]] + d_pops_r[p[1]]), p))
            dst, src = (best_pair[0], best_pair[1]) if d_pops_r[best_pair[0]] >= d_pops_r[best_pair[1]] else (best_pair[1], best_pair[0])
            new_name = f"{d_names_r[dst]} + {d_names_r[src]}" if len(d_names_r[dst]) < 36 else f"{d_names_r[dst]} Cluster"
            for a in atoms_blind.values():
                if str(a["district_code"]) == src:
                    a["district_code"] = dst
                    a["district_name"] = new_name
                elif str(a["district_code"]) == dst:
                    a["district_name"] = new_name
            try:
                dist_plan = solve_district_adjustments(atoms_blind, edges, rules, esre_districts)
            except ValueError:
                dist_plan = None
    t_stage1 = round(time.time() - t1, 2)

    # === STAGE 2: Multi-Scale Assembly Constituency (AC) Partitioning (Parallel across Districts) ===
    t2 = time.time()
    ac_quota = dist_plan.state_non_esre_ac_quota
    tol = rules.max_deviation_bps / 10_000.0
    ac_low = int(ac_quota * (1.0 - tol))
    ac_high = int(ac_quota * (1.0 + tol))

    atoms_by_prop_dist: dict[str, dict[str, dict[str, Any]]] = defaultdict(dict)
    for aid, d_code in dist_plan.atom_to_district.items():
        atoms_by_prop_dist[d_code][aid] = atoms_blind[aid]

    edges_by_prop_dist: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for e in edges:
        du = dist_plan.atom_to_district[str(e["u"])]
        dv = dist_plan.atom_to_district[str(e["v"])]
        if du == dv:
            edges_by_prop_dist[du].append(e)

    def _solve_one_district(d_code: str):
        d_seed = derive_deterministic_seed(dp_manifest["atoms_sha256"], rules.rule_hash, beacon, f"dist:{d_code}")
        return partition_district_acs(
            district_code=d_code,
            district_atoms=atoms_by_prop_dist[d_code],
            district_edges=edges_by_prop_dist[d_code],
            k_seats=dist_plan.district_seats[d_code],
            target_pop=ac_quota,
            low_pop=ac_low,
            high_pop=ac_high,
            rules=rules,
            seed=d_seed,
            is_esre=(d_code in esre_districts),
        )

    dist_codes_sorted = sorted(dist_plan.district_seats.keys())
    s2_workers = 6 if len(atoms_blind) > 70_000 else (8 if len(atoms_blind) > 45_000 else min(12, len(dist_codes_sorted)))
    with ThreadPoolExecutor(max_workers=max(1, min(s2_workers, len(dist_codes_sorted)))) as pool:
        ac_solutions = list(pool.map(_solve_one_district, dist_codes_sorted))
    t_stage2 = round(time.time() - t2, 2)

    # Assemble raw AC records and dissolve geometries
    dist_name_map = {r["district_code"]: r["district_name"] for r in dist_plan.district_reports}
    raw_ac_records: list[dict[str, Any]] = []
    raw_ac_geoms: dict[str, Any] = {}
    for sol in ac_solutions:
        d_code = sol.district_code
        d_name = dist_name_map[d_code]
        is_esre = d_code in esre_districts
        for idx_s, atom_list in enumerate(sol.seats, start=1):
            raw_id = f"RAW-AC-{d_code}-{idx_s:02d}"
            geom = union_all([atom_geoms[a] for a in atom_list])
            raw_ac_geoms[raw_id] = geom
            pt = geom.representative_point()
            pop = sum(int(atoms_blind[a]["population"]) for a in atom_list)
            area_km2 = sum(float(atoms_blind[a]["area_km2"]) for a in atom_list)
            cx_m = sum(float(atoms_blind[a]["x_m"]) for a in atom_list) / len(atom_list)
            cy_m = sum(float(atoms_blind[a]["y_m"]) for a in atom_list) / len(atom_list)
            dev_pct = 0.0 if is_esre else round(((pop - ac_quota) / ac_quota) * 100.0, 2)
            # Dominant macro-LULC across this AC
            lulc_keys = ("habitation", "agrarian", "pastoral", "forest", "hydro", "frontier")
            lulc_avg = {
                k: round(
                    sum(float(atoms_blind[a][f"lulc_l1_{k}"]) * float(atoms_blind[a]["area_km2"]) for a in atom_list)
                    / max(0.01, area_km2),
                    3,
                )
                for k in lulc_keys
            }
            raw_ac_records.append(
                {
                    "raw_id": raw_id,
                    "district_code": d_code,
                    "district_name": d_name,
                    "is_esre": is_esre,
                    "atom_ids": atom_list,
                    "atom_count": len(atom_list),
                    "population": pop,
                    "deviation_pct": dev_pct,
                    "area_km2": round(area_km2, 2),
                    "centroid_lon": round(pt.x, 5),
                    "centroid_lat": round(pt.y, 5),
                    "x_m": round(cx_m, 1),
                    "y_m": round(cy_m, 1),
                    "morton": min(int(atoms_blind[a]["morton"]) for a in atom_list),
                    "lulc_profile": lulc_avg,
                }
            )

    # Deterministic Toponymic Naming for ACs
    eci_ac_refs, eci_pc_refs = _load_eci_reference(rules.state_code)
    state_abbrev = STATE_CODE_TO_ABBREV.get(str(rules.state_code).zfill(2), f"S{rules.state_code}")
    named_acs = name_constituencies(
        raw_ac_records,
        raw_ac_geoms,
        atoms_blind,
        tier="ac",
        state_abbrev=state_abbrev,
        eci_reference=eci_ac_refs,
    )
    ac_geom_by_id = {ac["id"]: raw_ac_geoms[ac["raw_id"]] for ac in named_acs}
    ac_by_id = {ac["id"]: ac for ac in named_acs}
    atom_to_ac = {a: ac["id"] for ac in named_acs for a in ac["atom_ids"]}

    # Build AC Quotient Graph with aggregated Seventh-Schedule PC cohesion weights
    ac_edge_acc: dict[tuple[str, str], dict[str, float]] = defaultdict(
        lambda: {"shared_m": 0.0, "pc_cohesion": 0.0, "barrier_weighted": 0.0}
    )
    for e in edges:
        au, av = atom_to_ac[str(e["u"])], atom_to_ac[str(e["v"])]
        if au != av:
            k = (au, av) if au < av else (av, au)
            sm = float(e.get("shared_m", 100.0))
            ac_edge_acc[k]["shared_m"] += sm
            ac_edge_acc[k]["pc_cohesion"] += float(e.get("pc_cohesion", 1.0))
            ac_edge_acc[k]["barrier_weighted"] += float(e.get("barrier_affinity", 0.0)) * sm
    ac_edges = [
        {
            "u": u,
            "v": v,
            "shared_m": round(vdict["shared_m"], 1),
            "pc_cohesion": round(vdict["pc_cohesion"], 3),
            "barrier_affinity": round(vdict["barrier_weighted"] / max(1.0, vdict["shared_m"]), 4),
        }
        for (u, v), vdict in sorted(ac_edge_acc.items())
    ]

    # === STAGE 3: Exact Statewide Nested PC Partitioning ===
    t3 = time.time()
    pc_plan = solve_nested_pcs(ac_by_id, ac_edges, rules, seed=seed ^ 0xABCDEF)
    t_stage3 = round(time.time() - t3, 2)

    raw_pc_records: list[dict[str, Any]] = []
    raw_pc_geoms: dict[str, Any] = {}
    for idx_p, ac_id_list in enumerate(pc_plan.pcs, start=1):
        raw_pid = f"RAW-PC-{idx_p:02d}"
        geom = union_all([ac_geom_by_id[aid] for aid in ac_id_list])
        raw_pc_geoms[raw_pid] = geom
        pt = geom.representative_point()
        all_a = [a for aid in ac_id_list for a in ac_by_id[aid]["atom_ids"]]
        pop = sum(int(ac_by_id[aid]["population"]) for aid in ac_id_list)
        area_km2 = sum(float(ac_by_id[aid]["area_km2"]) for aid in ac_id_list)
        dev_pct = round(((pop - pc_plan.pc_quota) / pc_plan.pc_quota) * 100.0, 2)
        d_names = sorted({ac_by_id[aid]["district_name"] for aid in ac_id_list})
        raw_pc_records.append(
            {
                "raw_id": raw_pid,
                "ac_ids": ac_id_list,
                "ac_count": len(ac_id_list),
                "atom_ids": all_a,
                "district_name": d_names[0],
                "districts": d_names,
                "population": pop,
                "deviation_pct": dev_pct,
                "area_km2": round(area_km2, 2),
                "centroid_lon": round(pt.x, 5),
                "centroid_lat": round(pt.y, 5),
                "morton": min(int(ac_by_id[aid]["morton"]) for aid in ac_id_list),
            }
        )

    named_pcs = name_constituencies(
        raw_pc_records,
        raw_pc_geoms,
        atoms_blind,
        tier="pc",
        state_abbrev=state_abbrev,
        eci_reference=eci_pc_refs,
    )
    pc_geom_by_id = {pc["id"]: raw_pc_geoms[pc["raw_id"]] for pc in named_pcs}
    ac_to_pc = {aid: pc["id"] for pc in named_pcs for aid in pc["ac_ids"]}
    pc_name_by_id = {pc["id"]: pc["name"] for pc in named_pcs}
    for ac in named_acs:
        ac["pc_id"] = ac_to_pc[ac["id"]]
        ac["pc_name"] = pc_name_by_id[ac["pc_id"]]

    # === FREEZE ASSIGNMENTS BEFORE UNLOCKING SC/ST DATA ===
    assignments = {
        a: {
            "district": dist_plan.atom_to_district[a],
            "ac": atom_to_ac[a],
            "pc": ac_to_pc[atom_to_ac[a]],
        }
        for a in sorted(atoms_blind.keys())
    }
    frozen_sha256 = sha256_json(assignments)

    # === STAGE 4a: Post-Freeze Statutory Designation (ST, Dispersed SC, Women's Rotation) ===
    for ac in named_acs:
        ac["sc_population"] = sum(post_freeze_demo[a][0] for a in ac["atom_ids"])
        ac["st_population"] = sum(post_freeze_demo[a][1] for a in ac["atom_ids"])
    for pc in named_pcs:
        pc["sc_population"] = sum(ac_by_id[aid]["sc_population"] for aid in pc["ac_ids"])
        pc["st_population"] = sum(ac_by_id[aid]["st_population"] for aid in pc["ac_ids"])

    # Build PC adjacency for SC geographic dispersal
    pc_adj: dict[str, set[str]] = defaultdict(set)
    for e in ac_edges:
        pu, pv = ac_to_pc[e["u"]], ac_to_pc[e["v"]]
        if pu != pv:
            pc_adj[pu].add(pv)
            pc_adj[pv].add(pu)

    res_ac = designate_tier(named_acs, tier="ac", frozen_assignments_sha256=frozen_sha256, rules=rules)
    res_pc = designate_tier(named_pcs, tier="pc", frozen_assignments_sha256=frozen_sha256, rules=rules, adjacency=pc_adj)

    res_ac_map = {r["id"]: r for r in res_ac["seats"]}
    res_pc_map = {r["id"]: r for r in res_pc["seats"]}

    # === STAGE 4b: ReCom Neutral Ensemble Audit ===
    t4 = time.time()
    ensemble_report = run_recom_pc_ensemble(
        ac_by_id,
        ac_edges,
        [pc["ac_ids"] for pc in named_pcs],
        pc_plan.pc_quota,
        rules.max_deviation_bps,
        seed=seed,
        steps=recom_steps,
    )
    t_stage4 = round(time.time() - t4, 2)

    # === STAGE 5: Counterfactual Boundary Attribution & Explanations ===
    boundary_features, seat_summaries = build_boundary_explanations(
        named_acs, atoms_blind, atom_geoms, edges, ac_quota, rules
    )

    # Dissolve Current LGD & Proposed Adjusted Districts
    orig_dist_geoms = {}
    prop_dist_geoms = {}
    for d in dist_codes_sorted:
        o_atoms = [a for a, row in atoms_blind.items() if str(row["district_code"]) == d]
        p_atoms = [a for a, pd in dist_plan.atom_to_district.items() if pd == d]
        orig_dist_geoms[d] = union_all([atom_geoms[a] for a in o_atoms])
        prop_dist_geoms[d] = union_all([atom_geoms[a] for a in p_atoms])

    # Export GeoJSONs (clean, simplified lightly for fast interactive rendering)
    dist_rep_by_code = {r["district_code"]: r for r in dist_plan.district_reports}
    cur_dist_feats = [
        {
            "type": "Feature",
            "geometry": mapping(orig_dist_geoms[d].simplify(0.002, preserve_topology=True)),
            "properties": {
                "district_code": d,
                "name": dist_rep_by_code[d]["district_name"],
                "population": dist_rep_by_code[d]["original_population"],
                "area_km2": dist_rep_by_code[d]["original_area_km2"],
            },
        }
        for d in dist_codes_sorted
    ]
    prop_dist_feats = [
        {
            "type": "Feature",
            "geometry": mapping(prop_dist_geoms[d].simplify(0.002, preserve_topology=True)),
            "properties": dist_rep_by_code[d],
        }
        for d in dist_codes_sorted
    ]
    ac_feats = [
        {
            "type": "Feature",
            "geometry": mapping(ac_geom_by_id[ac["id"]].simplify(0.0015, preserve_topology=True)),
            "properties": {
                "id": ac["id"],
                "serial": ac["serial"],
                "name": ac["name"],
                "display_name": ac["display_name"],
                "district_code": ac["district_code"],
                "district_name": ac["district_name"],
                "pc_id": ac["pc_id"],
                "pc_name": ac["pc_name"],
                "is_esre": ac["is_esre"],
                "population": ac["population"],
                "deviation_pct": ac["deviation_pct"],
                "area_km2": ac["area_km2"],
                "atom_count": ac["atom_count"],
                "category": res_ac_map[ac["id"]]["category"],
                "women_reserved": res_ac_map[ac["id"]]["women_reserved"],
                "designation_label": res_ac_map[ac["id"]]["designation_label"],
                "sc_share_pct": res_ac_map[ac["id"]]["sc_share_pct"],
                "st_share_pct": res_ac_map[ac["id"]]["st_share_pct"],
                "lulc_profile": ac["lulc_profile"],
                "explanation": seat_summaries[ac["id"]],
            },
        }
        for ac in named_acs
    ]
    pc_feats = [
        {
            "type": "Feature",
            "geometry": mapping(pc_geom_by_id[pc["id"]].simplify(0.002, preserve_topology=True)),
            "properties": {
                "id": pc["id"],
                "serial": pc["serial"],
                "name": pc["name"],
                "display_name": pc["display_name"],
                "ac_count": pc["ac_count"],
                "ac_ids": pc["ac_ids"],
                "districts": pc["districts"],
                "population": pc["population"],
                "deviation_pct": pc["deviation_pct"],
                "area_km2": pc["area_km2"],
                "category": res_pc_map[pc["id"]]["category"],
                "women_reserved": res_pc_map[pc["id"]]["women_reserved"],
                "designation_label": res_pc_map[pc["id"]]["designation_label"],
                "sc_share_pct": res_pc_map[pc["id"]]["sc_share_pct"],
                "st_share_pct": res_pc_map[pc["id"]]["st_share_pct"],
                "explanation": (
                    f"{pc['name']} Parliament seat unites {pc['ac_count']} contiguous whole Assembly seats "
                    f"({pc['population']:,} residents, {pc['deviation_pct']:+.2f}% from state PC mean) across "
                    + ", ".join(pc["districts"])
                    + "."
                ),
            },
        }
        for pc in named_pcs
    ]

    # Write release artifacts
    (out_dir / "current_districts.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": cur_dist_feats}, separators=(",", ":")), encoding="utf-8"
    )
    (out_dir / "districts.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": prop_dist_feats}, separators=(",", ":")), encoding="utf-8"
    )
    (out_dir / "assembly.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": ac_feats}, separators=(",", ":")), encoding="utf-8"
    )
    (out_dir / "parliament.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": pc_feats}, separators=(",", ":")), encoding="utf-8"
    )
    (out_dir / "boundary_explanations.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": boundary_features}, separators=(",", ":")),
        encoding="utf-8",
    )
    (out_dir / "assignments.json").write_text(json.dumps(assignments, sort_keys=True, separators=(",", ":")), encoding="utf-8")
    (out_dir / "esre_audit.json").write_text(
        json.dumps([r.to_dict() for r in esre_reports], indent=2) + "\n", encoding="utf-8"
    )
    (out_dir / "district_report.json").write_text(
        json.dumps(
            {
                "solver_status": dist_plan.solver_status,
                "districts_total": len(dist_plan.district_reports),
                "districts_modified": dist_plan.districts_modified,
                "transferred_atoms": dist_plan.transferred_atoms,
                "transferred_population": dist_plan.transferred_population,
                "mean_area_iou": dist_plan.mean_area_iou,
                "min_area_iou": dist_plan.min_area_iou,
                "districts": dist_plan.district_reports,
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    (out_dir / "reservations.json").write_text(
        json.dumps({"assembly": res_ac, "parliament": res_pc}, indent=2) + "\n", encoding="utf-8"
    )
    (out_dir / "ensemble_audit.json").write_text(json.dumps(ensemble_report, indent=2) + "\n", encoding="utf-8")
    (out_dir / "level3_docket.json").write_text(
        json.dumps(
            {
                "verified_facts": [v.to_dict() for v in verified_facts],
                "rejected_claims": [r.to_dict() for r in rejected_claims],
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    # Also export ECI comparison GeoJSONs for browser swipe viewer
    if eci_ac_refs:
        eci_ac_fc = {
            "type": "FeatureCollection",
            "features": [
                {
                    "type": "Feature",
                    "geometry": mapping(g.simplify(0.002, preserve_topology=True)),
                    "properties": {"name": nm},
                }
                for nm, g in eci_ac_refs
            ],
        }
        (out_dir / "current_assembly.geojson").write_text(json.dumps(eci_ac_fc, separators=(",", ":")), encoding="utf-8")
    if eci_pc_refs:
        eci_pc_fc = {
            "type": "FeatureCollection",
            "features": [
                {
                    "type": "Feature",
                    "geometry": mapping(g.simplify(0.002, preserve_topology=True)),
                    "properties": {"name": nm},
                }
                for nm, g in eci_pc_refs
            ],
        }
        (out_dir / "current_parliament.geojson").write_text(json.dumps(eci_pc_fc, separators=(",", ":")), encoding="utf-8")

    # Summary report
    non_esre_acs = [ac for ac in named_acs if not ac["is_esre"]]
    max_ac_dev = max(abs(ac["deviation_pct"]) for ac in non_esre_acs) if non_esre_acs else 0.0
    total_gp_splits = sum(s.gp_splits for s in ac_solutions)
    total_sub_splits = sum(s.subdistrict_splits for s in ac_solutions)

    report = {
        "state_code": rules.state_code,
        "state_name": rules.state_name,
        "rule_hash": rules.rule_hash,
        "datapack_manifest": dp_manifest,
        "frozen_assignments_sha256": frozen_sha256,
        "population": dp_manifest["total_population"],
        "sc_population": dp_manifest["total_sc"],
        "st_population": dp_manifest["total_st"],
        "atom_count": dp_manifest["atom_count"],
        "district_count": len(dist_codes_sorted),
        "districts_modified": dist_plan.districts_modified,
        "mean_district_area_iou": dist_plan.mean_area_iou,
        "min_district_area_iou": dist_plan.min_area_iou,
        "transferred_population": dist_plan.transferred_population,
        "esre_certified_districts": sorted(esre_districts),
        "assembly_seats": len(named_acs),
        "non_esre_ac_quota": round(ac_quota, 1),
        "max_non_esre_ac_deviation_pct": round(max_ac_dev, 2),
        "gp_splits": total_gp_splits,
        "subdistrict_splits": total_sub_splits,
        "parliament_seats": len(named_pcs),
        "pc_quota": round(pc_plan.pc_quota, 1),
        "max_pc_deviation_pct": pc_plan.max_dev_pct,
        "pc_district_splits": pc_plan.district_splits,
        "pc_solver_method": pc_plan.solver_method,
        "reservations_summary": {
            "ac_sc": res_ac["sc_seats"],
            "ac_st": res_ac["st_seats"],
            "ac_women": res_ac["women_reserved_seats"],
            "pc_sc": res_pc["sc_seats"],
            "pc_st": res_pc["st_seats"],
            "pc_women": res_pc["women_reserved_seats"],
            "pc_adjacent_sc_pairs": res_pc["adjacent_sc_pairs"],
        },
        "boundary_explanations_count": len(boundary_features),
        "ensemble_certified_neutral": ensemble_report["certified_neutral"],
        "citizen_rules": rules.citizen_rule_cards(),
        "timings_seconds": {
            "stage1_districts": t_stage1,
            "stage2_assembly": t_stage2,
            "stage3_parliament": t_stage3,
            "stage4_ensemble": t_stage4,
            "total": round(time.time() - t_start, 2),
        },
        "artifact_sha256": {
            fname: sha256_file(out_dir / fname)
            for fname in (
                "districts.geojson",
                "assembly.geojson",
                "parliament.geojson",
                "boundary_explanations.geojson",
                "assignments.json",
                "reservations.json",
                "esre_audit.json",
            )
        },
    }
    (out_dir / "report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report


def _round_coords(obj: Any, digits: int = 5) -> Any:
    if isinstance(obj, float):
        return round(obj, digits)
    if isinstance(obj, list):
        return [_round_coords(x, digits) for x in obj]
    if isinstance(obj, tuple):
        return [_round_coords(x, digits) for x in obj]
    return obj


def _compact_geojson(fc: dict[str, Any], *, poly_tol: float = 0.0018, line_tol: float = 0.0015, digits: int = 5) -> dict[str, Any]:
    """Simplify gently and round coordinates to 5 decimal places (~1.1 m) for fast web & Vercel delivery."""
    from shapely.geometry import shape

    out_feats = []
    for f in fc.get("features", []):
        g = _clean_geom(shape(f["geometry"])) if f.get("geometry") else None
        if g is None:
            geom_out = f["geometry"]
        else:
            is_line = g.geom_type in ("LineString", "MultiLineString")
            g_simp = g.simplify(line_tol if is_line else poly_tol, preserve_topology=not is_line)
            if g_simp.is_empty:
                g_simp = g
            gm = mapping(g_simp)
            geom_out = {"type": gm["type"], "coordinates": _round_coords(gm["coordinates"], digits)}
        out_feats.append({"type": "Feature", "geometry": geom_out, "properties": f["properties"]})
    return {"type": "FeatureCollection", "features": out_feats}


def _annotate_current_overlaps(prop_fc: dict[str, Any], cur_fc: dict[str, Any]) -> None:
    """Attach top overlapping current ECI constituencies (>= 8% area share) to each proposed feature."""
    from shapely.geometry import shape
    from shapely.strtree import STRtree

    cur_items: list[tuple[str, Any]] = []
    for cf in cur_fc.get("features", []):
        cg = _clean_geom(shape(cf["geometry"]))
        if cg is not None and cg.area > 0:
            cur_items.append((str(cf["properties"].get("name") or ""), cg))
    if not cur_items:
        return
    tree = STRtree([g for _, g in cur_items])
    for pf in prop_fc.get("features", []):
        pg = _clean_geom(shape(pf["geometry"]))
        if pg is None or pg.area <= 0:
            pf["properties"]["current_overlaps"] = []
            continue
        overlaps: list[tuple[float, str]] = []
        for ix in tree.query(pg, predicate="intersects"):
            cname, cg = cur_items[int(ix)]
            inter_a = pg.intersection(cg).area
            share = inter_a / pg.area * 100.0
            if share >= 8.0 and cname:
                overlaps.append((round(share, 1), cname))
        overlaps.sort(key=lambda t: (-t[0], t[1]))
        pf["properties"]["current_overlaps"] = [{"name": nm, "share_pct": sh} for sh, nm in overlaps[:5]]


def export_web_bundle(release_dir: Path, datapack_dir: Path, web_state_dir: Path) -> None:
    """Export compact, rounded JSON/GeoJSON release artifacts & current-vs-proposed overlaps into web/data/<state>."""
    web_state_dir.mkdir(parents=True, exist_ok=True)
    report = json.loads((release_dir / "report.json").read_text(encoding="utf-8"))
    state_code = str(report["state_code"]).zfill(2)

    # Ensure current ECI comparison GeoJSONs exist (pulling from clean ECI geometry reference if missing)
    cur_ac_path = release_dir / "current_assembly.geojson"
    cur_pc_path = release_dir / "current_parliament.geojson"
    if not cur_ac_path.exists() or not cur_pc_path.exists():
        eci_ac_refs, eci_pc_refs = _load_eci_reference(state_code)
        if eci_ac_refs and not cur_ac_path.exists():
            fc_ac = {
                "type": "FeatureCollection",
                "features": [
                    {"type": "Feature", "geometry": mapping(g.simplify(0.002, preserve_topology=True)), "properties": {"name": nm}}
                    for nm, g in eci_ac_refs
                ],
            }
            cur_ac_path.write_text(json.dumps(fc_ac, separators=(",", ":")), encoding="utf-8")
        if eci_pc_refs and not cur_pc_path.exists():
            fc_pc = {
                "type": "FeatureCollection",
                "features": [
                    {"type": "Feature", "geometry": mapping(g.simplify(0.002, preserve_topology=True)), "properties": {"name": nm}}
                    for nm, g in eci_pc_refs
                ],
            }
            cur_pc_path.write_text(json.dumps(fc_pc, separators=(",", ":")), encoding="utf-8")

    # Copy plain JSON metadata files (adding current seat counts to web report.json)
    cur_ac_fc = json.loads(cur_ac_path.read_text(encoding="utf-8")) if cur_ac_path.exists() else None
    cur_pc_fc = json.loads(cur_pc_path.read_text(encoding="utf-8")) if cur_pc_path.exists() else None
    web_report = dict(report)
    if cur_ac_fc is not None:
        web_report["current_ac_seats"] = len(cur_ac_fc["features"])
    if cur_pc_fc is not None:
        web_report["current_pc_seats"] = len(cur_pc_fc["features"])
    (web_state_dir / "report.json").write_text(json.dumps(web_report, separators=(",", ":")), encoding="utf-8")

    for fname in ("esre_audit.json", "district_report.json", "reservations.json", "ensemble_audit.json"):
        src = release_dir / fname
        if src.exists():
            obj = json.loads(src.read_text(encoding="utf-8"))
            (web_state_dir / fname).write_text(json.dumps(obj, separators=(",", ":")), encoding="utf-8")

    # Compact & annotate GeoJSONs (tighter quantization on large/ultra states so all-India 36-state bundle stays < 85 MB)
    n_acs_web = int(report.get("assembly_seats", 0))
    is_mega = n_acs_web >= 200
    digits_out = 4 if is_mega else 5
    scale = 1.75 if n_acs_web >= 500 else (1.45 if is_mega else 1.0)
    for fname, ptol, ltol in (
        ("districts.geojson", 0.0020 * scale, 0.0016 * scale),
        ("current_districts.geojson", 0.0020 * scale, 0.0016 * scale),
        ("assembly.geojson", 0.0017 * scale, 0.0016 * scale),
        ("parliament.geojson", 0.0020 * scale, 0.0016 * scale),
        ("boundary_explanations.geojson", 0.0020 * scale, 0.0020 * scale),
        ("current_assembly.geojson", 0.0022 * scale, 0.0018 * scale),
        ("current_parliament.geojson", 0.0024 * scale, 0.0018 * scale),
    ):
        src = release_dir / fname
        if not src.exists():
            continue
        fc = json.loads(src.read_text(encoding="utf-8"))
        if fname == "assembly.geojson" and cur_ac_fc is not None:
            _annotate_current_overlaps(fc, cur_ac_fc)
        elif fname == "parliament.geojson" and cur_pc_fc is not None:
            _annotate_current_overlaps(fc, cur_pc_fc)
        compact = _compact_geojson(fc, poly_tol=ptol, line_tol=ltol, digits=digits_out)
        (web_state_dir / fname).write_text(json.dumps(compact, separators=(",", ":")), encoding="utf-8")

    ctx = datapack_dir / "context_layers.geojson"
    if ctx.exists():
        fc_ctx = json.loads(ctx.read_text(encoding="utf-8"))
        compact_ctx = _compact_geojson(fc_ctx, poly_tol=0.004, line_tol=0.003, digits=4)
        (web_state_dir / "context_layers.geojson").write_text(json.dumps(compact_ctx, separators=(",", ":")), encoding="utf-8")


def verify_release(release_dir: Path, datapack_dir: Path | None = None) -> dict[str, Any]:
    """Independent auditor checking every mathematical & constitutional invariant on a release."""
    report = json.loads((release_dir / "report.json").read_text(encoding="utf-8"))
    ac_fc = json.loads((release_dir / "assembly.geojson").read_text(encoding="utf-8"))
    pc_fc = json.loads((release_dir / "parliament.geojson").read_text(encoding="utf-8"))
    dist_rep = json.loads((release_dir / "district_report.json").read_text(encoding="utf-8"))
    bnd_fc = json.loads((release_dir / "boundary_explanations.geojson").read_text(encoding="utf-8"))
    res = json.loads((release_dir / "reservations.json").read_text(encoding="utf-8"))
    assign = json.loads((release_dir / "assignments.json").read_text(encoding="utf-8"))

    errors: list[str] = []

    # 1. Exact population conservation across AC, PC, and Districts
    ac_pop_sum = sum(int(f["properties"]["population"]) for f in ac_fc["features"])
    pc_pop_sum = sum(int(f["properties"]["population"]) for f in pc_fc["features"])
    dist_pop_sum = sum(int(d["proposed_population"]) for d in dist_rep["districts"])
    expected_pop = int(report["population"])
    if not (ac_pop_sum == pc_pop_sum == dist_pop_sum == expected_pop):
        errors.append(f"Population mismatch: expected={expected_pop}, ac={ac_pop_sum}, pc={pc_pop_sum}, dist={dist_pop_sum}")

    # 2. All non-ESRE ACs within ±10%
    for f in ac_fc["features"]:
        p = f["properties"]
        if not p["is_esre"] and abs(float(p["deviation_pct"])) > 10.05:
            errors.append(f"AC {p['id']} ({p['name']}) exceeds ±10% parity: {p['deviation_pct']}%")

    # 3. All PCs within ±10% and exact nesting of whole ACs
    pc_ac_seen: list[str] = []
    for f in pc_fc["features"]:
        p = f["properties"]
        if abs(float(p["deviation_pct"])) > 10.05:
            errors.append(f"PC {p['id']} ({p['name']}) exceeds ±10% parity: {p['deviation_pct']}%")
        pc_ac_seen.extend(p["ac_ids"])
    ac_ids = [f["properties"]["id"] for f in ac_fc["features"]]
    if sorted(pc_ac_seen) != sorted(ac_ids):
        errors.append("PC nesting mismatch: ACs are not partitioned 1-to-1 into PCs.")

    # 4. Unique human names (zero anonymous AC-001 bare names)
    ac_names = [f["properties"]["name"] for f in ac_fc["features"]]
    pc_names = [f["properties"]["name"] for f in pc_fc["features"]]
    if len(ac_names) != len(set(ac_names)):
        errors.append("Duplicate AC names detected.")
    if len(pc_names) != len(set(pc_names)):
        errors.append("Duplicate PC names detected.")
    if any(n.startswith("AC-") or n.startswith("PC-") for n in ac_names + pc_names):
        errors.append("Anonymous AC-/PC- label found instead of human toponym.")

    # 5. District Overlap IoU >= 0.55
    for d in dist_rep["districts"]:
        if float(d["area_iou"]) < 0.549:
            errors.append(f"District {d['district_name']} violates min_area_iou >= 0.55: {d['area_iou']}")

    # 6. Frozen assignments SHA-256 integrity
    recomputed_sha = sha256_json(assign)
    if recomputed_sha != report["frozen_assignments_sha256"]:
        errors.append("Frozen assignments SHA-256 mismatch!")
    if res["assembly"]["frozen_assignments_sha256"] != recomputed_sha:
        errors.append("Reservation designation hash does not match frozen map hash!")

    # 7. Boundary explanations present (for multi-AC jurisdictions)
    if len(ac_ids) > 1 and len(bnd_fc["features"]) == 0:
        errors.append("Zero boundary explanations exported.")

    # 8. Optional graph connectivity audit when datapack_dir is provided
    if datapack_dir is not None and datapack_dir.exists():
        import pyarrow.parquet as pq

        edge_rows = pq.read_table(datapack_dir / "edges.parquet", columns=["u", "v"]).to_pylist()
        g = nx.Graph()
        g.add_nodes_from(assign.keys())
        for e in edge_rows:
            g.add_edge(str(e["u"]), str(e["v"]))
        ac_groups: dict[str, set[str]] = defaultdict(set)
        pc_groups: dict[str, set[str]] = defaultdict(set)
        for a, info in assign.items():
            ac_groups[info["ac"]].add(a)
            pc_groups[info["pc"]].add(a)
        for sid, grp in ac_groups.items():
            if not nx.is_connected(g.subgraph(grp)):
                errors.append(f"AC {sid} is graph-disconnected!")
        for pid, grp in pc_groups.items():
            if not nx.is_connected(g.subgraph(grp)):
                errors.append(f"PC {pid} is graph-disconnected!")

    return {
        "ok": len(errors) == 0,
        "state": report["state_name"],
        "population": expected_pop,
        "districts": len(dist_rep["districts"]),
        "assembly_seats": len(ac_ids),
        "parliament_seats": len(pc_names),
        "errors": errors,
    }
