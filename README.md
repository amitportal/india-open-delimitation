# India Open Delimitation

**Constitutional by Calculation: A Non-Discretionary Geospatial-Mathematical Protocol for Democratic Delimitation in India**

*Software licence: AGPL-3.0 · 2027 EO Backbone: TESSERA v2.1 (CC0-1.0 / MIT) · Live App: [india-open-delimitation.vercel.app](https://india-open-delimitation.vercel.app) · Paper: [amit-kumar-india-open-delimitation.pdf](paper/amit-kumar-india-open-delimitation.pdf)*

India Open Delimitation replaces backroom line-drawing with an auditable, constitutionally adoptable calculation $M = \mathcal{F}(\mathcal{D}, \mathcal{R})$. Citizens and legislatures debate prospective, universal rules across three nested levels behind a geographic veil of ignorance; once census counts and public geospatial layers are frozen, the engine generates contiguous, named, and locally explainable districts, Assembly Constituencies (ACs), and Parliamentary Constituencies (PCs) with **zero manual boundary editing**.

---

## Verified Nine-State Full-Atom Benchmarks (`359.60M` Residents · `~29.7%` of India)

| State | Pop. (2011) | Atoms | LGD Dists | ESRE | Mean / Min IoU | ACs (Max Dev) | PCs (Max Dev) | Adj. SC PCs | ReCom $z_{\text{coh}}$ | Frozen SHA-256 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **Maharashtra** | `112,374,333` | `46,822` | `36 → 36` | `0` | `99.94%` / `99.06%` | `560` (`±9.82%`) | `112` (`±7.41%`) | `0` | `+2.09` | `e8abcb0d...` |
| **Tamil Nadu** | `72,147,030` | `18,106` | `38 → 38` | `0` | `99.10%` / `92.31%` | `360` (`±9.98%`) | `72` (`±7.89%`) | `0` | `+2.93` | `901699a5...` |
| **Rajasthan** | `68,548,437` | `45,752` | `41 → 41` | `0` | `97.06%` / `78.92%` | `345` (`±9.94%`) | `69` (`±7.99%`) | `0` | `+2.69` | `920ba557...` |
| **Gujarat** | `60,439,692` | `19,209` | `34 → 34` | `0` | `97.37%` / `75.87%` | `300` (`±9.99%`) | `60` (`±8.50%`) | `0` | `+1.10` | `3c6bcfd3...` |
| **Assam** | `31,205,576` | `26,729` | `35 → 35` | `0` | `95.73%` / `69.24%` | `155` (`±9.96%`) | `31` (`±7.67%`) | `0` | `+4.10` | `fafa4987...` |
| **Himachal Pradesh** | `6,864,602` | `20,718` | `12 → 12` | `1` | `94.18%` / `70.94%` | `36` (`±9.96%`) | `7` (`±6.57%`) | `0` | `+3.12` | `3cb90f9c...` |
| **Tripura** | `3,673,917` | `964` | `8 → 8` | `0` | `80.72%` / `66.29%` | `20` (`±8.90%`) | `4` (`±2.88%`) | `0` | `+2.14` | `58011a1e...` |
| **Meghalaya** | `2,966,889` | `6,866` | `12 → 7` | `0` | `80.49%` / `59.64%` | `15` (`±8.56%`) | `3` (`±2.16%`) | `0` | `+1.78` | `e63f8795...` |
| **Arunachal Pradesh** | `1,383,727` | `5,616` | `27 → 6` | `2` | `92.94%` / `79.22%` | `8` (`±9.32%`) | `1` (`±0.00%`) | `0` | `0.00` (1 PC) | `5808d646...` |
| **9-State Total** | **`359,604,203`** | **`190,782`** | **`243 → 217`** | **`3`** | **`80.5–99.9%`** | **`1,799`** | **`359`** | **`0`** | **Neutral** | **9 Verified** |

---

## Live Platform Features (`web/`)

- **Whole-India 36-State & UT Landing Map (`/` & `/india`):**
  - Displays all **36 official Indian States & Union Territories** with Census 2011 (`1.21B`) and 2026 projected (`1.43B`) populations, live AC Target and ACs-per-PC sliders, and one-click All-India Shapefile export.
  - Clicking **any of the 9 deep-solved states** opens its full geospatial workbench (`/state/rajasthan`, `/state/assam`, etc.); clicking **any of the other 27 states/UTs** opens an interactive explorer with its official state border, current official ECI Parliamentary Constituencies, live seat approximator, and Shapefile export.
- **Live Interactive Factor Simulator & Boundary Rerun (`web/simulator.js`):**
  - Adjust AC Target Population, ACs per PC ratio, Parity Tolerance (`±5%–±15%`), ESRE thresholds/mode (`Standard`, `Strict`, `Off`), Objective Weights (`Parity`, `Admin`, `Natural Barriers`, `7th Schedule`), Women's rotation cycle (`1 / 2 / 3`), or 4 presets—then click **Rerun Simulation & Redraw Map** to execute the 4-stage engine deterministically inside the browser (`1–45 ms`), redraw live boundaries, inspect diffs, and download simulated ESRI Shapefiles (`.shp.zip`).
- **Client-Side History API Routing & Deep Linking (`vercel.json` + `web/app.js`):**
  - Every navigation updates the browser URL cleanly via `history.pushState` / `replaceState` / `popstate`: `/`, `/india`, `/state/<slug>`, `/state/<slug>/<section>`, and query parameters (`?tier=...&compare=...&basemap=...&district=...`), with Vercel SPA rewrites ensuring `F5` refresh on any subpath never 404s.
- **13 Switchable Basemaps (Default: Google Hybrid `lyrs=y`) + Swipe Split + Shapefiles (`web/shp-export.js`):**
  - Google Hybrid (`lyrs=y`), Roadmap (`lyrs=m`), Satellite (`lyrs=s`), Terrain (`lyrs=p`), Google Labels Top Overlay (`lyrs=h`), CARTO Voyager (authenticated via server-side `CARTO_API_KEY` proxy), Dark Matter No-Labels (`Screen`/`Multiply` blend modes), Positron, OpenTopoMap, OSM, Esri Topo/Hillshade, and ISRO Bhuvan NUIS 10K WMS.
  - Standards-compliant WGS84 ESRI Shapefile (`.shp.zip`) downloads for All-India, full 6-layer state comparison packs, individual districts, individual ACs/PCs, and live simulated maps.

---

## Quickstart & Testing

```bash
# 1. Install environment
uv sync

# 2. Run & independently verify any of the 9 states
#    (maharashtra, tamilnadu, rajasthan, gujarat, assam, himachal, tripura, meghalaya, arunachal)
uv run open-delimitation run rajasthan
uv run open-delimitation verify runs/releases/rajasthan-v1 --datapack runs/datapacks/rajasthan

# 3. Rebuild Whole-India 36-state overview & compact live simulation graphs
uv run python scripts/build_india_overview_and_sim.py

# 4. Launch the interactive browser workbench locally
uv run open-delimitation serve --port 8765

# 5. Run full constitutional anti-abuse, 9-state invariant, SPA routing & SHA-256 shard-replay suite
uv run pytest -v
```
