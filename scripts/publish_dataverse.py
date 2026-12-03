"""Package and publish the v2 36-State Open Replication Archive to Harvard Dataverse.

Reads HARVARD_DATAVERSE_API_TOKEN and HARVARD_DATAVERSE_EMAIL from .env, stages compact
(<350 MB) zstd-compressed tarballs, creates/publishes the `india_open_delimitation`
collection under `harvard` if needed, creates & publishes the v2 dataset, verifies public
unauthenticated access, and writes data/dataverse-manifest.json for `open-delimitation fetch`.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
import subprocess
import time
from typing import Any

import requests

from open_delimitation.bharatlas import BHARATLAS_LAYERS


DV_BASE = "https://dataverse.harvard.edu/api"
COLLECTION_ALIAS = "india_open_delimitation"
STAGING_DIR = Path("runs/dataverse-staging")
MANIFEST_OUT = Path("data/dataverse-manifest.json")

REGIONAL_GROUPS: dict[str, list[str]] = {
    "datapacks-part1a-uttar-pradesh-v2.tar.gz": [
        "uttar-pradesh",
    ],
    "datapacks-part1b-north-central-v2.tar.gz": [
        "madhya-pradesh", "bihar", "rajasthan", "delhi", "haryana",
        "punjab", "chandigarh", "uttarakhand", "himachal", "jammu-kashmir", "ladakh",
    ],
    "datapacks-part2a-west-v2.tar.gz": [
        "maharashtra", "gujarat", "dnhdd", "goa",
    ],
    "datapacks-part2b-south-v2.tar.gz": [
        "karnataka", "andhra-pradesh", "telangana", "tamilnadu", "kerala", "puducherry", "lakshadweep",
    ],
    "datapacks-part3-east-northeast-islands-v2.tar.gz": [
        "west-bengal", "odisha", "jharkhand", "chhattisgarh", "assam", "sikkim",
        "arunachal", "nagaland", "manipur", "mizoram", "tripura", "meghalaya", "andaman-nicobar",
    ],
}

EXISTING_DRAFT_DOI = "doi:10.7910/DVN/2ONWIA"


def _load_env() -> dict[str, str]:
    env: dict[str, str] = {}
    for line in Path(".env").read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.strip().startswith("#"):
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for ch in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(ch)
    return h.hexdigest()


def _tar_gz(out_file: Path, base_dir: Path, rel_paths: list[str]) -> Path:
    cmd = ["tar", "-czf", str(out_file), "-C", str(base_dir), *rel_paths]
    subprocess.run(cmd, check=True)
    return out_file


def stage_archives() -> list[tuple[Path, str, list[str]]]:
    """Create clean <350 MB tar.gz archives plus provenance JSON and README."""
    STAGING_DIR.mkdir(parents=True, exist_ok=True)
    for stale in STAGING_DIR.glob("*.tar.zst"):
        stale.unlink(missing_ok=True)
    staged: list[tuple[Path, str, list[str]]] = []

    for fname, states in REGIONAL_GROUPS.items():
        out_p = STAGING_DIR / fname
        if not out_p.exists():
            print(f"Staging {fname} ({len(states)} states)...", flush=True)
            _tar_gz(out_p, Path("runs/datapacks"), states)
        staged.append((out_p, f"Compiled EPSG:7755 planar datapacks (atoms.parquet, edges.parquet, districts.json, manifest.json) for {', '.join(states)}.", ["Data"]))

    ref_p = STAGING_DIR / "public-reference-layers-v2.tar.gz"
    if not ref_p.exists():
        print("Staging public-reference-layers-v2.tar.gz...", flush=True)
        _tar_gz(
            ref_p,
            Path("runs/public-sources"),
            [
                "lgd_gp_crosswalk.parquet",
                "livestock_20th_village.parquet",
                "apmc_markets_datagov.parquet",
                "service_hubs.parquet",
            ],
        )
    staged.append((ref_p, "Slim firewall-clean public reference tables: LGD Gram Panchayat crosswalk, DAHD 20th Livestock Census, Data.gov.in/Agmarknet APMC markets, and NIC Health/UDISE Secondary School service hubs.", ["Data"]))

    rel_p = STAGING_DIR / "verified-36state-releases-v2.tar.gz"
    if not rel_p.exists():
        print("Staging verified-36state-releases-v2.tar.gz...", flush=True)
        rel_dirs = sorted(p.name for p in Path("runs/releases").glob("*-v1") if p.is_dir())
        _tar_gz(rel_p, Path("runs/releases"), rel_dirs)
    staged.append((rel_p, "Verified v2 delimitation releases across all 36 Indian States & UTs: districts, Assembly & Parliamentary GeoJSONs, counterfactual boundary explanations, ESRE certificates, ReCom neutral ensemble audits, and post-freeze reservations.", ["Data"]))

    # Provenance & live upstream URLs catalog
    prov = {
        "schema_version": "india-open-delimitation-provenance-v2",
        "license": "CC-BY-4.0 / CC0-1.0 upstream public sources; AGPL-3.0 code",
        "code_repository": "https://github.com/amitportal/india-open-delimitation",
        "live_portal": "https://india-open-delimitation.vercel.app",
        "huggingface_civic_slm": "https://huggingface.co/amitportal/india-delimitation-civic-slm",
        "live_upstream_sources": {
            "esri_india_iab2024_village_demographics": "https://livingatlas.esri.in/server/rest/services/IAB2024/Village_Demographics_2024/MapServer/0/query",
            "esri_india_iab2024_state_projected": "https://livingatlas.esri.in/server/rest/services/IAB2024/State_Projected_Population_2024/MapServer/0/query",
            "google_gem15_v1_stac": "https://storage.googleapis.com/gem-15-v1/stac/catalog.json",
            "osm_india_extracts": "https://download.openstreetmap.fr/extracts/asia/india/",
            "bharatlas_geoparquet_layers": {k: v["url"] for k, v in BHARATLAS_LAYERS.items()},
            "datagov_agmarknet_apmc": "https://data.gov.in/ (Agmarknet APMC Market Locations)",
            "dahd_livestock_20th": "Department of Animal Husbandry & Dairying (20th Livestock Census)",
            "lgd_panchayats": "https://lgdirectory.gov.in/ & https://data.bharatlas.com/admin/panchayats/LGD_panchayats.parquet",
        },
        "excluded_for_anti_rigging": [
            "Mission Antyodaya self-reported village survey scores (excluded to prevent local bureaucratic manipulation)",
            "All election results, Form 20 booth tallies, party vote shares, voter rolls, incumbent addresses, religious and non-statutory caste columns (hard-blocked by Constitutional Data Firewall)",
        ],
        "post_2027_eo_roadmap": {
            "primary_foundation_embeddings": "TESSERA v2.1 (CC0 10m Sentinel-1 SAR + Sentinel-2 annual temporal embeddings, https://geotessera.org)",
            "habitation_ring_protocol": "500m Living-Condition Ring + 2km Work-Dependency Ring around Census 2027 HLB / PMGSY habitations",
        },
        "files": [],
    }
    for p, desc, _cats in staged:
        prov["files"].append({"filename": p.name, "size_bytes": p.stat().st_size, "sha256": _sha256(p), "description": desc})

    prov_p = STAGING_DIR / "DATA-PROVENANCE-AND-LIVE-URLS.json"
    prov_p.write_text(json.dumps(prov, indent=2) + "\n", encoding="utf-8")
    staged.append((prov_p, "Machine-readable upstream live URLs, anti-rigging exclusions, and SHA-256 checksums for full replication.", ["Documentation"]))

    readme_p = STAGING_DIR / "README-REPLICATION.md"
    readme_p.write_text(
        """# India Open Delimitation v2 — All-36-State Open Replication Archive

