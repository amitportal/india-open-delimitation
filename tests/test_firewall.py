"""Tests for the Six-Vector Constitutional Anti-Abuse Firewall."""

from __future__ import annotations

import pytest

from open_delimitation.firewall import (
    FirewallViolation,
    compile_level3_docket,
    derive_deterministic_seed,
    morton_code_epsg7755,
    verify_clean_columns,
)


def test_firewall_blocks_electoral_and_partisan_columns() -> None:
    clean = ["atom_id", "name", "population", "district_code", "area_km2", "irrigation_score"]
    verify_clean_columns(clean, allow_sc_st=False)

    for bad in (
        ["atom_id", "bjp_votes_2024"],
        ["atom_id", "incumbent_party"],
        ["atom_id", "form20_booth_id"],
        ["atom_id", "elector_roll_count"],
        ["atom_id", "religion_share"],
        ["atom_id", "voter_turnout"],
    ):
        with pytest.raises(FirewallViolation):
            verify_clean_columns(bad, allow_sc_st=False)


def test_firewall_blocks_sc_st_during_boundary_generation_only() -> None:
    cols = ["atom_id", "population", "sc_population", "st_population"]
    with pytest.raises(FirewallViolation):
        verify_clean_columns(cols, allow_sc_st=False)
    # Allowed strictly post-freeze in reservations.py
    verify_clean_columns(cols, allow_sc_st=True)


def test_morton_z_order_invariant_to_id_renaming() -> None:
    # Two localities in Gujarat; renaming their IDs cannot change canonical geospatial order
    kutch = morton_code_epsg7755(69.669, 23.242)
    surat = morton_code_epsg7755(72.831, 21.170)
    assert kutch != surat
    assert morton_code_epsg7755(69.669, 23.242) == kutch

    atoms_orig = [("A-001", 69.669, 23.242), ("A-002", 72.831, 21.170)]
    atoms_renamed = [("ZZZ-999", 69.669, 23.242), ("AAA-000", 72.831, 21.170)]
    order_orig = [lon for _, lon, _ in sorted(atoms_orig, key=lambda r: morton_code_epsg7755(r[1], r[2]))]
    order_renamed = [lon for _, lon, _ in sorted(atoms_renamed, key=lambda r: morton_code_epsg7755(r[1], r[2]))]
    assert order_orig == order_renamed


def test_level3_anti_astroturfing_firewall_and_idempotency() -> None:
    valid_atoms = {"GJ-100", "GJ-200", "GJ-300"}
    claims = [
        # 1. Direct seat override — MUST REJECT
        {
            "claim_id": "c-override",
            "fact_type": "seat_override",
            "atom_a": "GJ-100",
            "atom_b": "GJ-200",
            "target_ac": "GJ-AC-001",
            "source_url": "https://example.org/petition",
            "evidence_summary": "Please move our village into AC 1.",
        },
        # 2. Custom pairwise weight bonus — MUST REJECT
        {
            "claim_id": "c-weight",
            "fact_type": "bridge_crossing",
            "atom_a": "GJ-100",
            "atom_b": "GJ-200",
            "custom_weight": 999,
            "source_url": "https://example.org/bridge",
            "evidence_summary": "Give this bridge huge extra weight.",
        },
        # 3. Partisan argument — MUST REJECT
        {
            "claim_id": "c-partisan",
            "fact_type": "bridge_crossing",
            "atom_a": "GJ-100",
            "atom_b": "GJ-200",
            "source_url": "https://example.org/bridge",
            "evidence_summary": "This bridge links our party stronghold and improves winning margin.",
        },
    ]
    # 4. Coordinated astroturfing flood: 50 duplicate filings for the same verified bridge
    for i in range(50):
        claims.append(
            {
                "claim_id": f"c-flood-{i}",
                "fact_type": "bridge_crossing",
                "atom_a": "GJ-200" if i % 2 else "GJ-100",
                "atom_b": "GJ-100" if i % 2 else "GJ-200",
                "source_url": "https://pib.gov.in/bridge-opening",
                "evidence_summary": "Verified four-lane concrete river bridge opened for year-round traffic.",
            }
        )

    verified, rejected = compile_level3_docket(claims, valid_atoms)
    rej_codes = {r.claim_id: r.code for r in rejected}
    assert rej_codes["c-override"] == "FORBIDDEN_MANUAL_OVERRIDE"
    assert rej_codes["c-weight"] == "FORBIDDEN_CUSTOM_WEIGHT"
    assert rej_codes["c-partisan"] == "FIREWALL_PARTISAN_ARGUMENT"

    # 50 duplicate filings collapse idempotently to 1 single verified fact!
    assert len(verified) == 1
    assert verified[0].claim_count == 50
    assert verified[0].atom_a == "GJ-100" and verified[0].atom_b == "GJ-200"


def test_deterministic_seed_reproducibility() -> None:
    s1 = derive_deterministic_seed("abc", "def", "beacon-1", "24")
    s2 = derive_deterministic_seed("abc", "def", "beacon-1", "24")
    s3 = derive_deterministic_seed("abc", "def", "beacon-1", "02")
    assert s1 == s2 and s1 != s3
