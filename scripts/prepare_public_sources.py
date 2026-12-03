"""Build clean, firewall-verified, self-contained public source Parquets in runs/public-sources/.

Eliminates all private backend paths by exporting standardized public tables (archived on
Harvard Dataverse and rebuildable from live Esri IAB2024 + BharAtlas + Data.gov.in endpoints):
  - runs/public-sources/esri_iab2024/<slug>.parquet  (all 36 States & UTs)
  - runs/public-sources/lgd_gp_crosswalk.parquet     (LGD village -> Gram Panchayat mapping)
  - runs/public-sources/livestock_20th_village.parquet (DAHD 20th Livestock Census village totals)
  - runs/public-sources/apmc_markets_datagov.parquet (Data.gov.in / Agmarknet 4,980 APMC mandis)
  - runs/public-sources/service_hubs.parquet         (Unified APMC + NIC PHC/CHC/Hosp + UDISE High Schools)
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import sqlite3
import time
from typing import Any

import pyarrow as pa
import pyarrow.parquet as pq
import requests
from shapely import from_wkb, make_valid
from shapely.geometry import shape

from open_delimitation.bharatlas import BHARATLAS_CACHE_DIR, prefetch_bharatlas_layers
from open_delimitation.firewall import verify_clean_columns


PUBLIC_SOURCES_DIR = Path("runs/public-sources")
ESRI_LIVE_URL = "https://livingatlas.esri.in/server/rest/services/IAB2024/Village_Demographics_2024/MapServer/0/query"

# Optional local mirror paths via environment variables (never hardcoded; live REST/Parquet used by default)
_BOOTSTRAP_ESRI_MIRROR = Path(os.environ.get("OPEN_DELIMITATION_ESRI_MIRROR", "runs/upstream-cache/esri_iab2024_mirror.gpkg"))
_BOOTSTRAP_LGD_DB = Path(os.environ.get("OPEN_DELIMITATION_LGD_DB", "runs/upstream-cache/lgd_admin_lookup.sqlite3"))
_BOOTSTRAP_LIVESTOCK_GPKG = Path(os.environ.get("OPEN_DELIMITATION_LIVESTOCK_GPKG", "runs/upstream-cache/dahd_livestock_20.gpkg"))
_LOCAL_APMC_JSON = Path(os.environ.get("OPEN_DELIMITATION_APMC_JSON", ".local/agmarknet_apmc_locations.json"))

ALL_36_STATES: list[tuple[str, int]] = [
    ("jammu-kashmir", 1),
    ("himachal", 2),
    ("punjab", 3),
    ("chandigarh", 4),
    ("uttarakhand", 5),
    ("haryana", 6),
    ("delhi", 7),
    ("rajasthan", 8),
    ("uttar-pradesh", 9),
    ("bihar", 10),
    ("sikkim", 11),
    ("arunachal", 12),
    ("nagaland", 13),
    ("manipur", 14),
    ("mizoram", 15),
    ("tripura", 16),
    ("meghalaya", 17),
    ("assam", 18),
    ("west-bengal", 19),
    ("jharkhand", 20),
    ("odisha", 21),
    ("chhattisgarh", 22),
    ("madhya-pradesh", 23),
    ("gujarat", 24),
    ("maharashtra", 27),
    ("andhra-pradesh", 28),
    ("karnataka", 29),
    ("goa", 30),
    ("lakshadweep", 31),
    ("kerala", 32),
    ("tamilnadu", 33),
    ("puducherry", 34),
    ("andaman-nicobar", 35),
    ("telangana", 36),
    ("ladakh", 37),
    ("dnhdd", 38),
]


def _strip_gpkg_header(blob: bytes) -> bytes:
    if len(blob) < 8 or blob[:2] != b"GP":
        return blob
    flags = blob[3]
    env_ind = (flags >> 1) & 0x07
    env_sizes = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}
    offset = 8 + env_sizes.get(env_ind, 0)
    return blob[offset:]


def fetch_esri_state_geometries_live(state_code_int: int, out_parquet: Path) -> int:
    """Fetch a full state's village/town polygons & Census 2011 counts directly from live Esri IAB2024 REST."""
    r_ids = requests.get(
        ESRI_LIVE_URL,
        params={"where": f"lgd_statecode={state_code_int}", "returnIdsOnly": "true", "f": "json"},
        timeout=30,
    )
    r_ids.raise_for_status()
    oids = sorted(r_ids.json().get("objectIds") or [])
    fields = (
        "objectid,name,subdistrict,district,lgd_statecode,lgd_districtcode,"
        "lgd_subdistrictcode,lgd_villagecode,censuscode2011,level_2011,tru_2011,"
        "tot_p_2011,p_sc_2011,p_st_2011"
    )
    rows: list[dict[str, Any]] = []
    for i in range(0, len(oids), 500):
        batch = oids[i : i + 500]
        r = requests.post(
            ESRI_LIVE_URL,
            data={
                "objectIds": ",".join(str(x) for x in batch),
                "outFields": fields,
                "outSR": 4326,
                "returnGeometry": "true",
                "f": "geojson",
            },
            timeout=120,
        )
        r.raise_for_status()
        for feat in r.json().get("features", []):
            p = feat.get("properties") or {}
            geom_obj = feat.get("geometry")
            if not geom_obj:
                continue
            g = shape(geom_obj)
            if not g.is_valid:
                g = make_valid(g)
            if g.is_empty:
                continue
            rows.append(
                {
                    "objectid": int(p.get("objectid") or 0),
                    "wkb_wgs84": g.wkb,
                    "name": str(p.get("name") or ""),
                    "subdistrict": str(p.get("subdistrict") or ""),
                    "district": str(p.get("district") or ""),
                    "lgd_statecode": int(p.get("lgd_statecode") or state_code_int),
                    "lgd_districtcode": str(p.get("lgd_districtcode") or ""),
                    "lgd_subdistrictcode": str(p.get("lgd_subdistrictcode") or ""),
                    "lgd_villagecode": str(p.get("lgd_villagecode") or ""),
                    "censuscode2011": str(p.get("censuscode2011") or ""),
                    "level_2011": str(p.get("level_2011") or "Village"),
                    "tru_2011": str(p.get("tru_2011") or ""),
                    "tot_p_2011": int(p.get("tot_p_2011") or 0),
                    "p_sc_2011": int(p.get("p_sc_2011") or 0),
                    "p_st_2011": int(p.get("p_st_2011") or 0),
                }
            )
    if rows:
        verify_clean_columns(list(rows[0].keys()), allow_sc_st=True)
    out_parquet.parent.mkdir(parents=True, exist_ok=True)
    pq.write_table(pa.Table.from_pylist(rows), out_parquet, compression="zstd")
    return len(rows)


