"""Memory-safe batch runner for all 36 Indian States & Union Territories.

Runs medium/small states with 3 parallel subprocess workers and mega-states sequentially
(peak RAM < 5 GiB on a 15 GiB host), verifying every release with `open-delimitation verify`.
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
from pathlib import Path
import subprocess
import sys
import time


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

MEDIUM_SMALL_STATES = [
    "lakshadweep",
    "chandigarh",
    "dnhdd",
    "puducherry",
    "ladakh",
    "goa",
    "sikkim",
    "andaman-nicobar",
    "mizoram",
    "delhi",
    "tripura",
    "nagaland",
    "kerala",
    "manipur",
    "arunachal",
    "meghalaya",
    "haryana",
    "jammu-kashmir",
    "punjab",
    "uttarakhand",
    "himachal",
    "telangana",
    "tamilnadu",
    "chhattisgarh",
    "assam",
    "jharkhand",
]


def _run_one(state: str, recom_steps: int) -> tuple[str, float, float, dict]:
    t0 = time.time()
    subprocess.run(
        [".venv/bin/open-delimitation", "build-datapack", state],
        check=True,
        stdout=subprocess.DEVNULL,
    )
    t1 = time.time()
    subprocess.run(
        [".venv/bin/open-delimitation", "run", state, "--recom-steps", str(recom_steps), "--export-web"],
        check=True,
        stdout=subprocess.DEVNULL,
    )
    t2 = time.time()
    subprocess.run(
        [".venv/bin/open-delimitation", "verify", f"runs/releases/{state}-v1", "--datapack", f"runs/datapacks/{state}"],
        check=True,
        stdout=subprocess.DEVNULL,
    )
    rep = json.loads(Path(f"runs/releases/{state}-v1/report.json").read_text(encoding="utf-8"))
    return state, t1 - t0, t2 - t1, rep


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--skip", nargs="*", default=[], help="State slugs to skip (e.g. already smoke-tested)")
    parser.add_argument("--workers", type=int, default=3, help="Parallel workers for medium/small states")
    parser.add_argument("--recom-steps", type=int, default=250)
    args = parser.parse_args()

    skip = set(args.skip)
    small_todo = [s for s in MEDIUM_SMALL_STATES if s not in skip]
    mega_todo = [s for s in MEGA_STATES if s not in skip]
    t_start = time.time()
    failures: list[tuple[str, str]] = []

    print(
        f"=== Starting 36-state batch run: {len(small_todo)} small/medium ({args.workers} workers) + {len(mega_todo)} mega-states (seq) ===",
        flush=True,
    )

    if small_todo:
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            futs = {pool.submit(_run_one, st, args.recom_steps): st for st in small_todo}
            for fut in as_completed(futs):
                st = futs[fut]
                try:
                    _, dp_s, sol_s, rep = fut.result()
                    print(
                        f"  [OK] {st:18s} | dp={dp_s:5.1f}s solve={sol_s:5.1f}s | "
                        f"D={rep['district_count']:2d} AC={rep['assembly_seats']:4d} PC={rep['parliament_seats']:3d} "
                        f"ESRE={len(rep['esre_certified_districts'])} maxAC={rep['max_non_esre_ac_deviation_pct']:.2f}% "
                        f"minIoU={rep['min_district_area_iou']*100:.1f}% adjSC={rep['reservations_summary']['pc_adjacent_sc_pairs']}",
                        flush=True,
                    )
                except Exception as exc:
                    print(f"  [FAIL] {st}: {exc}", flush=True)
                    failures.append((st, str(exc)))

    for st in mega_todo:
        try:
            _, dp_s, sol_s, rep = _run_one(st, args.recom_steps)
            print(
                f"  [OK] {st:18s} | dp={dp_s:5.1f}s solve={sol_s:5.1f}s | "
                f"D={rep['district_count']:2d} AC={rep['assembly_seats']:4d} PC={rep['parliament_seats']:3d} "
                f"ESRE={len(rep['esre_certified_districts'])} maxAC={rep['max_non_esre_ac_deviation_pct']:.2f}% "
                f"minIoU={rep['min_district_area_iou']*100:.1f}% adjSC={rep['reservations_summary']['pc_adjacent_sc_pairs']}",
                flush=True,
            )
        except Exception as exc:
            print(f"  [FAIL] {st}: {exc}", flush=True)
            failures.append((st, str(exc)))

    print(f"=== Batch complete in {(time.time() - t_start)/60.0:.1f} min | failures={len(failures)} ===", flush=True)
    if failures:
        for st, err in failures:
            print(f"  FAILURE {st}: {err}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
