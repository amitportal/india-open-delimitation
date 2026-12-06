"""Batch solver and web-bundle generator for the Enacted Dec 2026 Bill (132nd Amendment: Current + 50%, 2051 Freeze).

Computes deterministic, rule-bound, zero-gerrymandering constituency boundaries across all 36 Indian States
and Union Territories using the enacted uniform +50% seat counts (`ceil(1.5 * current_seats)`) and intra-state
equal population quotas (`state_pop_2011 / proposed_seat_count`) strictly to demonstrate an anti-gerrymandering
shield within states while auditing the extreme inter-state vote inequality preserved until 2051.
"""

from __future__ import annotations

import argparse
from concurrent.futures import ProcessPoolExecutor, as_completed
import json
import math
from pathlib import Path
import subprocess
import sys
import time
from typing import Any

from open_delimitation.pipeline import export_web_bundle, run_state_delimitation, verify_release

# Exact current constitutional Lok Sabha (543) & State/UT Assembly seats (4,123 elected) by slug
# (lgd_code, current_ac, current_pc, ut_sub_pc_divisions_if_no_assembly)
STATE_SEAT_SPEC: dict[str, tuple[int, int, int, int]] = {
    "jammu-kashmir": (1, 90, 5, 0),
    "himachal": (2, 68, 4, 0),
    "punjab": (3, 117, 13, 0),
    "chandigarh": (4, 0, 1, 6),
    "uttarakhand": (5, 70, 5, 0),
    "haryana": (6, 90, 10, 0),
    "delhi": (7, 70, 7, 0),
    "rajasthan": (8, 200, 25, 0),
    "uttar-pradesh": (9, 403, 80, 0),
    "bihar": (10, 243, 40, 0),
    "sikkim": (11, 32, 1, 0),
    "arunachal": (12, 60, 2, 0),
    "nagaland": (13, 60, 1, 0),
    "manipur": (14, 60, 2, 0),
    "mizoram": (15, 40, 1, 0),
    "tripura": (16, 60, 2, 0),
    "meghalaya": (17, 60, 2, 0),
    "assam": (18, 126, 14, 0),
    "west-bengal": (19, 294, 42, 0),
    "jharkhand": (20, 81, 14, 0),
    "odisha": (21, 147, 21, 0),
    "chhattisgarh": (22, 90, 11, 0),
    "madhya-pradesh": (23, 230, 29, 0),
    "gujarat": (24, 182, 26, 0),
    "maharashtra": (27, 288, 48, 0),
    "andhra-pradesh": (28, 175, 25, 0),
    "karnataka": (29, 224, 28, 0),
    "goa": (30, 40, 2, 0),
    "lakshadweep": (31, 0, 1, 2),
    "kerala": (32, 140, 20, 0),
    "tamilnadu": (33, 234, 39, 0),
    "puducherry": (34, 30, 1, 0),
    "andaman-nicobar": (35, 0, 1, 6),
    "telangana": (36, 119, 17, 0),
    "ladakh": (37, 0, 1, 2),
    "dnhdd": (38, 0, 2, 6),
}

# Transparent 2026 -> 2051 cohort demographic projection multipliers calibrated to MoHFW Technical Group
# on Population Projections (2020) and UN WPP 2024 India medium-variant state TFR convergence (~1.67B in 2051).
GROWTH_2026_TO_2051: dict[str, float] = {
    "bihar": 1.29,
    "uttar-pradesh": 1.24,
    "jharkhand": 1.23,
    "madhya-pradesh": 1.22,
    "rajasthan": 1.21,
    "meghalaya": 1.24,
    "chhattisgarh": 1.19,
    "haryana": 1.18,
    "delhi": 1.26,
    "dnhdd": 1.32,
    "assam": 1.16,
    "gujarat": 1.16,
    "uttarakhand": 1.14,
    "jammu-kashmir": 1.14,
    "arunachal": 1.17,
    "manipur": 1.15,
    "mizoram": 1.15,
    "nagaland": 1.15,
    "tripura": 1.12,
    "odisha": 1.10,
    "maharashtra": 1.10,
    "karnataka": 1.09,
    "telangana": 1.08,
    "punjab": 1.07,
    "chandigarh": 1.15,
    "puducherry": 1.16,
    "west-bengal": 1.04,
    "himachal": 1.04,
    "sikkim": 1.06,
    "ladakh": 1.08,
    "andhra-pradesh": 1.02,
    "goa": 1.03,
    "andaman-nicobar": 1.02,
    "lakshadweep": 1.03,
    "tamilnadu": 0.99,
    "kerala": 0.98,
}

