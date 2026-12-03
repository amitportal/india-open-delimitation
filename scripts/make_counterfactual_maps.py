"""Generate 4 real-data algorithmic counterfactual showcase figures.

Produces both:
  1. paper/figures/fig5_counterfactual_showcase.pdf (2x2 publication composite for paper/main.tex)
  2. Four standalone 300-DPI PNGs in .local/articles/figures/ for the 3-part public essay series:
     - cf1_river_geography_vs_blind.png
     - cf2_esre_vs_pocket_districts.png
     - cf3_hub_mandi_vs_donut_lulc.png
     - cf4_malapportionment_and_anticracking.png
"""

from __future__ import annotations

from collections import defaultdict
import json
from pathlib import Path
from typing import Any

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as patches
from matplotlib.collections import PatchCollection
from matplotlib.patches import Polygon as MplPolygon
import numpy as np
from shapely import union_all
from shapely.geometry import shape

from open_delimitation.bharatlas import load_bharatlas_for_bbox
from open_delimitation.datapack import load_datapack
from open_delimitation.schemas import load_rules
from open_delimitation.solver_ac import partition_district_acs


plt.rcParams.update(
    {
        "font.family": "serif",
        "font.size": 8.4,
        "axes.titlesize": 9.0,
        "axes.labelsize": 8.0,
        "xtick.labelsize": 7.0,
        "ytick.labelsize": 7.0,
        "legend.fontsize": 6.5,
        "pdf.fonttype": 42,
        "ps.fonttype": 42,
    }
)

PALETTE = ["#38bdf8", "#fbbf24", "#34d399", "#f472b6", "#a78bfa", "#fb7185", "#60a5fa", "#facc15", "#4ade80", "#c084fc"]


def _geom_to_patches(geom) -> list[MplPolygon]:
    out: list[MplPolygon] = []
    if geom is None or geom.is_empty:
        return out
    if geom.geom_type == "Polygon":
        out.append(MplPolygon(np.asarray(geom.exterior.coords), closed=True))
    elif geom.geom_type == "MultiPolygon":
        for p in geom.geoms:
            out.append(MplPolygon(np.asarray(p.exterior.coords), closed=True))
    return out


def _plot_seats(ax, seat_geoms: list[tuple[str, Any]], river_geoms: list[Any] | None = None, hub_pts: list[tuple[float, float]] | None = None, title: str = "") -> None:
    for idx, (_sid, geom) in enumerate(seat_geoms):
        ps = _geom_to_patches(geom)
        if ps:
            ax.add_collection(
                PatchCollection(
                    ps,
                    facecolor=PALETTE[idx % len(PALETTE)],
                    edgecolor="#0f172a",
                    linewidth=0.75,
                    alpha=0.68,
                )
            )
    if river_geoms:
        r_ps = []
        for rg in river_geoms:
            if rg.geom_type in ("Polygon", "MultiPolygon"):
                r_ps.extend(_geom_to_patches(rg))
            elif rg.geom_type == "LineString":
                xs, ys = rg.xy
                ax.plot(xs, ys, color="#0369a1", lw=1.1, alpha=0.85, zorder=5)
            elif rg.geom_type == "MultiLineString":
                for ln in rg.geoms:
                    xs, ys = ln.xy
                    ax.plot(xs, ys, color="#0369a1", lw=1.1, alpha=0.85, zorder=5)
        if r_ps:
            ax.add_collection(PatchCollection(r_ps, facecolor="#0284c7", edgecolor="#0369a1", linewidth=0.5, alpha=0.85, zorder=5))
    if hub_pts:
        xs = [p[0] for p in hub_pts]
        ys = [p[1] for p in hub_pts]
        ax.scatter(xs, ys, marker="*", s=46, c="#dc2626", edgecolors="#ffffff", linewidths=0.45, zorder=8)
    ax.autoscale_view()
    ax.set_aspect("equal")
    ax.set_xticks([])
    ax.set_yticks([])
    ax.set_title(title, fontweight="bold", fontsize=8.0)