def build_esri_state_parquets(*, live_esri: bool = False) -> None:
    out_dir = PUBLIC_SOURCES_DIR / "esri_iab2024"
    out_dir.mkdir(parents=True, exist_ok=True)
    t0 = time.time()

    if live_esri or not _BOOTSTRAP_ESRI_MIRROR.exists():
        for slug, sc in ALL_36_STATES:
            dest = out_dir / f"{slug}.parquet"
            if dest.exists() and dest.stat().st_size > 1000:
                continue
            n = fetch_esri_state_geometries_live(sc, dest)
            print(f"  [LIVE Esri] {slug} ({sc}): {n:,d} rows", flush=True)
        return

    con = sqlite3.connect(f"file:{_BOOTSTRAP_ESRI_MIRROR}?immutable=1", uri=True)
    total_rows = 0
    for slug, sc in ALL_36_STATES:
        dest = out_dir / f"{slug}.parquet"
        if dest.exists() and dest.stat().st_size > 1000:
            total_rows += pq.ParquetFile(dest).metadata.num_rows
            continue
        esri_json = Path(f"runs/{slug}-source/esri-{slug}-demographics.json")
        esri_rows = json.loads(esri_json.read_text(encoding="utf-8"))
        esri_by_oid = {int(r["objectid"]): r for r in esri_rows}

        db_rows = con.execute(
            """
            SELECT objectid, geom, name, subdistrict, district, lgd_villagecode,
                   lgd_subdistrictcode, lgd_districtcode, censuscode2011, level_2011, tru_2011
            FROM india_villages
            WHERE lgd_statecode = ?
            ORDER BY objectid
            """,
            (sc,),
        ).fetchall()

        records: list[dict[str, Any]] = []
        for oid, geom_blob, name, subdist, dist, lgd_v, lgd_s, lgd_d, c2011, lv2011, tru2011 in db_rows:
            oid_i = int(oid)
            wkb = _strip_gpkg_header(bytes(geom_blob))
            er = esri_by_oid.get(oid_i, {})
            records.append(
                {
                    "objectid": oid_i,
                    "wkb_wgs84": wkb,
                    "name": str(name or er.get("name") or ""),
                    "subdistrict": str(subdist or er.get("subdistrict") or ""),
                    "district": str(dist or er.get("district") or ""),
                    "lgd_statecode": sc,
                    "lgd_districtcode": "" if lgd_d is None else str(int(lgd_d)),
                    "lgd_subdistrictcode": "" if lgd_s is None else str(int(lgd_s)),
                    "lgd_villagecode": "" if lgd_v is None else str(int(lgd_v)),
                    "censuscode2011": str(c2011 or er.get("censuscode2011") or "").strip(),
                    "level_2011": str(lv2011 or er.get("level_2011") or "Village"),
                    "tru_2011": str(tru2011 or er.get("tru_2011") or ""),
                    "tot_p_2011": int(er.get("tot_p_2011") or 0),
                    "p_sc_2011": int(er.get("p_sc_2011") or 0),
                    "p_st_2011": int(er.get("p_st_2011") or 0),
                }
            )
        verify_clean_columns(list(records[0].keys()), allow_sc_st=True)
        pq.write_table(pa.Table.from_pylist(records), dest, compression="zstd")
        total_rows += len(records)
    con.close()
    print(f"[OK] Exported 36 Esri IAB2024 state GeoParquets ({total_rows:,d} total units) in {time.time()-t0:.1f}s", flush=True)


