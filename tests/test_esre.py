"""Tests for the Evidenced Sparse-Reachability Exception (ESRE) anti-abuse gate."""

from __future__ import annotations

from open_delimitation.exceptions import evaluate_region_esre
from open_delimitation.schemas import load_rules


def test_lahaul_spiti_automatically_certified() -> None:
    rules = load_rules("spec/state-himachal-v1.yaml")
    rep = evaluate_region_esre(
        region_id="21",
        region_name="Lahaul And Spiti",
        population=31_564,
        area_km2=13_723.58,
        frontier_lulc_share=0.8472,
        worst_season_travel_minutes=578.5,
        all_weather_corridors=2,
        boundary_barrier_share=0.88,
        rules=rules,
    )
    assert rep.certified is True
    assert rep.assigned_seats == 1
    assert rep.passes_sparsity and rep.passes_reachability and rep.passes_barrier and rep.passes_domination
    assert rep.external_domination_share >= 0.80


def test_synthetic_pocket_plains_district_rejected() -> None:
    """Politicians carving out a 35,000-resident plains district CANNOT abuse ESRE for an extra MLA."""
    rules = load_rules("spec/state-gujarat-v1.yaml")
    rep = evaluate_region_esre(
        region_id="999",
        region_name="Synthetic Pocket District",
        population=35_000,
        area_km2=140.0,  # 250 persons/km^2 — dense plains
        frontier_lulc_share=0.10,
        worst_season_travel_minutes=35.0,
        all_weather_corridors=12,
        boundary_barrier_share=0.05,
        rules=rules,
    )
    assert rep.certified is False
    assert rep.assigned_seats == 0
    assert not rep.passes_sparsity
    assert not rep.passes_reachability
    assert not rep.passes_barrier


def test_dangs_uses_standard_population_parity() -> None:
    """Dangs (228,292 residents) already exceeds the 180k parity lower bound and needs no under-quota exception."""
    rules = load_rules("spec/state-gujarat-v1.yaml")
    rep = evaluate_region_esre(
        region_id="444",
        region_name="Dangs",
        population=228_292,
        area_km2=1_703.43,
        frontier_lulc_share=0.4011,
        worst_season_travel_minutes=53.5,
        all_weather_corridors=37,
        boundary_barrier_share=0.3518,
        rules=rules,
    )
    assert rep.certified is False
    assert rep.assigned_seats == 0
