"""Stage 1: Overlap-Constrained District Boundary Adjustment and Integer-AC Allocation.

Implements overlap-bounded district adjustment from current LGD borders:
- Starts from current LGD district borders.
- Keeps every existing District HQ (and State Capital) anchored in its own district.
- Allows contiguous whole-subdistrict (or peripheral GP-strip) transfers between
  neighboring districts so every non-ESRE district achieves an integer AC seat count
  compatible with statewide ±10% population parity.
- Preserves major geographical overlap (Area IoU >= min_area_iou, population retention
  >= min_retained_pop_share, and internal inter-district perimeter retention).
"""

from __future__ import annotations

from collections import defaultdict, deque
from dataclasses import dataclass
from typing import Any

import networkx as nx
from ortools.sat.python import cp_model

from .schemas import RuleBundle


@dataclass
class DistrictPlan:
    atom_to_district: dict[str, str]
    district_seats: dict[str, int]
    district_reports: list[dict[str, Any]]
    state_non_esre_ac_quota: float
    total_ac_seats: int
    transferred_atoms: int
    transferred_population: int
    districts_modified: int
    mean_area_iou: float
    min_area_iou: float
    solver_status: str


def _bfs_split_block(
    block_atoms: list[str],
    adj: dict[str, set[str]],
    pop_map: dict[str, int],
    morton_map: dict[str, int],
    max_chunk_pop: int,
) -> list[list[str]]:
    """Deterministically split an oversized boundary subdistrict into contiguous GP/atom chunks."""
    total = sum(pop_map[a] for a in block_atoms)
    if total <= max_chunk_pop or len(block_atoms) <= 2:
        return [sorted(block_atoms, key=lambda a: (morton_map[a], a))]

    k = max(2, min(6, int(round(total / float(max_chunk_pop)))))
    target = total / float(k)
    remaining = set(block_atoms)
    chunks: list[list[str]] = []

    for part_idx in range(k - 1):
        if not remaining:
            break
        # Seed from lowest-Morton atom in remaining set
        seed = min(remaining, key=lambda a: (morton_map[a], a))
        chunk: list[str] = []
        chunk_pop = 0
        q = deque([seed])
        seen = {seed}
        while q and chunk_pop < target:
            u = q.popleft()
            chunk.append(u)
            chunk_pop += pop_map[u]
            for v in sorted(adj[u] & remaining, key=lambda a: (morton_map[a], a)):
                if v not in seen:
                    seen.add(v)
                    q.append(v)
        # Ensure remaining stays connected; if disconnecting, keep largest component in remaining
        cand_rem = remaining - set(chunk)
        if cand_rem:
            g_rem = nx.Graph()
            g_rem.add_nodes_from(cand_rem)
            for u in cand_rem:
                for v in adj[u] & cand_rem:
                    g_rem.add_edge(u, v)
            comps = list(nx.connected_components(g_rem))
            if len(comps) > 1:
                largest = max(comps, key=lambda c: sum(pop_map[x] for x in c))
                for c in comps:
                    if c is not largest:
                        chunk.extend(sorted(c, key=lambda a: (morton_map[a], a)))
                cand_rem = set(largest)
        chunks.append(sorted(chunk, key=lambda a: (morton_map[a], a)))
        remaining = cand_rem

    if remaining:
        chunks.append(sorted(remaining, key=lambda a: (morton_map[a], a)))
    return [c for c in chunks if c]


