"""Smoke tests for the interactive web workbench API, SPA deep links, live simulator, CARTO config, Shapefile exporter, and runner."""

from __future__ import annotations

from http.server import ThreadingHTTPServer
import json
from pathlib import Path
import threading

import pytest
import requests

from open_delimitation.runner import execute_shard, package_shard, verify_attestation
from open_delimitation.server import create_app_handler


def test_web_api_spa_routing_and_anti_astroturfing_docket(tmp_path: Path) -> None:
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
        expected_36 = {
            "uttar-pradesh",
            "maharashtra",
            "bihar",
            "west-bengal",
            "madhya-pradesh",
            "tamilnadu",
            "rajasthan",
            "karnataka",
            "gujarat",
            "andhra-pradesh",
            "odisha",
            "telangana",
            "kerala",
            "jharkhand",
            "assam",
            "punjab",
            "chhattisgarh",
            "haryana",
            "delhi",
            "jammu-kashmir",
            "uttarakhand",
            "himachal",
            "tripura",
            "meghalaya",
            "manipur",
            "nagaland",
            "goa",
            "arunachal",
            "puducherry",
            "mizoram",
            "chandigarh",
            "sikkim",
            "dnhdd",
            "andaman-nicobar",
            "ladakh",
            "lakshadweep",
        }
        assert len(keys) == 36
        assert expected_36 == keys

        r_rj = requests.get(f"{base}/api/state/bihar", timeout=5)
        assert r_rj.status_code == 200
        assert r_rj.json()["population"] == 104_099_452

        # History API SPA deep-link routes must return index.html (HTTP 200, never 404)
        for route in ("/", "/india", "/docket", "/state/uttar-pradesh", "/state/bihar", "/state/kerala", "/state/ladakh", "/state/delhi/simulate", "/simulate"):
            r_spa = requests.get(f"{base}{route}", timeout=5)
            assert r_spa.status_code == 200, f"SPA route {route} failed with {r_spa.status_code}"
            assert "India Open Delimitation" in r_spa.text
            assert 'src="/simulator.js"' in r_spa.text
            assert "civicHearingForm" in r_spa.text
            assert "Resolution 1" not in r_spa.text
            assert "Resolution 2b" not in r_spa.text

        # Static assets: Shapefile exporter, Live Simulator, and Whole-India 36-state bundle
        r_shp_js = requests.get(f"{base}/shp-export.js", timeout=5)
        assert r_shp_js.status_code == 200
        assert "IODShapefile" in r_shp_js.text

        r_sim_js = requests.get(f"{base}/simulator.js", timeout=5)
        assert r_sim_js.status_code == 200
        assert "IODSimulator" in r_sim_js.text

        r_pdf = requests.get(f"{base}/amit-kumar-india-open-delimitation.pdf", timeout=5)
        assert r_pdf.status_code == 200
        assert r_pdf.headers.get("Content-Type", "").startswith("application/pdf")

        r_ind = requests.get(f"{base}/data/india/summary.json", timeout=5)
        assert r_ind.status_code == 200
        ind = r_ind.json()
        assert ind["total_states_uts"] == 36
        assert ind["deep_solved_count"] == 36

        # 1. Direct seat override must be blocked with 422
        bad_claim = {
            "state": "rajasthan",
            "fact_type": "seat_override",
            "atom_a": "RJ-AC-001",
            "atom_b": "RJ-AC-002",
            "source_url": "https://example.org/override",
            "evidence_summary": "Move this locality to another seat.",
        }
        r_bad = requests.post(f"{base}/api/docket", json=bad_claim, timeout=5)
        assert r_bad.status_code == 422
        assert r_bad.json()["code"] == "FORBIDDEN_MANUAL_OVERRIDE"

        # 2. Valid bridge fact accepted on 1st submit, deduplicated on 2nd submit
        good_claim = {
            "state": "assam",
            "fact_type": "bridge_crossing",
            "atom_a": "AS-AC-001",
            "atom_b": "AS-AC-002",
            "source_url": "https://nhai.gov.in/bogibeel",
            "evidence_summary": "Verified rail-cum-road bridge connects north and south banks year-round.",
        }
        r_ok1 = requests.post(f"{base}/api/docket", json=good_claim, timeout=5)
        assert r_ok1.status_code == 201
        assert r_ok1.json()["status"] == "verified_fact"

        r_ok2 = requests.post(f"{base}/api/docket", json=good_claim, timeout=5)
        assert r_ok2.status_code == 201
        assert r_ok2.json()["status"] == "deduplicated_existing_fact"
        assert r_ok2.json()["duplicate_count"] == 2

        # 3. Natural-language multilingual citizen submission (Hindi bridge evidence) accepted & idempotently deduplicated
        nl_hi = {
            "state": "bihar",
            "locality": "Supaul",
            "message": "सुपौल जिले में कोसी नदी पर नया पक्का सड़क पुल बन चुका है। अब दोनों किनारों के गांव बारह महीने जुड़े हैं।",
            "source_url": "https://nhai.gov.in/",
        }
        r_nl1 = requests.post(f"{base}/api/docket", json=nl_hi, timeout=5)
        assert r_nl1.status_code == 201
        assert r_nl1.json()["accepted"] is True
        assert r_nl1.json()["language"] == "Hindi"
        assert r_nl1.json()["intent"] == "bridge_crossing"
        r_nl2 = requests.post(f"{base}/api/docket", json=nl_hi, timeout=5)
        assert r_nl2.status_code == 201
        assert r_nl2.json()["status"] == "deduplicated_existing_fact"

        # 4. Natural-language partisan manipulation attempt blocked with 422
        nl_bad = {
            "state": "maharashtra",
            "message": "Move Pune wards into our ruling party sitting MLA stronghold so our vote bank gets an easy winning margin.",
        }
        r_nl_bad = requests.post(f"{base}/api/docket", json=nl_bad, timeout=5)
        assert r_nl_bad.status_code == 422
        assert r_nl_bad.json()["status"] == "blocked_anti_rigging"

        r_log = requests.get(f"{base}/api/docket", timeout=5)
        assert r_log.status_code == 200
        assert len(r_log.json()["docket"]) == 6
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


