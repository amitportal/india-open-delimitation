"""Stage 4a: Post-Freeze Constitutional Reservation Designation (ST, Dispersed SC, Women's Rotation).

Enforces strict firewall isolation: SC/ST counts are read ONLY after seat geometry and
assignments are frozen and SHA-256 hashed.
"""

from __future__ import annotations

from collections import defaultdict
from fractions import Fraction
import hashlib
from typing import Any

import networkx as nx
from ortools.sat.python import cp_model

from .schemas import RuleBundle


def round_quota(group_pop: int, total_pop: int, seats: int) -> int:
    """Round-half-up exact rational quota per Articles 330 and 332."""
    if total_pop <= 0 or seats <= 0 or group_pop <= 0:
        return 0
    return (2 * group_pop * seats + total_pop) // (2 * total_pop)


def _assign_women_rotation(
    seat_ids: list[str],
    categories: dict[str, str],
    morton_map: dict[str, int],
    frozen_hash: str,
    cycle: int = 1,
    num: int = 1,
    den: int = 3,
) -> dict[str, bool]:
    """Deterministic, non-manipulable spatially balanced 1/3 Women's reservation per pool (ST, SC, General)."""
    women: dict[str, bool] = {sid: False for sid in seat_ids}
    pools: dict[str, list[str]] = defaultdict(list)
    for sid in seat_ids:
        pools[categories[sid]].append(sid)

    for pool_name, members in sorted(pools.items()):
        # Sort by Morton geospatial curve for automatic geographic spread across the state
        members_sorted = sorted(members, key=lambda s: (morton_map[s], s))
        n = len(members_sorted)
        target_w = (n * num + den - 1) // den if n > 0 else 0  # >= 1/3 per Arts. 330A/332A
        if target_w <= 0:
            continue
        # Deterministic starting phase from SHA-256 of frozen assignments + pool + cycle
        digest = hashlib.sha256(f"{frozen_hash}:{pool_name}:cycle-{cycle}".encode("utf-8")).digest()
        phase = int.from_bytes(digest[:4], "big") % den
        # Pick every 3rd seat along Morton order (rotating cleanly across cycles 1, 2, 3!)
        picked = [members_sorted[i] for i in range(n) if (i + phase) % den == 0]
        # Adjust exact count to target_w deterministically
        idx = 0
        while len(picked) < target_w and idx < n:
            cand = members_sorted[(idx + phase) % n]
            if cand not in picked:
                picked.append(cand)
            idx += 1
        picked = picked[:target_w]
        for s in picked:
            women[s] = True
    return women


