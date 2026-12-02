# 2027 National Datapack, Nested LULC & Compute Cost Specification

This engineering specification quantifies the data volumes, compute budgets, and wall-clock/cloud costs required to run India Open Delimitation nationwide immediately after **Census 2027** release, alongside the **2026 single-workstation fallback** used for the Gujarat and Himachal Pradesh benchmarks.

---

## 1. Spatial & Population Scale (All-India 2027)

| Quantity | Value | Notes |
|---|---:|---|
| Sovereign terrestrial area | `3,287,263 km²` | `32.87 billion` pixels per `10 m` raster pass |
| Projected 2027 population | `~1.44 – 1.47 billion` | Exact counts supplied by Census 2027 digital PCA |
| Rural revenue villages | `~640,000` | LGD reconciled, indivisible atoms |
| Urban municipal wards / HLB clusters | `~95,000` | Covering all statutory towns & census towns `> 140k` |
| Total atomic graph nodes (`|V|`) | `~735,000` | Average planar degree `~5.6` (`~2.05 million` edges) |
| Current LGD districts | `~795` | Starting baseline anchored on official LGD borders |
| Proposed ACs (at `200,000` nominal) | `~7,250 – 7,350` | Plus certified ESRE sparse seats (`~10–18` nationwide) |
| Proposed PCs (at `1,000,000` nominal) | `~1,440 – 1,470` | Exact contiguous unions of whole ACs |

---

## 2. 2027 Nested Governance-LULC Inference Pipeline & Cost

To generate the **4-Level Nested Governance-LULC** product (`spec/lulc-nested-2027.yaml`) nationwide at `10 m` resolution across 3 seasons (Kharif, Rabi, Dry/Winter):

1. **Multi-Sensor Stack (~18 TB compressed COGs across 3 seasons):**
   - Sentinel-2 L2A (10 bands, 3 cloud-masked seasonal medians) + Sentinel-1 IW GRD (VV/VH backscatter & coherence) + NASA-ISRO NISAR L-band GCOV (where available) + Copernicus GLO-30 DEM (`slope`, `TPI`, `HAND` height above nearest drainage) + Google Open Buildings v3 + VIIRS annual radiance.
2. **EO Foundation Embedding Extraction & Hierarchical Classification:**
   - Using `Prithvi-EO-2.0` / `Clay v1.5` / `AlphaEarth` embeddings tiled into `256 × 256` (`2.56 km × 2.56 km`) chips: `~502,000` terrestrial chips × 3 seasons (`~1.5M` forward passes).
   - Throughput on NVIDIA L40S / A100-80GB: `~120 chips/sec` $\implies$ `~3.5 GPU-hours` per seasonal pass, or **`~14–20 GPU-hours`** total including multi-temporal fusion, uncertainty quantiles, and zonal aggregation onto `735,000` atom polygons.
   - Cloud compute cost (spot A100/L40S at `\$1.50 – \$2.50 / GPU-hr` + temporary object storage & egress): **`\$120 – \$350 USD`** for the entire country!
3. **Ground-Truth Calibration & Olofsson Accuracy Validation:**
   - Stratified probability sample of `~25,000` blind reference plots across 15 agro-climatic zones (`~20–30` strata covering urban fringe, canal commands, Banni/alpine pastures, FRA forests, salt marshes, and sub-canopy hamlets) cross-checked against Census 2027 HLB aggregate household counts.
   - Public university / civil-society photo-interpretation + field verification budget (non-compute): `~\$15,000 – \$40,000 USD` nationwide (or zero marginal cost if coordinated with NRSC/State Remote Sensing Centres & academic labs).

---

## 3. Nationwide Graph Compilation, Optimization & ReCom Ensemble Budget

| Stage | Workload (All 36 States/UTs) | Hardware Requirement | Runtime (18-thread PC / Per-State Runner) | Cloud / Volunteer Cost |
|---|---|---|---|---|
| **Datapack & OSM/DEM Graph Compiler** | `735k` atoms, `2.05M` edges, all-India OSM PBF routing & seasonal pass/inundation impedance | `16–32 GB` RAM, `16` CPU cores | `~25–45 min` nationwide (`~2–4 min` per large state) | `\$0` (GitHub Actions / volunteer) or `\$2` cloud |
| **Stage 1: District Overlap MIP** | `36` independent state MIPs (`1–75` districts each) | `8` CPU cores, `8 GB` RAM | `< 5 min` total across all 36 states | `\$0 – \$1` |
| **Stage 2: Multi-Scale AC Partitioning** | `~795` district subproblems (`1–45` ACs each), fully embarrassingly parallel | `16` CPU cores per shard | `~40–70 min` nationwide (parallelized across 36 state shards: **`~6 min` wall-clock!**) | `\$0` (volunteer/GH Actions) or `\$8` cloud |
| **Stage 3: Exact Nested PC CP-SAT** | `36` quotient graphs (`1–1,200` ACs per state) | `16` CPU cores | `~8–15 min` nationwide | `\$0 – \$2` |
| **Stage 4: Post-Freeze Designation + ReCom Ensemble** | `250–1,000` ReCom steps per state + sensitivity perturbations | `16` CPU cores | `~15–25 min` nationwide | `\$0 – \$4` |
| **Static Web Tile / PMTiles Export** | Vector tiles + boundary explanation GeoJSONs for all 36 states | `8` CPU cores | `~10 min` nationwide (`~1.2 GB` static hosting) | `\$0/mo` (GitHub Pages / Cloudflare R2 free tier) |

**Total Pure Compute Cost for Full 2027 All-India Reproducible Run (including 10m EO LULC + Solver + Ensemble Audit):** **`< \$400 USD`** on commodity cloud GPUs/CPUs, and **`\$0`** for the optimization and verification stages via distributed volunteer / GitHub Actions / Hugging Face Jobs runners (`runner/`).

---

## 4. 2026 Immediate Benchmark Hardware Envelope (This Workstation)

- **Observed Host:** `18` logical CPU threads, `15 GiB` RAM, `468 GiB` free disk.
- **Gujarat Full-State Execution (`60.44M` residents, `34` LGD districts, `~19,000+` rural/urban-ward atoms, `302` ACs, `60` PCs):** Fits comfortably within `< 4 GiB` peak RAM and executes end-to-end in minutes using the local 2026 fallback layers (`antyodaya_2023.gpkg`, `admin_lookup_hybrid.sqlite3`, `india.osm.pbf`, `gatishakti/forests/*.parquet`, `cs_pan_india_facilities.gpkg`, `cs_village_livestock_census_20.gpkg`).