def test_dataverse_manifest_and_fetch_cli() -> None:
    """Verify public Harvard Dataverse manifest DOI and `open-delimitation fetch --help` CLI."""
    import subprocess
    import sys

    manifest_path = Path("data/dataverse-manifest.json")
    assert manifest_path.exists(), "data/dataverse-manifest.json missing"
    m = json.loads(manifest_path.read_text(encoding="utf-8"))
    assert m.get("published") is True
    assert "10.7910/DVN/" in str(m.get("doi", ""))
    assert len(m.get("files", [])) >= 5
    r = subprocess.run([sys.executable, "-m", "open_delimitation.cli", "fetch", "--help"], capture_output=True, text=True)
    assert r.returncode == 0
    assert "--dataverse" in r.stdout and "--live" in r.stdout


def test_bill2026_second_page_routes_and_36_state_audit(tmp_path: Path) -> None:
    """Verify the /bill-2026 enacted-bill anti-gerrymandering portal page, routes, and 36-state dataset."""
    handler = create_app_handler(web_dir=Path("web"), docket_db=tmp_path / "docket.sqlite")
    srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = srv.server_address[1]
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    try:
        base = f"http://127.0.0.1:{port}"
        r_home = requests.get(f"{base}/", timeout=5)
        assert r_home.status_code == 200
        assert 'id="bill2026HomeCallout"' in r_home.text
        assert 'id="homeBill2026BigLink"' in r_home.text
        assert 'id="indiaMethodology"' in r_home.text
        assert "personbytes" in r_home.text and "firmbytes" in r_home.text
        assert "Seventh Schedule" in r_home.text
        assert "No Manual Line-Drawing" in r_home.text
        assert "Current Seats × 1.5" in r_home.text
        assert "~8×" in r_home.text
        assert "basemaps.cartocdn.com" not in r_home.text

        for route in ("/bill-2026", "/bill-2026/state/uttar-pradesh", "/bill-2026/state/kerala", "/bill-2026/state/bihar"):
            r = requests.get(f"{base}{route}", timeout=5)
            assert r.status_code == 200, f"Route {route} returned {r.status_code}"
            assert "132nd Amendment" in r.text
            assert "2051" in r.text
            assert 'id="governancePrimarySection"' in r.text
            assert 'id="govMap"' in r.text
            assert 'class="anim-bar-attached"' in r.text
            assert 'id="timelineStudio"' in r.text
            assert 'id="global-comparison"' in r.text
            assert "global-median-line" in r.text
            assert 'id="methodology"' in r.text
            assert "Seventh Schedule" in r.text
            assert 'data-vintage="1971"' in r.text
            assert 'src="/bill-2026.js"' in r.text
            assert "basemaps.cartocdn.com" not in r.text

        r_js = requests.get(f"{base}/bill-2026.js", timeout=5)
        assert r_js.status_code == 200
        assert "globalMedianDashedLine" in r_js.text
        assert "basemaps.cartocdn.com" not in r_js.text

        r_app = requests.get(f"{base}/app.js", timeout=5)
        assert r_app.status_code == 200
        assert "basemaps.cartocdn.com" not in r_app.text

        r_sum = requests.get(f"{base}/data/bill2026/india/summary.json", timeout=5)
        assert r_sum.status_code == 200
        summary = r_sum.json()
        assert summary["total_states_uts"] == 36
        assert summary["solved_count"] == 36
        assert summary["bill2026_total_pc"] == 824
        assert summary["bill2026_total_ac_elected"] == 6188
        assert summary["total_pc_adjacent_sc_pairs"] == 0
        assert summary["india_pop_1971"] == 548159652
        assert [m["year"] for m in summary["national_timeline"]] == ["1971", "1981", "1991", "2001", "2011", "2026", "2051"]
        assert len(summary["global_benchmarks"]) >= 19
        for row in summary["states"]:
            assert row["solved"] is True
            assert row["pc_adjacent_sc_pairs"] == 0
            assert row["max_ac_dev_pct"] <= 10.05
            assert row["max_pc_dev_pct"] <= 10.05
            assert set(row["timeline"].keys()) == {"1971", "1981", "1991", "2001", "2011", "2026", "2051"}
    finally:
        srv.shutdown()
        srv.server_close()


