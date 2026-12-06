# India Open Delimitation

**Constitutional by Commitment: Rule-Bound Delimitation, Open Multilingual Public Hearings, and Anti-Capture Representation Across All 36 States and Union Territories of India**

*Open-Source Democratic Infrastructure (`AGPL-3.0`) · Live Portal: [india-open-delimitation.vercel.app](https://india-open-delimitation.vercel.app) · Replication Archive (Harvard Dataverse): [doi:10.7910/DVN/2ONWIA](https://doi.org/10.7910/DVN/2ONWIA) · Political Science Paper: [amit-kumar-india-open-delimitation.pdf](paper/amit-kumar-india-open-delimitation.pdf) · Open Civic AI Model: [huggingface.co/amitportal/india-delimitation-civic-slm](https://huggingface.co/amitportal/india-delimitation-civic-slm)*

---

## Why This Project Exists

In a democracy, voters must choose their representatives—representatives must never be allowed to choose their voters. As India approaches its post-2026 constitutional delimitation of Lok Sabha and State Legislative Assembly boundaries for more than 1.4 billion residents, leaving boundary lines to closed-door executive or commission discretion invites partisan gerrymandering, incumbent protection, majoritarian voter-cracking, and public distrust.

**India Open Delimitation** offers an open, constitutionally grounded starting point for all redistricting and electoral boundary governance in India:

1. **Humans Deliberate Together on Universal Rules:** Citizens, civil society, and legislatures openly debate prospective rules behind a geographic veil of ignorance—equal population quotas, preservation of rural Gram Panchayats and urban municipal wards, respect for rivers and mountain barriers, hub–hinterland market-town cohesion, and objective protection for genuinely isolated frontier regions.
2. **Open Multilingual Public Hearings Without Rigging:** Any citizen can submit local grievances, physical-geography facts (missing bridges, year-round ferries, monsoon closures, shared hospital or irrigation catchments), boundary questions, or statewide rule proposals in **13 Indian languages and English**. Our fine-tuned open Small Language Model ([`amitportal/india-delimitation-civic-slm`](https://huggingface.co/amitportal/india-delimitation-civic-slm)) parses submissions into structured public records, while the **Constitutional Anti-Rigging Firewall** blocks partisan, incumbent, communal, and vote-bank manipulation and deduplicates coordinated filing floods.
3. **Machines Execute Impartially:** Once official census totals and 100% open public geographic records are frozen, deterministic open-source software computes contiguous, named, and locally explainable districts, Assembly Constituencies (ACs), and Parliamentary Constituencies (PCs) with **zero manual line-drawing**.
4. **Equal Lower Houses, Federal Upper Representation:** Lower houses (the Lok Sabha and State Vidhan Sabhas) uphold strict one-person-one-vote population parity across India, reserving non-population representation of states, regions, and cultural communities for a distinct upper chamber rather than distorting lower-house constituency sizes.

---

## Complete All-India Empirical Benchmark: All 36 States & Union Territories (`100%` of India)

Every jurisdiction in India—spanning **1,210,854,977 Census 2011 residents** across **673,820 villages, towns, and municipal wards** and **782 starting districts**—has been compiled from 100% open public sources, partitioned end-to-end, and independently audited for exact population conservation, single-component contiguity, strict equality within ±10% of the state mean, district geographic continuity, zero adjacent Scheduled Caste Parliamentary seat pairs, and neutral ensemble impartiality.

| State / Union Territory | Pop. (2011) | Geographic Units | Districts | Remote Sparse Seats | Mean / Min Overlap | Assembly Seats (Max Dev.) | Parliament Seats (Max Dev.) | Adj. SC PCs | Ensemble Cohesion | Verified Digest |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **Uttar Pradesh** | `199,812,341` | `109,841` | `75 → 75` | `0` | `99.85% / 94.20%` | `1,000` (`±9.95%`) | `200` (`±8.16%`) | `0` | `+2.95σ` | `1e81889b…` |
| **Maharashtra** | `112,374,333` | `47,167` | `36 → 36` | `0` | `100.00% / 100.00%` | `560` (`±10.00%`) | `112` (`±7.05%`) | `0` | `+3.58σ` | `4dd7b40d…` |
| **Bihar** | `104,099,452` | `48,092` | `38 → 38` | `0` | `99.43% / 89.24%` | `520` (`±9.99%`) | `104` (`±7.81%`) | `0` | `+1.45σ` | `7cf9a66e…` |
| **West Bengal** | `91,276,115` | `42,250` | `23 → 23` | `0` | `97.67% / 59.28%` | `455` (`±9.99%`) | `91` (`±6.69%`) | `0` | `+2.24σ` | `ce5321dd…` |
| **Madhya Pradesh** | `72,626,809` | `57,945` | `55 → 55` | `0` | `99.00% / 85.34%` | `365` (`±9.98%`) | `73` (`±7.91%`) | `0` | `+3.71σ` | `26a56451…` |
| **Tamil Nadu** | `72,147,030` | `18,300` | `38 → 38` | `0` | `99.18% / 92.31%` | `360` (`±9.87%`) | `72` (`±7.95%`) | `0` | `+3.70σ` | `0df99ae8…` |
| **Rajasthan** | `68,548,437` | `45,872` | `41 → 41` | `0` | `99.65% / 94.62%` | `345` (`±9.94%`) | `69` (`±8.26%`) | `0` | `+2.94σ` | `387fde08…` |
| **Karnataka** | `61,095,297` | `30,967` | `31 → 31` | `0` | `99.78% / 96.02%` | `305` (`±9.96%`) | `61` (`±6.28%`) | `0` | `+1.87σ` | `634ed46b…` |
| **Gujarat** | `60,439,692` | `19,865` | `34 → 34` | `0` | `81.56% / 55.79%` | `300` (`±9.99%`) | `60` (`±9.59%`) | `0` | `-1.91σ` | `2c100351…` |
| **Andhra Pradesh** | `49,627,185` | `18,885` | `26 → 26` | `0` | `99.29% / 92.01%` | `250` (`±9.96%`) | `50` (`±6.56%`) | `0` | `+2.12σ` | `963ba6ef…` |
| **Odisha** | `41,974,218` | `53,332` | `30 → 30` | `0` | `98.18% / 74.40%` | `210` (`±9.89%`) | `42` (`±6.67%`) | `0` | `+2.70σ` | `720d7636…` |
| **Telangana** | `34,953,592` | `11,290` | `33 → 33` | `0` | `94.75% / 69.94%` | `175` (`±9.93%`) | `35` (`±9.23%`) | `0` | `+7.75σ` | `b3c538b2…` |
| **Kerala** | `33,406,061` | `2,054` | `14 → 14` | `0` | `99.90% / 99.16%` | `165` (`±9.91%`) | `33` (`±8.51%`) | `0` | `+5.77σ` | `efa02299…` |
| **Jharkhand** | `32,988,134` | `33,009` | `24 → 24` | `0` | `97.36% / 82.83%` | `165` (`±9.99%`) | `33` (`±7.19%`) | `0` | `+1.42σ` | `aa8ee095…` |
| **Assam** | `31,205,576` | `26,746` | `35 → 35` | `0` | `95.34% / 69.24%` | `155` (`±10.00%`) | `31` (`±7.55%`) | `0` | `+2.43σ` | `43c673e8…` |
| **Punjab** | `27,743,338` | `13,277` | `23 → 23` | `0` | `97.85% / 85.78%` | `140` (`±10.00%`) | `28` (`±6.59%`) | `0` | `+2.06σ` | `02a5db00…` |
| **Chhattisgarh** | `25,545,198` | `21,377` | `33 → 32` | `0` | `93.65% / 75.42%` | `130` (`±9.91%`) | `26` (`±7.24%`) | `0` | `+2.06σ` | `3b899bf4…` |
| **Haryana** | `25,351,462` | `7,305` | `22 → 22` | `0` | `98.31% / 84.18%` | `125` (`±9.95%`) | `25` (`±7.73%`) | `0` | `+2.73σ` | `309e03eb…` |
| **NCT of Delhi** | `16,787,941` | `991` | `13 → 13` | `0` | `99.10% / 93.19%` | `85` (`±9.92%`) | `17` (`±6.07%`) | `0` | `+4.79σ` | `e38dd10b…` |
| **Jammu & Kashmir** | `12,267,013` | `6,606` | `22 → 20` | `0` | `93.49% / 74.97%` | `60` (`±9.91%`) | `12` (`±7.06%`) | `0` | `+4.31σ` | `0f761a69…` |
| **Uttarakhand** | `10,086,292` | `17,172` | `13 → 13` | `0` | `93.32% / 76.24%` | `50` (`±9.74%`) | `10` (`±5.15%`) | `0` | `+2.21σ` | `ff172910…` |
| **Himachal Pradesh** | `6,864,602` | `20,729` | `12 → 12` | `1` | `94.26% / 69.16%` | `36` (`±9.73%`) | `7` (`±7.57%`) | `0` | `+3.38σ` | `fa762a6f…` |
| **Tripura** | `3,673,917` | `965` | `8 → 8` | `0` | `90.57% / 79.67%` | `20` (`±9.50%`) | `4` (`±1.98%`) | `0` | `+1.50σ` | `740ebd1e…` |
| **Meghalaya** | `2,966,889` | `6,869` | `12 → 7` | `0` | `82.94% / 59.64%` | `15` (`±8.96%`) | `3` (`±3.75%`) | `0` | `+2.15σ` | `de9d4606…` |
| **Manipur** | `2,855,794` | `2,657` | `16 → 9` | `0` | `73.37% / 59.99%` | `15` (`±8.35%`) | `3` (`±2.26%`) | `0` | `+3.09σ` | `aee49b00…` |
| **Nagaland** | `1,978,502` | `1,466` | `17 → 6` | `0` | `90.76% / 78.04%` | `10` (`±9.92%`) | `2` (`±0.85%`) | `0` | `+1.15σ` | `0c1d0168…` |
| **Goa** | `1,458,545` | `452` | `2 → 2` | `0` | `100.00% / 100.00%` | `7` (`±9.83%`) | `1` (`±0.00%`) | `0` | Single PC | `48887f29…` |
| **Arunachal Pradesh** | `1,383,727` | `5,619` | `27 → 6` | `2` | `94.52% / 83.49%` | `8` (`±9.89%`) | `1` (`±0.00%`) | `0` | Single PC | `a3bdc0bb…` |
| **Puducherry** | `1,247,953` | `168` | `2 → 2` | `0` | `100.00% / 100.00%` | `6` (`±9.05%`) | `1` (`±0.00%`) | `0` | Single PC | `db15e963…` |
| **Mizoram** | `1,097,206` | `881` | `11 → 2` | `0` | `98.07% / 97.98%` | `5` (`±8.47%`) | `1` (`±0.00%`) | `0` | Single PC | `8351e020…` |
| **Chandigarh** | `1,055,450` | `78` | `1 → 1` | `0` | `100.00% / 100.00%` | `5` (`±5.94%`) | `1` (`±0.00%`) | `0` | Single PC | `37030f6e…` |
| **Sikkim** | `610,577` | `462` | `6 → 2` | `1` | `100.00% / 100.00%` | `4` (`±9.05%`) | `1` (`±0.00%`) | `0` | Single PC | `cfd4905a…` |
| **Dadra & Nagar Haveli and Daman & Diu** | `586,956` | `120` | `3 → 1` | `0` | `100.00% / 100.00%` | `3` (`±8.84%`) | `1` (`±0.00%`) | `0` | Single PC | `a041e309…` |
| **Andaman & Nicobar Islands** | `380,581` | `740` | `3 → 2` | `1` | `100.00% / 100.00%` | `3` (`±4.65%`) | `1` (`±0.00%`) | `0` | Single PC | `95cb8eee…` |
| **Ladakh** | `274,289` | `245` | `2 → 2` | `2` | `100.00% / 100.00%` | `2` (Sparse) | `1` (`±0.00%`) | `0` | Single PC | `8185477e…` |
| **Lakshadweep** | `64,473` | `26` | `1 → 1` | `1` | `100.00% / 100.00%` | `1` (Sparse) | `1` (`±0.00%`) | `0` | Single PC | `74694bc1…` |
| **All-India Total (36 / 36)** | **`1,210,854,977`** | **`673,820`** | **`782 → 719`** | **`8`** | **`73.4% – 100.0%`** | **`6,060` (`≤10.0%`)** | **`1,213` (`≤9.59%`)** | **`0`** | **All Neutral** | **36 Verified** |

---

## Data Provenance: Used Today vs. Post-2027 Census + TESSERA v2.1 Roadmap

Every input in the pipeline is **100% open public data** with zero private local files and zero riggable self-reported village surveys (Mission Antyodaya survey scores are excluded by design; electoral returns, booth tallies, and religious/non-statutory caste fields are hard-blocked by the Constitutional Data Firewall):

- **Tier A — Used Today in the Verified 36-State Pipeline:**
  - *Census & Admin Geography:* Esri India Living Atlas `IAB2024` village/town boundaries & ORGI Census 2011 PCA counts, Local Government Directory (LGD) Gram Panchayat crosswalk (`468,462` links), and BharAtlas LGD AC/PC reference layers.
  - *Physical Barriers & Terrain:* Central Water Commission (CWC) India-WRIS rivers, basins, reservoirs, and irrigation canals via BharAtlas CC0/CC-BY GeoParquets; Google Research `GEM-15` 15m bare-earth stereo DEM; OpenStreetMap bridges, ferries, and highways.
  - *Ecology, Livelihoods & Asymmetric Hub–Hinterland Catchments:* MoEFCC Wildlife Sanctuaries, Eco-Sensitive Zones (ESZ buffers vs. Protected Cores), and CRZ 2019 coastal zones; GSI NGDR coal & mineral belts; PMGSY Habitations; DAHD 20th Livestock Census (`470,162` villages); and **`224,429` physical public service hubs** (`1,858` unique geocoded Data.gov.in / Agmarknet APMC mandis, `21,066` NIC HealthGIS PHC/CHC/Taluk/District Hospitals, and `201,505` UDISE+ secondary/higher-secondary schools) that bind rural villages to their market town (*"No Market-Town Donuts"*).
- **Tier B — Post-2027 Census Specification (`spec/lulc-nested-2027.yaml`, `spec/compute-2027-national-budget.md`):**
  - Ready to ingest ORGI Census 2027 Houselisting Blocks (HLBs) and **TESSERA v2.1** (CC0 10m annual Sentinel-1 SAR + Sentinel-2 embeddings) aggregated on concentric **500m Living-Condition** and **2km Work-Dependency** habitation rings across a **14-Class Good-Governance Assembly LULC Taxonomy** (`< $100` cloud compute nationwide).

---

## Open Civic Ecosystem

| Component | Purpose | Link |
|---|---|---|
| **Interactive Public Portal** | Inspect all 36 States & UTs, compare against current boundaries, test alternative rules live in-browser, download Shapefiles, and submit multilingual public feedback | [india-open-delimitation.vercel.app](https://india-open-delimitation.vercel.app) |
| **Harvard Dataverse Replication Archive** | Permanent DOI with all 36-state compiled datapacks, firewall-clean public reference layers, verified releases, live upstream URLs, and SHA-256 checksums | [doi:10.7910/DVN/2ONWIA](https://doi.org/10.7910/DVN/2ONWIA) |
| **Political Science Research Paper** | Constitutional design, formal specification, and all-36-state empirical political science monograph | [paper/amit-kumar-india-open-delimitation.pdf](paper/amit-kumar-india-open-delimitation.pdf) |
| **Fine-Tuned Multilingual Civic SLM** | 0.5B-parameter multilingual language model (`Qwen2.5-0.5B`) parsing citizen grievances, local physical facts, and rule proposals across 13 Indian languages while blocking rigging attempts | [huggingface.co/amitportal/india-delimitation-civic-slm](https://huggingface.co/amitportal/india-delimitation-civic-slm) |
| **13-Language Civic Dataset** | Open `CC-BY-4.0` training & benchmark dataset of Indian delimitation civic submissions | [huggingface.co/datasets/amitportal/india-delimitation-civic-dataset](https://huggingface.co/datasets/amitportal/india-delimitation-civic-dataset) |
| **Transparent Public Hearing Ledger** | Append-only, Git-versioned public audit trail of citizen submissions with `SHA-256` receipts | [huggingface.co/datasets/amitportal/india-delimitation-public-docket](https://huggingface.co/datasets/amitportal/india-delimitation-public-docket) |
| **Companion 2026 Bill (+50% / 2051 Freeze) Audit** | Live 1971–2051 temporal malapportionment visualizer, 16-country benchmark, and zero-gerrymandering boundaries for the enacted 824-PC / 6,188-AC bill | [india-open-delimitation.vercel.app/bill-2026](https://india-open-delimitation.vercel.app/bill-2026) |
| **Parliamentary & 8-Language Discourse Audit Repo** | Companion public repository with formal methodology, 3.28M-record scan audit, 9 statistical figures, and reproducible `1971–2051` + 16-polity tables | [github.com/amitportal/india-delimitation-discourse-audit](https://github.com/amitportal/india-delimitation-discourse-audit) |
| **Open Hansard & Multilingual Press Dataset** | Sanitized `CC-BY-4.0` dataset (`2,583` verbatim Lok Sabha, Rajya Sabha, CAD & 8-language press records + `360` multi-model gold annotations + 36-state `1971–2051` CSV) | [huggingface.co/datasets/amitportal/india-delimitation-discourse-dataset](https://huggingface.co/datasets/amitportal/india-delimitation-discourse-dataset) |
| **Distilled Discourse & CIIS Classifier** | Open `Apache-2.0` 5-fold CV `scikit-learn` + pickle-free JSON classifier scoring legislative/press discourse (`CIIS 0–5` & scope) | [huggingface.co/amitportal/india-delimitation-discourse-classifier](https://huggingface.co/amitportal/india-delimitation-discourse-classifier) |

---

## Reproducing, Auditing, and Contributing

```bash
# 1. Install environment
uv sync

# 2. Fetch the permanent Harvard Dataverse replication archive (with SHA-256 verification)
uv run open-delimitation fetch --dataverse
# Or fetch directly from live public upstream endpoints (Esri IAB2024 + BharAtlas + OSM)
uv run open-delimitation fetch --live --state himachal

# 3. Compile, run & independently verify any Indian State or Union Territory
uv run open-delimitation build-datapack uttar-pradesh
uv run open-delimitation run uttar-pradesh
uv run open-delimitation verify runs/releases/uttar-pradesh-v1 --datapack runs/datapacks/uttar-pradesh

# 4. Parse a citizen submission in any Indian language via the Civic SLM & Anti-Rigging Firewall
uv run open-delimitation parse-submission "सुपौल जिले में कोसी नदी पर नया पक्का सड़क पुल बन चुका है।"

# 5. Launch the interactive public portal locally
uv run open-delimitation serve --port 8765

# 6. Run the complete 36-state constitutional verification & anti-rigging test suite
uv run pytest -v
```

### Repository Layout

- `spec/` — Human-readable three-tier constitutional rulebooks (`rules-india-v1.yaml`, `lulc-nested-2027.yaml`, `compute-2027-national-budget.md`, and all 36 State & UT ecological profiles).
- `src/open_delimitation/` — Unified public-data compiler, deterministic multi-scale boundary engine, six-safeguard constitutional firewall, Harvard Dataverse/live fetcher, multilingual civic parser (`civic_slm.py`), local server, and distributed volunteer verification runner.
- `data/` — Committed `dataverse-manifest.json` linking `open-delimitation fetch --dataverse` to `doi:10.7910/DVN/2ONWIA` with SHA-256 checksums.
- `api/` — Zero-dependency serverless API powering the public portal, CARTO proxy, multilingual civic intake, and Hugging Face public docket sync.
- `web/` — Interactive all-India 36-state map, swipe comparison, live in-browser rule simulator, client-side ESRI Shapefile exporter, and multilingual Public Hearing interface.
- `paper/` — Political science manuscript (`main.tex`, `references.bib`, `amit-kumar-india-open-delimitation.pdf`, vector figures including 4 real-data algorithmic counterfactuals).

---

## Licence & Open Governance

This project is released under the **GNU Affero General Public License v3.0 (AGPL-3.0)** so that any government, commission, university, or civic group deploying this software for public boundary-drawing must keep its rules, source code, and data inputs open to every citizen.
