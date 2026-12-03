"""Four-level nested Governance-LULC classifier and Spatial Governance Cost Tensor."""

from __future__ import annotations

from dataclasses import dataclass
import math
from typing import Mapping, Any

from .schemas import RuleBundle


@dataclass(frozen=True)
class EdgeGovernanceCost:
    barrier_affinity: float  # [0, 1]: high => natural boundary (good to cut)
    ac_cohesion: float       # >= 0: high => strong reason to keep in same AC
    pc_cohesion: float       # >= 0: high => strong reason to keep in same PC
    dominant_factor: str


def classify_atom_lulc(row: Mapping[str, Any]) -> dict[str, Any]:
    """Derive Governance-LULC shares and primary class from verified physical & statutory layers.

    Uses strictly non-riggable physical and statutory public layers (GatiShakti/MoEFCC WLS & ESZ,
    SOI Forests, CRZ 2019 coastal zones, GSI NGDR Coal/Mineral belts, CWC India-WRIS hydrography,
    Google GEM-15 bare-earth elevation/slope/structure height, DAHD 20th Livestock Census, OSM
    industrial/wetland/pass features, and Census population density — zero self-reported survey
    scores). When post-2027 10m TESSERA v2.1 raster fractions are supplied, this interface accepts
    exact per-class pixel fractions directly.
    """
    area_km2 = max(float(row.get("area_km2", 0.01)), 0.001)
    pop = int(row.get("population", 0))
    density = pop / area_km2
    level_2011 = str(row.get("level_2011", "Village"))
    is_protected = bool(row.get("in_protected_core", False))
    in_esz = bool(row.get("in_eco_sensitive_zone", False))
    in_crz = bool(row.get("in_coastal_crz", False))
    has_mining = bool(row.get("has_mining_belt", False))
    forest_share = min(1.0, max(0.0, float(row.get("forest_share", 0.0))))
    wetland_rann_share = min(1.0, max(0.0, float(row.get("wetland_rann_share", 0.0))))
    irrigation_score = min(1.0, max(0.0, float(row.get("irrigation_score", 0.0))))
    livestock_per_km2 = max(0.0, float(row.get("livestock_per_km2", 0.0)))
    has_industrial_port = bool(row.get("has_industrial_port", False))
    is_high_mountain = bool(row.get("is_high_mountain", False))
    elevation_m = float(row.get("mean_elevation_m", 0.0))
    slope_deg = float(row.get("slope_deg", 0.0))
    struct_h_m = float(row.get("structure_height_m", 0.0))

    # Normalized macro-LULC shares summing to 1.0 aligned to the 14-class Governance-LULC taxonomy
    if level_2011 in ("Ward", "Town") or density >= 1500.0 or (density >= 800.0 and struct_h_m >= 6.0):
        l1_habitation = 0.78 if (density >= 3000 or struct_h_m >= 8.0) else 0.55
        if has_industrial_port and density < 1800.0:
            l2_class = "2A"
        else:
            l2_class = "1A" if (density >= 4000 or struct_h_m >= 9.0) else "1B"
    elif is_protected or level_2011 == "Reserve Forest":
        l1_habitation = 0.02
        l2_class = "5A"
    elif wetland_rann_share >= 0.45:
        l1_habitation = 0.03
        l2_class = "5C"
    elif is_high_mountain or elevation_m >= 3000.0 or (slope_deg >= 22.0 and density < 120.0):
        l1_habitation = 0.04
        l2_class = "5D"
    elif has_mining:
        l1_habitation = 0.12
        l2_class = "2B"
    elif in_crz and pop > 0:
        l1_habitation = 0.14
        l2_class = "3E"
    elif forest_share >= 0.35 or in_esz:
        l1_habitation = 0.08
        l2_class = "4B"
    elif livestock_per_km2 >= 180.0 and irrigation_score < 0.45:
        l1_habitation = 0.08
        l2_class = "4A"
    elif irrigation_score >= 0.55:
        l1_habitation = 0.12
        l2_class = "3A"
    else:
        l1_habitation = 0.10 if pop > 0 else 0.01
        l2_class = "3D" if row.get("touches_major_river", False) and slope_deg < 4.0 else ("1C" if density >= 250 else "3C")

    l1_forest = max(forest_share, 0.75 if is_protected else (0.30 if in_esz else 0.0))
    l1_frontier = max(
        wetland_rann_share,
        0.80 if (is_high_mountain or elevation_m >= 3000.0) else (0.55 if (slope_deg >= 18.0 and density < 120.0) else 0.0),
        0.65 if (density < 15.0 and pop > 0 and irrigation_score < 0.25) else 0.0,
    )
    l1_pastoral = min(0.60, livestock_per_km2 / 500.0) * (1.0 - l1_habitation)
    l1_hydro = 0.18 if in_crz else (0.12 if row.get("touches_major_river", False) or row.get("touches_coast", False) else 0.03)
    rem = max(0.0, 1.0 - min(0.95, l1_habitation + l1_forest + l1_frontier + l1_pastoral + l1_hydro))
    l1_agrarian = rem if l2_class.startswith(("1", "2", "3", "4")) else max(0.02, rem * 0.5)

    total = l1_habitation + l1_agrarian + l1_pastoral + l1_forest + l1_hydro + l1_frontier
    if total <= 0:
        total = 1.0

    # Frontier LULC fraction used in ESRE sparse-region calculation
    frontier_share = (l1_frontier + (l1_forest if is_protected else 0.5 * l1_forest) + 0.5 * l1_pastoral) / total

    return {
        "lulc_primary_l2": l2_class,
        "lulc_l1_habitation": round(l1_habitation / total, 4),
        "lulc_l1_agrarian": round(l1_agrarian / total, 4),
        "lulc_l1_pastoral": round(l1_pastoral / total, 4),
        "lulc_l1_forest": round(l1_forest / total, 4),
        "lulc_l1_hydro": round(l1_hydro / total, 4),
        "lulc_l1_frontier": round(l1_frontier / total, 4),
        "frontier_lulc_share": round(min(1.0, frontier_share), 4),
    }