def test_web_js_balanced_syntax_and_dom_ids() -> None:
    """Validate public HTML DOM AST, JavaScript AST, Python AST, and DOM ID bindings."""
    import importlib.util

    spec = importlib.util.spec_from_file_location("verify_public_ast", Path("scripts/verify_public_ast.py"))
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    errors = mod.verify_public_ast(root=Path("."), strict_copy=True)
    assert not errors, "AST verification failed:\n" + "\n".join(errors)


def test_what_is_a_constituency_visual_guide_and_cross_links(tmp_path: Path) -> None:
    """Verify the 3Blue1Brown /what-is-a-constituency page routes, cross-links, and non-persisting firewall sandbox."""
    handler = create_app_handler(web_dir=Path("web"), docket_db=tmp_path / "docket.sqlite")
    srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = srv.server_address[1]
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    try:
        base = f"http://127.0.0.1:{port}"
        for route in ("/what-is-a-constituency", "/constituency", "/explainer", "/what-is-a-constituency.html"):
            r = requests.get(f"{base}{route}", timeout=5)
            assert r.status_code == 200, f"Route {route} returned {r.status_code}"
            assert 'id="stageCanvas"' in r.text
            assert 'src="/what-is-a-constituency.js"' in r.text
            assert "Coase" in r.text and "Hidalgo" in r.text
            assert 'href="/india"' in r.text
            assert 'href="/bill-2026"' in r.text
            assert "https://amitportal.github.io" in r.text
            assert "basemaps.cartocdn.com" not in r.text

        r_js = requests.get(f"{base}/what-is-a-constituency.js", timeout=5)
        assert r_js.status_code == 200
        assert "loadStateBundle" in r_js.text
        assert "basemaps.cartocdn.com" not in r_js.text

        # Bidirectional cross-links from existing two pages
        for existing_route in ("/", "/bill-2026"):
            r_ex = requests.get(f"{base}{existing_route}", timeout=5)
            assert r_ex.status_code == 200
            assert "/how-it-works" in r_ex.text
            assert "https://amitportal.github.io" in r_ex.text

        # Non-persisting sandbox testing on /api/docket must classify without polluting the persisted ledger
        r_ok = requests.post(
            f"{base}/api/docket",
            json={
                "state": "bihar",
                "message": "सुपौल जिले में कोसी नदी पर नया पक्का सड़क पुल बन चुका है।",
                "persist": False,
            },
            timeout=5,
        )
        assert r_ok.status_code == 201
        assert r_ok.json()["accepted"] is True
        assert r_ok.json()["language"] == "Hindi"

        r_blk = requests.post(
            f"{base}/api/docket",
            json={
                "state": "maharashtra",
                "message": "Move wards so our ruling party sitting MLA wins.",
                "persist": False,
            },
            timeout=5,
        )
        assert r_blk.status_code == 422
        assert r_blk.json()["status"] == "blocked_anti_rigging"

        r_log = requests.get(f"{base}/api/docket", timeout=5)
        assert r_log.status_code == 200
        assert len(r_log.json()["docket"]) == 0
    finally:
        srv.shutdown()
        srv.server_close()