def designate_tier(
    seats: list[dict[str, Any]],
    *,
    tier: str,
    frozen_assignments_sha256: str,
    rules: RuleBundle,
    adjacency: dict[str, set[str]] | None = None,
    statutory_quotas: tuple[int, int] | None = None,
    cycle: int = 1,
) -> dict[str, Any]:
    """Designate ST, SC (with geographic dispersal), and Women's seats strictly post-freeze."""
    if not frozen_assignments_sha256 or len(frozen_assignments_sha256) < 16:
        raise ValueError("Refusing to designate reservations without a frozen assignments SHA-256 hash.")

    total_pop = sum(int(s["population"]) for s in seats)
    total_sc = sum(int(s["sc_population"]) for s in seats)
    total_st = sum(int(s["st_population"]) for s in seats)
    k = len(seats)

    if statutory_quotas is not None:
        sc_quota, st_quota = statutory_quotas
        quota_source = "statutory_override"
    else:
        sc_quota = round_quota(total_sc, total_pop, k)
        st_quota = round_quota(total_st, total_pop, k)
        quota_source = "articles_330_332_proportional_share"

    by_id = {str(s["id"]): s for s in seats}
    morton_map = {str(s["id"]): int(s["morton"]) for s in seats}
    st_share = {sid: Fraction(int(s["st_population"]), max(1, int(s["population"]))) for sid, s in by_id.items()}
    sc_share = {sid: Fraction(int(s["sc_population"]), max(1, int(s["population"]))) for sid, s in by_id.items()}

    categories: dict[str, str] = {sid: "General" for sid in by_id}

    # 1. ST designation: highest ST share descending (ties broken by canonical Morton code)
    st_ranked = sorted(by_id.keys(), key=lambda sid: (-st_share[sid], morton_map[sid], sid))
    for sid in st_ranked[:st_quota]:
        categories[sid] = "ST"

    eligible = [sid for sid in by_id if categories[sid] == "General"]

    # 2. SC designation with geographic dispersal at BOTH AC and PC tiers (Delimitation Act s.9(1)(c))
    sc_selected: list[str] = []
    dispersal_mode = "none"
    if sc_quota > 0 and eligible:
        if tier == "ac":
            dispersal_mode = "district_proportional_capacity"
            # Allocate district SC quotas proportional to district SC population within eligible capacity
            by_dist: dict[str, list[str]] = defaultdict(list)
            dist_sc_pop: dict[str, int] = defaultdict(int)
            for sid, s in by_id.items():
                d = str(s["district_code"])
                dist_sc_pop[d] += int(s["sc_population"])
                if sid in eligible:
                    by_dist[d].append(sid)
            dist_quota = {d: 0 for d in by_dist}
            # Largest-remainder / deficit greedy allocation respecting district capacity
            tot_elig_sc = sum(dist_sc_pop[d] for d in by_dist if by_dist[d])
            if tot_elig_sc > 0:
                exact = {d: (dist_sc_pop[d] * sc_quota) / float(tot_elig_sc) for d in by_dist}
                for d in by_dist:
                    dist_quota[d] = min(len(by_dist[d]), int(exact[d]))
                rem = sc_quota - sum(dist_quota.values())
                while rem > 0:
                    cands = [d for d in by_dist if dist_quota[d] < len(by_dist[d])]
                    if not cands:
                        break
                    best_d = max(cands, key=lambda d: (exact[d] - dist_quota[d], dist_sc_pop[d], d))
                    dist_quota[best_d] += 1
                    rem -= 1
            for d, qd in sorted(dist_quota.items()):
                ranked_d = sorted(by_dist[d], key=lambda sid: (-sc_share[sid], morton_map[sid], sid))
                sc_selected.extend(ranked_d[:qd])
        else:
            # Parliament (PC) SC geographic dispersal via CP-SAT: maximize SC share while penalizing adjacent SC PCs!
            dispersal_mode = "regional_non_adjacent_spread"
            adj = adjacency or {}
            model = cp_model.CpModel()
            pick = {sid: model.NewBoolVar(f"sc_{sid}") for sid in eligible}
            model.Add(sum(pick.values()) == min(sc_quota, len(eligible)))

            # Count adjacent SC pairs
            adj_pairs = []
            elig_set = set(eligible)
            for u in sorted(eligible):
                for v in sorted(adj.get(u, ())):
                    if v in elig_set and u < v:
                        both = model.NewBoolVar(f"adj_{u}_{v}")
                        model.Add(both >= pick[u] + pick[v] - 1)
                        adj_pairs.append(both)

            # Maximize SC share (in basis points) minus strong penalty for adjacent SC PCs
            sc_terms = [int(round(float(sc_share[sid]) * 100_000)) * pick[sid] for sid in eligible]
            adj_pen = [55_000 * b for b in adj_pairs]
            model.Maximize(sum(sc_terms) - sum(adj_pen))
            solver = cp_model.CpSolver()
            solver.parameters.max_deterministic_time = 10.0
            solver.parameters.num_search_workers = 1
            solver.parameters.random_seed = 42
            st_code = solver.Solve(model)
            if st_code in (cp_model.OPTIMAL, cp_model.FEASIBLE):
                sc_selected = [sid for sid in eligible if solver.Value(pick[sid]) == 1]
            else:
                ranked = sorted(eligible, key=lambda sid: (-sc_share[sid], morton_map[sid], sid))
                sc_selected = ranked[:sc_quota]

        for sid in sc_selected:
            categories[sid] = "SC"

    # 3. Women's reservation (1/3 within ST, SC, and General)
    w_num = int(rules.level1["reservations"]["womens_reservation_numerator"])
    w_den = int(rules.level1["reservations"]["womens_reservation_denominator"])
    women_flags = _assign_women_rotation(
        sorted(by_id.keys()), categories, morton_map, frozen_assignments_sha256, cycle=cycle, num=w_num, den=w_den
    )

    # Check adjacent SC count for audit transparency
    sc_set = {sid for sid, cat in categories.items() if cat == "SC"}
    adj_sc_pairs = 0
    if adjacency:
        for u in sc_set:
            for v in adjacency.get(u, ()):
                if v in sc_set and u < v:
                    adj_sc_pairs += 1

    seat_rows = []
    for sid in sorted(by_id.keys(), key=lambda s: (morton_map[s], s)):
        s = by_id[sid]
        seat_rows.append(
            {
                "id": sid,
                "name": s.get("name", sid),
                "population": int(s["population"]),
                "sc_population": int(s["sc_population"]),
                "st_population": int(s["st_population"]),
                "sc_share_pct": round(float(sc_share[sid]) * 100.0, 2),
                "st_share_pct": round(float(st_share[sid]) * 100.0, 2),
                "category": categories[sid],
                "women_reserved": women_flags[sid],
                "designation_label": f"{categories[sid]}{' (Women)' if women_flags[sid] else ''}",
            }
        )

    return {
        "tier": tier,
        "frozen_assignments_sha256": frozen_assignments_sha256,
        "quota_source": quota_source,
        "sc_dispersal_mode": dispersal_mode,
        "total_seats": k,
        "sc_seats": sum(1 for c in categories.values() if c == "SC"),
        "st_seats": sum(1 for c in categories.values() if c == "ST"),
        "general_seats": sum(1 for c in categories.values() if c == "General"),
        "women_reserved_seats": sum(1 for w in women_flags.values() if w),
        "adjacent_sc_pairs": adj_sc_pairs,
        "seats": seat_rows,
    }
