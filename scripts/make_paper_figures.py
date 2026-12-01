"""Generate publication-grade 4-state vector PDF figures directly from verified deterministic releases.

Covers Maharashtra (112.37M), Tamil Nadu (72.15M), Gujarat (60.44M), and Himachal Pradesh (6.86M):
total 251.82M Census 2011 residents across 120 current LGD districts, 1,256 ACs, and 251 PCs.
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
        "axes.titlesize": 9.8,
        "axes.labelsize": 8.8,
        "xtick.labelsize": 7.8,
        "ytick.labelsize": 7.8,
        "legend.fontsize": 7.4,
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
    box_draw(1.5, 18.5, 27, 11.5, "Level 2: Nested State Profile", "Uniform eco-geographic rules:\nGulfs/rivers, Ghats, winter passes,\ncanal/pastoral/7th-Sched weights", "#eef2ff", "#4f46e5")
    box_draw(1.5, 4, 27, 11.5, "Level 3: Local Fact Docket", "Typed physical facts ONLY\n(bridges, closures, catchments)\nIdempotent anti-astroturfing", "#fff7ed", "#ea580c")

    box_draw(33, 24.5, 29, 21, "Data + 2027 TESSERA v2.1 Stack", "Current LGD borders + Census PCA\nOSM roads, bridges, rivers, passes\nGatiShakti protected cores\n2027 EO: TESSERA v2.1 (CC0-1.0)\npixel-wise 10m S1+S2 Matryoshka\n(AlphaEarth closed weights excluded)", "#f0fdf4", "#16a34a")
    box_draw(33, 4, 29, 17, "6-Vector Anti-Abuse Firewall", "1. Zero manual line-editing API\n2. Electoral/party/booth fields blocked\n3. SC/ST blind until post-freeze\n4. Morton EPSG:7755 tie-breaking\n5. ESRE blocks pocket-district abuse\n6. Deduplicated Level-3 fact patches", "#fef2f2", "#dc2626", "#991b1b")

    box_draw(67, 34, 31.5, 11.5, "Stage 0–1: ESRE & District MIP", "Certify isolated basins (Lahaul-Spiti)\nCP-SAT overlap MIP (IoU ≥ 0.55)\nHQ anchors + r·K_PC integer seats", "#f8fafc", "#334155")
    box_draw(67, 19.5, 31.5, 11.5, "Stage 2–3: AC & PC Solvers", "GP-coarsened spanning-tree + KL/Tabu\nNested PCs (7th Sched cohesion)\nDeterministic Toponymic Naming", "#f8fafc", "#334155")
    box_draw(67, 4, 31.5, 12.5, "Stage 4: Post-Freeze & Public Audit", "Dispersed SC/ST + 1/3 Women rotation\nReCom neutral ensemble audit\nΔJ Boundary Cards + Shapefile Export", "#fefce8", "#ca8a04")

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


def make_fig2_four_state_maps(out_path: Path) -> None:
    """Fig 2: 4-State Cartographic Showcase (Maharashtra, Tamil Nadu, Gujarat, Himachal Pradesh)."""
    specs = [
        ("maharashtra", "(a) Maharashtra — 560 ACs & 112 PCs (112.4M)"),
        ("tamilnadu", "(b) Tamil Nadu — 360 ACs & 72 PCs (72.1M)"),
        ("gujarat", "(c) Gujarat — 300 ACs & 60 PCs (60.4M)"),
        ("himachal", "(d) Himachal Pradesh — 35 Parity + 1 ESRE AC (6.86M)"),
    ]
    fig, axes = plt.subplots(2, 2, figsize=(11.2, 9.4))
    axes_flat = axes.ravel()

    last_coll = None
    for ax, (key, title) in zip(axes_flat, specs):
        wdir = Path("web/data") / key
        ac_fc = json.loads((wdir / "assembly.geojson").read_text(encoding="utf-8"))
        pc_fc = json.loads((wdir / "parliament.geojson").read_text(encoding="utf-8"))
        ctx_fc = json.loads((wdir / "context_layers.geojson").read_text(encoding="utf-8"))

        plist, vals, esre_patches = [], [], []
        for f in ac_fc["features"]:
            g = shape(f["geometry"])
            ps = _geom_to_patches(g)
            if f["properties"].get("is_esre"):
                esre_patches.extend(ps)
            else:
                plist.extend(ps)
                vals.extend([float(f["properties"]["deviation_pct"])] * len(ps))

        ac_coll = PatchCollection(plist, cmap="RdBu_r", edgecolor="#475569", linewidth=0.18)
        ac_coll.set_array(np.array(vals))
        ac_coll.set_clim(-10, 10)
        ax.add_collection(ac_coll)
        last_coll = ac_coll

        if esre_patches:
            es_coll = PatchCollection(esre_patches, facecolor="#f97316", edgecolor="#7c2d12", linewidth=0.8)
            ax.add_collection(es_coll)

        # Overlay bold PC boundaries
        pc_patches = []
        for f in pc_fc["features"]:
            pc_patches.extend(_geom_to_patches(shape(f["geometry"])))
        pc_coll = PatchCollection(pc_patches, facecolor="none", edgecolor="#0f172a", linewidth=0.65)
        ax.add_collection(pc_coll)

        # Overlay major rivers gently
        for cf in ctx_fc["features"]:
            if cf["properties"].get("layer") == "major_river":
                g = shape(cf["geometry"])
                if g.geom_type == "LineString":
                    xs, ys = g.xy
                    ax.plot(xs, ys, color="#0284c7", lw=0.35, alpha=0.55)

        ax.autoscale_view()
        ax.set_aspect("equal")
        ax.set_title(title, fontweight="bold")
        ax.set_xticks([])
        ax.set_yticks([])

    fig.subplots_adjust(right=0.91, wspace=0.06, hspace=0.12)
    cax = fig.add_axes([0.93, 0.18, 0.018, 0.64])
    cbar = fig.colorbar(last_coll, cax=cax)
    cbar.set_label("Non-ESRE AC Population Deviation from State Mean (%)", fontsize=8.5)

    # Legend note for orange ESRE + black PC borders
    handles = [
        patches.Patch(facecolor="none", edgecolor="#0f172a", lw=1.2, label="Nested Parliamentary (PC) Border"),
        patches.Patch(facecolor="#f97316", edgecolor="#7c2d12", lw=0.8, label="Certified ESRE Sparse Seat (Lahaul & Spiti)"),
    ]
    fig.legend(handles=handles, loc="lower center", ncol=2, frameon=True, bbox_to_anchor=(0.48, 0.01))
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def make_fig3_parity_and_overlap(out_path: Path) -> None:
    """Fig 3: Population Parity across 1,256 ACs & 251 PCs + District Area IoU across 120 LGD Districts."""
    states = [
        ("maharashtra", "Maharashtra (36 dists)", "#dc2626", "o"),
        ("tamilnadu", "Tamil Nadu (38 dists)", "#ea580c", "^"),
        ("gujarat", "Gujarat (34 dists)", "#16a34a", "s"),
        ("himachal", "Himachal (12 dists)", "#4f46e5", "D"),
    ]
    all_ac_devs, all_pc_devs = [], []
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.8, 4.1))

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
            ms=3.2,
            lw=1.7,
            color=col,
            label=f"{label}, mean {np.mean(ious):.1f}%",
        )

    bins = np.linspace(-10.5, 10.5, 22)
    ax1.hist(all_ac_devs, bins=bins, alpha=0.68, color="#0284c7", edgecolor="#0f172a", label=f"All Non-ESRE ACs (n={len(all_ac_devs)})")
    ax1.hist(all_pc_devs, bins=bins, alpha=0.82, color="#ea580c", edgecolor="#0f172a", label=f"All Nested PCs (n={len(all_pc_devs)})")
    ax1.axvline(-10, color="#dc2626", ls="--", lw=1.2, label="Constitutional ±10% bound")
    ax1.axvline(10, color="#dc2626", ls="--", lw=1.2)
    ax1.set_title("(a) 4-State Population Deviation from State Mean", fontweight="bold")
    ax1.set_xlabel("Deviation from State Mean (%)")
    ax1.set_ylabel("Constituency Count")
    ax1.legend(loc="upper right", frameon=True)
    ax1.grid(axis="y", alpha=0.3)

    ax2.axhline(55.0, color="#dc2626", ls="--", lw=1.2, label="Level-1 Min IoU Floor (55%)")
    ax2.set_ylim(48, 103)
    ax2.set_title("(b) District Geographic Overlap Across 120 LGD Districts", fontweight="bold")
    ax2.set_xlabel("District Rank Percentile (%)")
    ax2.set_ylabel("Area Intersection-over-Union (%)")
    ax2.legend(loc="lower right", frameon=True)
    ax2.grid(alpha=0.3)

    fig.tight_layout(pad=0.9)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def make_fig4_esre_and_ensemble(out_path: Path) -> None:
    """Fig 4: ESRE Phase Space across ALL 120 Districts (MH+TN+GJ+HP) + 4-State ReCom Neutrality Audit."""
    st_meta = [
        ("maharashtra", "Maharashtra", "#dc2626"),
        ("tamilnadu", "Tamil Nadu", "#f59e0b"),
        ("gujarat", "Gujarat", "#0284c7"),
        ("himachal", "Himachal", "#4f46e5"),
    ]
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.8, 4.2))

    ax1.axvspan(1.0, 25.0, ymin=0.28, ymax=1.0, color="#ffedd5", alpha=0.65, label="ESRE Sparsity × Reachability Zone")
    ax1.axvline(25.0, color="#ea580c", ls="--", lw=1.1)
    ax1.axhline(180.0, color="#ea580c", ls="--", lw=1.1)

    total_dists = 0
    for key, label, col in st_meta:
        rows = json.loads((Path("runs/releases") / f"{key}-v1" / "esre_audit.json").read_text(encoding="utf-8"))
        total_dists += len(rows)
        xs_std, ys_std = [], []
        for r in rows:
            x = max(1.2, float(r["density_per_km2"]))
            y = float(r["worst_season_travel_minutes"])
            if r["certified"]:
                ax1.scatter([x], [y], s=130, c="#ea580c", edgecolors="#0f172a", zorder=6, marker="*")
                ax1.annotate(
                    f"{r['region_name']}\n(31.6k, CERTIFIED ESRE)",
                    xy=(x, y), xytext=(x * 1.7, y - 40),
                    fontsize=7.4, fontweight="bold", color="#9a3412",
                    arrowprops=dict(arrowstyle="->", color="#9a3412", lw=0.9),
                )
            else:
                xs_std.append(x)
                ys_std.append(y)
                if r["region_name"] in ("Kinnaur", "Kachchh", "Gadchiroli", "The Nilgiris"):
                    ax1.annotate(r["region_name"], xy=(x, y), xytext=(x * 1.12, y + 14), fontsize=6.8, color="#1e293b")
        ax1.scatter(xs_std, ys_std, s=26, c=col, alpha=0.72, edgecolors="#0f172a", linewidths=0.35, label=label)

    ax1.set_xscale("log")
    ax1.set_xlim(1.2, 45000)
    ax1.set_ylim(0, 640)
    ax1.set_title(f"(a) ESRE Phase Space Across All {total_dists} LGD Districts", fontweight="bold")
    ax1.set_xlabel("Population Density (persons / km², log scale)")
    ax1.set_ylabel("Worst-Season Travel Time to External Hub (min)")
    ax1.legend(loc="upper right", frameon=True, fontsize=6.8)
    ax1.grid(alpha=0.25)

    # Panel (b): Grouped ReCom Z-scores across all 4 states (District Splits, 7th-Sched Cohesion, High-ST Neutrality)
    metric_keys = [
        ("district_splits", "PC District\nSplits"),
        ("retained_seventh_schedule_cohesion", "7th-Schedule\nCohesion"),
        ("high_st_opportunity_pcs", "High-ST PC\nNeutrality"),
    ]
    y_base = np.arange(len(metric_keys))
    bar_h = 0.18
    ax2.axvspan(-2.5, 2.5, color="#dcfce7", alpha=0.55, label="Demographic Neutrality (|z| ≤ 2.5)")
    ax2.axvline(0.0, color="#334155", lw=0.9)

    for s_idx, (key, label, col) in enumerate(st_meta):
        ens = json.loads((Path("runs/releases") / f"{key}-v1" / "ensemble_audit.json").read_text(encoding="utf-8"))
        zs = [float(ens["metrics"][mk]["z_score"]) for mk, _ in metric_keys]
        offsets = y_base + (s_idx - 1.5) * bar_h
        ax2.barh(offsets, zs, height=bar_h, color=col, edgecolor="#0f172a", linewidth=0.4, label=label)

    ax2.set_yticks(y_base)
    ax2.set_yticklabels([lbl for _, lbl in metric_keys])
    ax2.set_xlim(-4.5, 4.5)
    ax2.set_title("(b) 4-State ReCom Neutral Ensemble Audit (250 steps/state)", fontweight="bold")
    ax2.set_xlabel("Standardized Deviation vs. Neutral Ensemble (z-score)")
    ax2.legend(loc="lower right", frameon=True, fontsize=6.8)
    ax2.grid(axis="x", alpha=0.25)

    fig.tight_layout(pad=0.9)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    out_dir = Path("paper/figures")
    out_dir.mkdir(parents=True, exist_ok=True)
    make_fig1_architecture(out_dir / "fig1_architecture.pdf")
    make_fig2_four_state_maps(out_dir / "fig2_four_state_maps.pdf")
    make_fig3_parity_and_overlap(out_dir / "fig3_parity_and_overlap.pdf")
    make_fig4_esre_and_ensemble(out_dir / "fig4_esre_and_ensemble.pdf")
    print("Generated all 4 multi-state vector PDF figures in", out_dir)


if __name__ == "__main__":
    main()
