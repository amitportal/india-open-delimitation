"""Fast streaming pyosmium extractor for roads, bridges, ferries, rivers, railways, passes, and urban places."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import osmium

from .firewall import sha256_file


MAJOR_HIGHWAYS = frozenset(
    {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary"}
)
WATER_WAYS = frozenset({"river", "canal"})
URBAN_PLACES = frozenset({"city", "town", "suburb", "quarter", "neighbourhood"})


class _RegionalOsmHandler(osmium.SimpleHandler):
    """Single-pass bbox-filtered OSM extractor using pyosmium location cache."""

    def __init__(self, bbox: tuple[float, float, float, float]) -> None:
        super().__init__()
        self.min_lon, self.min_lat, self.max_lon, self.max_lat = bbox
        self.bridges: list[dict[str, Any]] = []
        self.ferries: list[dict[str, Any]] = []
        self.passes: list[dict[str, Any]] = []
        self.places: list[dict[str, Any]] = []
        self.rivers: list[list[tuple[float, float]]] = []
        self.river_names: list[str] = []
        self.canals: list[list[tuple[float, float]]] = []
        self.railways: list[list[tuple[float, float]]] = []
        self.national_highways: list[list[tuple[float, float]]] = []
        self.major_roads: list[list[tuple[float, float]]] = []
        self.industrial_pts: list[tuple[float, float]] = []
        self.wetland_pts: list[tuple[float, float]] = []

    def _in_bbox(self, lon: float, lat: float) -> bool:
        return self.min_lon <= lon <= self.max_lon and self.min_lat <= lat <= self.max_lat

    def node(self, n: osmium.osm.Node) -> None:
        if not n.location.valid():
            return
        lon, lat = n.location.lon, n.location.lat
        if not self._in_bbox(lon, lat):
            return
        tags = n.tags
        if not tags:
            return
        if tags.get("mountain_pass") == "yes" or (tags.get("natural") == "saddle" and "ele" in tags):
            ele_raw = tags.get("ele", "")
            ele = None
            try:
                ele = float(str(ele_raw).replace("m", "").replace(",", "").strip().split()[0])
            except Exception:
                ele = None
            self.passes.append({"name": tags.get("name", "Unnamed Pass"), "lon": round(lon, 5), "lat": round(lat, 5), "ele_m": ele})
        place = tags.get("place")
        if place in URBAN_PLACES and tags.get("name"):
            self.places.append({"name": tags["name"], "place": place, "lon": round(lon, 5), "lat": round(lat, 5)})
        if tags.get("harbour") == "yes" or tags.get("industrial") == "port":
            self.industrial_pts.append((round(lon, 5), round(lat, 5)))

    def way(self, w: osmium.osm.Way) -> None:
        tags = w.tags
        if not tags or len(w.nodes) < 2:
            return
        hw = tags.get("highway")
        ww = tags.get("waterway")
        rw = tags.get("railway")
        route = tags.get("route")
        lu = tags.get("landuse")
        nat = tags.get("natural")

        wanted = (
            (hw in MAJOR_HIGHWAYS)
            or (ww in WATER_WAYS)
            or (rw == "rail")
            or (route == "ferry")
            or (lu in ("industrial", "port", "quarry", "salt_pond"))
            or (nat in ("wetland", "mud"))
        )
        if not wanted:
            return

        coords: list[tuple[float, float]] = []
        any_inside = False
        for nd in w.nodes:
            if nd.location.valid():
                lon, lat = nd.location.lon, nd.location.lat
                if self._in_bbox(lon, lat):
                    any_inside = True
                coords.append((round(lon, 5), round(lat, 5)))
        if not any_inside or len(coords) < 2:
            return

        mid = coords[len(coords) // 2]
        if lu in ("industrial", "port", "quarry"):
            self.industrial_pts.append(mid)
            return
        if lu == "salt_pond" or nat in ("wetland", "mud"):
            self.wetland_pts.append(mid)
            return

        # Downsample long polylines gently for compact spatial indexing while keeping endpoints
        if len(coords) > 12:
            step = max(1, len(coords) // 10)
            simp = coords[::step]
            if simp[-1] != coords[-1]:
                simp.append(coords[-1])
        else:
            simp = coords

        if route == "ferry":
            self.ferries.append({"name": tags.get("name", "OSM Ferry"), "coords": [coords[0], coords[-1]]})
        elif ww == "river":
            self.rivers.append(simp)
            self.river_names.append(tags.get("name", ""))
        elif ww == "canal":
            self.canals.append(simp)
        elif rw == "rail":
            self.railways.append(simp)
        elif hw in MAJOR_HIGHWAYS:
            if tags.get("bridge") in ("yes", "viaduct", "cantilever", "arch", "suspension", "cable_stayed"):
                self.bridges.append({"highway": hw, "lon": mid[0], "lat": mid[1], "ref": tags.get("ref", "")})
            ref = tags.get("ref", "")
            if hw in ("motorway", "trunk") or "NH" in ref.upper():
                self.national_highways.append(simp)
            elif hw in ("primary", "secondary"):
                self.major_roads.append(simp)


def extract_osm_regions_single_pass(
    pbf_path: Path,
    regions: dict[str, tuple[tuple[float, float, float, float], Path]],
) -> dict[str, dict[str, Any]]:
    """Stream-extract multiple regional bounding boxes in a single pass over india.osm.pbf."""
    results: dict[str, dict[str, Any]] = {}
    pending: dict[str, tuple[tuple[float, float, float, float], Path]] = {}
    for key, (bbox, out_path) in regions.items():
        out_path.parent.mkdir(parents=True, exist_ok=True)
        if out_path.exists():
            results[key] = json.loads(out_path.read_text(encoding="utf-8"))
        else:
            pending[key] = (bbox, out_path)
    if not pending:
        return results

    class _MultiHandler(osmium.SimpleHandler):
        def __init__(self) -> None:
            super().__init__()
            self.sub = {k: _RegionalOsmHandler(bbox) for k, (bbox, _) in pending.items()}

        def node(self, n: osmium.osm.Node) -> None:
            if not n.location.valid() or not n.tags:
                return
            for h in self.sub.values():
                h.node(n)

        def way(self, w: osmium.osm.Way) -> None:
            if not w.tags or len(w.nodes) < 2:
                return
            for h in self.sub.values():
                h.way(w)

    mh = _MultiHandler()
    mh.apply_file(str(pbf_path), locations=True, idx="flex_mem")
    src_hash = sha256_file(pbf_path)

    for key, (bbox, out_path) in pending.items():
        h = mh.sub[key]
        payload = {
            "source_pbf": str(pbf_path),
            "source_sha256": src_hash,
            "bbox": list(bbox),
            "counts": {
                "bridges": len(h.bridges),
                "ferries": len(h.ferries),
                "passes": len(h.passes),
                "places": len(h.places),
                "rivers": len(h.rivers),
                "canals": len(h.canals),
                "railways": len(h.railways),
                "national_highways": len(h.national_highways),
                "major_roads": len(h.major_roads),
                "industrial_pts": len(h.industrial_pts),
                "wetland_pts": len(h.wetland_pts),
            },
            "bridges": h.bridges,
            "ferries": h.ferries,
            "passes": h.passes,
            "places": h.places,
            "rivers": h.rivers,
            "river_names": h.river_names,
            "canals": h.canals,
            "railways": h.railways,
            "national_highways": h.national_highways,
            "major_roads": h.major_roads,
            "industrial_pts": h.industrial_pts,
            "wetland_pts": h.wetland_pts,
        }
        tmp = out_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
        tmp.replace(out_path)
        results[key] = payload
    return results


def extract_osm_region(
    pbf_path: Path,
    bbox: tuple[float, float, float, float],
    output_json: Path,
) -> dict[str, Any]:
    """Stream-extract regional infrastructure/hydrology from an OSM PBF and cache to JSON."""
    return extract_osm_regions_single_pass(pbf_path, {"region": (bbox, output_json)})["region"]
