"""Generate publication-grade 9-state vector PDF figures directly from verified deterministic releases.

Covers Maharashtra (112.37M), Tamil Nadu (72.15M), Rajasthan (68.55M), Gujarat (60.44M),
Assam (31.21M), Himachal Pradesh (6.86M), Tripura (3.67M), Meghalaya (2.97M), and
Arunachal Pradesh (1.38M): total 359.60M Census 2011 residents (~29.7% of India) across
243 starting LGD districts, 1,799 ACs, and 359 PCs.
"""

from __future__ import annotations

import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as patches
from matplotlib.collections import PatchCollection
from matplotlib.patches import Polygon as MplPolygon
import numpy as np
from shapely.geometry import shape


plt.rcParams.update(
    {
        "font.family": "serif",
        "font.size": 9,
        "axes.titlesize": 9.6,
        "axes.labelsize": 8.6,
        "xtick.labelsize": 7.6,
        "ytick.labelsize": 7.6,
        "legend.fontsize": 6.8,
        "pdf.fonttype": 42,
        "ps.fonttype": 42,
    }
)


def _geom_to_patches(geom) -> list[MplPolygon]:
    out: list[MplPolygon] = []
    if geom.geom_type == "Polygon":
        out.append(MplPolygon(np.asarray(geom.exterior.coords), closed=True))
    elif geom.geom_type == "MultiPolygon":
        for p in geom.geoms:
            out.append(MplPolygon(np.asarray(p.exterior.coords), closed=True))
    return out


