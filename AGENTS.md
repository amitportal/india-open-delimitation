# AGENTS.md — AI Coding & Contributor Guide for India Open Delimitation

This guide helps developers and AI coding agents understand, extend, audit, and run **India Open Delimitation** (`AGPL-3.0`) safely without violating its constitutional, mathematical, or anti-capture invariants.

---

## 1. Core Architectural Principle

**Humans deliberate on universal prospective rules (`spec/`); deterministic software executes maps impartially (`src/open_delimitation/`).**

Every change you make must preserve two hard boundaries:
1. **Zero manual line-drawing or locality overrides.** Never add code that hardcodes specific constituencies, politicians, or state-specific exceptions into the solver.
2. **Constitutional Data Firewall (`src/open_delimitation/firewall.py`).** Boundary generation (Stages 0–3) must ONLY consume open physical geography, census headcounts, administrative hierarchies, and public physical service hubs.
   - **Hard-blocked everywhere:** election results, Form 20 booth tallies, party vote shares, voter rolls, incumbent addresses, self-reported village survey scores (e.g., Mission Antyodaya), religious columns, and non-statutory caste fields.
   - **Blocked during Stages 0–3, permitted strictly post-freeze in Stage 4 (`reserve.py`):** `sc_pop` and `st_pop`.

---

## 2. Non-Negotiable Verification Invariants

Every state release in `runs/releases/<slug>-v1/` and `web/data/<slug>/` is verified by `open-delimitation verify` and `tests/test_releases.py`:

| Invariant | Requirement | Enforced In |
|---|---|---|
| **Population conservation** | Exact sum conserved across atoms → districts → ACs → PCs | `pipeline.py`, `test_releases.py` |
| **Planar contiguity** | Single connected component (`EPSG:7755`) for every district, AC, and PC | `districts.py`, `solver_ac.py`, `solver_pc.py` |
| **Population parity** | All non-ESRE ACs and all PCs strictly within `±10.0%` of state mean (`200k` AC / `1M` PC nominal, `5` whole ACs per PC) | `solver_ac.py`, `solver_pc.py` |
| **Objective ESRE gate** | Under-populated frontier seats require all 4 physical criteria (sparsity/terrain, `>=180 min` worst-season travel, `>=70%` natural barrier, `>=65%` outvoted risk) — never state-name allowlists | `esre.py`, `test_esre.py` |
| **District continuity** | `>=55%` minimum district area overlap IoU (after Stage-0 tiny-district consolidation) | `districts.py` |
| **Post-freeze reservations** | Deterministic ST/SC/Women's 1/3 allocation strictly after boundary SHA-256 freeze; **`0` adjacent SC PC pairs** | `reserve.py` |
| **Neutral impartiality audit** | ReCom Markov-chain ensemble audit verifying no demographic packing/cracking and strong Seventh Schedule cohesion | `ensemble.py` |
| **Anti-astroturfing civic intake** | Natural-language submissions in 13 Indian languages + English parsed by Civic SLM, partisan/rigging attempts rejected (`HTTP 422`), duplicate floods merged idempotently | `civic_slm.py`, `firewall.py`, `test_civic_slm.py` |

---

## 3. Repository Map

- `spec/` — Three-tier declarative YAML rulebooks:
  - `rules-india-v1.yaml`: National constitutional defaults & hard caps.
  - `state-<slug>-v1.yaml` (36 files): Per-state ecological & administrative profiles.
  - `lulc-nested-2027.yaml` & `compute-2027-national-budget.md`: 14-class Governance-LULC taxonomy & Post-2027 Census + TESSERA v2.1 (`500m`/`2km` habitation ring) specification.
- `src/open_delimitation/` — Core Python package (`Python 3.12+`):
  - `cli.py` — Unified CLI (`fetch`, `build-datapack`, `run`, `verify`, `parse-submission`, `serve`).
  - `bharatlas.py` & `datapack.py` — Unified public-data loader & planar graph compiler (Esri India `IAB2024`, LGD GP crosswalk, 23 BharAtlas CC0/CC-BY GeoParquets, DAHD 20th Livestock Census, Data.gov.in/Agmarknet APMC mandis, NIC HealthGIS, UDISE+ schools, Google `GEM-15`, OSM).
  - `firewall.py` — Column allowlist/blocklist, Morton Z-order ID invariance, and Level-3 civic docket anti-astroturfing compiler.
  - `esre.py` — Objective 4-criterion physical Sparse-Reachability Exception evaluator.
  - `districts.py` — Stage 0 (tiny-district consolidation & enclave attachment) + Stage 1 (GP-intact CP-SAT district overlap MIP).
  - `solver_ac.py` & `solver_pc.py` — Stage 2 (asymmetric hub–hinterland AC partitioning) & Stage 3 (exact nested PC CP-SAT).
  - `reserve.py`, `ensemble.py`, `explain.py`, `naming.py`, `lulc.py` — Stage 4 post-freeze reservations, ReCom neutral audit, counterfactual border explanation cards, deterministic seat naming, and Governance-LULC scoring.
  - `civic_slm.py` — 13-language civic submission parser & anti-rigging classifier.
  - `server.py`, `runner.py`, `pipeline.py` — Local HTTP server, deterministic distributed volunteer shard runner, and end-to-end orchestrator.
