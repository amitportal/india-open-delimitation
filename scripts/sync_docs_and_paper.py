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


def main() -> None:
    rows = load_verified_rows()
    print(f"Rebuilding 4 vector figures, paper PDF, and submission packages for {len(rows)} verified States & UTs...")
    subprocess.run([sys.executable, "scripts/make_paper_figures.py"], check=True)
    subprocess.run([str(TECTONIC), "paper/main.tex"], check=True)
    shutil.copy2("paper/main.pdf", "paper/amit-kumar-india-open-delimitation.pdf")
    shutil.copy2("paper/main.pdf", "web/amit-kumar-india-open-delimitation.pdf")
    Path("paper/main.pdf").unlink(missing_ok=True)
    subprocess.run([sys.executable, "scripts/build_submission_packages.py"], check=True)
    print("Sync complete.")


if __name__ == "__main__":
    main()
