"""End-to-end invariant audits for all 36 empirical state & UT releases (1210.85M Census 2011 residents, 100.0% of India)."""

from __future__ import annotations

import json
from pathlib import Path
import pytest

from open_delimitation.pipeline import verify_release


STATE_EXPECTATIONS = [
    # (key, expected_pop, expected_districts, expected_acs, expected_pcs, expected_esre_count)
    ("uttar-pradesh", 199_812_341, 75, 1000, 200, 0),
    ("maharashtra", 112_374_333, 36, 560, 112, 0),
    ("bihar", 104_099_452, 38, 520, 104, 0),
    ("west-bengal", 91_276_115, 23, 455, 91, 0),
    ("madhya-pradesh", 72_626_809, 55, 365, 73, 0),
    ("tamilnadu", 72_147_030, 38, 360, 72, 0),
    ("rajasthan", 68_548_437, 41, 345, 69, 0),
    ("karnataka", 61_095_297, 31, 305, 61, 0),
    ("gujarat", 60_439_692, 34, 300, 60, 0),
    ("andhra-pradesh", 49_627_185, 26, 250, 50, 0),
    ("odisha", 41_974_218, 30, 210, 42, 0),
    ("telangana", 34_953_592, 33, 175, 35, 0),
    ("kerala", 33_406_061, 14, 165, 33, 0),
    ("jharkhand", 32_988_134, 24, 165, 33, 0),
    ("assam", 31_205_576, 35, 155, 31, 0),
    ("punjab", 27_743_338, 23, 140, 28, 0),
    ("chhattisgarh", 25_545_198, 32, 130, 26, 0),
    ("haryana", 25_351_462, 22, 125, 25, 0),
    ("delhi", 16_787_941, 13, 85, 17, 0),
    ("jammu-kashmir", 12_267_013, 20, 60, 12, 0),
    ("uttarakhand", 10_086_292, 13, 50, 10, 0),
    ("himachal", 6_864_602, 12, 36, 7, 1),
    ("tripura", 3_673_917, 8, 20, 4, 0),
    ("meghalaya", 2_966_889, 7, 15, 3, 0),
    ("manipur", 2_855_794, 9, 15, 3, 0),
    ("nagaland", 1_978_502, 6, 10, 2, 0),
    ("goa", 1_458_545, 2, 7, 1, 0),
    ("arunachal", 1_383_727, 6, 8, 1, 2),
    ("puducherry", 1_247_953, 2, 6, 1, 0),
    ("mizoram", 1_097_206, 2, 5, 1, 0),
    ("chandigarh", 1_055_450, 1, 5, 1, 0),
    ("sikkim", 610_577, 2, 4, 1, 1),
    ("dnhdd", 586_956, 1, 3, 1, 0),
    ("andaman-nicobar", 380_581, 2, 3, 1, 1),
    ("ladakh", 274_289, 2, 2, 1, 2),
    ("lakshadweep", 64_473, 1, 1, 1, 1),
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
    assert rep["max_non_esre_ac_deviation_pct"] <= 10.05
    assert rep["max_pc_deviation_pct"] <= 10.05
    assert rep["min_district_area_iou"] >= 0.55
    assert rep["reservations_summary"]["pc_adjacent_sc_pairs"] == 0
    assert rep["ensemble_certified_neutral"] is True


def test_certified_esre_basin_identities() -> None:
    hp = json.loads(Path("runs/releases/himachal-v1/report.json").read_text(encoding="utf-8"))
    assert "21" in hp["esre_certified_districts"]  # Lahaul & Spiti
    ar = json.loads(Path("runs/releases/arunachal-v1/report.json").read_text(encoding="utf-8"))
    assert len(ar["esre_certified_districts"]) == 2  # Tawang + Upper Siang–Dibang Valley
    la = json.loads(Path("runs/releases/ladakh-v1/report.json").read_text(encoding="utf-8"))
    assert set(la["esre_certified_districts"]) == {"6", "9"}  # Kargil & Leh
    an = json.loads(Path("runs/releases/andaman-nicobar-v1/report.json").read_text(encoding="utf-8"))
    assert an["esre_certified_districts"] == ["603"]  # Nicobars (maritime Ten Degree Channel ESRE)
    ld = json.loads(Path("runs/releases/lakshadweep-v1/report.json").read_text(encoding="utf-8"))
    assert ld["esre_certified_districts"] == ["553"]  # Lakshadweep (Arabian Sea maritime ESRE)
    sk = json.loads(Path("runs/releases/sikkim-v1/report.json").read_text(encoding="utf-8"))
    assert sk["esre_certified_districts"] == ["226"]  # Mangan / North Sikkim high-Himalayan ESRE