def compute_edge_governance_cost(
    atom_u: Mapping[str, Any],
    atom_v: Mapping[str, Any],
    edge_attrs: Mapping[str, Any],
    rules: RuleBundle,
) -> EdgeGovernanceCost:
    """Compute barrier affinity and Seventh-Schedule AC/PC cohesion weights for edge (u, v)."""
    mult = rules.level1["hierarchy_and_costs"]["seventh_schedule_multipliers"]
    eco = rules.level2["eco_geographic_profile"]

    unbridged_river = bool(edge_attrs.get("crosses_unbridged_river", False))
    has_bridge = bool(edge_attrs.get("has_highway_bridge", False))
    is_ferry = bool(edge_attrs.get("is_verified_ferry", False))
    crosses_protected = bool(edge_attrs.get("crosses_protected_core", False))
    crosses_high_pass = bool(edge_attrs.get("crosses_high_pass", False))
    road_minutes = float(edge_attrs.get("road_travel_minutes", 15.0))
    has_rail = bool(edge_attrs.get("shared_rail_corridor", False))
    has_nh = bool(edge_attrs.get("shared_nh_corridor", False))
    same_gp = bool(edge_attrs.get("same_gp", False))
    same_sub = bool(edge_attrs.get("same_subdistrict", False))
    crosses_wide_river = bool(edge_attrs.get("crosses_wris_river_poly", False))
    same_wris_subbasin = bool(edge_attrs.get("same_wris_subbasin", False))
    crosses_wris_basin = bool(edge_attrs.get("crosses_wris_basin", False))
    elev_diff_m = float(edge_attrs.get("elev_diff_m", 0.0))
    mid_slope_deg = float(edge_attrs.get("mid_slope_deg", 0.0))
    both_scheduled = bool(atom_u.get("in_scheduled_area", False)) and bool(atom_v.get("in_scheduled_area", False))
    crosses_scheduled = bool(atom_u.get("in_scheduled_area", False)) != bool(atom_v.get("in_scheduled_area", False))

    # 1. Natural barrier cut affinity B_uv in [0, 1]
    barrier = 0.0
    dominant = "population_parity_balance"
    if crosses_high_pass:
        barrier = max(barrier, 0.95)
        dominant = "high_mountain_pass_barrier"
    if (unbridged_river or crosses_wide_river) and not has_bridge:
        base_r = 0.86 if crosses_wide_river else 0.72
        b_river = min(1.0, base_r * float(eco.get("unbridged_river_barrier_bonus", 1.0)))
        if b_river > barrier:
            barrier = b_river
            dominant = "unbridged_river_barrier"
    if crosses_protected:
        b_prot = min(1.0, 0.70 * float(eco.get("protected_forest_barrier_bonus", 1.0)))
        if b_prot > barrier:
            barrier = b_prot
            dominant = "protected_forest_barrier"
    if is_ferry:
        barrier = max(barrier, 0.45)
    # GEM-15 bare-earth escarpment / steep ridge relief barrier
    if elev_diff_m >= 350.0 or mid_slope_deg >= 18.0:
        b_terr = min(0.82, max(0.0, elev_diff_m / 950.0) + max(0.0, mid_slope_deg - 15.0) / 42.0)
        if b_terr > barrier:
            barrier = b_terr
            if barrier >= 0.45:
                dominant = "steep_terrain_escarpment"
    if crosses_wris_basin and barrier < 0.85:
        barrier = min(1.0, barrier + 0.14)
    if crosses_scheduled and barrier < 0.70:
        barrier = min(1.0, barrier + 0.12)

    # 2. Functional cohesion weights weighted by Seventh Schedule multipliers
    # Road accessibility decay: fast road link => high cohesion
    road_factor = math.exp(-road_minutes / 35.0)
    if has_bridge:
        road_factor = min(1.25, road_factor + 0.35)

    # Shared irrigation / agrarian water dependence (State List Entry 17)
    irrig_sim = min(float(atom_u.get("irrigation_score", 0.0)), float(atom_v.get("irrigation_score", 0.0)))
    water_ac = irrig_sim * mult["water_irrigation"]["ac"] * float(eco.get("canal_command_cohesion_boost", 1.0))
    water_pc = irrig_sim * mult["water_irrigation"]["pc"]

    # Shared pastoral grazing commons (State List Entries 15, 18)
    past_sim = math.sqrt(
        max(0.0, float(atom_u.get("lulc_l1_pastoral", 0.0)))
        * max(0.0, float(atom_v.get("lulc_l1_pastoral", 0.0)))
    )
    grazing_ac = past_sim * mult["grazing_commons"]["ac"] * float(eco.get("pastoral_banni_cohesion_boost", 1.0))
    grazing_pc = past_sim * mult["grazing_commons"]["pc"]

    # Community forest livelihood belt (Concurrent Entry 17A) — only when NOT strict protected core barrier
    forest_sim = (
        0.0
        if crosses_protected
        else min(float(atom_u.get("lulc_l1_forest", 0.0)), float(atom_v.get("lulc_l1_forest", 0.0)))
    )
    forest_ac = forest_sim * mult["community_forest_belt"]["ac"]
    forest_pc = forest_sim * mult["community_forest_belt"]["pc"]

    # Shared health/education/APMC service access (State List Entries 6, 28)
    # Asymmetric Governance Coupling ("No Market-Town Donuts"): binds neighbouring villages sharing
    # an APMC mandi, NIC health facility, or UDISE secondary school AND binds rural hinterlands to
    # their adjoining market/service town rather than optimizing naive LULC class similarity.
    shared_apmc = bool(edge_attrs.get("shared_apmc_catchment", False))
    shared_health = bool(edge_attrs.get("shared_health_catchment", False))
    shared_school = bool(edge_attrs.get("shared_school_catchment", False))
    hub_hinterland = bool(edge_attrs.get("hub_hinterland_link", False))
    shared_esz = bool(edge_attrs.get("shared_esz_buffer", False)) and not crosses_protected
    shared_crz = bool(edge_attrs.get("shared_coastal_crz", False))
    shared_mining = bool(edge_attrs.get("shared_mining_belt", False))

    catchment_matches = (0.45 if shared_apmc else 0.0) + (0.30 if shared_health else 0.0) + (0.25 if shared_school else 0.0)
    base_fac = 0.85 if (same_gp or same_sub) else 0.25
    fac_sim = min(1.25, max(base_fac, catchment_matches + (0.35 if hub_hinterland else 0.0) + (0.25 if same_gp else 0.0)))
    service_ac = fac_sim * road_factor * mult["local_health_edu_market"]["ac"] * 0.48
    service_pc = fac_sim * road_factor * mult["local_health_edu_market"]["pc"] * 0.30

    # Eco-Sensitive Zone forest-fringe buffer, CRZ coastal fisheries belt, and GSI mining/extractive belt cohesion
    livelihood_extra_ac = (0.25 if shared_esz else 0.0) + (0.28 if shared_crz else 0.0) + (0.25 if shared_mining else 0.0)
    livelihood_extra_pc = (0.15 if shared_esz else 0.0) + (0.20 if shared_crz else 0.0) + (0.35 if shared_mining else 0.0)

    # Transport & Seventh Schedule Union corridors (Railways Entry 22, NH/Ports Entries 23 & 27)
    road_ac = road_factor * mult["road_transport"]["ac"]
    road_pc = road_factor * mult["road_transport"]["pc"]

    rail_pc = (1.0 if has_rail else 0.0) * mult["rail_corridor"]["pc"]
    port_ind = 1.0 if (atom_u.get("has_industrial_port") or atom_v.get("has_industrial_port")) else 0.0
    nh_port_pc = ((1.0 if has_nh else 0.0) + 0.5 * port_ind) * mult["national_highway_port"]["pc"] * float(
        eco.get("port_industrial_pc_boost", 1.0)
    )
    nh_port_ac = (0.5 if has_nh else 0.0) * mult["national_highway_port"]["ac"]

    # Level-3 verified fact overrides (symmetric statewide formula!)
    fact_types = set(edge_attrs.get("level3_fact_types", ()))
    if "shared_canal_command" in fact_types:
        water_ac += mult["water_irrigation"]["ac"] * 0.8
    if "shared_grazing_common" in fact_types:
        grazing_ac += mult["grazing_commons"]["ac"] * 0.8
    if "shared_facility_catchment" in fact_types:
        service_ac += mult["local_health_edu_market"]["ac"] * 0.8
    if "bridge_crossing" in fact_types:
        barrier = max(0.0, barrier - 0.55)
        road_ac += mult["road_transport"]["ac"] * 0.7
    if "seasonal_closure" in fact_types:
        barrier = min(1.0, barrier + 0.45)

    # Discount cohesion when separated by an unbridged physical barrier
    wris_sub_ac = 0.30 if same_wris_subbasin else 0.0
    wris_sub_pc = 0.55 if same_wris_subbasin else 0.0
    sched_ac = 0.35 if both_scheduled else 0.0
    cohesion_attenuation = max(0.15, 1.0 - 0.80 * barrier)
    ac_cohesion = (
        water_ac + grazing_ac + forest_ac + service_ac + road_ac + nh_port_ac + wris_sub_ac + sched_ac + livelihood_extra_ac
    ) * cohesion_attenuation
    pc_cohesion = (
        water_pc + grazing_pc + forest_pc + service_pc + road_pc + rail_pc + nh_port_pc + wris_sub_pc + livelihood_extra_pc
    ) * max(0.25, 1.0 - 0.55 * barrier)

    # Identify dominant positive factor when not dominated by a physical barrier
    if barrier < 0.40:
        if same_gp:
            dominant = "gp_integrity"
        elif hub_hinterland or (shared_apmc and shared_health and service_ac >= max(water_ac, grazing_ac, forest_ac)):
            dominant = "shared_market_health_catchment"
        elif water_ac >= max(grazing_ac, forest_ac, service_ac) and water_ac > 1.2:
            dominant = "shared_water_irrigation"
        elif grazing_ac >= max(water_ac, forest_ac, service_ac) and grazing_ac > 1.0:
            dominant = "shared_grazing_commons"
        elif shared_crz and barrier < 0.30:
            dominant = "coastal_crz_livelihood"
        elif shared_mining and barrier < 0.30:
            dominant = "mining_extractive_belt"
        elif same_sub:
            dominant = "subdistrict_integrity"
        elif has_bridge or road_ac > 1.4:
            dominant = "road_travel_hub"

    return EdgeGovernanceCost(
        barrier_affinity=round(barrier, 4),
        ac_cohesion=round(ac_cohesion, 4),
        pc_cohesion=round(pc_cohesion, 4),
        dominant_factor=dominant,
    )