def test_how_it_works_page_routes_help_layer_and_preview_merge(tmp_path: Path) -> None:
    """The plain-language explainer & What-If Lab page, shared help layer, and read-only merge preview."""
    handler = create_app_handler(web_dir=Path("web"), docket_db=tmp_path / "docket.sqlite")
    srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = srv.server_address[1]
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    try:
        base = f"http://127.0.0.1:{port}"
        for route in ("/how-it-works", "/what-if", "/guide", "/how-it-works.html"):
            r = requests.get(f"{base}{route}", timeout=5)
            assert r.status_code == 200, f"Route {route} returned {r.status_code}"
            for needle in ('id="labMap"', 'id="bondForm"', 'id="hearing"', 'src="/whatif-engine.js"', 'src="/help.js"'):
                assert needle in r.text, needle
        for asset in ("/help.js", "/whatif-engine.js", "/how-it-works.js"):
            assert requests.get(f"{base}{asset}", timeout=5).status_code == 200
        # Main portal links the explainer and loads the help layer
        home = requests.get(f"{base}/", timeout=5).text
        assert 'href="/how-it-works"' in home and 'src="/help.js"' in home and "data-open-help" in home
        assert 'id="btnPreviewCivic"' in home and 'id="hearingGuide"' in home

        msg = {"state": "bihar", "locality": "Supaul", "message": "सुपौल जिले में कोसी नदी पर नया पक्का सड़क पुल बन चुका है।"}
        # Preview before anything exists: new record, nothing persisted
        p1 = requests.post(f"{base}/api/docket", json={**msg, "persist": False}, timeout=5).json()
        assert p1["accepted"] is True and p1["preview"] is True
        assert p1["fact_key"] == "bridge_crossing::bihar::supaul"
        assert p1.get("duplicate_count", 1) == 1
        assert len(requests.get(f"{base}/api/docket", timeout=5).json()["docket"]) == 0
        # Persist once, then an English preview of the same fact reports it would merge (read-only)
        assert requests.post(f"{base}/api/docket", json=msg, timeout=5).status_code == 201
        en = {"state": "", "message": "A new all-weather road bridge over the Kosi river in Supaul district is now open.", "persist": False}
        p2 = requests.post(f"{base}/api/docket", json=en, timeout=5).json()
        assert p2["fact_key"] == "bridge_crossing::bihar::supaul"
        assert p2["status"] == "deduplicated_existing_fact" and p2["duplicate_count"] == 2
        assert len(requests.get(f"{base}/api/docket", timeout=5).json()["docket"]) == 1
    finally:
        srv.shutdown()
        srv.server_close()


