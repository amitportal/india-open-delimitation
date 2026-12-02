# India Open Delimitation

**Constitutional by Calculation: A Non-Discretionary Geospatial-Mathematical Protocol for Democratic Delimitation in India**

*Software licence: AGPL-3.0 · Physical Stack: BharAtlas CWC India-WRIS (CC0-1.0) + Google GEM-15 v1 (CC-BY-4.0) · 2027 EO Backbone: TESSERA v2.1 (CC0-1.0 / MIT) · Live App: [india-open-delimitation.vercel.app](https://india-open-delimitation.vercel.app) · Paper: [amit-kumar-india-open-delimitation.pdf](paper/amit-kumar-india-open-delimitation.pdf)*

India Open Delimitation replaces backroom line-drawing with an auditable, constitutionally adoptable calculation $M = \mathcal{F}(\mathcal{D}, \mathcal{R})$. Citizens and legislatures debate prospective, universal rules across three nested levels behind a geographic veil of ignorance; once census counts and open physical layers are frozen, the engine generates contiguous, named, and locally explainable districts, Assembly Constituencies (ACs), and Parliamentary Constituencies (PCs) with **zero manual boundary editing**.

---

## Verified 36-State & UT Full-Atom Benchmarks (`1.211B` Residents · `100.0%` of India)

All 36 releases below are compiled uniformly with **BharAtlas CWC India-WRIS** hydrography/sub-basins (`12` CC0-1.0 GeoParquet layers, `515.6 MB` nationwide) and **Google Research GEM-15 v1** stereo bare-earth terrain/structure height (`548` India `1°×1°` Cloud-Optimized BigTIFF `IFD 4` overviews, `495.8 MB` nationwide, sampled in `< 25 ms`/state via stdlib `zlib` HTTP Range reads).

| State / UT | Pop. (2011) | Atoms | LGD Dists | ESRE | Mean / Min IoU | ACs (Max Dev) | PCs (Max Dev) | Adj. SC PCs | ReCom $z_{\text{coh}}$ | Frozen SHA-256 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **Uttar Pradesh** | `199,812,341` | `110,030` | `75 → 75` | `0` | `99.85%` / `94.20%` | `1000` (`±9.96%`) | `200` (`±8.16%`) | `0` | `+2.30` | `b766d801...` |
| **Maharashtra** | `112,374,333` | `46,822` | `36 → 36` | `0` | `100.00%` / `100.00%` | `560` (`±9.77%`) | `112` (`±7.94%`) | `0` | `+3.96` | `30a3f31f...` |
| **Bihar** | `104,099,452` | `48,025` | `38 → 38` | `0` | `99.43%` / `89.24%` | `520` (`±9.99%`) | `104` (`±6.44%`) | `0` | `+2.35` | `45b097a6...` |
| **West Bengal** | `91,276,115` | `42,057` | `23 → 23` | `0` | `97.73%` / `59.28%` | `455` (`±9.98%`) | `91` (`±7.12%`) | `0` | `+3.01` | `42a5823f...` |
| **Madhya Pradesh** | `72,626,809` | `58,034` | `55 → 55` | `0` | `98.82%` / `79.95%` | `365` (`±9.99%`) | `73` (`±7.50%`) | `0` | `+2.21` | `6c0bb84e...` |
| **Tamil Nadu** | `72,147,030` | `18,106` | `38 → 38` | `0` | `99.18%` / `92.31%` | `360` (`±9.87%`) | `72` (`±7.28%`) | `0` | `+2.62` | `4f91a6ce...` |
| **Rajasthan** | `68,548,437` | `45,752` | `41 → 41` | `0` | `99.65%` / `94.62%` | `345` (`±9.99%`) | `69` (`±7.82%`) | `0` | `+3.01` | `ec0d4e72...` |
| **Karnataka** | `61,095,297` | `30,806` | `31 → 31` | `0` | `100.00%` / `100.00%` | `305` (`±9.99%`) | `61` (`±8.09%`) | `0` | `+3.58` | `a54b8dfa...` |
| **Gujarat** | `60,439,692` | `19,209` | `34 → 34` | `0` | `98.47%` / `77.95%` | `300` (`±10.00%`) | `60` (`±6.53%`) | `0` | `+3.62` | `e681de68...` |
| **Andhra Pradesh** | `49,627,185` | `19,031` | `26 → 26` | `0` | `100.00%` / `100.00%` | `250` (`±9.90%`) | `50` (`±7.21%`) | `0` | `+0.57` | `5606ec6d...` |
| **Odisha** | `41,974,218` | `53,361` | `30 → 30` | `0` | `98.04%` / `73.35%` | `210` (`±9.98%`) | `42` (`±7.16%`) | `0` | `+2.69` | `041c3946...` |
| **Telangana** | `34,953,592` | `11,194` | `33 → 33` | `0` | `96.84%` / `77.74%` | `175` (`±9.94%`) | `35` (`±8.06%`) | `0` | `+4.92` | `ad1f0779...` |
| **Kerala** | `33,406,061` | `2,013` | `14 → 14` | `0` | `99.90%` / `99.16%` | `165` (`±9.90%`) | `33` (`±9.13%`) | `0` | `+3.86` | `0a52fabb...` |
| **Jharkhand** | `32,988,134` | `33,043` | `24 → 24` | `0` | `96.78%` / `75.63%` | `165` (`±9.98%`) | `33` (`±7.16%`) | `0` | `+3.00` | `a258fd7a...` |
| **Assam** | `31,205,576` | `26,729` | `35 → 35` | `0` | `95.34%` / `69.24%` | `155` (`±9.95%`) | `31` (`±7.41%`) | `0` | `+3.13` | `db2966e5...` |
| **Punjab** | `27,743,338` | `13,226` | `23 → 23` | `0` | `97.83%` / `85.78%` | `140` (`±9.94%`) | `28` (`±6.63%`) | `0` | `+1.94` | `070086b8...` |
| **Chhattisgarh** | `25,545,198` | `21,395` | `33 → 32` | `0` | `93.86%` / `75.42%` | `130` (`±10.00%`) | `26` (`±5.68%`) | `0` | `+2.82` | `8dcf8187...` |
| **Haryana** | `25,351,462` | `7,346` | `22 → 22` | `0` | `98.31%` / `84.18%` | `125` (`±9.98%`) | `25` (`±8.25%`) | `0` | `+3.94` | `da80b128...` |
| **NCT of Delhi** | `16,787,941` | `922` | `13 → 13` | `0` | `97.92%` / `85.32%` | `85` (`±9.96%`) | `17` (`±6.34%`) | `0` | `+2.13` | `c1c42c3a...` |
| **Jammu & Kashmir** | `12,267,013` | `6,584` | `22 → 20` | `0` | `93.49%` / `74.97%` | `60` (`±9.48%`) | `12` (`±6.98%`) | `0` | `+3.80` | `71fc73dc...` |
| **Uttarakhand** | `10,086,292` | `17,190` | `13 → 13` | `0` | `93.32%` / `76.24%` | `50` (`±8.91%`) | `10` (`±5.81%`) | `0` | `+3.74` | `4b253fd6...` |
| **Himachal Pradesh** | `6,864,602` | `20,718` | `12 → 12` | `1` | `94.26%` / `69.16%` | `36` (`±9.89%`) | `7` (`±8.92%`) | `0` | `+2.31` | `f1124e29...` |
| **Tripura** | `3,673,917` | `964` | `8 → 8` | `0` | `80.72%` / `66.29%` | `20` (`±7.95%`) | `4` (`±2.18%`) | `0` | `+1.71` | `e95d2a13...` |
| **Meghalaya** | `2,966,889` | `6,866` | `12 → 7` | `0` | `82.94%` / `59.64%` | `15` (`±9.88%`) | `3` (`±3.25%`) | `0` | `+1.62` | `77d477dc...` |
| **Manipur** | `2,855,794` | `2,654` | `16 → 9` | `0` | `73.37%` / `59.99%` | `15` (`±9.69%`) | `3` (`±5.27%`) | `0` | `+2.27` | `d9633287...` |
| **Nagaland** | `1,978,502` | `1,471` | `17 → 6` | `0` | `90.76%` / `78.04%` | `10` (`±8.21%`) | `2` (`±3.17%`) | `0` | `+0.58` | `452a47e5...` |
| **Goa** | `1,458,545` | `448` | `2 → 2` | `0` | `100.00%` / `100.00%` | `7` (`±6.29%`) | `1` (`±0.00%`) | `0` | `0.00` (1 PC) | `eb1f6264...` |
| **Arunachal Pradesh** | `1,383,727` | `5,616` | `27 → 6` | `2` | `94.52%` / `83.49%` | `8` (`±8.90%`) | `1` (`±0.00%`) | `0` | `0.00` (1 PC) | `24a84419...` |
| **Puducherry** | `1,247,953` | `168` | `2 → 2` | `0` | `100.00%` / `100.00%` | `6` (`±7.50%`) | `1` (`±0.00%`) | `0` | `0.00` (1 PC) | `c6c6e733...` |
| **Mizoram** | `1,097,206` | `874` | `11 → 2` | `0` | `98.07%` / `97.98%` | `5` (`±9.55%`) | `1` (`±0.00%`) | `0` | `0.00` (1 PC) | `372637c1...` |
| **Chandigarh** | `1,055,450` | `78` | `1 → 1` | `0` | `100.00%` / `100.00%` | `5` (`±6.33%`) | `1` (`±0.00%`) | `0` | `0.00` (1 PC) | `825dc536...` |
| **Sikkim** | `610,577` | `462` | `6 → 2` | `1` | `100.00%` / `100.00%` | `4` (`±5.03%`) | `1` (`±0.00%`) | `0` | `0.00` (1 PC) | `b0d1f52e...` |
| **Dadra & Nagar Haveli and Daman & Diu** | `586,956` | `120` | `3 → 1` | `0` | `100.00%` / `100.00%` | `3` (`±6.48%`) | `1` (`±0.00%`) | `0` | `0.00` (1 PC) | `d305ed85...` |
| **Andaman & Nicobar Islands** | `380,581` | `740` | `3 → 2` | `1` | `100.00%` / `100.00%` | `3` (`±4.65%`) | `1` (`±0.00%`) | `0` | `0.00` (1 PC) | `95cb8eee...` |
| **Ladakh** | `274,289` | `243` | `2 → 2` | `2` | `100.00%` / `100.00%` | `2` (ESRE) | `1` (`±0.00%`) | `0` | `0.00` (1 PC) | `6f24514b...` |
| **Lakshadweep** | `64,473` | `26` | `1 → 1` | `1` | `100.00%` / `100.00%` | `1` (ESRE) | `1` (`±0.00%`) | `0` | `0.00` (1 PC) | `74694bc1...` |
| **36-State Total** | **`1,210,854,977`** | **`672,323`** | **`782 → 719`** | **`8`** | **`73.4–100.0%`** | **`6,060`** | **`1,213`** | **`0`** | **All Neutral** | **`36` Verified** |

> **All 36/36 States & UTs of India (100.0% = `1,210,854,977` Census 2011 residents) are now full-atom solved and independently verified!**

---

## Live Platform Features (`web/`)

- **Whole-India 36-State & UT Landing Map (`/` & `/india`):** Displays all **36 official Indian States & Union Territories** with Census 2011 (`1.21B`) and 2026 projected (`1.43B`) populations, live AC Target and ACs-per-PC sliders, and one-click All-India Shapefile export.
- **BharAtlas CWC India-WRIS Hydrography + Google GEM-15 v1 Terrain (`src/open_delimitation/bharatlas.py`, `gem15.py`):** Authoritative Central Water Commission India-WRIS rivers, wide river polygons, basins, sub-basins, and canals fused with 15 m stereo DSM/DTM bare-earth elevation, slope, steep-ridge barriers, and urban/canopy structure height.
- **Live Interactive Factor Simulator & Boundary Rerun (`web/simulator.js`):** Adjust AC Target Population, ACs per PC ratio, Parity Tolerance (`±5%–±15%`), ESRE thresholds/mode, Objective Weights, and Women's rotation cycle—then recompute and redraw boundaries deterministically inside the browser (`1–110 ms`) and download simulated ESRI Shapefiles (`.shp.zip`).
- **Client-Side History API Routing & 13 Basemaps (`vercel.json`, `web/app.js`, `web/shp-export.js`):** Clean deep-link URLs (`/india`, `/state/<slug>`, `/state/<slug>/<section>`), Google Hybrid default (`lyrs=y`) + CARTO Voyager server-side proxy + Bhuvan WMS, swipe-split comparison, and client-side Shapefile exports.

---

## Quickstart & Testing

```bash
# 1. Install environment
uv sync

# 2. Run & independently verify any Indian state or UT
uv run open-delimitation run madhya-pradesh
uv run open-delimitation verify runs/releases/madhya-pradesh-v1 --datapack runs/datapacks/madhya-pradesh

# 3. Standalone WSL runner for Uttar Pradesh (199.8M residents, 108,384 atoms -> 36/36 India)
bash scripts/run_up_and_finalize.sh

# 4. Launch the interactive browser workbench locally
uv run open-delimitation serve --port 8765

# 5. Run full constitutional anti-abuse, 36-state invariant, SPA routing & SHA-256 shard-replay suite
uv run pytest -v
```
