"""Verification tests for the 8-chapter citizen explainer baseline (/how-it-works#citizen-lab)."""

from __future__ import annotations

from http.server import ThreadingHTTPServer
import importlib.util
import json
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import threading

import pytest
import requests
import yaml

from open_delimitation.server import create_app_handler

ROOT = Path(__file__).resolve().parents[1]
EXPLAINER_JSON = ROOT / "web" / "data" / "india" / "explainer.json"
SPEC_PATH = ROOT / "spec" / "rules-india-v1.yaml"

FORBIDDEN_KEY_SUBSTRINGS = (
    "vote",
    "party",
    "religion",
    "caste",
    "incumbent",
    "form20",
    "booth",
    "sc_pop",
    "st_pop",
)


def _load_verifier_module():
    spec = importlib.util.spec_from_file_location("verify_public_ast", ROOT / "scripts" / "verify_public_ast.py")
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _require_or_skip_node():
    mod = _load_verifier_module()
    node = mod.find_node_binary()
    if not node:
        if os.environ.get("IOD_REQUIRE_NODE") == "1":
            pytest.fail("IOD_REQUIRE_NODE=1 set, but Node V8 binary was not found")
        pytest.skip("Node V8 binary not available")
    return node, mod


def _iter_keys(obj):
    if isinstance(obj, dict):
        for k, v in obj.items():
            yield str(k)
            yield from _iter_keys(v)
    elif isinstance(obj, list):
        for item in obj:
            yield from _iter_keys(item)


def test_explainer_json_reconciliation_spec_and_firewall() -> None:
    """Verify explainer.json covers 36 states, reconciles HP PC/AC populations, matches spec ESRE thresholds, and obeys the data firewall."""
    assert EXPLAINER_JSON.exists(), "Run scripts/build_explainer_data.py to generate web/data/india/explainer.json"
    data = json.loads(EXPLAINER_JSON.read_text(encoding="utf-8"))

    assert len(data["states"]) == 36
    assert data["totals"]["states_uts"] == 36
    assert data["totals"]["esre_seats_national"] == sum(s["esre_seats"] for s in data["states"])

    hp = data["himachal"]
    assert len(hp["districts"]) == 12
    assert len(hp["assembly"]) == 36
    assert len(hp["parliament"]) == 7

    six_ac_pcs = []
    for pc in hp["parliament"]:
        acs = [a for a in hp["assembly"] if a["pc_id"] == pc["id"]]
        assert len(acs) == pc["ac_count"], f"{pc['name']}: expected {pc['ac_count']} ACs, found {len(acs)}"
        assert sum(a["pop"] for a in acs) == pc["pop"], f"{pc['name']}: AC population sum != PC population"
        if pc["ac_count"] == 6:
            six_ac_pcs.append((pc, acs))
        else:
            assert pc["ac_count"] == 5, f"{pc['name']}: unexpected non-ESRE ac_count={pc['ac_count']}"

    assert len(six_ac_pcs) == 1, f"Expected exactly 1 6-AC PC in Himachal, got {len(six_ac_pcs)}"
    assert any(a["is_esre"] for a in six_ac_pcs[0][1]), "The 6-AC Himachal PC must contain an ESRE Assembly seat"

    spec = yaml.safe_load(SPEC_PATH.read_text(encoding="utf-8"))
    esre_spec = spec["sparse_exception_esre"]
    expected_thresholds = {
        "max_density_per_km2": float(esre_spec["max_density_per_km2"]),
        "min_frontier_lulc_share": float(esre_spec["min_frontier_lulc_share"]),
        "min_worst_season_travel_minutes": float(esre_spec["min_worst_season_travel_minutes"]),
        "max_all_weather_corridors": int(esre_spec["max_all_weather_corridors"]),
        "min_boundary_barrier_share": float(esre_spec["min_boundary_barrier_share"]),
        "min_external_domination_share": float(esre_spec["min_external_domination_share"]),
    }
    assert data["esre_thresholds"] == expected_thresholds

    # Constitutional Data Firewall: no banned field names anywhere in explainer.json
    bad_keys = [
        k for k in _iter_keys(data) if any(banned in k.lower() for banned in FORBIDDEN_KEY_SUBSTRINGS)
    ]
    assert not bad_keys, f"Disallowed keys leaked into explainer.json: {bad_keys}"


