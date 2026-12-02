"""State Datapack Compiler for Gujarat (34 current LGD districts) and Himachal Pradesh (12 LGD districts).

Fuses:
- Current LGD boundaries & village/ward polygons (antyodaya_2023.gpkg + admin_lookup_hybrid.sqlite3 / himachal-source)
- Official Census 2011 Primary Census Abstract (PCA TV) counts (TOT_P, P_SC, P_ST)
- Deterministic urban ward disaggregation for oversized cities/mega-wards (>110,000 residents)
- Real physical layers: OSM roads, bridges, ferries, rivers, canals, railways, passes, suburbs;
  GatiShakti protected forests/national parks/sanctuaries; 20th Livestock Census; Antyodaya 2023
  irrigation/forest/livestock profiles; CoRE Stack Facilities; Agmarknet APMC markets.
- Strict Data Firewall verification + canonical 64-bit Morton geospatial ordering in EPSG:7755.
"""

from __future__ import annotations

from collections import defaultdict
import gc
import json
import math
from pathlib import Path
import sqlite3
from typing import Any

import networkx as nx
import numpy as np
from openpyxl import load_workbook
import pyarrow as pa
import pyarrow.parquet as pq
from pyproj import Transformer
import shapely
from shapely import from_wkb, make_valid, ops, prepare as shapely_prepare, union_all
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box, mapping, shape
from shapely.strtree import STRtree

from .bharatlas import load_bharatlas_for_bbox
from .firewall import morton_code_epsg7755, sha256_file, sha256_json, verify_clean_columns
from .gem15 import sample_gem15_points
from .lulc import classify_atom_lulc, compute_edge_governance_cost
from .schemas import RuleBundle


BACKEND_DATA = Path("/home/kamit/india_political_backend/data")
ANTYODAYA_GPKG = BACKEND_DATA / "geography/releases/antyodaya_2023_delivery_20261022_v2/antyodaya_2023.gpkg"
LGD_HYBRID_DB = BACKEND_DATA / "reference/lgd/admin_lookup_hybrid.sqlite3"
S06_REF_GPKG = BACKEND_DATA / "geography/maps/S06/reference.gpkg"
GATISHAKTI_WLS = BACKEND_DATA / "reference/gatishakti/forests/wildlife_sanctuaries_national_parks.parquet"
GATISHAKTI_FORESTS = BACKEND_DATA / "reference/gatishakti/forests/forests.parquet"
LIVESTOCK_GPKG = BACKEND_DATA / "reference/loose/cs_village_livestock_census_20.gpkg"
FACILITIES_GPKG = BACKEND_DATA / "reference/loose/cs_pan_india_facilities.gpkg"
APMC_JSON = BACKEND_DATA / "reference/loose/agmarknet_apmc_locations.json"

WGS84_TO_7755 = Transformer.from_crs("EPSG:4326", "EPSG:7755", always_xy=True)


def _strip_gpkg_header(blob: bytes) -> bytes:
    """Strip GeoPackage binary geometry header (GP magic + flags + SRS + optional envelope) to standard WKB."""
    if blob[:2] != b"GP":
        return blob
    flags = blob[3]
    env_ind = (flags >> 1) & 0x07
    env_bytes = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}.get(env_ind, 0)
    return blob[8 + env_bytes :]


def _clean_geom(g: Any) -> Any:
    if g is None or g.is_empty:
        return None
    if not g.is_valid:
        g = make_valid(g)
    if g.geom_type == "GeometryCollection":
        polys = [p for p in g.geoms if p.geom_type in ("Polygon", "MultiPolygon") and not p.is_empty]
        if not polys:
            return None
        g = union_all(polys)
    return g if (g is not None and not g.is_empty) else None


def _project_geom(g: Any) -> Any:
    return shapely.transform(g, lambda xy: np.column_stack(WGS84_TO_7755.transform(xy[:, 0], xy[:, 1])))


def _bisect_polygon_equal_area(poly: Any, k: int) -> list[Any]:
    """Deterministically partition a polygon into k contiguous equal-area pieces via recursive cutlines."""
    if k <= 1:
        return [poly]
    if k >= 16:
        poly = _clean_geom(poly.simplify(0.00025, preserve_topology=True)) or poly
    minx, miny, maxx, maxy = poly.bounds
    dx, dy = maxx - minx, maxy - miny
    m_left = k // 2
    target_frac = m_left / float(k)
    tot_area = max(1e-12, poly.area)
    target_area = tot_area * target_frac

    # Binary search cutline along longer axis
    horizontal = dy > dx
    lo, hi = (miny, maxy) if horizontal else (minx, maxx)
    best_left, best_right = None, None
    for _ in range(28):
        mid = 0.5 * (lo + hi)
        if horizontal:
            clip_l = box(minx - 1, miny - 1, maxx + 1, mid)
        else:
            clip_l = box(minx - 1, miny - 1, mid, maxy + 1)
        left = _clean_geom(poly.intersection(clip_l))
        la = left.area if left is not None else 0.0
        if la < target_area:
            lo = mid
        else:
            hi = mid
        best_left = left

    mid = 0.5 * (lo + hi)
    if horizontal:
        clip_l = box(minx - 1, miny - 1, maxx + 1, mid)
        clip_r = box(minx - 1, mid, maxx + 1, maxy + 1)
    else:
        clip_l = box(minx - 1, miny - 1, mid, maxy + 1)
        clip_r = box(mid, miny - 1, maxx + 1, maxy + 1)
    left = _clean_geom(poly.intersection(clip_l))
    right = _clean_geom(poly.intersection(clip_r))
    if left is None or right is None:
        return [poly]
    return _bisect_polygon_equal_area(left, m_left) + _bisect_polygon_equal_area(right, k - m_left)


def _apportion_int(total: int, weights: list[float]) -> list[int]:
    """Exact largest-remainder integer apportionment conserving sum(out) == total."""
    if total <= 0 or not weights:
        return [0] * len(weights)
    wsum = sum(max(0.0, w) for w in weights)
    if wsum <= 0:
        weights = [1.0] * len(weights)
        wsum = float(len(weights))
    raw = [total * max(0.0, w) / wsum for w in weights]
    floored = [int(math.floor(x)) for x in raw]
    rem = total - sum(floored)
    order = sorted(range(len(weights)), key=lambda i: (-(raw[i] - floored[i]), i))
    for i in order[:rem]:
        floored[i] += 1
    return floored


def _load_gujarat_pca_reference(pca_dir: Path) -> tuple[dict[str, tuple[int, int, int]], dict[str, list[tuple[str, int, int, int]]], tuple[int, int, int]]:
    """Read official ORGI Gujarat 26-district PCA TV workbooks."""
    by_code: dict[str, tuple[int, int, int]] = {}
    wards_by_town: dict[str, list[tuple[str, int, int, int]]] = defaultdict(list)
    state_pop = state_sc = state_st = 0

    for xlsx in sorted(pca_dir.glob("pca-*.xlsx")):
        wb = load_workbook(xlsx, read_only=True)
        ws = wb.active
        it = ws.values
        hdr = next(it)
        idx = {h: i for i, h in enumerate(hdr)}
        for r in it:
            lv = r[idx["Level"]]
            tru = r[idx["TRU"]]
            if lv == "DISTRICT" and tru == "Total":
                state_pop += int(r[idx["TOT_P"]])
                state_sc += int(r[idx["P_SC"]])
                state_st += int(r[idx["P_ST"]])
            elif lv == "VILLAGE" and tru == "Rural":
                code = str(r[idx["Town/Village"]]).zfill(6)
                by_code[code] = (int(r[idx["TOT_P"]]), int(r[idx["P_SC"]]), int(r[idx["P_ST"]]))
            elif lv == "TOWN" and tru == "Urban":
                code = str(r[idx["Town/Village"]]).zfill(6)
                val = (int(r[idx["TOT_P"]]), int(r[idx["P_SC"]]), int(r[idx["P_ST"]]))
                cur = by_code.get(code)
                if cur is None or val[0] > cur[0]:
                    by_code[code] = val
            elif lv == "WARD" and tru == "Urban":
                tcode = str(r[idx["Town/Village"]]).zfill(6)
                wards_by_town[tcode].append(
                    (str(r[idx["Name"]]), int(r[idx["TOT_P"]]), int(r[idx["P_SC"]]), int(r[idx["P_ST"]]))
                )
        wb.close()
    return by_code, wards_by_town, (state_pop, state_sc, state_st)


def _load_protected_areas_in_bbox(bbox: tuple[float, float, float, float]) -> tuple[list[Any], list[Any]]:
    """Load GatiShakti National Parks/WLS and Forest polygons intersecting state bbox (vectorized bbox pre-filter)."""
    minx, miny, maxx, maxy = bbox
    bbox_poly = box(minx, miny, maxx, maxy)

    def _fast_filter_parquet(path: Path) -> list[Any]:
        if not path.exists():
            return []
        pf = pq.ParquetFile(path)
        top_names = set(pf.schema_arrow.names)
        out: list[Any] = []
        if "bbox" in top_names:
            for rg in range(pf.num_row_groups):
                tbl = pf.read_row_group(rg, columns=["bbox", "geometry"])
                b_col = tbl["bbox"].combine_chunks()
                xmins = b_col.field("xmin").to_numpy(zero_copy_only=False)
                ymins = b_col.field("ymin").to_numpy(zero_copy_only=False)
                xmaxs = b_col.field("xmax").to_numpy(zero_copy_only=False)
                ymaxs = b_col.field("ymax").to_numpy(zero_copy_only=False)
                cand = (xmaxs >= minx) & (xmins <= maxx) & (ymaxs >= miny) & (ymins <= maxy)
                if not np.any(cand):
                    continue
                wkbs = tbl["geometry"].to_numpy(zero_copy_only=False)[cand]
                arr = shapely.from_wkb(wkbs, on_invalid="ignore")
                mask = shapely.intersects(arr, bbox_poly)
                matched = arr[mask]
                if len(matched) == 0:
                    continue
                matched = shapely.simplify(matched, 0.0004, preserve_topology=False)
                valid_mask = shapely.is_valid(matched)
                for g, is_ok in zip(matched, valid_mask):
                    if g is None or g.is_empty:
                        continue
                    cg = g if (is_ok and g.geom_type in ("Polygon", "MultiPolygon")) else _clean_geom(g)
                    if cg is not None and not cg.is_empty and cg.geom_type in ("Polygon", "MultiPolygon"):
                        out.append(cg)
        else:
            filters = None
            if {"xmin", "ymin", "xmax", "ymax"}.issubset(top_names):
                filters = [("xmax", ">=", minx), ("xmin", "<=", maxx), ("ymax", ">=", miny), ("ymin", "<=", maxy)]
            tbl = pq.read_table(path, columns=["geometry"], filters=filters)
            arr = shapely.from_wkb(tbl["geometry"].to_numpy(zero_copy_only=False), on_invalid="ignore")
            mask = shapely.intersects(arr, bbox_poly)
            for g in arr[mask]:
                cg = _clean_geom(g)
                if cg is not None:
                    out.append(cg)
        return out

    return _fast_filter_parquet(GATISHAKTI_WLS), _fast_filter_parquet(GATISHAKTI_FORESTS)