def build_lgd_gp_crosswalk() -> None:
    dest = PUBLIC_SOURCES_DIR / "lgd_gp_crosswalk.parquet"
    if dest.exists() and dest.stat().st_size > 1000:
        return
    t0 = time.time()
    rows: list[dict[str, Any]] = []
    if _BOOTSTRAP_LGD_DB.exists():
        con = sqlite3.connect(f"file:{_BOOTSTRAP_LGD_DB}?immutable=1", uri=True)
        for sc, vcode, pcode, pname in con.execute(
            """
            SELECT p.state_code, l.village_code, l.panchayat_code, p.panchayat_name_english
            FROM panchayat_village_links l
            JOIN panchayats p ON p.panchayat_code = l.panchayat_code
            WHERE l.village_code IS NOT NULL AND l.panchayat_code IS NOT NULL
            ORDER BY p.state_code, l.village_code
            """
        ):
            rows.append(
                {
                    "state_code": int(sc),
                    "lgd_villagecode": str(vcode),
                    "gp_code": str(pcode),
                    "gp_name": str(pname or ""),
                }
            )
        con.close()
    else:
        # Live fallback from BharAtlas LGD_panchayats.parquet
        lp = BHARATLAS_CACHE_DIR / "LGD_panchayats.parquet"
        if not lp.exists():
            url = "https://data.bharatlas.com/admin/panchayats/LGD_panchayats.parquet"
            with requests.get(url, stream=True, timeout=180) as r:
                r.raise_for_status()
                with lp.open("wb") as fh:
                    for ch in r.iter_content(chunk_size=1024 * 1024):
                        if ch:
                            fh.write(ch)
        tbl = pq.read_table(lp, columns=["st_lgd", "vilcode11", "gpcode", "gpname"])
        for sc, vc, gc, gn in zip(
            tbl["st_lgd"].to_pylist(),
            tbl["vilcode11"].to_pylist(),
            tbl["gpcode"].to_pylist(),
            tbl["gpname"].to_pylist(),
        ):
            if sc is not None and vc and gc:
                rows.append(
                    {
                        "state_code": int(sc),
                        "lgd_villagecode": str(vc),
                        "gp_code": str(gc),
                        "gp_name": str(gn or ""),
                    }
                )
    verify_clean_columns(list(rows[0].keys()), allow_sc_st=False)
    pq.write_table(pa.Table.from_pylist(rows), dest, compression="zstd")
    print(f"[OK] Exported lgd_gp_crosswalk.parquet ({len(rows):,d} links, {dest.stat().st_size/1e6:.2f} MB) in {time.time()-t0:.1f}s", flush=True)