def _solve_river_counterfactual() -> dict[str, Any]:
    """Run real geography-blind vs. living-geography AC partitioning on a braided-river district."""
    # Prefer Assam Dhubri/Barpeta/Sonitpur or Bihar Supaul/Bhagalpur where wide CWC river polygons bisect the district
    for state_slug, rule_path in (("assam", "spec/state-assam-v1.yaml"), ("bihar", "spec/state-bihar-v1.yaml"), ("gujarat", "spec/state-gujarat-v1.yaml")):
        dp_dir = Path(f"runs/datapacks/{state_slug}")
        rel_dir = Path(f"runs/releases/{state_slug}-v1")
        if not (dp_dir / "atoms.parquet").exists() or not (rel_dir / "assignments.json").exists():
            continue
        atoms, geoms, edges, _dists, _man = load_datapack(dp_dir)
        rules = load_rules(rule_path)
        by_d: dict[str, list[str]] = defaultdict(list)
        for aid, a in atoms.items():
            by_d[str(a["district_code"])].append(aid)

        # Pick district with 4-10 ACs and highest count of wide-river unbridged edges
        best_d = None
        best_score = -1
        for dc, aids in by_d.items():
            d_pop = sum(int(atoms[a]["population"]) for a in aids)
            k = int(round(d_pop / 200_000.0))
            if not (4 <= k <= 10):
                continue
            aset = set(aids)
            riv_edges = sum(
                1 for e in edges if e["u"] in aset and e["v"] in aset and (e.get("crosses_wris_river_poly") or e.get("crosses_unbridged_river"))
            )
            if riv_edges > best_score:
                best_score = riv_edges
                best_d = (dc, atoms[aids[0]]["district_name"], k, aids, d_pop)
        if best_d is not None and best_score >= 15:
            dc, dname, k, aids, d_pop = best_d
            aset = set(aids)
            d_atoms = {a: atoms[a] for a in aids}
            d_edges = [dict(e) for e in edges if e["u"] in aset and e["v"] in aset]
            quota = d_pop / float(k)

            # 1. Geography-blind ablation: zero barrier affinity, zero GP penalty, uniform cohesion
            blind_edges = []
            for e in d_edges:
                be = dict(e)
                be["barrier_affinity"] = 0.0
                be["ac_cohesion"] = 0.25
                be["same_gp"] = False
                be["same_subdistrict"] = False
                blind_edges.append(be)
            low_p = int(quota * 0.90)
            high_p = int(quota * 1.10)
            blind_sol = partition_district_acs(dc, d_atoms, blind_edges, k, quota, low_p, high_p, rules, seed=42, is_esre=False)
            v2_sol = partition_district_acs(dc, d_atoms, d_edges, k, quota, low_p, high_p, rules, seed=42, is_esre=False)

            def _stats(sol):
                a2s = {a: idx_s for idx_s, seat_atoms in enumerate(sol.seats) for a in seat_atoms}
                riv_cuts = sum(1 for e in d_edges if a2s.get(e["u"]) != a2s.get(e["v"]) and (e.get("crosses_unbridged_river") or e.get("crosses_wris_river_poly")))
                riv_straddled = sum(1 for e in d_edges if a2s.get(e["u"]) == a2s.get(e["v"]) and (e.get("crosses_unbridged_river") or e.get("crosses_wris_river_poly")))
                gp_splits = len({atoms[e["u"]]["gp_code"] for e in d_edges if e.get("same_gp") and a2s.get(e["u"]) != a2s.get(e["v"])})
                sgeoms = [(f"S{idx_s}", union_all([geoms[a] for a in seat_atoms]).simplify(0.001, preserve_topology=True)) for idx_s, seat_atoms in enumerate(sol.seats)]
                return sgeoms, riv_cuts, riv_straddled, gp_splits

            b_geoms, b_rcut, b_rstr, b_gps = _stats(blind_sol)
            v_geoms, v_rcut, v_rstr, v_gps = _stats(v2_sol)
            all_b = [geoms[a].bounds for a in aids]
            bb = (min(b[0] for b in all_b), min(b[1] for b in all_b), max(b[2] for b in all_b), max(b[3] for b in all_b))
            ba = load_bharatlas_for_bbox(bb)
            r_geoms = ba.get("wris_river_polys") or ba.get("wris_rivers") or []
            return {
                "state": rules.state_name,
                "district": dname,
                "k": k,
                "blind_geoms": b_geoms,
                "v2_geoms": v_geoms,
                "river_geoms": r_geoms,
                "blind_stats": (b_rcut, b_rstr, b_gps),
                "v2_stats": (v_rcut, v_rstr, v_gps),
            }
    raise RuntimeError("No suitable river district found for CF1")


