"""Google Research GEM-15 v1 (15m Stereo DSM/DTM, CC-BY-4.0) Zero-Dependency COG Sampler.

Streams IFD-4 (512x512, ~240m aggregated from native 15m Pléiades Neo / WorldView stereo)
Cloud-Optimized GeoTIFF overviews directly from Google Cloud Storage via HTTP Range reads
using only Python stdlib `zlib` + `struct`, `numpy`, and `pyproj`, caching each 1°x1° cell
compactly in `runs/gem15-cache/<cell>.npz`.

Dataset: Batchu et al. (2026), GEM-15 v1 (`projects/climate-and-sustainability/assets/gem-15_v1`),
CC-BY-4.0 ("This dataset is produced by Google").
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import json
import math
from pathlib import Path
import struct
from typing import Any
import zlib

import numpy as np
from pyproj import Transformer
import requests


GEM15_STAC_ROOT = "https://storage.googleapis.com/climate-and-sustainability/gem-15/stac/gem-15"
GEM15_CACHE_DIR = Path("runs/gem15-cache")

# 10°x10° super-tiles covering all of India (6°N–37°N, 68°E–98°E)
INDIA_GEM15_GROUPS = (
    "p0_p70",
    "p0_p80",
    "p0_p90",
    "p10_p70",
    "p10_p80",
    "p10_p90",
    "p20_p60",
    "p20_p70",
    "p20_p80",
    "p20_p90",
    "p30_p70",
    "p30_p80",
)


def _read_bigtiff_ifd(buf: bytes, off: int) -> tuple[dict[int, Any], int]:
    """Parse one BigTIFF (version 43) IFD directory from a header buffer."""
    ntags = struct.unpack("<Q", buf[off : off + 8])[0]
    out: dict[int, Any] = {}
    pos = off + 8
    sz_map = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 12: 8, 16: 8}
    fmt_map = {1: "B", 3: "H", 4: "I", 12: "d", 16: "Q"}
    for _ in range(ntags):
        tag, typ, cnt = struct.unpack("<HHQ", buf[pos : pos + 12])
        vb = buf[pos + 12 : pos + 20]
        tot = sz_map.get(typ, 1) * cnt
        if typ in fmt_map and cnt <= 64:
            if tot <= 8:
                raw = vb[:tot]
            else:
                ptr = struct.unpack("<Q", vb)[0]
                if ptr + tot > len(buf):
                    pos += 20
                    continue
                raw = buf[ptr : ptr + tot]
            vals = struct.unpack("<" + fmt_map[typ] * cnt, raw)
            out[tag] = vals[0] if cnt == 1 else vals
        pos += 20
    nxt = struct.unpack("<Q", buf[pos : pos + 8])[0]
    return out, nxt


def _extract_epsg_from_geokeys(geokeys: tuple[int, ...] | None) -> int:
    if not geokeys or len(geokeys) < 8:
        return 32643
    num_keys = int(geokeys[3])
    for i in range(num_keys):
        base = 4 + 4 * i
        if base + 3 >= len(geokeys):
            break
        key_id, tiff_tag_loc, _count, val_off = geokeys[base : base + 4]
        if key_id == 3072 and tiff_tag_loc == 0:
            return int(val_off)
    return 32643


def _fetch_ifd4_array(cog_url: str, session: requests.Session) -> tuple[np.ndarray, int, float, float, float, float] | None:
    """Fetch IFD-4 (512x512 single-tile overview) from a GEM-15 BigTIFF COG via two HTTP Range reads."""
    try:
        r_hdr = session.get(cog_url, headers={"Range": "bytes=0-131071"}, timeout=20)
        if r_hdr.status_code not in (200, 206):
            return None
        buf = r_hdr.content
        if len(buf) < 16 or buf[:2] != b"II" or struct.unpack("<H", buf[2:4])[0] != 43:
            return None
        off = struct.unpack("<Q", buf[8:16])[0]
        ifds: list[dict[int, Any]] = []
        while off and off + 8 < len(buf) and len(ifds) < 8:
            tags, off = _read_bigtiff_ifd(buf, off)
            ifds.append(tags)
        if not ifds:
            return None
        t0 = ifds[0]
        w0, h0 = int(t0.get(256, 8192)), int(t0.get(257, 8192))
        scale = t0.get(33550, (15.0, 15.0, 0.0))
        tie = t0.get(33922, (0.0, 0.0, 0.0, 0.0, 0.0, 0.0))
        epsg = _extract_epsg_from_geokeys(t0.get(34735))
        origin_x, origin_y = float(tie[3]), float(tie[4])
        dx0, dy0 = float(scale[0]), float(scale[1])

        # Pick last single-tile IFD (typically IFD 4 = 512x512, 1 tile)
        chosen = None
        for ti in reversed(ifds):
            toff = ti.get(324)
            tlen = ti.get(325)
            if isinstance(toff, int) and isinstance(tlen, int) and tlen > 0:
                chosen = ti
                break
        if chosen is None:
            return None

        w = int(chosen[256])
        h = int(chosen[257])
        tw = int(chosen.get(322, w))
        th = int(chosen.get(323, h))
        toff = int(chosen[324])
        tlen = int(chosen[325])
        pred = int(chosen.get(317, 1))
        r_tile = session.get(cog_url, headers={"Range": f"bytes={toff}-{toff + tlen - 1}"}, timeout=25)
        if r_tile.status_code not in (200, 206):
            return None
        dec = zlib.decompress(r_tile.content)
        if pred == 3:
            ab = np.frombuffer(dec, dtype=np.uint8).reshape(th, 4, tw)
            ab = np.cumsum(ab, axis=2, dtype=np.uint8)
            arr = ab.transpose(0, 2, 1).copy().view(">f4").squeeze(-1).astype(np.float32)
        else:
            arr = np.frombuffer(dec, dtype="<f4").reshape(th, tw).copy()
        arr = arr[:h, :w]
        dx = dx0 * (w0 / float(w))
        dy = dy0 * (h0 / float(h))
        return arr, epsg, origin_x, origin_y, dx, dy
    except Exception:
        return None


def ensure_gem15_stac_index(cache_dir: Path = GEM15_CACHE_DIR) -> dict[str, dict[str, Any]]:
    """Build and cache India 1°x1° GEM-15 STAC index mapping cell_id -> {bbox, dtm_url, dsm_url}."""
    cache_dir.mkdir(parents=True, exist_ok=True)
    idx_path = cache_dir / "stac_index.json"
    if idx_path.exists():
        return json.loads(idx_path.read_text(encoding="utf-8"))

    session = requests.Session()
    col = session.get(f"{GEM15_STAC_ROOT}/collection.json", timeout=20).json()
    avail_groups = {
        l["href"].strip("./").split("/")[0]
        for l in col.get("links", [])
        if l.get("rel") == "child"
    }
    target_groups = [g for g in INDIA_GEM15_GROUPS if g in avail_groups]

    cell_index: dict[str, dict[str, Any]] = {}

    def fetch_group(grp: str) -> list[tuple[str, dict[str, Any]]]:
        s = requests.Session()
        out_items: list[tuple[str, dict[str, Any]]] = []
        sub_url = f"{GEM15_STAC_ROOT}/{grp}/catalog.json"
        r = s.get(sub_url, timeout=20)
        if not r.ok:
            return out_items
        sub_cat = r.json()
        for l in sub_cat.get("links", []):
            if l.get("rel") != "item":
                continue
            href = l["href"].lstrip("./")
            cid = href.split("/")[0]  # e.g. w75s32
            # Parse lon/lat directly from cell name w{lon}s{lat} (avoids 800 extra JSON fetches!)
            if cid.startswith("w") and "s" in cid:
                try:
                    lon_s, lat_s = cid[1:].split("s", 1)
                    lon0 = int(lon_s)
                    lat0 = int(lat_s)
                    if 67 <= lon0 <= 98 and 5 <= lat0 <= 38:
                        base_cog = f"https://storage.googleapis.com/climate-and-sustainability/gem-15/{grp}/{cid}"
                        out_items.append(
                            (
                                cid,
                                {
                                    "group": grp,
                                    "bbox": [lon0, lat0, lon0 + 1, lat0 + 1],
                                    "dtm_url": f"{base_cog}/dtm/zall/mosaic.tif",
                                    "dsm_url": f"{base_cog}/dsm/zall/mosaic.tif",
                                },
                            )
                        )
                except ValueError:
                    pass
        return out_items

    with ThreadPoolExecutor(8) as pool:
        for grp_items in pool.map(fetch_group, target_groups):
            for cid, info in grp_items:
                cell_index[cid] = info

    idx_path.write_text(json.dumps(cell_index, indent=2, sort_keys=True), encoding="utf-8")
    return cell_index


def prefetch_gem15_cells_for_bbox(
    bbox: tuple[float, float, float, float],
    cache_dir: Path = GEM15_CACHE_DIR,
    max_workers: int = 12,
) -> list[Path]:
    """Download and cache GEM-15 IFD-4 DTM + DSM overviews for all 1°x1° cells overlapping bbox."""
    idx = ensure_gem15_stac_index(cache_dir)
    minx, miny, maxx, maxy = bbox
    needed: list[tuple[str, dict[str, Any], Path]] = []
    ready: list[Path] = []
    for cid, info in sorted(idx.items()):
        bx0, by0, bx1, by1 = info["bbox"]
        if bx1 >= minx and bx0 <= maxx and by1 >= miny and by0 <= maxy:
            p = cache_dir / f"{cid}.npz"
            if p.exists():
                ready.append(p)
            else:
                needed.append((cid, info, p))

    if not needed:
        return ready

    def _download_one(item: tuple[str, dict[str, Any], Path]) -> Path | None:
        cid, info, out_p = item
        s = requests.Session()
        dtm_res = _fetch_ifd4_array(info["dtm_url"], s)
        if dtm_res is None:
            return None
        dtm_arr, epsg, ox, oy, dx, dy = dtm_res
        # Compute bare-earth slope in degrees using finite differences over metric dx, dy
        clean_dtm = np.where(np.isfinite(dtm_arr), dtm_arr, np.nan)
        gy, gx = np.gradient(clean_dtm, dy, dx)
        slope_deg = np.degrees(np.arctan(np.hypot(gx, gy))).astype(np.float32)

        # Fetch DSM IFD-4 for vertical structure height (dsm - dtm)
        dsm_res = _fetch_ifd4_array(info["dsm_url"], s)
        if dsm_res is not None and dsm_res[0].shape == dtm_arr.shape:
            struct_h = np.clip(dsm_res[0] - dtm_arr, 0.0, 120.0).astype(np.float32)
        else:
            struct_h = np.zeros_like(dtm_arr, dtype=np.float32)

        tmp = out_p.with_suffix(".tmp.npz")
        np.savez_compressed(
            tmp,
            dtm=dtm_arr.astype(np.float32),
            slope=slope_deg,
            struct_h=struct_h,
            meta=np.array([epsg, ox, oy, dx, dy], dtype=np.float64),
        )
        tmp.replace(out_p)
        return out_p

    with ThreadPoolExecutor(max_workers=max_workers) as pool:
        for res_p in pool.map(_download_one, needed):
            if res_p is not None:
                ready.append(res_p)
    return ready


def sample_gem15_points(
    lons: np.ndarray,
    lats: np.ndarray,
    bbox: tuple[float, float, float, float],
    cache_dir: Path = GEM15_CACHE_DIR,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Vectorized sampling of GEM-15 (elev_m, slope_deg, struct_height_m) for arbitrary WGS84 points."""
    n = len(lons)
    elev = np.full(n, np.nan, dtype=np.float32)
    slope = np.full(n, np.nan, dtype=np.float32)
    struct_h = np.full(n, np.nan, dtype=np.float32)
    if n == 0:
        return elev, slope, struct_h

    cell_files = prefetch_gem15_cells_for_bbox(bbox, cache_dir=cache_dir)
    if not cell_files:
        return np.zeros(n, dtype=np.float32), np.zeros(n, dtype=np.float32), np.zeros(n, dtype=np.float32)

    # Group points by floor(lon), floor(lat) -> cell_id "w{lon}s{lat}"
    lon_i = np.floor(lons).astype(int)
    lat_i = np.floor(lats).astype(int)
    cell_map = {p.stem: p for p in cell_files}
    transformers: dict[int, Transformer] = {}

    for cid, p in cell_map.items():
        if not (cid.startswith("w") and "s" in cid):
            continue
        c_lon, c_lat = map(int, cid[1:].split("s", 1))
        mask = (lon_i == c_lon) & (lat_i == c_lat)
        if not np.any(mask):
            continue
        data = np.load(p)
        dtm = data["dtm"]
        slp = data["slope"]
        sth = data["struct_h"]
        epsg, ox, oy, dx, dy = data["meta"]
        epsg_i = int(round(epsg))
        if epsg_i not in transformers:
            transformers[epsg_i] = Transformer.from_crs("EPSG:4326", f"EPSG:{epsg_i}", always_xy=True)
        xs, ys = transformers[epsg_i].transform(lons[mask], lats[mask])
        cols = np.clip(np.floor((xs - ox) / dx).astype(int), 0, dtm.shape[1] - 1)
        rows = np.clip(np.floor((oy - ys) / dy).astype(int), 0, dtm.shape[0] - 1)
        elev[mask] = dtm[rows, cols]
        slope[mask] = slp[rows, cols]
        struct_h[mask] = sth[rows, cols]

    # Replace any edge/water NaNs with safe finite zeros
    elev = np.where(np.isfinite(elev), elev, 0.0)
    slope = np.where(np.isfinite(slope), slope, 0.0)
    struct_h = np.where(np.isfinite(struct_h), struct_h, 0.0)
    return elev, slope, struct_h