This dataset provides complete, firewall-verified, SHA-256-hashed replication inputs and verified outputs for **all 36 Indian States and Union Territories** (1,210,854,977 Census 2011 residents, 6,060 Assembly constituencies, 1,213 Parliamentary constituencies).

## Quick One-Command Replication
```bash
git clone https://github.com/amitportal/india-open-delimitation.git
cd india-open-delimitation
uv sync
uv run open-delimitation fetch --dataverse
uv run pytest -v
```
Or rebuild directly from live public upstream endpoints (Esri India Living Atlas IAB2024, BharAtlas CC0/CC-BY GeoParquets, Google Research GEM-15 STAC, and OpenStreetMap):
```bash
uv run open-delimitation fetch --live --state himachal
uv run open-delimitation build-datapack himachal
uv run open-delimitation run himachal
```
""",
        encoding="utf-8",
    )
    staged.append((readme_p, "Step-by-step replication guide using the open-delimitation CLI.", ["Documentation"]))

    for p, _, _ in staged:
        print(f"  Staged {p.name}: {p.stat().st_size / 1048576:.1f} MB", flush=True)
    return staged


def _ensure_collection(headers: dict[str, str], email: str) -> str:
    r = requests.get(f"{DV_BASE}/dataverses/{COLLECTION_ALIAS}", headers=headers, timeout=20)
    if r.status_code == 200:
        data = r.json().get("data", {})
        if not data.get("isReleased"):
            rp = requests.post(f"{DV_BASE}/dataverses/{COLLECTION_ALIAS}/actions/:publish", headers=headers, timeout=30)
            print("Published existing collection:", rp.status_code, flush=True)
        return COLLECTION_ALIAS

    payload = {
        "name": "India Open Delimitation Project",
        "alias": COLLECTION_ALIAS,
        "dataverseContacts": [{"contactEmail": email}],
        "affiliation": "Independent Research",
        "description": "Open, reproducible, anti-capture electoral delimitation datapacks, rulebooks, and 36-state verified releases for India.",
        "dataverseType": "RESEARCH_PROJECTS",
    }
    rc = requests.post(f"{DV_BASE}/dataverses/harvard", headers=headers, json=payload, timeout=30)
    if rc.status_code in (200, 201):
        print(f"[OK] Created collection {COLLECTION_ALIAS}", flush=True)
        rp = requests.post(f"{DV_BASE}/dataverses/{COLLECTION_ALIAS}/actions/:publish", headers=headers, timeout=30)
        print(f"[OK] Published collection {COLLECTION_ALIAS}: {rp.status_code}", flush=True)
        return COLLECTION_ALIAS
    print(f"[INFO] Sub-dataverse creation returned {rc.status_code}: {rc.text[:250]}; falling back to 'harvard' root.", flush=True)
    return "harvard"


def _md5(path: Path) -> str:
    h = hashlib.md5()
    with path.open("rb") as fh:
        for ch in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(ch)
    return h.hexdigest()


def _upload_file(pid: str, path: Path, description: str, categories: list[str], headers: dict[str, str]) -> dict[str, Any]:
    """Upload via Harvard Dataverse S3 Direct Upload API (fast, streaming, zero proxy timeout)."""
    size = path.stat().st_size
    md5_hex = _md5(path)
    mime = "application/gzip" if path.name.endswith(".tar.gz") else ("application/json" if path.name.endswith(".json") else "text/markdown")

    for attempt in range(4):
        try:
            ru = requests.get(
                f"{DV_BASE}/datasets/:persistentId/uploadurls",
                params={"persistentId": pid, "size": size},
                headers=headers,
                timeout=30,
            )
            ru.raise_for_status()
            udata = ru.json()["data"]
            storage_id = udata["storageIdentifier"]
            part_size = int(udata.get("partSize", size + 1))

            if "url" in udata:
                # Single-part direct PUT to S3 using streaming file handle
                with path.open("rb") as fh:
                    rp = requests.put(
                        udata["url"],
                        data=fh,
                        headers={"x-amz-tagging": "dv-state=temp"},
                        timeout=(60, 1200),
                    )
                rp.raise_for_status()
            elif "urls" in udata:
                # Multipart S3 upload
                etags: dict[str, str] = {}
                with path.open("rb") as fh:
                    for part_num_str, purl in sorted(udata["urls"].items(), key=lambda kv: int(kv[0])):
                        chunk = fh.read(part_size)
                        rp = requests.put(purl, data=chunk, timeout=(60, 1200))
                        rp.raise_for_status()
                        etags[str(part_num_str)] = rp.headers["ETag"].strip('"')
                rc = requests.put(
                    f"https://dataverse.harvard.edu{udata['complete']}",
                    headers=headers,
                    json=etags,
                    timeout=60,
                )
                rc.raise_for_status()

            # Register the S3-uploaded object with Dataverse
            meta = {
                "description": description,
                "categories": categories,
                "restrict": False,
                "storageIdentifier": storage_id,
                "fileName": path.name,
                "mimeType": mime,
                "checksum": {"@type": "MD5", "@value": md5_hex},
            }
            r_add = requests.post(
                f"{DV_BASE}/datasets/:persistentId/add",
                params={"persistentId": pid},
                headers=headers,
                files={"jsonData": (None, json.dumps(meta))},
                timeout=120,
            )
            if r_add.status_code in (200, 201):
                return r_add.json()["data"]["files"][0]
            print(f"  Register {path.name} attempt {attempt+1} returned {r_add.status_code}: {r_add.text[:250]}", flush=True)
        except Exception as exc:
            print(f"  S3 upload {path.name} attempt {attempt+1} error: {exc}", flush=True)
        time.sleep(3 * (attempt + 1))
    raise RuntimeError(f"Failed to upload {path.name} to Harvard Dataverse dataset {pid}")


def main() -> None:
    env = _load_env()
    token = env["HARVARD_DATAVERSE_API_TOKEN"]
    email = env["HARVARD_DATAVERSE_EMAIL"]
    headers = {"X-Dataverse-key": token}

    staged = stage_archives()
    parent_alias = _ensure_collection(headers, email)

    # Check if dataset already created (reuse draft doi:10.7910/DVN/2ONWIA)
    pid = EXISTING_DRAFT_DOI
    if MANIFEST_OUT.exists():
        try:
            existing = json.loads(MANIFEST_OUT.read_text(encoding="utf-8"))
            if existing.get("doi") and existing.get("published"):
                print(f"Manifest already records published DOI {existing['doi']}; skipping re-creation.")
                return
            pid = existing.get("doi") or pid
        except Exception:
            pass

    if not pid:
        ds_meta = {
            "datasetVersion": {
                "license": {
                    "name": "CC BY 4.0",
                    "uri": "http://creativecommons.org/licenses/by/4.0",
                },
                "metadataBlocks": {
                    "citation": {
                        "displayName": "Citation Metadata",
                        "fields": [
                            {
                                "typeName": "title",
                                "multiple": False,
                                "typeClass": "primitive",
                                "value": "Replication Data for: Constitutional by Commitment — Rule-Bound Delimitation Across India's Thirty-Six States and Union Territories (v2)",
                            },
                            {
                                "typeName": "author",
                                "multiple": True,
                                "typeClass": "compound",
                                "value": [
                                    {
                                        "authorName": {"typeName": "authorName", "multiple": False, "typeClass": "primitive", "value": "Kumar, Amit"},
                                        "authorAffiliation": {"typeName": "authorAffiliation", "multiple": False, "typeClass": "primitive", "value": "Independent Researcher, India"},
                                    }
                                ],
                            },
                            {
                                "typeName": "datasetContact",
                                "multiple": True,
                                "typeClass": "compound",
                                "value": [
                                    {
                                        "datasetContactName": {"typeName": "datasetContactName", "multiple": False, "typeClass": "primitive", "value": "Kumar, Amit"},
                                        "datasetContactEmail": {"typeName": "datasetContactEmail", "multiple": False, "typeClass": "primitive", "value": email},
                                    }
                                ],
                            },
                            {
                                "typeName": "dsDescription",
                                "multiple": True,
                                "typeClass": "compound",
                                "value": [
                                    {
                                        "dsDescriptionValue": {
                                            "typeName": "dsDescriptionValue",
                                            "multiple": False,
                                            "typeClass": "primitive",
                                            "value": (
                                                "Complete, firewall-verified, SHA-256-hashed geospatial replication archive for all 36 Indian States and Union Territories "
                                                "(1,210,854,977 Census 2011 residents; 6,060 Assembly constituencies; 1,213 Parliamentary constituencies). "
                                                "Fuses Esri India Living Atlas IAB2024 village/town boundaries & ORGI Census 2011 PCA counts, LGD Gram Panchayat crosswalk, "
                                                "BharAtlas CWC India-WRIS hydrography & Scheduled Areas, Google Research GEM-15 15m bare-earth terrain, MoEFCC WLS/ESZ/CRZ 2019, "
                                                "GSI NGDR Coal & Mineral belts, PMGSY Habitations, NIC HealthGIS, UDISE+ Secondary Schools, Data.gov.in/Agmarknet APMC Markets, "
                                                "DAHD 20th Livestock Census, and OpenStreetMap bridges/passes. Strictly excludes electoral/partisan data and self-reported survey scores. "
                                                "Code & live workbench: https://github.com/amitportal/india-open-delimitation and https://india-open-delimitation.vercel.app."
                                            ),
                                        }
                                    }
                                ],
                            },
                            {
                                "typeName": "subject",
                                "multiple": True,
                                "typeClass": "controlledVocabulary",
                                "value": ["Social Sciences", "Law", "Earth and Environmental Sciences"],
                            },
                            {
                                "typeName": "keyword",
                                "multiple": True,
                                "typeClass": "compound",
                                "value": [
                                    {"keywordValue": {"typeName": "keywordValue", "multiple": False, "typeClass": "primitive", "value": kw}}
                                    for kw in ("electoral delimitation", "India", "redistricting", "constitutional design", "anti-gerrymandering", "open geospatial data")
                                ],
                            },
                        ],
                    }
                },
            }
        }
        r_ds = requests.post(f"{DV_BASE}/dataverses/{parent_alias}/datasets", headers=headers, json=ds_meta, timeout=60)
        if r_ds.status_code not in (200, 201):
            raise RuntimeError(f"Failed creating dataset in {parent_alias}: {r_ds.status_code} {r_ds.text[:400]}")
        pid = r_ds.json()["data"]["persistentId"]
        print(f"[OK] Created draft Harvard Dataverse dataset: {pid}", flush=True)

    # Check already uploaded files (resume-safe)
    r_cur = requests.get(f"{DV_BASE}/datasets/:persistentId/", params={"persistentId": pid}, headers=headers, timeout=30)
    existing_files: dict[str, dict[str, Any]] = {}
    if r_cur.status_code == 200:
        for fobj in r_cur.json().get("data", {}).get("latestVersion", {}).get("files", []):
            df = fobj.get("dataFile", {})
            if df.get("filename"):
                existing_files[df["filename"]] = df

    manifest_files: list[dict[str, Any]] = []
    for path, desc, cats in staged:
        sha = _sha256(path)
        if path.name in existing_files:
            df = existing_files[path.name]
            print(f"  [SKIP] {path.name} already uploaded (id={df['id']})", flush=True)
        else:
            print(f"  Uploading {path.name} ({path.stat().st_size / 1048576:.1f} MB)...", flush=True)
            finfo = _upload_file(pid, path, desc, cats, headers)
            df = finfo["dataFile"]
            print(f"  [OK] Uploaded {path.name} -> datafile_id={df['id']}", flush=True)
        manifest_files.append(
            {
                "filename": path.name,
                "datafile_id": int(df["id"]),
                "download_url": f"https://dataverse.harvard.edu/api/access/datafile/{df['id']}",
                "size_bytes": path.stat().st_size,
                "sha256": sha,
                "description": desc,
            }
        )

    # Publish major v1.0
    r_pub = requests.post(
        f"{DV_BASE}/datasets/:persistentId/actions/:publish",
        params={"persistentId": pid, "type": "major"},
        headers=headers,
        timeout=60,
    )
    if r_pub.status_code not in (200, 201):
        raise RuntimeError(f"Failed publishing dataset {pid}: {r_pub.status_code} {r_pub.text[:400]}")
    print(f"[OK] Published Harvard Dataverse dataset {pid}!", flush=True)

    # Unauthenticated verification
    time.sleep(3)
    r_ver = requests.get(
        f"{DV_BASE}/datasets/:persistentId/",
        params={"persistentId": pid},
        headers={"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) IndiaOpenDelimitation/2.0"},
        timeout=30,
    )
    assert r_ver.status_code == 200, f"Public verification failed: {r_ver.status_code}"
    vstate = r_ver.json()["data"]["latestVersion"]["versionState"]
    assert vstate == "RELEASED", f"Expected RELEASED, got {vstate}"

    doi_bare = pid.replace("doi:", "")
    manifest = {
        "schema_version": "dataverse-manifest-v2",
        "collection_alias": parent_alias,
        "doi": pid,
        "doi_url": f"https://doi.org/{doi_bare}",
        "dataverse_url": f"https://dataverse.harvard.edu/dataset.xhtml?persistentId={pid}",
        "version_state": vstate,
        "published": True,
        "files": manifest_files,
    }
    MANIFEST_OUT.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST_OUT.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"[VERIFIED PUBLIC] {manifest['doi_url']} -> saved to {MANIFEST_OUT}", flush=True)


if __name__ == "__main__":
    main()