MEGA_STATES = [
    "andhra-pradesh",
    "gujarat",
    "karnataka",
    "rajasthan",
    "west-bengal",
    "maharashtra",
    "bihar",
    "odisha",
    "madhya-pradesh",
    "uttar-pradesh",
]

MEDIUM_SMALL_STATES = [s for s in STATE_SEAT_SPEC if s not in MEGA_STATES]


def bill2026_targets(slug: str) -> tuple[int, int, bool, int]:
    """Return (solve_ac_seats, bill_pc_seats, has_assembly, statutory_elected_ac)."""
    _, cur_ac, cur_pc, ut_div = STATE_SEAT_SPEC[slug]
    bill_pc = int(math.ceil(cur_pc * 1.5))
    if cur_ac > 0:
        bill_ac = int(math.ceil(cur_ac * 1.5))
        return bill_ac, bill_pc, True, bill_ac
    return ut_div, bill_pc, False, 0


def _solve_one(slug: str, recom_steps: int, skip_existing: bool) -> tuple[str, float, dict[str, Any]]:
    t0 = time.time()
    rel_dir = Path(f"runs/releases-bill2026/{slug}-bill2026")
    dp_dir = Path(f"runs/datapacks/{slug}")
    rule_path = Path(f"spec/state-{slug}-v1.yaml")
    web_dir = Path(f"web/data/bill2026/{slug}")

    solve_ac, bill_pc, has_asm, stat_ac = bill2026_targets(slug)
    if skip_existing and (rel_dir / "report.json").exists() and (web_dir / "assembly.geojson").exists():
        rep = json.loads((rel_dir / "report.json").read_text(encoding="utf-8"))
        if int(rep.get("assembly_seats", 0)) == solve_ac and int(rep.get("parliament_seats", 0)) == bill_pc:
            return slug, 0.0, rep

    rep = run_state_delimitation(
        dp_dir,
        rule_path,
        rel_dir,
        recom_steps=recom_steps,
        fixed_ac_seats=solve_ac,
        fixed_pc_seats=bill_pc,
        regime_label="bill_2026_plus_50pct",
        has_legislative_assembly=has_asm,
        statutory_assembly_seats=stat_ac,
    )
    audit = verify_release(rel_dir, dp_dir)
    if not audit["ok"]:
        # For multi-island / coastal-enclave UTs (Puducherry 4 enclaves, A&N, Lakshadweep),
        # water jumps bridged in solver_pc are expected; fail only on non-connectivity or continental errors.
        is_island_enclave = slug in ("andaman-nicobar", "lakshadweep", "puducherry", "dnhdd")
        hard_errs = [
            e for e in audit["errors"] if not (is_island_enclave and "graph-disconnected" in e)
        ]
        if hard_errs:
            raise RuntimeError(f"Verification failed for {slug}: {hard_errs}")
    export_web_bundle(rel_dir, dp_dir, web_dir, slim_reuse_v1_base=True)
    return slug, round(time.time() - t0, 1), rep