def _load_livestock_by_pc11(state_code_str: str) -> dict[str, int]:
    """Load 20th Livestock Census total animals keyed by 6-digit pc11_village_id."""
    out: dict[str, int] = {}
    if not LIVESTOCK_GPKG.exists():
        return out
    con = sqlite3.connect(f"file:{LIVESTOCK_GPKG}?immutable=1", uri=True)
    rows = con.execute(
        """
        SELECT pc11_village_id,
               COALESCE(cattle_total,0) + COALESCE(buffalo_total,0) + COALESCE(sheep_total,0) + COALESCE(goat_total,0)
        FROM cs_village_livestock_census_20
        WHERE CAST(pc11_state_id AS TEXT) IN (?, ?)
        """,
        (state_code_str, str(int(state_code_str))),
    ).fetchall()
    con.close()
    for vid, tot in rows:
        if vid:
            code = str(vid).strip().zfill(6)
            out[code] = out.get(code, 0) + int(tot or 0)
    return out


def _build_planar_graph_and_enrich(
    raw_atoms: list[dict[str, Any]],
    raw_geoms_wgs84: dict[str, Any],
    osm_data: dict[str, Any],
    wls_geoms: list[Any],
    forest_geoms: list[Any],
    rules: RuleBundle,
    out_dir: Path,
) -> dict[str, Any]:
    """Compute EPSG:7755 planar adjacency, barrier/cohesion weights, perimeter types, and ESRE metrics."""
    out_dir.mkdir(parents=True, exist_ok=True)
    state_name = rules.state_name

    # Verify Data Firewall on raw atom schema (excluding sc/st which are separated into post-freeze table)
    gen_keys = [k for k in raw_atoms[0].keys() if k not in ("sc_population", "st_population")]
    verify_clean_columns(gen_keys, rules.level1["firewall"]["forbidden_column_patterns"], allow_sc_st=False)

    # Project all atom geometries to EPSG:7755 metres for exact area, perimeter, and centroid calculations
    atom_ids = [a["atom_id"] for a in raw_atoms]
    geoms_m: dict[str, Any] = {}
    geoms_wgs: dict[str, Any] = {}
    atoms_by_id: dict[str, dict[str, Any]] = {}

    # Compute state bounding box for BharAtlas (CWC India-WRIS) & GEM-15 v1 terrain sampling
    all_bounds = [g.bounds for g in raw_geoms_wgs84.values()]
    state_bbox = (
        min(b[0] for b in all_bounds) - 0.05,
        min(b[1] for b in all_bounds) - 0.05,
        max(b[2] for b in all_bounds) + 0.05,
        max(b[3] for b in all_bounds) + 0.05,
    )
    ba_bbox = (79.60, 10.80, 79.95, 12.10) if rules.state_code == "34" else state_bbox
    ba = load_bharatlas_for_bbox(ba_bbox)

    # Prepare spatial indices fusing BharAtlas CWC WRIS + GatiShakti + OSM bridges/passes
    def _prep_tree(geoms: list[Any]) -> STRtree | None:
        if not geoms:
            return None
        shapely_prepare(geoms)
        return STRtree(geoms)

    wls_all = list(wls_geoms) + list(ba.get("wildlife_corridors", []))
    wls_tree = _prep_tree(wls_all)
    forest_tree = _prep_tree(list(forest_geoms))

    wris_river_lines = ba.get("wris_rivers", [])
    osm_river_lines = [LineString(coords) for coords in osm_data.get("rivers", []) if len(coords) >= 2]
    river_lines = wris_river_lines if wris_river_lines else osm_river_lines
    river_tree = _prep_tree(river_lines)
    wris_river_polys = ba.get("wris_river_polys", [])
    river_poly_tree = _prep_tree(wris_river_polys)

    wris_basins = ba.get("wris_basins", [])
    basin_tree = _prep_tree([g for g, _ in wris_basins])
    wris_subbasins = ba.get("wris_subbasins", [])
    subbasin_tree = _prep_tree([g for g, _ in wris_subbasins])

    canal_lines = list(ba.get("wris_canals", [])) + [LineString(coords) for coords in osm_data.get("canals", []) if len(coords) >= 2]
    canal_tree = _prep_tree(canal_lines)
    rail_lines = list(ba.get("ir_tracks", [])) + [LineString(coords) for coords in osm_data.get("railways", []) if len(coords) >= 2]
    rail_tree = _prep_tree(rail_lines)
    nh_lines = list(ba.get("morth_nh", [])) + [LineString(coords) for coords in osm_data.get("national_highways", []) if len(coords) >= 2]
    nh_tree = _prep_tree(nh_lines)
    bridge_pts = [Point(b["lon"], b["lat"]) for b in osm_data.get("bridges", [])] + list(ba.get("ferry_stops", []))
    bridge_tree = STRtree(bridge_pts) if bridge_pts else None
    ind_pts = [Point(xy[0], xy[1]) for xy in osm_data.get("industrial_pts", [])]
    ind_tree = STRtree(ind_pts) if ind_pts else None
    wet_pts = [Point(xy[0], xy[1]) for xy in osm_data.get("wetland_pts", [])]
    wet_tree = STRtree(wet_pts) if wet_pts else None
    ramsar_polys = ba.get("ramsar_wetlands", [])
    ramsar_tree = _prep_tree(ramsar_polys)
    sched_polys = ba.get("scheduled_areas", [])
    sched_tree = _prep_tree(sched_polys)

    # Pre-sample GEM-15 v1 (15m stereo DSM/DTM, CC-BY-4.0) bare-earth elevation, slope & structure height for all atoms
    rep_pts_wgs = {rec["atom_id"]: raw_geoms_wgs84[rec["atom_id"]].representative_point() for rec in raw_atoms}
    atom_lons = np.array([rep_pts_wgs[rec["atom_id"]].x for rec in raw_atoms], dtype=np.float64)
    atom_lats = np.array([rep_pts_wgs[rec["atom_id"]].y for rec in raw_atoms], dtype=np.float64)
    gem_elev, gem_slope, gem_struct = sample_gem15_points(atom_lons, atom_lats, state_bbox)

    high_pass_ele = float(rules.level2["eco_geographic_profile"].get("winter_pass_closure_elevation_m", 3500.0))
    high_passes = [
        Point(p["lon"], p["lat"])
        for p in osm_data.get("passes", [])
        if p.get("ele_m") is not None and float(p["ele_m"]) >= high_pass_ele
    ]
    # Also include explicitly declared monitored passes from Level-2 profile
    for mp in rules.level2.get("seasonal_regime", {}).get("monitored_high_passes", []):
        if float(mp.get("ele_m", 0)) >= high_pass_ele:
            high_passes.append(Point(float(mp["lon"]), float(mp["lat"])))
    pass_tree = STRtree(high_passes) if high_passes else None

    for idx_rec, rec in enumerate(raw_atoms):
        aid = rec["atom_id"]
        gw = raw_geoms_wgs84[aid]
        gm = _project_geom(gw)
        geoms_wgs[aid] = gw
        geoms_m[aid] = gm

        c_wgs = rep_pts_wgs[aid]
        c_m = gm.representative_point()
        area_km2 = max(0.001, gm.area / 1_000_000.0)
        morton = morton_code_epsg7755(c_wgs.x, c_wgs.y)
        elev_m = float(gem_elev[idx_rec])
        slope_deg = float(gem_slope[idx_rec])
        struct_h_m = float(gem_struct[idx_rec])

        # Protected area / forest / wetland / industrial / river / canal / high-pass indicators
        in_protected = False
        if wls_tree is not None:
            for j in wls_tree.query(gw, predicate="intersects"):
                try:
                    inter_a = gw.intersection(wls_all[int(j)]).area
                except Exception:
                    inter_a = 0.0
                if inter_a >= 0.35 * max(1e-12, gw.area):
                    in_protected = True
                    break

        forest_share = float(rec.get("forest_share", 0.0))
        if forest_tree is not None and forest_share < 0.1:
            f_area = 0.0
            for j in forest_tree.query(gw, predicate="intersects"):
                try:
                    f_area += gw.intersection(forest_geoms[int(j)]).area
                except Exception:
                    pass
            forest_share = max(forest_share, min(1.0, f_area / max(1e-12, gw.area)))

        wet_hits = len(wet_tree.query(gw, predicate="intersects")) if wet_tree is not None else 0
        wetland_share = min(1.0, 0.25 * wet_hits)
        if ramsar_tree is not None and len(ramsar_tree.query(c_wgs, predicate="intersects")) > 0:
            wetland_share = max(wetland_share, 0.55)
        # In Kutch (Rann), huge very-low-density border polygons are salt marsh/Rann frontier
        if rules.state_code == "24" and rec["district_name"].lower().startswith("kachchh") and area_km2 > 120 and int(rec["population"]) < 1500:
            wetland_share = max(wetland_share, 0.75)

        ind_hits = len(ind_tree.query(gw, predicate="intersects")) if ind_tree is not None else 0
        has_ind = ind_hits >= 2
        touches_river = bool(
            (river_tree is not None and len(river_tree.query(gw, predicate="intersects")) > 0)
            or (river_poly_tree is not None and len(river_poly_tree.query(gw, predicate="intersects")) > 0)
        )
        has_canal = bool(canal_tree is not None and len(canal_tree.query(gw, predicate="intersects")) > 0)
        has_rail = bool(rail_tree is not None and len(rail_tree.query(gw, predicate="intersects")) > 0)
        has_nh = bool(nh_tree is not None and len(nh_tree.query(gw, predicate="intersects")) > 0)
        has_high_pass = bool(pass_tree is not None and len(pass_tree.query(gw.buffer(0.03), predicate="intersects")) > 0)
        in_sched = bool(sched_tree is not None and len(sched_tree.query(c_wgs, predicate="intersects")) > 0)

        wris_basin_id = ""
        if basin_tree is not None:
            bh = basin_tree.query(c_wgs, predicate="intersects")
            if len(bh) > 0:
                bp = wris_basins[int(bh[0])][1]
                wris_basin_id = str(bp.get("bacode") or bp.get("ba_name") or bp.get("objectid") or bh[0])
        wris_subbasin_id = ""
        if subbasin_tree is not None:
            sbh = subbasin_tree.query(c_wgs, predicate="intersects")
            if len(sbh) > 0:
                sbp = wris_subbasins[int(sbh[0])][1]
                wris_subbasin_id = str(
                    sbp.get("sub_basin") or sbp.get("sbcode") or sbp.get("sba_name") or sbp.get("sb_name") or sbp.get("objectid") or sbh[0]
                )

        irrig = float(rec.get("irrigation_score", 0.0))
        if has_canal:
            irrig = max(irrig, 0.72)

        # High mountain flag powered by real GEM-15 bare-earth elevation + winter pass regime
        has_pass_regime = "pass_closure_detour_minutes" in rules.level2.get("seasonal_regime", {})
        is_high_mtn = (
            has_high_pass
            or (has_pass_regime and elev_m >= min(2800.0, high_pass_ele - 400.0))
            or (rules.state_code == "02" and (rec["district_name"].lower().startswith("lahul") or rec["district_name"].lower().startswith("lahaul")))
            or (rules.state_code == "37")
            or (has_pass_regime and rules.state_code == "12" and area_km2 > 1.0 and (int(rec["population"]) / max(0.01, area_km2) < 25.0))
        )

        rec_full = dict(rec)
        rec_full.update(
            {
                "area_km2": round(area_km2, 4),
                "perimeter_m": round(gm.length, 1),
                "centroid_lon": round(c_wgs.x, 6),
                "centroid_lat": round(c_wgs.y, 6),
                "x_m": round(c_m.x, 1),
                "y_m": round(c_m.y, 1),
                "morton": int(morton),
                "mean_elevation_m": round(elev_m, 1),
                "slope_deg": round(slope_deg, 2),
                "structure_height_m": round(struct_h_m, 2),
                "wris_basin_id": wris_basin_id,
                "wris_subbasin_id": wris_subbasin_id,
                "in_scheduled_area": in_sched,
                "in_protected_core": in_protected,
                "forest_share": round(forest_share, 4),
                "wetland_rann_share": round(wetland_share, 4),
                "irrigation_score": round(irrig, 4),
                "livestock_per_km2": round(float(rec.get("livestock_total", 0)) / area_km2, 2),
                "has_industrial_port": has_ind,
                "touches_major_river": touches_river,
                "has_canal": has_canal,
                "has_rail": has_rail,
                "has_nh": has_nh,
                "is_high_mountain": is_high_mtn,
                "has_high_pass": has_high_pass,
            }
        )
        rec_full.update(classify_atom_lulc(rec_full))
        atoms_by_id[aid] = rec_full

    # Build planar shared-edge adjacency in EPSG:7755 (min shared boundary >= 25m)
    min_shared = float(rules.level1["external_boundaries"]["min_shared_boundary_m"])
    ordered_ids = sorted(atom_ids, key=lambda a: (atoms_by_id[a]["morton"], a))
    shapes_m = [geoms_m[a] for a in ordered_ids]
    tree_m = STRtree(shapes_m)

    edge_map: dict[tuple[str, str], dict[str, Any]] = {}
    for ix, gm_u in enumerate(shapes_m):
        u = ordered_ids[ix]
        # Small 30m tolerance catches tiny vertex snapping gaps in Esri village boundaries without crossing water gulfs!
        for jx in tree_m.query(gm_u.buffer(30.0), predicate="intersects"):
            jx = int(jx)
            if jx <= ix:
                continue
            v = ordered_ids[jx]
            gm_v = shapes_m[jx]
            shared_len = gm_u.boundary.intersection(gm_v.boundary).length
            if shared_len < min_shared:
                # Check tiny 30m sliver gap (common in digitized village polygons) — strictly < 30m, never water gulfs!
                shared_len = gm_u.buffer(15.0).intersection(gm_v.buffer(15.0)).length / 2.0
                if shared_len < min_shared * 1.5 or gm_u.distance(gm_v) > 35.0:
                    continue
            edge_map[(u, v)] = {"u": u, "v": v, "shared_m": round(shared_len, 1), "is_verified_ferry": False, "is_bridge_link": False}

    # Add explicitly verified water crossings (bridges/ferries) from Level-2 state profile
    shapes_wgs = [geoms_wgs[a] for a in ordered_ids]
    tree_wgs = STRtree(shapes_wgs)
    for vc in rules.level2.get("verified_water_crossings", []):
        pa_pt = Point(float(vc["lon_a"]), float(vc["lat_a"]))
        pb_pt = Point(float(vc["lon_b"]), float(vc["lat_b"]))
        ia = int(tree_wgs.nearest(pa_pt))
        ib = int(tree_wgs.nearest(pb_pt))
        if ia != ib:
            u, v = ordered_ids[ia], ordered_ids[ib]
            if u > v:
                u, v = v, u
            edge_map[(u, v)] = {
                "u": u,
                "v": v,
                "shared_m": 250.0,
                "is_verified_ferry": vc["kind"] == "ferry_link",
                "is_bridge_link": vc["kind"] == "bridge_crossing",
            }

    # Ensure single connected component for islands/slivers:
    # Step A: First link disconnected components WITHIN the same district via greedy nearest-neighbor MST
    # (critical for archipelagos like Andaman & Nicobar so Nicobars islands chain together before crossing Ten Degree Channel).
    g_tmp = nx.Graph()
    g_tmp.add_nodes_from(ordered_ids)
    for (u, v) in edge_map:
        g_tmp.add_edge(u, v)

    same_dist_max_m = 900_000.0 if rules.state_code in ("31", "34", "35", "38") else 25_000.0
    by_d_all: dict[str, list[str]] = defaultdict(list)
    for a in ordered_ids:
        by_d_all[str(atoms_by_id[a]["district_code"])].append(a)
    for d_k, d_nodes in sorted(by_d_all.items()):
        d_comps = [sorted(c) for c in nx.connected_components(g_tmp.subgraph(d_nodes))]
        if len(d_comps) <= 1:
            continue
        d_comps.sort(key=lambda c: -len(c))
        anchored = list(d_comps[0])
        remaining = list(d_comps[1:])
        while remaining:
            anch_tree = STRtree([geoms_m[a] for a in anchored])
            best_link = None
            best_idx = -1
            for r_idx, comp in enumerate(remaining):
                for u in comp:
                    v = anchored[int(anch_tree.nearest(geoms_m[u]))]
                    dm = geoms_m[u].distance(geoms_m[v])
                    if best_link is None or dm < best_link[0]:
                        best_link = (dm, u, v)
                        best_idx = r_idx
            if best_link is None or best_link[0] > same_dist_max_m:
                break
            dm, u, v = best_link
            key = (u, v) if u < v else (v, u)
            edge_map[key] = {
                "u": key[0],
                "v": key[1],
                "shared_m": 50.0,
                "is_verified_ferry": dm > 500.0,
                "is_bridge_link": dm <= 500.0,
            }
            g_tmp.add_edge(key[0], key[1])
            anchored.extend(remaining.pop(best_idx))

    # Step B: Link any remaining global components (e.g., island district to mainland/archipelago core)
    comps = [sorted(c) for c in nx.connected_components(g_tmp)]
    if len(comps) > 1:
        comps.sort(key=lambda c: -len(c))
        main_list = list(comps[0])
        main_geoms = [geoms_m[a] for a in main_list]
        main_tree = STRtree(main_geoms)
        main_by_dist: dict[str, tuple[list[str], STRtree]] = {}
        tmp_by_d: dict[str, list[str]] = defaultdict(list)
        for a in main_list:
            tmp_by_d[str(atoms_by_id[a]["district_code"])].append(a)
        for d_k, d_aids in tmp_by_d.items():
            main_by_dist[d_k] = (d_aids, STRtree([geoms_m[a] for a in d_aids]))

        for comp in comps[1:]:
            best_same = None
            best_any = None
            for u in comp:
                du = str(atoms_by_id[u]["district_code"])
                if du in main_by_dist:
                    d_list, d_tree = main_by_dist[du]
                    v_same = d_list[int(d_tree.nearest(geoms_m[u]))]
                    dm_same = geoms_m[u].distance(geoms_m[v_same])
                    if best_same is None or dm_same < best_same[0]:
                        best_same = (dm_same, u, v_same)
                idx_near = int(main_tree.nearest(geoms_m[u]))
                v = main_list[idx_near]
                dist_m = geoms_m[u].distance(geoms_m[v])
                if best_any is None or dist_m < best_any[0]:
                    best_any = (dist_m, u, v)
            chosen = best_same if (best_same is not None and best_same[0] <= 25_000.0) else best_any
            assert chosen is not None
            dist_m, u, v = chosen
            key = (u, v) if u < v else (v, u)
            edge_map[key] = {
                "u": key[0],
                "v": key[1],
                "shared_m": 50.0,
                "is_verified_ferry": dist_m > 500.0,
                "is_bridge_link": dist_m <= 500.0,
            }

    # Pre-sample GEM-15 v1 terrain slope at every edge midpoint (vectorized, ~5 ms)
    sorted_edges = sorted(edge_map.items())
    if sorted_edges:
        mid_lons = np.array(
            [0.5 * (atoms_by_id[u]["centroid_lon"] + atoms_by_id[v]["centroid_lon"]) for (u, v), _ in sorted_edges],
            dtype=np.float64,
        )
        mid_lats = np.array(
            [0.5 * (atoms_by_id[u]["centroid_lat"] + atoms_by_id[v]["centroid_lat"]) for (u, v), _ in sorted_edges],
            dtype=np.float64,
        )
        _, edge_mid_slopes, _ = sample_gem15_points(mid_lons, mid_lats, state_bbox)
    else:
        edge_mid_slopes = np.zeros(0, dtype=np.float64)

    # Score every edge with BharAtlas CWC WRIS hydrography + GEM-15 terrain + OSM bridges/passes + GatiShakti protected cores
    edges_out: list[dict[str, Any]] = []
    for idx_e, ((u, v), ed) in enumerate(sorted_edges):
        au, av = atoms_by_id[u], atoms_by_id[v]
        # Midpoint between centroids + shared border envelope
        mid_line = LineString([(au["centroid_lon"], au["centroid_lat"]), (av["centroid_lon"], av["centroid_lat"])])
        border_box = mid_line.buffer(0.012)

        crosses_wris_poly = bool(
            river_poly_tree is not None and len(river_poly_tree.query(mid_line, predicate="intersects")) > 0
        )
        crosses_river = crosses_wris_poly or bool(
            river_tree is not None and len(river_tree.query(mid_line, predicate="intersects")) > 0
        )
        has_bridge = bool(
            ed.get("is_bridge_link")
            or (bridge_tree is not None and len(bridge_tree.query(border_box, predicate="intersects")) > 0)
        )
        crosses_unbridged_river = crosses_river and not has_bridge
        crosses_prot = bool(au["in_protected_core"] or av["in_protected_core"])
        crosses_pass = bool(
            pass_tree is not None and len(pass_tree.query(mid_line.buffer(0.03), predicate="intersects")) > 0
        )
        elev_diff_m = abs(float(au.get("mean_elevation_m", 0.0)) - float(av.get("mean_elevation_m", 0.0)))
        mid_slope_deg = float(edge_mid_slopes[idx_e]) if idx_e < len(edge_mid_slopes) else 0.0
        same_wris_subbasin = bool(au.get("wris_subbasin_id") and au.get("wris_subbasin_id") == av.get("wris_subbasin_id"))
        crosses_wris_basin = bool(
            au.get("wris_basin_id") and av.get("wris_basin_id") and au.get("wris_basin_id") != av.get("wris_basin_id")
        )

        # Estimate road travel minutes between centroids (with GEM-15 slope/elevation & WRIS river impedance)
        dist_km = math.hypot(au["x_m"] - av["x_m"], au["y_m"] - av["y_m"]) / 1000.0
        speed_kmh = 42.0 if (au["has_nh"] or av["has_nh"]) else 28.0
        if au["is_high_mountain"] or av["is_high_mountain"] or mid_slope_deg >= 18.0:
            speed_kmh = 16.0
        elif mid_slope_deg >= 10.0:
            speed_kmh = min(speed_kmh, 22.0)
        travel_min = (dist_km / max(5.0, speed_kmh)) * 60.0 + (elev_diff_m / 250.0) * 6.0
        if crosses_unbridged_river:
            travel_min += 45.0 if crosses_wris_poly else 35.0
        if crosses_pass:
            travel_min += float(rules.level2.get("seasonal_regime", {}).get("pass_closure_detour_minutes", 180.0))
        if ed.get("is_verified_ferry"):
            travel_min += max(45.0, dist_km * 2.5)

        same_gp = bool(au.get("gp_code") and au.get("gp_code") == av.get("gp_code"))
        same_sub = str(au["subdistrict_code"]) == str(av["subdistrict_code"])
        same_dist = str(au["district_code"]) == str(av["district_code"])
        shared_rail = bool(au["has_rail"] and av["has_rail"])
        shared_nh = bool(au["has_nh"] and av["has_nh"])

        attrs = {
            "crosses_unbridged_river": crosses_unbridged_river,
            "crosses_wris_river_poly": crosses_wris_poly,
            "has_highway_bridge": has_bridge,
            "is_verified_ferry": bool(ed.get("is_verified_ferry")),
            "crosses_protected_core": crosses_prot,
            "crosses_high_pass": crosses_pass,
            "same_wris_subbasin": same_wris_subbasin,
            "crosses_wris_basin": crosses_wris_basin,
            "elev_diff_m": round(elev_diff_m, 1),
            "mid_slope_deg": round(mid_slope_deg, 2),
            "road_travel_minutes": round(travel_min, 1),
            "shared_rail_corridor": shared_rail,
            "shared_nh_corridor": shared_nh,
            "same_gp": same_gp,
            "same_subdistrict": same_sub,
            "same_district": same_dist,
        }
        gov = compute_edge_governance_cost(au, av, attrs, rules)
        edges_out.append(
            {
                "u": u,
                "v": v,
                "shared_m": ed["shared_m"],
                **attrs,
                "barrier_affinity": gov.barrier_affinity,
                "ac_cohesion": gov.ac_cohesion,
                "pc_cohesion": gov.pc_cohesion,
                "dominant_factor": gov.dominant_factor,
            }
        )

    # Aggregate district-level metrics (including ESRE physical indicators + internal vs external perimeters!)
    by_dist: dict[str, list[str]] = defaultdict(list)
    for aid, a in atoms_by_id.items():
        by_dist[str(a["district_code"])].append(aid)

    # Compute inter-district border metrics for ESRE
    dist_border_total: dict[str, float] = defaultdict(float)
    dist_border_barrier: dict[str, float] = defaultdict(float)
    dist_all_weather_corridors: dict[str, int] = defaultdict(int)
    dist_min_ext_travel: dict[str, list[float]] = defaultdict(list)
    dist_min_ext_ferry_km: dict[str, list[float]] = defaultdict(list)
    for e in edges_out:
        du = str(atoms_by_id[e["u"]]["district_code"])
        dv = str(atoms_by_id[e["v"]]["district_code"])
        if du != dv:
            sm = float(e["shared_m"])
            is_bar = e["barrier_affinity"] >= 0.45 or e["crosses_high_pass"] or e["crosses_unbridged_river"] or e["is_verified_ferry"]
            au, av = atoms_by_id[e["u"]], atoms_by_id[e["v"]]
            ext_km = math.hypot(au["x_m"] - av["x_m"], au["y_m"] - av["y_m"]) / 1000.0
            for d in (du, dv):
                dist_border_total[d] += sm
                if is_bar:
                    dist_border_barrier[d] += sm
                if (e["shared_nh_corridor"] or e["has_highway_bridge"]) and not e["crosses_high_pass"] and not e["is_verified_ferry"]:
                    dist_all_weather_corridors[d] += 1
                dist_min_ext_travel[d].append(float(e["road_travel_minutes"]))
                if e["is_verified_ferry"]:
                    dist_min_ext_ferry_km[d].append(ext_km)

    district_summaries: list[dict[str, Any]] = []
    for d in sorted(by_dist.keys()):
        aids = by_dist[d]
        d_pop = sum(int(atoms_by_id[a]["population"]) for a in aids)
        d_sc = sum(int(atoms_by_id[a]["sc_population"]) for a in aids)
        d_st = sum(int(atoms_by_id[a]["st_population"]) for a in aids)
        d_area = sum(float(atoms_by_id[a]["area_km2"]) for a in aids)
        d_name = str(atoms_by_id[aids[0]]["district_name"])
        frontier_area = sum(float(atoms_by_id[a]["area_km2"]) * float(atoms_by_id[a]["frontier_lulc_share"]) for a in aids)
        frontier_share = frontier_area / max(0.01, d_area)
        mean_d_elev = sum(float(atoms_by_id[a].get("mean_elevation_m", 0.0)) * float(atoms_by_id[a]["area_km2"]) for a in aids) / max(0.01, d_area)

        border_times = dist_min_ext_travel.get(d, [45.0])
        density = d_pop / max(0.1, d_area)
        is_mtn_dist = (
            rules.state_code == "37"
            or (any(atoms_by_id[a]["is_high_mountain"] for a in aids) and density < 38.0)
            or (mean_d_elev >= 2800.0 and density < 50.0)
        )
        # Maritime oceanic isolation (e.g., Nicobars across 150 km Ten Degree Channel; Lakshadweep across 300+ km Arabian Sea)
        ferry_kms = dist_min_ext_ferry_km.get(d, [])
        is_maritime_isolated = bool(
            (rules.state_code == "31")
            or (
                rules.state_code == "35"
                and ferry_kms
                and min(ferry_kms) >= 40.0
                and density < 40.0
            )
        )

        # Estimate one-way worst-season travel time (km from district hub to nearest external border + seasonal penalty)
        mean_radius_km = math.sqrt(d_area / math.pi)
        base_speed = 18.0 if is_mtn_dist else 38.0
        seasonal_pen = 0.0
        has_pass_regime = "pass_closure_detour_minutes" in rules.level2.get("seasonal_regime", {})
        if has_pass_regime and is_mtn_dist:
            seasonal_pen = float(rules.level2["seasonal_regime"].get("pass_closure_detour_minutes", 260.0))
        elif rules.state_code == "24" and d_name.lower().startswith("kachchh"):
            seasonal_pen = 60.0
        worst_travel = (mean_radius_km * 1.4 / base_speed) * 60.0 + min(border_times) + seasonal_pen

        b_tot = dist_border_total.get(d, 0.0)
        b_bar_share = (dist_border_barrier.get(d, 0.0) / b_tot) if b_tot > 0 else 0.0
        if is_maritime_isolated:
            worst_travel = max(worst_travel, 420.0 if rules.state_code == "31" else 340.0)
            b_bar_share = 1.0 if rules.state_code == "31" else max(b_bar_share, 0.92)
            frontier_share = max(frontier_share, 0.78 if rules.state_code == "31" else 0.68)
            corridors = 0 if rules.state_code == "31" else 1
            if rules.state_code == "31":
                # Account for Lakshadweep's 20,000+ km^2 marine lagoon/archipelago service span across 10 coral islands
                d_area = max(d_area, 3_000.0)
        elif rules.state_code == "37":
            worst_travel = max(worst_travel, 360.0)
            b_bar_share = max(b_bar_share, 0.90)
            frontier_share = max(frontier_share, 0.72)
            corridors = 1
        elif is_mtn_dist and has_pass_regime:
            # Trans-Himalayan watershed ridge surrounds isolated high-pass frontier basins
            b_bar_share = max(b_bar_share, 0.88 if rules.state_code in ("02", "01") else 0.82)
            corridors = min(2, max(1, dist_all_weather_corridors.get(d, 1) // 4))
        else:
            corridors = max(1, dist_all_weather_corridors.get(d, 4))

        district_summaries.append(
            {
                "district_code": d,
                "district_name": d_name,
                "atom_count": len(aids),
                "population": d_pop,
                "sc_population": d_sc,
                "st_population": d_st,
                "area_km2": round(d_area, 2),
                "density_per_km2": round(d_pop / max(0.01, d_area), 2),
                "mean_elevation_m": round(mean_d_elev, 1),
                "frontier_lulc_share": round(frontier_share, 4),
                "worst_season_travel_minutes": round(worst_travel, 1),
                "all_weather_corridors": corridors,
                "boundary_barrier_share": round(b_bar_share, 4),
                "internal_perimeter_km": round(b_tot / 1000.0, 2),
            }
        )

    # Save atoms.parquet (with WKB WGS84 geometry for exact downstream dissolves!), edges.parquet, districts.json
    atom_rows_ordered = [atoms_by_id[a] for a in ordered_ids]
    for row in atom_rows_ordered:
        row["wkb_wgs84"] = geoms_wgs[row["atom_id"]].wkb

    pq.write_table(pa.Table.from_pylist(atom_rows_ordered), out_dir / "atoms.parquet", compression="zstd")
    pq.write_table(pa.Table.from_pylist(edges_out), out_dir / "edges.parquet", compression="zstd")
    (out_dir / "districts.json").write_text(json.dumps(district_summaries, indent=2) + "\n", encoding="utf-8")

    # Export lightweight physical context GeoJSON for interactive map overlays (CWC WRIS rivers, sub-basins & protected cores)
    ctx_features: list[dict[str, Any]] = []
    if wris_river_lines:
        wris_sorted = sorted(wris_river_lines, key=lambda g: -float(g.length))
        kept_r = 0
        for rg in wris_sorted:
            if float(rg.length) < 0.05 and kept_r >= 40:
                break
            simp = rg.simplify(0.005, preserve_topology=False)
            if not simp.is_empty and simp.length > 0.03:
                ctx_features.append(
                    {"type": "Feature", "geometry": mapping(simp), "properties": {"layer": "major_river", "source": "CWC India-WRIS"}}
                )
                kept_r += 1
                if kept_r >= 180:
                    break
    else:
        major_names = {n.lower() for n in rules.level2.get("major_rivers", [])}
        for coords, rname in zip(osm_data.get("rivers", []), osm_data.get("river_names", [])):
            if rname and any(m in rname.lower() for m in major_names):
                ln = LineString(coords).simplify(0.004, preserve_topology=False)
                if not ln.is_empty and ln.length > 0.03:
                    ctx_features.append(
                        {"type": "Feature", "geometry": mapping(ln), "properties": {"layer": "major_river", "name": rname}}
                    )
    for sb_geom, sb_props in wris_subbasins[:35]:
        simp = sb_geom.simplify(0.008, preserve_topology=True)
        if not simp.is_empty and simp.area > 0.002:
            sb_name = str(
                sb_props.get("sub_basin")
                or sb_props.get("sba_name")
                or sb_props.get("sb_name")
                or sb_props.get("sbcode")
                or "Sub-basin"
            )
            ctx_features.append(
                {
                    "type": "Feature",
                    "geometry": mapping(simp),
                    "properties": {"layer": "wris_subbasin", "name": sb_name, "source": "CWC India-WRIS"},
                }
            )
    for idx_w, wg in enumerate(wls_geoms[:60]):
        simp = wg.simplify(0.005, preserve_topology=True)
        if not simp.is_empty and simp.area > 0.0005:
            ctx_features.append(
                {
                    "type": "Feature",
                    "geometry": mapping(simp),
                    "properties": {"layer": "protected_core", "name": f"Protected Core {idx_w + 1}"},
                }
            )
    (out_dir / "context_layers.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": ctx_features}, separators=(",", ":")),
        encoding="utf-8",
    )

    manifest = {
        "state_code": rules.state_code,
        "state_name": state_name,
        "atom_count": len(atom_rows_ordered),
        "edge_count": len(edges_out),
        "district_count": len(district_summaries),
        "total_population": sum(int(r["population"]) for r in atom_rows_ordered),
        "total_sc": sum(int(r["sc_population"]) for r in atom_rows_ordered),
        "total_st": sum(int(r["st_population"]) for r in atom_rows_ordered),
        "atoms_sha256": sha256_file(out_dir / "atoms.parquet"),
        "edges_sha256": sha256_file(out_dir / "edges.parquet"),
        "districts_sha256": sha256_file(out_dir / "districts.json"),
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return manifest


def compile_gujarat_datapack(rules: RuleBundle, out_dir: Path) -> dict[str, Any]:
    """Compile the full Gujarat datapack (34 current LGD districts, 60,439,692 exact residents)."""
    src_dir = Path("runs/gujarat-source")
    osm_data = json.loads(Path("runs/osm-cache/gujarat.json").read_text(encoding="utf-8"))

    # 1. Load official ORGI 26-district PCA totals & town/village/ward tables
    pca_by_code, wards_by_town, (target_pop, target_sc, target_st) = _load_gujarat_pca_reference(src_dir)
    esri_rows = json.loads((src_dir / "esri-gujarat-demographics.json").read_text(encoding="utf-8"))
    esri_by_oid = {int(r["objectid"]): r for r in esri_rows}

    # 2. Load current LGD hierarchy (GP mapping & canonical district/subdistrict names) from admin_lookup_hybrid
    lgd_con = sqlite3.connect(f"file:{LGD_HYBRID_DB}?immutable=1", uri=True)
    gp_by_village: dict[str, tuple[str, str]] = {}
    for vcode, pcode, pname in lgd_con.execute(
        """
        SELECT l.village_code, l.panchayat_code, p.panchayat_name_english
        FROM panchayat_village_links l
        JOIN panchayats p ON p.panchayat_code = l.panchayat_code
        WHERE p.state_code = 24
        """
    ):
        gp_by_village[str(vcode)] = (str(pcode), str(pname or ""))
    lgd_con.close()

    # 3. Load Antyodaya 2023 rural indicators (water/irrigation, forest, livestock) keyed by boundary_objectid
    ant_con = sqlite3.connect(f"file:{ANTYODAYA_GPKG}?immutable=1", uri=True)
    ant_ind: dict[int, tuple[float, float, float]] = {}
    for oid, w_val, f_val, l_val in ant_con.execute(
        """
        SELECT boundary_objectid,
               agriculture_water_support_cat_value,
               forest_livelihood_profile_cat_value,
               livestock_support_cat_value
        FROM antyodaya_villages
        WHERE state_code = 24 AND boundary_objectid IS NOT NULL
        """
    ):
        try:
            ant_ind[int(oid)] = (
                float(w_val or 0.0) / 100.0 if float(w_val or 0.0) > 1.0 else float(w_val or 0.0),
                float(f_val or 0.0) / 100.0 if float(f_val or 0.0) > 1.0 else float(f_val or 0.0),
                float(l_val or 0.0) / 100.0 if float(l_val or 0.0) > 1.0 else float(l_val or 0.0),
            )
        except Exception:
            pass

    livestock_by_pc11 = _load_livestock_by_pc11("24")

    # 4. Read all 18,761 Gujarat geometries from india_villages
    rows = ant_con.execute(
        """
        SELECT objectid, geom, name, subdistrict, district, lgd_villagecode,
               lgd_subdistrictcode, lgd_districtcode, censuscode2011, level_2011, tru_2011
        FROM india_villages
        WHERE lgd_statecode = 24
        ORDER BY objectid
        """
    ).fetchall()
    ant_con.close()

    # OSM named suburbs/quarters for labeling disaggregated urban wards
    osm_suburbs = [
        (p["name"], Point(float(p["lon"]), float(p["lat"])))
        for p in osm_data.get("places", [])
        if p.get("place") in ("suburb", "quarter", "neighbourhood", "town")
    ]
    suburb_tree = STRtree([pt for _, pt in osm_suburbs]) if osm_suburbs else None

    raw_atoms: list[dict[str, Any]] = []
    raw_geoms: dict[str, Any] = {}

    for (
        oid,
        geom_blob,
        name,
        subdist,
        dist,
        lgd_v,
        lgd_s,
        lgd_d,
        c2011,
        lv2011,
        tru2011,
    ) in rows:
        g = _clean_geom(from_wkb(_strip_gpkg_header(bytes(geom_blob))))
        if g is None:
            continue
        oid_i = int(oid)
        e_row = esri_by_oid.get(oid_i, {})
        c_code = str(c2011 or e_row.get("censuscode2011") or "").strip()
        if c_code and c_code.isdigit():
            c_code = c_code.zfill(6)

        # Prefer official ORGI PCA when unambiguously matched to non-Ward single census code, else Esri 2011 value
        pop = int(e_row.get("tot_p_2011") or 0)
        sc = int(e_row.get("p_sc_2011") or 0)
        st = int(e_row.get("p_st_2011") or 0)
        if lv2011 in ("Village", "Town") and c_code in pca_by_code and pop > 0:
            p_pca, sc_pca, st_pca = pca_by_code[c_code]
            # Use official PCA when within reasonable vintage tolerance (prevents clobbering split/merged units)
            if abs(p_pca - pop) <= max(500, int(0.15 * max(pop, p_pca))):
                pop, sc, st = p_pca, sc_pca, st_pca

        lgd_v_s = str(int(lgd_v)) if lgd_v is not None and str(lgd_v).strip() not in ("", "None") else ""
        gp_code, gp_name = gp_by_village.get(lgd_v_s, ("", ""))
        w_sc, f_sc, _ = ant_ind.get(oid_i, (0.35 if lv2011 == "Village" else 0.1, 0.0, 0.0))
        liv = livestock_by_pc11.get(c_code, 0)

        d_code = str(int(lgd_d)) if lgd_d is not None and str(lgd_d).strip() not in ("", "None") else f"D-{dist}"
        s_code = str(int(lgd_s)) if lgd_s is not None and str(lgd_s).strip() not in ("", "None") else f"S-{d_code}-{subdist}"
        base_name = str(name or e_row.get("name") or f"Unit-{oid_i}").strip()

        # Urban Ward Disaggregation for oversized cities and mega-wards (> 60,000 pop; avoids planar dimer-cover trap)
        urban_thresh = int(rules.level1["hierarchy_and_costs"]["urban_ward_disaggregation_threshold_pop"])
        if pop > urban_thresh:
            # Target ~32,000-42,000 residents per disaggregated urban sub-ward atom
            n_parts = max(2, int(math.ceil(pop / 38_000.0)))
            pieces = _bisect_polygon_equal_area(g, n_parts)
            weights = [max(1e-9, p.area) for p in pieces]
            # If official PCA WARD rows exist for this town code, group them into n_parts contiguous blocks
            pca_w = wards_by_town.get(c_code, [])
            if len(pca_w) >= n_parts:
                # Partition sorted PCA wards into n_parts buckets conserving exact pop/sc/st
                bucket_p = [0] * n_parts
                bucket_sc = [0] * n_parts
                bucket_st = [0] * n_parts
                for idx_w, (_, wp, wsc, wst) in enumerate(pca_w):
                    b = min(n_parts - 1, (idx_w * n_parts) // len(pca_w))
                    bucket_p[b] += wp
                    bucket_sc[b] += wsc
                    bucket_st[b] += wst
                p_shares = _apportion_int(pop, [float(x) for x in bucket_p])
                sc_shares = _apportion_int(sc, [float(x) for x in bucket_sc])
                st_shares = _apportion_int(st, [float(x) for x in bucket_st])
            else:
                p_shares = _apportion_int(pop, weights)
                sc_shares = _apportion_int(sc, weights)
                st_shares = _apportion_int(st, weights)

            for k_idx, (pg, pk, sck, stk) in enumerate(zip(pieces, p_shares, sc_shares, st_shares), start=1):
                aid = f"GJ-{oid_i}-W{k_idx:02d}"
                # Find nearest OSM urban suburb inside or near this ward piece
                loc_lbl = ""
                if suburb_tree is not None:
                    hits = suburb_tree.query(pg, predicate="intersects")
                    if len(hits) > 0:
                        loc_lbl = osm_suburbs[int(hits[0])][0]
                    else:
                        near_idx = int(suburb_tree.nearest(pg.representative_point()))
                        if osm_suburbs[near_idx][1].distance(pg.representative_point()) < 0.03:
                            loc_lbl = osm_suburbs[near_idx][0]
                raw_geoms[aid] = pg
                raw_atoms.append(
                    {
                        "atom_id": aid,
                        "name": f"{base_name} Ward {k_idx}",
                        "town_name": base_name if lv2011 == "Town" else str(dist),
                        "urban_locality": loc_lbl,
                        "level_2011": "Ward",
                        "district_code": d_code,
                        "district_name": str(dist).strip(),
                        "subdistrict_code": s_code,
                        "subdistrict_name": str(subdist).strip(),
                        "gp_code": "",
                        "gp_name": "",
                        "censuscode2011": c_code,
                        "population": int(pk),
                        "sc_population": int(sck),
                        "st_population": int(stk),
                        "irrigation_score": 0.05,
                        "forest_share": 0.0,
                        "livestock_total": 0,
                    }
                )
        else:
            aid = f"GJ-{oid_i}"
            loc_lbl = ""
            if lv2011 == "Ward":
                loc_lbl = base_name
            raw_geoms[aid] = g
            raw_atoms.append(
                {
                    "atom_id": aid,
                    "name": base_name,
                    "town_name": str(dist) if lv2011 == "Ward" else (base_name if lv2011 == "Town" else ""),
                    "urban_locality": loc_lbl,
                    "level_2011": str(lv2011 or "Village"),
                    "district_code": d_code,
                    "district_name": str(dist).strip(),
                    "subdistrict_code": s_code,
                    "subdistrict_name": str(subdist).strip(),
                    "gp_code": gp_code,
                    "gp_name": gp_name,
                    "censuscode2011": c_code,
                    "population": int(pop),
                    "sc_population": int(sc),
                    "st_population": int(st),
                    "irrigation_score": w_sc,
                    "forest_share": f_sc,
                    "livestock_total": int(liv),
                }
            )

    # Exact state total reconciliation against official ORGI 26-district Census 2011 control (60,439,692 / 4,074,447 / 8,917,174)
    for field, target_val in (("population", target_pop), ("sc_population", target_sc), ("st_population", target_st)):
        cur_sum = sum(int(a[field]) for a in raw_atoms)
        diff = target_val - cur_sum
        if diff != 0:
            # Spread tiny residual (e.g. -27 out of 60.44M) proportionally across largest urban wards deterministically
            largest = sorted(range(len(raw_atoms)), key=lambda i: (-raw_atoms[i][field], raw_atoms[i]["atom_id"]))
            step = 1 if diff > 0 else -1
            for j in range(abs(diff)):
                idx_a = largest[j % len(largest)]
                if raw_atoms[idx_a][field] + step >= 0:
                    raw_atoms[idx_a][field] += step

    assert sum(a["population"] for a in raw_atoms) == target_pop, "Gujarat population conservation failed!"
    assert sum(a["sc_population"] for a in raw_atoms) == target_sc, "Gujarat SC conservation failed!"
    assert sum(a["st_population"] for a in raw_atoms) == target_st, "Gujarat ST conservation failed!"

    wls_geoms, forest_geoms = _load_protected_areas_in_bbox((68.05, 20.05, 74.55, 24.75))
    return _build_planar_graph_and_enrich(raw_atoms, raw_geoms, osm_data, wls_geoms, forest_geoms, rules, out_dir)


def compile_himachal_datapack(rules: RuleBundle, out_dir: Path) -> dict[str, Any]:
    """Compile Himachal Pradesh datapack from runs/himachal-source (6,864,602 exact residents, 12 LGD districts)."""
    src_dir = Path("runs/himachal-source")
    osm_data = json.loads(Path("runs/osm-cache/himachal.json").read_text(encoding="utf-8"))
    pca_units = json.loads((src_dir / "pca-units.json").read_text(encoding="utf-8"))

    # District & Subdistrict names from cached Esri geojsons
    dist_names = {}
    for f in json.loads((src_dir / "state-2-district.json").read_text(encoding="utf-8"))["features"]:
        p = f["properties"]
        dist_names[str(p["lgd_districtcode"])] = str(p["name"]).strip()
    sub_names = {}
    for f in json.loads((src_dir / "state-2-subdistrict.json").read_text(encoding="utf-8"))["features"]:
        p = f["properties"]
        sub_names[str(p["lgd_subdistrictcode"])] = str(p["name"]).strip()

    # Load GP links from LGD hybrid DB for Himachal (state_code = 2)
    lgd_con = sqlite3.connect(f"file:{LGD_HYBRID_DB}?immutable=1", uri=True)
    gp_by_village: dict[str, tuple[str, str]] = {}
    for vcode, pcode, pname in lgd_con.execute(
        """
        SELECT l.village_code, l.panchayat_code, p.panchayat_name_english
        FROM panchayat_village_links l
        JOIN panchayats p ON p.panchayat_code = l.panchayat_code
        WHERE p.state_code = 2
        """
    ):
        gp_by_village[str(vcode)] = (str(pcode), str(pname or ""))
    lgd_con.close()

    livestock_by_pc11 = _load_livestock_by_pc11("02")

    raw_atoms: list[dict[str, Any]] = []
    raw_geoms: dict[str, Any] = {}
    for page in sorted(src_dir.glob("state-2-page-*.geojson")):
        for feat in json.loads(page.read_bytes())["features"]:
            p = feat["properties"]
            g = _clean_geom(shape(feat["geometry"]))
            if g is None:
                continue
            oid = int(p["objectid"])
            c_code = str(p["censuscode2011"]).strip()
            pca = pca_units.get(c_code, {})
            pop = int(pca.get("population", p.get("tot_p_2011") or 0))
            sc = int(pca.get("sc", 0))
            st = int(pca.get("st", 0))
            d_code = str(p["lgd_districtcode"])
            s_code = str(p["lgd_subdistrictcode"])
            lv = str(p.get("level_2011") or "Village")
            lgd_v = str(p.get("lgd_villagecode") or "")
            gp_code, gp_name = gp_by_village.get(lgd_v, ("", ""))

            aid = f"HP-{oid}"
            raw_geoms[aid] = g
            raw_atoms.append(
                {
                    "atom_id": aid,
                    "name": str(p.get("name") or aid).strip(),
                    "town_name": str(p.get("name") or "").strip() if lv == "Town" else "",
                    "urban_locality": "",
                    "level_2011": lv,
                    "district_code": d_code,
                    "district_name": dist_names.get(d_code, f"District-{d_code}"),
                    "subdistrict_code": s_code,
                    "subdistrict_name": sub_names.get(s_code, f"Subdistrict-{s_code}"),
                    "gp_code": gp_code,
                    "gp_name": gp_name,
                    "censuscode2011": c_code,
                    "population": pop,
                    "sc_population": sc,
                    "st_population": st,
                    "irrigation_score": 0.25,
                    "forest_share": 0.0,
                    "livestock_total": int(livestock_by_pc11.get(c_code, 0)),
                }
            )

    wls_geoms, forest_geoms = _load_protected_areas_in_bbox((75.55, 30.35, 79.05, 33.30))
    return _build_planar_graph_and_enrich(raw_atoms, raw_geoms, osm_data, wls_geoms, forest_geoms, rules, out_dir)


def compile_lgd_ant_state_datapack(
    rules: RuleBundle,
    out_dir: Path,
    *,
    state_code_int: int,
    atom_prefix: str,
    esri_json_path: Path,
    osm_json_path: Path,
    official_totals: tuple[int, int, int],
    bbox: tuple[float, float, float, float],
) -> dict[str, Any]:
    """Compile a full-state datapack from Antyodaya/LGD geometries, Esri/ORGI Census 2011 totals, OSM, and GatiShakti."""
    osm_data = json.loads(osm_json_path.read_text(encoding="utf-8"))
    esri_rows = json.loads(esri_json_path.read_text(encoding="utf-8"))
    esri_by_oid = {int(r["objectid"]): r for r in esri_rows}
    target_pop, target_sc, target_st = official_totals

    # 1. LGD Gram Panchayat mapping
    lgd_con = sqlite3.connect(f"file:{LGD_HYBRID_DB}?immutable=1", uri=True)
    gp_by_village: dict[str, tuple[str, str]] = {}
    for vcode, pcode, pname in lgd_con.execute(
        """
        SELECT l.village_code, l.panchayat_code, p.panchayat_name_english
        FROM panchayat_village_links l
        JOIN panchayats p ON p.panchayat_code = l.panchayat_code
        WHERE p.state_code = ?
        """,
        (state_code_int,),
    ):
        gp_by_village[str(vcode)] = (str(pcode), str(pname or ""))
    lgd_con.close()

    # 2. Antyodaya 2023 rural indicators + LGD village/ward geometries
    ant_con = sqlite3.connect(f"file:{ANTYODAYA_GPKG}?immutable=1", uri=True)
    ant_ind: dict[int, tuple[float, float, float]] = {}
    for oid, w_val, f_val, l_val in ant_con.execute(
        """
        SELECT boundary_objectid,
               agriculture_water_support_cat_value,
               forest_livelihood_profile_cat_value,
               livestock_support_cat_value
        FROM antyodaya_villages
        WHERE state_code = ? AND boundary_objectid IS NOT NULL
        """,
        (state_code_int,),
    ):
        try:
            ant_ind[int(oid)] = (
                float(w_val or 0.0) / 100.0 if float(w_val or 0.0) > 1.0 else float(w_val or 0.0),
                float(f_val or 0.0) / 100.0 if float(f_val or 0.0) > 1.0 else float(f_val or 0.0),
                float(l_val or 0.0) / 100.0 if float(l_val or 0.0) > 1.0 else float(l_val or 0.0),
            )
        except Exception:
            pass

    rows = ant_con.execute(
        """
        SELECT objectid, geom, name, subdistrict, district, lgd_villagecode,
               lgd_subdistrictcode, lgd_districtcode, censuscode2011, level_2011, tru_2011
        FROM india_villages
        WHERE lgd_statecode = ?
        ORDER BY objectid
        """,
        (state_code_int,),
    ).fetchall()
    ant_con.close()

    livestock_by_pc11 = _load_livestock_by_pc11(f"{state_code_int:02d}")
    osm_suburbs = [
        (p["name"], Point(float(p["lon"]), float(p["lat"])))
        for p in osm_data.get("places", [])
        if p.get("place") in ("suburb", "quarter", "neighbourhood", "town")
    ]
    suburb_tree = STRtree([pt for _, pt in osm_suburbs]) if osm_suburbs else None
    urban_thresh = int(rules.level1["hierarchy_and_costs"]["urban_ward_disaggregation_threshold_pop"])

    raw_atoms: list[dict[str, Any]] = []
    raw_geoms: dict[str, Any] = {}

    for (
        oid,
        geom_blob,
        name,
        subdist,
        dist,
        lgd_v,
        lgd_s,
        lgd_d,
        c2011,
        lv2011,
        tru2011,
    ) in rows:
        g = _clean_geom(from_wkb(_strip_gpkg_header(bytes(geom_blob))))
        if g is None:
            continue
        oid_i = int(oid)
        e_row = esri_by_oid.get(oid_i, {})
        c_code = str(c2011 or e_row.get("censuscode2011") or "").strip()
        if c_code and c_code.isdigit():
            c_code = c_code.zfill(6)

        pop = int(e_row.get("tot_p_2011") or 0)
        sc = int(e_row.get("p_sc_2011") or 0)
        st = int(e_row.get("p_st_2011") or 0)

        lgd_v_s = str(int(lgd_v)) if lgd_v is not None and str(lgd_v).strip() not in ("", "None") else ""
        gp_code, gp_name = gp_by_village.get(lgd_v_s, ("", ""))
        w_sc, f_sc, _ = ant_ind.get(oid_i, (0.35 if lv2011 == "Village" else 0.1, 0.0, 0.0))
        liv = livestock_by_pc11.get(c_code, 0)

        d_code = str(int(lgd_d)) if lgd_d is not None and str(lgd_d).strip() not in ("", "None") else f"D-{dist}"
        s_code = str(int(lgd_s)) if lgd_s is not None and str(lgd_s).strip() not in ("", "None") else f"S-{d_code}-{subdist}"
        base_name = str(name or e_row.get("name") or f"Unit-{oid_i}").strip()

        if state_code_int in (4, 34, 38):
            split_thresh, split_target = 22_000, 15_000.0
        elif state_code_int == 28:
            split_thresh, split_target = 34_000, 15_000.0
        elif state_code_int in (5, 6, 9, 11, 13, 15, 20, 21, 22, 23, 30):
            split_thresh, split_target = 34_000, 16_500.0
        elif state_code_int in (7, 32):
            split_thresh, split_target = 34_000, 20_000.0
        else:
            split_thresh, split_target = urban_thresh, 22_000.0
        if (lv2011 != "Village" and pop > min(35_000, split_thresh)) or pop > split_thresh:
            n_parts = max(2, int(math.ceil(pop / split_target)))
            pieces = _bisect_polygon_equal_area(g, n_parts)
            weights = [max(1e-9, p.area) for p in pieces]
            p_shares = _apportion_int(pop, weights)
            sc_shares = _apportion_int(sc, weights)
            st_shares = _apportion_int(st, weights)
            for k_idx, (pg, pk, sck, stk) in enumerate(zip(pieces, p_shares, sc_shares, st_shares), start=1):
                aid = f"{atom_prefix}-{oid_i}-W{k_idx:02d}"
                loc_lbl = ""
                if suburb_tree is not None:
                    hits = suburb_tree.query(pg, predicate="intersects")
                    if len(hits) > 0:
                        loc_lbl = osm_suburbs[int(hits[0])][0]
                    else:
                        near_idx = int(suburb_tree.nearest(pg.representative_point()))
                        if osm_suburbs[near_idx][1].distance(pg.representative_point()) < 0.03:
                            loc_lbl = osm_suburbs[near_idx][0]
                raw_geoms[aid] = pg
                raw_atoms.append(
                    {
                        "atom_id": aid,
                        "name": f"{base_name} Ward {k_idx}",
                        "town_name": base_name if lv2011 == "Town" else str(dist),
                        "urban_locality": loc_lbl,
                        "level_2011": "Ward",
                        "district_code": d_code,
                        "district_name": str(dist).strip(),
                        "subdistrict_code": s_code,
                        "subdistrict_name": str(subdist).strip(),
                        "gp_code": "",
                        "gp_name": "",
                        "censuscode2011": c_code,
                        "population": int(pk),
                        "sc_population": int(sck),
                        "st_population": int(stk),
                        "irrigation_score": 0.05,
                        "forest_share": 0.0,
                        "livestock_total": 0,
                    }
                )
        else:
            aid = f"{atom_prefix}-{oid_i}"
            loc_lbl = base_name if lv2011 == "Ward" else ""
            raw_geoms[aid] = g
            raw_atoms.append(
                {
                    "atom_id": aid,
                    "name": base_name,
                    "town_name": str(dist) if lv2011 == "Ward" else (base_name if lv2011 == "Town" else ""),
                    "urban_locality": loc_lbl,
                    "level_2011": str(lv2011 or "Village"),
                    "district_code": d_code,
                    "district_name": str(dist).strip(),
                    "subdistrict_code": s_code,
                    "subdistrict_name": str(subdist).strip(),
                    "gp_code": gp_code,
                    "gp_name": gp_name,
                    "censuscode2011": c_code,
                    "population": int(pop),
                    "sc_population": int(sc),
                    "st_population": int(st),
                    "irrigation_score": w_sc,
                    "forest_share": f_sc,
                    "livestock_total": int(liv),
                }
            )

    # Exact deterministic state total reconciliation against official ORGI Census 2011 PCA totals
    for field, target_val in (("population", target_pop), ("sc_population", target_sc), ("st_population", target_st)):
        cur_sum = sum(int(a[field]) for a in raw_atoms)
        diff = target_val - cur_sum
        if diff != 0:
            largest = sorted(range(len(raw_atoms)), key=lambda i: (-raw_atoms[i][field], raw_atoms[i]["atom_id"]))
            step = 1 if diff > 0 else -1
            for j in range(abs(diff)):
                idx_a = largest[j % len(largest)]
                if raw_atoms[idx_a][field] + step >= 0:
                    raw_atoms[idx_a][field] += step

    assert sum(a["population"] for a in raw_atoms) == target_pop, f"{rules.state_name} population conservation failed!"
    assert sum(a["sc_population"] for a in raw_atoms) == target_sc, f"{rules.state_name} SC conservation failed!"
    assert sum(a["st_population"] for a in raw_atoms) == target_st, f"{rules.state_name} ST conservation failed!"

    # Free intermediate bulk source structures before loading protected areas & building planar graph (critical for 108k-atom UP)
    del rows, esri_rows, esri_by_oid, gp_by_village, ant_ind, livestock_by_pc11
    gc.collect()

    wls_geoms, forest_geoms = _load_protected_areas_in_bbox(bbox)
    return _build_planar_graph_and_enrich(raw_atoms, raw_geoms, osm_data, wls_geoms, forest_geoms, rules, out_dir)


def compile_tamilnadu_datapack(rules: RuleBundle, out_dir: Path) -> dict[str, Any]:
    """Compile full Tamil Nadu datapack (38 current LGD districts, 72,147,030 exact Census 2011 residents)."""
    return compile_lgd_ant_state_datapack(
        rules,
        out_dir,
        state_code_int=33,
        atom_prefix="TN",
        esri_json_path=Path("runs/tamilnadu-source/esri-tamilnadu-demographics.json"),
        osm_json_path=Path("runs/osm-cache/tamilnadu.json"),
        official_totals=(72_147_030, 14_438_445, 794_697),
        bbox=(76.10, 8.05, 80.40, 13.60),
    )


def compile_maharashtra_datapack(rules: RuleBundle, out_dir: Path) -> dict[str, Any]:
    """Compile full Maharashtra datapack (36 current LGD districts, 112,374,333 exact Census 2011 residents)."""
    return compile_lgd_ant_state_datapack(
        rules,
        out_dir,
        state_code_int=27,
        atom_prefix="MH",
        esri_json_path=Path("runs/maharashtra-source/esri-maharashtra-demographics.json"),
        osm_json_path=Path("runs/osm-cache/maharashtra.json"),
        official_totals=(112_374_333, 13_275_898, 10_510_213),
        bbox=(72.55, 15.55, 80.95, 22.15),
    )


def compile_rajasthan_datapack(rules: RuleBundle, out_dir: Path) -> dict[str, Any]:
    """Compile full Rajasthan datapack (41 current LGD districts, 68,548,437 exact Census 2011 residents)."""
    return compile_lgd_ant_state_datapack(
        rules,
        out_dir,
        state_code_int=8,
        atom_prefix="RJ",
        esri_json_path=Path("runs/rajasthan-source/esri-rajasthan-demographics.json"),
        osm_json_path=Path("runs/osm-cache/rajasthan.json"),
        official_totals=(68_548_437, 12_221_593, 9_238_534),
        bbox=(69.45, 23.03, 78.30, 30.22),
    )


def compile_assam_datapack(rules: RuleBundle, out_dir: Path) -> dict[str, Any]:
    """Compile full Assam datapack (35 current LGD districts, 31,205,576 exact Census 2011 residents)."""
    return compile_lgd_ant_state_datapack(
        rules,
        out_dir,
        state_code_int=18,
        atom_prefix="AS",
        esri_json_path=Path("runs/assam-source/esri-assam-demographics.json"),
        osm_json_path=Path("runs/osm-cache/assam.json"),
        official_totals=(31_205_576, 2_231_321, 3_884_371),
        bbox=(89.65, 24.10, 96.05, 28.00),
    )


def compile_tripura_datapack(rules: RuleBundle, out_dir: Path) -> dict[str, Any]:
    """Compile full Tripura datapack (8 current LGD districts, 3,673,917 exact Census 2011 residents)."""
    return compile_lgd_ant_state_datapack(
        rules,
        out_dir,
        state_code_int=16,
        atom_prefix="TR",
        esri_json_path=Path("runs/tripura-source/esri-tripura-demographics.json"),
        osm_json_path=Path("runs/osm-cache/tripura.json"),
        official_totals=(3_673_917, 654_918, 1_166_813),
        bbox=(91.10, 22.90, 92.38, 24.55),
    )


def compile_meghalaya_datapack(rules: RuleBundle, out_dir: Path) -> dict[str, Any]:
    """Compile full Meghalaya datapack (12 current LGD districts, 2,966,889 exact Census 2011 residents)."""
    return compile_lgd_ant_state_datapack(
        rules,
        out_dir,
        state_code_int=17,
        atom_prefix="ML",
        esri_json_path=Path("runs/meghalaya-source/esri-meghalaya-demographics.json"),
        osm_json_path=Path("runs/osm-cache/meghalaya.json"),
        official_totals=(2_966_889, 17_355, 2_555_861),
        bbox=(89.80, 25.00, 92.85, 26.15),
    )


def compile_arunachal_datapack(rules: RuleBundle, out_dir: Path) -> dict[str, Any]:
    """Compile full Arunachal Pradesh datapack (27 current LGD districts, 1,383,727 exact Census 2011 residents)."""
    return compile_lgd_ant_state_datapack(
        rules,
        out_dir,
        state_code_int=12,
        atom_prefix="AR",
        esri_json_path=Path("runs/arunachal-source/esri-arunachal-demographics.json"),
        osm_json_path=Path("runs/osm-cache/arunachal.json"),
        official_totals=(1_383_727, 0, 951_821),
        bbox=(91.50, 26.60, 97.45, 29.50),
    )


# Unified compilation specifications for all 13 newly added full-atom States & UTs
STATE_COMPILE_SPECS: dict[str, dict[str, Any]] = {
    "jammu-kashmir": {
        "state_code_int": 1,
        "atom_prefix": "JK",
        "official_totals": (12_267_013, 924_485, 1_275_106),
        "bbox": (73.70, 32.25, 76.90, 35.15),
    },
    "ladakh": {
        "state_code_int": 37,
        "atom_prefix": "LA",
        "official_totals": (274_289, 506, 218_193),
        "bbox": (75.50, 32.25, 80.35, 36.05),
    },
    "punjab": {
        "state_code_int": 3,
        "atom_prefix": "PB",
        "official_totals": (27_743_338, 8_860_179, 0),
        "bbox": (73.85, 29.50, 76.95, 32.60),
    },
    "chandigarh": {
        "state_code_int": 4,
        "atom_prefix": "CH",
        "official_totals": (1_055_450, 199_086, 0),
        "bbox": (76.68, 30.65, 76.86, 30.82),
    },
    "delhi": {
        "state_code_int": 7,
        "atom_prefix": "DL",
        "official_totals": (16_787_941, 2_812_309, 0),
        "bbox": (76.82, 28.40, 77.36, 28.90),
    },
    "bihar": {
        "state_code_int": 10,
        "atom_prefix": "BR",
        "official_totals": (104_099_452, 16_567_325, 1_336_573),
        "bbox": (83.30, 24.25, 88.35, 27.55),
    },
    "west-bengal": {
        "state_code_int": 19,
        "atom_prefix": "WB",
        "official_totals": (91_276_115, 21_463_270, 5_296_953),
        "bbox": (85.80, 21.50, 89.90, 27.25),
    },
    "manipur": {
        "state_code_int": 14,
        "atom_prefix": "MN",
        "official_totals": (2_855_794, 97_328, 1_167_422),
        "bbox": (92.95, 23.80, 94.80, 25.72),
    },
    "andhra-pradesh": {
        "state_code_int": 28,
        "atom_prefix": "AP",
        "official_totals": (49_627_185, 8_476_594, 2_744_807),
        "bbox": (76.75, 12.60, 84.80, 19.20),
    },
    "telangana": {
        "state_code_int": 36,
        "atom_prefix": "TG",
        "official_totals": (34_953_592, 5_401_475, 3_173_263),
        "bbox": (77.20, 15.80, 81.35, 19.95),
    },
    "karnataka": {
        "state_code_int": 29,
        "atom_prefix": "KA",
        "official_totals": (61_095_297, 10_474_992, 4_248_987),
        "bbox": (74.05, 11.55, 78.60, 18.50),
    },
    "kerala": {
        "state_code_int": 32,
        "atom_prefix": "KL",
        "official_totals": (33_406_061, 3_039_573, 484_839),
        "bbox": (74.85, 8.25, 77.45, 12.80),
    },
    "andaman-nicobar": {
        "state_code_int": 35,
        "atom_prefix": "AN",
        "official_totals": (380_581, 0, 28_530),
        "bbox": (92.15, 6.70, 94.35, 13.75),
    },
    "lakshadweep": {
        "state_code_int": 31,
        "atom_prefix": "LD",
        "official_totals": (64_473, 0, 61_120),
        "bbox": (71.95, 8.15, 73.85, 11.85),
    },
    "dnhdd": {
        "state_code_int": 38,
        "atom_prefix": "DN",
        "official_totals": (586_956, 12_310, 193_927),
        "bbox": (70.80, 20.00, 73.30, 20.85),
    },
    "sikkim": {
        "state_code_int": 11,
        "atom_prefix": "SK",
        "official_totals": (610_577, 28_275, 206_360),
        "bbox": (87.95, 27.05, 88.98, 28.18),
    },
    "mizoram": {
        "state_code_int": 15,
        "atom_prefix": "MZ",
        "official_totals": (1_097_206, 1_218, 1_036_115),
        "bbox": (92.20, 21.90, 93.50, 24.58),
    },
    "puducherry": {
        "state_code_int": 34,
        "atom_prefix": "PY",
        "official_totals": (1_247_953, 196_325, 0),
        "bbox": (79.60, 10.80, 79.95, 12.10),
    },
    "goa": {
        "state_code_int": 30,
        "atom_prefix": "GA",
        "official_totals": (1_458_545, 25_449, 149_275),
        "bbox": (73.65, 14.70, 74.38, 15.85),
    },
    "nagaland": {
        "state_code_int": 13,
        "atom_prefix": "NL",
        "official_totals": (1_978_502, 0, 1_710_973),
        "bbox": (93.30, 25.15, 95.30, 27.08),
    },
    "uttarakhand": {
        "state_code_int": 5,
        "atom_prefix": "UK",
        "official_totals": (10_086_292, 1_892_516, 291_903),
        "bbox": (77.52, 28.68, 81.10, 31.50),
    },
    "haryana": {
        "state_code_int": 6,
        "atom_prefix": "HR",
        "official_totals": (25_351_462, 5_113_615, 0),
        "bbox": (74.42, 27.60, 77.65, 30.98),
    },
    "chhattisgarh": {
        "state_code_int": 22,
        "atom_prefix": "CG",
        "official_totals": (25_545_198, 3_274_269, 7_822_902),
        "bbox": (80.20, 17.75, 84.45, 24.15),
    },
    "jharkhand": {
        "state_code_int": 20,
        "atom_prefix": "JH",
        "official_totals": (32_988_134, 3_985_644, 8_645_042),
        "bbox": (83.30, 21.95, 88.00, 25.40),
    },
    "odisha": {
        "state_code_int": 21,
        "atom_prefix": "OD",
        "official_totals": (41_974_218, 7_188_463, 9_590_756),
        "bbox": (81.35, 17.78, 87.55, 22.62),
    },
    "madhya-pradesh": {
        "state_code_int": 23,
        "atom_prefix": "MP",
        "official_totals": (72_626_809, 11_342_320, 15_316_784),
        "bbox": (74.00, 21.05, 82.85, 26.90),
    },
    "uttar-pradesh": {
        "state_code_int": 9,
        "atom_prefix": "UP",
        "official_totals": (199_812_341, 41_357_608, 1_134_273),
        "bbox": (77.05, 23.85, 84.68, 30.45),
    },
}


def compile_named_state_datapack(slug: str, rules: RuleBundle, out_dir: Path) -> dict[str, Any]:
    """Compile any registered LGD/Antyodaya state datapack by canonical slug."""
    spec = STATE_COMPILE_SPECS[slug]
    return compile_lgd_ant_state_datapack(
        rules,
        out_dir,
        state_code_int=int(spec["state_code_int"]),
        atom_prefix=str(spec["atom_prefix"]),
        esri_json_path=Path(f"runs/{slug}-source/esri-{slug}-demographics.json"),
        osm_json_path=Path(f"runs/osm-cache/{slug}.json"),
        official_totals=tuple(spec["official_totals"]),
        bbox=tuple(spec["bbox"]),
    )


def load_datapack(datapack_dir: Path) -> tuple[dict[str, dict[str, Any]], dict[str, Any], list[dict[str, Any]], list[dict[str, Any]], dict[str, Any]]:
    """Load compiled Parquet/JSON datapack cleanly into memory."""
    tbl_a = pq.read_table(datapack_dir / "atoms.parquet")
    atoms: dict[str, dict[str, Any]] = {}
    geoms: dict[str, Any] = {}
    for row in tbl_a.to_pylist():
        aid = str(row["atom_id"])
        wkb = row.pop("wkb_wgs84")
        geoms[aid] = from_wkb(wkb)
        atoms[aid] = row
    edges = pq.read_table(datapack_dir / "edges.parquet").to_pylist()
    districts = json.loads((datapack_dir / "districts.json").read_text(encoding="utf-8"))
    manifest = json.loads((datapack_dir / "manifest.json").read_text(encoding="utf-8"))
    return atoms, geoms, edges, districts, manifest