def build_livestock_parquet() -> None:
    dest = PUBLIC_SOURCES_DIR / "livestock_20th_village.parquet"
    if dest.exists() and dest.stat().st_size > 1000:
        return
    t0 = time.time()
    if not _BOOTSTRAP_LIVESTOCK_GPKG.exists():
        print("[WARN] Local 20th Livestock GPKG not found; skipping bootstrap export.", flush=True)
        return
    con = sqlite3.connect(f"file:{_BOOTSTRAP_LIVESTOCK_GPKG}?immutable=1", uri=True)
    agg: dict[tuple[str, str], int] = {}
    for st_id, vil_id, tot in con.execute(
        """
        SELECT pc11_state_id, pc11_village_id,
               COALESCE(cattle_total,0) + COALESCE(buffalo_total,0) + COALESCE(sheep_total,0) + COALESCE(goat_total,0)
        FROM cs_village_livestock_census_20
        WHERE pc11_state_id IS NOT NULL AND pc11_village_id IS NOT NULL
        """
    ):
        st_s = str(st_id).strip().zfill(2)
        v_s = str(vil_id).strip().zfill(6)
        val = int(tot or 0)
        if val > 0:
            agg[(st_s, v_s)] = agg.get((st_s, v_s), 0) + val
    con.close()
    rows = [{"pc11_state_id": k[0], "pc11_village_id": k[1], "livestock_total": v} for k, v in sorted(agg.items())]
    verify_clean_columns(list(rows[0].keys()), allow_sc_st=False)
    pq.write_table(pa.Table.from_pylist(rows), dest, compression="zstd")
    print(f"[OK] Exported livestock_20th_village.parquet ({len(rows):,d} villages, {dest.stat().st_size/1e6:.2f} MB) in {time.time()-t0:.1f}s", flush=True)


