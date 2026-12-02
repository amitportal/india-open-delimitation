"""Fetch & cache Esri Census 2011 demographics and OSM caches for 14 central, coastal, hill, and island Indian States & UTs."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import time

import requests

from fetch_13states_sources import ESRI_VILLAGE_LAYER, OSM_FR_BASE, _post_json, parse_osm_pbf_to_json


CENTRAL_AND_ISLAND_STATES = (
    (31, "lakshadweep", "lakshadweep-latest.osm.pbf"),
    (38, "dnhdd", "dadra_and_nagar_haveli_and_daman_and_diu-latest.osm.pbf"),
    (11, "sikkim", "sikkim-latest.osm.pbf"),
    (15, "mizoram", "mizoram-latest.osm.pbf"),
    (34, "puducherry", "puducherry-latest.osm.pbf"),
    (30, "goa", "goa-latest.osm.pbf"),
    (13, "nagaland", "nagaland-latest.osm.pbf"),
    (5, "uttarakhand", "uttarakhand-latest.osm.pbf"),
    (6, "haryana", "haryana-latest.osm.pbf"),
    (22, "chhattisgarh", "chhattisgarh-latest.osm.pbf"),
    (20, "jharkhand", "jharkhand-latest.osm.pbf"),
    (21, "odisha", "odisha-latest.osm.pbf"),
    (23, "madhya-pradesh", "madhya_pradesh-latest.osm.pbf"),
    (9, "uttar-pradesh", "uttar_pradesh-latest.osm.pbf"),
)


def fetch_esri_state_attributes(state_code: int, state_key: str) -> dict:
    out_dir = Path(f"runs/{state_key}-source")
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"esri-{state_key}-demographics.json"
    if out_path.exists() and out_path.stat().st_size > 100:
        rows = json.loads(out_path.read_text(encoding="utf-8"))
        return {
            "state_key": state_key,
            "cached": True,
            "count": len(rows),
            "sum_pop": sum(int(r.get("tot_p_2011") or 0) for r in rows),
        }

    ids_resp = _post_json(
        ESRI_VILLAGE_LAYER,
        {"where": f"lgd_statecode={state_code}", "returnIdsOnly": "true", "f": "json"},
    )
    oids = sorted(ids_resp["objectIds"])
    batches = [oids[i : i + 500] for i in range(0, len(oids), 500)]
    fields = (
        "objectid,uid,name,district,subdistrict,lgd_villagecode,lgd_subdistrictcode,"
        "lgd_districtcode,censuscode2011,level_2011,tru_2011,tot_p_2011,p_sc_2011,p_st_2011"
    )

    def fetch_batch(chunk: list[int]) -> list[dict]:
        resp = _post_json(
            ESRI_VILLAGE_LAYER,
            {
                "objectIds": ",".join(map(str, chunk)),
                "outFields": fields,
                "returnGeometry": "false",
                "f": "json",
            },
        )
        return [f["attributes"] for f in resp["features"]]

    rows: list[dict] = []
    with ThreadPoolExecutor(8) as pool:
        for part in pool.map(fetch_batch, batches):
            rows.extend(part)

    rows.sort(key=lambda r: int(r["objectid"]))
    encoded = json.dumps(rows, separators=(",", ":")).encode("utf-8")
    tmp = out_path.with_suffix(".tmp")
    tmp.write_bytes(encoded)
    tmp.replace(out_path)
    manifest = {
        "state_code": state_code,
        "state_key": state_key,
        "file": out_path.name,
        "sha256": sha256(encoded).hexdigest(),
        "count": len(rows),
        "sum_pop": sum(int(r.get("tot_p_2011") or 0) for r in rows),
        "sum_sc": sum(int(r.get("p_sc_2011") or 0) for r in rows),
        "sum_st": sum(int(r.get("p_st_2011") or 0) for r in rows),
    }
    (out_dir / "sources.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return manifest


def fetch_and_parse_osm_one(item: tuple[int, str, str]) -> dict:
    _, slug, fname = item
    osm_dir = Path("runs/osm-cache")
    osm_dir.mkdir(parents=True, exist_ok=True)
    out_json = osm_dir / f"{slug}.json"
    if out_json.exists() and out_json.stat().st_size > 100:
        return {"slug": slug, "cached": True}

    pbf_path = osm_dir / f"{slug}.osm.pbf"
    if not pbf_path.exists() or pbf_path.stat().st_size < 1_000:
        url = f"{OSM_FR_BASE}/{fname}"
        tmp = pbf_path.with_suffix(".tmp")
        for attempt in range(4):
            try:
                with requests.get(url, stream=True, timeout=(15, 240)) as r:
                    r.raise_for_status()
                    with tmp.open("wb") as fh:
                        for ch in r.iter_content(chunk_size=1024 * 1024):
                            if ch:
                                fh.write(ch)
                tmp.replace(pbf_path)
                break
            except Exception as exc:
                if attempt == 3:
                    raise RuntimeError(f"Failed downloading {url}: {exc}") from exc
                time.sleep(2**attempt)

    res = parse_osm_pbf_to_json(pbf_path, out_json)
    print(f"OSM {slug}: {res}", flush=True)
    return res


def main() -> None:
    import sys

    mode = sys.argv[1] if len(sys.argv) > 1 else "all"
    if mode in ("all", "esri"):
        for sc, slug, _ in CENTRAL_AND_ISLAND_STATES:
            m = fetch_esri_state_attributes(sc, slug)
            print(f"Esri {slug}: {m}", flush=True)
    if mode in ("all", "osm"):
        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(fetch_and_parse_osm_one, CENTRAL_AND_ISLAND_STATES))


if __name__ == "__main__":
    main()
