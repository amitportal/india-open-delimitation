"""End-to-end invariant audits for all 9 empirical state releases (359.60M Census 2011 residents)."""

from __future__ import annotations

import json
from pathlib import Path
import pytest

from open_delimitation.pipeline import verify_release


STATE_EXPECTATIONS = [
    # (key, expected_pop, expected_districts, expected_acs, expected_pcs, expected_esre_count)
    ("maharashtra", 112_374_333, 36, 560, 112, 0),
    ("tamilnadu", 72_147_030, 38, 360, 72, 0),
    ("rajasthan", 68_548_437, 41, 345, 69, 0),
    ("gujarat", 60_439_692, 34, 300, 60, 0),
    ("assam", 31_205_576, 35, 155, 31, 0),
    ("himachal", 6_864_602, 12, 36, 7, 1),
    ("tripura", 3_673_917, 8, 20, 4, 0),
    ("meghalaya", 2_966_889, 7, 15, 3, 0),
    ("arunachal", 1_383_727, 6, 8, 1, 2),
]


@pytest.mark.parametrize("key,exp_pop,exp_dists,exp_acs,exp_pcs,exp_esre", STATE_EXPECTATIONS)
def test_state_release_invariants(
    key: str,
    exp_pop: int,
    exp_dists: int,
    exp_acs: int,
    exp_pcs: int,
    exp_esre: int,
) -> None:
    rel = Path(f"runs/releases/{key}-v1")
    dp = Path(f"runs/datapacks/{key}")
    assert rel.exists(), f"{key} release missing; run `open-delimitation run {key}`."
    audit = verify_release(rel, dp)
    assert audit["ok"] is True, f"{key} verification failed: {audit['errors']}"
    assert audit["population"] == exp_pop
    assert audit["districts"] == exp_dists
    assert audit["assembly_seats"] == exp_acs
    assert audit["parliament_seats"] == exp_pcs

    rep = json.loads((rel / "report.json").read_text(encoding="utf-8"))
    assert len(rep["esre_certified_districts"]) == exp_esre
    assert rep["max_non_esre_ac_deviation_pct"] <= 10.0
    assert rep["max_pc_deviation_pct"] <= 10.0
    assert rep["min_district_area_iou"] >= 0.55
    assert rep["reservations_summary"]["pc_adjacent_sc_pairs"] == 0
    assert rep["ensemble_certified_neutral"] is True


def test_himachal_and_arunachal_esre_identities() -> None:
    hp = json.loads(Path("runs/releases/himachal-v1/report.json").read_text(encoding="utf-8"))
    assert "21" in hp["esre_certified_districts"]  # Lahaul & Spiti
    ar = json.loads(Path("runs/releases/arunachal-v1/report.json").read_text(encoding="utf-8"))
    assert set(ar["esre_certified_districts"]) == {"238", "240"}  # Tawang + Upper Siang–Dibang Valley–Shi Yomi


def test_baseline_four_frozen_hashes_invariant() -> None:
    expected_hashes = {
        "maharashtra": "e8abcb0dcc9ea90739f63c2ef0ebde10a230e824a763f0a124569035a6411ca1",
        "tamilnadu": "901699a5d00b0715f3a926825f128da669f6060b92b1d657e96e08f07c0d2449",
        "gujarat": "3c6bcfd303d5ca17198b6632d239f7b7eb9c2853519ddd4deab7e67a09835e8a",
        "himachal": "3cb90f9c00d9d792ef9c506b954582ae5ffea1c41653146ed8e110e4f7726122",
    }
    for key, exp_sha in expected_hashes.items():
        rep = json.loads(Path(f"runs/releases/{key}-v1/report.json").read_text(encoding="utf-8"))
        assert rep["frozen_assignments_sha256"] == exp_sha