def make_fig1_architecture(out_path: Path) -> None:
    """Fig 1: 3-Level Constitutional Rulebook, 6-Vector Anti-Abuse Firewall, TESSERA v2.1 EO Stack & 4-Stage Pipeline."""
    fig, ax = plt.subplots(figsize=(10.5, 4.6))
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 48)
    ax.axis("off")

    def box_draw(x, y, w, h, title, body, fc, ec, title_color="#0f172a"):
        rect = patches.FancyBboxPatch(
            (x, y), w, h, boxstyle="round,pad=0.6,rounding_size=1.2", facecolor=fc, edgecolor=ec, linewidth=1.3
        )
        ax.add_patch(rect)
        ax.text(x + w / 2, y + h - 2.3, title, ha="center", va="top", fontsize=8.5, fontweight="bold", color=title_color)
        ax.text(x + w / 2, y + h - 5.2, body, ha="center", va="top", fontsize=7.2, color="#1e293b", linespacing=1.32)

    box_draw(1.5, 33, 27, 12.5, "Level 1: All-India Rules", "Population-parity lower houses\n(200k AC / 1M PC, ±10%)\nESRE sparse-region gate\nOverlap-bounded LGD districts", "#e0f2fe", "#0284c7")
    box_draw(1.5, 18.5, 27, 11.5, "Level 2: Nested State Profile", "Uniform eco-geographic rules:\nThar desert, Brahmaputra, Ghats,\nHimalayan passes, 7th-Sched weights", "#eef2ff", "#4f46e5")
    box_draw(1.5, 4, 27, 11.5, "Level 3: Local Fact Docket", "Typed physical facts ONLY\n(bridges, ferries, closures, canals)\nIdempotent anti-astroturfing", "#fff7ed", "#ea580c")

    box_draw(33, 24.5, 29, 21, "Data + 2027 TESSERA v2.1 Stack", "Current LGD borders + Census PCA\nOSM roads, bridges, rivers, passes\nGatiShakti protected cores\n2027 EO: TESSERA v2.1 (CC0-1.0)\npixel-wise 10m S1+S2 Matryoshka\n(AlphaEarth closed weights excluded)", "#f0fdf4", "#16a34a")
    box_draw(33, 4, 29, 17, "6-Vector Anti-Abuse Firewall", "1. Zero manual line-editing API\n2. Electoral/party/booth fields blocked\n3. SC/ST blind until post-freeze\n4. Morton EPSG:7755 tie-breaking\n5. ESRE blocks pocket-district abuse\n6. Deduplicated Level-3 fact patches", "#fef2f2", "#dc2626", "#991b1b")

    box_draw(67, 34, 31.5, 11.5, "Stage 0–1: ESRE & District MIP", "Coalesce <25k pockets + ESRE gate\nCP-SAT overlap MIP (IoU ≥ 0.55)\nHQ anchors + r·K_PC integer seats", "#f8fafc", "#334155")
    box_draw(67, 19.5, 31.5, 11.5, "Stage 2–3: AC & PC Solvers", "GP-coarsened spanning-tree + KL/Tabu\nNested PCs (7th Sched cohesion)\nDeterministic Toponymic Naming", "#f8fafc", "#334155")
    box_draw(67, 4, 31.5, 12.5, "Stage 4: Post-Freeze & Live Web", "Dispersed SC/ST + 1/3 Women rotation\nReCom neutral ensemble + ΔJ cards\nLive Browser Simulator + Shapefiles", "#fefce8", "#ca8a04")

    arrow_kw = dict(arrowstyle="-|>,head_length=0.5,head_width=0.3", color="#475569", lw=1.2)
    for y in (39, 24, 9.5):
        ax.annotate("", xy=(32.8, y if y > 20 else 12), xytext=(28.8, y), arrowprops=arrow_kw)
    ax.annotate("", xy=(47.5, 21.4), xytext=(47.5, 24.2), arrowprops=arrow_kw)
    ax.annotate("", xy=(66.7, 39.5), xytext=(62.3, 35.0), arrowprops=arrow_kw)
    ax.annotate("", xy=(66.7, 25.0), xytext=(62.3, 14.0), arrowprops=arrow_kw)
    ax.annotate("", xy=(82.7, 31.3), xytext=(82.7, 33.8), arrowprops=arrow_kw)
    ax.annotate("", xy=(82.7, 16.8), xytext=(82.7, 19.3), arrowprops=arrow_kw)

    fig.tight_layout(pad=0.3)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def make_fig2_nine_state_maps(out_path: Path) -> None:
    """Fig 2: 6-Panel Regional Showcase covering all 9 Solved States (MH, TN, RJ, GJ, HP, and 4-State North-East Cluster)."""
    single_specs = [
        ("maharashtra", "(a) Maharashtra — 560 ACs, 112 PCs (112.4M)"),
        ("tamilnadu", "(b) Tamil Nadu — 360 ACs, 72 PCs (72.1M)"),
        ("rajasthan", "(c) Rajasthan — 345 ACs, 69 PCs (68.5M)"),
        ("gujarat", "(d) Gujarat — 300 ACs, 60 PCs (60.4M)"),
        ("himachal", "(e) Himachal — 35+1 ESRE AC, 7 PCs (6.86M)"),
    ]
    ne_keys = ["assam", "arunachal", "meghalaya", "tripura"]

    fig, axes = plt.subplots(2, 3, figsize=(12.8, 8.1))
    axes_flat = axes.ravel()
    last_coll = None

    def draw_state_keys(ax, keys: list[str], title: str):
        nonlocal last_coll
        plist, vals, esre_patches, pc_patches = [], [], [], []
        for key in keys:
            wdir = Path("web/data") / key
            ac_fc = json.loads((wdir / "assembly.geojson").read_text(encoding="utf-8"))
            pc_fc = json.loads((wdir / "parliament.geojson").read_text(encoding="utf-8"))
            ctx_fc = json.loads((wdir / "context_layers.geojson").read_text(encoding="utf-8"))
            for f in ac_fc["features"]:
                ps = _geom_to_patches(shape(f["geometry"]))
                if f["properties"].get("is_esre"):
                    esre_patches.extend(ps)
                else:
                    plist.extend(ps)
                    vals.extend([float(f["properties"]["deviation_pct"])] * len(ps))
            for f in pc_fc["features"]:
                pc_patches.extend(_geom_to_patches(shape(f["geometry"])))
            for cf in ctx_fc["features"]:
                if cf["properties"].get("layer") == "major_river":
                    g = shape(cf["geometry"])
                    if g.geom_type == "LineString":
                        xs, ys = g.xy
                        ax.plot(xs, ys, color="#0284c7", lw=0.3, alpha=0.5)

        ac_coll = PatchCollection(plist, cmap="RdBu_r", edgecolor="#475569", linewidth=0.16)
        ac_coll.set_array(np.array(vals))
        ac_coll.set_clim(-10, 10)
        ax.add_collection(ac_coll)
        last_coll = ac_coll
        if esre_patches:
            ax.add_collection(PatchCollection(esre_patches, facecolor="#f97316", edgecolor="#7c2d12", linewidth=0.7))
        ax.add_collection(PatchCollection(pc_patches, facecolor="none", edgecolor="#0f172a", linewidth=0.58))
        ax.autoscale_view()
        ax.set_aspect("equal")
        ax.set_title(title, fontweight="bold", fontsize=8.8)
        ax.set_xticks([])
        ax.set_yticks([])

    for ax, (key, title) in zip(axes_flat[:5], single_specs):
        draw_state_keys(ax, [key], title)
    draw_state_keys(axes_flat[5], ne_keys, "(f) North-East (AS+AR+ML+TR) — 198 ACs, 39 PCs (39.2M)")

    fig.subplots_adjust(right=0.92, wspace=0.06, hspace=0.12)
    cax = fig.add_axes([0.935, 0.17, 0.016, 0.66])
    cbar = fig.colorbar(last_coll, cax=cax)
    cbar.set_label("Non-ESRE AC Population Deviation from State Mean (%)", fontsize=8.5)

    handles = [
        patches.Patch(facecolor="none", edgecolor="#0f172a", lw=1.2, label="Nested Parliamentary (PC) Border"),
        patches.Patch(facecolor="#f97316", edgecolor="#7c2d12", lw=0.8, label="Certified ESRE Sparse Seats (Lahaul-Spiti, Tawang, Upper Siang–Dibang)"),
    ]
    fig.legend(handles=handles, loc="lower center", ncol=2, frameon=True, bbox_to_anchor=(0.48, 0.01))
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def make_fig3_parity_and_overlap(out_path: Path) -> None:
    """Fig 3: Population Parity across 1,799 ACs & 359 PCs + District Area IoU across 9 States."""
    states = [
        ("maharashtra", "Maharashtra (36)", "#dc2626", "o"),
        ("tamilnadu", "Tamil Nadu (38)", "#ea580c", "^"),
        ("rajasthan", "Rajasthan (41)", "#d97706", "v"),
        ("gujarat", "Gujarat (34)", "#16a34a", "s"),
        ("assam", "Assam (35)", "#0284c7", "P"),
        ("himachal", "Himachal (12)", "#4f46e5", "D"),
        ("tripura", "Tripura (8)", "#7c3aed", "*"),
        ("meghalaya", "Meghalaya (7 cl.)", "#0d9488", "X"),
        ("arunachal", "Arunachal (6 cl.)", "#be185d", "p"),
    ]
    all_ac_devs, all_pc_devs = [], []
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.2, 4.3))

    for key, label, col, mk in states:
        rdir = Path("runs/releases") / f"{key}-v1"
        ac_f = json.loads((rdir / "assembly.geojson").read_text(encoding="utf-8"))["features"]
        pc_f = json.loads((rdir / "parliament.geojson").read_text(encoding="utf-8"))["features"]
        dr = json.loads((rdir / "district_report.json").read_text(encoding="utf-8"))["districts"]
        all_ac_devs.extend(float(f["properties"]["deviation_pct"]) for f in ac_f if not f["properties"].get("is_esre"))
        all_pc_devs.extend(float(f["properties"]["deviation_pct"]) for f in pc_f)

        ious = sorted(float(d["area_iou"]) * 100.0 for d in dr)
        ax2.plot(
            np.linspace(0, 100, len(ious)),
            ious,
            marker=mk,
            ms=2.8,
            lw=1.45,
            color=col,
            label=f"{label}, μ={np.mean(ious):.1f}%",
        )

    bins = np.linspace(-10.5, 10.5, 22)
    ax1.hist(all_ac_devs, bins=bins, alpha=0.68, color="#0284c7", edgecolor="#0f172a", label=f"All Non-ESRE ACs (n={len(all_ac_devs):,d})")
    ax1.hist(all_pc_devs, bins=bins, alpha=0.82, color="#ea580c", edgecolor="#0f172a", label=f"All Nested PCs (n={len(all_pc_devs):,d})")
    ax1.axvline(-10, color="#dc2626", ls="--", lw=1.2, label="Constitutional ±10% bound")
    ax1.axvline(10, color="#dc2626", ls="--", lw=1.2)
    ax1.set_title("(a) 9-State Population Deviation from State Mean", fontweight="bold")
    ax1.set_xlabel("Deviation from State Mean (%)")
    ax1.set_ylabel("Constituency Count")
    ax1.legend(loc="upper right", frameon=True)
    ax1.grid(axis="y", alpha=0.3)

    ax2.axhline(55.0, color="#dc2626", ls="--", lw=1.2, label="Level-1 Min IoU Floor (55%)")
    ax2.set_ylim(48, 103)
    ax2.set_title("(b) District Geographic Overlap Across 9 States (243 Starting LGD)", fontweight="bold")
    ax2.set_xlabel("District Rank Percentile (%)")
    ax2.set_ylabel("Area Intersection-over-Union (%)")
    ax2.legend(loc="lower right", frameon=True, ncol=2, fontsize=6.1)
    ax2.grid(alpha=0.3)

    fig.tight_layout(pad=0.9)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def make_fig4_esre_and_ensemble(out_path: Path) -> None:
    """Fig 4: ESRE Phase Space across ALL 9 States + ReCom Neutrality Audit."""
    st_meta = [
        ("maharashtra", "Maharashtra", "#dc2626"),
        ("tamilnadu", "Tamil Nadu", "#f59e0b"),
        ("rajasthan", "Rajasthan", "#d97706"),
        ("gujarat", "Gujarat", "#0284c7"),
        ("assam", "Assam", "#0ea5e9"),
        ("himachal", "Himachal", "#4f46e5"),
        ("tripura", "Tripura", "#7c3aed"),
        ("meghalaya", "Meghalaya", "#0d9488"),
        ("arunachal", "Arunachal", "#be185d"),
    ]
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.2, 4.3))

    ax1.axvspan(0.8, 25.0, ymin=0.28, ymax=1.0, color="#ffedd5", alpha=0.65, label="ESRE Sparsity × Reachability Zone")
    ax1.axvline(25.0, color="#ea580c", ls="--", lw=1.1)
    ax1.axhline(180.0, color="#ea580c", ls="--", lw=1.1)

    total_units = 0
    for key, label, col in st_meta:
        rows = json.loads((Path("runs/releases") / f"{key}-v1" / "esre_audit.json").read_text(encoding="utf-8"))
        total_units += len(rows)
        xs_std, ys_std = [], []
        for r in rows:
            x = max(0.9, float(r["density_per_km2"]))
            y = float(r["worst_season_travel_minutes"])
            if r["certified"]:
                ax1.scatter([x], [y], s=135, c="#ea580c", edgecolors="#0f172a", zorder=6, marker="*")
                short = "Lahaul & Spiti" if "Lahul" in r["region_name"] or "Lahaul" in r["region_name"] else (
                    "Tawang (AR)" if "Tawang" in r["region_name"] else "Upper Siang–Dibang (AR)"
                )
                dy = 22 if "Tawang" in short else (-36 if "Lahaul" in short else -42)
                ax1.annotate(
                    f"{short}\n(CERTIFIED ESRE)",
                    xy=(x, y), xytext=(x * 1.45, y + dy),
                    fontsize=6.7, fontweight="bold", color="#9a3412",
                    arrowprops=dict(arrowstyle="->", color="#9a3412", lw=0.8),
                )
            else:
                xs_std.append(x)
                ys_std.append(y)
                if r["region_name"] in ("Jaisalmer", "Kinnaur", "Kachchh", "Majuli", "Dima Hasao"):
                    ax1.annotate(r["region_name"], xy=(x, y), xytext=(x * 1.12, y + 12), fontsize=6.4, color="#1e293b")
        ax1.scatter(xs_std, ys_std, s=22, c=col, alpha=0.72, edgecolors="#0f172a", linewidths=0.3, label=label)

    ax1.set_xscale("log")
    ax1.set_xlim(0.9, 45000)
    ax1.set_ylim(0, 640)
    ax1.set_title(f"(a) ESRE Phase Space Across 9 States ({total_units} Evaluated Basins)", fontweight="bold")
    ax1.set_xlabel("Population Density (persons / km², log scale)")
    ax1.set_ylabel("Worst-Season Travel Time to External Hub (min)")
    ax1.legend(loc="upper right", frameon=True, ncol=2, fontsize=6.0)
    ax1.grid(alpha=0.25)

    # Panel (b): Grouped ReCom Z-scores across all 8 multi-PC states (Arunachal has 1 PC -> exact neutral)
    multi_pc = [m for m in st_meta if m[0] != "arunachal"]
    metric_keys = [
        ("district_splits", "PC District\nSplits"),
        ("retained_seventh_schedule_cohesion", "7th-Schedule\nCohesion"),
        ("high_st_opportunity_pcs", "High-ST PC\nNeutrality"),
    ]
    y_base = np.arange(len(metric_keys))
    bar_h = 0.095
    ax2.axvspan(-2.5, 2.5, color="#dcfce7", alpha=0.55, label="Demographic Neutrality (|z| ≤ 2.5)")
    ax2.axvline(0.0, color="#334155", lw=0.9)

    for s_idx, (key, label, col) in enumerate(multi_pc):
        ens = json.loads((Path("runs/releases") / f"{key}-v1" / "ensemble_audit.json").read_text(encoding="utf-8"))
        zs = [float(ens["metrics"][mk]["z_score"]) for mk, _ in metric_keys]
        offsets = y_base + (s_idx - (len(multi_pc) - 1) / 2.0) * bar_h
        ax2.barh(offsets, zs, height=bar_h, color=col, edgecolor="#0f172a", linewidth=0.3, label=label)

    ax2.set_yticks(y_base)
    ax2.set_yticklabels([lbl for _, lbl in metric_keys])
    ax2.set_xlim(-4.8, 4.8)
    ax2.set_title("(b) ReCom Neutral Ensemble Audit Across Multi-PC States", fontweight="bold")
    ax2.set_xlabel("Standardized Deviation vs. Neutral Ensemble (z-score)")
    ax2.legend(loc="lower right", frameon=True, ncol=2, fontsize=5.9)
    ax2.grid(axis="x", alpha=0.25)

    fig.tight_layout(pad=0.9)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    out_dir = Path("paper/figures")
    out_dir.mkdir(parents=True, exist_ok=True)
    make_fig1_architecture(out_dir / "fig1_architecture.pdf")
    make_fig2_nine_state_maps(out_dir / "fig2_four_state_maps.pdf")
    make_fig3_parity_and_overlap(out_dir / "fig3_parity_and_overlap.pdf")
    make_fig4_esre_and_ensemble(out_dir / "fig4_esre_and_ensemble.pdf")
    print("Generated all 4 9-state vector PDF figures in", out_dir)


if __name__ == "__main__":
    main()