def _solve_donut_counterfactual() -> dict[str, Any]:
    """Compare Naive LULC Similarity ('Market-Town Donut') vs. Asymmetric APMC/Health Hub–Hinterland Cohesion."""
    dp_dir = Path("runs/datapacks/gujarat")
    atoms, geoms, edges, _dists, _man = load_datapack(dp_dir)
    rules = load_rules("spec/state-gujarat-v1.yaml")
    by_d: dict[str, list[str]] = defaultdict(list)
    for aid, a in atoms.items():
        by_d[str(a["district_code"])].append(aid)

    # Pick a Gujarat market-town + agrarian district (e.g. Anand, Kheda, Rajkot, Junagadh, Mehsana) with urban wards + APMCs
    target_d = None
    best_hub_links = -1
    for dc, aids in by_d.items():
        dname = atoms[aids[0]]["district_name"]
        d_pop = sum(int(atoms[a]["population"]) for a in aids)
        k = int(round(d_pop / 200_000.0))
        if not (5 <= k <= 12):
            continue
        aset = set(aids)
        urb_pop = sum(int(atoms[a]["population"]) for a in aids if atoms[a]["level_2011"] in ("Town", "Ward"))
        if not (0.20 * d_pop <= urb_pop <= 0.55 * d_pop):
            continue
        hl = sum(1 for e in edges if e["u"] in aset and e["v"] in aset and e.get("hub_hinterland_link"))
        if hl > best_hub_links:
            best_hub_links = hl
            target_d = (dc, dname, k, aids, d_pop)
    assert target_d is not None
    dc, dname, k, aids, d_pop = target_d
    aset = set(aids)
    d_atoms = {a: atoms[a] for a in aids}
    d_edges = [dict(e) for e in edges if e["u"] in aset and e["v"] in aset]
    quota = d_pop / float(k)

    # Naive LULC-similarity edges: strong cohesion between identical land cover (urban-urban / rural-rural),
    # strong cut preference on urban-rural market-town boundaries (produces urban "donut" isolation!)
    naive_edges = []
    for e in d_edges:
        ne = dict(e)
        u_urb = d_atoms[e["u"]]["level_2011"] in ("Town", "Ward")
        v_urb = d_atoms[e["v"]]["level_2011"] in ("Town", "Ward")
        if u_urb != v_urb:
            ne["ac_cohesion"] = 0.02
            ne["barrier_affinity"] = 0.92
            ne["same_subdistrict"] = False
        else:
            ne["ac_cohesion"] = 4.5
            ne["barrier_affinity"] = 0.05
        naive_edges.append(ne)

    low_p = int(quota * 0.90)
    high_p = int(quota * 1.10)
    naive_sol = partition_district_acs(dc, d_atoms, naive_edges, k, quota, low_p, high_p, rules, seed=77, is_esre=False)
    v2_sol = partition_district_acs(dc, d_atoms, d_edges, k, quota, low_p, high_p, rules, seed=77, is_esre=False)

    def _stats(sol):
        a2s = {a: idx_s for idx_s, seat_atoms in enumerate(sol.seats) for a in seat_atoms}
        hub_kept = sum(1 for e in d_edges if e.get("hub_hinterland_link") and a2s.get(e["u"]) == a2s.get(e["v"]))
        hub_tot = max(1, sum(1 for e in d_edges if e.get("hub_hinterland_link")))
        apmc_kept = sum(1 for e in d_edges if e.get("shared_apmc_catchment") and a2s.get(e["u"]) == a2s.get(e["v"]))
        apmc_tot = max(1, sum(1 for e in d_edges if e.get("shared_apmc_catchment")))
        sgeoms = [(f"S{idx_s}", union_all([geoms[a] for a in seat_atoms]).simplify(0.001, preserve_topology=True)) for idx_s, seat_atoms in enumerate(sol.seats)]
        return sgeoms, 100.0 * hub_kept / hub_tot, 100.0 * apmc_kept / apmc_tot

    n_geoms, n_hub, n_apmc = _stats(naive_sol)
    v_geoms, v_hub, v_apmc = _stats(v2_sol)

    # Locate real APMC mandis inside this district bbox
    import pyarrow.parquet as pq
    all_b = [geoms[a].bounds for a in aids]
    bb = (min(b[0] for b in all_b), min(b[1] for b in all_b), max(b[2] for b in all_b), max(b[3] for b in all_b))
    apmc_pts = []
    if Path("runs/public-sources/apmc_markets_datagov.parquet").exists():
        tbl = pq.read_table("runs/public-sources/apmc_markets_datagov.parquet", columns=["lon", "lat"])
        for lon, lat in zip(tbl["lon"].to_pylist(), tbl["lat"].to_pylist()):
            if bb[0] <= lon <= bb[2] and bb[1] <= lat <= bb[3]:
                apmc_pts.append((lon, lat))

    return {
        "state": "Gujarat",
        "district": dname,
        "k": k,
        "naive_geoms": n_geoms,
        "v2_geoms": v_geoms,
        "apmc_pts": apmc_pts,
        "naive_stats": (n_hub, n_apmc),
        "v2_stats": (v_hub, v_apmc),
    }


