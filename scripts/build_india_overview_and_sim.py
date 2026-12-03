"""Build Whole-India 36-State/UT overview bundle (web/data/india/) and compact live simulation graphs (sim_graph.json)."""

from __future__ import annotations

from collections import defaultdict
import json
from pathlib import Path
import re
import sqlite3
from typing import Any

import networkx as nx
import pyarrow.parquet as pq
import requests
from shapely import from_wkb, make_valid, union_all
from shapely.geometry import mapping, shape

from open_delimitation.datapack import _clean_geom, load_datapack


ESRI_STATE_PROJ = "https://livingatlas.esri.in/server/rest/services/IAB2024/State_Projected_Population_2024/MapServer/0/query"
BHARATLAS_LGD_PC_PARQUET = Path("runs/bharatlas-cache/LGD_Parliament_Constituencies.parquet")

DEEP_SOLVED_STATES = {
    1: "jammu-kashmir",
    2: "himachal",
    3: "punjab",
    4: "chandigarh",
    5: "uttarakhand",
    6: "haryana",
    7: "delhi",
    8: "rajasthan",
    9: "uttar-pradesh",
    10: "bihar",
    11: "sikkim",
    12: "arunachal",
    13: "nagaland",
    14: "manipur",
    15: "mizoram",
    16: "tripura",
    17: "meghalaya",
    18: "assam",
    19: "west-bengal",
    20: "jharkhand",
    21: "odisha",
    22: "chhattisgarh",
    23: "madhya-pradesh",
    24: "gujarat",
    27: "maharashtra",
    28: "andhra-pradesh",
    29: "karnataka",
    30: "goa",
    31: "lakshadweep",
    32: "kerala",
    33: "tamilnadu",
    34: "puducherry",
    35: "andaman-nicobar",
    36: "telangana",
    37: "ladakh",
    38: "dnhdd",
}

# Exact current constitutional Lok Sabha (543) & State/UT Assembly seats (4,123 elected) by LGD state code
CURRENT_SEATS_BY_LGD: dict[int, tuple[int, int, str]] = {
    1: (90, 5, "Full-atom solved (WRIS + GEM-15); Pir Panjal & Great Himalayan passes"),
    2: (68, 4, "Full-atom solved (WRIS + GEM-15); Lahaul & Spiti certified ESRE"),
    3: (117, 13, "Full-atom solved (WRIS + GEM-15); Sutlej–Beas–Ravi Doab canal commands"),
    4: (0, 1, "Full-atom solved (WRIS + GEM-15); planned urban sectors (5 ACs -> 1 PC)"),
    5: (70, 5, "High-Himalayan border tehsils (Pithoragarh/Chamoli) testable via ESRE"),
    6: (90, 10, "Accessible plains; standard ±10% parity"),
    7: (70, 7, "Full-atom solved (WRIS + GEM-15); Yamuna corridor & dense metro wards"),
    8: (200, 25, "Full-atom solved (WRIS + GEM-15); Jaisalmer forms 3 parity ACs without ESRE"),
    9: (403, 80, "India's most populous state; major post-2026 parity shift"),
    10: (243, 40, "Full-atom solved (WRIS + GEM-15); Ganga–Kosi–Gandak floodplains & bridges"),
    11: (32, 1, "Mangan / North Sikkim high-Himalayan ESRE candidate"),
    12: (60, 2, "Full-atom solved (WRIS + GEM-15); Himalayan ESRE basins + micro-district coalescence"),
    13: (60, 1, "Eastern Naga hills micro-district coalescence + ridge barriers"),
    14: (60, 2, "Full-atom solved (WRIS + GEM-15); Imphal Valley vs hill rim + Loktak wetland"),
    15: (40, 1, "Lushai hills sparse frontier + micro-district coalescence"),
    16: (60, 2, "Full-atom solved (WRIS + GEM-15); parallel hill ranges + valley corridors"),
    17: (60, 2, "Full-atom solved (WRIS + GEM-15); Khasi–Jaintia–Garo Sixth Schedule plateau"),
    18: (126, 14, "Full-atom solved (WRIS + GEM-15); Brahmaputra/Barak WRIS polygons & bridges"),
    19: (294, 42, "Full-atom solved (WRIS + GEM-15); Hooghly/Damodar/Teesta & Sundarbans"),
    20: (81, 14, "Chotanagpur plateau + Saranda tribal forest cohesion"),
    21: (147, 21, "Mahanadi delta + Eastern Ghats tribal belt"),
    22: (90, 11, "Bastar/Abujhmad dense forest frontier + Mahanadi basin"),
    23: (230, 29, "Narmada/Chambal basins + Satpura/Vindhya wildlife cores"),
    24: (182, 26, "Full-atom solved (WRIS + GEM-15); 34 LGD districts, 9 metros, Rann/Gulfs"),
    27: (288, 48, "Full-atom solved (WRIS + GEM-15); Mumbai/Pune/Thane metros + Sahyadri"),
    28: (175, 25, "Full-atom solved (WRIS + GEM-15); Godavari–Krishna deltas + Eastern Ghats"),
    29: (224, 28, "Full-atom solved (WRIS + GEM-15); Bengaluru metro + Western Ghats Malnad"),
    30: (40, 2, "Compact coastal state; Western Ghats boundary"),
    31: (0, 1, "Island UT (Lakshadweep); maritime ESRE"),
    32: (140, 20, "Full-atom solved (WRIS + GEM-15); Periyar/Vembanad backwaters + High Ranges"),
    33: (234, 39, "Full-atom solved (WRIS + GEM-15); Chennai metro + Cauvery delta + Ghats"),
    34: (30, 1, "Coastal UT (Puducherry) with 4 enclaves"),
    35: (0, 1, "Full-atom solved (WRIS + GEM-15); Nicobars maritime ESRE + Andaman parity"),
    36: (119, 17, "Full-atom solved (WRIS + GEM-15); Hyderabad metro + Godavari/Krishna plateau"),
    37: (0, 1, "Full-atom solved (WRIS + GEM-15); Leh & Kargil trans-Himalayan ESRE"),
    38: (0, 2, "Coastal UT (Dadra & Nagar Haveli and Daman & Diu)"),
}


