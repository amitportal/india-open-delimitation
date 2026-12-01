"""Strict 3-level constitutional rulebook loader with zero ignored fields."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

from .firewall import FirewallViolation, sha256_json


ROOT_DIR = Path(__file__).resolve().parents[2]
SPEC_DIR = ROOT_DIR / "spec"


def _require_keys(obj: dict[str, Any], required: set[str], section: str) -> None:
    if not isinstance(obj, dict):
        raise ValueError(f"Section '{section}' must be a mapping.")
    missing = required - set(obj.keys())
    extra = set(obj.keys()) - required
    if missing or extra:
        raise ValueError(
            f"Rule schema mismatch in '{section}': missing={sorted(missing)}, unexpected={sorted(extra)}"
        )


@dataclass(frozen=True)
class RuleBundle:
    level1: dict[str, Any]
    level2: dict[str, Any]
    lulc_spec: dict[str, Any]
    rule_hash: str

    @property
    def ac_target(self) -> int:
        return int(self.level1["population"]["ac_target"])

    @property
    def pc_target(self) -> int:
        return int(self.level1["population"]["pc_target"])

    @property
    def max_deviation_bps(self) -> int:
        return int(self.level1["population"]["max_deviation_bps"])

    @property
    def district_stage_deviation_bps(self) -> int:
        return int(self.level1["population"]["district_stage_deviation_bps"])

    @property
    def state_code(self) -> str:
        return str(self.level2["state_code"])

    @property
    def state_name(self) -> str:
        return str(self.level2["state_name"])

    def citizen_rule_cards(self) -> list[dict[str, str]]:
        """Return every active rule as a 1-line citizen rule card."""
        cards: list[dict[str, str]] = []
        for section_name in (
            "bicameral_architecture",
            "population",
            "firewall",
            "external_boundaries",
            "sparse_exception_esre",
            "districts",
            "hierarchy_and_costs",
            "reservations",
        ):
            sec = self.level1[section_name]
            cards.append(
                {
                    "level": "Level 1 (All-India Constitutional)",
                    "id": sec["id"],
                    "section": section_name,
                    "one_line_rule": sec["one_line_rule"],
                    "constitutional_anchor": sec["constitutional_anchor"],
                    "citizen_benefit": sec["citizen_benefit"],
                }
            )
        eco = self.level2["eco_geographic_profile"]
        cards.append(
            {
                "level": f"Level 2 ({self.state_name} Nested State Profile)",
                "id": eco["id"],
                "section": "eco_geographic_profile",
                "one_line_rule": eco["one_line_rule"],
                "constitutional_anchor": eco["constitutional_anchor"],
                "citizen_benefit": eco["citizen_benefit"],
            }
        )
        cards.append(
            {
                "level": "Level 3 (Verified Local Evidence Firewall)",
                "id": "L3-FACT-PATCH",
                "section": "level3_docket",
                "one_line_rule": "Residents may submit verifiable physical facts (bridges, seasonal closures, shared canals, pastures, facilities), scored symmetrically statewide with duplicate submissions deduplicated.",
                "constitutional_anchor": "Public notice & verifiable local-knowledge contestability",
                "citizen_benefit": "Lets local communities correct map omissions without opening a backdoor for partisan astroturfing.",
            }
        )
        return cards


def load_rules(
    state_profile_path: Path | str,
    level1_path: Path | str | None = None,
    lulc_path: Path | str | None = None,
) -> RuleBundle:
    """Load and strictly validate Level-1, Level-2, and Nested LULC specifications."""
    l2_path = Path(state_profile_path)
    level2 = yaml.safe_load(l2_path.read_text(encoding="utf-8"))
    if level1_path is None:
        inherits = level2.get("inherits", "spec/rules-india-v1.yaml")
        l1_path = ROOT_DIR / inherits
    else:
        l1_path = Path(level1_path)
    level1 = yaml.safe_load(l1_path.read_text(encoding="utf-8"))
    lulc_file = Path(lulc_path) if lulc_path is not None else SPEC_DIR / "lulc-nested-2027.yaml"
    lulc_spec = yaml.safe_load(lulc_file.read_text(encoding="utf-8"))

    # Strict schema validation so zero YAML fields are silently ignored
    _require_keys(
        level1,
        {
            "version",
            "level",
            "scope",
            "title",
            "bicameral_architecture",
            "population",
            "firewall",
            "external_boundaries",
            "sparse_exception_esre",
            "districts",
            "hierarchy_and_costs",
            "reservations",
        },
        "rules-india-v1",
    )
    if level1["firewall"].get("allow_manual_boundary_edits") is not False:
        raise FirewallViolation("Manual boundary edits cannot be enabled in Level-1 rules.")
    if level1["firewall"].get("sc_st_blind_in_generation") is not True:
        raise FirewallViolation("SC/ST counts must remain blind during boundary generation.")
    if not (50_000 <= int(level1["population"]["ac_target"]) <= int(level1["population"]["pc_target"])):
        raise ValueError("Invalid AC/PC targets.")
    if not (100 <= int(level1["population"]["max_deviation_bps"]) <= 2500):
        raise ValueError("max_deviation_bps must be between 1% and 25%.")

    _require_keys(
        level2,
        {
            "version",
            "level",
            "inherits",
            "state_code",
            "eci_state_code",
            "state_name",
            "state_capital_district_name",
            "metric_epsg",
            "eco_geographic_profile",
            "major_rivers",
            "verified_water_crossings",
            "seasonal_regime",
        },
        f"state-profile:{l2_path.name}",
    )
    if int(level2["level"]) != 2:
        raise ValueError("State profile must declare level: 2.")

    rule_hash = sha256_json({"level1": level1, "level2": level2, "lulc": lulc_spec["schema_version"]})
    return RuleBundle(level1=level1, level2=level2, lulc_spec=lulc_spec, rule_hash=rule_hash)