def test_whatif_engine_matches_python_edge_governance() -> None:
    """The browser What-If engine's bond/barrier formula must equal lulc.compute_edge_governance_cost."""
    import json as _json
    import random
    import shutil
    import subprocess

    from open_delimitation.lulc import compute_edge_governance_cost
    from open_delimitation.schemas import load_rules

    node = shutil.which("node")
    if not node:
        pytest.skip("node not installed")
    rules = load_rules("spec/state-bihar-v1.yaml")
    eco = rules.level2["eco_geographic_profile"]
    rnd = random.Random(11)
    flags = [
        "crosses_unbridged_river", "crosses_wris_river_poly", "has_highway_bridge", "is_verified_ferry",
        "crosses_protected_core", "crosses_high_pass", "same_wris_subbasin", "crosses_wris_basin",
        "shared_rail_corridor", "shared_nh_corridor", "same_gp", "same_subdistrict", "shared_apmc_catchment",
        "shared_health_catchment", "shared_school_catchment", "hub_hinterland_link", "shared_esz_buffer",
        "shared_coastal_crz", "shared_mining_belt",
    ]
    facts = ["shared_canal_command", "shared_grazing_common", "shared_facility_catchment", "bridge_crossing", "seasonal_closure"]
    cases = []
    for _ in range(150):
        atom = lambda: {  # noqa: E731
            "irrigation_score": rnd.choice([0.05, 0.15, 0.38, 0.58, 0.78]),
            "lulc_l1_pastoral": rnd.random() * 0.7,
            "lulc_l1_forest": rnd.random() * 0.8,
            "in_scheduled_area": rnd.random() < 0.3,
            "has_industrial_port": rnd.random() < 0.1,
        }
        au, av = atom(), atom()
        e = {k: rnd.random() < 0.4 for k in flags}
        e.update(elev_diff_m=rnd.random() * 900, mid_slope_deg=rnd.random() * 30, road_travel_minutes=rnd.random() * 200)
        e["level3_fact_types"] = [f for f in facts if rnd.random() < 0.15]
        g = compute_edge_governance_cost(au, av, e, rules)
        cases.append({"au": au, "av": av, "e": e, "py": [g.barrier_affinity, g.ac_cohesion, g.pc_cohesion, g.dominant_factor]})
    script = (
        "const E=require(process.argv[1]);const d=JSON.parse(require('fs').readFileSync(0,'utf8'));let bad=0;"
        "for(const c of d.cases){const g=E.edgeGovernance(c.au,c.av,c.e,d.eco);"
        "if(Math.abs(g.barrier-c.py[0])>1e-3||Math.abs(g.ac-c.py[1])>1e-3||Math.abs(g.pc-c.py[2])>1e-3||g.dominant!==c.py[3])bad++;}"
        "console.log(bad);"
    )
    out = subprocess.run(
        [node, "-e", script, str(Path("web/whatif-engine.js").resolve())],
        input=_json.dumps({"eco": eco, "cases": cases}),
        capture_output=True,
        text=True,
        check=True,
    )
    assert out.stdout.strip() == "0"


