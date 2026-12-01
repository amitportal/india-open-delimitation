"""Distributed Volunteer & Cloud Compute Runner (GitHub Actions / Hugging Face Jobs / Laptop).

Packages any state into a content-addressed deterministic work shard, executes it,
and produces a cryptographically verifiable attestation bundle.
"""

from __future__ import annotations

import json
import platform
import shutil
import tarfile
import time
from pathlib import Path
from typing import Any

from .firewall import sha256_file, sha256_json
from .pipeline import run_state_delimitation, verify_release
from .schemas import load_rules


def package_shard(
    state_name: str,
    datapack_dir: Path,
    state_rule_path: Path,
    output_dir: Path,
) -> dict[str, Any]:
    """Create a content-addressed portable work packet (.tar.gz + shard_manifest.json)."""
    output_dir.mkdir(parents=True, exist_ok=True)
    rules = load_rules(state_rule_path)
    dp_manifest = json.loads((datapack_dir / "manifest.json").read_text(encoding="utf-8"))

    tar_path = output_dir / f"{state_name}-shard.tar.gz"
    with tarfile.open(tar_path, "w:gz") as tf:
        for fname in ("atoms.parquet", "edges.parquet", "districts.json", "manifest.json", "context_layers.geojson"):
            p = datapack_dir / fname
            if p.exists():
                tf.add(p, arcname=f"datapack/{fname}")
        tf.add(state_rule_path, arcname=f"spec/{state_rule_path.name}")
        tf.add(Path("spec/rules-india-v1.yaml"), arcname="spec/rules-india-v1.yaml")
        tf.add(Path("spec/lulc-nested-2027.yaml"), arcname="spec/lulc-nested-2027.yaml")

    shard_id = sha256_file(tar_path)[:16]
    manifest = {
        "shard_id": shard_id,
        "state": state_name,
        "state_code": rules.state_code,
        "archive": tar_path.name,
        "archive_sha256": sha256_file(tar_path),
        "rule_hash": rules.rule_hash,
        "datapack_atoms_sha256": dp_manifest["atoms_sha256"],
        "state_rule_file": state_rule_path.name,
    }
    (output_dir / "shard_manifest.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return manifest


def execute_shard(shard_dir: Path, work_out_dir: Path, *, recom_steps: int = 120) -> dict[str, Any]:
    """Execute a packaged shard on any contributor node and write attestation.json."""
    manifest = json.loads((shard_dir / "shard_manifest.json").read_text(encoding="utf-8"))
    tar_path = shard_dir / manifest["archive"]
    if sha256_file(tar_path) != manifest["archive_sha256"]:
        raise ValueError("Shard archive SHA-256 verification failed before execution!")

    extract_dir = work_out_dir / "unpacked"
    if extract_dir.exists():
        shutil.rmtree(extract_dir)
    extract_dir.mkdir(parents=True)
    with tarfile.open(tar_path, "r:gz") as tf:
        tf.extractall(extract_dir, filter="data")

    release_dir = work_out_dir / "release"
    t0 = time.time()
    report = run_state_delimitation(
        extract_dir / "datapack",
        extract_dir / "spec" / manifest["state_rule_file"],
        release_dir,
        recom_steps=recom_steps,
    )
    audit = verify_release(release_dir, extract_dir / "datapack")
    if not audit["ok"]:
        raise ValueError(f"Shard execution failed post-run verification: {audit['errors']}")

    attestation = {
        "shard_id": manifest["shard_id"],
        "state": manifest["state"],
        "archive_sha256": manifest["archive_sha256"],
        "rule_hash": report["rule_hash"],
        "frozen_assignments_sha256": report["frozen_assignments_sha256"],
        "artifact_sha256": report["artifact_sha256"],
        "verification": audit,
        "runtime_seconds": round(time.time() - t0, 2),
        "worker_env": {
            "python": platform.python_version(),
            "system": platform.system(),
            "machine": platform.machine(),
        },
    }
    attestation["attestation_sha256"] = sha256_json(attestation)
    (work_out_dir / "attestation.json").write_text(json.dumps(attestation, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return attestation


def verify_attestation(work_out_dir: Path, expected_assignments_sha256: str | None = None) -> dict[str, Any]:
    """Verify a volunteer runner's attestation and release invariants."""
    att = json.loads((work_out_dir / "attestation.json").read_text(encoding="utf-8"))
    claimed = att.pop("attestation_sha256")
    actual = sha256_json(att)
    errors: list[str] = []
    if claimed != actual:
        errors.append("Attestation digest mismatch.")
    audit = verify_release(work_out_dir / "release")
    if not audit["ok"]:
        errors.extend(audit["errors"])
    if expected_assignments_sha256 and att["frozen_assignments_sha256"] != expected_assignments_sha256:
        errors.append(
            f"Determinism mismatch: runner produced {att['frozen_assignments_sha256']}, "
            f"expected {expected_assignments_sha256}."
        )
    return {"ok": len(errors) == 0, "shard_id": att["shard_id"], "errors": errors, "audit": audit}