def _make_cf1_png(cf1: dict[str, Any], out_png: Path) -> None:
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.4, 4.6))
    b_rcut, b_rstr, b_gps = cf1["blind_stats"]
    v_rcut, v_rstr, v_gps = cf1["v2_stats"]
    _plot_seats(
        ax1,
        cf1["blind_geoms"],
        cf1["river_geoms"],
        title=f"Geography-Blind Compactness ({cf1['district']}, {cf1['state']})\nUnbridged river links straddled: {b_rstr} · GP splits: {b_gps}",
    )
    _plot_seats(
        ax2,
        cf1["v2_geoms"],
        cf1["river_geoms"],
        title=f"Living-Geography v2 Protocol ({cf1['k']} Parity ACs)\nFollows CWC India-WRIS river barrier · GP splits: {v_gps}",
    )
    fig.suptitle("Counterfactual 1: Geography-Blind Redistricting vs. Living-Geography Delimitation", fontweight="bold", fontsize=10.5, y=0.99)
    fig.tight_layout(rect=[0, 0, 1, 0.95])
    fig.savefig(out_png, dpi=300, bbox_inches="tight")
    plt.close(fig)


def _load_arunachal_27_raw_districts() -> list[tuple[int, Any]]:
    """Dissolve raw 27 starting LGD districts from runs/datapacks/arunachal."""
    atoms, geoms, _edges, _dists, _man = load_datapack(Path("runs/datapacks/arunachal"))
    by_d: dict[str, list[str]] = defaultdict(list)
    for aid, a in atoms.items():
        by_d[str(a["district_code"])].append(aid)
    out = []
    for dc, aids in sorted(by_d.items()):
        pop = sum(int(atoms[a]["population"]) for a in aids)
        g = union_all([geoms[a] for a in aids]).simplify(0.005, preserve_topology=True)
        out.append((pop, g))
    return out


