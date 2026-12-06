"""Stage 2: Scalable Multi-Scale Assembly Constituency (AC) Partitioning Engine.

Linear-memory, deterministic, Morton-ordered solver scaling from 1-seat districts
up to 40-seat metropolitan districts (Ahmedabad, Surat) without subset explosion:
1. GP-supernode coarsening (preserving whole Gram Panchayats while keeping urban wards atomic).
2. Deterministic multi-start Balanced Weighted Spanning-Tree recursive partitioning
   (weighted by Spatial Governance Cost: keeping high-cohesion/same-GP edges inside the tree
   and pushing unbridged-river/protected-core barrier edges out of the tree so cuts naturally
   follow physical barriers).
3. Atom-level Multi-Way Boundary Refinement (Kernighan-Lin / Tabu) with O(|A|) exact
   articulation-point connectivity maintenance minimizing J_AC.
"""

from __future__ import annotations

from collections import defaultdict, deque
from dataclasses import dataclass
import math
import random
from typing import Any

import networkx as nx

from .schemas import RuleBundle


@dataclass
class DistrictACSolution:
    district_code: str
    seats: list[list[str]]  # list of sorted atom_id lists, one per AC
    objective: float
    gp_splits: int
    subdistrict_splits: int
    max_dev_pct: float


def _subtree_pops(
    tree: nx.Graph,
    root: Any,
    pop_map: dict[Any, int],
) -> tuple[dict[Any, int], dict[Any, Any], list[Any]]:
    """Iterative post-order DFS returning subtree populations, parents, and order."""
    parent: dict[Any, Any] = {root: None}
    order: list[Any] = []
    stack = [root]
    while stack:
        u = stack.pop()
        order.append(u)
        for v in sorted(tree.neighbors(u), key=str):
            if v != parent[u]:
                parent[v] = u
                stack.append(v)
    sub_pop = {u: pop_map[u] for u in order}
    for u in reversed(order):
        p = parent[u]
        if p is not None:
            sub_pop[p] += sub_pop[u]
    return sub_pop, parent, order


def _collect_subtree(tree: nx.Graph, cut_node: Any, parent_node: Any) -> set[Any]:
    seen = {cut_node}
    q = deque([cut_node])
    while q:
        u = q.popleft()
        for v in tree.neighbors(u):
            if v != parent_node and v not in seen:
                seen.add(v)
                q.append(v)
    return seen


