"""Download and cache Esri Census 2011 village/town/ward demographic attributes for Rajasthan + 4 NE states."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import time

import requests


ESRI_VILLAGE_LAYER = "https://livingatlas.esri.in/server/rest/services/IAB2024/Village_Demographics_2024/MapServer/0/query"

TARGETS = (
    (16, "tripura"),
    (17, "meghalaya"),
    (12, "arunachal"),
    (18, "assam"),
    (8, "rajasthan"),
)


def _post_json(url: str, data: dict, timeout: tuple[int, int] = (15, 90)) -> dict:
    for attempt in range(5):
        try:
            r = requests.post(url, data=data, timeout=timeout)
            r.raise_for_status()
            obj = r.json()
            if "error" in obj:
                raise RuntimeError(f"Esri error: {obj['error']}")
            return obj
        except Exception:
            if attempt == 4:
                raise
            time.sleep(2**attempt)
    raise RuntimeError(f"Failed fetching {url}")


def fetch_esri_state_attributes(state_code: int, state_key: str) -> dict:
    out_dir = Path(f"runs/{state_key}-source")
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"esri-{state_key}-demographics.json"
    if out_path.exists():
        raw = out_path.read_bytes()
        return {"file": str(out_path), "sha256": sha256(raw).hexdigest(), "count": len(json.loads(raw))}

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


def main() -> None:
    for sc, key in TARGETS:
        print(f"Fetching Esri Census 2011 attributes for {key} (state_code={sc})...", flush=True)
        m = fetch_esri_state_attributes(sc, key)
        print(f"Cached {key}: {m}", flush=True)


if __name__ == "__main__":
    main()
