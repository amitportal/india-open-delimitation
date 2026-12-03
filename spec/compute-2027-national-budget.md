# 2027 National Datapack, Governance-LULC & Compute Cost Specification

This engineering specification documents: (1) the **verified v2 single-workstation all-36-state benchmark** already completed across all `1,210,854,977` Census 2011 residents and archived permanently on Harvard Dataverse (`https://doi.org/10.7910/DVN/2ONWIA`), and (2) the **Post-2027 Census + TESSERA v2.1** data volumes, compute budgets, and cloud/volunteer costs required to rerun India Open Delimitation nationwide immediately upon Census 2027 release.

---

## 1. Spatial & Population Scale (v2 Verified vs. Post-2027 Projection)

| Quantity | v2 Verified (Census 2011) | Post-2027 Projected (Census 2027) | Notes |
|---|---:|---:|---|
| Sovereign terrestrial area | `3,287,263 km²` | `3,287,263 km²` | `32.87 billion` pixels at `10 m` resolution |
| Total resident population | `1,210,854,977` | `~1.44 – 1.47 billion` | Exact counts supplied by ORGI digital PCA |
| Atomic graph nodes (`\|V\|`) | `673,820` | `~735,000` | LGD revenue villages, towns & municipal wards / HLB clusters |
| Starting LGD districts | `782` (`719` post-Stage 0) | `~795` | Anchored on official LGD headquarters & borders |
| Proposed ACs (`200,000` nominal) | `6,060` (`8` ESRE) | `~7,250 – 7,350` (`~10–18` ESRE) | Strict `±10%` parity for all non-ESRE seats |
| Proposed PCs (`1,000,000` nominal) | `1,213` | `~1,440 – 1,470` | Exact contiguous unions of whole ACs (`0` adj. SC PCs) |

---

## 2. Post-2027 14-Class Governance-LULC & TESSERA v2.1 Pipeline Cost

To produce the **14-Class Good-Governance Assembly LULC Taxonomy** (`spec/lulc-nested-2027.yaml`) nationwide immediately after Census 2027 without relying on any self-reported village surveys:

1. **Zero-GPU Primary Earth Observation Backbone — TESSERA v2.1 (CC0):**
   - Instead of re-running raw Sentinel-1/2 inference from scratch on petabytes of imagery, the Post-2027 pipeline consumes **TESSERA v2.1** (`https://geotessera.org`), open CC0 `10 m` annual temporal embeddings fusing Sentinel-1 SAR + Sentinel-2 optical phenology across the full agricultural year (`128` compressed channels per pixel).
   - Paired with **Google Research GEM-15** (`15 m` bare-earth stereo DEM), **CWC India-WRIS** hydrography/canals, **MoEFCC WLS/ESZ/CRZ 2019**, **GSI NGDR** coal & mineral belts, **Data.gov.in / Agmarknet** APMC mandis, **NIC HealthGIS**, and **UDISE+** secondary schools.
2. **Concentric Habitation-Ring Aggregation (500m / 2km):**
   - For every Census 2027 HLB / PMGSY habitation centroid (`~1.05M` points), zonal pooling extracts a **500m Living-Condition Ring** (housing density, drinking-water/sanitation proximity, urban/peri-urban fabric) and a **2km Work-Dependency Ring** (irrigated vs. rainfed cropland, fisheries/CRZ coast, forest/NTFP fringe, mining/industrial corridors).
   - Lightweight MLP/GBDT head on precomputed TESSERA v2.1 embeddings across `735,000` atoms runs in **`~4–8 CPU/GPU-hours`** nationwide (`< \$50 USD` on spot cloud hardware, or `\$0` on university/NRSC clusters).
3. **Asymmetric Hub–Hinterland Cohesion ("No Market-Town Donuts"):**
   - Rather than matching identical LULC vectors (which isolates municipal market towns from their surrounding farming villages), Stage 2 binds rural villages to their nearest physical APMC mandi, CHC/hospital, and secondary-school hub via a directional gravity term.
4. **Olofsson Area-Adjusted Validation:**
   - Stratified probability sample of `~25,000` blind reference plots across India's 15 agro-climatic zones cross-checked against Census 2027 HLB aggregate household counts (`\$0` marginal compute cost if coordinated with State Remote Sensing Centres & academic partners).

---

## 3. Nationwide Graph Compilation, Optimization & ReCom Ensemble Budget

| Stage | Workload (All 36 States/UTs) | Hardware Requirement | Runtime (Single 18-Thread Workstation) | Cloud / Volunteer Cost |
|---|---|---|---|---|
| **Public Source & Graph Compiler** | `673k–735k` atoms, `~2.0M` edges, Esri IAB2024 + BharAtlas + OSM PBF + GEM-15 | `16 GB` RAM, `16` CPU cores | `~20–30 min` nationwide (`~1–3 min` per large state) | `\$0` (volunteer/GH Actions) or `\$2` cloud |
| **Stage 1: District Overlap MIP** | `36` independent state MIPs (`1–75` districts each) | `8` CPU cores, `8 GB` RAM | `< 3 min` total across all 36 states | `\$0 – \$1` |
| **Stage 2: Multi-Scale AC Partitioning** | `719–795` district subproblems (`1–45` ACs each), embarrassingly parallel | `16` CPU cores per shard | `~25–35 min` nationwide (36-shard parallel: **`~5 min` wall-clock**) | `\$0` (volunteer) or `\$5` cloud |
| **Stage 3: Exact Nested PC CP-SAT** | `36` quotient graphs (`1–1,000+` ACs per state) | `16` CPU cores | `~5–8 min` nationwide | `\$0 – \$1` |
| **Stage 4: Post-Freeze Designation + ReCom Ensemble** | `250–1,000` ReCom steps per state + sensitivity checks | `16` CPU cores | `~10–15 min` nationwide | `\$0 – \$2` |
| **Static Web Portal & Shapefile Export** | GeoJSONs, `16,368` border explanation cards, overview & simulator graphs | `8` CPU cores | `~5 min` nationwide | `\$0/mo` (Vercel / static hosting) |

**Total Pure Compute Cost for Full Post-2027 All-India Reproducible Run (including TESSERA v2.1 14-class Governance-LULC + Solver + Ensemble Audit):** **`< \$100 USD`** on commodity cloud hardware, and **`\$0`** for the optimization and verification stages via distributed volunteer or GitHub Actions runners (`runner/`).

---

## 4. Verified v2 Single-Workstation All-36-State Benchmark

- **Observed Host:** `18` logical CPU threads, `15 GiB` RAM, commodity Linux workstation (zero GPUs required).
- **Verified End-to-End 36-State Run:** All 36 States & Union Territories (`1,210,854,977` residents, `673,820` atoms, `6,060` ACs, `1,213` PCs, `16,368` explanation cards, `224,429` public APMC/Health/Secondary-School hubs) compiled from 100% open public sources, solved, verified, and exported in **`~55 minutes` total wall-clock** (`0.3 s` Lakshadweep to `299.2 s` Madhya Pradesh; Uttar Pradesh `109,841` units in `202.2 s`), peaking below `6 GiB` RAM.
- **Permanent Replication Archive:** Harvard Dataverse DOI `https://doi.org/10.7910/DVN/2ONWIA` (reproducible via `uv run open-delimitation fetch --dataverse` or `--live`).