def _find_balanced_tree_split(
    g: nx.Graph,
    nodes: set[Any],
    k: int,
    low_pop: int,
    high_pop: int,
    pop_map: dict[Any, int],
    morton_map: dict[Any, int],
    rng: random.Random,
    max_trials: int = 240,
) -> tuple[set[Any], int, set[Any], int] | None:
    """Find a connected (m, k-m) split of ``nodes`` via weighted random spanning trees."""
    sub = g.subgraph(nodes)
    total_pop = sum(pop_map[u] for u in nodes)
    node_list = sorted(nodes, key=lambda u: (morton_map[u], str(u)))

    # Allow slight intermediate slack on multi-seat halves when k >= 4 so deep recursions stay feasible
    target_mean = total_pop / float(k)

    best_fallback: tuple[float, set[Any], int, set[Any], int] | None = None

    for trial in range(max_trials):
        # Assign spanning-tree edge weights: smaller weight => MORE likely in MST (stays uncut!)
        # Sort edges canonically by Morton code BEFORE drawing rng.uniform so runs are 100%
        # bit-for-bit deterministic across processes (invariant to PYTHONHASHSEED and ID renaming).
        noise_scale = 0.25 if trial < 20 else (0.9 if trial < 80 else 4.0)
        sorted_sub_edges = sorted(
            sub.edges(data=True),
            key=lambda e: (min(morton_map[e[0]], morton_map[e[1]]), max(morton_map[e[0]], morton_map[e[1]])),
        )
        wt_edges = []
        for u, v, d in sorted_sub_edges:
            coh = float(d.get("ac_cohesion", 1.0))
            bar = float(d.get("barrier_affinity", 0.0))
            gp_bonus = -0.9 if d.get("same_gp", False) else 0.0
            base_w = 0.0 if trial >= 120 else ((1.5 * bar) - (0.35 * min(coh, 8.0)) + gp_bonus)
            w = base_w + rng.uniform(0.0, noise_scale)
            wt_edges.append((w, min(morton_map[u], morton_map[v]), max(morton_map[u], morton_map[v]), u, v))
        wt_edges.sort()

        # Kruskal MST
        parent_uf = {u: u for u in node_list}

        def find(x: Any) -> Any:
            while parent_uf[x] != x:
                parent_uf[x] = parent_uf[parent_uf[x]]
                x = parent_uf[x]
            return x

        mst = nx.Graph()
        mst.add_nodes_from(node_list)
        added = 0
        need = len(node_list) - 1
        for _, _, _, u, v in wt_edges:
            ru, rv = find(u), find(v)
            if ru != rv:
                parent_uf[ru] = rv
                mst.add_edge(u, v)
                added += 1
                if added == need:
                    break

        if added < need:
            return None

        root = node_list[trial % len(node_list)]
        sub_pop, parent, order = _subtree_pops(mst, root, pop_map)

        # Evaluate every edge cut in MST for valid (m, k-m) splits
        best_valid: tuple[float, Any, int] | None = None
        for u in order:
            p = parent[u]
            if p is None:
                continue
            sp = sub_pop[u]
            rem = total_pop - sp
            # Check feasible m = round(sp / target_mean)
            m_est = max(1, min(k - 1, int(round(sp / target_mean))))
            for m in (m_est, m_est - 1, m_est + 1):
                if m < 1 or m >= k:
                    continue
                if (m * low_pop <= sp <= m * high_pop) and ((k - m) * low_pop <= rem <= (k - m) * high_pop):
                    # Prefer near-balanced bisection and tight parity
                    err = abs(sp - m * target_mean) / (m * target_mean) + abs(rem - (k - m) * target_mean) / (
                        (k - m) * target_mean
                    )
                    bal_pref = abs(m - k / 2.0) * 0.02
                    score = err + bal_pref
                    if best_valid is None or score < best_valid[0]:
                        best_valid = (score, u, m)
                else:
                    # Track closest infeasible cut for boundary-repair fallback
                    viol = 0.0
                    if sp < m * low_pop:
                        viol += (m * low_pop - sp) / float(low_pop)
                    elif sp > m * high_pop:
                        viol += (sp - m * high_pop) / float(high_pop)
                    if rem < (k - m) * low_pop:
                        viol += ((k - m) * low_pop - rem) / float(low_pop)
                    elif rem > (k - m) * high_pop:
                        viol += (rem - (k - m) * high_pop) / float(high_pop)
                    if best_fallback is None or viol < best_fallback[0]:
                        # Delay collecting full set until needed
                        if viol < 0.45:
                            part_a = _collect_subtree(mst, u, p)
                            best_fallback = (viol, part_a, m, nodes - part_a, k - m)

        if best_valid is not None:
            _, u_cut, m_cut = best_valid
            part_a = _collect_subtree(mst, u_cut, parent[u_cut])
            return part_a, m_cut, nodes - part_a, k - m_cut

    # Fallback: repair best_fallback via greedy connected boundary transfers
    if best_fallback is not None:
        _, part_a, m_a, part_b, m_b = best_fallback
        repaired = _repair_two_part_balance(sub, part_a, m_a, part_b, m_b, low_pop, high_pop, pop_map, morton_map)
        if repaired is not None:
            return repaired[0], m_a, repaired[1], m_b
    return None


def _repair_two_part_balance(
    sub: nx.Graph,
    part_a: set[Any],
    m_a: int,
    part_b: set[Any],
    m_b: int,
    low_pop: int,
    high_pop: int,
    pop_map: dict[Any, int],
    morton_map: dict[Any, int],
    max_steps: int = 300,
) -> tuple[set[Any], set[Any]] | None:
    """Repair a two-way connected partition into strict [m*low, m*high] bounds via articulation-safe swaps."""
    a = set(part_a)
    b = set(part_b)
    pop_a = sum(pop_map[u] for u in a)
    pop_b = sum(pop_map[u] for u in b)
    lo_a, hi_a = m_a * low_pop, m_a * high_pop
    lo_b, hi_b = m_b * low_pop, m_b * high_pop

    for _ in range(max_steps):
        if lo_a <= pop_a <= hi_a and lo_b <= pop_b <= hi_b:
            return a, b
        if pop_a > hi_a or pop_b < lo_b:
            donor, rec, d_pop, r_pop = a, b, pop_a, pop_b
            sign = -1
        else:
            donor, rec, d_pop, r_pop = b, a, pop_b, pop_a
            sign = 1

        if len(donor) <= 1:
            return None
        d_sub = sub.subgraph(donor)
        arts = set(nx.articulation_points(d_sub))
        # Boundary nodes in donor touching rec that are NOT articulation points
        frontier = [
            u for u in donor if u not in arts and any(v in rec for v in sub.neighbors(u))
        ]
        if not frontier:
            return None

        target_shift = abs(pop_a - (lo_a + hi_a) / 2.0)

        def move_key(u: Any) -> tuple[float, int]:
            p = pop_map[u]
            # Prefer nodes that reduce violation without massive overshoot
            new_a = pop_a + sign * p
            new_b = pop_b - sign * p
            viol = (
                max(0, lo_a - new_a)
                + max(0, new_a - hi_a)
                + max(0, lo_b - new_b)
                + max(0, new_b - hi_b)
            )
            return (viol + 0.05 * abs(p - target_shift), morton_map[u])

        best_u = min(frontier, key=move_key)
        # If moving best_u does not reduce violation (e.g. urban ward overshoot), try a 1-for-1 boundary swap
        cur_viol = max(0, lo_a - pop_a) + max(0, pop_a - hi_a) + max(0, lo_b - pop_b) + max(0, pop_b - hi_b)
        p_best = pop_map[best_u]
        new_a_1 = pop_a + sign * p_best
        new_b_1 = pop_b - sign * p_best
        v1 = max(0, lo_a - new_a_1) + max(0, new_a_1 - hi_a) + max(0, lo_b - new_b_1) + max(0, new_b_1 - hi_b)
        if v1 >= cur_viol and len(rec) > 1:
            r_arts = set(nx.articulation_points(sub.subgraph(rec)))
            r_frontier = [w for w in rec if w not in r_arts and any(z in donor for z in sub.neighbors(w))]
            best_swap = None
            for u_cand in frontier[:25]:
                for w_cand in r_frontier[:25]:
                    delta_p = pop_map[u_cand] - pop_map[w_cand]
                    na = pop_a + sign * delta_p
                    nb = pop_b - sign * delta_p
                    vs = max(0, lo_a - na) + max(0, na - hi_a) + max(0, lo_b - nb) + max(0, nb - hi_b)
                    if vs < cur_viol and (best_swap is None or vs < best_swap[0]):
                        best_swap = (vs, u_cand, w_cand)
            if best_swap is not None:
                _, u_c, w_c = best_swap
                donor.remove(u_c); rec.add(u_c)
                rec.remove(w_c); donor.add(w_c)
                if nx.is_connected(sub.subgraph(donor)) and nx.is_connected(sub.subgraph(rec)):
                    delta_p = pop_map[u_c] - pop_map[w_c]
                    pop_a += sign * delta_p
                    pop_b -= sign * delta_p
                    continue
                else:
                    rec.remove(u_c); donor.add(u_c)
                    donor.remove(w_c); rec.add(w_c)
        donor.remove(best_u)
        rec.add(best_u)
        pop_a += sign * pop_map[best_u]
        pop_b -= sign * pop_map[best_u]

    if lo_a <= pop_a <= hi_a and lo_b <= pop_b <= hi_b:
        return a, b
    return None


