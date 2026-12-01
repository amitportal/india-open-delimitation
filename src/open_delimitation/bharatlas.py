"""BharAtlas (CWC India-WRIS, Bharatmaps, GatiShakti, Scheduled Areas) GeoParquet Loader.

Downloads and caches CC0-1.0 GeoParquet layers from https://data.bharatlas.com into
`runs/bharatlas-cache/` and exposes fast bbox-filtered Shapely geometries for any state.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import re
from typing import Any

import pyarrow.parquet as pq
import requests
from shapely import clip_by_rect, from_wkb, make_valid
from shapely.geometry import box


BHARATLAS_CACHE_DIR = Path("runs/bharatlas-cache")

BHARATLAS_LAYERS: dict[str, dict[str, str]] = {
    "wris_rivers": {
        "view": "wris_rivers",
        "url": "https://data.bharatlas.com/water/rivers/WRIS_Rivers.parquet",
        "file": "WRIS_Rivers.parquet",
    },
    "wris_river_polygons": {
        "view": "wris_river_polygons",
        "url": "https://data.bharatlas.com/environment/wris-river-polygons/WRIS_River_Polygons.parquet",
        "file": "WRIS_River_Polygons.parquet",
    },
    "wris_basin": {
        "view": "wris_basin",
        "url": "https://data.bharatlas.com/water/hydro-boundaries/WRIS_Basin.cbfdfe38.parquet",
        "file": "WRIS_Basin.parquet",
    },
    "wris_subbasin": {
        "view": "wris_subbasin",
        "url": "https://data.bharatlas.com/water/hydro-boundaries/WRIS_SubBasin.0db0344c.parquet",
        "file": "WRIS_SubBasin.parquet",
    },
    "wris_canals": {
        "view": "wris_canals",
        "url": "https://data.bharatlas.com/water/canals/WRIS_Canals.parquet",
        "file": "WRIS_Canals.parquet",
    },
    "ferry_stops": {
        "view": "ferry_stops",
        "url": "https://data.bharatlas.com/transport/transit/Ferry_Stops.974a5db1.parquet",
        "file": "Ferry_Stops.parquet",
    },
    "morth_nh": {
        "view": "gs_highways",
        "url": "https://data.bharatlas.com/infra/national-highways/GatiShakti_MORTH_National_Highways.cd48e275.parquet",
        "file": "MORTH_NH.parquet",
    },
    "ir_tracks": {
        "view": "ir_tracks",
        "url": "https://data.bharatlas.com/transport/ir-tracks/IR_Tracks.parquet",
        "file": "IR_Tracks.parquet",
    },
    "wildlife_corridors": {
        "view": "wildlife_corridors",
        "url": "https://data.bharatlas.com/environment/wildlife-corridors/Bharatmaps_Parivesh_Wildlife_Reserves_and_Corridors.parquet",
        "file": "Wildlife_Corridors.parquet",
    },
    "ramsar_wetlands": {
        "view": "bp_ramsar",
        "url": "https://data.bharatlas.com/water/wetlands/Bharatmaps_Parivesh_Ramsar_Wetlands.9b40d041.parquet",
        "file": "Ramsar_Wetlands.parquet",
    },
    "scheduled_fifth": {
        "view": "scheduled_areas_fifth",
        "url": "https://data.bharatlas.com/boundaries/scheduled-areas/scheduled_areas_fifth.ac8c2b5d.parquet",
        "file": "Scheduled_Fifth.parquet",
    },
    "scheduled_sixth": {
        "view": "scheduled_areas_sixth",
        "url": "https://data.bharatlas.com/boundaries/scheduled-areas/scheduled_areas_sixth.cba1f61d.parquet",
        "file": "Scheduled_Sixth.parquet",
    },
}


def _resolve_url_if_needed(view: str, default_url: str) -> str:
    try:
        h = requests.head(default_url, timeout=10)
        if h.status_code == 200:
            return default_url
    except Exception:
        pass
    rv = requests.get(f"https://bharatlas.com/view/{view}", timeout=15)
    matches = re.findall(r'https://data\.bharatlas\.com/[^\s"\'<>]+\.parquet', rv.text)
    return matches[0] if matches else default_url


def prefetch_bharatlas_layers(cache_dir: Path = BHARATLAS_CACHE_DIR, max_workers: int = 4) -> dict[str, Path]:
    """Download all BharAtlas CC0-1.0 GeoParquet layers once into runs/bharatlas-cache/."""
    cache_dir.mkdir(parents=True, exist_ok=True)
    out: dict[str, Path] = {}

    def _dl(item: tuple[str, dict[str, str]]) -> tuple[str, Path | None]:
        key, cfg = item
        dest = cache_dir / cfg["file"]
        if dest.exists() and dest.stat().st_size > 1000:
            return key, dest
        url = _resolve_url_if_needed(cfg["view"], cfg["url"])
        tmp = dest.with_suffix(".tmp")
        with requests.get(url, stream=True, timeout=120) as r:
            r.raise_for_status()
            with tmp.open("wb") as fh:
                for chunk in r.iter_content(chunk_size=1024 * 1024):
                    if chunk:
                        fh.write(chunk)
        tmp.replace(dest)
        return key, dest

    with ThreadPoolExecutor(max_workers=max_workers) as pool:
        for key, path in pool.map(_dl, BHARATLAS_LAYERS.items()):
            if path is not None:
                out[key] = path
    return out


def _read_parquet_geoms_in_bbox(
    path: Path,
    bbox: tuple[float, float, float, float],
    *,
    label_cols: tuple[str, ...] = (),
    clip_tol: float | None = None,
) -> list[tuple[Any, dict[str, Any]]]:
    """Read only geometries intersecting bbox using Parquet xmin/ymin/xmax/ymax columns when available."""
    if not path.exists():
        return []
    pf = pq.ParquetFile(path)
    names = set(pf.schema_arrow.names)
    geom_col = "geometry" if "geometry" in names else ("geom" if "geom" in names else None)
    if geom_col is None:
        return []
    keep_labels = [c for c in label_cols if c in names]
    minx, miny, maxx, maxy = bbox
    bbox_poly = box(minx, miny, maxx, maxy)

    filters = None
    if {"xmin", "ymin", "xmax", "ymax"}.issubset(names):
        filters = [
            ("xmax", ">=", minx),
            ("xmin", "<=", maxx),
            ("ymax", ">=", miny),
            ("ymin", "<=", maxy),
        ]

    cols = [geom_col, *keep_labels]
    tbl = pq.read_table(path, columns=cols, filters=filters)
    geoms_col = tbl[geom_col].to_pylist()
    label_vals = {c: tbl[c].to_pylist() for c in keep_labels}

    results: list[tuple[Any, dict[str, Any]]] = []
    for i, wkb in enumerate(geoms_col):
        if not wkb:
            continue
        try:
            g = from_wkb(bytes(wkb))
            if g is None or g.is_empty:
                continue
            if not g.is_valid:
                g = make_valid(g)
            if not g.intersects(bbox_poly):
                continue
            if clip_tol is not None:
                try:
                    g = clip_by_rect(g, minx - 0.02, miny - 0.02, maxx + 0.02, maxy + 0.02)
                except Exception:
                    g = g.intersection(bbox_poly.buffer(0.02))
                if g is None or g.is_empty:
                    continue
                if not g.is_valid:
                    g = make_valid(g)
                g = g.simplify(clip_tol, preserve_topology=True)
                if g is None or g.is_empty:
                    continue
            props = {c: label_vals[c][i] for c in keep_labels}
            results.append((g, props))
        except Exception:
            continue
    return results


def load_bharatlas_for_bbox(
    bbox: tuple[float, float, float, float],
    cache_dir: Path = BHARATLAS_CACHE_DIR,
) -> dict[str, Any]:
    """Load all bbox-filtered BharAtlas CWC WRIS, transport, protected, and Scheduled Area layers."""
    if not (cache_dir / "WRIS_Rivers.parquet").exists():
        return {}

    river_lines_raw = _read_parquet_geoms_in_bbox(
        cache_dir / "WRIS_Rivers.parquet",
        bbox,
        label_cols=("rivname", "name", "river_name", "ba_name", "sub_basin", "sb_name", "order", "length_km"),
    )
    river_polys_raw = _read_parquet_geoms_in_bbox(
        cache_dir / "WRIS_River_Polygons.parquet",
        bbox,
        label_cols=("name", "rivname", "ba_name"),
        clip_tol=0.0004,
    )
    basins_raw = _read_parquet_geoms_in_bbox(
        cache_dir / "WRIS_Basin.parquet",
        bbox,
        label_cols=("bacode", "ba_name", "objectid"),
        clip_tol=0.0004,
    )
    subbasins_raw = _read_parquet_geoms_in_bbox(
        cache_dir / "WRIS_SubBasin.parquet",
        bbox,
        label_cols=("sub_basin", "sbcode", "sba_name", "sb_name", "ba_name", "bacode", "objectid"),
        clip_tol=0.0004,
    )
    canals_raw = _read_parquet_geoms_in_bbox(cache_dir / "WRIS_Canals.parquet", bbox)
    ferries_raw = _read_parquet_geoms_in_bbox(cache_dir / "Ferry_Stops.parquet", bbox)
    nh_raw = _read_parquet_geoms_in_bbox(cache_dir / "MORTH_NH.parquet", bbox)
    ir_raw = _read_parquet_geoms_in_bbox(cache_dir / "IR_Tracks.parquet", bbox)
    wlc_raw = _read_parquet_geoms_in_bbox(cache_dir / "Wildlife_Corridors.parquet", bbox, clip_tol=0.0004)
    ramsar_raw = _read_parquet_geoms_in_bbox(cache_dir / "Ramsar_Wetlands.parquet", bbox, clip_tol=0.0004)
    sched5_raw = _read_parquet_geoms_in_bbox(cache_dir / "Scheduled_Fifth.parquet", bbox, clip_tol=0.0004)
    sched6_raw = _read_parquet_geoms_in_bbox(cache_dir / "Scheduled_Sixth.parquet", bbox, clip_tol=0.0004)

    return {
        "wris_rivers": [g for g, _ in river_lines_raw],
        "wris_river_records": river_lines_raw,
        "wris_river_polys": [g for g, _ in river_polys_raw],
        "wris_basins": basins_raw,
        "wris_subbasins": subbasins_raw,
        "wris_canals": [g for g, _ in canals_raw],
        "ferry_stops": [g for g, _ in ferries_raw],
        "morth_nh": [g for g, _ in nh_raw],
        "ir_tracks": [g for g, _ in ir_raw],
        "wildlife_corridors": [g for g, _ in wlc_raw],
        "ramsar_wetlands": [g for g, _ in ramsar_raw],
        "scheduled_areas": [g for g, _ in sched5_raw] + [g for g, _ in sched6_raw],
    }