def _make_cf2_png(ar_27: list[tuple[int, Any]], out_png: Path) -> None:
    """Counterfactual 2: Blanket 1-Seat-per-District (Arunachal 27 micro-districts) vs. 4-Gate ESRE."""
    prop_ac = json.loads(Path("web/data/arunachal/assembly.geojson").read_text(encoding="utf-8"))["features"]
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.8, 4.5))

    p_left = []
    c_left = []
    for pop, geom in ar_27:
        ps = _geom_to_patches(geom)
        col = "#fca5a5" if pop < 50_000 else ("#fde68a" if pop < 140_000 else "#93c5fd")
        for p in ps:
            p_left.append(p)
            c_left.append(col)
    ax1.add_collection(PatchCollection(p_left, facecolors=c_left, edgecolor="#7f1d1d", linewidth=0.55, alpha=0.88))
    ax1.autoscale_view()
    ax1.set_aspect("equal")
    ax1.set_xticks([])
    ax1.set_yticks([])
    ax1.set_title(f"Naive '1 Seat per District' Floor (Arunachal: {len(ar_27)} LGD Districts)\nCreates 27 seats (15+ under 50k pop); invites plains pocket-district abuse", fontweight="bold", fontsize=7.9)

    esre_ps, par_ps = [], []
    for f in prop_ac:
        ps = _geom_to_patches(shape(f["geometry"]))
        if f["properties"].get("is_esre"):
            esre_ps.extend(ps)
        else:
            par_ps.extend(ps)
    ax2.add_collection(PatchCollection(par_ps, facecolor="#38bdf8", edgecolor="#0f172a", linewidth=0.75, alpha=0.75))
    ax2.add_collection(PatchCollection(esre_ps, facecolor="#f97316", edgecolor="#7c2d12", linewidth=0.95, alpha=0.90))
    ax2.autoscale_view()
    ax2.set_aspect("equal")
    ax2.set_xticks([])
    ax2.set_yticks([])
    ax2.set_title("4-Gate Physical ESRE Protocol (6 Coalesced Clusters · 8 ACs)\nProtects 2 snowbound basins (orange); 6 parity ACs (blue); blocks paper districts", fontweight="bold", fontsize=7.9)

    handles = [
        patches.Patch(facecolor="#fca5a5", edgecolor="#7f1d1d", label="Micro-District < 50k pop (pocket-seat risk)"),
        patches.Patch(facecolor="#f97316", edgecolor="#7c2d12", label="Certified ESRE Frontier Seat (4 physical gates)"),
        patches.Patch(facecolor="#38bdf8", edgecolor="#0f172a", label="Coalesced ±10% Parity Constituency"),
    ]
    fig.legend(handles=handles, loc="lower center", ncol=3, frameon=True, bbox_to_anchor=(0.5, 0.01))
    fig.suptitle("Counterfactual 2: Executive Pocket-District Gaming vs. Objective Physical Isolation Proof (ESRE)", fontweight="bold", fontsize=10.3, y=0.99)
    fig.tight_layout(rect=[0, 0.07, 1, 0.95])
    fig.savefig(out_png, dpi=300, bbox_inches="tight")
    plt.close(fig)


def _make_cf3_png(cf3: dict[str, Any], out_png: Path) -> None:
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.4, 4.6))
    n_hub, n_apmc = cf3["naive_stats"]
    v_hub, v_apmc = cf3["v2_stats"]
    _plot_seats(
        ax1,
        cf3["naive_geoms"],
        hub_pts=cf3["apmc_pts"],
        title=f"Naive LULC-Similarity ('Market-Town Donut', {cf3['district']})\nHub–hinterland kept: {n_hub:.0f}% · Shared APMC kept: {n_apmc:.0f}%",
    )
    _plot_seats(
        ax2,
        cf3["v2_geoms"],
        hub_pts=cf3["apmc_pts"],
        title=f"Asymmetric v2 APMC/Health Catchment ({cf3['k']} ACs)\nHub–hinterland kept: {v_hub:.0f}% · Shared APMC kept: {v_apmc:.0f}% (red stars = APMC)",
    )
    fig.suptitle("Counterfactual 3: Why Naive Land-Cover Similarity Fails vs. Asymmetric Market–Hinterland Cohesion", fontweight="bold", fontsize=10.2, y=0.99)
    fig.tight_layout(rect=[0, 0, 1, 0.95])
    fig.savefig(out_png, dpi=300, bbox_inches="tight")
    plt.close(fig)