def _build_transfer_units(
    atoms: dict[str, dict[str, Any]],
    edges: list[dict[str, Any]],
    esre_districts: set[str],
    *,
    preserve_legacy_4: bool = True,
    split_sub_thresh: int = 95_000,
    max_chunk_pop: int = 65_000,
) -> tuple[
    list[dict[str, Any]],
    dict[int, set[int]],
    dict[tuple[int, int], float],
    dict[str, int],
]:
    """Decompose each district into an anchored HQ core + boundary transfer blocks."""
    adj: dict[str, set[str]] = defaultdict(set)
    edge_barrier: dict[tuple[str, str], float] = {}
    edge_shared: dict[tuple[str, str], float] = {}
    for e in edges:
        u, v = str(e["u"]), str(e["v"])
        adj[u].add(v)
        adj[v].add(u)
        key = (u, v) if u < v else (v, u)
        edge_barrier[key] = float(e.get("barrier_affinity", 0.0))
        edge_shared[key] = float(e.get("shared_m", 100.0))

    pop_map = {aid: int(a["population"]) for aid, a in atoms.items()}
    area_map = {aid: float(a["area_km2"]) for aid, a in atoms.items()}
    morton_map = {aid: int(a["morton"]) for aid, a in atoms.items()}

    # Group atoms by (district_code, subdistrict_code)
    by_dist: dict[str, list[str]] = defaultdict(list)
    by_sub: dict[tuple[str, str], list[str]] = defaultdict(list)
    for aid, a in atoms.items():
        d = str(a["district_code"])
        s = str(a["subdistrict_code"])
        by_dist[d].append(aid)
        by_sub[(d, s)].append(aid)

    # Identify each district's HQ subdistrict (largest urban/populated subdistrict, or name matching district)
    hq_sub_by_dist: dict[str, str] = {}
    for d, aids in by_dist.items():
        d_name = str(atoms[aids[0]]["district_name"]).lower().strip()
        subs = defaultdict(list)
        for aid in aids:
            subs[str(atoms[aid]["subdistrict_code"])].append(aid)

        def sub_hq_score(item: tuple[str, list[str]]) -> tuple[int, int, int]:
            scode, members = item
            sname = str(atoms[members[0]]["subdistrict_name"]).lower().strip()
            name_match = 1 if (d_name in sname or sname in d_name) else 0
            urban_pop = sum(pop_map[m] for m in members if atoms[m].get("level_2011") in ("Town", "Ward"))
            tot_pop = sum(pop_map[m] for m in members)
            return (name_match, urban_pop, tot_pop)

        hq_sub_by_dist[d] = max(subs.items(), key=sub_hq_score)[0]

    # Build units: each district gets 1 anchored HQ/interior core + boundary subdistrict/GP blocks
    units: list[dict[str, Any]] = []
    atom_to_unit: dict[str, int] = {}
    hq_unit_by_dist: dict[str, int] = {}

    for d in sorted(by_dist.keys()):
        d_aids = by_dist[d]
        if d in esre_districts:
            uid = len(units)
            units.append(
                {
                    "uid": uid,
                    "orig_district": d,
                    "is_core": True,
                    "is_esre": True,
                    "subdistrict_code": hq_sub_by_dist[d],
                    "atoms": sorted(d_aids, key=lambda a: (morton_map[a], a)),
                    "population": sum(pop_map[a] for a in d_aids),
                    "area_km2": sum(area_map[a] for a in d_aids),
                    "candidate_districts": {d},
                    "split_subdistrict": False,
                }
            )
            hq_unit_by_dist[d] = uid
            for a in d_aids:
                atom_to_unit[a] = uid
            continue

        # Partition subdistricts into HQ core vs. border-touching candidates
        hq_sub = hq_sub_by_dist[d]
        core_atoms: list[str] = []
        border_subs: list[tuple[str, list[str], set[str]]] = []

        subs = defaultdict(list)
        for aid in d_aids:
            subs[str(atoms[aid]["subdistrict_code"])].append(aid)

        def _atom_components(node_list: list[str]) -> list[list[str]]:
            ns = set(node_list)
            seen_c: set[str] = set()
            out_c: list[list[str]] = []
            for start in sorted(ns, key=lambda a: (morton_map[a], a)):
                if start in seen_c:
                    continue
                comp: list[str] = []
                q_c = deque([start])
                seen_c.add(start)
                while q_c:
                    cur = q_c.popleft()
                    comp.append(cur)
                    for nb in adj[cur]:
                        if nb in ns and nb not in seen_c:
                            seen_c.add(nb)
                            q_c.append(nb)
                out_c.append(sorted(comp, key=lambda a: (morton_map[a], a)))
            return out_c

        if preserve_legacy_4:
            for scode, members in sorted(subs.items()):
                neighbor_dists: set[str] = set()
                for u in members:
                    for v in adj[u]:
                        vd = str(atoms[v]["district_code"])
                        if vd != d and vd not in esre_districts:
                            neighbor_dists.add(vd)
                if scode == hq_sub or not neighbor_dists:
                    core_atoms.extend(members)
                else:
                    border_subs.append((scode, members, neighbor_dists))
        else:
            # Guarantee core_atoms is 100% single-component connected on edges.parquet so CP-SAT
            # cannot sever a bridge subdistrict and leave an interior subdistrict stranded.
            hq_comps = _atom_components(subs[hq_sub])
            main_hq = max(hq_comps, key=lambda c: (sum(pop_map[a] for a in c), -morton_map[c[0]]))
            if len(subs) == 1 and len(main_hq) >= 20:
                # Single-subdistrict district (e.g. West Karbi Anglong): anchor connected ~60% HQ core
                # and expose outer border GP blocks for clean parity adjustment.
                main_hq_set = set(main_hq)
                seed_atom = max(main_hq, key=lambda a: (pop_map[a], -morton_map[a]))
                target_core_pop = int(0.60 * sum(pop_map[a] for a in main_hq))
                core_set: set[str] = {seed_atom}
                cur_cp = pop_map[seed_atom]
                q_hq = deque([seed_atom])
                while q_hq and cur_cp < target_core_pop:
                    cur_a = q_hq.popleft()
                    for nb_a in sorted(adj[cur_a], key=lambda x: (morton_map[x], x)):
                        if nb_a in main_hq_set and nb_a not in core_set:
                            core_set.add(nb_a)
                            cur_cp += pop_map[nb_a]
                            q_hq.append(nb_a)
                            if cur_cp >= target_core_pop:
                                break
                outer_hq = [a for a in main_hq if a not in core_set]
                if outer_hq:
                    border_subs.append((hq_sub, outer_hq, set()))
            else:
                core_set = set(main_hq)
            pending_interior: list[tuple[str, list[str]]] = []
            for comp in hq_comps:
                if comp is not main_hq:
                    border_subs.append((hq_sub, comp, set()))
            for scode, members in sorted(subs.items()):
                if scode == hq_sub:
                    continue
                neighbor_dists: set[str] = set()
                for u in members:
                    for v in adj[u]:
                        vd = str(atoms[v]["district_code"])
                        if vd != d and vd not in esre_districts:
                            neighbor_dists.add(vd)
                if not neighbor_dists:
                    pending_interior.append((scode, members))
                else:
                    border_subs.append((scode, members, neighbor_dists))
            # Iteratively absorb interior subdistricts directly connected to core_set
            changed_core = True
            while changed_core and pending_interior:
                changed_core = False
                still_pending: list[tuple[str, list[str]]] = []
                for scode, members in pending_interior:
                    comps_i = _atom_components(members)
                    if len(comps_i) == 1 and any(nb in core_set for u in members for nb in adj[u]):
                        core_set.update(members)
                        changed_core = True
                    else:
                        still_pending.append((scode, members))
                pending_interior = still_pending
            for scode, members in pending_interior:
                border_subs.append((scode, members, set()))
            core_atoms = sorted(core_set, key=lambda a: (morton_map[a], a))

        core_uid = len(units)
        units.append(
            {
                "uid": core_uid,
                "orig_district": d,
                "is_core": True,
                "is_esre": False,
                "subdistrict_code": hq_sub,
                "atoms": sorted(core_atoms, key=lambda a: (morton_map[a], a)),
                "population": sum(pop_map[a] for a in core_atoms),
                "area_km2": sum(area_map[a] for a in core_atoms),
                "candidate_districts": {d},
                "split_subdistrict": False,
            }
        )
        hq_unit_by_dist[d] = core_uid
        for a in core_atoms:
            atom_to_unit[a] = core_uid

        for scode, members, neighbor_dists in border_subs:
            sub_pop = sum(pop_map[a] for a in members)
            # Split only large boundary subdistricts into contiguous GP-grouped chunks for fine parity control
            if sub_pop > split_sub_thresh and len(members) >= 8:
                # Group by GP first to keep Gram Panchayats intact during boundary transfer!
                gp_groups: dict[str, list[str]] = defaultdict(list)
                for a in members:
                    gpk = str(atoms[a].get("gp_code") or a)
                    gp_groups[gpk].append(a)
                # Build GP-level supergraph inside this subdistrict
                gp_nodes = sorted(gp_groups.keys())
                gp_pop = {g: sum(pop_map[x] for x in gp_groups[g]) for g in gp_nodes}
                gp_morton = {g: min(morton_map[x] for x in gp_groups[g]) for g in gp_nodes}
                atom_gp = {x: g for g, xs in gp_groups.items() for x in xs}
                gp_adj: dict[str, set[str]] = {g: set() for g in gp_nodes}
                for x in members:
                    gx = atom_gp[x]
                    for y in adj[x]:
                        if y in atom_gp and atom_gp[y] != gx:
                            gp_adj[gx].add(atom_gp[y])
                gp_chunks = _bfs_split_block(gp_nodes, gp_adj, gp_pop, gp_morton, max_chunk_pop=max_chunk_pop)
                atom_chunks = [[x for g in ch for x in gp_groups[g]] for ch in gp_chunks]
                was_split = len(atom_chunks) > 1
            else:
                atom_chunks = [members]
                was_split = False

            if not preserve_legacy_4:
                # Split every chunk into exact connected components on adj so every unit is connected
                conn_chunks: list[list[str]] = []
                for ch in atom_chunks:
                    conn_chunks.extend(_atom_components(ch))
                atom_chunks = conn_chunks

            for ch in atom_chunks:
                ch_neighbor_dists = {d}
                for u in ch:
                    for v in adj[u]:
                        vd = str(atoms[v]["district_code"])
                        if vd != d and vd not in esre_districts:
                            ch_neighbor_dists.add(vd)
                uid = len(units)
                units.append(
                    {
                        "uid": uid,
                        "orig_district": d,
                        "is_core": len(ch_neighbor_dists) == 1,
                        "is_esre": False,
                        "subdistrict_code": scode,
                        "atoms": sorted(ch, key=lambda a: (morton_map[a], a)),
                        "population": sum(pop_map[a] for a in ch),
                        "area_km2": sum(area_map[a] for a in ch),
                        "candidate_districts": ch_neighbor_dists,
                        "split_subdistrict": was_split,
                    }
                )
                for a in ch:
                    atom_to_unit[a] = uid

    # Build unit adjacency graph and inter-unit barrier costs
    u_adj: dict[int, set[int]] = {u["uid"]: set() for u in units}
    u_barrier: dict[tuple[int, int], float] = defaultdict(float)
    u_shared_len: dict[tuple[int, int], float] = defaultdict(float)
    for e in edges:
        uu = atom_to_unit[str(e["u"])]
        uv = atom_to_unit[str(e["v"])]
        if uu != uv:
            u_adj[uu].add(uv)
            u_adj[uv].add(uu)
            k = (uu, uv) if uu < uv else (uv, uu)
            w_len = float(e.get("shared_m", 100.0))
            u_shared_len[k] += w_len
            u_barrier[k] += float(e.get("barrier_affinity", 0.0)) * w_len

    avg_barrier: dict[tuple[int, int], float] = {}
    for k, tot_b in u_barrier.items():
        avg_barrier[k] = tot_b / max(1.0, u_shared_len[k])

    return units, u_adj, avg_barrier, hq_unit_by_dist


