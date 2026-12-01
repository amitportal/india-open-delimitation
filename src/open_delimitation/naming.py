"""Deterministic Toponymic Constituency Naming Engine.

Replaces anonymous labels ("AC-001", "PC-04") with unique, geographically familiar
names grounded in:
1. High-overlap continuity with existing ECI constituency names (when overlap >= 55%).
2. Dominant municipal/town/subdistrict headquarters or named urban suburb inside the seat.
3. Cardinal directional disambiguation (North, South, East, West, Central, etc.) when
   a metropolitan city splits into multiple constituencies.
4. Serpentine NW-to-SE numbering mirroring Election Commission of India conventions.
"""

from __future__ import annotations

from collections import defaultdict
import math
import re
from typing import Any

from shapely.geometry.base import BaseGeometry
from shapely.strtree import STRtree


def _clean_toponym(raw: str) -> str:
    s = str(raw or "").strip()
    # Strip Census suffixes like "(M Corp.)", "(M)", "(CT)", "(OG)", "(NA)", "(Part)", "(Rural)"
    s = re.sub(r"\s*\([^)]*\)", "", s)
    s = re.sub(r"\s+\+\s*OG\b", "", s, flags=re.I)
    s = re.sub(r"\bWard\s*No\.?\s*\d+\b", "", s, flags=re.I)
    s = re.sub(r"\s+", " ", s).strip(" -–_,")
    if not s:
        return ""
    # Normalize ALL CAPS to Title Case cleanly
    if s.isupper():
        s = s.title()
    return s


def _direction_label(dx: float, dy: float, dist: float, radius: float) -> str:
    if dist < 0.22 * max(radius, 1.0):
        return "Central"
    angle = math.degrees(math.atan2(dy, dx))  # 0=East, 90=North, 180=West, -90=South
    if -22.5 <= angle < 22.5:
        return "East"
    if 22.5 <= angle < 67.5:
        return "North-East"
    if 67.5 <= angle < 112.5:
        return "North"
    if 112.5 <= angle < 157.5:
        return "North-West"
    if angle >= 157.5 or angle < -157.5:
        return "West"
    if -157.5 <= angle < -112.5:
        return "South-West"
    if -112.5 <= angle < -67.5:
        return "South"
    return "South-East"


def _serpentine_order(seats: list[dict[str, Any]], bands: int = 8) -> list[dict[str, Any]]:
    """Order seats in NW -> NE -> SE serpentine bands (matching ECI numbering style)."""
    if not seats:
        return []
    ys = [float(s["centroid_lat"]) for s in seats]
    y_min, y_max = min(ys), max(ys)
    span = max(1e-6, y_max - y_min)

    def key(s: dict[str, Any]) -> tuple[int, float, int]:
        # Band 0 is northernmost
        b = int(min(bands - 1, max(0, ((y_max - float(s["centroid_lat"])) / span) * bands)))
        lon = float(s["centroid_lon"])
        x_key = lon if (b % 2 == 0) else -lon
        return (b, x_key, int(s["morton"]))

    return sorted(seats, key=key)


