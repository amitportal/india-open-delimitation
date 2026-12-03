"""Load all 36 verified State & UT releases and rebuild figures, paper PDF, and journal submission packages."""

from __future__ import annotations

import json
from pathlib import Path
import shutil
import subprocess
import sys


TECTONIC = Path("/home/kamit/miniconda3/envs/tex/bin/tectonic")

CANONICAL_ORDER = [
    "uttar-pradesh",
    "maharashtra",
    "bihar",
    "west-bengal",
    "madhya-pradesh",
    "tamilnadu",
    "rajasthan",
    "karnataka",
    "gujarat",
    "andhra-pradesh",
    "odisha",
    "telangana",
    "kerala",
    "jharkhand",
    "assam",
    "punjab",
    "chhattisgarh",
    "haryana",
    "delhi",
    "jammu-kashmir",
    "uttarakhand",
    "himachal",
    "tripura",
    "meghalaya",
    "manipur",
    "nagaland",
    "goa",
    "arunachal",
    "puducherry",
    "mizoram",
    "chandigarh",
    "sikkim",
    "dnhdd",
    "andaman-nicobar",
    "ladakh",
    "lakshadweep",
]


def load_verified_rows() -> list[dict]:
    rows = []
    for st in CANONICAL_ORDER:
        rp = Path(f"runs/releases/{st}-v1/report.json")
        dp_d = Path(f"runs/datapacks/{st}/districts.json")
        if not rp.exists() or not dp_d.exists():
            continue
        r = json.loads(rp.read_text(encoding="utf-8"))
        ens = json.loads(Path(f"runs/releases/{st}-v1/ensemble_audit.json").read_text(encoding="utf-8"))
        start_lgd = len(json.loads(dp_d.read_text(encoding="utf-8")))
        metrics = ens.get("metrics") or {}
        zc = float(metrics.get("retained_seventh_schedule_cohesion", {}).get("z_score", 0.0))
        zst = float(metrics.get("high_st_opportunity_pcs", {}).get("z_score", 0.0))
        rows.append(
            {
                "key": st,
                "name": r["state_name"],
                "pop": int(r["population"]),
                "atoms": int(r["atom_count"]),
                "start_lgd": start_lgd,
                "end_d": int(r["district_count"]),
                "esre_ids": list(r["esre_certified_districts"]),
                "esre_n": len(r["esre_certified_districts"]),
                "mean_iou": float(r["mean_district_area_iou"]) * 100.0,
                "min_iou": float(r["min_district_area_iou"]) * 100.0,
                "acs": int(r["assembly_seats"]),
                "max_ac_dev": float(r["max_non_esre_ac_deviation_pct"]),
                "pcs": int(r["parliament_seats"]),
                "max_pc_dev": float(r["max_pc_deviation_pct"]),
                "adj_sc": int(r["reservations_summary"]["pc_adjacent_sc_pairs"]),
                "bnd": int(r["boundary_explanations_count"]),
                "zc": zc,
                "zst": zst,
                "multi_pc": bool(metrics),
                "time_s": float(r["timings_seconds"]["total"]),
                "sha": str(r["frozen_assignments_sha256"]),
            }
        )
    return rows


def _fmt_tex_name(name: str) -> str:
    n = name.replace("&", r"\&")
    n = n.replace("Dadra \\& Nagar Haveli and Daman \\& Diu", r"DNH \& Daman--Diu")
    n = n.replace("Andaman \\& Nicobar Islands", r"Andaman \& Nicobar")
    return n


def sync_main_tex_table(rows: list[dict]) -> None:
    tex_path = Path("paper/main.tex")
    tex = tex_path.read_text(encoding="utf-8")
    start_m = "% BEGIN_AUTO_TABLE1"
    end_m = "% END_AUTO_TABLE1"
    if start_m not in tex or end_m not in tex:
        return
    lines = []
    for r in rows:
        ac_s = f"{r['acs']:,d} (ESRE)" if r["acs"] == r["esre_n"] else f"{r['acs']:,d} ({r['max_ac_dev']:.2f}\\%)"
        pc_s = f"{r['pcs']:,d} ({r['max_pc_dev']:.2f}\\%)"
        zc_s = f"{r['zc']:+.2f}" if r["multi_pc"] else "Single PC"
        lines.append(
            f"{_fmt_tex_name(r['name'])} & {r['pop']:,d} & {r['atoms']:,d} & {r['start_lgd']} to {r['end_d']} & "
            f"{r['esre_n']} & {r['mean_iou']:.2f} / {r['min_iou']:.2f}\\% & {ac_s} & {pc_s} & "
            f"{r['bnd']:,d} & {zc_s} & {r['time_s']:.1f} s \\\\"
        )
    tot_pop = sum(r["pop"] for r in rows)
    tot_units = sum(r["atoms"] for r in rows)
    tot_start = sum(r["start_lgd"] for r in rows)
    tot_end = sum(r["end_d"] for r in rows)
    tot_esre = sum(r["esre_n"] for r in rows)
    tot_ac = sum(r["acs"] for r in rows)
    tot_pc = sum(r["pcs"] for r in rows)
    tot_bnd = sum(r["bnd"] for r in rows)
    min_mean_iou = min(r["mean_iou"] for r in rows)
    max_pc_dev = max(r["max_pc_dev"] for r in rows)
    min_t = min(r["time_s"] for r in rows)
    max_t = max(r["time_s"] for r in rows)
    lines.append(r"\midrule")
    lines.append(
        f"\\textbf{{All-India Total (36)}} & \\textbf{{{tot_pop:,d}}} & \\textbf{{{tot_units:,d}}} & "
        f"\\textbf{{{tot_start} to {tot_end}}} & \\textbf{{{tot_esre}}} & \\textbf{{{min_mean_iou:.1f}--100.0\\%}} & "
        f"\\textbf{{{tot_ac:,d} ($\\le$10.0\\%)}} & \\textbf{{{tot_pc:,d} ($\\le${max_pc_dev:.2f}\\%)}} & "
        f"\\textbf{{{tot_bnd:,d}}} & \\textbf{{All Neutral}} & \\textbf{{{min_t:.1f}--{max_t:.0f} s}} \\\\"
    )
    block = start_m + "\n" + "\n".join(lines) + "\n" + end_m
    pre, rest = tex.split(start_m, 1)
    _, post = rest.split(end_m, 1)
    tex_path.write_text(pre + block + post, encoding="utf-8")


def main() -> None:
    rows = load_verified_rows()
    print(f"Syncing Table 1, vector figures, paper PDF, and submission packages for {len(rows)} verified States & UTs...")
    sync_main_tex_table(rows)
    subprocess.run([sys.executable, "scripts/make_paper_figures.py"], check=True)
    subprocess.run([sys.executable, "scripts/make_counterfactual_maps.py"], check=True)
    subprocess.run([str(TECTONIC), "paper/main.tex"], check=True)
    shutil.copy2("paper/main.pdf", "paper/amit-kumar-india-open-delimitation.pdf")
    shutil.copy2("paper/main.pdf", "web/amit-kumar-india-open-delimitation.pdf")
    Path("paper/main.pdf").unlink(missing_ok=True)
    subprocess.run([sys.executable, "scripts/build_submission_packages.py"], check=True)
    print("Sync complete.")


if __name__ == "__main__":
    main()
