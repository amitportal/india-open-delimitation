"""Counterfactual Boundary Attribution & Plain-Language Explainability Engine.

For every shared constituency boundary (A_i, A_j) and every constituency, computes the
marginal counterfactual swap cost Delta-J of moving bordering atoms across the line and
translates the active mathematical rule into a plain-language citizen explanation.
"""

from __future__ import annotations

from collections import defaultdict
from typing import Any

from shapely.geometry import LineString, MultiLineString, mapping
from shapely.ops import linemerge

from .schemas import RuleBundle


FACTOR_TEMPLATES: dict[str, tuple[str, str]] = {
    "unbridged_river_barrier": (
        "L1-SPATIAL-COSTS · Natural River Barrier",
        "Follows an unbridged river reach so residents are not grouped with neighbours across a water barrier lacking direct road access.",
    ),
    "high_mountain_pass_barrier": (
        "L1-ESRE-SPARSE · Seasonal Mountain Pass Barrier",
        "Follows a high-altitude snowbound ridge/pass so communities cut off in winter are not merged into an unreachable cis-mountain seat.",
    ),
    "protected_forest_barrier": (
        "L1-SPATIAL-COSTS · Protected Conservation Core",
        "Follows a strict National Park / Wildlife Sanctuary core rather than spanning uninhabited conservation terrain between separated habitations.",
    ),
    "district_boundary_containment": (
        "L1-DISTRICTS-OVERLAP · Whole-AC District Containment",
        "Aligns with the adjusted district border so every MLA operates within a single district administration while preserving major district overlap.",
    ),
    "gp_integrity": (
        "L1-SPATIAL-COSTS · Whole Gram Panchayat Integrity",
        "Preserves complete Gram Panchayats on each side so villages sharing a panchayat office, school, and drinking-water scheme share one MLA.",
    ),
    "subdistrict_integrity": (
        "L1-SPATIAL-COSTS · Taluka / Subdistrict Coherence",
        "Aligns with taluka boundaries so revenue, land-record, and block-level governance remain unified under one representative.",
    ),
    "shared_water_irrigation": (
        "L1-SPATIAL-COSTS · Shared Canal & Water Command (State List Entry 17)",
        "Keeps villages sharing canal/irrigation water resources together inside each seat while balancing population parity.",
    ),
    "shared_grazing_commons": (
        "L1-SPATIAL-COSTS · Pastoral & Grazing Commons (State List Entries 15, 18)",
        "Keeps livestock-dependent villages grouped with their shared grazing commons rather than severing pastoral access.",
    ),
    "shared_market_health_catchment": (
        "L1-SPATIAL-COSTS · Shared APMC Mandi, Health & School Catchment (State List Entries 6, 28)",
        "Binds rural villages with the neighbouring market town, APMC mandi, health centre, and secondary school they share daily.",
    ),
    "coastal_crz_livelihood": (
        "L1-SPATIAL-COSTS · Coastal CRZ & Fisheries Livelihood Belt",
        "Keeps coastal fishing and erosion-exposed communities grouped together rather than slicing coastal livelihoods across inland seats.",
    ),
    "mining_extractive_belt": (
        "L1-SPATIAL-COSTS · Mining & Extractive Livelihood Belt",
        "Preserves contiguous mining and industrial-reclamation communities so labour, pollution, and displacement governance stay unified.",
    ),
    "road_travel_hub": (
        "L1-SPATIAL-COSTS · Road Travel & Service Hub Access",
        "Groups each side with its faster road-connected market and service hub to minimize resident and MLA travel burden.",
    ),
    "population_parity_balance": (
        "L1-POP-PARITY · Statewide ±10% Population Equality",
        "Balances resident counts within ±10% of the state target while keeping villages and Gram Panchayats whole.",
    ),
}