- `scripts/` — Reusable framework utilities:
  - `prepare_public_sources.py` — Builds clean public reference Parquets in `runs/public-sources/` from live public endpoints.
  - `run_all_36.py` — Memory-safe parallel/sequential batch runner across all 36 States & UTs.
  - `build_india_overview_and_sim.py` — Generates `web/data/india/` overview bundles and per-state `sim_graph.json` for the in-browser live simulator.
  - `build_explainer_data.py` — Builds `web/data/india/explainer.json` from verified `web/data/` releases and `spec/rules-india-v1.yaml` for the 8-chapter citizen explainer.
  - `verify_public_ast.py` — Runs Python AST, HTML DOM AST, Node V8 JS AST (`vm.Script`), and V8 ES-module linker (`vm.SourceTextModule`) checks across all public files.
  - `train_and_publish_civic_slm.py` — Reproducible fine-tuning pipeline for the 0.5B multilingual Civic SLM (`Qwen2.5-0.5B`).
- `data/dataverse-manifest.json` — Verified SHA-256 manifest pointing `open-delimitation fetch --dataverse` to Harvard Dataverse (`doi:10.7910/DVN/2ONWIA`).
- `web/` & `api/` — Zero-build vanilla HTML/CSS/JS + Leaflet interactive 36-state portal (`web/app.js`, `web/simulator.js`, `web/shp-export.js`, `web/explainer/` 8-chapter ES-module citizen lab, `web/data/<slug>/`) and zero-dependency Vercel serverless API (`api/index.py`, `api/civic_gazetteer.json`).
- `runner/` — Distributed volunteer verification worker specs.
- `tests/` — Complete 60-test constitutional verification, firewall, ESRE, multilingual civic SLM, web API, and deterministic runner suite.

---

## 4. Common Developer & Agent Workflows

```bash
# Install dependencies (creates .venv via uv)
uv sync

# Fetch verified replication datapacks from Harvard Dataverse (with SHA-256 check)
uv run open-delimitation fetch --dataverse
# Or fetch directly from live public upstream endpoints for a single state
uv run open-delimitation fetch --live --state himachal

# Compile a state's planar graph datapack from public sources
uv run open-delimitation build-datapack himachal

# Run deterministic delimitation + ReCom neutral audit + export web layers
uv run open-delimitation run himachal --recom-steps 250 --export-web

# Independently verify all constitutional & mathematical invariants
uv run open-delimitation verify runs/releases/himachal-v1 --datapack runs/datapacks/himachal

# Rebuild the All-India overview and in-browser simulator graphs after rule/state updates
uv run python scripts/build_india_overview_and_sim.py

# Test multilingual civic intake & anti-rigging firewall
uv run open-delimitation parse-submission "सुपौल जिले में कोसी नदी पर नया पक्का सड़क पुल बन चुका है।"

# Launch local interactive workbench
uv run open-delimitation serve --port 8765

# Run the full test suite (always run before committing!)
uv run pytest -v
```

---

## 5. Extending the Framework Safely

- **Testing new universal rules:** Modify weights, tolerances, or quotas in `spec/rules-india-v1.yaml` (or a state ecological profile in `spec/state-<slug>-v1.yaml`), re-run `open-delimitation run <slug> --export-web`, verify via `open-delimitation verify`, rebuild `web/data/india/` via `scripts/build_india_overview_and_sim.py`, and run `uv run pytest -v`.
- **Upgrading to Census 2027 / TESSERA v2.1:** Keep the exact `atoms.parquet` / `edges.parquet` contract in `src/open_delimitation/datapack.py` (`morton`, `perimeter_m`, `has_high_pass`, `sc_pop`, `st_pop`, `apmc_hub_id`, `health_hub_id`, `school_hub_id`, LULC vector columns) and pass all newly ingested tables through `verify_clean_columns()` in `firewall.py`.
- **Extending the web workbench (`web/`):** No bundler or Node build step is required; keep `web/` zero-build ES6/Leaflet so anyone can audit or host it statically, and keep `api/index.py` zero-external-dependency Python stdlib for fast Vercel cold starts.
- **Never commit:** `runs/`, `.env`, `.local/`, `.archive/`, or any proprietary/unverified datasets. Keep all inputs 100% open, firewall-verified, and hash-reproducible.

---

## 6. Citizen Explainer Baseline (`/how-it-works#citizen-lab`)

- **Canonical public explainer:** The 8-chapter plain-language story (`Neighbours → Boundary → Bridge → Population → Distance → Grouping → Hearing → Results`) in `web/explainer/` at `/how-it-works#citizen-lab` is the canonical public explainer for the platform. Treat the redesigned portfolio lab (`amitportal.github.io/#lab-delimitation`) as the minimum copy, clarity, and UX floor — future edits should improve on it, never regress it.
- **Clear fictional vs. real distinction:** Chapters 1–4 use a clearly labelled illustrative Three.js mountain valley (with a 2D poster fallback when WebGL is unavailable); Chapters 5–8 display real research outputs.
- **Single data pipeline & spec-driven rules:** All real numbers and polygons in the explainer must come exclusively from `scripts/build_explainer_data.py` → `web/data/india/explainer.json`, and all ESRE gate thresholds (`esre_thresholds`) must be read from `spec/rules-india-v1.yaml` rather than hardcoded in JS.
- **Isolated `cl-` namespace:** Keep all explainer CSS classes prefixed with `cl-` and DOM IDs prefixed with `cl` (scoped under `#citizen-lab`) so styles never collide with the deeper walkthrough sections, and keep `web/how-it-works.html` and `web/what-is-a-constituency.html` byte-identical.
- **Required AST + V8 verification:** After any change to `web/`, `scripts/`, or `api/`, verify with:
  ```bash
  uv run --with nodejs-wheel-binaries python scripts/verify_public_ast.py --strict-copy
  ```