def test_unified_navigation_bill2026_shared_workbench_and_organic_geometry(tmp_path: Path) -> None:
    """Verify unified topbar tab order, shared /bill-2026 workbench + hearing, unified guide, and organic What-If geometry."""
    import json as _json
    import shutil
    import subprocess

    handler = create_app_handler(web_dir=Path("web"), docket_db=tmp_path / "docket.sqlite")
    srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = srv.server_address[1]
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    try:
        base = f"http://127.0.0.1:{port}"
        # 1. Unified topbar tab order across every main page
        ordered_tabs = (
            "Equal-Vote Maps",
            "2026 Law: Fair Intra-State Maps",
            "How It Works &amp; Interactive Guide",
            "Public Hearing",
        )
        for route in ("/", "/bill-2026", "/how-it-works", "/what-is-a-constituency"):
            html = requests.get(f"{base}{route}", timeout=5).text
            nav_start = html.find('<nav class="nav-tabs"')
            nav_end = html.find("</nav>", nav_start)
            assert nav_start >= 0 and nav_end > nav_start, f"{route} missing unified nav-tabs"
            nav_html = html[nav_start:nav_end]
            positions = [nav_html.find(tab) for tab in ordered_tabs]
            assert all(pos >= 0 for pos in positions), f"{route} missing tab(s): {positions}"
            assert positions == sorted(positions), f"{route} tabs out of order: {positions}"
            for banned in ("8 Acts", "Act I", "2026 Bill Audit", "Visual Walkthrough Permalink"):
                assert banned not in html, f"{route} leaked banned copy/link: {banned!r}"

        # 2. /bill-2026 shares workbench, boundary explanations, simulator, help & Public Hearing
        for b_route in ("/bill-2026", "/bill-2026/state/himachal", "/bill-2026/state/himachal/simulate"):
            r_b = requests.get(f"{base}{b_route}", timeout=5)
            assert r_b.status_code == 200
            for needle in (
                'src="/workbench-shared.js"',
                'src="/simulator.js"',
                'src="/help.js"',
                'src="/nav.js"',
                'id="chkBoundaries"',
                'id="chkRivers"',
                'id="swipeSlider"',
                'id="simLockQuota"',
                'id="civicHearingForm"',
                'id="btnPreviewCivic"',
                "/how-it-works#future-data",
            ):
                assert needle in r_b.text, f"{b_route} missing {needle}"

        r_bnd = requests.get(f"{base}/data/bill2026/himachal/boundary_explanations.geojson", timeout=5)
        assert r_bnd.status_code == 200
        assert len(r_bnd.json()["features"]) > 0

        # 3. Unified guide (/how-it-works and /what-is-a-constituency serve identical unified content)
        hiw_html = requests.get(f"{base}/how-it-works", timeout=5).text
        wiac_html = requests.get(f"{base}/what-is-a-constituency", timeout=5).text
        assert hiw_html == wiac_html
        assert 'id="ecosystemCards"' not in hiw_html
        assert "Explore the Complete Open Platform" not in hiw_html
        # Section 1 ("Why not draw tiny seats...") follows #citizen-lab and precedes #constituencyTheatre
        pos_what_is = hiw_html.find('id="what-is-constituency"')
        pos_theatre = hiw_html.find('id="constituencyTheatre"')
        assert pos_what_is >= 0 and pos_theatre > pos_what_is, "Section 1 must precede walkthrough theatre"
        # Single unified Three.js ES module (no duplicate legacy three.min.js)
        assert "/vendor/three.min.js" not in hiw_html
        assert Path("web/vendor/THREE-LICENSE").exists()
        r_three = requests.get(f"{base}/vendor/three.module.min.js", timeout=5)
        assert r_three.status_code == 200 and len(r_three.content) > 100_000
        for needle in (
            'id="citizen-lab"',
            'id="clHold"',
            "Why not draw tiny seats",
            'id="civicTerrainCanvas"',
            'id="civicOverlayCanvas"',
            'id="civicCameraBtns"',
            'id="btnCivicLinkSweep"',
            'id="civicLinkSvg"',
            'id="civicLinkSlider"',
            'id="civicLinkReadout"',
            'id="constituencyTheatre"',
            'id="stageCanvas"',
            'id="btnHoldChapter"',
            'id="chapterWaitCue"',
            'id="walkthroughEndBar"',
            'id="btnReplayWalkthrough"',
            'id="labMap"',
            'id="future-data"',
            'id="futureLensSvg"',
            'id="itCellDefenseBox"',
            'id="itCellCanvas"',
            'id="itCellAuditReport"',
            "678",
            "8,630",
            "78",
            'data-help="civic_link_cost"',
            'data-help="live_state_morph"',
            'data-help="it_cell_defense"',
            'data-help="chapter_hold"',
            "TESSERA",
            "Chapter 1",
        ):
            assert needle in hiw_html, f"Unified guide missing {needle}"

        # 4. WhatIfEngine.buildGeometry & Civic Link Cost multi-minima U-curve invariants via Node
        node = shutil.which("node")
        if not node:
            cache_root = Path.home() / ".cache" / "uv" / "archive-v0"
            matches = sorted(cache_root.glob("*/lib/*/site-packages/nodejs_wheel/bin/node")) if cache_root.exists() else []
            node = str(matches[-1]) if matches else None
        if node:
            js_check = (
                "const fs=require('fs'), vm=require('vm');"
                "const E=require(process.argv[1]);"
                "const w=E.buildWorld({scenario:'baseline'});"
                "const g=E.buildGeometry(w);"
                "const minVerts=Math.min(...g.cells.map(c=>c.ring.length));"
                "const win={WhatIfEngine:E,addEventListener:()=>{}}; const doc={addEventListener:()=>{}};"
                "const sandbox={window:win,document:doc,WhatIfEngine:E,console};"
                "vm.runInNewContext(fs.readFileSync(process.argv[2],'utf8'),sandbox);"
                "const eq=win.IODCivicEquilibrium;"
                "const pts=[8,18,30,40,56,80,100].map(p=>[p,eq.evaluateAt(p).totalCost]);"
                "const hRidge=eq.terrainHeight(-0.64,-0.72), hGorge=eq.terrainHeight(0.43,0.0);"
                "console.log(JSON.stringify({cells:g.cells.length,minVerts,borders:g.sharedBorders.size,hasRiver:g.riverPath.includes('Q'),hasNh:g.nhPath.includes('Q'),contours:g.hillContours.length,pts:Object.fromEntries(pts),hRidge,hGorge}));"
            )
            proc = subprocess.run(
                [node, "-e", js_check, str(Path("web/whatif-engine.js").resolve()), str(Path("web/how-it-works.js").resolve())],
                capture_output=True,
                text=True,
                check=True,
            )
            info = _json.loads(proc.stdout.strip())
            assert info["cells"] == 80
            assert info["minVerts"] >= 16
            assert info["borders"] > 100
            assert info["hasRiver"] is True and info["hasNh"] is True
            assert info["contours"] >= 4
            pts = info["pts"]
            assert pts["8"] >= 75, f"Sliced cut cost too low: {pts}"
            assert pts["30"] < pts["18"] and pts["30"] < pts["40"], f"Expected greedy local min at 30: {pts}"
            assert pts["56"] <= 16 and pts["56"] < pts["30"], f"Expected deeper global optimum at 56: {pts}"
            assert pts["80"] > 40 and pts["100"] >= 70, f"Cost must rise sharply past optimum: {pts}"
            assert info["hRidge"] > 2.0 and info["hGorge"] < 0.15, f"Terrain relief check failed: {info}"
    finally:
        srv.shutdown()
        srv.server_close()