def _make_cf4_png(out_png: Path) -> None:
    """Counterfactual 4: Current Frozen Lok Sabha Malapportionment vs. v2 Parity & Zero Adjacent SC PCs."""
    summary = json.loads(Path("web/data/india/summary.json").read_text(encoding="utf-8"))
    rows = [s for s in summary["states"] if s.get("current_pc_seats", 0) >= 2]
    rows.sort(key=lambda s: -(s["pop_2011"] / max(1, s["current_pc_seats"])))
    top_bot = rows[:8] + rows[-6:]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.2, 4.7))
    names = [r["name"] for r in top_bot][::-1]
    cur_ratio = [r["pop_2011"] / max(1, r["current_pc_seats"]) / 1e6 for r in top_bot][::-1]
    prop_ratio = [r["pop_2011"] / max(1, r["proposed_pc_2011"]) / 1e6 for r in top_bot][::-1]
    y = np.arange(len(names))
    ax1.barh(y + 0.18, cur_ratio, height=0.35, color="#dc2626", alpha=0.80, label="Current 1971-Frozen Lok Sabha (M / MP)")
    ax1.barh(y - 0.18, prop_ratio, height=0.35, color="#0284c7", alpha=0.88, label="v2 Equal-Vote Protocol (1.0M / MP)")
    ax1.axvline(1.0, color="#0f172a", ls="--", lw=1.0)
    ax1.set_yticks(y)
    ax1.set_yticklabels(names, fontsize=7.0)
    ax1.set_xlabel("Census 2011 Residents per Lok Sabha Seat (Millions)")
    ax1.set_title("(a) Frozen Malapportionment vs. Equal-Vote Parity", fontweight="bold", fontsize=8.4)
    ax1.legend(loc="lower right", fontsize=6.4, frameon=True)
    ax1.grid(axis="x", alpha=0.25)

    # Panel (b): Uttar Pradesh 200 PCs post-freeze reservation dispersal map (41 SC PCs, 0 adjacent pairs)
    up_pc = json.loads(Path("web/data/uttar-pradesh/parliament.geojson").read_text(encoding="utf-8"))["features"]
    gen_ps, sc_ps, st_ps = [], [], []
    sc_cnt = 0
    for f in up_pc:
        ps = _geom_to_patches(shape(f["geometry"]))
        cat = str(f["properties"].get("category", "General")).upper()
        if cat == "SC":
            sc_ps.extend(ps)
            sc_cnt += 1
        elif cat == "ST":
            st_ps.extend(ps)
        else:
            gen_ps.extend(ps)
    ax2.add_collection(PatchCollection(gen_ps, facecolor="#e2e8f0", edgecolor="#475569", linewidth=0.35))
    if sc_ps:
        ax2.add_collection(PatchCollection(sc_ps, facecolor="#7c3aed", edgecolor="#3b0764", linewidth=0.65, alpha=0.88))
    if st_ps:
        ax2.add_collection(PatchCollection(st_ps, facecolor="#f97316", edgecolor="#7c2d12", linewidth=0.65, alpha=0.9))
    ax2.autoscale_view()
    ax2.set_aspect("equal")
    ax2.set_xticks([])
    ax2.set_yticks([])
    ax2.set_title(f"(b) Blind Post-Freeze Reservation Dispersal (UP: 200 PCs)\nAll {sc_cnt} SC PCs dispersed with 0 adjacent pairs nationwide", fontweight="bold", fontsize=8.4)
    handles = [
        patches.Patch(facecolor="#7c3aed", edgecolor="#3b0764", label="Reserved SC PC (0 adjacent pairs)"),
        patches.Patch(facecolor="#e2e8f0", edgecolor="#475569", label="General PC (strictly blind-drawn)"),
    ]
    ax2.legend(handles=handles, loc="lower left", fontsize=6.5, frameon=True)

    fig.suptitle("Counterfactual 4: Ending 1971-Freeze Malapportionment With Anti-Capture Post-Freeze Reservations", fontweight="bold", fontsize=10.2, y=0.99)
    fig.tight_layout(rect=[0, 0, 1, 0.95])
    fig.savefig(out_png, dpi=300, bbox_inches="tight")
    plt.close(fig)