def _recursive_partition(
    g: nx.Graph,
    nodes: set[Any],
    k: int,
    low_pop: int,
    high_pop: int,
    pop_map: dict[Any, int],
    morton_map: dict[Any, int],
    rng: random.Random,
    call_budget: list[int] | None = None,
) -> list[set[Any]] | None:
    if k == 1:
        tot = sum(pop_map[u] for u in nodes)
        if low_pop <= tot <= high_pop and nx.is_connected(g.subgraph(nodes)):
            return [set(nodes)]
        return None
    if call_budget is None:
        call_budget = [max(80, k * 8)] if k >= 38 else [max(40, k * 4)]
    if call_budget[0] <= 0:
        return None
    attempts = 2 if k >= 6 else 1
    for _ in range(attempts):
        if call_budget[0] <= 0:
            return None
        call_budget[0] -= 1
        split = _find_balanced_tree_split(g, nodes, k, low_pop, high_pop, pop_map, morton_map, rng, max_trials=90)
        if split is None:
            continue
        part_a, m_a, part_b, m_b = split
        left = _recursive_partition(g, part_a, m_a, low_pop, high_pop, pop_map, morton_map, rng, call_budget)
        if left is None:
            continue
        right = _recursive_partition(g, part_b, m_b, low_pop, high_pop, pop_map, morton_map, rng, call_budget)
        if right is None:
            continue
        return left + right
    return None