def build_apmc_and_service_hubs() -> None:
    t0 = time.time()
    apmc_dest = PUBLIC_SOURCES_DIR / "apmc_markets_datagov.parquet"
    hubs_dest = PUBLIC_SOURCES_DIR / "service_hubs.parquet"

    hub_rows: list[dict[str, Any]] = []

    # 1. Data.gov.in / Agmarknet APMC Markets (4,980 mandis)
    if _LOCAL_APMC_JSON.exists():
        raw = json.loads(_LOCAL_APMC_JSON.read_text(encoding="utf-8"))
        markets = raw.get("data", {}).get("markets", [])
        apmc_rows: list[dict[str, Any]] = []
        seen_apmc: set[int] = set()
        for m in markets:
            try:
                lat = float(m.get("latitude"))
                lon = float(m.get("longitude"))
            except (TypeError, ValueError):
                continue
            if not (6.0 <= lat <= 38.0 and 67.0 <= lon <= 98.0):
                continue
            mid = int(m.get("market_id") or 0)
            if mid in seen_apmc:
                continue
            seen_apmc.add(mid)
            rec = {
                "market_id": mid,
                "market_name": str(m.get("market_name") or "").strip(),
                "market_type": str(m.get("market_type") or "").strip(),
                "state_name": str(m.get("state_name") or "").strip(),
                "district_lg_code": str(m.get("district_lg_code") or ""),
                "arrival_mt": float(m.get("arrival_mt") or 0.0),
                "arrival_band": str(m.get("arrival_band") or ""),
                "lon": lon,
                "lat": lat,
            }
            apmc_rows.append(rec)
            hub_rows.append(
                {
                    "hub_id": f"APMC-{mid}",
                    "kind": "apmc",
                    "name": rec["market_name"],
                    "lon": lon,
                    "lat": lat,
                }
            )
        verify_clean_columns(list(apmc_rows[0].keys()), allow_sc_st=False)
        pq.write_table(pa.Table.from_pylist(apmc_rows), apmc_dest, compression="zstd")
        print(f"[OK] Exported apmc_markets_datagov.parquet ({len(apmc_rows):,d} mandis)", flush=True)
    elif apmc_dest.exists():
        tbl = pq.read_table(apmc_dest)
        for r in tbl.to_pylist():
            hub_rows.append(
                {"hub_id": f"APMC-{r['market_id']}", "kind": "apmc", "name": r["market_name"], "lon": r["lon"], "lat": r["lat"]}
            )

    # 2. NIC HealthGIS Hubs (PHC, CHC, Taluk Hospital, District Hospital — multi-village service hubs)
    nic_p = BHARATLAS_CACHE_DIR / "NIC_Health_Facilities.parquet"
    health_count = 0
    if nic_p.exists():
        tbl_h = pq.read_table(nic_p, columns=["OGC_FID", "name", "type", "geom"])
        seen_h: set[tuple[int, int]] = set()
        for fid, nm, tp, wkb in zip(
            tbl_h["OGC_FID"].to_pylist(),
            tbl_h["name"].to_pylist(),
            tbl_h["type"].to_pylist(),
            tbl_h["geom"].to_pylist(),
        ):
            if str(tp or "") not in ("PHC", "CHC", "THO", "DHO") or not wkb:
                continue
            try:
                pt = from_wkb(bytes(wkb))
                lon, lat = float(pt.x), float(pt.y)
            except Exception:
                continue
            if not (6.0 <= lat <= 38.0 and 67.0 <= lon <= 98.0):
                continue
            cell = (int(round(lon * 2000)), int(round(lat * 2000)))
            if cell in seen_h:
                continue
            seen_h.add(cell)
            hub_rows.append(
                {"hub_id": f"HLTH-{fid}", "kind": "health", "name": str(nm or tp or "PHC"), "lon": lon, "lat": lat}
            )
            health_count += 1

    # 3. UDISE+ Secondary & Higher-Secondary Hub Schools (multi-village school catchments)
    udise_p = BHARATLAS_CACHE_DIR / "UDISE_Schools.parquet"
    school_count = 0
    if udise_p.exists():
        sec_cats = {3, 5, 6, 7, 8, 10, 11}
        tbl_s = pq.read_table(udise_p, columns=["udise_sch_", "school_nam", "sch_catego", "longitude", "latitude"])
        seen_s: set[str] = set()
        seen_cell: set[tuple[int, int]] = set()
        for code, nm, cat, lon_v, lat_v in zip(
            tbl_s["udise_sch_"].to_pylist(),
            tbl_s["school_nam"].to_pylist(),
            tbl_s["sch_catego"].to_pylist(),
            tbl_s["longitude"].to_pylist(),
            tbl_s["latitude"].to_pylist(),
        ):
            if cat not in sec_cats or lon_v is None or lat_v is None:
                continue
            try:
                lon, lat = float(lon_v), float(lat_v)
            except (TypeError, ValueError):
                continue
            if not (6.0 <= lat <= 38.0 and 67.0 <= lon <= 98.0):
                continue
            cs = str(code or "").strip()
            if cs and cs in seen_s:
                continue
            cell = (int(round(lon * 1000)), int(round(lat * 1000)))
            if cell in seen_cell:
                continue
            if cs:
                seen_s.add(cs)
            seen_cell.add(cell)
            hub_rows.append(
                {
                    "hub_id": f"SCH-{cs or school_count}",
                    "kind": "school",
                    "name": str(nm or "Secondary School")[:80],
                    "lon": lon,
                    "lat": lat,
                }
            )
            school_count += 1

    verify_clean_columns(list(hub_rows[0].keys()), allow_sc_st=False)
    pq.write_table(pa.Table.from_pylist(hub_rows), hubs_dest, compression="zstd")
    print(
        f"[OK] Exported service_hubs.parquet (total={len(hub_rows):,d}: apmc={sum(1 for r in hub_rows if r['kind']=='apmc'):,d}, "
        f"health={health_count:,d}, secondary_schools={school_count:,d}, {hubs_dest.stat().st_size/1e6:.2f} MB) in {time.time()-t0:.1f}s",
        flush=True,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare clean, self-contained public source Parquets.")
    parser.add_argument("--live-esri", action="store_true", help="Fetch Esri IAB2024 geometries directly from live REST.")
    args = parser.parse_args()

    PUBLIC_SOURCES_DIR.mkdir(parents=True, exist_ok=True)
    prefetch_bharatlas_layers(max_workers=6)
    build_esri_state_parquets(live_esri=args.live_esri)
    build_lgd_gp_crosswalk()
    build_livestock_parquet()
    build_apmc_and_service_hubs()


if __name__ == "__main__":
    main()