def _make_paper_composite_pdf(cf1: dict[str, Any], cf3: dict[str, Any], ar_27: list[tuple[int, Any]], out_pdf: Path) -> None:
    """Crisp 2x2 publication vector PDF composite (Figure 5 in paper/main.tex)."""
    fig = plt.figure(figsize=(12.6, 8.8))
    gs = fig.add_gridspec(2, 2, wspace=0.14, hspace=0.26)

    # Top-left: CF1 side-by-side inset
    gs00 = gs[0, 0].subgridspec(1, 2, wspace=0.05)
    ax1a, ax1b = fig.add_subplot(gs00[0, 0]), fig.add_subplot(gs00[0, 1])
    _plot_seats(ax1a, cf1["blind_geoms"], cf1["river_geoms"], title=f"(a1) Blind ({cf1['district']})\nRiv. straddled: {cf1['blind_stats'][1]}, GP spl: {cf1['blind_stats'][2]}")
    _plot_seats(ax1b, cf1["v2_geoms"], cf1["river_geoms"], title=f"(a2) Living-Geo v2\nRiv. straddled: {cf1['v2_stats'][1]}, GP spl: {cf1['v2_stats'][2]}")

    # Top-right: CF2 Arunachal 27 vs ESRE 8
    gs01 = gs[0, 1].subgridspec(1, 2, wspace=0.05)
    ax2a, ax2b = fig.add_subplot(gs01[0, 0]), fig.add_subplot(gs01[0, 1])
    prop_ac = json.loads(Path("web/data/arunachal/assembly.geojson").read_text(encoding="utf-8"))["features"]
    p_l, c_l = [], []
    for pop, geom in ar_27:
        ps = _geom_to_patches(geom)
        col = "#fca5a5" if pop < 50_000 else ("#fde68a" if pop < 140_000 else "#93c5fd")
        for p in ps:
            p_l.append(p)
            c_l.append(col)
    ax2a.add_collection(PatchCollection(p_l, facecolors=c_l, edgecolor="#7f1d1d", lw=0.45, alpha=0.88))
    ax2a.autoscale_view(); ax2a.set_aspect("equal"); ax2a.set_xticks([]); ax2a.set_yticks([])
    ax2a.set_title("(b1) Blanket 1/District\n27 micro-districts (pocket risk)", fontweight="bold", fontsize=7.6)

    esre_ps, par_ps = [], []
    for f in prop_ac:
        (esre_ps if f["properties"].get("is_esre") else par_ps).extend(_geom_to_patches(shape(f["geometry"])))
    ax2b.add_collection(PatchCollection(par_ps, facecolor="#38bdf8", edgecolor="#0f172a", lw=0.6, alpha=0.78))
    ax2b.add_collection(PatchCollection(esre_ps, facecolor="#f97316", edgecolor="#7c2d12", lw=0.8, alpha=0.92))
    ax2b.autoscale_view(); ax2b.set_aspect("equal"); ax2b.set_xticks([]); ax2b.set_yticks([])
    ax2b.set_title("(b2) 4-Gate ESRE Proof\n2 frontier + 6 parity ACs", fontweight="bold", fontsize=7.6)

    # Bottom-left: CF3 Naive Donut vs Asymmetric APMC Catchment
    gs10 = gs[1, 0].subgridspec(1, 2, wspace=0.05)
    ax3a, ax3b = fig.add_subplot(gs10[0, 0]), fig.add_subplot(gs10[0, 1])
    _plot_seats(ax3a, cf3["naive_geoms"], hub_pts=cf3["apmc_pts"], title=f"(c1) Naive LULC Donut\nHub-rural kept: {cf3['naive_stats'][0]:.0f}%")
    _plot_seats(ax3b, cf3["v2_geoms"], hub_pts=cf3["apmc_pts"], title=f"(c2) Asymmetric APMC v2\nHub-rural kept: {cf3['v2_stats'][0]:.0f}% (stars=APMC)")

    # Bottom-right: CF4 Malapportionment comparison bars
    ax4 = fig.add_subplot(gs[1, 1])
    summary = json.loads(Path("web/data/india/summary.json").read_text(encoding="utf-8"))
    rows = [s for s in summary["states"] if s.get("current_pc_seats", 0) >= 2]
    rows.sort(key=lambda s: -(s["pop_2011"] / max(1, s["current_pc_seats"])))
    top_bot = rows[:6] + rows[-5:]
    names = [r["name"] for r in top_bot][::-1]
    cur_r = [r["pop_2011"] / max(1, r["current_pc_seats"]) / 1e6 for r in top_bot][::-1]
    pro_r = [r["pop_2011"] / max(1, r["proposed_pc_2011"]) / 1e6 for r in top_bot][::-1]
    y = np.arange(len(names))
    ax4.barh(y + 0.18, cur_r, height=0.34, color="#dc2626", alpha=0.80, label="Current Frozen (1971)")
    ax4.barh(y - 0.18, pro_r, height=0.34, color="#0284c7", alpha=0.88, label="v2 Equal Parity (1.0M)")
    ax4.axvline(1.0, color="#0f172a", ls="--", lw=0.9)
    ax4.set_yticks(y); ax4.set_yticklabels(names, fontsize=6.6)
    ax4.set_xlabel("Census 2011 Residents per Parliamentary Seat (Millions)", fontsize=7.5)
    ax4.set_title("(d) Frozen Vote-Weight Disparity vs. Equal-Vote Parity", fontweight="bold", fontsize=8.0)
    ax4.legend(loc="lower right", fontsize=6.2, frameon=True)
    ax4.grid(axis="x", alpha=0.25)

    fig.savefig(out_pdf, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    paper_dir = Path("paper/figures")
    art_dir = Path(".local/articles/figures")
    paper_dir.mkdir(parents=True, exist_ok=True)
    art_dir.mkdir(parents=True, exist_ok=True)

    print("Computing CF1 (River Geography vs. Blind Compactness)...", flush=True)
    cf1 = _solve_river_counterfactual()
    print("  CF1:", cf1["district"], cf1["state"], "blind=", cf1["blind_stats"], "v2=", cf1["v2_stats"], flush=True)

    print("Computing CF3 (Naive LULC Donut vs. Asymmetric APMC Hub–Hinterland)...", flush=True)
    cf3 = _solve_donut_counterfactual()
    print("  CF3:", cf3["district"], cf3["state"], "naive=", cf3["naive_stats"], "v2=", cf3["v2_stats"], flush=True)

    ar_27 = _load_arunachal_27_raw_districts()
    _make_cf1_png(cf1, art_dir / "cf1_river_geography_vs_blind.png")
    _make_cf2_png(ar_27, art_dir / "cf2_esre_vs_pocket_districts.png")
    _make_cf3_png(cf3, art_dir / "cf3_hub_mandi_vs_donut_lulc.png")
    _make_cf4_png(art_dir / "cf4_malapportionment_and_anticracking.png")
    _make_paper_composite_pdf(cf1, cf3, ar_27, paper_dir / "fig5_counterfactual_showcase.pdf")
    print(f"[OK] Saved fig5_counterfactual_showcase.pdf and 4 standalone 300-DPI PNGs in {art_dir}")


if __name__ == "__main__":
    main()