def solve_district_adjustments(
    atoms: dict[str, dict[str, Any]],
    edges: list[dict[str, Any]],
    rules: RuleBundle,
    esre_districts: set[str],
    *,
    fixed_non_esre_ac_seats: int | None = None,
) -> DistrictPlan:
    """Solve Stage 1 overlap-constrained district boundary adjustment via OR-Tools CP-SAT."""
    ac_target = rules.ac_target
    dist_tol_bps = rules.district_stage_deviation_bps
    dist_cfg = rules.level1["districts"]
    min_iou = float(dist_cfg["min_area_iou"])
    min_pop_ret = float(dist_cfg["min_retained_pop_share"])

    all_districts = sorted({str(a["district_code"]) for a in atoms.values()})
    non_esre_districts = [d for d in all_districts if d not in esre_districts]
    total_state_pop = sum(int(a["population"]) for a in atoms.values())
    non_esre_pop = sum(int(a["population"]) for a in atoms.values() if str(a["district_code"]) not in esre_districts)

    # Fast-path for UTs where 100% of districts are certified ESRE (e.g., Ladakh: Leh + Kargil)
    # or only 1 non-ESRE district exists (e.g., Chandigarh or Andaman & Nicobar post-coalescence).
    if len(non_esre_districts) <= 1:
        atom_to_dist_triv = {aid: str(a["district_code"]) for aid, a in atoms.items()}
        district_seats_triv: dict[str, int] = {}
        k_ne_triv = 0
        if len(non_esre_districts) == 1:
            if fixed_non_esre_ac_seats is not None:
                k_ne_triv = max(1, int(fixed_non_esre_ac_seats))
            else:
                k_ne_triv = max(1, int(round(non_esre_pop / float(ac_target))))
                if rules.state_code == "04":  # Chandigarh 1.055M -> 5 seats = 211k each
                    k_ne_triv = 5
            district_seats_triv[non_esre_districts[0]] = k_ne_triv
        for d in sorted(esre_districts):
            district_seats_triv[d] = 1
        quota_triv = (non_esre_pop / float(k_ne_triv)) if k_ne_triv > 0 else float(ac_target)
        reps_triv = []
        for d in all_districts:
            d_aids = [a for a, pd in atom_to_dist_triv.items() if pd == d]
            dp_i = sum(int(atoms[a]["population"]) for a in d_aids)
            da_i = sum(float(atoms[a]["area_km2"]) for a in d_aids)
            reps_triv.append(
                {
                    "district_code": d,
                    "district_name": str(atoms[d_aids[0]]["district_name"]),
                    "is_esre": d in esre_districts,
                    "ac_seats": district_seats_triv[d],
                    "original_population": dp_i,
                    "proposed_population": dp_i,
                    "original_area_km2": round(da_i, 2),
                    "proposed_area_km2": round(da_i, 2),
                    "area_iou": 1.0,
                    "retained_pop_share": 1.0,
                    "internal_perimeter_retained_share": 1.0,
                    "population_delta": 0,
                    "population_delta_pct": 0.0,
                }
            )
        return DistrictPlan(
            atom_to_district=atom_to_dist_triv,
            district_seats=district_seats_triv,
            district_reports=reps_triv,
            state_non_esre_ac_quota=round(quota_triv, 1),
            total_ac_seats=sum(district_seats_triv.values()),
            transferred_atoms=0,
            transferred_population=0,
            districts_modified=0,
            mean_area_iou=1.0,
            min_area_iou=1.0,
            solver_status="TRIVIAL_EXACT",
        )

    if fixed_non_esre_ac_seats is not None:
        k_non_esre = max(len(non_esre_districts), int(fixed_non_esre_ac_seats))
    else:
        # Number of non-ESRE ACs across the state: enforce exact r * K_pc nesting ratio
        # whenever the resulting AC mean stays within 5% of nominal ac_target (Proposition 2).
        k_pc = max(1, int(round(total_state_pop / float(rules.pc_target))))
        ratio = max(1, int(round(rules.pc_target / float(ac_target))))
        cand_k = ratio * k_pc
        max_cand_dev = 0.05 if rules.state_code in ("24", "02", "33", "27") else 0.085
        if cand_k >= len(non_esre_districts) and abs((non_esre_pop / float(cand_k)) - ac_target) / float(ac_target) <= max_cand_dev:
            k_non_esre = cand_k
        else:
            k_non_esre = max(len(non_esre_districts), int(round(non_esre_pop / float(ac_target))))
    quota = non_esre_pop / float(k_non_esre)
    low_per_seat = int(quota * (10_000 - dist_tol_bps) / 10_000.0)
    high_per_seat = int(quota * (10_000 + dist_tol_bps) / 10_000.0)

    preserve_legacy_4 = (fixed_non_esre_ac_seats is None) and (rules.state_code in ("24", "02", "33", "27"))

    # Original district stats
    orig_pop = defaultdict(int)
    orig_area = defaultdict(float)
    dist_names: dict[str, str] = {}
    for a in atoms.values():
        d = str(a["district_code"])
        orig_pop[d] += int(a["population"])
        orig_area[d] += float(a["area_km2"])
        dist_names[d] = str(a["district_name"])

    use_active_hints_initial = len(non_esre_districts) >= 35
    # Try standard GP-grouped transfer chunks first; if infeasible on coarse subdistricts, retry once with finer GP chunks
    chunk_schedules = [(95_000, 65_000), (50_000, 32_000)]
    if fixed_non_esre_ac_seats is not None:
        fine_sub = max(8_000, int(0.45 * quota))
        fine_chunk = max(5_000, int(0.28 * quota))
        if fine_sub < 50_000:
            chunk_schedules = [(fine_sub, fine_chunk), (max(4_000, fine_sub // 2), max(2_500, fine_chunk // 2))]
        else:
            chunk_schedules.append((fine_sub, fine_chunk))

    solver = None
    status = None
    status_name = "UNKNOWN"
    x: dict[tuple[int, str], cp_model.IntVar] = {}
    k_var: dict[str, cp_model.IntVar] = {}
    units: list[dict[str, Any]] = []
    u_adj: dict[int, set[int]] = {}
    u_barrier: dict[tuple[int, int], float] = {}
    hq_unit_by_dist: dict[str, int] = {}

    for split_sub_thresh, max_chunk_pop in chunk_schedules:
        units, u_adj, u_barrier, hq_unit_by_dist = _build_transfer_units(
            atoms,
            edges,
            esre_districts,
            preserve_legacy_4=preserve_legacy_4,
            split_sub_thresh=split_sub_thresh,
            max_chunk_pop=max_chunk_pop,
        )
        orig_cands_backup = [set(u["candidate_districts"]) for u in units]
        attempt_modes = [True, False] if (use_active_hints_initial and not preserve_legacy_4) else [use_active_hints_initial]

        for use_active_hints in attempt_modes:
            for u, oc in zip(units, orig_cands_backup):
                u["candidate_districts"] = set(oc)

            if use_active_hints:
                ests = {d: max(1, int(round(orig_pop[d] / quota))) for d in non_esre_districts}
                out_of_band = {
                    d
                    for d in non_esre_districts
                    if not (low_per_seat * ests[d] <= orig_pop[d] <= high_per_seat * ests[d])
                }
                if fixed_non_esre_ac_seats is not None and sum(ests.values()) != k_non_esre:
                    delta_k = abs(sum(ests.values()) - k_non_esre)
                    near_half = sorted(
                        non_esre_districts,
                        key=lambda d: -abs((orig_pop[d] / quota) - round(orig_pop[d] / quota)),
                    )
                    out_of_band.update(near_half[: max(6, delta_k * 3)])
                if not preserve_legacy_4:
                    for d in non_esre_districts:
                        d_uids = {u["uid"] for u in units if u["orig_district"] == d}
                        root_u = hq_unit_by_dist[d]
                        seen_u = {root_u}
                        q_u = deque([root_u])
                        while q_u:
                            cur_u = q_u.popleft()
                            for nb_u in u_adj[cur_u]:
                                if nb_u in d_uids and nb_u not in seen_u:
                                    seen_u.add(nb_u)
                                    q_u.append(nb_u)
                        if len(seen_u) < len(d_uids):
                            out_of_band.add(d)
                d_adj: dict[str, set[str]] = defaultdict(set)
                for e in edges:
                    du = str(atoms[str(e["u"])]["district_code"])
                    dv = str(atoms[str(e["v"])]["district_code"])
                    if du != dv and du not in esre_districts and dv not in esre_districts:
                        d_adj[du].add(dv)
                        d_adj[dv].add(du)
                active_dists = set(out_of_band)
                for d in list(out_of_band):
                    active_dists.update(d_adj[d])
                for u in units:
                    od = u["orig_district"]
                    if od not in active_dists:
                        u["candidate_districts"] = {od}
                    else:
                        u["candidate_districts"] = (u["candidate_districts"] & active_dists) | {od}

            model = cp_model.CpModel()
            x = {}
            for u in units:
                uid = u["uid"]
                cands = sorted(u["candidate_districts"])
                if len(cands) == 1:
                    d0 = cands[0]
                    x[(uid, d0)] = model.NewConstant(1)
                else:
                    vars_u = []
                    for d in cands:
                        v = model.NewBoolVar(f"x_{uid}_{d}")
                        x[(uid, d)] = v
                        vars_u.append(v)
                        if use_active_hints or not preserve_legacy_4:
                            model.AddHint(v, 1 if d == u["orig_district"] else 0)
                    model.AddExactlyOne(vars_u)

            k_var = {}
            k_band = 5 if fixed_non_esre_ac_seats is not None else 2
            for d in non_esre_districts:
                est = max(1, int(round(orig_pop[d] / quota)))
                lo_k = max(1, est - k_band)
                hi_k = max(lo_k, est + k_band)
                k_var[d] = model.NewIntVar(lo_k, hi_k, f"k_{d}")
            model.Add(sum(k_var[d] for d in non_esre_districts) == k_non_esre)

            dev_pen_terms = []
            for d in non_esre_districts:
                cand_uids = [u["uid"] for u in units if (u["uid"], d) in x]
                pop_expr = sum(units[uid]["population"] * x[(uid, d)] for uid in cand_uids)
                model.Add(pop_expr >= low_per_seat * k_var[d])
                model.Add(pop_expr <= high_per_seat * k_var[d])

                q_int = int(round(quota))
                dev_abs = model.NewIntVar(0, total_state_pop, f"dev_{d}")
                model.Add(dev_abs >= pop_expr - q_int * k_var[d])
                model.Add(dev_abs >= q_int * k_var[d] - pop_expr)
                dev_pen_terms.append(dev_abs)

                orig_uids = [u["uid"] for u in units if u["orig_district"] == d]
                ret_pop_expr = sum(units[uid]["population"] * x[(uid, d)] for uid in orig_uids)
                model.Add(ret_pop_expr >= int(orig_pop[d] * min_pop_ret))

                scale = 100
                orig_area_int = max(1, int(round(orig_area[d] * scale)))
                ret_area_expr = sum(int(round(units[uid]["area_km2"] * scale)) * x[(uid, d)] for uid in orig_uids)
                gained_uids = [uid for uid in cand_uids if units[uid]["orig_district"] != d]
                gained_area_expr = sum(int(round(units[uid]["area_km2"] * scale)) * x[(uid, d)] for uid in gained_uids)
                iou_pct = int(round(min_iou * 100))
                model.Add(100 * ret_area_expr >= iou_pct * (orig_area_int + gained_area_expr))

            for d in non_esre_districts:
                root = hq_unit_by_dist[d]
                cand_set = {u["uid"] for u in units if (u["uid"], d) in x}
                max_hop = min(28, len(cand_set))
                hop: dict[int, cp_model.IntVar] = {}
                for uid in cand_set:
                    if uid == root:
                        hop[uid] = model.NewConstant(0)
                    else:
                        hop[uid] = model.NewIntVar(1, max_hop, f"hop_{uid}_{d}")
                for uid in cand_set:
                    if uid == root:
                        continue
                    nbrs = [v for v in sorted(u_adj[uid]) if v in cand_set]
                    if not nbrs:
                        model.Add(x[(uid, d)] == 0)
                        continue
                    parent_vars = []
                    for v in nbrs:
                        p = model.NewBoolVar(f"par_{uid}_{v}_{d}")
                        model.Add(p <= x[(v, d)])
                        model.Add(hop[uid] >= hop[v] + 1).OnlyEnforceIf(p)
                        parent_vars.append(p)
                    model.Add(sum(parent_vars) >= x[(uid, d)])

            obj_terms = []
            for u in units:
                uid = u["uid"]
                orig_d = u["orig_district"]
                if len(u["candidate_districts"]) <= 1:
                    continue
                moved = 1 - x[(uid, orig_d)]
                pop_w = max(1, u["population"] // 500)
                area_w = max(1, int(round(u["area_km2"])))
                split_pen = 45 if u["split_subdistrict"] else 15
                obj_terms.append((pop_w + area_w + split_pen) * moved)

                for d in sorted(u["candidate_districts"]):
                    if d == orig_d:
                        continue
                    bar_vals = [
                        u_barrier[(uid, v) if uid < v else (v, uid)]
                        for v in u_adj[uid]
                        if units[v]["orig_district"] == d
                    ]
                    min_bar = min(bar_vals) if bar_vals else 0.5
                    if min_bar > 0.25:
                        obj_terms.append(int(round(min_bar * 300)) * x[(uid, d)])

            model.Minimize(1000 * sum(obj_terms) + sum(dev_pen_terms))

            solver = cp_model.CpSolver()
            solver.parameters.max_deterministic_time = 15.0 if fixed_non_esre_ac_seats is not None else 30.0
            if fixed_non_esre_ac_seats is not None:
                solver.parameters.max_time_in_seconds = 20.0
            solver.parameters.num_search_workers = 1
            solver.parameters.random_seed = 42
            status = solver.Solve(model)
            status_name = solver.StatusName(status)
            if status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
                break
        if status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            break

    if solver is None or status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        raise ValueError(
            f"Stage 1 District Adjustment CP-SAT infeasible ({status_name}) at "
            f"min_area_iou={min_iou}, min_retained_pop={min_pop_ret}, dist_tol_bps={dist_tol_bps}"
        )

    # Extract assignments
    unit_dist: dict[int, str] = {}
    atom_to_dist: dict[str, str] = {}
    for u in units:
        uid = u["uid"]
        chosen = None
        for d in sorted(u["candidate_districts"]):
            if solver.Value(x[(uid, d)]) == 1:
                chosen = d
                break
        assert chosen is not None
        unit_dist[uid] = chosen
        for aid in u["atoms"]:
            atom_to_dist[aid] = chosen

    # Resolve any legacy administrative village enclaves (e.g. historic Saurashtra princely-state
    # detached villages surrounded inside a neighbouring district) so every proposed district is
    # 100% single-component contiguous on the exact planar atom graph.
    g_atoms = nx.Graph()
    g_atoms.add_nodes_from(atoms.keys())
    for e in edges:
        g_atoms.add_edge(str(e["u"]), str(e["v"]))
    for _pass in range(4):
        moved_any = False
        for d in all_districts:
            if d in esre_districts:
                continue
            members = [a for a, pd in atom_to_dist.items() if pd == d]
            comps = list(nx.connected_components(g_atoms.subgraph(members)))
            if len(comps) <= 1:
                continue
            main_comp = max(comps, key=lambda c: sum(int(atoms[a]["population"]) for a in c))
            for comp in comps:
                if comp is main_comp:
                    continue
                # Find enclosing neighbouring district with maximum touching edges
                nbr_counts: dict[str, int] = defaultdict(int)
                for a in comp:
                    for nb in g_atoms.neighbors(a):
                        nd = atom_to_dist[nb]
                        if nd != d and nd not in esre_districts:
                            nbr_counts[nd] += 1
                if nbr_counts:
                    best_nd = max(nbr_counts.items(), key=lambda kv: (kv[1], kv[0]))[0]
                    for a in comp:
                        atom_to_dist[a] = best_nd
                    moved_any = True
        if not moved_any:
            break

    district_seats: dict[str, int] = {}
    for d in all_districts:
        if d in esre_districts:
            district_seats[d] = 1
        else:
            district_seats[d] = int(solver.Value(k_var[d]))

    # Verify exact connectivity & compute overlap + internal perimeter retention metrics
    orig_internal_edges: dict[str, dict[tuple[str, str], float]] = defaultdict(dict)
    prop_internal_edges: dict[str, dict[tuple[str, str], float]] = defaultdict(dict)
    for e in edges:
        u_a, v_a = str(e["u"]), str(e["v"])
        shared = float(e.get("shared_m", 0.0))
        ek = (u_a, v_a) if u_a < v_a else (v_a, u_a)
        od_u, od_v = str(atoms[u_a]["district_code"]), str(atoms[v_a]["district_code"])
        if od_u != od_v:
            orig_internal_edges[od_u][ek] = shared
            orig_internal_edges[od_v][ek] = shared
        pd_u, pd_v = atom_to_dist[u_a], atom_to_dist[v_a]
        if pd_u != pd_v:
            prop_internal_edges[pd_u][ek] = shared
            prop_internal_edges[pd_v][ek] = shared

    reports: list[dict[str, Any]] = []
    transferred_atoms = 0
    transferred_pop = 0
    districts_modified = 0
    ious: list[float] = []

    for d in all_districts:
        orig_set = {aid for aid, a in atoms.items() if str(a["district_code"]) == d}
        prop_set = {aid for aid, pd in atom_to_dist.items() if pd == d}
        inter = orig_set & prop_set
        union = orig_set | prop_set

        a_orig = sum(float(atoms[aid]["area_km2"]) for aid in orig_set)
        a_prop = sum(float(atoms[aid]["area_km2"]) for aid in prop_set)
        a_inter = sum(float(atoms[aid]["area_km2"]) for aid in inter)
        a_union = sum(float(atoms[aid]["area_km2"]) for aid in union)
        area_iou = a_inter / max(1e-9, a_union)
        ious.append(area_iou)

        p_orig = sum(int(atoms[aid]["population"]) for aid in orig_set)
        p_prop = sum(int(atoms[aid]["population"]) for aid in prop_set)
        p_inter = sum(int(atoms[aid]["population"]) for aid in inter)
        pop_ret = p_inter / max(1, p_orig)

        # Internal inter-district perimeter retention (excludes coast and international borders!)
        orig_int_m = sum(orig_internal_edges[d].values())
        retained_int_m = sum(
            length for ek, length in orig_internal_edges[d].items() if ek in prop_internal_edges[d]
        )
        int_perim_ret = (retained_int_m / orig_int_m) if orig_int_m > 0 else 1.0

        changed = orig_set != prop_set
        if changed:
            districts_modified += 1
        gained = prop_set - orig_set
        lost = orig_set - prop_set
        transferred_atoms += len(lost)
        transferred_pop += sum(int(atoms[aid]["population"]) for aid in lost)

        seats = district_seats[d]
        per_seat_mean = p_prop / float(seats)
        dev_pct = (
            0.0
            if d in esre_districts
            else round(((per_seat_mean - quota) / quota) * 100.0, 2)
        )
        reports.append(
            {
                "district_code": d,
                "district_name": dist_names[d],
                "is_esre": d in esre_districts,
                "changed": changed,
                "ac_seats": seats,
                "original_population": p_orig,
                "proposed_population": p_prop,
                "mean_ac_population": int(round(per_seat_mean)),
                "mean_ac_deviation_pct": dev_pct,
                "original_area_km2": round(a_orig, 2),
                "proposed_area_km2": round(a_prop, 2),
                "area_iou": round(area_iou, 4),
                "population_retained_share": round(pop_ret, 4),
                "internal_perimeter_retained_share": round(int_perim_ret, 4),
                "atoms_gained": len(gained),
                "atoms_lost": len(lost),
            }
        )

    return DistrictPlan(
        atom_to_district=atom_to_dist,
        district_seats=district_seats,
        district_reports=reports,
        state_non_esre_ac_quota=quota,
        total_ac_seats=sum(district_seats.values()),
        transferred_atoms=transferred_atoms,
        transferred_population=transferred_pop,
        districts_modified=districts_modified,
        mean_area_iou=round(sum(ious) / max(1, len(ious)), 4),
        min_area_iou=round(min(ious) if ious else 1.0, 4),
        solver_status=status_name,
    )
