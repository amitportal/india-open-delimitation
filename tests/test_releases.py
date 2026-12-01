"""End-to-end invariant audits for all 4 empirical state releases (MH, TN, GJ, HP = 251.82M residents)."""

from __future__ import annotations

import json
from pathlib import Path

from open_delimitation.pipeline import verify_release


def test_himachal_release_invariants() -> None:
    rel = Path("runs/releases/himachal-v1")
    dp = Path("runs/datapacks/himachal")
    assert rel.exists(), "Himachal release missing; run `open-delimitation run himachal`."
    audit = verify_release(rel, dp)
    assert audit["ok"] is True, f"Himachal verification failed: {audit['errors']}"
    assert audit["population"] == 6_864_602
    assert audit["districts"] == 12
    assert audit["assembly_seats"] == 36
    assert audit["parliament_seats"] == 7

    rep = json.loads((rel / "report.json").read_text(encoding="utf-8"))
    assert "21" in rep["esre_certified_districts"]  # Lahaul & Spiti
    assert rep["max_non_esre_ac_deviation_pct"] <= 10.0
    assert rep["max_pc_deviation_pct"] <= 10.0
    assert rep["min_district_area_iou"] >= 0.55
    assert rep["reservations_summary"]["pc_adjacent_sc_pairs"] == 0


def test_gujarat_release_invariants() -> None:
    rel = Path("runs/releases/gujarat-v1")
    dp = Path("runs/datapacks/gujarat")
    assert rel.exists(), "Gujarat release missing; run `open-delimitation run gujarat`."
    audit = verify_release(rel, dp)
    assert audit["ok"] is True, f"Gujarat verification failed: {audit['errors']}"
    assert audit["population"] == 60_439_692
    assert audit["districts"] == 34
    assert audit["assembly_seats"] == 300
    assert audit["parliament_seats"] == 60

    rep = json.loads((rel / "report.json").read_text(encoding="utf-8"))
    assert rep["esre_certified_districts"] == []
    assert rep["max_non_esre_ac_deviation_pct"] <= 10.0
    assert rep["max_pc_deviation_pct"] <= 10.0
    assert rep["min_district_area_iou"] >= 0.55
    assert rep["mean_district_area_iou"] >= 0.90
    assert rep["reservations_summary"]["ac_st"] in (44, 45)
    assert rep["reservations_summary"]["ac_sc"] == 20
    assert rep["reservations_summary"]["pc_st"] == 9
    assert rep["reservations_summary"]["pc_sc"] == 4
    assert rep["reservations_summary"]["pc_adjacent_sc_pairs"] == 0
    assert rep["boundary_explanations_count"] > 500


def test_tamilnadu_release_invariants() -> None:
    rel = Path("runs/releases/tamilnadu-v1")
    dp = Path("runs/datapacks/tamilnadu")
    assert rel.exists(), "Tamil Nadu release missing; run `open-delimitation run tamilnadu`."
    audit = verify_release(rel, dp)
    assert audit["ok"] is True, f"Tamil Nadu verification failed: {audit['errors']}"
    assert audit["population"] == 72_147_030
    assert audit["districts"] == 38
    assert audit["assembly_seats"] == 360
    assert audit["parliament_seats"] == 72

    rep = json.loads((rel / "report.json").read_text(encoding="utf-8"))
    assert rep["esre_certified_districts"] == []
    assert rep["max_non_esre_ac_deviation_pct"] <= 10.0
    assert rep["max_pc_deviation_pct"] <= 10.0
    assert rep["min_district_area_iou"] >= 0.55
    assert rep["mean_district_area_iou"] >= 0.90
    assert rep["reservations_summary"]["pc_adjacent_sc_pairs"] == 0
    assert rep["boundary_explanations_count"] > 600


def test_maharashtra_release_invariants() -> None:
    rel = Path("runs/releases/maharashtra-v1")
    dp = Path("runs/datapacks/maharashtra")
    assert rel.exists(), "Maharashtra release missing; run `open-delimitation run maharashtra`."
    audit = verify_release(rel, dp)
    assert audit["ok"] is True, f"Maharashtra verification failed: {audit['errors']}"
    assert audit["population"] == 112_374_333
    assert audit["districts"] == 36
    assert audit["assembly_seats"] == 560
    assert audit["parliament_seats"] == 112

    rep = json.loads((rel / "report.json").read_text(encoding="utf-8"))
    assert rep["esre_certified_districts"] == []
    assert rep["max_non_esre_ac_deviation_pct"] <= 10.0
    assert rep["max_pc_deviation_pct"] <= 10.0
    assert rep["min_district_area_iou"] >= 0.55
    assert rep["mean_district_area_iou"] >= 0.90
    assert rep["reservations_summary"]["pc_adjacent_sc_pairs"] == 0
    assert rep["boundary_explanations_count"] > 1000
