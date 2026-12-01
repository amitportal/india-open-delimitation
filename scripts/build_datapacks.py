"""Build verified Gujarat and Himachal Pradesh geospatial datapacks."""

from __future__ import annotations

from pathlib import Path
import time

from open_delimitation.datapack import compile_gujarat_datapack, compile_himachal_datapack
from open_delimitation.schemas import load_rules


def main() -> None:
    t0 = time.time()
    print("=== Compiling Himachal Pradesh datapack ===", flush=True)
    hp_rules = load_rules("spec/state-himachal-v1.yaml")
    hp_m = compile_himachal_datapack(hp_rules, Path("runs/datapacks/himachal"))
    print("Himachal datapack ready:", hp_m, f"({time.time() - t0:.1f}s)", flush=True)

    t1 = time.time()
    print("=== Compiling Gujarat full-state datapack ===", flush=True)
    gj_rules = load_rules("spec/state-gujarat-v1.yaml")
    gj_m = compile_gujarat_datapack(gj_rules, Path("runs/datapacks/gujarat"))
    print("Gujarat datapack ready:", gj_m, f"({time.time() - t1:.1f}s)", flush=True)


if __name__ == "__main__":
    main()