def test_gis_3d_engine_and_platform_toggles(tmp_path: Path) -> None:
    """Verify /gis-3d.js, platform-wide 3D GIS toggles, zero nested data-help buttons, and Node ESM Three.js GeoJSON extrusion + raycasting."""
    import json as _json
    import re as _re
    import shutil
    import subprocess

    docket_db = tmp_path / "docket.sqlite"
    handler = create_app_handler(web_dir=Path("web"), docket_db=docket_db)
    srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = srv.server_address[1]
    thread = threading.Thread(target=srv.serve_forever, daemon=True)
    thread.start()
    try:
        base = f"http://127.0.0.1:{port}"
        r_gis = requests.get(f"{base}/gis-3d.js", timeout=5)
        assert r_gis.status_code == 200
        assert "javascript" in r_gis.headers.get("Content-Type", "").lower()
        assert "IODGis3D" in r_gis.text

        route_checks = {
            "/india": ('src="/gis-3d.js"', 'id="indMapDimBtns"', 'id="indiaMap3d"', 'id="stateMapDimBtns"', 'id="map3dStage"'),
            "/bill-2026": ('src="/gis-3d.js"', 'id="govMapDimBtns"', 'id="govMap3d"', 'id="billAnimDimBtns"', 'id="billAnimMap3d"', 'id="stateMapDimBtns"', 'id="map3dStage"'),
            "/how-it-works": ('src="/gis-3d.js"', 'id="stage3dWrap"', 'id="stage3dCanvas"', 'id="btnStage3dView"', 'id="labDimBtns"', 'id="labMap3d"', 'id="futureLens3d"', 'id="btnFutureDim"'),
            "/what-is-a-constituency": ('src="/gis-3d.js"', 'id="stage3dCanvas"', 'id="labDimBtns"', 'id="futureLens3d"'),
        }
        for route, needles in route_checks.items():
            html = requests.get(f"{base}{route}", timeout=5).text
            for needle in needles:
                assert needle in html, f"{route} missing {needle}"
            # Never place data-help directly on a <button> (help.js appends <button class="help-dot">)
            assert not _re.search(r"<button\b[^>]*\bdata-help=", html, flags=_re.I), f"{route} has data-help directly on a <button>"

        # Node ESM Three.js GeoJSON extrusion + raycasting + explainer ESM check
        node = shutil.which("node")
        if not node:
            cache_root = Path.home() / ".cache" / "uv" / "archive-v0"
            matches = sorted(cache_root.glob("*/lib/*/site-packages/nodejs_wheel/bin/node")) if cache_root.exists() else []
            node = str(matches[-1]) if matches else None
        if node:
            js_esm = (
                "import fs from 'node:fs';"
                "import vm from 'node:vm';"
                "const THREE = await import(process.argv[1]);"
                "const sandbox = { window: {}, console, Math, Number, Array, Object, Uint8Array, Boolean, String };"
                "sandbox.globalThis = sandbox.window;"
                "vm.runInNewContext(fs.readFileSync(process.argv[2], 'utf8'), sandbox);"
                "const G = sandbox.window.IODGis3D;"
                "const out = {};"
                "for (const [k, p] of [['hp', process.argv[3]], ['india', process.argv[4]]]) {"
                "  const fc = JSON.parse(fs.readFileSync(p, 'utf8'));"
                "  const res = G.buildMeshesFromGeoJSON(THREE, fc, {});"
                "  const item0 = res.items[0];"
                "  item0.mesh.updateMatrixWorld(true);"
                "  const rc = new THREE.Raycaster(new THREE.Vector3(item0.centroid[0], 10, item0.centroid[1]), new THREE.Vector3(0, -1, 0));"
                "  const hits = rc.intersectObject(item0.mesh, false);"
                "  const b0 = new THREE.Box3().setFromObject(item0.mesh);"
                "  out[k] = { expected: fc.features.length, built: res.items.length, verts: res.totalVertices, rayHit: hits.length > 0, finiteBox: Number.isFinite(b0.min.x) && Number.isFinite(b0.max.y) };"
                "  for (const it of res.items) { it.mesh.geometry.dispose(); it.mesh.material.dispose(); }"
                "}"
                "const bx = JSON.parse(fs.readFileSync(process.argv[5], 'utf8'));"
                "out.boundaryCount = bx.features.length;"
                "console.log(JSON.stringify(out));"
            )
            proc = subprocess.run(
                [
                    node,
                    "--input-type=module",
                    "-e",
                    js_esm,
                    Path("web/vendor/three.module.min.js").resolve().as_uri(),
                    str(Path("web/gis-3d.js").resolve()),
                    str(Path("web/data/himachal/assembly.geojson").resolve()),
                    str(Path("web/data/india/states.geojson").resolve()),
                    str(Path("web/data/himachal/boundary_explanations.geojson").resolve()),
                ],
                capture_output=True,
                text=True,
                check=True,
            )
            res = _json.loads(proc.stdout.strip())
            assert res["hp"]["built"] == res["hp"]["expected"] == 36
            assert res["hp"]["verts"] > 10_000 and res["hp"]["rayHit"] is True and res["hp"]["finiteBox"] is True
            assert res["india"]["built"] == res["india"]["expected"] == 36
            assert res["india"]["verts"] > 10_000 and res["india"]["rayHit"] is True and res["india"]["finiteBox"] is True
            assert res["boundaryCount"] > 0
    finally:
        srv.shutdown()
        srv.server_close()