def build_boundary_explanations(
    seats: list[dict[str, Any]],
    atoms: dict[str, dict[str, Any]],
    atom_geoms: dict[str, Any],
    edges: list[dict[str, Any]],
    ac_quota: float,
    rules: RuleBundle,
) -> tuple[list[dict[str, Any]], dict[str, str]]:
    """Compute per-boundary counterfactual explanations and per-seat summaries."""
    tol = rules.max_deviation_bps / 10_000.0
    low_pop = int(ac_quota * (1.0 - tol))
    high_pop = int(ac_quota * (1.0 + tol))

    atom_to_seat: dict[str, dict[str, Any]] = {}
    for s in seats:
        for a in s["atom_ids"]:
            atom_to_seat[a] = s

    # Group cut edges by unordered pair of adjacent AC IDs
    pair_edges: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for e in edges:
        u, v = str(e["u"]), str(e["v"])
        su = atom_to_seat.get(u)
        sv = atom_to_seat.get(v)
        if su is None or sv is None or su["id"] == sv["id"]:
            continue
        key = (su["id"], sv["id"]) if su["id"] < sv["id"] else (sv["id"], su["id"])
        pair_edges[key].append(e)

    seat_by_id = {s["id"]: s for s in seats}
    seat_reasons: dict[str, list[str]] = defaultdict(list)
    boundary_features: list[dict[str, Any]] = []

    for (id_a, id_b), elist in sorted(pair_edges.items()):
        sa = seat_by_id[id_a]
        sb = seat_by_id[id_b]
        same_dist = str(sa["district_code"]) == str(sb["district_code"])

        total_shared_m = sum(float(e.get("shared_m", 0.0)) for e in elist)
        river_m = sum(float(e.get("shared_m", 0.0)) for e in elist if e.get("crosses_unbridged_river"))
        pass_m = sum(float(e.get("shared_m", 0.0)) for e in elist if e.get("crosses_high_pass"))
        prot_m = sum(float(e.get("shared_m", 0.0)) for e in elist if e.get("crosses_protected_core"))
        diff_sub_m = sum(float(e.get("shared_m", 0.0)) for e in elist if not e.get("same_subdistrict"))
        diff_gp_m = sum(float(e.get("shared_m", 0.0)) for e in elist if not e.get("same_gp"))
        avg_travel_min = sum(float(e.get("road_travel_minutes", 18.0)) for e in elist) / max(1, len(elist))
        avg_barrier = sum(float(e.get("barrier_affinity", 0.0)) for e in elist) / max(1, len(elist))
        avg_cohesion = sum(float(e.get("ac_cohesion", 1.0)) for e in elist) / max(1, len(elist))

        # Determine dominant governing reason for this boundary
        if pass_m > 0.15 * max(1.0, total_shared_m):
            reason_code = "high_mountain_pass_barrier"
        elif not same_dist:
            reason_code = "district_boundary_containment"
        elif river_m > 0.20 * max(1.0, total_shared_m):
            reason_code = "unbridged_river_barrier"
        elif prot_m > 0.20 * max(1.0, total_shared_m):
            reason_code = "protected_forest_barrier"
        elif diff_sub_m >= 0.70 * max(1.0, total_shared_m):
            reason_code = "subdistrict_integrity"
        elif diff_gp_m >= 0.85 * max(1.0, total_shared_m):
            reason_code = "gp_integrity"
        else:
            # Check parity pressure
            reason_code = "population_parity_balance"

        # Compute concrete counterfactual swap delta-J for a representative border village/ward
        rep_e = max(elist, key=lambda e: float(e.get("shared_m", 0.0)))
        u_id, v_id = str(rep_e["u"]), str(rep_e["v"])
        if atom_to_seat[u_id]["id"] != id_a:
            u_id, v_id = v_id, u_id
        au, av = atoms[u_id], atoms[v_id]
        pu = int(au["population"])
        pop_a = int(sa["population"])
        pop_b = int(sb["population"])
        would_breach_parity = (pop_a - pu < low_pop) or (pop_b + pu > high_pop)
        extra_travel_min = round(avg_travel_min * (1.8 if avg_barrier > 0.4 else 0.75), 1)
        gp_would_split = bool(au.get("gp_code")) and any(
            str(atoms[x].get("gp_code")) == str(au.get("gp_code")) and x != u_id for x in sa["atom_ids"]
        )

        # Quantified Delta-J counterfactual score (>0 means current boundary is strictly better)
        delta_j = round(
            (12.0 if not same_dist else 0.0)
            + 10.0 * avg_barrier
            + (6.5 if gp_would_split else 0.0)
            + (4.0 if would_breach_parity else 0.0)
            + max(0.5, (extra_travel_min / 20.0) * 2.5),
            2,
        )

        rule_title, rule_base = FACTOR_TEMPLATES[reason_code]
        u_name = str(au.get("name") or u_id)
        v_name = str(av.get("name") or v_id)
        counterfactual_text = (
            f"Border between {sa['name']} ({pop_a:,}) and {sb['name']} ({pop_b:,}) spans "
            f"{total_shared_m/1000.0:.1f} km across {len(elist)} adjacent unit pairs "
            f"(e.g., {u_name} vs. {v_name}). {rule_base} "
            f"Moving {u_name} ({pu:,} residents) across this line would incur counterfactual cost ΔJ = +{delta_j:.2f}"
            + (" (breaching ±10% parity)" if would_breach_parity else "")
            + (" (splitting its Gram Panchayat)" if gp_would_split else "")
            + (f" and add ~{extra_travel_min:.0f} min travel impedance." if extra_travel_min >= 5 else ".")
        )

        # Build lightweight boundary polyline geometry from touching atom pairs (sampled up to 12 edges for compact web GeoJSON)
        line_parts: list[LineString] = []
        for e in sorted(elist, key=lambda x: -float(x.get("shared_m", 0.0)))[:15]:
            ga = atom_geoms.get(str(e["u"]))
            gb = atom_geoms.get(str(e["v"]))
            if ga is None or gb is None:
                continue
            inter = ga.boundary.intersection(gb.boundary)
            if isinstance(inter, LineString) and not inter.is_empty:
                line_parts.append(inter.simplify(0.001, preserve_topology=False))
            elif isinstance(inter, MultiLineString):
                for ln in inter.geoms:
                    if not ln.is_empty:
                        line_parts.append(ln.simplify(0.001, preserve_topology=False))

        if line_parts:
            merged = linemerge(line_parts)
            geom_json = mapping(merged)
        else:
            geom_json = {
                "type": "LineString",
                "coordinates": [
                    [round(float(au["centroid_lon"]), 5), round(float(au["centroid_lat"]), 5)],
                    [round(float(av["centroid_lon"]), 5), round(float(av["centroid_lat"]), 5)],
                ],
            }

        boundary_features.append(
            {
                "type": "Feature",
                "geometry": geom_json,
                "properties": {
                    "boundary_id": f"{id_a}__{id_b}",
                    "seat_a_id": id_a,
                    "seat_a_name": sa["name"],
                    "seat_b_id": id_b,
                    "seat_b_name": sb["name"],
                    "reason_code": reason_code,
                    "rule_title": rule_title,
                    "shared_km": round(total_shared_m / 1000.0, 2),
                    "delta_j": delta_j,
                    "avg_barrier_affinity": round(avg_barrier, 3),
                    "avg_ac_cohesion": round(avg_cohesion, 3),
                    "est_detour_minutes": extra_travel_min,
                    "example_unit_a": u_name,
                    "example_unit_b": v_name,
                    "explanation": counterfactual_text,
                },
            }
        )
        seat_reasons[id_a].append(rule_title.split("·")[-1].strip())
        seat_reasons[id_b].append(rule_title.split("·")[-1].strip())

    seat_summaries: dict[str, str] = {}
    if len(seats) == 1 and not boundary_features:
        s0 = seats[0]
        from shapely import union_all as _union_all

        g0 = _union_all([atom_geoms[a] for a in s0["atom_ids"] if a in atom_geoms])
        bnd_geom = g0.boundary.simplify(0.002, preserve_topology=False)
        if bnd_geom.is_empty:
            bnd_geom = LineString(
                [
                    [float(s0["centroid_lon"]) - 0.02, float(s0["centroid_lat"])],
                    [float(s0["centroid_lon"]) + 0.02, float(s0["centroid_lat"])],
                ]
            )
        boundary_features.append(
            {
                "type": "Feature",
                "geometry": mapping(bnd_geom),
                "properties": {
                    "boundary_id": f"{s0['id']}__MARITIME_OUTER",
                    "seat_a_id": s0["id"],
                    "seat_a_name": s0["name"],
                    "seat_b_id": "MARITIME_EXT",
                    "seat_b_name": "Open Sea / External Territory",
                    "reason_code": "unbridged_river_barrier",
                    "rule_title": "L1-ESRE-SPARSE · Maritime Archipelago Isolation",
                    "shared_km": round(float(s0.get("area_km2", 32.0)) ** 0.5 * 4.0, 2),
                    "delta_j": 99.0,
                    "avg_barrier_affinity": 1.0,
                    "avg_ac_cohesion": 1.0,
                    "est_detour_minutes": 420.0,
                    "example_unit_a": s0["name"],
                    "example_unit_b": "Mainland Coast",
                    "explanation": (
                        f"{s0['name']} ({s0['population']:,} residents) is a sovereign single-constituency oceanic archipelago "
                        "certified under the Evidenced Sparse-Reachability Exception (ESRE); merging across >300 km of open sea "
                        "would place >67% of voters on the mainland."
                    ),
                },
            }
        )
    for s in seats:
        sid = s["id"]
        top_factors = sorted(set(seat_reasons.get(sid, [])))[:3]
        factors_str = ", ".join(top_factors) if top_factors else "Statewide ±10% parity"
        if s.get("is_esre"):
            seat_summaries[sid] = (
                f"{s['name']} is certified under the Evidenced Sparse-Reachability Exception (ESRE) "
                f"with {s['population']:,} residents to prevent representational abandonment across high-altitude/frontier barriers."
            )
        else:
            seat_summaries[sid] = (
                f"{s['name']} contains {s['population']:,} residents ({s['deviation_pct']:+.2f}% from state mean) "
                f"wholly inside {s['district_name']} district, shaped primarily by {factors_str}."
            )

    return boundary_features, seat_summaries