def _evaluate_ac_partition(
    seats: list[set[str]],
    g: nx.Graph,
    atoms: dict[str, dict[str, Any]],
    target_pop: float,
    rules: RuleBundle,
) -> tuple[float, int, int, float]:
    """Compute exact Spatial Governance Objective J_AC and audit counts."""
    w = rules.level1["hierarchy_and_costs"]["ac_objective_weights"]
    owner = {a: idx for idx, s in enumerate(seats) for a in s}

    # 1. Population variance & max deviation
    pop_var = 0.0
    max_dev = 0.0
    hub_travel = 0.0
    for idx, s in enumerate(seats):
        p = sum(int(atoms[a]["population"]) for a in s)
        dev = abs(p - target_pop) / target_pop
        max_dev = max(max_dev, dev)
        pop_var += dev * dev
        # Population-weighted mean Euclidean/network radius to seat centroid (km proxy for travel)
        if p > 0:
            cx = sum(float(atoms[a]["x_m"]) * int(atoms[a]["population"]) for a in s) / p
            cy = sum(float(atoms[a]["y_m"]) * int(atoms[a]["population"]) for a in s) / p
            mean_km = (
                sum(math.hypot(float(atoms[a]["x_m"]) - cx, float(atoms[a]["y_m"]) - cy) * int(atoms[a]["population"]) for a in s)
                / (p * 1000.0)
            )
            hub_travel += mean_km / 25.0

    # 2. GP splits & Subdistrict splits
    gp_owners: dict[str, set[int]] = defaultdict(set)
    sub_owners: dict[str, set[int]] = defaultdict(set)
    for a, idx in owner.items():
        gpk = str(atoms[a].get("gp_code") or "")
        if gpk:
            gp_owners[gpk].add(idx)
        sub_owners[str(atoms[a]["subdistrict_code"])].add(idx)
    gp_splits = sum(len(v) - 1 for v in gp_owners.values() if len(v) > 1)
    sub_splits = sum(len(v) - 1 for v in sub_owners.values() if len(v) > 1)

    # 3. Severed cohesion minus natural barrier cut bonus
    severed_coh = 0.0
    barrier_bonus = 0.0
    for u, v, d in g.edges(data=True):
        if owner[u] != owner[v]:
            severed_coh += float(d.get("ac_cohesion", 0.5))
            barrier_bonus += float(d.get("barrier_affinity", 0.0))

    k = max(1, len(seats))
    obj = (
        float(w["population_variance"]) * pop_var
        + float(w["gp_split_penalty"]) * (gp_splits / float(k))
        + float(w["subdistrict_split_penalty"]) * (sub_splits / float(k))
        + float(w["severed_cohesion_weight"]) * (severed_coh / max(1.0, len(g.edges()) * 0.15))
        - float(w["natural_barrier_cut_bonus"]) * (barrier_bonus / max(1.0, len(g.edges()) * 0.15))
        + float(w["hub_travel_time_weight"]) * (hub_travel / float(k))
    )
    return obj, gp_splits, sub_splits, round(max_dev * 100.0, 2)


def _refine_boundary_atoms(
    seats: list[set[str]],
    g: nx.Graph,
    atoms: dict[str, dict[str, Any]],
    target_pop: float,
    low_pop: int,
    high_pop: int,
    rules: RuleBundle,
    max_rounds: int = 8,
) -> list[set[str]]:
    """Fast local boundary polishing preserving exact connectivity & ±10% parity."""
    if len(seats) <= 1:
        return seats
    w = rules.level1["hierarchy_and_costs"]["ac_objective_weights"]
    seats = [set(s) for s in seats]
    owner = {a: idx for idx, s in enumerate(seats) for a in s}
    seat_pop = [sum(int(atoms[a]["population"]) for a in s) for s in seats]
    morton_map = {a: int(atoms[a]["morton"]) for a in atoms}

    # Track GP membership counts per seat for O(1) GP-split delta
    gp_seat_cnt: dict[str, dict[int, int]] = defaultdict(lambda: defaultdict(int))
    sub_seat_cnt: dict[str, dict[int, int]] = defaultdict(lambda: defaultdict(int))
    for a, idx in owner.items():
        gpk = str(atoms[a].get("gp_code") or "")
        if gpk:
            gp_seat_cnt[gpk][idx] += 1
        sub_seat_cnt[str(atoms[a]["subdistrict_code"])][idx] += 1

    edge_norm = max(1.0, len(g.edges()) * 0.15)
    k = len(seats)
    w_pop = float(w["population_variance"])
    w_gp = float(w["gp_split_penalty"]) / float(k)
    w_sub = float(w["subdistrict_split_penalty"]) / float(k)
    w_coh = float(w["severed_cohesion_weight"]) / edge_norm
    w_bar = float(w["natural_barrier_cut_bonus"]) / edge_norm

    for _round in range(max_rounds):
        improved = False
        # Compute articulation points once per seat per round (recomputed for donor when moved)
        arts_cache: dict[int, set[str]] = {
            idx: set(nx.articulation_points(g.subgraph(seats[idx]))) if len(seats[idx]) > 2 else set()
            for idx in range(k)
        }
        # Collect current boundary atoms sorted deterministically by Morton key
        boundary = [
            u for u in g.nodes() if any(owner[v] != owner[u] for v in g.neighbors(u))
        ]
        boundary.sort(key=lambda u: (morton_map[u], u))

        for u in boundary:
            src = owner[u]
            if len(seats[src]) <= 1 or u in arts_cache[src]:
                continue
            pu = int(atoms[u]["population"])
            if seat_pop[src] - pu < low_pop:
                continue

            nbr_seats = sorted({owner[v] for v in g.neighbors(u) if owner[v] != src})
            best_gain = 1e-6
            best_dst = None

            gpk = str(atoms[u].get("gp_code") or "")
            subk = str(atoms[u]["subdistrict_code"])
            old_pop_cost = ((seat_pop[src] - target_pop) / target_pop) ** 2

            for dst in nbr_seats:
                if seat_pop[dst] + pu > high_pop:
                    continue
                new_pop_cost = (
                    ((seat_pop[src] - pu - target_pop) / target_pop) ** 2
                    + ((seat_pop[dst] + pu - target_pop) / target_pop) ** 2
                )
                old_both_pop = old_pop_cost + ((seat_pop[dst] - target_pop) / target_pop) ** 2
                d_pop = w_pop * (new_pop_cost - old_both_pop)

                # Edge cut delta for u's incident edges
                d_edge = 0.0
                for v in g.neighbors(u):
                    ed = g[u][v]
                    c_uv = float(ed.get("ac_cohesion", 0.5))
                    b_uv = float(ed.get("barrier_affinity", 0.0))
                    net_cut_pen = w_coh * c_uv - w_bar * b_uv
                    ov = owner[v]
                    if ov == src:
                        # Previously uncut, now cut
                        d_edge += net_cut_pen
                    elif ov == dst:
                        # Previously cut, now uncut
                        d_edge -= net_cut_pen

                # GP split delta
                d_gp = 0.0
                if gpk:
                    before_gp = sum(1 for c in gp_seat_cnt[gpk].values() if c > 0)
                    after_src = gp_seat_cnt[gpk][src] - 1
                    after_dst = gp_seat_cnt[gpk][dst] + 1
                    after_gp = before_gp - (1 if after_src == 0 else 0) + (1 if gp_seat_cnt[gpk][dst] == 0 else 0)
                    d_gp = w_gp * (after_gp - before_gp)

                # Subdistrict split delta
                before_sub = sum(1 for c in sub_seat_cnt[subk].values() if c > 0)
                after_sub = (
                    before_sub
                    - (1 if sub_seat_cnt[subk][src] - 1 == 0 else 0)
                    + (1 if sub_seat_cnt[subk][dst] == 0 else 0)
                )
                d_sub = w_sub * (after_sub - before_sub)

                delta = d_pop + d_edge + d_gp + d_sub
                if -delta > best_gain:
                    best_gain = -delta
                    best_dst = dst

            if best_dst is not None:
                seats[src].remove(u)
                seats[best_dst].add(u)
                owner[u] = best_dst
                seat_pop[src] -= pu
                seat_pop[best_dst] += pu
                if gpk:
                    gp_seat_cnt[gpk][src] -= 1
                    gp_seat_cnt[gpk][best_dst] += 1
                sub_seat_cnt[subk][src] -= 1
                sub_seat_cnt[subk][best_dst] += 1
                arts_cache[src] = set(nx.articulation_points(g.subgraph(seats[src]))) if len(seats[src]) > 2 else set()
                arts_cache[best_dst] = (
                    set(nx.articulation_points(g.subgraph(seats[best_dst]))) if len(seats[best_dst]) > 2 else set()
                )
                improved = True

        if not improved:
            break
    return seats


