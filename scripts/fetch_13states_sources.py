"""Fetch & cache Esri Census 2011 demographics and OSM bridge/pass/ferry/suburb caches for the 13 new states/UTs."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import time

import osmium
import requests


ESRI_VILLAGE_LAYER = "https://livingatlas.esri.in/server/rest/services/IAB2024/Village_Demographics_2024/MapServer/0/query"

# (lgd_statecode, slug, osm_zone, bbox)
NEW_13_STATES = (
    (1, "jammu-kashmir", "northern-zone", (73.70, 32.25, 76.90, 35.15)),
    (37, "ladakh", "northern-zone", (75.50, 32.25, 80.35, 36.05)),
    (3, "punjab", "northern-zone", (73.85, 29.50, 76.95, 32.60)),
    (4, "chandigarh", "northern-zone", (76.68, 30.65, 76.86, 30.82)),
    (7, "delhi", "northern-zone", (76.82, 28.40, 77.36, 28.90)),
    (10, "bihar", "eastern-zone", (83.30, 24.25, 88.35, 27.55)),
    (19, "west-bengal", "eastern-zone", (85.80, 21.50, 89.90, 27.25)),
    (14, "manipur", "north-eastern-zone", (92.95, 23.80, 94.80, 25.72)),
    (28, "andhra-pradesh", "southern-zone", (76.75, 12.60, 84.80, 19.20)),
    (36, "telangana", "southern-zone", (77.20, 15.80, 81.35, 19.95)),
    (29, "karnataka", "southern-zone", (74.05, 11.55, 78.60, 18.50)),
    (32, "kerala", "southern-zone", (74.85, 8.25, 77.45, 12.80)),
    (35, "andaman-nicobar", "southern-zone", (92.15, 6.70, 94.35, 13.75)),
)

GEOFABRIK_ZONES = {
    "northern-zone": "https://download.geofabrik.de/asia/india/northern-zone-latest.osm.pbf",
    "southern-zone": "https://download.geofabrik.de/asia/india/southern-zone-latest.osm.pbf",
    "eastern-zone": "https://download.geofabrik.de/asia/india/eastern-zone-latest.osm.pbf",
    "north-eastern-zone": "https://download.geofabrik.de/asia/india/north-eastern-zone-latest.osm.pbf",
}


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
        rows = json.loads(out_path.read_text(encoding="utf-8"))
        return {
            "state_key": state_key,
            "count": len(rows),
            "sum_pop": sum(int(r.get("tot_p_2011") or 0) for r in rows),
            "sum_sc": sum(int(r.get("p_sc_2011") or 0) for r in rows),
            "sum_st": sum(int(r.get("p_st_2011") or 0) for r in rows),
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


class _OsmExtractor(osmium.SimpleHandler):
    def __init__(self) -> None:
        super().__init__()
        self.bridges: list[dict] = []
        self.ferries: list[dict] = []
        self.passes: list[dict] = []
        self.places: list[dict] = []
        self.rivers: list[list[list[float]]] = []
        self.canals: list[list[list[float]]] = []
        self.railways: list[list[list[float]]] = []
        self.national_highways: list[list[list[float]]] = []
        self.industrial_pts: list[list[float]] = []
        self.wetland_pts: list[list[float]] = []

    def node(self, n) -> None:
        if not n.location.valid():
            return
        t = n.tags
        if not t:
            return
        lon, lat = round(n.location.lon, 5), round(n.location.lat, 5)
        place = t.get("place")
        if place in ("city", "town", "suburb", "quarter", "neighbourhood"):
            nm = t.get("name:en") or t.get("name")
            if nm:
                self.places.append({"name": nm, "place": place, "lon": lon, "lat": lat})
        if t.get("mountain_pass") == "yes" or t.get("natural") == "saddle":
            ele = None
            raw_ele = t.get("ele")
            if raw_ele:
                try:
                    ele = float(str(raw_ele).replace("m", "").replace(",", "").strip().split()[0])
                except Exception:
                    ele = None
            self.passes.append({"name": t.get("name", ""), "ele_m": ele, "lon": lon, "lat": lat})
        if t.get("amenity") == "ferry_terminal":
            self.ferries.append({"name": t.get("name", ""), "lon": lon, "lat": lat})
        if t.get("landuse") == "industrial" or t.get("industrial"):
            self.industrial_pts.append([lon, lat])
        if t.get("natural") == "wetland":
            self.wetland_pts.append([lon, lat])

    def way(self, w) -> None:
        t = w.tags
        if not t or len(w.nodes) < 2:
            return
        hw = t.get("highway")
        ww = t.get("waterway")
        rw = t.get("railway")
        rt = t.get("route")
        br = t.get("bridge")
        lu = t.get("landuse")
        nat = t.get("natural")
        want_line = (
            ww in ("river", "canal")
            or rw in ("rail", "narrow_gauge", "subway", "light_rail")
            or hw in ("trunk", "motorway")
            or rt == "ferry"
            or (br and br != "no" and hw in ("motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential"))
        )
        if not want_line and lu != "industrial" and nat != "wetland":
            return
        coords = []
        for nd in w.nodes:
            if nd.location.valid():
                coords.append([round(nd.location.lon, 5), round(nd.location.lat, 5)])
        if not coords:
            return
        mid = coords[len(coords) // 2]
        if br and br != "no" and hw:
            self.bridges.append({"lon": mid[0], "lat": mid[1], "highway": hw})
        if rt == "ferry":
            self.ferries.append({"name": t.get("name", ""), "lon": mid[0], "lat": mid[1]})
        if lu == "industrial":
            self.industrial_pts.append(mid)
        if nat == "wetland":
            self.wetland_pts.append(mid)
        if len(coords) >= 2:
            step = max(1, len(coords) // 25)
            simp = coords[::step]
            if simp[-1] != coords[-1]:
                simp.append(coords[-1])
            if ww == "river":
                self.rivers.append(simp)
            elif ww == "canal":
                self.canals.append(simp)
            elif rw in ("rail", "narrow_gauge", "subway", "light_rail"):
                self.railways.append(simp)
            elif hw in ("trunk", "motorway"):
                self.national_highways.append(simp)


def parse_osm_pbf_to_json(pbf_path: Path, out_json: Path) -> dict:
    if out_json.exists() and out_json.stat().st_size > 100:
        return {"file": out_json.name, "cached": True}
    h = _OsmExtractor()
    h.apply_file(str(pbf_path), locations=True, idx="flex_mem")
    data = {
        "bridges": h.bridges,
        "ferries": h.ferries,
        "passes": h.passes,
        "places": h.places,
        "rivers": h.rivers,
        "canals": h.canals,
        "railways": h.railways,
        "national_highways": h.national_highways,
        "industrial_pts": h.industrial_pts,
        "wetland_pts": h.wetland_pts,
    }
    out_json.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    return {
        "file": out_json.name,
        "bridges": len(h.bridges),
        "ferries": len(h.ferries),
        "passes": len(h.passes),
        "places": len(h.places),
        "rivers": len(h.rivers),
    }


OSM_FR_BASE = "https://download.openstreetmap.fr/extracts/asia/india"
OSM_FR_FILES = {
    "jammu-kashmir": "jammu_and_kashmir-latest.osm.pbf",
    "ladakh": "ladakh-latest.osm.pbf",
    "punjab": "punjab-latest.osm.pbf",
    "chandigarh": "chandigarh-latest.osm.pbf",
    "delhi": "national_capital_territory_of_delhi-latest.osm.pbf",
    "bihar": "bihar-latest.osm.pbf",
    "west-bengal": "west_bengal-latest.osm.pbf",
    "manipur": "manipur-latest.osm.pbf",
    "andhra-pradesh": "andhra_pradesh-latest.osm.pbf",
    "telangana": "telangana-latest.osm.pbf",
    "karnataka": "karnataka-latest.osm.pbf",
    "kerala": "kerala-latest.osm.pbf",
    "andaman-nicobar": "andaman_and_nicobar_islands-latest.osm.pbf",
}


def _download_and_parse_one_state(slug: str) -> dict:
    osm_dir = Path("runs/osm-cache")
    osm_dir.mkdir(parents=True, exist_ok=True)
    out_json = osm_dir / f"{slug}.json"
    if out_json.exists() and out_json.stat().st_size > 100:
        return {"slug": slug, "cached": True}

    pbf_path = osm_dir / f"{slug}.osm.pbf"
    if not pbf_path.exists() or pbf_path.stat().st_size < 10_000:
        fname = OSM_FR_FILES[slug]
        url = f"{OSM_FR_BASE}/{fname}"
        tmp = pbf_path.with_suffix(".tmp")
        for attempt in range(4):
            try:
                with requests.get(url, stream=True, timeout=(15, 180)) as r:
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


def fetch_and_extract_osm_zones() -> None:
    slugs = [slug for _, slug, _, _ in NEW_13_STATES]
    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(_download_and_parse_one_state, slugs))


def main() -> None:
    import sys

    mode = sys.argv[1] if len(sys.argv) > 1 else "all"
    if mode in ("all", "esri"):
        for sc, slug, _, _ in NEW_13_STATES:
            m = fetch_esri_state_attributes(sc, slug)
            print(f"Esri {slug}: {m}", flush=True)
    if mode in ("all", "osm"):
        fetch_and_extract_osm_zones()


if __name__ == "__main__":
    main()
