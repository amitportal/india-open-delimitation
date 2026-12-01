"""Constitutional anti-abuse firewall, canonical geospatial ordering, and Level-3 docket validation."""

from __future__ import annotations

from dataclasses import dataclass, asdict
import hashlib
import json
from pathlib import Path
import re
from typing import Iterable, Mapping, Sequence

from pyproj import Transformer


class FirewallViolation(ValueError):
    """Raised when forbidden electoral, partisan, or manual-override inputs touch the engine."""


DEFAULT_FORBIDDEN_PATTERNS: tuple[str, ...] = (
    "vote",
    "party",
    "elector",
    "form20",
    "booth",
    "incumbent",
    "candidate",
    "religion",
    "caste_general",
    "margin",
    "turnout",
)

ALLOWED_LEVEL3_FACT_TYPES: frozenset[str] = frozenset(
    {
        "bridge_crossing",
        "ferry_link",
        "seasonal_closure",
        "shared_canal_command",
        "shared_grazing_common",
        "shared_facility_catchment",
        "ward_split_correction",
    }
)

_WGS84_TO_INDIA_LCC = Transformer.from_crs("EPSG:4326", "EPSG:7755", always_xy=True)


def verify_clean_columns(
    columns: Iterable[str],
    forbidden_patterns: Sequence[str] = DEFAULT_FORBIDDEN_PATTERNS,
    *,
    allow_sc_st: bool = False,
) -> None:
    """Reject any column matching forbidden electoral/partisan/religious/caste patterns.

    When ``allow_sc_st=False`` (the default during Stages 1-3 boundary generation),
    SC/ST population columns are also blocked so boundary drawing remains strictly blind.
    """
    patterns = [re.compile(re.escape(p), re.IGNORECASE) for p in forbidden_patterns]
    sc_st_re = re.compile(r"(^|_)(sc|st)(_|$)|p_sc|p_st|sc_pop|st_pop", re.IGNORECASE)
    violations: list[str] = []
    for col in columns:
        name = str(col).strip()
        if any(p.search(name) for p in patterns):
            violations.append(name)
        elif not allow_sc_st and sc_st_re.search(name):
            violations.append(f"{name} (SC/ST blocked prior to post-freeze designation)")
    if violations:
        raise FirewallViolation(
            "Constitutional Data Firewall violation; forbidden fields detected: "
            + ", ".join(sorted(set(violations)))
        )


def _part1by1_32(n: int) -> int:
    n &= 0xFFFFFFFF
    n = (n | (n << 16)) & 0x0000FFFF0000FFFF
    n = (n | (n << 8)) & 0x00FF00FF00FF00FF
    n = (n | (n << 4)) & 0x0F0F0F0F0F0F0F0F
    n = (n | (n << 2)) & 0x3333333333333333
    n = (n | (n << 1)) & 0x5555555555555555
    return n


def morton_code_epsg7755(lon: float, lat: float) -> int:
    """Compute a canonical 64-bit Morton (Z-order) geospatial key in EPSG:7755 metres.

    Immune to administrative ID renaming: two runs with arbitrarily permuted IDs
    produce identical node orderings and tie-breaking decisions.
    """
    x, y = _WGS84_TO_INDIA_LCC.transform(float(lon), float(lat))
    # Shift into positive quadrant (India spans roughly [-2e6, 5e6] m in EPSG:7755)
    qx = max(0, min(0xFFFFFFFF, int(round((x + 5_000_000.0) * 10.0))))
    qy = max(0, min(0xFFFFFFFF, int(round((y + 5_000_000.0) * 10.0))))
    return (_part1by1_32(qx) << 1) | _part1by1_32(qy)


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with Path(path).open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def sha256_json(obj: object) -> str:
    encoded = json.dumps(obj, sort_keys=True, separators=(",", ":"), allow_nan=False).encode("utf-8")
    return sha256_bytes(encoded)


def derive_deterministic_seed(input_hash: str, rule_hash: str, beacon_id: str, salt: str = "") -> int:
    """Derive a reproducible 64-bit integer seed from hashed inputs + public beacon."""
    payload = f"{input_hash}:{rule_hash}:{beacon_id}:{salt}".encode("utf-8")
    return int.from_bytes(hashlib.sha256(payload).digest()[:8], "big")


@dataclass(frozen=True)
class VerifiedFact:
    fact_key: str
    fact_type: str
    atom_a: str
    atom_b: str
    source_url: str
    evidence_summary: str
    claim_count: int
    status: str = "verified_deduplicated"

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass(frozen=True)
class RejectedClaim:
    claim_id: str
    reason: str
    code: str

    def to_dict(self) -> dict:
        return asdict(self)


