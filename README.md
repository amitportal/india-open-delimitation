# India Open Delimitation

**Constitutional by Commitment: Rule-Bound Delimitation, Open Multilingual Public Hearings, and Anti-Capture Representation Across All 36 States and Union Territories of India**

*Open-Source Democratic Infrastructure (`AGPL-3.0`) · Live Portal: [india-open-delimitation.vercel.app](https://india-open-delimitation.vercel.app) · Political Science Paper: [amit-kumar-india-open-delimitation.pdf](paper/amit-kumar-india-open-delimitation.pdf) · Open Civic AI Model: [huggingface.co/amitportal/india-delimitation-civic-slm](https://huggingface.co/amitportal/india-delimitation-civic-slm)*

---

## Why This Project Exists

In a democracy, voters must choose their representatives—representatives must never be allowed to choose their voters. As India approaches its post-2026 constitutional delimitation of Lok Sabha and State Legislative Assembly boundaries for more than 1.4 billion residents, leaving boundary lines to closed-door executive or commission discretion invites partisan gerrymandering, incumbent protection, majoritarian voter-cracking, and public distrust.

**India Open Delimitation** offers an open, constitutionally grounded starting point for all redistricting and electoral boundary governance in India:

1. **Humans Deliberate Together on Universal Rules:** Citizens, civil society, and legislatures openly debate prospective rules behind a geographic veil of ignorance—equal population quotas, preservation of rural Gram Panchayats and urban municipal wards, respect for rivers and mountain barriers, and objective protection for genuinely isolated frontier regions.
2. **Open Multilingual Public Hearings Without Rigging:** Any citizen can submit local grievances, physical-geography facts (missing bridges, year-round ferries, monsoon closures, shared hospital or irrigation catchments), boundary questions, or statewide rule proposals in **13 Indian languages and English**. Our fine-tuned open Small Language Model ([`amitportal/india-delimitation-civic-slm`](https://huggingface.co/amitportal/india-delimitation-civic-slm)) parses submissions into structured public records, while the **Constitutional Anti-Rigging Firewall** blocks partisan, incumbent, communal, and vote-bank manipulation and deduplicates coordinated filing floods.
3. **Machines Execute Impartially:** Once official census totals and open geographic records are frozen, deterministic open-source software computes contiguous, named, and locally explainable districts, Assembly Constituencies (ACs), and Parliamentary Constituencies (PCs) with **zero manual line-drawing**.
4. **Equal Lower Houses, Federal Upper Representation:** Lower houses (the Lok Sabha and State Vidhan Sabhas) uphold strict one-person-one-vote population parity across India, reserving non-population representation of states, regions, and cultural communities for a distinct upper chamber rather than distorting lower-house constituency sizes.

---

## Complete All-India Empirical Benchmark: All 36 States & Union Territories (`100%` of India)

Every jurisdiction in India—spanning **1,210,854,977 Census 2011 residents** across **672,323 villages, towns, and municipal wards** and **782 starting districts**—has been partitioned end-to-end and independently audited for exact population conservation, single-component contiguity, strict equality within ±10% of the state mean, district geographic continuity, zero adjacent Scheduled Caste Parliamentary seat pairs, and neutral ensemble impartiality.

| State / Union Territory | Pop. (2011) | Geographic Units | Districts | Remote Sparse Seats | Mean / Min Overlap | Assembly Seats (Max Dev.) | Parliament Seats (Max Dev.) | Adj. SC PCs | Ensemble Cohesion | Verified Digest |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **Uttar Pradesh** | `199,812,341` | `110,030` | `75 → 75` | `0` | `99.85% / 94.20%` | `1,000` (`±9.96%`) | `200` (`±8.16%`) | `0` | `+2.30σ` | `b766d801…` |
| **Maharashtra** | `112,374,333` | `46,822` | `36 → 36` | `0` | `100.00% / 100.00%` | `560` (`±9.77%`) | `112` (`±7.94%`) | `0` | `+3.96σ` | `30a3f31f…` |
| **Bihar** | `104,099,452` | `48,025` | `38 → 38` | `0` | `99.43% / 89.24%` | `520` (`±9.99%`) | `104` (`±6.44%`) | `0` | `+2.35σ` | `45b097a6…` |
| **West Bengal** | `91,276,115` | `42,057` | `23 → 23` | `0` | `97.73% / 59.28%` | `455` (`±9.98%`) | `91` (`±7.12%`) | `0` | `+3.01σ` | `42a5823f…` |
| **Madhya Pradesh** | `72,626,809` | `58,034` | `55 → 55` | `0` | `98.82% / 79.95%` | `365` (`±9.99%`) | `73` (`±7.50%`) | `0` | `+2.21σ` | `6c0bb84e…` |
| **Tamil Nadu** | `72,147,030` | `18,106` | `38 → 38` | `0` | `99.18% / 92.31%` | `360` (`±9.87%`) | `72` (`±7.28%`) | `0` | `+2.62σ` | `4f91a6ce…` |
| **Rajasthan** | `68,548,437` | `45,752` | `41 → 41` | `0` | `99.65% / 94.62%` | `345` (`±9.99%`) | `69` (`±7.82%`) | `0` | `+3.01σ` | `ec0d4e72…` |
| **Karnataka** | `61,095,297` | `30,806` | `31 → 31` | `0` | `100.00% / 100.00%` | `305` (`±9.99%`) | `61` (`±8.09%`) | `0` | `+3.58σ` | `a54b8dfa…` |
| **Gujarat** | `60,439,692` | `19,209` | `34 → 34` | `0` | `98.47% / 77.95%` | `300` (`±10.00%`) | `60` (`±6.53%`) | `0` | `+3.62σ` | `e681de68…` |
| **Andhra Pradesh** | `49,627,185` | `19,031` | `26 → 26` | `0` | `100.00% / 100.00%` | `250` (`±9.90%`) | `50` (`±7.21%`) | `0` | `+0.57σ` | `5606ec6d…` |
| **Odisha** | `41,974,218` | `53,361` | `30 → 30` | `0` | `98.04% / 73.35%` | `210` (`±9.98%`) | `42` (`±7.16%`) | `0` | `+2.69σ` | `041c3946…` |
| **Telangana** | `34,953,592` | `11,194` | `33 → 33` | `0` | `96.84% / 77.74%` | `175` (`±9.94%`) | `35` (`±8.06%`) | `0` | `+4.92σ` | `ad1f0779…` |
| **Kerala** | `33,406,061` | `2,013` | `14 → 14` | `0` | `99.90% / 99.16%` | `165` (`±9.90%`) | `33` (`±9.13%`) | `0` | `+3.86σ` | `0a52fabb…` |
| **Jharkhand** | `32,988,134` | `33,043` | `24 → 24` | `0` | `96.78% / 75.63%` | `165` (`±9.98%`) | `33` (`±7.16%`) | `0` | `+3.00σ` | `a258fd7a…` |
| **Assam** | `31,205,576` | `26,729` | `35 → 35` | `0` | `95.34% / 69.24%` | `155` (`±9.95%`) | `31` (`±7.41%`) | `0` | `+3.13σ` | `db2966e5…` |
| **Punjab** | `27,743,338` | `13,226` | `23 → 23` | `0` | `97.83% / 85.78%` | `140` (`±9.94%`) | `28` (`±6.63%`) | `0` | `+1.94σ` | `070086b8…` |
| **Chhattisgarh** | `25,545,198` | `21,395` | `33 → 32` | `0` | `93.86% / 75.42%` | `130` (`±10.00%`) | `26` (`±5.68%`) | `0` | `+2.82σ` | `8dcf8187…` |
| **Haryana** | `25,351,462` | `7,346` | `22 → 22` | `0` | `98.31% / 84.18%` | `125` (`±9.98%`) | `25` (`±8.25%`) | `0` | `+3.94σ` | `da80b128…` |
| **NCT of Delhi** | `16,787,941` | `922` | `13 → 13` | `0` | `97.92% / 85.32%` | `85` (`±9.96%`) | `17` (`±6.34%`) | `0` | `+2.13σ` | `c1c42c3a…` |
| **Jammu & Kashmir** | `12,267,013` | `6,584` | `22 → 20` | `0` | `93.49% / 74.97%` | `60` (`±9.48%`) | `12` (`±6.98%`) | `0` | `+3.80σ` | `71fc73dc…` |
| **Uttarakhand** | `10,086,292` | `17,190` | `13 → 13` | `0` | `93.32% / 76.24%` | `50` (`±8.91%`) | `10` (`±5.81%`) | `0` | `+3.74σ` | `4b253fd6…` |
| **Himachal Pradesh** | `6,864,602` | `20,718` | `12 → 12` | `1` | `94.26% / 69.16%` | `36` (`±9.89%`) | `7` (`±8.92%`) | `0` | `+2.31σ` | `f1124e29…` |
| **Tripura** | `3,673,917` | `964` | `8 → 8` | `0` | `80.72% / 66.29%` | `20` (`±7.95%`) | `4` (`±2.18%`) | `0` | `+1.71σ` | `e95d2a13…` |
| **Meghalaya** | `2,966,889` | `6,866` | `12 → 7` | `0` | `82.94% / 59.64%` | `15` (`±9.88%`) | `3` (`±3.25%`) | `0` | `+1.62σ` | `77d477dc…` |
| **Manipur** | `2,855,794` | `2,654` | `16 → 9` | `0` | `73.37% / 59.99%` | `15` (`±9.69%`) | `3` (`±5.27%`) | `0` | `+2.27σ` | `d9633287…` |
| **Nagaland** | `1,978,502` | `1,471` | `17 → 6` | `0` | `90.76% / 78.04%` | `10` (`±8.21%`) | `2` (`±3.17%`) | `0` | `+0.58σ` | `452a47e5…` |
| **Goa** | `1,458,545` | `448` | `2 → 2` | `0` | `100.00% / 100.00%` | `7` (`±6.29%`) | `1` (`±0.00%`) | `0` | Single PC | `eb1f6264…` |
| **Arunachal Pradesh** | `1,383,727` | `5,616` | `27 → 6` | `2` | `94.52% / 83.49%` | `8` (`±8.90%`) | `1` (`±0.00%`) | `0` | Single PC | `24a84419…` |
| **Puducherry** | `1,247,953` | `168` | `2 → 2` | `0` | `100.00% / 100.00%` | `6` (`±7.50%`) | `1` (`±0.00%`) | `0` | Single PC | `c6c6e733…` |
| **Mizoram** | `1,097,206` | `874` | `11 → 2` | `0` | `98.07% / 97.98%` | `5` (`±9.55%`) | `1` (`±0.00%`) | `0` | Single PC | `372637c1…` |
| **Chandigarh** | `1,055,450` | `78` | `1 → 1` | `0` | `100.00% / 100.00%` | `5` (`±6.33%`) | `1` (`±0.00%`) | `0` | Single PC | `825dc536…` |
| **Sikkim** | `610,577` | `462` | `6 → 2` | `1` | `100.00% / 100.00%` | `4` (`±5.03%`) | `1` (`±0.00%`) | `0` | Single PC | `b0d1f52e…` |
| **Dadra & Nagar Haveli and Daman & Diu** | `586,956` | `120` | `3 → 1` | `0` | `100.00% / 100.00%` | `3` (`±6.48%`) | `1` (`±0.00%`) | `0` | Single PC | `d305ed85…` |
| **Andaman & Nicobar Islands** | `380,581` | `740` | `3 → 2` | `1` | `100.00% / 100.00%` | `3` (`±4.65%`) | `1` (`±0.00%`) | `0` | Single PC | `95cb8eee…` |
| **Ladakh** | `274,289` | `243` | `2 → 2` | `2` | `100.00% / 100.00%` | `2` (Sparse) | `1` (`±0.00%`) | `0` | Single PC | `6f24514b…` |
| **Lakshadweep** | `64,473` | `26` | `1 → 1` | `1` | `100.00% / 100.00%` | `1` (Sparse) | `1` (`±0.00%`) | `0` | Single PC | `74694bc1…` |
| **All-India Total (36 / 36)** | **`1,210,854,977`** | **`672,323`** | **`782 → 719`** | **`8`** | **`73.4% – 100.0%`** | **`6,060` (`≤10.0%`)** | **`1,213` (`≤9.13%`)** | **`0`** | **All Neutral** | **36 Verified** |

---

## Open Civic Ecosystem

| Component | Purpose | Link |
|---|---|---|
| **Interactive Public Portal** | Inspect all 36 States & UTs, compare against current boundaries, test alternative rules live in-browser, download Shapefiles, and submit multilingual public feedback | [india-open-delimitation.vercel.app](https://india-open-delimitation.vercel.app) |
| **Political Science Research Paper** | Complete monograph & journal/preprint submission packages (SocArXiv, *Studies in Indian Politics*, *Economic and Political Weekly*) | [paper/amit-kumar-india-open-delimitation.pdf](paper/amit-kumar-india-open-delimitation.pdf) & [paper/submission/](paper/submission/) |
| **Fine-Tuned Multilingual Civic SLM** | 0.5B-parameter multilingual language model (`Qwen2.5-0.5B`) parsing citizen grievances, local physical facts, and rule proposals across 13 Indian languages while blocking rigging attempts | [huggingface.co/amitportal/india-delimitation-civic-slm](https://huggingface.co/amitportal/india-delimitation-civic-slm) |
| **13-Language Civic Dataset** | Open `CC-BY-4.0` training & benchmark dataset of Indian delimitation civic submissions | [huggingface.co/datasets/amitportal/india-delimitation-civic-dataset](https://huggingface.co/datasets/amitportal/india-delimitation-civic-dataset) |
| **Transparent Public Hearing Ledger** | Append-only, Git-versioned public audit trail of citizen submissions with `SHA-256` receipts | [huggingface.co/datasets/amitportal/india-delimitation-public-docket](https://huggingface.co/datasets/amitportal/india-delimitation-public-docket) |

---

## Reproducing, Auditing, and Contributing

```bash
# 1. Install environment
uv sync

# 2. Run & independently verify any Indian State or Union Territory
uv run open-delimitation run uttar-pradesh
uv run open-delimitation verify runs/releases/uttar-pradesh-v1 --datapack runs/datapacks/uttar-pradesh

# 3. Parse a citizen submission in any Indian language via the Civic SLM & Anti-Rigging Firewall
uv run open-delimitation parse-submission "सुपौल जिले में कोसी नदी पर नया पक्का सड़क पुल बन चुका है।"

# 4. Launch the interactive public portal locally
uv run open-delimitation serve --port 8765

# 5. Run the complete 36-state constitutional verification & anti-rigging test suite
uv run pytest -v
```

### Repository Layout

- `spec/` — Human-readable three-tier constitutional rulebooks (`rules-india-v1.yaml` and all 36 State & UT ecological profiles).
- `src/open_delimitation/` — Deterministic multi-scale boundary engine, six-safeguard constitutional firewall, multilingual civic parser (`civic_slm.py`), local server, and distributed volunteer verification runner.
- `api/` — Zero-dependency serverless API powering the public portal, CARTO proxy, multilingual civic intake, and Hugging Face public docket sync.
- `web/` — Interactive all-India 36-state map, swipe comparison, live in-browser rule simulator, client-side ESRI Shapefile exporter, and multilingual Public Hearing interface.
- `paper/` — Political science manuscript (`main.tex`, `amit-kumar-india-open-delimitation.pdf`, vector figures) and ready-to-upload preprint & journal packages (`paper/submission/`).

---

## Licence & Open Governance

This project is released under the **GNU Affero General Public License v3.0 (AGPL-3.0)** so that any government, commission, university, or civic group deploying this software for public boundary-drawing must keep its rules, source code, and data inputs open to every citizen.
