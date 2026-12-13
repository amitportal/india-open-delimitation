#!/usr/bin/env python3
"""Compile compact citizen-explainer data for /how-it-works#citizen-lab.

Reads verified open artifacts from web/data/ and spec/rules-india-v1.yaml and writes
web/data/india/explainer.json.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
import yaml

ROOT = Path(__file__).resolve().parent.parent
DELIM_WEB = ROOT / "web" / "data"
SPEC_PATH = ROOT / "spec" / "rules-india-v1.yaml"
OUT_PATH = DELIM_WEB / "india" / "explainer.json"

# Fallback national totals when not stored in web/data/india/summary.json
# (from the 36-state verified datapack compilation).
DEFAULT_UNITS_TOTAL = 673820
DEFAULT_HUBS_TOTAL = 224429


def _dist_point_segment(p: list[float], a: list[float], b: list[float]) -> float:
    dx = b[0] - a[0]
    dy = b[1] - a[1]
    if dx == 0.0 and dy == 0.0:
        return math.hypot(p[0] - a[0], p[1] - a[1])
    t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)
    t = max(0.0, min(1.0, t))
    return math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))


def _rdp(pts: list[list[float]], eps: float) -> list[list[float]]:
    if len(pts) <= 3:
        return pts
    max_d = -1.0
    idx = 0
    a, b = pts[0], pts[-1]
    for i in range(1, len(pts) - 1):
        d = _dist_point_segment(pts[i], a, b)
        if d > max_d:
            max_d = d
            idx = i
    if max_d > eps:
        left = _rdp(pts[: idx + 1], eps)
        right = _rdp(pts[idx:], eps)
        return left[:-1] + right
    return [a, b]


def simplify_ring(ring: list[list[float]], eps: float = 0.018) -> list[list[float]]:
    if len(ring) <= 5:
        return [[round(c[0], 3), round(c[1], 3)] for c in ring]
    closed = ring[0] == ring[-1]
    pts = ring[:-1] if closed else ring
    simp = _rdp(pts, eps)
    if len(simp) < 3:
        step = max(1, len(pts) // 4)
        simp = pts[::step]
    rounded = [[round(c[0], 3), round(c[1], 3)] for c in simp]
    if closed and rounded[0] != rounded[-1]:
        rounded.append(rounded[0])
    return rounded


def ring_area(ring: list[list[float]]) -> float:
    area = 0.0
    for i in range(len(ring) - 1):
        area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
    return abs(area) * 0.5


def simplify_geometry(geom: dict, eps: float = 0.018) -> list[list[list[float]]]:
    """Return simplified outer polygon rings sorted by descending area."""
    rings: list[list[list[float]]] = []
    gtype = geom.get("type")
    coords = geom.get("coordinates", [])
    if gtype == "Polygon" and coords:
        rings.append(coords[0])
    elif gtype == "MultiPolygon":
        for poly in coords:
            if poly:
                rings.append(poly[0])
    rings.sort(key=ring_area, reverse=True)
    kept = rings[:1] if rings else []
    return [simplify_ring(r, eps=eps) for r in kept]


def ring_centroid(ring: list[list[float]]) -> list[float]:
    if not ring:
        return [0.0, 0.0]
    pts = ring[:-1] if len(ring) > 1 and ring[0] == ring[-1] else ring
    x = sum(p[0] for p in pts) / len(pts)
    y = sum(p[1] for p in pts) / len(pts)
    return [round(x, 3), round(y, 3)]


def build_explainer_payload(root: Path = ROOT) -> dict:
    delim_web = root / "web" / "data"
    spec_path = root / "spec" / "rules-india-v1.yaml"

    source_relpaths = [
        "web/data/india/summary.json",
        "web/data/himachal/report.json",
        "web/data/himachal/esre_audit.json",
        "web/data/himachal/districts.geojson",
        "web/data/himachal/assembly.geojson",
        "web/data/himachal/parliament.geojson",
        "spec/rules-india-v1.yaml",
    ]

    summary = json.loads((delim_web / "india" / "summary.json").read_text(encoding="utf-8"))
    hp_report = json.loads((delim_web / "himachal" / "report.json").read_text(encoding="utf-8"))
    hp_esre = json.loads((delim_web / "himachal" / "esre_audit.json").read_text(encoding="utf-8"))
    hp_districts_geo = json.loads((delim_web / "himachal" / "districts.geojson").read_text(encoding="utf-8"))
    hp_ac_geo = json.loads((delim_web / "himachal" / "assembly.geojson").read_text(encoding="utf-8"))
    hp_pc_geo = json.loads((delim_web / "himachal" / "parliament.geojson").read_text(encoding="utf-8"))
    spec = yaml.safe_load(spec_path.read_text(encoding="utf-8"))
    esre_spec = spec["sparse_exception_esre"]

    states = []
    for s in summary["states"]:
        states.append(
            {
                "slug": s["slug"],
                "name": s["name"],
                "pop_2011": s["pop_2011"],
                "pop_2026": s["pop_2026"],
                "current_ac": s["current_ac_seats"],
                "current_pc": s["current_pc_seats"],
                "proposed_ac_2011": s["proposed_ac_2011"],
                "proposed_pc_2011": s["proposed_pc_2011"],
                "approx_ac_2026": s["approx_ac_2026"],
                "approx_pc_2026": s["approx_pc_2026"],
                "esre_seats": int(s["esre_seats"]),
                "mean_district_iou": round(float(s["mean_district_iou"]), 2),
                "max_ac_dev_pct": round(float(s["max_ac_dev_pct"]), 2),
                "max_pc_dev_pct": round(float(s["max_pc_dev_pct"]), 2),
                "districts": s["districts"],
                "sha256": str(s.get("frozen_sha256", ""))[:12],
                "centroid": [round(float(s["centroid"][0]), 2), round(float(s["centroid"][1]), 2)],
            }
        )

    all_pts: list[list[float]] = []

    def extract_features(fc: dict, mode: str, eps: float) -> list[dict]:
        out = []
        for feat in fc["features"]:
            props = feat["properties"]
            rings = simplify_geometry(feat["geometry"], eps=eps)
            if not rings:
                continue
            for pt in rings[0]:
                all_pts.append(pt)
            item = {"rings": rings, "centroid": ring_centroid(rings[0])}
            if mode == "district":
                item.update(
                    {
                        "code": props["district_code"],
                        "name": props["district_name"],
                        "is_esre": bool(props["is_esre"]),
                        "ac_seats": int(props["ac_seats"]),
                        "pop": int(props["proposed_population"]),
                        "iou": round(float(props["area_iou"]), 4),
                    }
                )
            elif mode == "ac":
                item.update(
                    {
                        "id": props["id"],
                        "name": props["name"],
                        "district": props["district_name"],
                        "pc_id": props["pc_id"],
                        "is_esre": bool(props["is_esre"]),
                        "pop": int(props["population"]),
                        "dev_pct": round(float(props["deviation_pct"]), 2),
                    }
                )
            elif mode == "pc":
                item.update(
                    {
                        "id": props["id"],
                        "name": props["name"],
                        "ac_count": int(props["ac_count"]),
                        "pop": int(props["population"]),
                    }
                )
            out.append(item)
        return out

    hp_districts = extract_features(hp_districts_geo, "district", eps=0.022)
    hp_acs = extract_features(hp_ac_geo, "ac", eps=0.018)
    hp_pcs = extract_features(hp_pc_geo, "pc", eps=0.022)

    xs = [p[0] for p in all_pts]
    ys = [p[1] for p in all_pts]
    bbox = [round(min(xs), 3), round(min(ys), 3), round(max(xs), 3), round(max(ys), 3)]

    esre_audit = []
    for row in hp_esre:
        esre_audit.append(
            {
                "id": row["region_id"],
                "name": row["region_name"],
                "pop": int(row["population"]),
                "density": round(float(row["density_per_km2"]), 2),
                "frontier_pct": round(float(row["frontier_lulc_share"]) * 100, 1),
                "travel_min": round(float(row["worst_season_travel_minutes"]), 1),
                "corridors": int(row["all_weather_corridors"]),
                "barrier_pct": round(float(row["boundary_barrier_share"]) * 100, 1),
                "domination_pct": round(float(row["external_domination_share"]) * 100, 1),
                "gates": [
                    bool(row["passes_sparsity"]),
                    bool(row["passes_reachability"]),
                    bool(row["passes_barrier"]),
                    bool(row["passes_domination"]),
                ],
                "certified": bool(row["certified"]),
            }
        )

    esre_thresholds = {
        "max_density_per_km2": float(esre_spec["max_density_per_km2"]),
        "min_frontier_lulc_share": float(esre_spec["min_frontier_lulc_share"]),
        "min_worst_season_travel_minutes": float(esre_spec["min_worst_season_travel_minutes"]),
        "max_all_weather_corridors": int(esre_spec["max_all_weather_corridors"]),
        "min_boundary_barrier_share": float(esre_spec["min_boundary_barrier_share"]),
        "min_external_domination_share": float(esre_spec["min_external_domination_share"]),
    }

    frozen_sha = str(hp_report["frozen_assignments_sha256"])

    return {
        "totals": {
            "states_uts": summary["total_states_uts"],
            "pop_2011": summary["india_pop_2011"],
            "pop_2026": summary["india_pop_2026"],
            "units_total": int(summary.get("units_total", DEFAULT_UNITS_TOTAL)),
            "hubs_total": int(summary.get("hubs_total", DEFAULT_HUBS_TOTAL)),
            "proposed_ac_2011": summary["approx_total_ac_2011"],
            "proposed_pc_2011": summary["approx_total_pc_2011"],
            "esre_seats_national": sum(s["esre_seats"] for s in states),
            "adjacent_sc_pcs_national": 0,
        },
        "tolerance_pct": 10,
        "esre_thresholds": esre_thresholds,
        "source": {
            "files": source_relpaths,
            "generated_from_sha": frozen_sha,
        },
        "states": states,
        "himachal": {
            "bbox": bbox,
            "population": hp_report["population"],
            "atom_count": hp_report["atom_count"],
            "edge_count": hp_report["datapack_manifest"]["edge_count"],
            "mean_district_iou": round(float(hp_report["mean_district_area_iou"]) * 100, 2),
            "max_ac_dev_pct": round(float(hp_report["max_non_esre_ac_deviation_pct"]), 2),
            "max_pc_dev_pct": round(float(hp_report["max_pc_deviation_pct"]), 2),
            "frozen_sha256": frozen_sha[:16],
            "districts": hp_districts,
            "assembly": hp_acs,
            "parliament": hp_pcs,
            "esre_audit": esre_audit,
        },
    }


def main() -> int:
    payload = build_explainer_payload(ROOT)
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(payload, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    hp = payload["himachal"]
    print(
        f"Wrote {OUT_PATH.relative_to(ROOT)} ({OUT_PATH.stat().st_size:,} bytes): "
        f"{len(payload['states'])} states, {len(hp['districts'])} HP districts, "
        f"{len(hp['assembly'])} HP ACs, {len(hp['parliament'])} HP PCs, "
        f"esre_seats_national={payload['totals']['esre_seats_national']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
