# India Open Delimitation

**Constitutional by Calculation: A Non-Discretionary Geospatial-Mathematical Protocol for Democratic Delimitation in India**

*Software licence: AGPL-3.0 · Physical Stack: BharAtlas CWC India-WRIS (CC0-1.0) + Google GEM-15 v1 (CC-BY-4.0) · 2027 EO Backbone: TESSERA v2.1 (CC0-1.0 / MIT) · Live App: [india-open-delimitation.vercel.app](https://india-open-delimitation.vercel.app) · Paper: [amit-kumar-india-open-delimitation.pdf](paper/amit-kumar-india-open-delimitation.pdf)*

India Open Delimitation replaces backroom line-drawing with an auditable, constitutionally adoptable calculation $M = \mathcal{F}(\mathcal{D}, \mathcal{R})$. Citizens and legislatures debate prospective, universal rules across three nested levels behind a geographic veil of ignorance; once census counts and open physical layers are frozen, the engine generates contiguous, named, and locally explainable districts, Assembly Constituencies (ACs), and Parliamentary Constituencies (PCs) with **zero manual boundary editing**.

---

## Verified 22-State & UT Full-Atom Benchmarks (`795.43M` Residents · `65.7%` of India)

All 22 releases below are compiled uniformly with **BharAtlas CWC India-WRIS** hydrography/sub-basins (`12` CC0-1.0 GeoParquet layers, `515.6 MB` nationwide) and **Google Research GEM-15 v1** stereo bare-earth terrain/structure height (`548` India `1°×1°` Cloud-Optimized BigTIFF `IFD 4` overviews, `495.8 MB` nationwide, sampled in `< 25 ms`/state via stdlib `zlib` HTTP Range reads).

| State / UT | Pop. (2011) | Atoms | LGD Dists | ESRE | Mean / Min IoU | ACs (Max Dev) | PCs (Max Dev) | Adj. SC PCs | ReCom $z_{\text{coh}}$ | Frozen SHA-256 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **Maharashtra** | `112,374,333` | `46,822` | `36 → 36` | `0` | `100.00%` / `100.00%` | `560` (`±9.77%`) | `112` (`±7.94%`) | `0` | `+3.96` | `30a3f31f...` |
| **Bihar** | `104,099,452` | `48,025` | `38 → 38` | `0` | `99.43%` / `89.24%` | `520` (`±9.99%`) | `104` (`±6.44%`) | `0` | `+2.35` | `45b097a6...` |
| **West Bengal** | `91,276,115` | `42,057` | `23 → 23` | `0` | `97.73%` / `59.28%` | `455` (`±9.98%`) | `91` (`±7.12%`) | `0` | `+3.01` | `42a5823f...` |
| **Tamil Nadu** | `72,147,030` | `18,106` | `38 → 38` | `0` | `99.18%` / `92.31%` | `360` (`±9.87%`) | `72` (`±7.28%`) | `0` | `+2.62` | `4f91a6ce...` |
| **Rajasthan** | `68,548,437` | `45,752` | `41 → 41` | `0` | `99.65%` / `94.62%` | `345` (`±9.99%`) | `69` (`±7.82%`) | `0` | `+3.01` | `ec0d4e72...` |
| **Karnataka** | `61,095,297` | `30,806` | `31 → 31` | `0` | `100.00%` / `100.00%` | `305` (`±9.99%`) | `61` (`±8.09%`) | `0` | `+3.58` | `a54b8dfa...` |
| **Gujarat** | `60,439,692` | `19,209` | `34 → 34` | `0` | `98.47%` / `77.95%` | `300` (`±10.00%`) | `60` (`±6.53%`) | `0` | `+3.62` | `e681de68...` |
| **Andhra Pradesh** | `49,627,185` | `19,031` | `26 → 26` | `0` | `100.00%` / `100.00%` | `250` (`±9.90%`) | `50` (`±7.21%`) | `0` | `+0.57` | `5606ec6d...` |
| **Telangana** | `34,953,592` | `11,194` | `33 → 33` | `0` | `96.84%` / `77.74%` | `175` (`±9.94%`) | `35` (`±8.06%`) | `0` | `+4.92` | `ad1f0779...` |
| **Kerala** | `33,406,061` | `2,013` | `14 → 14` | `0` | `99.90%` / `99.16%` | `165` (`±9.90%`) | `33` (`±9.13%`) | `0` | `+3.86` | `0a52fabb...` |
| **Assam** | `31,205,576` | `26,729` | `35 → 35` | `0` | `95.34%` / `69.24%` | `155` (`±9.95%`) | `31` (`±7.41%`) | `0` | `+3.13` | `db2966e5...` |
| **Punjab** | `27,743,338` | `13,226` | `23 → 23` | `0` | `97.83%` / `85.78%` | `140` (`±9.94%`) | `28` (`±6.63%`) | `0` | `+1.94` | `070086b8...` |
| **NCT of Delhi** | `16,787,941` | `922` | `13 → 13` | `0` | `97.92%` / `85.32%` | `85` (`±9.96%`) | `17` (`±6.34%`) | `0` | `+2.13` | `c1c42c3a...` |
| **Jammu & Kashmir** | `12,267,013` | `6,584` | `22 → 20` | `0` | `93.49%` / `74.97%` | `60` (`±9.48%`) | `12` (`±6.98%`) | `0` | `+3.80` | `71fc73dc...` |
| **Himachal Pradesh** | `6,864,602` | `20,718` | `12 → 12` | `1` | `94.26%` / `69.16%` | `36` (`±9.89%`) | `7` (`±8.92%`) | `0` | `+2.31` | `f1124e29...` |
| **Tripura** | `3,673,917` | `964` | `8 → 8` | `0` | `80.72%` / `66.29%` | `20` (`±7.95%`) | `4` (`±2.18%`) | `0` | `+1.71` | `e95d2a13...` |
| **Meghalaya** | `2,966,889` | `6,866` | `12 → 7` | `0` | `82.94%` / `59.64%` | `15` (`±9.88%`) | `3` (`±3.25%`) | `0` | `+1.62` | `77d477dc...` |
| **Manipur** | `2,855,794` | `2,654` | `16 → 9` | `0` | `73.37%` / `59.99%` | `15` (`±9.69%`) | `3` (`±5.27%`) | `0` | `+2.27` | `d9633287...` |
| **Arunachal Pradesh** | `1,383,727` | `5,616` | `27 → 6` | `2` | `94.52%` / `83.49%` | `8` (`±8.90%`) | `1` (`±0.00%`) | `0` | `0.00` (1 PC) | `24a84419...` |
| **Chandigarh** | `1,055,450` | `78` | `1 → 1` | `0` | `100.00%` / `100.00%` | `5` (`±6.33%`) | `1` (`±0.00%`) | `0` | `0.00` (1 PC) | `825dc536...` |
| **Andaman & Nicobar** | `380,581` | `740` | `3 → 2` | `1` | `100.00%` / `100.00%` | `3` (`±4.65%`) | `1` (`±0.00%`) | `0` | `0.00` (1 PC) | `95cb8eee...` |
| **Ladakh** | `274,289` | `243` | `2 → 2` | `2` | `100.00%` / `100.00%` | `2` (ESRE) | `1` (`±0.00%`) | `0` | `0.00` (1 PC) | `6f24514b...` |
| **22-State Total** | **`795,426,311`** | **`368,355`** | **`488 → 452`** | **`6`** | **`73.4–100.0%`** | **`3,979`** | **`796`** | **`0`** | **All Neutral** | **22 Verified** |

---

## Live Platform Features (`web/`)

- **Whole-India 36-State & UT Landing Map (`/` & `/india`):**
  - Displays all **36 official Indian States & Union Territories** with Census 2011 (`1.21B`) and 2026 projected (`1.43B`) populations, live AC Target and ACs-per-PC sliders, and one-click All-India Shapefile export.
  - Clicking **any of the 22 deep-solved states & UTs** opens its full geospatial workbench (`/state/bihar`, `/state/kerala`, `/state/ladakh`, `/state/andaman-nicobar`, etc.); clicking **any of the remaining 14 states/UTs** opens an interactive explorer with official state borders, current official ECI Parliamentary Constituencies, live seat approximator, and Shapefile export.
- **BharAtlas CWC India-WRIS Hydrography + Google GEM-15 v1 Terrain (`src/open_delimitation/bharatlas.py`, `gem15.py`):**
  - Replaces noisy OSM rivers with authoritative Central Water Commission **India-WRIS rivers, wide river polygons, basins, sub-basins, and canals**, alongside MoRTH National Highways, Indian Railways, Bharatmaps wildlife corridors, Ramsar wetlands, and Fifth/Sixth Scheduled Areas.
  - Streams Google Research **GEM-15 v1** (`15m` stereo DSM/DTM) `IFD 4` overviews via public GCS HTTP Range reads (`~496 MB` for all of India, `< 25 ms`/state, zero extra libraries) to compute bare-earth elevation, terrain slope, steep-ridge edge barriers, and urban canopy/structure height.
- **Live Interactive Factor Simulator & Boundary Rerun (`web/simulator.js`):**
  - Adjust AC Target Population, ACs per PC ratio, Parity Tolerance (`±5%–±15%`), ESRE thresholds/mode (`Standard`, `Strict`, `Off`), Objective Weights (`Parity`, `Admin`, `Natural Barriers`, `7th Schedule`), Women's rotation cycle (`1 / 2 / 3`), or 4 presets—then click **Rerun Simulation & Redraw Map** to execute the 4-stage engine deterministically inside the browser (`1–45 ms`), redraw live boundaries, inspect diffs, and download simulated ESRI Shapefiles (`.shp.zip`).
- **Client-Side History API Routing & Deep Linking (`vercel.json` + `web/app.js`):**
  - Every navigation updates the browser URL cleanly via `history.pushState` / `replaceState` / `popstate`: `/`, `/india`, `/state/<slug>`, `/state/<slug>/<section>`, and query parameters (`?tier=...&compare=...&basemap=...&district=...`), with Vercel SPA rewrites ensuring `F5` refresh on any subpath never 404s.
- **13 Switchable Basemaps (Default: Google Hybrid `lyrs=y`) + Swipe Split + Shapefiles (`web/shp-export.js`):**
  - Google Hybrid (`lyrs=y`), Roadmap (`lyrs=m`), Satellite (`lyrs=s`), Terrain (`lyrs=p`), Google Labels Top Overlay (`lyrs=h`), CARTO Voyager (authenticated via server-side `CARTO_API_KEY` proxy), Dark Matter No-Labels (`Screen`/`Multiply` blend modes), Positron, OpenTopoMap, OSM, Esri Topo/Hillshade, and ISRO Bhuvan NUIS 10K WMS.

---

## Quickstart & Testing

```bash
# 1. Install environment
uv sync

# 2. Run & independently verify any of the 22 full-atom states & UTs
uv run open-delimitation run bihar
uv run open-delimitation verify runs/releases/bihar-v1 --datapack runs/datapacks/bihar

# 3. Rebuild Whole-India 36-state overview & compact live simulation graphs
uv run python scripts/build_india_overview_and_sim.py

# 4. Launch the interactive browser workbench locally
uv run open-delimitation serve --port 8765

# 5. Run full constitutional anti-abuse, 22-state invariant, SPA routing & SHA-256 shard-replay suite
uv run pytest -v
```