def _slugify(name: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", name.lower().strip()).strip("-")
    aliases = {
        "tamil-nadu": "tamilnadu",
        "himachal-pradesh": "himachal",
        "arunachal-pradesh": "arunachal",
        "the-dadra-and-nagar-haveli-and-daman-and-diu": "dnhdd",
        "dadra-and-nagar-haveli-and-daman-and-diu": "dnhdd",
        "andaman-and-nicobar-islands": "andaman-nicobar",
        "andaman-nicobar": "andaman-nicobar",
        "jammu-and-kashmir": "jammu-kashmir",
        "nct-of-delhi": "delhi",
    }
    return aliases.get(s, s)


def _round_coords(obj: Any, digits: int = 4) -> Any:
    if isinstance(obj, float):
        return round(obj, digits)
    if isinstance(obj, list):
        return [_round_coords(x, digits) for x in obj]
    if isinstance(obj, tuple):
        return [_round_coords(x, digits) for x in obj]
    return obj


def _approx_seats(pop: int, cur_ac: int, ac_target: int = 200_000, pc_target: int = 1_000_000) -> tuple[int, int]:
    pc = max(1, int(round(pop / float(pc_target))))
    if cur_ac == 0:
        return 0, pc
    ratio = max(1, int(round(pc_target / float(ac_target))))
    cand = ratio * pc
    if abs(pop / float(cand) - ac_target) / float(ac_target) <= 0.06:
        ac = cand
    else:
        ac = max(1, int(round(pop / float(ac_target))))
    return ac, pc


def build_india_overview() -> dict[str, Any]:
    out_dir = Path("web/data/india")
    out_dir.mkdir(parents=True, exist_ok=True)
    pc_dir = out_dir / "eci_pc"
    pc_dir.mkdir(parents=True, exist_ok=True)

    # Cache Esri official 36-state India GeoJSON locally in runs/
    cache_p = Path("runs/india-states-esri-2024.geojson")
    if cache_p.exists():
        raw_fc = json.loads(cache_p.read_text(encoding="utf-8"))
    else:
        print("Fetching official 36-state India boundaries & 2011/2026 populations from Esri IAB2024...", flush=True)
        r = requests.get(
            ESRI_STATE_PROJ,
            params={
                "where": "1=1",
                "outFields": "objectid,name,lgd_statecode,tot_p_2011,tot_p_2024,tot_p_2026",
                "outSR": 4326,
                "returnGeometry": "true",
                "maxAllowableOffset": 0.005,
                "geometryPrecision": 4,
                "f": "geojson",
            },
            timeout=60,
        )
        r.raise_for_status()
        raw_fc = r.json()
        cache_p.write_text(json.dumps(raw_fc, separators=(",", ":")), encoding="utf-8")

    # Load verified metrics from our 9 deep-solved states
    deep_reports: dict[str, dict[str, Any]] = {}
    for slug in DEEP_SOLVED_STATES.values():
        rp = Path("web/data") / slug / "report.json"
        if rp.exists():
            deep_reports[slug] = json.loads(rp.read_text(encoding="utf-8"))

    # Load current ECI PCs per state from public BharAtlas LGD_Parliament_Constituencies.parquet
    eci_pcs_by_norm: dict[str, list[dict[str, Any]]] = defaultdict(list)
    if BHARATLAS_LGD_PC_PARQUET.exists():
        tbl_pc = pq.read_table(BHARATLAS_LGD_PC_PARQUET, columns=["st_name", "pc_no", "pc_name", "geometry"])
        for st_ut, code, nm, wkb in zip(
            tbl_pc["st_name"].to_pylist(),
            tbl_pc["pc_no"].to_pylist(),
            tbl_pc["pc_name"].to_pylist(),
            tbl_pc["geometry"].to_pylist(),
        ):
            if not wkb:
                continue
            g = _clean_geom(from_wkb(bytes(wkb)))
            if g is None:
                continue
            g_s = g.simplify(0.005, preserve_topology=True)
            if g_s.is_empty:
                g_s = g
            gm = mapping(g_s)
            eci_pcs_by_norm[_slugify(str(st_ut or ""))].append(
                {
                    "type": "Feature",
                    "geometry": {"type": gm["type"], "coordinates": _round_coords(gm["coordinates"], 4)},
                    "properties": {"code": str(code or ""), "name": str(nm or "").strip()},
                }
            )

    features_out: list[dict[str, Any]] = []
    summary_rows: list[dict[str, Any]] = []

    for f in raw_fc["features"]:
        p = f["properties"]
        sc = int(p.get("lgd_statecode") or 0)
        name = str(p.get("name") or f"State-{sc}").strip()
        slug = DEEP_SOLVED_STATES.get(sc, _slugify(name))
        pop_2011 = int(p.get("tot_p_2011") or 0)
        pop_2024 = int(p.get("tot_p_2024") or pop_2011)
        pop_2026 = int(p.get("tot_p_2026") or pop_2024)

        cur_ac, cur_pc, note = CURRENT_SEATS_BY_LGD.get(sc, (0, 1, "Constitutional first-order approximation"))
        approx_ac_11, approx_pc_11 = _approx_seats(pop_2011, cur_ac)
        approx_ac_26, approx_pc_26 = _approx_seats(pop_2026, cur_ac)

        g = _clean_geom(shape(f["geometry"]))
        if g is None:
            continue
        # Approximate geodesic area in km^2 (deg^2 * 111.32^2 * cos(lat))
        c = g.representative_point()
        import math
        area_km2 = round(g.area * (111.32**2) * math.cos(math.radians(c.y)), 1)
        g_simp = g.simplify(0.006, preserve_topology=True)
        if g_simp.is_empty:
            g_simp = g
        gm = mapping(g_simp)

        deep = deep_reports.get(slug)
        props = {
            "lgd_statecode": sc,
            "slug": slug,
            "name": deep["state_name"] if deep else name,
            "pop_2011": int(deep["population"]) if deep else pop_2011,
            "pop_2024": pop_2024,
            "pop_2026": pop_2026,
            "area_km2": area_km2,
            "density_2011": round((int(deep["population"]) if deep else pop_2011) / max(1.0, area_km2), 1),
            "current_ac_seats": cur_ac,
            "current_pc_seats": cur_pc,
            "has_deep_release": deep is not None,
            "proposed_ac_2011": int(deep["assembly_seats"]) if deep else approx_ac_11,
            "proposed_pc_2011": int(deep["parliament_seats"]) if deep else approx_pc_11,
            "approx_ac_2026": approx_ac_26,
            "approx_pc_2026": approx_pc_26,
            "esre_seats": len(deep.get("esre_certified_districts", [])) if deep else 0,
            "mean_district_iou": round(float(deep["mean_district_area_iou"]) * 100.0, 2) if deep else None,
            "max_ac_dev_pct": deep["max_non_esre_ac_deviation_pct"] if deep else None,
            "max_pc_dev_pct": deep["max_pc_deviation_pct"] if deep else None,
            "districts": deep["district_count"] if deep else None,
            "frozen_sha256": deep["frozen_assignments_sha256"] if deep else None,
            "note": note,
            "centroid": [round(c.x, 4), round(c.y, 4)],
        }
        features_out.append(
            {
                "type": "Feature",
                "geometry": {"type": gm["type"], "coordinates": _round_coords(gm["coordinates"], 4)},
                "properties": props,
            }
        )
        summary_rows.append(props)

        # Export compact ECI PCs for non-deep states so clicking any of the 36 states opens a real interactive map!
        if not deep:
            pcs = eci_pcs_by_norm.get(slug) or eci_pcs_by_norm.get(_slugify(name)) or []
            if pcs:
                (pc_dir / f"{slug}.geojson").write_text(
                    json.dumps({"type": "FeatureCollection", "features": pcs}, separators=(",", ":")),
                    encoding="utf-8",
                )
        else:
            stale = pc_dir / f"{slug}.geojson"
            if stale.exists():
                stale.unlink()

    summary_rows.sort(key=lambda r: (-int(r["has_deep_release"]), -r["pop_2011"]))
    fc_out = {"type": "FeatureCollection", "features": features_out}
    (out_dir / "states.geojson").write_text(json.dumps(fc_out, separators=(",", ":")), encoding="utf-8")

    summary = {
        "total_states_uts": len(summary_rows),
        "deep_solved_count": sum(1 for r in summary_rows if r["has_deep_release"]),
        "deep_solved_pop_2011": sum(r["pop_2011"] for r in summary_rows if r["has_deep_release"]),
        "india_pop_2011": sum(r["pop_2011"] for r in summary_rows),
        "india_pop_2026": sum(r["pop_2026"] for r in summary_rows),
        "current_total_pc": sum(r["current_pc_seats"] for r in summary_rows),
        "current_total_ac": sum(r["current_ac_seats"] for r in summary_rows),
        "approx_total_pc_2011": sum(r["proposed_pc_2011"] for r in summary_rows),
        "approx_total_ac_2011": sum(r["proposed_ac_2011"] for r in summary_rows),
        "approx_total_pc_2026": sum(r["approx_pc_2026"] for r in summary_rows),
        "approx_total_ac_2026": sum(r["approx_ac_2026"] for r in summary_rows),
        "states": summary_rows,
    }
    (out_dir / "summary.json").write_text(json.dumps(summary, separators=(",", ":")), encoding="utf-8")
    return summary


def build_state_sim_graph(state_key: str) -> dict[str, Any]:
    """Export compact 150-450 block simulation graph (sim_graph.json) for instant live browser re-simulation."""
    dp_dir = Path("runs/datapacks") / state_key
    rel_dir = Path("runs/releases") / f"{state_key}-v1"
    web_dir = Path("web/data") / state_key
    if not dp_dir.exists() or not rel_dir.exists():
        return {}

    atoms, atom_geoms, edges, dist_metrics, _ = load_datapack(dp_dir)
    assign = json.loads((rel_dir / "assignments.json").read_text(encoding="utf-8"))
    report = json.loads((rel_dir / "report.json").read_text(encoding="utf-8"))
    esre_audit = json.loads((rel_dir / "esre_audit.json").read_text(encoding="utf-8"))

    # Group atoms into contiguous governance blocks by (baseline_ac, subdistrict) — splitting oversized urban blocks
    # or merging tiny slivers so total block count stays ~140-480 for sub-second client-side simulation!
    g_atoms = nx.Graph()
    g_atoms.add_nodes_from(atoms.keys())
    for e in edges:
        g_atoms.add_edge(str(e["u"]), str(e["v"]))

    target_blocks = min(480, max(120, int(report["assembly_seats"]) * 2))
    avg_block_pop = max(25_000, int(report["population"] / float(target_blocks)))

    # First group by (ac, subdistrict), ensuring each group is connected
    prelim_groups: list[list[str]] = []
    by_ac_sub: dict[tuple[str, str], list[str]] = defaultdict(list)
    for aid in sorted(atoms.keys(), key=lambda a: (int(atoms[a]["morton"]), a)):
        ac_id = str(assign[aid]["ac"])
        sub_id = str(atoms[aid]["subdistrict_code"])
        by_ac_sub[(ac_id, sub_id)].append(aid)

    for (_ac, _sub), members in sorted(by_ac_sub.items()):
        comps = [sorted(c, key=lambda a: (int(atoms[a]["morton"]), a)) for c in nx.connected_components(g_atoms.subgraph(members))]
        for comp in comps:
            cp = sum(int(atoms[a]["population"]) for a in comp)
            # Split very large single-subdistrict urban groups into 2-3 contiguous halves for smoother simulation
            if cp > int(avg_block_pop * 1.8) and len(comp) >= 6:
                k_sp = min(4, max(2, int(round(cp / float(avg_block_pop)))))
                chunk_sz = max(1, len(comp) // k_sp)
                for i in range(0, len(comp), chunk_sz):
                    sub_m = comp[i : i + chunk_sz]
                    if sub_m:
                        for sc_c in nx.connected_components(g_atoms.subgraph(sub_m)):
                            prelim_groups.append(sorted(sc_c, key=lambda a: (int(atoms[a]["morton"]), a)))
            else:
                prelim_groups.append(comp)

    # Coalesce tiny sliver blocks (< 0.22 * avg_block_pop) into their touching same-AC neighbor so block count <= 520
    atom_to_blk: dict[str, int] = {}
    blk_members: dict[int, list[str]] = {}
    for idx, mems in enumerate(prelim_groups):
        blk_members[idx] = list(mems)
        for a in mems:
            atom_to_blk[a] = idx

    blk_pop = {b: sum(int(atoms[a]["population"]) for a in ms) for b, ms in blk_members.items()}
    min_blk_pop = int(avg_block_pop * 0.25)

    for _pass in range(3):
        if len(blk_members) <= target_blocks:
            break
        small_blks = sorted([b for b, p in blk_pop.items() if p < min_blk_pop], key=lambda b: (blk_pop[b], b))
        merged_any = False
        for b in small_blks:
            if b not in blk_members or len(blk_members) <= target_blocks:
                continue
            b_ac = assign[blk_members[b][0]]["ac"]
            b_dist = assign[blk_members[b][0]]["district"]
            nbrs_same_ac: dict[int, int] = defaultdict(int)
            nbrs_same_d: dict[int, int] = defaultdict(int)
            for a in blk_members[b]:
                for nb in g_atoms.neighbors(a):
                    ob = atom_to_blk[nb]
                    if ob != b and ob in blk_members:
                        if assign[blk_members[ob][0]]["ac"] == b_ac:
                            nbrs_same_ac[ob] += 1
                        elif assign[blk_members[ob][0]]["district"] == b_dist:
                            nbrs_same_d[ob] += 1
            cand = nbrs_same_ac or nbrs_same_d
            if not cand:
                continue
            dst = max(cand.keys(), key=lambda ob: (cand[ob], -blk_pop[ob], -ob))
            for a in blk_members[b]:
                atom_to_blk[a] = dst
            blk_members[dst].extend(blk_members.pop(b))
            blk_pop[dst] += blk_pop.pop(b)
            merged_any = True
        if not merged_any:
            break

    # Final cap if still > 560 blocks (merge smallest touching same-AC pairs)
    while len(blk_members) > 560:
        b = min(blk_pop.keys(), key=lambda x: (blk_pop[x], x))
        b_dist = assign[blk_members[b][0]]["district"]
        cand: dict[int, int] = defaultdict(int)
        for a in blk_members[b]:
            for nb in g_atoms.neighbors(a):
                ob = atom_to_blk[nb]
                if ob != b and ob in blk_members and assign[blk_members[ob][0]]["district"] == b_dist:
                    cand[ob] += 1
        if not cand:
            # Fallback to any neighbor
            for a in blk_members[b]:
                for nb in g_atoms.neighbors(a):
                    ob = atom_to_blk[nb]
                    if ob != b and ob in blk_members:
                        cand[ob] += 1
        if not cand:
            break
        dst = max(cand.keys(), key=lambda ob: (cand[ob], -blk_pop[ob], -ob))
        for a in blk_members[b]:
            atom_to_blk[a] = dst
        blk_members[dst].extend(blk_members.pop(b))
        blk_pop[dst] += blk_pop.pop(b)

    # Re-index blocks deterministically by Morton order
    blk_keys = sorted(blk_members.keys(), key=lambda b: min(int(atoms[a]["morton"]) for a in blk_members[b]))
    old_to_new = {old: new_i for new_i, old in enumerate(blk_keys)}
    for a in list(atom_to_blk.keys()):
        atom_to_blk[a] = old_to_new[atom_to_blk[a]]

    # Build simplified block geometries & attributes
    blocks_out: list[dict[str, Any]] = []
    simp_tol = 0.0045 if len(blk_keys) > 350 else 0.0032
    for new_i, old_b in enumerate(blk_keys):
        mems = blk_members[old_b]
        rep_a = max(mems, key=lambda a: (int(atoms[a]["population"]), a))
        pop = sum(int(atoms[a]["population"]) for a in mems)
        sc = sum(int(atoms[a]["sc_population"]) for a in mems)
        st = sum(int(atoms[a]["st_population"]) for a in mems)
        area = round(sum(float(atoms[a]["area_km2"]) for a in mems), 2)
        morton = min(int(atoms[a]["morton"]) for a in mems)
        g_u = _clean_geom(union_all([atom_geoms[a] for a in mems]))
        if g_u is not None:
            g_s = g_u.simplify(simp_tol, preserve_topology=True)
            if g_s.is_empty:
                g_s = g_u
            gm = mapping(g_s)
            geom_out = {"type": gm["type"], "coordinates": _round_coords(gm["coordinates"], 4)}
        else:
            geom_out = None
        blocks_out.append(
            {
                "id": new_i,
                "name": str(atoms[rep_a]["subdistrict_name"] or atoms[rep_a]["name"]),
                "dc": str(assign[rep_a]["district"]),
                "dn": str(atoms[rep_a]["district_name"]),
                "sub": str(atoms[rep_a]["subdistrict_code"]),
                "pop": pop,
                "sc": sc,
                "st": st,
                "area": area,
                "morton": morton,
                "base_ac": str(assign[rep_a]["ac"]),
                "base_pc": str(assign[rep_a]["pc"]),
                "geom": geom_out,
            }
        )

    # Aggregate planar edges between blocks
    edge_agg: dict[tuple[int, int], list[Any]] = {}
    for e in edges:
        bu = atom_to_blk[str(e["u"])]
        bv = atom_to_blk[str(e["v"])]
        if bu == bv:
            continue
        k = (bu, bv) if bu < bv else (bv, bu)
        bar = float(e.get("barrier_affinity", 0.0))
        cac = float(e.get("ac_cohesion", 1.0))
        cpc = float(e.get("pc_cohesion", 1.0))
        if k not in edge_agg:
            edge_agg[k] = [bar, cac, cpc, 1]
        else:
            edge_agg[k][0] += bar
            edge_agg[k][1] += cac
            edge_agg[k][2] += cpc
            edge_agg[k][3] += 1

    edges_out: list[list[Any]] = []
    for (u, v), (bs, acs, pcs, cnt) in sorted(edge_agg.items()):
        same_d = 1 if blocks_out[u]["dc"] == blocks_out[v]["dc"] else 0
        same_s = 1 if blocks_out[u]["sub"] == blocks_out[v]["sub"] else 0
        edges_out.append([u, v, round(bs / cnt, 3), round(acs / cnt, 3), round(pcs / cnt, 3), same_d, same_s])

    sim_payload = {
        "state_key": state_key,
        "state_name": report["state_name"],
        "population": report["population"],
        "baseline_ac_seats": report["assembly_seats"],
        "baseline_pc_seats": report["parliament_seats"],
        "baseline_sha256": report["frozen_assignments_sha256"],
        "esre_districts": [
            {
                "id": str(r["region_id"]),
                "name": str(r["region_name"]),
                "pop": int(r["population"]),
                "density": float(r["density_per_km2"]),
                "frontier": float(r["frontier_lulc_share"]),
                "travel": float(r["worst_season_travel_minutes"]),
                "barrier": float(r["boundary_barrier_share"]),
                "corridors": int(r["all_weather_corridors"]),
                "base_certified": bool(r["certified"]),
            }
            for r in esre_audit
        ],
        "blocks": blocks_out,
        "edges": edges_out,
    }
    out_p = web_dir / "sim_graph.json"
    out_p.write_text(json.dumps(sim_payload, separators=(",", ":")), encoding="utf-8")
    return {"state": state_key, "blocks": len(blocks_out), "edges": len(edges_out), "kb": round(out_p.stat().st_size / 1024.0, 1)}


def main() -> None:
    s = build_india_overview()
    print(
        f"Built All-India overview: {s['total_states_uts']} states/UTs "
        f"({s['deep_solved_count']} full-atom solved = {s['deep_solved_pop_2011']:,} residents; "
        f"India 2011={s['india_pop_2011']:,}, 2026={s['india_pop_2026']:,})"
    )
    for slug in DEEP_SOLVED_STATES.values():
        if (Path("runs/releases") / f"{slug}-v1").exists():
            info = build_state_sim_graph(slug)
            print("  sim_graph:", info)


if __name__ == "__main__":
    main()
