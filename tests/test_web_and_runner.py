"""Smoke tests for the interactive web workbench API, CARTO config, Shapefile JS exporter, and distributed shard runner."""

from __future__ import annotations

from http.server import ThreadingHTTPServer
import json
from pathlib import Path
import threading
import requests

from open_delimitation.runner import execute_shard, package_shard, verify_attestation
from open_delimitation.server import create_app_handler


def test_web_api_and_anti_astroturfing_docket(tmp_path: Path) -> None:
    handler = create_app_handler(web_dir=Path("web"), docket_db=tmp_path / "docket.sqlite")
    srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = srv.server_address[1]
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    try:
        base = f"http://127.0.0.1:{port}"
        r_cfg = requests.get(f"{base}/api/config", timeout=5)
        assert r_cfg.status_code == 200
        cfg = r_cfg.json()
        assert cfg["defaultBasemap"] == "google_hybrid"
        assert "cartoVoyagerTileUrl" in cfg

        r_states = requests.get(f"{base}/api/states", timeout=5)
        assert r_states.status_code == 200
        keys = {s["key"] for s in r_states.json()["states"]}
        assert {"gujarat", "himachal", "tamilnadu", "maharashtra"}.issubset(keys)

        r_gj = requests.get(f"{base}/api/state/gujarat", timeout=5)
        assert r_gj.status_code == 200
        assert r_gj.json()["population"] == 60_439_692

        r_shp_js = requests.get(f"{base}/shp-export.js", timeout=5)
        assert r_shp_js.status_code == 200
        assert "IODShapefile" in r_shp_js.text

        # 1. Direct seat override must be blocked with 422
        bad_claim = {
            "state": "gujarat",
            "fact_type": "seat_override",
            "atom_a": "GJ-AC-001",
            "atom_b": "GJ-AC-002",
            "source_url": "https://example.org/override",
            "evidence_summary": "Move this locality to another seat.",
        }
        r_bad = requests.post(f"{base}/api/docket", json=bad_claim, timeout=5)
        assert r_bad.status_code == 422
        assert r_bad.json()["code"] == "FORBIDDEN_MANUAL_OVERRIDE"

        # 2. Valid bridge fact accepted on 1st submit, deduplicated on 2nd submit
        good_claim = {
            "state": "gujarat",
            "fact_type": "bridge_crossing",
            "atom_a": "GJ-AC-001",
            "atom_b": "GJ-AC-002",
            "source_url": "https://pib.gov.in/sudarshan-setu",
            "evidence_summary": "Verified cable-stayed bridge connects island and mainland year-round.",
        }
        r_ok1 = requests.post(f"{base}/api/docket", json=good_claim, timeout=5)
        assert r_ok1.status_code == 201
        assert r_ok1.json()["status"] == "verified_fact"

        r_ok2 = requests.post(f"{base}/api/docket", json=good_claim, timeout=5)
        assert r_ok2.status_code == 201
        assert r_ok2.json()["status"] == "deduplicated_existing_fact"
        assert r_ok2.json()["duplicate_count"] == 2

        r_log = requests.get(f"{base}/api/docket", timeout=5)
        assert r_log.status_code == 200
        assert len(r_log.json()["docket"]) == 3
    finally:
        srv.shutdown()
        srv.server_close()


def test_distributed_runner_package_execute_and_deterministic_verify(tmp_path: Path) -> None:
    """Package Himachal shard, execute it in an isolated worker dir, and verify exact SHA-256 determinism."""
    ref_report = json.loads(Path("runs/releases/himachal-v1/report.json").read_text(encoding="utf-8"))
    shard_dir = tmp_path / "shard"
    work_dir = tmp_path / "worker"

    pkg = package_shard("himachal", Path("runs/datapacks/himachal"), Path("spec/state-himachal-v1.yaml"), shard_dir)
    assert (shard_dir / pkg["archive"]).exists()

    att = execute_shard(shard_dir, work_dir, recom_steps=40)
    assert att["verification"]["ok"] is True
    assert att["frozen_assignments_sha256"] == ref_report["frozen_assignments_sha256"]

    ver = verify_attestation(work_dir, expected_assignments_sha256=ref_report["frozen_assignments_sha256"])
    assert ver["ok"] is True