def compile_level3_docket(
    claims: Sequence[Mapping[str, object]],
    valid_atom_ids: set[str] | frozenset[str],
    allowed_fact_types: frozenset[str] = ALLOWED_LEVEL3_FACT_TYPES,
) -> tuple[list[VerifiedFact], list[RejectedClaim]]:
    """Enforce the Level-3 Anti-Astroturfing Firewall.

    Rules enforced:
    1. Rejects any claim requesting direct seat assignment (`target_seat`, `move_to_ac`, `move_to_pc`).
    2. Rejects any claim supplying custom/arbitrary pairwise weights (`custom_weight`, `bonus_weight`).
    3. Rejects any claim containing forbidden electoral/partisan keywords.
    4. Requires a valid typed physical/governance fact category and verifiable https:// citation.
    5. Deduplicates identical `(fact_type, sorted(atom_a, atom_b))` idempotently so 1,000
       coordinated duplicate submissions carry the exact same single fact weight as 1 filing.
    """
    rejected: list[RejectedClaim] = []
    grouped: dict[tuple[str, str, str], list[Mapping[str, object]]] = {}

    for idx, raw in enumerate(claims):
        cid = str(raw.get("claim_id") or f"claim-{idx + 1}")
        if not isinstance(raw, Mapping):
            rejected.append(RejectedClaim(cid, "Claim must be a JSON object.", "INVALID_SCHEMA"))
            continue

        # 1. Block direct boundary / seat overrides
        forbidden_override_keys = {"target_seat", "target_ac", "target_pc", "move_to", "override_polygon"}
        hit_override = sorted(forbidden_override_keys.intersection(raw.keys()))
        if hit_override or str(raw.get("fact_type", "")).lower() in {"seat_override", "move_village", "manual_boundary"}:
            rejected.append(
                RejectedClaim(
                    cid,
                    "Direct boundary or constituency-assignment requests are constitutionally prohibited.",
                    "FORBIDDEN_MANUAL_OVERRIDE",
                )
            )
            continue

        # 2. Block ad-hoc custom pair weight gaming
        if any(k in raw and raw[k] is not None for k in ("custom_weight", "bonus_weight", "weight_override")):
            rejected.append(
                RejectedClaim(
                    cid,
                    "Custom pairwise bonus weights are prohibited; verified facts are scored strictly by statewide Level-2 rules.",
                    "FORBIDDEN_CUSTOM_WEIGHT",
                )
            )
            continue

        # 3. Scan keys and free-text notes for partisan/electoral arguments
        try:
            verify_clean_columns(raw.keys(), allow_sc_st=False)
        except FirewallViolation as exc:
            rejected.append(RejectedClaim(cid, str(exc), "FIREWALL_FORBIDDEN_FIELD"))
            continue

        summary = str(raw.get("evidence_summary") or "").strip()
        if re.search(r"\b(vote\s*bank|winning\s+margin|party\s+stronghold|electoral\s+roll|polling\s+booth)\b", summary, re.I):
            rejected.append(
                RejectedClaim(
                    cid,
                    "Electoral, party, or polling-booth arguments are blocked by the Data Firewall.",
                    "FIREWALL_PARTISAN_ARGUMENT",
                )
            )
            continue

        fact_type = str(raw.get("fact_type") or "").strip()
        if fact_type not in allowed_fact_types:
            rejected.append(
                RejectedClaim(
                    cid,
                    f"Unsupported fact_type '{fact_type}'. Allowed: {sorted(allowed_fact_types)}.",
                    "UNSUPPORTED_FACT_TYPE",
                )
            )
            continue

        atom_a = str(raw.get("atom_a") or "").strip()
        atom_b = str(raw.get("atom_b") or "").strip()
        if not atom_a or not atom_b or atom_a == atom_b:
            rejected.append(RejectedClaim(cid, "Claim must name two distinct valid atoms.", "INVALID_ENDPOINTS"))
            continue
        if atom_a not in valid_atom_ids or atom_b not in valid_atom_ids:
            rejected.append(RejectedClaim(cid, "One or both atoms do not exist in the frozen datapack.", "UNKNOWN_ATOM"))
            continue

        source_url = str(raw.get("source_url") or "").strip()
        if not (source_url.startswith("https://") or source_url.startswith("http://")) or len(source_url) < 12:
            rejected.append(RejectedClaim(cid, "Verifiable public source URL is required.", "MISSING_EVIDENCE_SOURCE"))
            continue

        if len(summary) < 10:
            rejected.append(RejectedClaim(cid, "Provide a concise factual description (>= 10 characters).", "INSUFFICIENT_SUMMARY"))
            continue

        a_canon, b_canon = sorted((atom_a, atom_b))
        grouped.setdefault((fact_type, a_canon, b_canon), []).append(raw)

    verified: list[VerifiedFact] = []
    for (fact_type, a_canon, b_canon), items in sorted(grouped.items()):
        # Choose canonical deterministic representative (first by sorted source_url)
        rep = sorted(items, key=lambda r: (str(r.get("source_url", "")), str(r.get("evidence_summary", ""))))[0]
        fact_key = sha256_bytes(f"{fact_type}:{a_canon}:{b_canon}".encode("utf-8"))[:16]
        verified.append(
            VerifiedFact(
                fact_key=fact_key,
                fact_type=fact_type,
                atom_a=a_canon,
                atom_b=b_canon,
                source_url=str(rep["source_url"]).strip(),
                evidence_summary=str(rep["evidence_summary"]).strip(),
                claim_count=len(items),
            )
        )
    return verified, rejected
