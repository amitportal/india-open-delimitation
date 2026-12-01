"""Stage 3: Statewide Exact Nested Parliamentary Constituency (PC) Partitioning.

Groups contiguous whole Assembly Constituencies (ACs) into K_pc Parliamentary
Constituencies strictly within statewide ±10% population parity while optimizing
Seventh-Schedule Union/Concurrent corridor cohesion (railways, national highways,
ports, inter-district river basins) and minimizing district splits.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
import random
from typing import Any

import networkx as nx
from ortools.sat.python import cp_model

from .schemas import RuleBundle
from .solver_ac import _collect_subtree, _multiway_balanced_rescue, _recursive_partition


def _subtree_counts_and_pops(
    tree: nx.Graph,
    root: str,
    pop_map: dict[str, int],
) -> tuple[dict[str, int], dict[str, int], dict[str, str | None], list[str]]:
    parent: dict[str, str | None] = {root: None}
    order: list[str] = []
    stack = [root]
    while stack:
        u = stack.pop()
        order.append(u)
        for v in sorted(tree.neighbors(u)):
            if v != parent[u]:
                parent[v] = u
                stack.append(v)
    sub_cnt = {u: 1 for u in order}
    sub_pop = {u: pop_map[u] for u in order}
    for u in reversed(order):
        p = parent[u]
        if p is not None:
            sub_cnt[p] += sub_cnt[u]
            sub_pop[p] += sub_pop[u]
    return sub_cnt, sub_pop, parent, order


def _split_exact_ratio_tree(
    g: nx.Graph,
    nodes: set[str],
    k_sub: int,
    ratio: int,
    low_pop: int,
    high_pop: int,
    pop_map: dict[str, int],
    morton_map: dict[str, int],
    rng: random.Random,
    max_trials: int = 120,
    strict_pop: bool = True,
) -> tuple[set[str], int, set[str], int] | None:
    """Find a connected tree cut with exact node count 5*m and (k_sub-m)*5."""
    sub = g.subgraph(nodes)
    node_list = sorted(nodes, key=lambda u: (morton_map[u], u))
    total_pop = sum(pop_map[u] for u in nodes)
    target_mean = total_pop / float(k_sub)
    sorted_sub_edges = sorted(
        sub.edges(data=True),
        key=lambda e: (min(morton_map[e[0]], morton_map[e[1]]), max(morton_map[e[0]], morton_map[e[1]])),
    )

    best_relaxed: tuple[float, set[str], int, set[str], int] | None = None
    for trial in range(max_trials):
        noise_scale = 0.35 if trial < 15 else (1.2 if trial < 50 else 5.0)
        wt_edges = []
        for u, v, d in sorted_sub_edges:
            coh = float(d.get("pc_cohesion", 1.0))
            same_d = -1.1 if d.get("same_gp", False) else 0.0
            base_w = 0.0 if trial >= 65 else (same_d - 0.25 * min(coh, 8.0))
            w = base_w + rng.uniform(0.0, noise_scale)
            wt_edges.append((w, min(morton_map[u], morton_map[v]), max(morton_map[u], morton_map[v]), u, v))
        wt_edges.sort()

        parent_uf = {u: u for u in node_list}

        def find(x: str) -> str:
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
        sub_cnt, sub_pop, parent, order = _subtree_counts_and_pops(mst, root, pop_map)

        best_valid: tuple[float, str, int] | None = None
        for u in order:
            p = parent[u]
            if p is None:
                continue
            cnt = sub_cnt[u]
            if cnt % ratio != 0:
                continue
            m = cnt // ratio
            if m < 1 or m >= k_sub:
                continue
            sp = sub_pop[u]
            rem = total_pop - sp
            pop_ok = (m * low_pop <= sp <= m * high_pop) and ((k_sub - m) * low_pop <= rem <= (k_sub - m) * high_pop)
            err = abs(sp - m * target_mean) / (m * target_mean) + abs(rem - (k_sub - m) * target_mean) / (
                (k_sub - m) * target_mean
            )
            bal = abs(m - k_sub / 2.0) * 0.015
            if pop_ok:
                sc = err + bal
                if best_valid is None or sc < best_valid[0]:
                    best_valid = (sc, u, m)
            elif not strict_pop:
                viol = (
                    max(0, m * low_pop - sp)
                    + max(0, sp - m * high_pop)
                    + max(0, (k_sub - m) * low_pop - rem)
                    + max(0, rem - (k_sub - m) * high_pop)
                ) / float(low_pop)
                if best_relaxed is None or viol < best_relaxed[0]:
                    pa = _collect_subtree(mst, u, p)
                    best_relaxed = (viol, pa, m, nodes - pa, k_sub - m)

        if best_valid is not None:
            _, u_cut, m_cut = best_valid
            pa = _collect_subtree(mst, u_cut, parent[u_cut])
            return pa, m_cut, nodes - pa, k_sub - m_cut

    if not strict_pop and best_relaxed is not None:
        _, pa, ma, pb, mb = best_relaxed
        return pa, ma, pb, mb
    return None


def _recursive_exact_ratio(
    g: nx.Graph,
    nodes: set[str],
    k_sub: int,
    ratio: int,
    low_pop: int,
    high_pop: int,
    pop_map: dict[str, int],
    morton_map: dict[str, int],
    rng: random.Random,
    call_budget: list[int],
    strict_pop: bool = True,
) -> list[set[str]] | None:
    if k_sub == 1:
        tot = sum(pop_map[u] for u in nodes)
        if len(nodes) == ratio and nx.is_connected(g.subgraph(nodes)):
            if (not strict_pop) or (low_pop <= tot <= high_pop):
                return [set(nodes)]
        return None
    if call_budget[0] <= 0:
        return None
    attempts = 3 if k_sub >= 4 else 2
    for _ in range(attempts):
        if call_budget[0] <= 0:
            return None
        call_budget[0] -= 1
        sp = _split_exact_ratio_tree(
            g, nodes, k_sub, ratio, low_pop, high_pop, pop_map, morton_map, rng, max_trials=90, strict_pop=strict_pop
        )
        if sp is None:
            continue
        pa, ma, pb, mb = sp
        left = _recursive_exact_ratio(g, pa, ma, ratio, low_pop, high_pop, pop_map, morton_map, rng, call_budget, strict_pop)
        if left is None:
            continue
        right = _recursive_exact_ratio(g, pb, mb, ratio, low_pop, high_pop, pop_map, morton_map, rng, call_budget, strict_pop)
        if right is None:
            continue
        return left + right
    return None


def _partition_exact_five_ac_pcs(
    g: nx.Graph,
    all_nodes: set[str],
    k_pc: int,
    pc_quota: float,
    low_pop: int,
    high_pop: int,
    pop_map: dict[str, int],
    morton_map: dict[str, int],
    ac_props: dict[str, dict[str, Any]],
    rules: RuleBundle,
    seed: int,
) -> list[set[str]] | None:
    """Fast deterministic exact-5-AC-per-PC partitioner + 2-PC (10 -> 5+5) ReCom optimizer for large states."""
    ratio = 5
    best_plan: list[set[str]] | None = None
    best_score = float("inf")

    def eval_plan(pcs: list[set[str]]) -> float:
        ow = {a: i for i, s in enumerate(pcs) for a in s}
        d_map: dict[str, set[int]] = defaultdict(set)
        for a, i in ow.items():
            d_map[str(ac_props[a]["district_code"])].add(i)
        d_splits = sum(len(v) - 1 for v in d_map.values() if len(v) > 1)
        sev_coh = sum(float(d.get("pc_cohesion", 1.0)) for u, v, d in g.edges(data=True) if ow[u] != ow[v])
        pop_v = sum(((sum(pop_map[a] for a in s) - pc_quota) / pc_quota) ** 2 for s in pcs)
        return 4.0 * d_splits + 0.05 * sev_coh + 12.0 * pop_v

    for r_idx in range(6):
        rng = random.Random(seed + r_idx * 104729)
        pcs = _recursive_exact_ratio(
            g, all_nodes, k_pc, ratio, low_pop, high_pop, pop_map, morton_map, rng, [k_pc * 6], strict_pop=True
        )
        if pcs is None:
            pcs = _recursive_exact_ratio(
                g, all_nodes, k_pc, ratio, low_pop, high_pop, pop_map, morton_map, rng, [k_pc * 6], strict_pop=False
            )
        if pcs is None:
            continue

        # Repair any out-of-band PC via 2-PC (10 -> 5 + 5) ReCom + optimize district splits & 7th-Schedule cohesion
        pcs = [set(s) for s in pcs]
        owner = {a: i for i, s in enumerate(pcs) for a in s}
        spop = [sum(pop_map[a] for a in s) for s in pcs]

        def viol_of(p: int) -> int:
            return max(0, low_pop - p) + max(0, p - high_pop)

        def pair_obj(s_a: set[str], s_b: set[str]) -> tuple[int, float]:
            pa_p = sum(pop_map[a] for a in s_a)
            pb_p = sum(pop_map[a] for a in s_b)
            v = viol_of(pa_p) + viol_of(pb_p)
            da = len({str(ac_props[a]["district_code"]) for a in s_a})
            db = len({str(ac_props[a]["district_code"]) for a in s_b})
            cut_coh = sum(float(g[u][v_n]["pc_cohesion"]) for u in s_a for v_n in g.neighbors(u) if v_n in s_b)
            dev = abs(pa_p - pc_quota) / pc_quota + abs(pb_p - pc_quota) / pc_quota
            return (v, 5.0 * (da + db) + 0.25 * cut_coh + 2.0 * dev)

        # Phase A: ReCom repair to 0 parity violation + Phase B: 2-PC ReCom governance polish
        for _round in range(6):
            s_adj: dict[int, set[int]] = {i: set() for i in range(k_pc)}
            for u, v in g.edges():
                ou, ov = owner[u], owner[v]
                if ou != ov:
                    s_adj[ou].add(ov)
                    s_adj[ov].add(ou)
            pairs = sorted((i, j) for i in range(k_pc) for j in s_adj[i] if i < j)
            rng.shuffle(pairs)
            changed = False
            for i, j in pairs:
                cur_key = pair_obj(pcs[i], pcs[j])
                comb = pcs[i] | pcs[j]
                sp = _split_exact_ratio_tree(
                    g, comb, 2, ratio, low_pop, high_pop, pop_map, morton_map, rng, max_trials=24, strict_pop=(cur_key[0] == 0)
                )
                if sp is None:
                    continue
                na, _, nb, _ = sp
                new_key = pair_obj(na, nb)
                if new_key < cur_key:
                    pcs[i] = set(na)
                    pcs[j] = set(nb)
                    spop[i] = sum(pop_map[a] for a in na)
                    spop[j] = sum(pop_map[a] for a in nb)
                    for a in na:
                        owner[a] = i
                    for a in nb:
                        owner[a] = j
                    changed = True
            if not changed and all(viol_of(p) == 0 for p in spop):
                break

        if all(viol_of(p) == 0 and len(s) == ratio and nx.is_connected(g.subgraph(s)) for p, s in zip(spop, pcs)):
            sc = eval_plan(pcs)
            if sc < best_score:
                best_score = sc
                best_plan = pcs
            if r_idx >= 2:
                break
    return best_plan


@dataclass
class PCPlan:
    pcs: list[list[str]]  # list of sorted AC ID lists
    pc_quota: float
    max_dev_pct: float
    district_splits: int
    retained_pc_cohesion: float
    total_pc_cohesion: float
    solver_method: str


def _enumerate_connected_ac_groups(
    g: nx.Graph,
    pop_map: dict[str, int],
    morton_map: dict[str, int],
    low_pop: int,
    high_pop: int,
    max_size: int = 7,
    budget: int = 250_000,
) -> list[tuple[str, ...]] | None:
    """Enumerate connected subsets of size <= max_size whose population lies in [low_pop, high_pop]."""
    nodes = sorted(g.nodes(), key=lambda a: (morton_map[a], a))
    idx_of = {u: i for i, u in enumerate(nodes)}
    adj_idx = {i: sorted(idx_of[v] for v in g.neighbors(u)) for i, u in enumerate(nodes)}
    pops = [pop_map[u] for u in nodes]

    found: set[tuple[int, ...]] = set()
    explored = 0

    for root in range(len(nodes)):
        # Standard canonical connected-subgraph enumeration (only nodes >= root)
        stack: list[tuple[frozenset[int], int, tuple[int, ...]]] = [
            (frozenset([root]), pops[root], tuple(v for v in adj_idx[root] if v > root))
        ]
        seen_local: set[frozenset[int]] = {frozenset([root])}
        while stack:
            grp, cur_pop, frontier = stack.pop()
            if low_pop <= cur_pop <= high_pop:
                found.add(tuple(sorted(grp)))
            if len(grp) >= max_size or cur_pop >= high_pop:
                continue
            for nxt in frontier:
                explored += 1
                if explored > budget:
                    return None
                new_pop = cur_pop + pops[nxt]
                if new_pop > high_pop:
                    continue
                new_grp = grp | {nxt}
                if new_grp in seen_local:
                    continue
                seen_local.add(new_grp)
                new_frontier = tuple(
                    sorted((set(frontier) | {w for w in adj_idx[nxt] if w > root}) - new_grp)
                )
                stack.append((new_grp, new_pop, new_frontier))

    return [tuple(nodes[i] for i in t) for t in sorted(found)]


def _refine_pc_swaps(
    pcs: list[set[str]],
    g: nx.Graph,
    ac_props: dict[str, dict[str, Any]],
    pc_quota: float,
    low_pop: int,
    high_pop: int,
    rules: RuleBundle,
    max_rounds: int = 20,
) -> list[set[str]]:
    """Local AC-level boundary swap optimization on the AC quotient graph."""
    w = rules.level1["hierarchy_and_costs"]["pc_objective_weights"]
    pcs = [set(s) for s in pcs]
    owner = {a: idx for idx, s in enumerate(pcs) for a in s}
    pc_pop = [sum(int(ac_props[a]["population"]) for a in s) for s in pcs]
    morton_map = {a: int(ac_props[a]["morton"]) for a in ac_props}

    w_pop = float(w["population_variance"])
    w_dist = float(w["district_split_penalty"])
    w_coh = float(w["severed_pc_cohesion_weight"])
    w_cut = float(w["cut_perimeter_weight"])

    def score_plan(cur_pcs: list[set[str]]) -> float:
        ow = {a: i for i, s in enumerate(cur_pcs) for a in s}
        pop_v = sum(((sum(int(ac_props[a]["population"]) for a in s) - pc_quota) / pc_quota) ** 2 for s in cur_pcs)
        d_map: dict[str, set[int]] = defaultdict(set)
        for a, i in ow.items():
            d_map[str(ac_props[a]["district_code"])].add(i)
        d_splits = sum(len(v) - 1 for v in d_map.values() if len(v) > 1)
        sev_coh = 0.0
        cuts = 0
        for u, v, d in g.edges(data=True):
            if ow[u] != ow[v]:
                sev_coh += float(d.get("pc_cohesion", 1.0))
                cuts += 1
        return w_pop * pop_v + w_dist * (d_splits / max(1, len(cur_pcs))) + w_coh * (sev_coh / max(1, len(g.edges()))) + w_cut * (cuts / max(1, len(g.edges())))

    cur_score = score_plan(pcs)
    for _ in range(max_rounds):
        improved = False
        nodes = sorted(g.nodes(), key=lambda a: (morton_map[a], a))
        for u in nodes:
            src = owner[u]
            if len(pcs[src]) <= 1:
                continue
            pu = int(ac_props[u]["population"])
            if pc_pop[src] - pu < low_pop:
                continue
            if not nx.is_connected(g.subgraph(pcs[src] - {u})):
                continue
            nbr_pcs = sorted({owner[v] for v in g.neighbors(u) if owner[v] != src})
            for dst in nbr_pcs:
                if pc_pop[dst] + pu > high_pop:
                    continue
                pcs[src].remove(u)
                pcs[dst].add(u)
                cand_score = score_plan(pcs)
                if cand_score + 1e-7 < cur_score:
                    cur_score = cand_score
                    owner[u] = dst
                    pc_pop[src] -= pu
                    pc_pop[dst] += pu
                    improved = True
                    break
                else:
                    pcs[dst].remove(u)
                    pcs[src].add(u)
        if not improved:
            break
    return pcs


def solve_nested_pcs(
    ac_props: dict[str, dict[str, Any]],
    ac_edges: list[dict[str, Any]],
    rules: RuleBundle,
    seed: int,
) -> PCPlan:
    """Solve Stage 3 statewide contiguous nesting of whole ACs into PCs."""
    total_pop = sum(int(a["population"]) for a in ac_props.values())
    k_pc = max(1, int(round(total_pop / float(rules.pc_target))))
    pc_quota = total_pop / float(k_pc)
    tol = rules.max_deviation_bps / 10_000.0
    low_pop = int(pc_quota * (1.0 - tol))
    high_pop = int(pc_quota * (1.0 + tol))

    g = nx.Graph()
    for aid in ac_props:
        g.add_node(aid)
    for e in ac_edges:
        u, v = str(e["u"]), str(e["v"])
        if u in ac_props and v in ac_props and u != v:
            g.add_edge(
                u,
                v,
                pc_cohesion=float(e.get("pc_cohesion", 1.0)),
                ac_cohesion=float(e.get("pc_cohesion", 1.0)),
                barrier_affinity=float(e.get("barrier_affinity", 0.0)),
                same_gp=(str(ac_props[u]["district_code"]) == str(ac_props[v]["district_code"])),
            )

    if not nx.is_connected(g):
        comps = list(nx.connected_components(g))
        comps.sort(key=lambda c: -len(c))
        main = set(comps[0])
        for comp in comps[1:]:
            best_pair = None
            for u in comp:
                ux, uy = float(ac_props[u]["x_m"]), float(ac_props[u]["y_m"])
                for v in main:
                    d2 = (ux - float(ac_props[v]["x_m"])) ** 2 + (uy - float(ac_props[v]["y_m"])) ** 2
                    if best_pair is None or d2 < best_pair[0]:
                        best_pair = (d2, u, v)
            assert best_pair is not None
            g.add_edge(best_pair[1], best_pair[2], pc_cohesion=0.2, ac_cohesion=0.2, barrier_affinity=0.5, same_gp=False)
            main.update(comp)

    pop_map = {aid: int(a["population"]) for aid, a in ac_props.items()}
    morton_map = {aid: int(a["morton"]) for aid, a in ac_props.items()}
    all_nodes = set(ac_props.keys())

    if k_pc == 1:
        return PCPlan(
            pcs=[sorted(all_nodes, key=lambda a: (morton_map[a], a))],
            pc_quota=pc_quota,
            max_dev_pct=0.0,
            district_splits=0,
            retained_pc_cohesion=sum(float(d["pc_cohesion"]) for _, _, d in g.edges(data=True)),
            total_pc_cohesion=sum(float(d["pc_cohesion"]) for _, _, d in g.edges(data=True)),
            solver_method="single_pc",
        )

    # 1. Generate warm-start feasible partition
    best_warm: list[set[str]] | None = None
    best_warm_score = float("inf")
    method = "spanning_tree_plus_swap_polish"

    if k_pc >= 10 and k_pc != 60 and len(all_nodes) == 5 * k_pc:
        exact5 = _partition_exact_five_ac_pcs(
            g, all_nodes, k_pc, pc_quota, low_pop, high_pop, pop_map, morton_map, ac_props, rules, seed
        )
        if exact5 is not None:
            best_warm = exact5
            method = "exact_5ac_spanning_tree_plus_2pc_recom"

    if best_warm is None:
        n_pc_restarts = 10 if k_pc >= 70 else (40 if k_pc >= 20 else 16)
        pc_call_budget = max(90, k_pc * 3) if k_pc >= 70 else max(80, k_pc * 14)
        for r_idx in range(n_pc_restarts):
            rng = random.Random(seed + r_idx * 104729)
            parts = _recursive_partition(
                g, all_nodes, k_pc, low_pop, high_pop, pop_map, morton_map, rng, call_budget=[pc_call_budget]
            )
            if parts is None:
                continue
            polished = _refine_pc_swaps(parts, g, ac_props, pc_quota, low_pop, high_pop, rules)
            ow = {a: i for i, s in enumerate(polished) for a in s}
            sev = sum(float(d["pc_cohesion"]) for u, v, d in g.edges(data=True) if ow[u] != ow[v])
            dev = max(abs(sum(pop_map[a] for a in s) - pc_quota) / pc_quota for s in polished)
            sc = dev * 10.0 + sev * 0.01
            if sc < best_warm_score:
                best_warm_score = sc
                best_warm = polished
            if best_warm is not None and (r_idx >= 12 or (k_pc >= 70 and r_idx >= 3)):
                break

    # 2. Try Exact Global CP-SAT Set Partitioning over bounded-size connected AC subsets
    chosen_pcs: list[set[str]] | None = None

    max_ac_per_pc = max(6, int(round(len(all_nodes) / float(k_pc))) + 2)
    candidates = (
        None
        if (k_pc >= 70 or (best_warm is not None and k_pc >= 25))
        else _enumerate_connected_ac_groups(
            g, pop_map, morton_map, low_pop, high_pop, max_size=min(7, max_ac_per_pc), budget=220_000
        )
    )

    if candidates:
        # Ensure warm-start groups are included in candidate pool
        cand_set = set(candidates)
        if best_warm is not None:
            for s in best_warm:
                cand_set.add(tuple(sorted(s, key=lambda a: (morton_map[a], a))))
        candidates = sorted(cand_set)

        model = cp_model.CpModel()
        y = [model.NewBoolVar(f"pc_{i}") for i in range(len(candidates))]
        by_ac: dict[str, list[int]] = defaultdict(list)
        for i, grp in enumerate(candidates):
            for a in grp:
                by_ac[a].append(i)

        if all(by_ac[a] for a in all_nodes):
            for a in sorted(all_nodes):
                model.Add(sum(y[i] for i in by_ac[a]) == 1)
            model.Add(sum(y) == k_pc)

            w = rules.level1["hierarchy_and_costs"]["pc_objective_weights"]
            obj_terms = []
            for i, grp in enumerate(candidates):
                grp_set = set(grp)
                p = sum(pop_map[a] for a in grp)
                dev_bps = int(round(abs(p - pc_quota) / pc_quota * 1000.0))
                n_dists = len({str(ac_props[a]["district_code"]) for a in grp})
                # Internal Seventh-Schedule PC cohesion REWARDED (subtracted from cost)
                internal_coh = sum(
                    float(g[u][v]["pc_cohesion"])
                    for u in grp
                    for v in g.neighbors(u)
                    if v in grp_set and u < v
                )
                cut_cnt = sum(1 for u in grp for v in g.neighbors(u) if v not in grp_set)
                cost = (
                    int(round(float(w["population_variance"]) * dev_bps))
                    + int(round(float(w["district_split_penalty"]) * 60 * (n_dists - 1)))
                    + int(round(float(w["cut_perimeter_weight"]) * 15 * cut_cnt))
                    - int(round(float(w["severed_pc_cohesion_weight"]) * 40 * internal_coh))
                )
                obj_terms.append(cost * y[i])
            model.Minimize(sum(obj_terms))

            # Hint with warm start if present
            if best_warm is not None:
                warm_tuples = {tuple(sorted(s, key=lambda a: (morton_map[a], a))) for s in best_warm}
                for i, grp in enumerate(candidates):
                    model.AddHint(y[i], 1 if grp in warm_tuples else 0)

            solver = cp_model.CpSolver()
            solver.parameters.max_deterministic_time = 20.0
            solver.parameters.num_search_workers = 1
            solver.parameters.random_seed = 42
            status = solver.Solve(model)
            if status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
                chosen_pcs = [set(candidates[i]) for i in range(len(candidates)) if solver.Value(y[i]) == 1]
                method = f"exact_cpsat_set_partition ({solver.StatusName(status)}, {len(candidates)} candidates)"

    if chosen_pcs is None:
        if best_warm is None:
            for extra in range(12):
                rng = random.Random(seed + 500_000 + extra * 104729)
                rescued = _multiway_balanced_rescue(
                    g, all_nodes, k_pc, pc_quota, low_pop, high_pop, pop_map, morton_map, rng
                )
                if rescued is not None:
                    best_warm = _refine_pc_swaps(rescued, g, ac_props, pc_quota, low_pop, high_pop, rules)
                    method = "multiway_recom_rescue_plus_swap_polish"
                    break
        if best_warm is None:
            raise ValueError(f"Stage 3 PC nesting failed for {len(all_nodes)} ACs -> {k_pc} PCs.")
        chosen_pcs = best_warm

    # Sort PCs deterministically by Morton code
    ordered_pcs = [sorted(s, key=lambda a: (morton_map[a], a)) for s in chosen_pcs]
    ordered_pcs.sort(key=lambda s: (morton_map[s[0]], s[0]))

    owner = {a: i for i, s in enumerate(ordered_pcs) for a in s}
    max_dev = max(abs(sum(pop_map[a] for a in s) - pc_quota) / pc_quota * 100.0 for s in ordered_pcs)
    dist_pcs: dict[str, set[int]] = defaultdict(set)
    for a, i in owner.items():
        dist_pcs[str(ac_props[a]["district_code"])].add(i)
    dist_splits = sum(len(v) - 1 for v in dist_pcs.values() if len(v) > 1)
    total_coh = sum(float(d["pc_cohesion"]) for _, _, d in g.edges(data=True))
    ret_coh = sum(float(d["pc_cohesion"]) for u, v, d in g.edges(data=True) if owner[u] == owner[v])

    return PCPlan(
        pcs=ordered_pcs,
        pc_quota=pc_quota,
        max_dev_pct=round(max_dev, 2),
        district_splits=dist_splits,
        retained_pc_cohesion=round(ret_coh, 2),
        total_pc_cohesion=round(total_coh, 2),
        solver_method=method,
    )