def _multiway_balanced_rescue(
    g: nx.Graph,
    all_nodes: set[str],
    k_seats: int,
    target_pop: float,
    low_pop: int,
    high_pop: int,
    pop_map: dict[str, int],
    morton_map: dict[str, int],
    rng: random.Random,
) -> list[set[str]] | None:
    """Fast deterministic multi-way balancing rescue with 1-node moves, 1-for-1 swaps, and 2-seat ReCom."""
    rel_lo = int(target_pop * 0.45)
    rel_hi = int(target_pop * 1.55)
    parts = _recursive_partition(
        g, all_nodes, k_seats, rel_lo, rel_hi, pop_map, morton_map, rng, call_budget=[max(120, k_seats * 6)]
    )
    if parts is None:
        return None

    seats = [set(s) for s in parts]
    owner = {u: idx for idx, s in enumerate(seats) for u in s}
    spop = [sum(pop_map[u] for u in s) for s in seats]

    def seat_viol(p: int) -> int:
        return max(0, low_pop - p) + max(0, p - high_pop)

    def total_viol() -> int:
        return sum(seat_viol(p) for p in spop)

    for step in range(260):
        tv = total_viol()
        if tv == 0:
            return seats

        # Build seat adjacency graph
        s_adj: dict[int, set[int]] = {i: set() for i in range(k_seats)}
        for u, v in g.edges():
            ou, ov = owner[u], owner[v]
            if ou != ov:
                s_adj[ou].add(ov)
                s_adj[ov].add(ou)

        viol_seats = sorted(
            [i for i in range(k_seats) if seat_viol(spop[i]) > 0],
            key=lambda i: (-seat_viol(spop[i]), i),
        )

        # 1) Greedy best 1-node move or 1-for-1 swap across any violating seat & its neighbors
        improved = False
        arts_cache: dict[int, set[str]] = {}

        def get_arts(idx: int) -> set[str]:
            if idx not in arts_cache:
                arts_cache[idx] = set(nx.articulation_points(g.subgraph(seats[idx]))) if len(seats[idx]) > 2 else set()
            return arts_cache[idx]

        for src in viol_seats:
            best_action = None  # (new_pair_viol, tie, kind, payload)
            for dst in sorted(s_adj[src]):
                old_pv = seat_viol(spop[src]) + seat_viol(spop[dst])
                old_diff = abs(spop[src] - target_pop) + abs(spop[dst] - target_pop)

                # Try 1-node moves src -> dst and dst -> src
                for a_s, b_s in ((src, dst), (dst, src)):
                    if len(seats[a_s]) <= 1:
                        continue
                    arts_a = get_arts(a_s)
                    for u in seats[a_s]:
                        if u in arts_a or not any(owner[v] == b_s for v in g.neighbors(u)):
                            continue
                        pu = pop_map[u]
                        na, nb = spop[a_s] - pu, spop[b_s] + pu
                        npv = seat_viol(na) + seat_viol(nb)
                        ndiff = abs(na - target_pop) + abs(nb - target_pop)
                        if npv < old_pv or (npv == old_pv and ndiff + 200 < old_diff):
                            cand = (npv - old_pv, ndiff - old_diff, morton_map[u], "move", (a_s, b_s, u))
                            if best_action is None or cand < best_action:
                                best_action = cand

                # Try 1-for-1 boundary swaps (crucial when urban ward size ~50k > 40k parity window!)
                if len(seats[src]) > 1 and len(seats[dst]) > 1:
                    arts_s = get_arts(src)
                    arts_d = get_arts(dst)
                    f_s = sorted(
                        [u for u in seats[src] if u not in arts_s and any(owner[v] == dst for v in g.neighbors(u))],
                        key=lambda x: morton_map[x],
                    )[:16]
                    f_d = sorted(
                        [w for w in seats[dst] if w not in arts_d and any(owner[v] == src for v in g.neighbors(w))],
                        key=lambda x: morton_map[x],
                    )[:16]
                    for u in f_s:
                        pu = pop_map[u]
                        for w in f_d:
                            pw = pop_map[w]
                            if pu == pw:
                                continue
                            ns, nd = spop[src] - pu + pw, spop[dst] - pw + pu
                            npv = seat_viol(ns) + seat_viol(nd)
                            ndiff = abs(ns - target_pop) + abs(nd - target_pop)
                            if npv < old_pv or (npv == old_pv and ndiff + 200 < old_diff):
                                cand = (npv - old_pv, ndiff - old_diff, morton_map[u], "swap", (src, dst, u, w))
                                if best_action is None or cand < best_action:
                                    best_action = cand

            if best_action is not None:
                _, _, _, kind, payload = best_action
                if kind == "move":
                    a_s, b_s, u = payload
                    seats[a_s].remove(u)
                    seats[b_s].add(u)
                    owner[u] = b_s
                    spop[a_s] -= pop_map[u]
                    spop[b_s] += pop_map[u]
                    improved = True
                    break
                else:
                    a_s, b_s, u, w = payload
                    s_a = (seats[a_s] - {u}) | {w}
                    s_b = (seats[b_s] - {w}) | {u}
                    if nx.is_connected(g.subgraph(s_a)) and nx.is_connected(g.subgraph(s_b)):
                        seats[a_s] = s_a
                        seats[b_s] = s_b
                        owner[u] = b_s
                        owner[w] = a_s
                        dp = pop_map[u] - pop_map[w]
                        spop[a_s] -= dp
                        spop[b_s] += dp
                        improved = True
                        break

        if improved:
            continue

        # 2) Try 2-seat ReCom re-split on violating seat + neighbor (or bridge through neighbor)
        recomed = False
        for src in viol_seats[:3]:
            is_over = spop[src] > high_pop
            nbrs = sorted(s_adj[src], key=lambda j: (spop[j] if is_over else -spop[j], j))
            for dst in nbrs[:3]:
                comb_pop = spop[src] + spop[dst]
                old_pv = seat_viol(spop[src]) + seat_viol(spop[dst])
                old_diff = abs(spop[src] - spop[dst])
                sub_lo = low_pop if 2 * low_pop <= comb_pop <= 2 * high_pop else int(min(spop[src], spop[dst]) + 1)
                sub_hi = high_pop if 2 * low_pop <= comb_pop <= 2 * high_pop else int(max(spop[src], spop[dst]) - 1)
                if sub_lo >= sub_hi:
                    continue
                sp = _find_balanced_tree_split(
                    g, seats[src] | seats[dst], 2, sub_lo, sub_hi, pop_map, morton_map, rng, max_trials=16
                )
                if sp is not None:
                    pa, _, pb, _ = sp
                    p_a = sum(pop_map[u] for u in pa)
                    p_b = sum(pop_map[u] for u in pb)
                    new_pv = seat_viol(p_a) + seat_viol(p_b)
                    if new_pv < old_pv or (new_pv == old_pv and abs(p_a - p_b) + 500 < old_diff):
                        seats[src] = set(pa)
                        seats[dst] = set(pb)
                        spop[src] = p_a
                        spop[dst] = p_b
                        for u in pa:
                            owner[u] = src
                        for u in pb:
                            owner[u] = dst
                        recomed = True
                        break
            if recomed:
                break
        if recomed:
            continue

        # 3) Shortest-path cascade from max-pop seat to min-pop seat to escape local plateau
        src_seat = max(range(k_seats), key=lambda i: (spop[i], -i))
        dst_seat = min(range(k_seats), key=lambda i: (spop[i], i))
        q = deque([[src_seat]])
        seen_s = {src_seat}
        path: list[int] | None = None
        while q:
            cur = q.popleft()
            if cur[-1] == dst_seat:
                path = cur
                break
            for nb in sorted(s_adj[cur[-1]]):
                if nb not in seen_s:
                    seen_s.add(nb)
                    q.append(cur + [nb])
        moved_any = False
        if path and len(path) >= 2:
            for a_s, b_s in zip(path[:-1], path[1:]):
                if len(seats[a_s]) <= 1:
                    continue
                arts = set(nx.articulation_points(g.subgraph(seats[a_s]))) if len(seats[a_s]) > 2 else set()
                frontier = [
                    u for u in seats[a_s] if u not in arts and any(owner[v] == b_s for v in g.neighbors(u))
                ]
                if not frontier:
                    continue
                need = max(1, spop[a_s] - int(target_pop))
                best_u = min(frontier, key=lambda u: (abs(pop_map[u] - need), morton_map[u]))
                seats[a_s].remove(best_u)
                seats[b_s].add(best_u)
                owner[best_u] = b_s
                spop[a_s] -= pop_map[best_u]
                spop[b_s] += pop_map[best_u]
                moved_any = True
        if not moved_any:
            break

    if total_viol() == 0 and all(nx.is_connected(g.subgraph(s)) for s in seats):
        return seats
    return None