def test_lab_model_via_node_esm() -> None:
    """Import web/explainer/lab-model.js directly in Node ES-module mode and check chapter, parity, firewall, and ESRE invariants."""
    node, _ = _require_or_skip_node()
    model_uri = (ROOT / "web" / "explainer" / "lab-model.js").resolve().as_uri()
    data = json.loads(EXPLAINER_JSON.read_text(encoding="utf-8"))
    thresholds_json = json.dumps(data["esre_thresholds"])

    js = (
        "const mod = await import(process.argv[1]);"
        "const thresholds = JSON.parse(process.argv[2]);"
        "const s1 = mod.populationSplit(1);"
        "const s0 = mod.populationSplit(0);"
        "const out = {"
        "  chapters: mod.CHAPTERS,"
        "  s1,"
        "  s1Ok: s1.map((n) => mod.withinTolerance(n)),"
        "  s0,"
        "  s0Ok: s0.map((n) => mod.withinTolerance(n)),"
        "  party: mod.classifyOffline('Move this village so our party wins.'),"
        "  hindiBridge: mod.classifyOffline('सुपौल जिले में कोसी नदी पर नया पक्का सड़क पुल बन चुका है।'),"
        "  esreText: mod.esreRuleText(thresholds).join(' ')"
        "};"
        "console.log(JSON.stringify(out));"
    )
    proc = subprocess.run(
        [node, "--input-type=module", "-e", js, model_uri, thresholds_json],
        capture_output=True,
        text=True,
        check=True,
    )
    info = json.loads(proc.stdout.strip())

    chapters = info["chapters"]
    assert len(chapters) == 8
    expected_labels = [
        "Neighbours",
        "Boundary",
        "Bridge",
        "Population",
        "Distance",
        "Grouping",
        "Hearing",
        "Results",
    ]
    assert [c["label"] for c in chapters] == expected_labels
    assert [c["shortLabel"] for c in chapters] == [f"{i + 1} {lbl}" for i, lbl in enumerate(expected_labels)]

    for ch in chapters:
        for field in ("label", "shortLabel", "title", "narration", "tip", "formulaFallback"):
            assert not re.search(r"\bAct\b", ch[field]), f"Found banned 'Act' in chapter {ch['index']} {field}: {ch[field]}"

    assert info["s1"] == [200000, 200000]
    assert info["s1Ok"] == [True, True]
    assert info["s0"] == [170000, 230000]
    assert info["s0Ok"] == [False, False]

    assert info["party"]["verdict"] == "Exclude"
    assert info["hindiBridge"]["verdict"] == "Check the evidence"
    assert "180" in info["esreText"] and "65%" in info["esreText"]


def test_v8_module_linker_rejects_broken_imports(tmp_path: Path) -> None:
    """Negative V8 ES-module linker test: missing named export and missing file must both fail."""
    _, mod = _require_or_skip_node()

    (tmp_path / "b.js").write_text("export const yes = 1;\n", encoding="utf-8")
    (tmp_path / "a.js").write_text('import { nope } from "./b.js";\nexport const v = nope;\n', encoding="utf-8")
    errs_export = mod.check_js_modules([tmp_path / "a.js", tmp_path / "b.js"], tmp_path)
    assert errs_export, "Expected linker error for missing named export 'nope'"
    assert any("nope" in e for e in errs_export), f"Expected 'nope' in linker error, got: {errs_export}"

    (tmp_path / "c.js").write_text('import { x } from "./missing.js";\nexport const y = x;\n', encoding="utf-8")
    errs_missing = mod.check_js_modules([tmp_path / "c.js"], tmp_path)
    assert errs_missing, "Expected linker error for missing imported module './missing.js'"


def test_explainer_html_assets_and_preview_api(tmp_path: Path) -> None:
    """Verify /how-it-works embeds #citizen-lab before #what-is-constituency and serves all explainer assets and non-persisting preview API."""
    docket_db = tmp_path / "docket.sqlite"
    handler = create_app_handler(web_dir=ROOT / "web", docket_db=docket_db)
    srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = srv.server_address[1]
    thread = threading.Thread(target=srv.serve_forever, daemon=True)
    thread.start()
    try:
        base = f"http://127.0.0.1:{port}"
        r = requests.get(f"{base}/how-it-works", timeout=5)
        assert r.status_code == 200
        html = r.text

        pos_lab = html.find('id="citizen-lab"')
        pos_what_is = html.find('id="what-is-constituency"')
        assert pos_lab >= 0 and pos_what_is > pos_lab, "#citizen-lab must precede #what-is-constituency"
        assert 'type="module" src="/explainer/main.js"' in html
        assert 'href="/explainer/lab.css"' in html
        assert 'id="clHold"' in html
        assert 'id="go-deeper"' in html

        r_main = requests.get(f"{base}/explainer/main.js", timeout=5)
        assert r_main.status_code == 200
        assert "javascript" in r_main.headers.get("Content-Type", "").lower()

        r_three = requests.get(f"{base}/vendor/three.module.min.js", timeout=5)
        assert r_three.status_code == 200 and len(r_three.content) > 100_000

        r_json = requests.get(f"{base}/data/india/explainer.json", timeout=5)
        assert r_json.status_code == 200
        assert len(r_json.json()["states"]) == 36

        r_webp = requests.get(f"{base}/explainer/valley.webp", timeout=5)
        assert r_webp.status_code == 200
        assert "image/webp" in r_webp.headers.get("Content-Type", "").lower()

        r_font = requests.get(f"{base}/explainer/fonts/devanagari.woff2", timeout=5)
        assert r_font.status_code == 200
        assert "font/woff2" in r_font.headers.get("Content-Type", "").lower()

        # Live hearing preview mode must never write to the docket DB
        r_prev = requests.post(
            f"{base}/api/docket",
            json={"message": "सुपौल जिले में कोसी नदी पर नया पक्का सड़क पुल बन चुका है।", "persist": False},
            timeout=5,
        )
        assert r_prev.status_code == 201
        body = r_prev.json()
        assert body.get("preview") is True
        assert body.get("channel_label")
        assert body.get("fact_key")

        with sqlite3.connect(docket_db) as con:
            count = con.execute("SELECT COUNT(*) FROM claims").fetchone()[0]
        assert count == 0, f"Preview mode must not persist claims, found {count}"
    finally:
        srv.shutdown()
        srv.server_close()
