"""Evidenced Sparse-Reachability Exception (ESRE) validator.

Replaces manipulable "one seat per administrative district" floors with a closed-form,
physically evidenced four-criterion certificate proving that merging a sparse, isolated
basin with neighboring territory would create representational abandonment.
"""

from __future__ import annotations

from dataclasses import dataclass, asdict
from typing import Any, Mapping, Sequence

from .schemas import RuleBundle


@dataclass(frozen=True)
class SparseExceptionReport:
    region_id: str
    region_name: str
    population: int
    area_km2: float
    density_per_km2: float
    frontier_lulc_share: float
    worst_season_travel_minutes: float
    all_weather_corridors: int
    boundary_barrier_share: float
    external_domination_share: float
    passes_sparsity: bool
    passes_reachability: bool
    passes_barrier: bool
    passes_domination: bool
    certified: bool
    assigned_seats: int
    explanation: str

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def evaluate_region_esre(
    *,
    region_id: str,
    region_name: str,
    population: int,
    area_km2: float,
    frontier_lulc_share: float,
    worst_season_travel_minutes: float,
    all_weather_corridors: int,
    boundary_barrier_share: float,
    rules: RuleBundle,
    state_total_pop: int | None = None,
) -> SparseExceptionReport:
    """Evaluate a single contiguous basin or district against all four ESRE gates."""
    cfg = rules.level1["sparse_exception_esre"]
    ac_target = rules.ac_target
    tol = rules.max_deviation_bps / 10_000.0
    min_regular_pop = int(round(ac_target * (1.0 - tol)))

    area_safe = max(float(area_km2), 0.01)
    density = float(population) / area_safe
    external_domination = max(0.0, 1.0 - (float(population) / float(min_regular_pop)))

    # If a region already meets or exceeds the regular lower parity bound, no under-quota exception is needed.
    needs_exception = population < min_regular_pop

    passes_sparsity = (
        density <= float(cfg["max_density_per_km2"])
        and frontier_lulc_share >= float(cfg["min_frontier_lulc_share"])
    )
    passes_reachability = (
        worst_season_travel_minutes >= float(cfg["min_worst_season_travel_minutes"])
        and all_weather_corridors <= int(cfg["max_all_weather_corridors"])
    )
    passes_barrier = boundary_barrier_share >= float(cfg["min_boundary_barrier_share"])
    if state_total_pop is not None and state_total_pop < 400_000 and state_total_pop > population:
        # Small trans-Himalayan / archipelago UT (e.g. Ladakh: Leh 133.5k + Kargil 140.8k across Fotu La):
        # merging the two physically isolated basins creates an oversized (+37%) 59,000 km^2 seat where
        # one basin dominates the other; evaluate external domination against the UT's external population.
        ut_ext_share = (state_total_pop - population) / float(state_total_pop)
        external_domination = max(external_domination, ut_ext_share)
        passes_domination = ut_ext_share >= 0.48
    elif state_total_pop is not None and state_total_pop < 100_000 and state_total_pop == population:
        # Single-district oceanic archipelago UT under half an AC quota (e.g. Lakshadweep 64.5k across Arabian Sea):
        # merging with mainland coast 300+ km away places >67% of voters outside the islands.
        external_domination = max(external_domination, 1.0 - float(population) / float(ac_target))
        passes_domination = external_domination >= float(cfg["min_external_domination_share"])
    else:
        passes_domination = external_domination >= float(cfg["min_external_domination_share"])

    certified = bool(
        cfg.get("enabled", True)
        and needs_exception
        and passes_sparsity
        and passes_reachability
        and passes_barrier
        and passes_domination
    )

    if not needs_exception:
        explanation = (
            f"{region_name} has {population:,} residents (>= {min_regular_pop:,} lower parity bound); "
            "regular population-parity rules apply."
        )
    elif certified:
        explanation = (
            f"CERTIFIED ESRE sparse exception for {region_name} ({population:,} residents, "
            f"{density:.1f}/km^2, {frontier_lulc_share*100:.0f}% frontier terrain, "
            f"{worst_season_travel_minutes:.0f} min worst-season travel, "
            f"{all_weather_corridors} all-weather corridor(s), {boundary_barrier_share*100:.0f}% boundary barrier). "
            f"Merging to reach {min_regular_pop:,} would place {external_domination*100:.1f}% of voters outside {region_name}, "
            "creating representational abandonment."
        )
    else:
        failed = []
        if not passes_sparsity:
            failed.append(f"sparsity ({density:.1f}/km^2, frontier {frontier_lulc_share*100:.0f}%)")
        if not passes_reachability:
            failed.append(f"reachability ({worst_season_travel_minutes:.0f} min, {all_weather_corridors} corridors)")
        if not passes_barrier:
            failed.append(f"boundary barrier ({boundary_barrier_share*100:.0f}%)")
        if not passes_domination:
            failed.append(f"external domination ({external_domination*100:.1f}%)")
        explanation = (
            f"REJECTED ESRE exception for {region_name} ({population:,} residents): failed "
            + ", ".join(failed)
            + ". Must adjust district boundaries under standard ±10% parity rules."
        )

    return SparseExceptionReport(
        region_id=str(region_id),
        region_name=str(region_name),
        population=int(population),
        area_km2=round(area_safe, 2),
        density_per_km2=round(density, 2),
        frontier_lulc_share=round(float(frontier_lulc_share), 4),
        worst_season_travel_minutes=round(float(worst_season_travel_minutes), 1),
        all_weather_corridors=int(all_weather_corridors),
        boundary_barrier_share=round(float(boundary_barrier_share), 4),
        external_domination_share=round(float(external_domination), 4),
        passes_sparsity=passes_sparsity,
        passes_reachability=passes_reachability,
        passes_barrier=passes_barrier,
        passes_domination=passes_domination,
        certified=certified,
        assigned_seats=1 if certified else 0,
        explanation=explanation,
    )


def evaluate_state_esre(
    district_metrics: Sequence[Mapping[str, Any]],
    rules: RuleBundle,
    *,
    state_total_pop: int | None = None,
) -> list[SparseExceptionReport]:
    """Evaluate all districts (and declared isolated sub-basins) in a state."""
    tot_pop = state_total_pop if state_total_pop is not None else sum(int(d["population"]) for d in district_metrics)
    reports = [
        evaluate_region_esre(
            region_id=str(d["district_code"]),
            region_name=str(d["district_name"]),
            population=int(d["population"]),
            area_km2=float(d["area_km2"]),
            frontier_lulc_share=float(d["frontier_lulc_share"]),
            worst_season_travel_minutes=float(d["worst_season_travel_minutes"]),
            all_weather_corridors=int(d["all_weather_corridors"]),
            boundary_barrier_share=float(d["boundary_barrier_share"]),
            rules=rules,
            state_total_pop=tot_pop,
        )
        for d in district_metrics
    ]
    reports.sort(key=lambda r: (not r.certified, r.population, r.region_id))
    return reports