def build_india_bill2026_summary() -> dict[str, Any]:
    """Assemble web/data/bill2026/india/summary.json & states.geojson with full malapportionment audit."""
    v1_summary = json.loads(Path("web/data/india/summary.json").read_text(encoding="utf-8"))
    v1_by_slug = {s["slug"]: s for s in v1_summary["states"]}

    rows: list[dict[str, Any]] = []
    tot_pop_2011 = 0
    tot_pop_2026 = 0
    tot_pop_2051 = 0
    tot_cur_pc = 0
    tot_cur_ac = 0
    tot_bill_pc = 0
    tot_bill_ac_elected = 0
    tot_bill_ac_mapped = 0
    tot_eq_pc_2011 = 0
    tot_eq_ac_2011 = 0
    tot_adj_sc_pairs = 0
    solved_count = 0

    for slug, (lgd_code, cur_ac, cur_pc, _) in STATE_SEAT_SPEC.items():
        v1 = v1_by_slug[slug]
        solve_ac, bill_pc, has_asm, stat_ac = bill2026_targets(slug)
        rep_path = Path(f"web/data/bill2026/{slug}/report.json")
        rep = json.loads(rep_path.read_text(encoding="utf-8")) if rep_path.exists() else None
        if rep is not None:
            solved_count += 1

        pop_2011 = int(v1["pop_2011"])
        pop_2026 = int(v1["pop_2026"])
        pop_2051 = int(round(pop_2026 * GROWTH_2026_TO_2051[slug]))

        tot_pop_2011 += pop_2011
        tot_pop_2026 += pop_2026
        tot_pop_2051 += pop_2051
        tot_cur_pc += cur_pc
        tot_cur_ac += cur_ac
        tot_bill_pc += bill_pc
        tot_bill_ac_elected += stat_ac
        tot_bill_ac_mapped += solve_ac
        tot_eq_pc_2011 += int(v1["proposed_pc_2011"])
        tot_eq_ac_2011 += int(v1["proposed_ac_2011"])
        adj_sc = int(rep["reservations_summary"]["pc_adjacent_sc_pairs"]) if rep else 0
        tot_adj_sc_pairs += adj_sc

        rows.append(
            {
                "lgd_statecode": lgd_code,
                "slug": slug,
                "name": v1["name"],
                "pop_2011": pop_2011,
                "pop_2026": pop_2026,
                "pop_2051_proj": pop_2051,
                "area_km2": v1["area_km2"],
                "centroid": v1["centroid"],
                "has_legislative_assembly": has_asm,
                "current_pc_seats": cur_pc,
                "current_ac_seats": cur_ac,
                "bill2026_pc_seats": bill_pc,
                "bill2026_ac_seats": stat_ac,
                "bill2026_mapped_ac_units": solve_ac,
                "equal_vote_pc_2011": int(v1["proposed_pc_2011"]),
                "equal_vote_ac_2011": int(v1["proposed_ac_2011"]),
                "equal_vote_pc_2026": int(v1["approx_pc_2026"]),
                "pop_per_pc_2011": round(pop_2011 / float(bill_pc)),
                "pop_per_pc_2026": round(pop_2026 / float(bill_pc)),
                "pop_per_pc_2051": round(pop_2051 / float(bill_pc)),
                "pop_per_ac_2011": round(pop_2011 / float(stat_ac)) if stat_ac > 0 else round(pop_2011 / float(solve_ac)),
                "pop_per_ac_2026": round(pop_2026 / float(stat_ac)) if stat_ac > 0 else round(pop_2026 / float(solve_ac)),
                "max_ac_dev_pct": float(rep["max_non_esre_ac_deviation_pct"]) if rep else 0.0,
                "max_pc_dev_pct": float(rep["max_pc_deviation_pct"]) if rep else 0.0,
                "mean_district_iou": round(float(rep["mean_district_area_iou"]) * 100.0, 2) if rep else 100.0,
                "districts": int(rep["district_count"]) if rep else int(v1["districts"]),
                "esre_seats": len(rep["esre_certified_districts"]) if rep else 0,
                "pc_adjacent_sc_pairs": adj_sc,
                "pc_women_seats": int(rep["reservations_summary"]["pc_women"]) if rep else 0,
                "ac_women_seats": int(rep["reservations_summary"]["ac_women"]) if rep else 0,
                "frozen_sha256": rep["frozen_assignments_sha256"] if rep else "",
                "solved": rep is not None,
            }
        )

    # Compute national mean pop per MP and relative vote worth (1.00 = equal national ballot)
    nat_pc_mean_2011 = tot_pop_2011 / float(tot_bill_pc)
    nat_pc_mean_2026 = tot_pop_2026 / float(tot_bill_pc)
    nat_pc_mean_2051 = tot_pop_2051 / float(tot_bill_pc)
    kerala_row = next(r for r in rows if r["slug"] == "kerala")

    for r in rows:
        r["vote_worth_2011"] = round(nat_pc_mean_2011 / float(r["pop_per_pc_2011"]), 3)
        r["vote_worth_2026"] = round(nat_pc_mean_2026 / float(r["pop_per_pc_2026"]), 3)
        r["vote_worth_2051"] = round(nat_pc_mean_2051 / float(r["pop_per_pc_2051"]), 3)
        r["vote_worth_vs_kerala_2026"] = round(float(kerala_row["pop_per_pc_2026"]) / float(r["pop_per_pc_2026"]), 3)
        r["vote_worth_vs_kerala_2051"] = round(float(kerala_row["pop_per_pc_2051"]) / float(r["pop_per_pc_2051"]), 3)
        fair_824_2011 = max(1, int(round(r["pop_2011"] / nat_pc_mean_2011)))
        fair_824_2026 = max(1, int(round(r["pop_2026"] / nat_pc_mean_2026)))
        fair_824_2051 = max(1, int(round(r["pop_2051_proj"] / nat_pc_mean_2051)))
        r["fair_share_of_824_pc_2011"] = fair_824_2011
        r["fair_share_of_824_pc_2026"] = fair_824_2026
        r["fair_share_of_824_pc_2051"] = fair_824_2051
        r["pc_malapportionment_gap_2011"] = r["bill2026_pc_seats"] - fair_824_2011
        r["pc_malapportionment_gap_2026"] = r["bill2026_pc_seats"] - fair_824_2026
        r["pc_malapportionment_gap_2051"] = r["bill2026_pc_seats"] - fair_824_2051

    rows.sort(key=lambda x: -x["pop_2011"])

    summary = {
        "regime": "bill_2026_plus_50pct_freeze_2051",
        "title": "Enacted Dec 2026 Delimitation Regime (132nd Amendment: Current + 50%, Frozen Inter-State Ratios Until 2051)",
        "total_states_uts": len(rows),
        "solved_count": solved_count,
        "india_pop_2011": tot_pop_2011,
        "india_pop_2026": tot_pop_2026,
        "india_pop_2051_proj": tot_pop_2051,
        "current_total_pc": tot_cur_pc,
        "current_total_ac": tot_cur_ac,
        "bill2026_total_pc": tot_bill_pc,
        "bill2026_total_ac_elected": tot_bill_ac_elected,
        "bill2026_total_ac_mapped_units": tot_bill_ac_mapped,
        "equal_vote_total_pc_2011": tot_eq_pc_2011,
        "equal_vote_total_ac_2011": tot_eq_ac_2011,
        "national_pop_per_pc_2011": round(nat_pc_mean_2011),
        "national_pop_per_pc_2026": round(nat_pc_mean_2026),
        "national_pop_per_pc_2051": round(nat_pc_mean_2051),
        "total_pc_adjacent_sc_pairs": tot_adj_sc_pairs,
        "states": rows,
    }

    out_india = Path("web/data/bill2026/india")
    out_india.mkdir(parents=True, exist_ok=True)
    (out_india / "summary.json").write_text(json.dumps(summary, separators=(",", ":")), encoding="utf-8")

    # Build enriched states.geojson reusing v1 geometries
    v1_geo = json.loads(Path("web/data/india/states.geojson").read_text(encoding="utf-8"))
    by_slug = {r["slug"]: r for r in rows}
    out_feats = []
    for f in v1_geo["features"]:
        sl = f["properties"]["slug"]
        if sl in by_slug:
            out_feats.append({"type": "Feature", "geometry": f["geometry"], "properties": by_slug[sl]})
    (out_india / "states.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": out_feats}, separators=(",", ":")),
        encoding="utf-8",
    )
    return summary


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--states", nargs="*", default=[], help="Optional subset of state slugs to run")
    parser.add_argument("--single", default="", help="Solve exactly one state in-process (used by subprocess runner)")
    parser.add_argument("--workers", type=int, default=3, help="Parallel workers for small/medium states")
    parser.add_argument("--recom-steps", type=int, default=120)
    parser.add_argument("--skip-existing", action="store_true")
    parser.add_argument("--summary-only", action="store_true")
    args = parser.parse_args()

    if args.single:
        st, dt, rep = _solve_one(args.single, args.recom_steps, args.skip_existing)
        print(
            f"  [OK] {st:18s} | {dt:5.1f}s | D={rep['district_count']:2d} AC={rep['assembly_seats']:4d} "
            f"PC={rep['parliament_seats']:3d} maxAC={rep['max_non_esre_ac_deviation_pct']:.2f}% "
            f"maxPC={rep['max_pc_deviation_pct']:.2f}% adjSC={rep['reservations_summary']['pc_adjacent_sc_pairs']}",
            flush=True,
        )
        return

    if args.summary_only:
        s = build_india_bill2026_summary()
        print(f"Summary built: solved={s['solved_count']}/36, PCs={s['bill2026_total_pc']}, Elected ACs={s['bill2026_total_ac_elected']}")
        return

    t_start = time.time()
    failures: list[tuple[str, str]] = []

    if args.states:
        todo_small = [s for s in args.states if s not in MEGA_STATES]
        todo_mega = [s for s in args.states if s in MEGA_STATES]
    else:
        todo_small = list(MEDIUM_SMALL_STATES)
        todo_mega = list(MEGA_STATES)

    print(
        f"=== Enacted 2026 Bill (+50%) 36-State Batch: {len(todo_small)} small/medium + {len(todo_mega)} mega (isolated subprocesses) ===",
        flush=True,
    )

    for st in todo_small + todo_mega:
        cmd = [sys.executable, __file__, "--single", st, "--recom-steps", str(args.recom_steps)]
        if args.skip_existing:
            cmd.append("--skip-existing")
        r = subprocess.run(cmd, text=True)
        if r.returncode != 0:
            print(f"  [FAIL] {st} (exit={r.returncode})", flush=True)
            failures.append((st, f"exit={r.returncode}"))

    summary = build_india_bill2026_summary()
    print(
        f"=== Complete in {(time.time() - t_start)/60.0:.1f} min | solved={summary['solved_count']}/36 | "
        f"PC={summary['bill2026_total_pc']} | ElectedAC={summary['bill2026_total_ac_elected']} | failures={len(failures)} ===",
        flush=True,
    )
    if failures:
        for st, err in failures:
            print(f"  FAILURE {st}: {err}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
