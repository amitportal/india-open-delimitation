"""Download and cache Gujarat's 26 ORGI Census 2011 PCA TV workbooks, Esri attributes, and Esri wards."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
import time

from openpyxl import load_workbook
import requests


GUJARAT_PCA_CATALOG_IDS = list(range(6659, 6685))
ESRI_VILLAGE_LAYER = "https://livingatlas.esri.in/server/rest/services/IAB2024/Village_Demographics_2024/MapServer/0/query"
ESRI_WARD_LAYER = "https://livingatlas.esri.in/server1/rest/services/Wards/India_Ward_Boundaries/MapServer/0/query"


def _get_bytes(url: str, params: dict | None = None, timeout: tuple[int, int] = (15, 90), *, post: bool = False) -> bytes:
    for attempt in range(4):
        try:
            r = requests.post(url, data=params, timeout=timeout) if post else requests.get(url, params=params, timeout=timeout)
            r.raise_for_status()
            return r.content
        except requests.RequestException:
            if attempt == 3:
                raise
            time.sleep(2**attempt)
    raise RuntimeError(f"Failed fetching {url}")


def fetch_pca_workbooks(out_dir: Path) -> dict[str, dict]:
    out_dir.mkdir(parents=True, exist_ok=True)

    def one(cid: int) -> tuple[str, dict]:
        xlsx = out_dir / f"pca-{cid}.xlsx"
        url_file = out_dir / f"pca-{cid}.url"
        catalog_url = f"https://censusindia.gov.in/nada/index.php/catalog/{cid}"
        if not xlsx.exists():
            html = _get_bytes(catalog_url).decode("utf-8", errors="ignore")
            links = re.findall(r'href="([^"]+/download/[^"]+\.xlsx)"', html, re.I)
            if not links:
                raise ValueError(f"No .xlsx download link on {catalog_url}")
            raw = _get_bytes(links[0])
            load_workbook(BytesIO(raw), read_only=True).close()
            url_file.write_text(links[0], encoding="utf-8")
            tmp = xlsx.with_suffix(".partial")
            tmp.write_bytes(raw)
            tmp.replace(xlsx)
        raw = xlsx.read_bytes()
        return f"pca-{cid}.xlsx", {
            "catalog_id": cid,
            "url": url_file.read_text(encoding="utf-8").strip() if url_file.exists() else catalog_url,
            "sha256": sha256(raw).hexdigest(),
            "bytes": len(raw),
        }

    with ThreadPoolExecutor(6) as pool:
        return dict(pool.map(one, GUJARAT_PCA_CATALOG_IDS))


def fetch_esri_gujarat_attributes(out_dir: Path) -> dict:
    """Fetch attribute-only rows (tot_p_2011, p_sc_2011, p_st_2011, lgd codes) for all 18,761 Gujarat polygons."""
    out_path = out_dir / "esri-gujarat-demographics.json"
    if out_path.exists():
        raw = out_path.read_bytes()
        return {"file": out_path.name, "sha256": sha256(raw).hexdigest(), "count": len(json.loads(raw))}

    ids_resp = json.loads(
        _get_bytes(
            ESRI_VILLAGE_LAYER,
            {"where": "lgd_statecode=24", "returnIdsOnly": "true", "f": "json"},
        )
    )
    oids = sorted(ids_resp["objectIds"])
    batches = [oids[i : i + 500] for i in range(0, len(oids), 500)]

    fields = (
        "objectid,uid,name,district,subdistrict,lgd_villagecode,lgd_subdistrictcode,"
        "lgd_districtcode,censuscode2011,level_2011,tru_2011,tot_p_2011,p_sc_2011,p_st_2011"
    )

    def fetch_batch(chunk: list[int]) -> list[dict]:
        resp = json.loads(
            _get_bytes(
                ESRI_VILLAGE_LAYER,
                {
                    "objectIds": ",".join(map(str, chunk)),
                    "outFields": fields,
                    "returnGeometry": "false",
                    "f": "json",
                },
                post=True,
            )
        )
        return [f["attributes"] for f in resp["features"]]

    rows: list[dict] = []
    with ThreadPoolExecutor(6) as pool:
        for part in pool.map(fetch_batch, batches):
            rows.extend(part)
    rows.sort(key=lambda r: int(r["objectid"]))
    encoded = json.dumps(rows, separators=(",", ":")).encode("utf-8")
    out_path.write_bytes(encoded)
    return {"file": out_path.name, "sha256": sha256(encoded).hexdigest(), "count": len(rows)}


def fetch_esri_gujarat_wards(out_dir: Path) -> dict:
    """Fetch available Esri municipal ward polygons in Gujarat."""
    out_path = out_dir / "esri-gujarat-wards.geojson"
    if out_path.exists():
        raw = out_path.read_bytes()
        return {"file": out_path.name, "sha256": sha256(raw).hexdigest(), "count": len(json.loads(raw)["features"])}

    raw = _get_bytes(
        ESRI_WARD_LAYER,
        {
            "where": "state='Gujarat' OR state='GUJARAT'",
            "outFields": "objectid,id,name,code,town,district,state",
            "outSR": 4326,
            "returnGeometry": "true",
            "f": "geojson",
        },
    )
    obj = json.loads(raw)
    out_path.write_bytes(raw)
    return {"file": out_path.name, "sha256": sha256(raw).hexdigest(), "count": len(obj.get("features", []))}


def main() -> None:
    out_dir = Path("runs/gujarat-source")
    out_dir.mkdir(parents=True, exist_ok=True)
    print("Fetching 26 ORGI Gujarat PCA TV workbooks...", flush=True)
    pca_manifest = fetch_pca_workbooks(out_dir)
    print(f"Cached {len(pca_manifest)} PCA workbooks.", flush=True)
    print("Fetching Esri Gujarat demographic attributes...", flush=True)
    esri_attr = fetch_esri_gujarat_attributes(out_dir)
    print(f"Cached {esri_attr['count']} Esri Gujarat attribute rows.", flush=True)
    print("Fetching Esri Gujarat municipal wards...", flush=True)
    esri_wards = fetch_esri_gujarat_wards(out_dir)
    print(f"Cached {esri_wards['count']} Esri Gujarat ward polygons.", flush=True)

    manifest = {
        "pca_workbooks": pca_manifest,
        "esri_attributes": esri_attr,
        "esri_wards": esri_wards,
    }
    (out_dir / "sources.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print("Gujarat source cache complete:", out_dir / "sources.json", flush=True)


if __name__ == "__main__":
    main()