def name_constituencies(
    seat_records: list[dict[str, Any]],
    seat_geoms: dict[str, BaseGeometry],
    atoms: dict[str, dict[str, Any]],
    *,
    tier: str,
    state_abbrev: str,
    eci_reference: list[tuple[str, BaseGeometry]] | None = None,
) -> list[dict[str, Any]]:
    """Assign unique, deterministic, human-readable names and serpentine serial codes."""
    ordered = _serpentine_order(seat_records)

    # 1. Optional ECI overlap matching (overlap >= 55% of new seat area)
    eci_best: dict[str, tuple[float, str]] = {}
    if eci_reference:
        ref_geoms = [g for _, g in eci_reference]
        ref_names = [_clean_toponym(n) for n, _ in eci_reference]
        tree = STRtree(ref_geoms)
        for s in ordered:
            sid = str(s["raw_id"])
            sg = seat_geoms[sid]
            s_area = max(1e-12, sg.area)
            best = (0.0, "")
            for idx in tree.query(sg, predicate="intersects"):
                inter = sg.intersection(ref_geoms[int(idx)]).area
                frac = inter / s_area
                if frac > best[0] and ref_names[int(idx)]:
                    best = (frac, ref_names[int(idx)])
            if best[0] >= 0.55:
                eci_best[sid] = best

    # Assign ECI names greedily by highest overlap so two seats never steal the same bare name
    claimed_eci: set[str] = set()
    assigned_base: dict[str, str] = {}
    for sid, (frac, ename) in sorted(eci_best.items(), key=lambda kv: (-kv[1][0], kv[0])):
        if ename and ename.lower() not in claimed_eci:
            assigned_base[sid] = ename
            claimed_eci.add(ename.lower())

    # 2. For seats without a unique ECI match, derive from dominant urban/ward/subdistrict hub
    for s in ordered:
        sid = str(s["raw_id"])
        if sid in assigned_base:
            continue
        member_atoms = [atoms[a] for a in s["atom_ids"]]
        # Prefer named urban suburb / ward hub / largest town, then largest subdistrict HQ
        urban = [a for a in member_atoms if a.get("level_2011") in ("Town", "Ward")]
        if urban:
            # Check if there is a distinct suburb/locality tag (for split metro wards)
            suburb_pop: dict[str, int] = defaultdict(int)
            town_pop: dict[str, int] = defaultdict(int)
            for a in urban:
                p = int(a["population"])
                sub_lbl = _clean_toponym(str(a.get("urban_locality") or ""))
                t_lbl = _clean_toponym(str(a.get("town_name") or a.get("name") or ""))
                if sub_lbl:
                    suburb_pop[sub_lbl] += p
                if t_lbl:
                    town_pop[t_lbl] += p
            top_town = max(town_pop.items(), key=lambda kv: (kv[1], kv[0]))[0] if town_pop else ""
            top_sub = max(suburb_pop.items(), key=lambda kv: (kv[1], kv[0]))[0] if suburb_pop else ""
            if top_sub and top_town and top_sub.lower() != top_town.lower():
                assigned_base[sid] = f"{top_town}–{top_sub}"
            elif top_town:
                assigned_base[sid] = top_town

        if sid not in assigned_base or not assigned_base[sid]:
            # Group by subdistrict population
            sub_pops: dict[str, int] = defaultdict(int)
            for a in member_atoms:
                sname = _clean_toponym(str(a.get("subdistrict_name") or a.get("district_name") or ""))
                if sname:
                    sub_pops[sname] += int(a["population"])
            ranked_subs = sorted(sub_pops.items(), key=lambda kv: (-kv[1], kv[0]))
            if len(ranked_subs) >= 2 and ranked_subs[1][1] >= 0.45 * ranked_subs[0][1]:
                assigned_base[sid] = f"{ranked_subs[0][0]}–{ranked_subs[1][0]}"
            elif ranked_subs:
                assigned_base[sid] = ranked_subs[0][0]
            else:
                assigned_base[sid] = _clean_toponym(str(s.get("district_name", "Constituency")))

    # 3. Disambiguate any duplicate base names using cardinal direction around the group's centroid
    by_base: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for s in ordered:
        by_base[assigned_base[str(s["raw_id"])]].append(s)

    used_final: set[str] = set()
    final_name: dict[str, str] = {}

    for base, group in by_base.items():
        if len(group) == 1:
            sid = str(group[0]["raw_id"])
            cand = base
            if cand.lower() in used_final:
                cand = f"{base} ({_clean_toponym(str(group[0].get('district_name', '')))})"
            final_name[sid] = cand
            used_final.add(cand.lower())
        else:
            cx = sum(float(x["centroid_lon"]) for x in group) / len(group)
            cy = sum(float(x["centroid_lat"]) for x in group) / len(group)
            dists = [math.hypot(float(x["centroid_lon"]) - cx, float(x["centroid_lat"]) - cy) for x in group]
            rad = max(dists) if dists else 1.0
            dir_buckets: dict[str, list[dict[str, Any]]] = defaultdict(list)
            for x, dist in zip(group, dists):
                d_lbl = _direction_label(float(x["centroid_lon"]) - cx, float(x["centroid_lat"]) - cy, dist, rad)
                dir_buckets[d_lbl].append(x)
            for d_lbl, subgrp in dir_buckets.items():
                subgrp.sort(key=lambda x: (int(x["morton"]), str(x["raw_id"])))
                for idx, x in enumerate(subgrp):
                    sid = str(x["raw_id"])
                    # Try appending secondary subdistrict or largest village/locality if bucket > 1
                    cand = f"{base} {d_lbl}" if len(subgrp) == 1 else f"{base} {d_lbl} {idx + 1}"
                    if cand.lower() in used_final:
                        suffix = 2
                        while f"{cand} ({suffix})".lower() in used_final:
                            suffix += 1
                        cand = f"{cand} ({suffix})"
                    final_name[sid] = cand
                    used_final.add(cand.lower())

    # 4. Emit cleanly numbered seats with human names + serpentine serial codes
    out: list[dict[str, Any]] = []
    prefix = f"{state_abbrev.upper()}-{'AC' if tier == 'ac' else 'PC'}"
    width = 3 if tier == "ac" else 2
    for serial, s in enumerate(ordered, start=1):
        sid = str(s["raw_id"])
        rec = dict(s)
        rec["serial"] = serial
        rec["id"] = f"{prefix}-{serial:0{width}d}"
        rec["name"] = final_name[sid]
        rec["display_name"] = f"{serial} · {final_name[sid]}"
        out.append(rec)
    return out
