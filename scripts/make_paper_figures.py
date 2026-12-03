"""Generate publication-grade All-India vector PDF figures directly from all verified deterministic releases.

Auto-discovers every solved release under runs/releases/*-v1/report.json (35 States & UTs pre-UP,
and all 36 States & UTs = 100.0% of India once Uttar Pradesh completes).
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
        "font.size": 8.6,
        "axes.titlesize": 9.3,
        "axes.labelsize": 8.3,
        "xtick.labelsize": 7.2,
        "ytick.labelsize": 7.2,
        "legend.fontsize": 6.4,
        "pdf.fonttype": 42,
        "ps.fonttype": 42,
    }
)

CANONICAL_ALL_36 = [
    ("uttar-pradesh", "Uttar Pradesh", "#991b1b"),
    ("maharashtra", "Maharashtra", "#dc2626"),
    ("bihar", "Bihar", "#b91c1c"),
    ("west-bengal", "West Bengal", "#e11d48"),
    ("madhya-pradesh", "Madhya Pradesh", "#f43f5e"),
    ("tamilnadu", "Tamil Nadu", "#ea580c"),
    ("rajasthan", "Rajasthan", "#d97706"),
    ("karnataka", "Karnataka", "#ca8a04"),
    ("gujarat", "Gujarat", "#16a34a"),
    ("andhra-pradesh", "Andhra Pradesh", "#059669"),
    ("odisha", "Odisha", "#10b981"),
    ("telangana", "Telangana", "#0d9488"),
    ("kerala", "Kerala", "#0891b2"),
    ("jharkhand", "Jharkhand", "#06b6d4"),
    ("assam", "Assam", "#0284c7"),
    ("punjab", "Punjab", "#2563eb"),
    ("chhattisgarh", "Chhattisgarh", "#3b82f6"),
    ("haryana", "Haryana", "#1d4ed8"),
    ("delhi", "NCT of Delhi", "#4f46e5"),
    ("jammu-kashmir", "Jammu & Kashmir", "#6366f1"),
    ("uttarakhand", "Uttarakhand", "#7c3aed"),
    ("himachal", "Himachal", "#8b5cf6"),
    ("tripura", "Tripura", "#9333ea"),
    ("meghalaya", "Meghalaya", "#a855f7"),
    ("manipur", "Manipur", "#c026d3"),
    ("nagaland", "Nagaland", "#d946ef"),
    ("goa", "Goa", "#ec4899"),
    ("arunachal", "Arunachal", "#be185d"),
    ("puducherry", "Puducherry", "#db2777"),
    ("mizoram", "Mizoram", "#9d174d"),
    ("chandigarh", "Chandigarh", "#475569"),
    ("sikkim", "Sikkim", "#64748b"),
    ("dnhdd", "DNH & Daman-Diu", "#334155"),
    ("andaman-nicobar", "Andaman & Nicobar", "#0f766e"),
    ("ladakh", "Ladakh", "#b45309"),
    ("lakshadweep", "Lakshadweep", "#0369a1"),
]


def _active_states() -> list[tuple[str, str, str]]:
    return [
        item
        for item in CANONICAL_ALL_36
        if (Path("runs/releases") / f"{item[0]}-v1" / "report.json").exists()
        and (Path("web/data") / item[0] / "assembly.geojson").exists()
    ]


def _geom_to_patches(geom) -> list[MplPolygon]:
    out: list[MplPolygon] = []
    if geom.geom_type == "Polygon":
        out.append(MplPolygon(np.asarray(geom.exterior.coords), closed=True))
    elif geom.geom_type == "MultiPolygon":
        for p in geom.geoms:
            out.append(MplPolygon(np.asarray(p.exterior.coords), closed=True))
    return out


def make_fig1_architecture(out_path: Path) -> None:
    """Fig 1: 3-Level Constitutional Rulebook, 6-Vector Firewall, BharAtlas WRIS + GEM-15 + TESSERA Stack & 4-Stage Pipeline."""
    fig, ax = plt.subplots(figsize=(10.5, 4.7))
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 48)
    ax.axis("off")

    def box_draw(x, y, w, h, title, body, fc, ec, title_color="#0f172a"):
        rect = patches.FancyBboxPatch(
            (x, y), w, h, boxstyle="round,pad=0.6,rounding_size=1.2", facecolor=fc, edgecolor=ec, linewidth=1.3
        )
        ax.add_patch(rect)
        ax.text(x + w / 2, y + h - 2.1, title, ha="center", va="top", fontsize=8.4, fontweight="bold", color=title_color)
        ax.text(x + w / 2, y + h - 5.0, body, ha="center", va="top", fontsize=7.0, color="#1e293b", linespacing=1.30)

    box_draw(1.5, 33, 27, 12.5, "Tier 1: All-India Constitutional Rules", "Population-equal lower houses\n(200k AC / 1M PC, ±10% parity)\nObjective sparse-frontier proof\nOverlap-bounded district continuity", "#e0f2fe", "#0284c7")
    box_draw(1.5, 18.5, 27, 11.5, "Tier 2: State Ecological Profiles", "Uniform statewide geography:\nHimalayas, Ganga-Kosi, Ghats,\nThar, Islands & Seventh Schedule", "#eef2ff", "#4f46e5")
    box_draw(1.5, 4, 27, 11.5, "Tier 3: Open Public Hearings", "13-language citizen submissions\nParsed by open Civic SLM (0.5B)\nVerified local facts & rule debate", "#fff7ed", "#ea580c")

    box_draw(33, 24.5, 29, 21, "Open Public Geographic Records", "Esri IAB2024 + LGD GPs + ORGI PCA\nCWC India-WRIS Rivers, Basins & Canals\nGoogle GEM-15 Stereo Terrain & Passes\nMoEFCC WLS/ESZ/CRZ + GSI Mining\nPMGSY, NIC Health, UDISE & APMC Hubs\nHarvard Dataverse DOI + 2027 TESSERA", "#f0fdf4", "#16a34a")
    box_draw(33, 4, 29, 17, "Six Anti-Capture Safeguards", "1. Zero manual line-drawing\n2. Electoral & party data excluded\n3. Blind-until-freeze reservations\n4. Coordinate-based tie-breaking\n5. Physical proof blocks pocket seats\n6. Deduplicated anti-flood hearings", "#fef2f2", "#dc2626", "#991b1b")

    box_draw(67, 34, 31.5, 11.5, "Stages 0–1: Isolation & Districts", "Sparse-frontier physical audit\nOverlap-bounded district adjustment\nAnchored HQs & clean seat nesting", "#f8fafc", "#334155")
    box_draw(67, 19.5, 31.5, 11.5, "Stages 2–3: Assembly & Parliament", "Intact Gram Panchayats & wards\nNatural river & ridge borders\nNested Parliamentary corridors", "#f8fafc", "#334155")
    box_draw(67, 4, 31.5, 12.5, "Stage 4: Reservations & Audits", "Dispersed SC/ST + 1/3 Women\nNeutral ensemble anti-cracking\nOpen portal, Shapefiles & receipts", "#fefce8", "#ca8a04")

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


def make_fig2_pan_india_maps(out_path: Path, active: list[tuple[str, str, str]]) -> None:
    """Fig 2: 6-Panel Pan-India Regional Mosaic covering all verified States & UTs."""
    active_set = {k for k, _, _ in active}
    region_panels = [
        (["jammu-kashmir", "ladakh", "himachal", "uttarakhand", "punjab", "chandigarh", "haryana", "delhi"], "(a) North & Himalayan Belt"),
        (["rajasthan", "gujarat", "dnhdd", "maharashtra", "goa"], "(b) West Coast, Konkan & Thar"),
        (["uttar-pradesh", "madhya-pradesh", "chhattisgarh"], "(c) Central India & Gangetic Heart"),
        (["bihar", "jharkhand", "west-bengal", "odisha"], "(d) Eastern Plains, Plateau & Delta"),
        (["karnataka", "andhra-pradesh", "telangana", "tamilnadu", "kerala", "puducherry"], "(e) Peninsular South"),
        (["sikkim", "assam", "arunachal", "nagaland", "manipur", "mizoram", "tripura", "meghalaya"], "(f) North-East & Sikkim Himalayas"),
    ]

    fig, axes = plt.subplots(2, 3, figsize=(13.2, 8.4))
    axes_flat = axes.ravel()
    last_coll = None

    for ax, (keys_all, title) in zip(axes_flat, region_panels):
        keys = [k for k in keys_all if k in active_set]
        plist, vals, esre_patches, pc_patches = [], [], [], []
        tot_ac = tot_pc = tot_pop = 0
        for key in keys:
            wdir = Path("web/data") / key
            rep = json.loads((wdir / "report.json").read_text(encoding="utf-8"))
            tot_ac += int(rep["assembly_seats"])
            tot_pc += int(rep["parliament_seats"])
            tot_pop += int(rep["population"])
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
                        ax.plot(xs, ys, color="#0284c7", lw=0.22, alpha=0.4)

        if plist:
            ac_coll = PatchCollection(plist, cmap="RdBu_r", edgecolor="#475569", linewidth=0.10)
            ac_coll.set_array(np.array(vals))
            ac_coll.set_clim(-10, 10)
            ax.add_collection(ac_coll)
            last_coll = ac_coll
        if esre_patches:
            ax.add_collection(PatchCollection(esre_patches, facecolor="#f97316", edgecolor="#7c2d12", linewidth=0.55))
        ax.add_collection(PatchCollection(pc_patches, facecolor="none", edgecolor="#0f172a", linewidth=0.40))
        ax.autoscale_view()
        ax.set_aspect("equal")
        pop_lbl = f"{tot_pop/1e6:.1f}M"
        ax.set_title(f"{title}\n{len(keys)} Jurisd. · {pop_lbl} · {tot_ac} ACs · {tot_pc} PCs", fontweight="bold", fontsize=8.1)
        ax.set_xticks([])
        ax.set_yticks([])

    fig.subplots_adjust(right=0.92, wspace=0.06, hspace=0.18)
    cax = fig.add_axes([0.935, 0.17, 0.016, 0.66])
    cbar = fig.colorbar(last_coll, cax=cax)
    cbar.set_label("Non-ESRE AC Population Deviation from State Mean (%)", fontsize=8.5)

    handles = [
        patches.Patch(facecolor="none", edgecolor="#0f172a", lw=1.2, label="Nested Parliamentary (PC) Border"),
        patches.Patch(facecolor="#f97316", edgecolor="#7c2d12", lw=0.8, label="Certified ESRE Sparse Seats (+ Andaman & Nicobar and Lakshadweep maritime ESRE)"),
    ]
    fig.legend(handles=handles, loc="lower center", ncol=2, frameon=True, bbox_to_anchor=(0.48, 0.01))
    fig.savefig(out_path, bbox_inches="tight")
    art_fig_dir = Path(".local/articles/figures")
    if art_fig_dir.parent.exists():
        art_fig_dir.mkdir(parents=True, exist_ok=True)
        fig.savefig(art_fig_dir / "pan_india_36_states.png", dpi=260, bbox_inches="tight")
    plt.close(fig)


def make_fig3_parity_and_overlap(out_path: Path, active: list[tuple[str, str, str]]) -> None:
    """Fig 3: Population Parity across ALL Solved States + District Geographic Overlap IoU Distribution."""
    all_ac_devs, all_pc_devs = [], []
    state_iou_means, state_iou_mins, state_labels, state_cols = [], [], [], []
    total_start_lgd = 0

    for key, label, col in active:
        rdir = Path("runs/releases") / f"{key}-v1"
        dp_d = json.loads((Path("runs/datapacks") / key / "districts.json").read_text(encoding="utf-8"))
        total_start_lgd += len(dp_d)
        ac_f = json.loads((rdir / "assembly.geojson").read_text(encoding="utf-8"))["features"]
        pc_f = json.loads((rdir / "parliament.geojson").read_text(encoding="utf-8"))["features"]
        dr = json.loads((rdir / "district_report.json").read_text(encoding="utf-8"))["districts"]
        all_ac_devs.extend(float(f["properties"]["deviation_pct"]) for f in ac_f if not f["properties"].get("is_esre"))
        all_pc_devs.extend(float(f["properties"]["deviation_pct"]) for f in pc_f)
        ious = [float(d["area_iou"]) * 100.0 for d in dr]
        state_iou_means.append(float(np.mean(ious)))
        state_iou_mins.append(float(np.min(ious)))
        state_labels.append(label)
        state_cols.append(col)

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12.0, 6.2))

    bins = np.linspace(-10.5, 10.5, 22)
    ax1.hist(all_ac_devs, bins=bins, alpha=0.68, color="#0284c7", edgecolor="#0f172a", label=f"All Non-ESRE ACs (n={len(all_ac_devs):,d})")
    ax1.hist(all_pc_devs, bins=bins, alpha=0.82, color="#ea580c", edgecolor="#0f172a", label=f"All Nested PCs (n={len(all_pc_devs):,d})")
    ax1.axvline(-10, color="#dc2626", ls="--", lw=1.2, label="Constitutional ±10% bound")
    ax1.axvline(10, color="#dc2626", ls="--", lw=1.2)
    ax1.set_title(f"(a) {len(active)}-State Population Deviation from State Mean", fontweight="bold")
    ax1.set_xlabel("Deviation from State Mean (%)")
    ax1.set_ylabel("Constituency Count")
    ax1.legend(loc="upper right", frameon=True)
    ax1.grid(axis="y", alpha=0.3)

    y_pos = np.arange(len(active))[::-1]
    ax2.axvline(55.0, color="#dc2626", ls="--", lw=1.2, label="Level-1 Min IoU Floor (55%)")
    for y, mn, mu, col in zip(y_pos, state_iou_mins, state_iou_means, state_cols):
        ax2.plot([mn, mu], [y, y], color=col, lw=1.7, alpha=0.85)
        ax2.scatter([mn], [y], color="#ffffff", edgecolor=col, s=20, zorder=4, lw=1.0)
        ax2.scatter([mu], [y], color=col, edgecolor="#0f172a", s=26, zorder=5, lw=0.35)
    ax2.scatter([], [], color="#ffffff", edgecolor="#334155", s=20, lw=1.0, label="Min District IoU (%)")
    ax2.scatter([], [], color="#334155", edgecolor="#0f172a", s=26, lw=0.35, label="Mean District IoU (%)")
    ax2.set_yticks(y_pos)
    ax2.set_yticklabels(state_labels, fontsize=6.4)
    ax2.set_xlim(50, 103)
    ax2.set_xlabel("District Area Intersection-over-Union (%)")
    ax2.set_title(f"(b) District Overlap Across {len(active)} States ({total_start_lgd} Starting LGD)", fontweight="bold")
    ax2.legend(loc="lower left", frameon=True, fontsize=6.2)
    ax2.grid(axis="x", alpha=0.3)

    fig.tight_layout(pad=0.9)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def make_fig4_esre_and_ensemble(out_path: Path, active: list[tuple[str, str, str]]) -> None:
    """Fig 4: ESRE Phase Space across ALL Solved States + ReCom Neutrality Audit across Multi-PC States."""
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12.0, 6.2))

    ax1.axvspan(0.8, 25.0, ymin=0.26, ymax=1.0, color="#ffedd5", alpha=0.65, label="ESRE Sparsity × Reachability Zone")
    ax1.axvline(25.0, color="#ea580c", ls="--", lw=1.1)
    ax1.axhline(180.0, color="#ea580c", ls="--", lw=1.1)

    total_units = 0
    cert_pts = []
    std_x, std_y = [], []
    for key, label, _col in active:
        rows = json.loads((Path("runs/releases") / f"{key}-v1" / "esre_audit.json").read_text(encoding="utf-8"))
        total_units += len(rows)
        for r in rows:
            x = max(0.9, float(r["density_per_km2"]))
            y = float(r["worst_season_travel_minutes"])
            if r["certified"]:
                cert_pts.append((x, y, key, r["region_name"]))
            else:
                std_x.append(x)
                std_y.append(y)
                if r["region_name"] in ("Jaisalmer", "Kinnaur", "Kachchh", "Majuli", "Kishtwar"):
                    ax1.annotate(r["region_name"], xy=(x, y), xytext=(x * 1.15, y + 10), fontsize=6.2, color="#1e293b")

    ax1.scatter(std_x, std_y, s=14, c="#0284c7", alpha=0.52, edgecolors="#0f172a", linewidths=0.22, label=f"Standard Parity Basins (n={len(std_x)})")
    for idx_c, (x, y, key, rname) in enumerate(cert_pts):
        ax1.scatter([x], [y], s=115, c="#ea580c", edgecolors="#0f172a", zorder=6, marker="*", label=f"Certified ESRE (n={len(cert_pts)})" if idx_c == 0 else None)
        short = rname.split("–")[0].split("+")[0].strip()
        dx, dy = 1.4, 14
        if "Lahul" in rname or "Lahaul" in rname:
            short, dx, dy = "Lahaul & Spiti (HP)", 1.5, -26
        elif key == "ladakh" and "Leh" in rname:
            short, dx, dy = "Leh (LA)", 1.45, 22
        elif key == "ladakh":
            short, dx, dy = "Kargil (LA)", 1.4, -36
        elif key == "andaman-nicobar":
            short, dx, dy = "Nicobars (A&N)", 1.45, -24
        elif key == "lakshadweep":
            short, dx, dy = "Lakshadweep (LD)", 1.45, 22
        elif key == "sikkim":
            short, dx, dy = "Mangan (SK)", 1.45, 16
        elif "Tawang" in rname:
            short, dx, dy = "Tawang (AR)", 1.4, 24
        elif key == "arunachal":
            short, dx, dy = "Dibang Valley Basin (AR)", 1.45, 4
        ax1.annotate(
            short,
            xy=(x, y), xytext=(x * dx, y + dy),
            fontsize=6.1, fontweight="bold", color="#9a3412",
            arrowprops=dict(arrowstyle="->", color="#9a3412", lw=0.7),
        )

    ax1.set_xscale("log")
    ax1.set_xlim(0.9, 55000)
    ax1.set_ylim(0, 720)
    ax1.set_title(f"(a) ESRE Phase Space Across {len(active)} States ({total_units} Basins)", fontweight="bold")
    ax1.set_xlabel("Population Density (persons / km², log scale)")
    ax1.set_ylabel("Worst-Season Travel Time to External Hub (min)")
    ax1.legend(loc="upper right", frameon=True, fontsize=6.2)
    ax1.grid(alpha=0.25)

    # Panel (b): Multi-PC ReCom Z-scores across all multi-PC states
    multi_pc = []
    for k, lbl, col in active:
        ens = json.loads((Path("runs/releases") / f"{k}-v1" / "ensemble_audit.json").read_text(encoding="utf-8"))
        if ens.get("metrics"):
            multi_pc.append((k, lbl, col, ens["metrics"]))

    y_m = np.arange(len(multi_pc))[::-1]
    z_coh = [float(m["retained_seventh_schedule_cohesion"]["z_score"]) for _, _, _, m in multi_pc]
    z_st = [float(m["high_st_opportunity_pcs"]["z_score"]) for _, _, _, m in multi_pc]
    z_spl = [float(m["district_splits"]["z_score"]) for _, _, _, m in multi_pc]
    lbls = [lbl for _, lbl, _, _ in multi_pc]

    ax2.axvspan(-2.5, 2.5, color="#dcfce7", alpha=0.55, label="Standard Neutral Band (|z| ≤ 2.5)")
    ax2.axvline(-2.5, color="#dc2626", ls="--", lw=1.0, label="Anti-Cracking Floor (z ≥ −2.5)")
    ax2.axvline(0.0, color="#334155", lw=0.9)
    h = 0.27
    ax2.barh(y_m + h, z_coh, height=h, color="#0284c7", edgecolor="#0f172a", lw=0.22, label="7th-Schedule Cohesion z")
    ax2.barh(y_m, z_st, height=h, color="#a855f7", edgecolor="#0f172a", lw=0.22, label="High-ST Opportunity PCs z")
    ax2.barh(y_m - h, z_spl, height=h, color="#16a34a", edgecolor="#0f172a", lw=0.22, label="PC District Splits z (lower better)")
    ax2.set_yticks(y_m)
    ax2.set_yticklabels(lbls, fontsize=6.4)
    ax2.set_xlim(-5.8, 6.8)
    ax2.set_title(f"(b) ReCom Neutral Ensemble Audit ({len(multi_pc)} Multi-PC States)", fontweight="bold")
    ax2.set_xlabel("Standardized Deviation vs. 250-Step Neutral Ensemble (z-score)")
    ax2.legend(loc="lower right", frameon=True, fontsize=6.0)
    ax2.grid(axis="x", alpha=0.25)

    fig.tight_layout(pad=0.9)
    fig.savefig(out_path, bbox_inches="tight")
    plt.close(fig)


def main() -> None:
    active = _active_states()
    out_dir = Path("paper/figures")
    out_dir.mkdir(parents=True, exist_ok=True)
    make_fig1_architecture(out_dir / "fig1_architecture.pdf")
    make_fig2_pan_india_maps(out_dir / "fig2_four_state_maps.pdf", active)
    make_fig3_parity_and_overlap(out_dir / "fig3_parity_and_overlap.pdf", active)
    make_fig4_esre_and_ensemble(out_dir / "fig4_esre_and_ensemble.pdf", active)
    print(f"Generated all 4 vector PDF figures covering {len(active)} verified States & UTs in {out_dir}")


if __name__ == "__main__":
    main()
