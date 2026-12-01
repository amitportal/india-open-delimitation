# India Open Delimitation

**Constitutional by Calculation: A Non-Discretionary Geospatial-Mathematical Protocol for Democratic Delimitation in India**

*Software licence: AGPL-3.0 · 2027 EO Backbone: TESSERA v2.1 (CC0-1.0 / MIT) · Live App: [india-open-delimitation.vercel.app](https://india-open-delimitation.vercel.app) · Paper: [paper/main.pdf](paper/main.pdf)*

India Open Delimitation replaces backroom line-drawing with an auditable, constitutionally adoptable calculation $M = \mathcal{F}(\mathcal{D}, \mathcal{R})$. Citizens and legislatures debate prospective, universal rules across three nested levels behind a geographic veil of ignorance; once census counts and public geospatial layers are frozen, the engine generates contiguous, named, and locally explainable districts, Assembly Constituencies (ACs), and Parliamentary Constituencies (PCs) with **zero manual boundary editing**.

---

## Verified Four-State Empirical Benchmarks (`251.83M` Residents · `~20.8%` of India)

| Metric | Maharashtra | Tamil Nadu | Gujarat | Himachal Pradesh |
|---|---:|---:|---:|---:|
| Census 2011 Population (100% conserved) | `112,374,333` | `72,147,030` | `60,439,692` | `6,864,602` |
| Geographic Atoms / Planar Edges | `46,822` / `138,496` | `18,106` / `54,213` | `19,209` / `57,061` | `20,718` / `63,550` |
| Current LGD Districts | `36` | `38` | `34` | `12` |
| ESRE Certified Sparse Districts | `0` | `0` | `0` | `1` (`Lahaul & Spiti`) |
| Mean / Min District Area Overlap (IoU) | `99.94%` / `99.06%` | `99.10%` / `92.31%` | `97.37%` / `75.87%` | `94.18%` / `70.94%` |
| Mean Internal Perimeter Retained | `99.23%` | `96.69%` | `92.80%` | `91.14%` |
| Population Transferred Across Districts | `17,880` (`0.02%`) | `212,855` (`0.30%`) | `485,129` (`0.80%`) | `243,273` (`3.54%`) |
| Assembly Seats (Current ECI → Proposed) | `288 → 560` | `234 → 360` | `182 → 300` | `68 → 36` (`35+1`) |
| Non-ESRE AC Max Deviation | `±9.82%` | `±9.98%` | `±9.99%` | `±9.96%` |
| Gram Panchayat Splits | `67` | `46` | `24` (`99.84%` intact) | `42` |
| Parliament Seats (Current ECI → Proposed) | `48 → 112` | `39 → 72` | `26 → 60` | `4 → 7` |
| Nested PC Max Deviation | `±7.41%` | `±7.89%` | `±8.50%` | `±6.57%` |
| Post-Freeze AC (ST / SC / Women) | `52 / 66 / 188` | `4 / 72 / 121` | `44 / 20 / 101` | `2 / 9 / 13` |
| Post-Freeze PC (ST / SC / Women) | `10 / 13 / 39` | `1 / 14 / 25` | `9 / 4 / 21` | `0 / 2 / 3` |
| Adjacent SC Parliamentary Pairs | `0` | `0` | `0` | `0` |
| Counterfactual Boundary Cards (Barriers) | `1,564` (`263`) | `982` (`79`) | `806` (`120`) | `85` (`22`) |
| ReCom Neutrality (`high_st` $z$-score) | `z = 0.00` | `z = 0.00` | `z = 0.00` | `z = 0.00` |
| ReCom 7th-Schedule Cohesion ($z$-score) | `z = +2.09` | `z = +2.93` | `z = +1.10` | `z = +3.12` |
| Frozen Assignment Digest (SHA-256) | `e8abcb0d...6411ca1` | `901699a5...7c0d2449` | `3c6bcfd3...35e8a` | `3cb90f9c...726122` |
| End-to-End Deterministic Runtime | `131.09 s` | `47.47 s` | `119.47 s` | `58.54 s` |

---

## Interactive Browser Workbench Features (`web/`)

- **13 Switchable Basemaps (Default: Google Hybrid Satellite + Labels):**
  - Google Hybrid (`lyrs=y`, default so village, town, road, and river labels remain visible inside boundaries), Google Roadmap (`lyrs=m`), Google Satellite (`lyrs=s`), Google Terrain (`lyrs=p`), plus optional **Google Labels Top Overlay (`lyrs=h`)**;
  - CARTO Voyager (authenticated via server-side `CARTO_API_KEY` proxy from `.env` / Vercel env vars, with seamless public fallback), CartoDB Dark Matter No-Labels (`Screen` / `Multiply` blend-mode ready), CartoDB Positron Light All, CartoDB Dark Matter All;
  - OpenTopoMap, OpenStreetMap, Esri World Topo Map, Esri World Hillshade, and **ISRO NRSC Bhuvan NUIS 10K Urban LULC WMS**.
- **Current vs. Proposed Boundary Comparison:**
  - Switch seamlessly between **Overlay Current ECI / LGD Borders**, **Interactive Swipe Split Curtain (Current | Proposed)**, **Proposed Only**, and **Current ECI / LGD Only**, with precomputed overlapping current ECI seat percentages inside every constituency inspector card.
- **Instant Client-Side ESRI Shapefile (`.shp.zip`) & GeoJSON Exports (`web/shp-export.js`):**
  - Download standards-compliant WGS84 ESRI Shapefiles (`.shp`, `.shx`, `.dbf`, `.prj`, `.cpg`, and SHA-256 provenance) for **entire states** (all 6 Proposed + Current layers in one `.zip`, or per layer), **any specific district** (Proposed vs. Current District + nested ACs), or **any individual AC or PC** (with overlapping current ECI seats).

---

## Core Design Pillars

1. **Population-Parity Lower Houses + Objective Sparse-Region Exception (ESRE):**
   - Lower houses target `200,000` residents per AC and `1,000,000` per PC within `±10%` parity (reserving non-population state/cultural representation for a future directly elected Senate alongside Rajya Sabha).
   - Replaces manipulable "1 seat per district" floors with the four-metric physical **ESRE** certificate, automatically certifying only trans-Himalayan `Lahaul & Spiti` across all 120 tested districts while defeating pocket-district creation.
2. **Current LGD Borders + Overlap-Constrained District Adjustment:**
   - Starts from current LGD administrative borders, keeps every District HQ and State Capital anchored, resolves detached legacy enclaves, and preserves **Area IoU `>= 55%`** (`94.18%` to `99.94%` mean across 120 districts) while tracking **internal inter-district perimeter** separately from coastlines and international borders.
3. **Six-Vector Constitutional Anti-Abuse Firewall (`src/open_delimitation/firewall.py`):**
   - Zero manual line-editing API; electoral/party/Form-20/booth/religion/caste schema blocker; SC/ST strictly blind until SHA-256 freeze; canonical 64-bit Morton (EPSG:7755) tie-breaking; physical ESRE gate; idempotent Level-3 anti-astroturfing docket.
4. **2027 Open-Weight EO Stack (`TESSERA v2.1`) & 2026 Operational Fallback:**
   - Four-level nested Governance-LULC taxonomy ([spec/lulc-nested-2027.yaml](spec/lulc-nested-2027.yaml)) anchored on **TESSERA v2.1 compressed Matryoshka pixel-wise 10m embeddings** (CC0-1.0 / MIT, distilled from `geotessera/TESSERA-V-2.0-2B-Teacher`, explicitly excluding closed-weight AlphaEarth; `$0–$15` Zarr streaming or `< $180` sovereign GPU re-inference — see [spec/compute-2027-national-budget.md](spec/compute-2027-national-budget.md)).

---

## Repository Structure

- `paper/` — Publication-grade LaTeX manuscript ([main.tex](paper/main.tex), [main.pdf](paper/main.pdf), [references.bib](paper/references.bib)) and 4-state vector PDF figures (`paper/figures/`).
- `spec/` — Machine-readable constitutional rulebooks (`rules-india-v1.yaml`, `state-maharashtra-v1.yaml`, `state-tamilnadu-v1.yaml`, `state-gujarat-v1.yaml`, `state-himachal-v1.yaml`), 4-level nested LULC schema (`lulc-nested-2027.yaml`), and 2027 TESSERA v2.1 compute budget.
- `src/open_delimitation/` — Clean-sheet Python engine, firewall, solvers, CLI, distributed runner, and local workbench server.
- `web/` — Interactive 4-state browser workbench (including `shp-export.js`, `paper.pdf`, and compact `web/data/{maharashtra,tamilnadu,gujarat,himachal}/`).
- `api/` & `vercel.json` — Stdlib-only Vercel Python serverless API (serving `/api/states`, `/api/config`, `/api/tile/carto-voyager/...`, and `/api/docket`) configured for direct GitHub-to-Vercel deployment.
- `runner/` & `.github/workflows/delimitation-runner.yml` — Content-addressed distributed shard runner (`Dockerfile`, `hf-job.yaml`).
- `tests/` — Automated `pytest` suite covering the firewall, ESRE, all 4 verified state releases, web/CARTO API, and exact SHA-256 deterministic shard replay.

---

## Quickstart & Vercel Deployment

```bash
# 1. Install environment
uv sync

# 2. Run & independently verify any of the 4 states (gujarat, himachal, tamilnadu, maharashtra)
uv run open-delimitation run tamilnadu
uv run open-delimitation verify runs/releases/tamilnadu-v1 --datapack runs/datapacks/tamilnadu

# 3. Launch the interactive browser workbench locally (reads CARTO_API_KEY from .env if set)
uv run open-delimitation serve --port 8765

# 4. Run full constitutional anti-abuse, 4-state invariant, and SHA-256 shard-replay test suite
uv run pytest -v
```

### Deploying Directly from GitHub to Vercel

1. Connect this GitHub repository (`amitportal/india-open-delimitation`) in the Vercel project settings for `india-open-delimitation.vercel.app` (root `vercel.json` automatically configures `"outputDirectory": "web"` and `/api/*` serverless routes).
2. Add optional environment variable `CARTO_API_KEY` in Vercel Project Settings → Environment Variables to activate authenticated CARTO Voyager tiles via `/api/tile/carto-voyager/{z}/{x}/{y}.png`.