def partition_district_acs(
    district_code: str,
    district_atoms: dict[str, dict[str, Any]],
    district_edges: list[dict[str, Any]],
    k_seats: int,
    target_pop: float,
    low_pop: int,
    high_pop: int,
    rules: RuleBundle,
    seed: int,
    *,
    is_esre: bool = False,
    restarts: int = 8,
) -> DistrictACSolution:
    """Partition a single adjusted district into ``k_seats`` connected ACs."""
    g = nx.Graph()
    for aid, a in district_atoms.items():
        g.add_node(aid)
    for e in district_edges:
        u, v = str(e["u"]), str(e["v"])
        if u in district_atoms and v in district_atoms and u != v:
            g.add_edge(
                u,
                v,
                ac_cohesion=float(e.get("ac_cohesion", 1.0)),
                barrier_affinity=float(e.get("barrier_affinity", 0.0)),
                same_gp=bool(e.get("same_gp", False)),
                shared_m=float(e.get("shared_m", 100.0)),
            )

    all_nodes = set(district_atoms.keys())
    morton_map = {aid: int(a["morton"]) for aid, a in district_atoms.items()}
    pop_map = {aid: int(a["population"]) for aid, a in district_atoms.items()}

    if k_seats == 1:
        tot = sum(pop_map.values())
        dev = 0.0 if is_esre else round(abs(tot - target_pop) / target_pop * 100.0, 2)
        return DistrictACSolution(
            district_code=district_code,
            seats=[sorted(all_nodes, key=lambda a: (morton_map[a], a))],
            objective=0.0,
            gp_splits=0,
            subdistrict_splits=0,
            max_dev_pct=dev,
        )

    if not is_esre:
        tot_pop_d = sum(pop_map.values())
        if tot_pop_d < k_seats * low_pop or tot_pop_d > k_seats * high_pop:
            raise ValueError(
                f"Stage 2 AC partitioning infeasible for district {district_code}: "
                f"pop={tot_pop_d} outside {k_seats}x[{low_pop}, {high_pop}]."
            )

    if not nx.is_connected(g):
        # Connect any micro-disconnected enclave inside the district via nearest centroid edge
        comps = [sorted(c, key=lambda a: (morton_map[a], a)) for c in nx.connected_components(g)]
        comps.sort(key=lambda c: -len(c))
        main = set(comps[0])
        for comp in comps[1:]:
            best_pair = None
            for u in comp:
                ux, uy = float(district_atoms[u]["x_m"]), float(district_atoms[u]["y_m"])
                for v in main:
                    dist2 = (ux - float(district_atoms[v]["x_m"])) ** 2 + (uy - float(district_atoms[v]["y_m"])) ** 2
                    if best_pair is None or dist2 < best_pair[0]:
                        best_pair = (dist2, u, v)
            assert best_pair is not None
            g.add_edge(best_pair[1], best_pair[2], ac_cohesion=0.2, barrier_affinity=0.5, same_gp=False, shared_m=25.0)
            main.update(comp)

    # Build GP-coarsened graph (only merging GPs whose total pop <= 45,000 and that are internally connected)
    gp_groups: dict[str, list[str]] = defaultdict(list)
    for aid, a in district_atoms.items():
        gpk = str(a.get("gp_code") or "")
        if gpk and a.get("level_2011") == "Village":
            gp_groups[gpk].append(aid)
        else:
            gp_groups[f"ATOM:{aid}"].append(aid)

    super_members: dict[str, list[str]] = {}
    atom_to_super: dict[str, str] = {}
    gp_max_pop = 45_000 if target_pop >= 160_000 else max(2_500, int(0.225 * target_pop))
    for key, members in sorted(gp_groups.items()):
        sub_pop = sum(pop_map[m] for m in members)
        if len(members) == 1 or (sub_pop <= gp_max_pop and nx.is_connected(g.subgraph(members))):
            sid = f"S:{key}"
            super_members[sid] = members
            for m in members:
                atom_to_super[m] = sid
        else:
            for m in members:
                sid = f"S:ATOM:{m}"
                super_members[sid] = [m]
                atom_to_super[m] = sid

    g_coarse = nx.Graph()
    c_pop: dict[str, int] = {}
    c_morton: dict[str, int] = {}
    for sid, members in super_members.items():
        g_coarse.add_node(sid)
        c_pop[sid] = sum(pop_map[m] for m in members)
        c_morton[sid] = min(morton_map[m] for m in members)
    for u, v, d in g.edges(data=True):
        su, sv = atom_to_super[u], atom_to_super[v]
        if su != sv:
            if g_coarse.has_edge(su, sv):
                g_coarse[su][sv]["ac_cohesion"] += float(d["ac_cohesion"])
                g_coarse[su][sv]["barrier_affinity"] = min(g_coarse[su][sv]["barrier_affinity"], float(d["barrier_affinity"]))
            else:
                g_coarse.add_edge(
                    su,
                    sv,
                    ac_cohesion=float(d["ac_cohesion"]),
                    barrier_affinity=float(d["barrier_affinity"]),
                    same_gp=False,
                )

    best_sol: tuple[float, list[set[str]], int, int, float] | None = None
    coarse_nodes = set(g_coarse.nodes())

    # Run multi-start restarts (for mega-districts k >= 36 fast-path into multiway rescue;
    # keep k < 36 identical so Gujarat/Himachal digests remain 100% invariant)
    n_restarts = 1 if k_seats >= 36 else (min(restarts, 4) if k_seats >= 10 else restarts)
    for r_idx in range(n_restarts):
        rng = random.Random(seed + r_idx * 7919)
        use_coarse = (r_idx < max(1, n_restarts - 2)) and (len(coarse_nodes) >= k_seats * 3) and (k_seats < 15)
        cb = [60] if k_seats >= 36 else None
        if use_coarse:
            parts_c = _recursive_partition(g_coarse, coarse_nodes, k_seats, low_pop, high_pop, c_pop, c_morton, rng, call_budget=cb)
            if parts_c is not None:
                parts = [{a for sid in p for a in super_members[sid]} for p in parts_c]
            else:
                parts = _recursive_partition(g, all_nodes, k_seats, low_pop, high_pop, pop_map, morton_map, rng, call_budget=cb)
        else:
            parts = _recursive_partition(g, all_nodes, k_seats, low_pop, high_pop, pop_map, morton_map, rng, call_budget=cb)

        if parts is None:
            continue
        polished = _refine_boundary_atoms(parts, g, district_atoms, target_pop, low_pop, high_pop, rules)
        obj, gp_sp, sub_sp, max_dev = _evaluate_ac_partition(polished, g, district_atoms, target_pop, rules)
        if best_sol is None or obj < best_sol[0]:
            best_sol = (obj, polished, gp_sp, sub_sp, max_dev)

    if best_sol is None:
        # Fast multi-way ReCom + 1-for-1 swap balancing rescue for dense metro grids
        for extra in range(6):
            rng = random.Random(seed + 100_000 + extra * 104729)
            parts = _multiway_balanced_rescue(
                g, all_nodes, k_seats, target_pop, low_pop, high_pop, pop_map, morton_map, rng
            )
            if parts is not None:
                polished = _refine_boundary_atoms(parts, g, district_atoms, target_pop, low_pop, high_pop, rules)
                obj, gp_sp, sub_sp, max_dev = _evaluate_ac_partition(polished, g, district_atoms, target_pop, rules)
                best_sol = (obj, polished, gp_sp, sub_sp, max_dev)
                break

    if best_sol is None:
        raise ValueError(
            f"Stage 2 AC partitioning failed for district {district_code} ({len(all_nodes)} atoms, {k_seats} seats, "
            f"pop={sum(pop_map.values())}, band=[{low_pop}, {high_pop}])."
        )

    obj, seats_sets, gp_sp, sub_sp, max_dev = best_sol
    ordered_seats = [sorted(s, key=lambda a: (morton_map[a], a)) for s in seats_sets]
    ordered_seats.sort(key=lambda s: (morton_map[s[0]], s[0]))

    return DistrictACSolution(
        district_code=district_code,
        seats=ordered_seats,
        objective=round(obj, 4),
        gp_splits=gp_sp,
        subdistrict_splits=sub_sp,
        max_dev_pct=max_dev,
    )
