"""Command-line interface for India Open Delimitation."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import shutil
import sys

from .datapack import STATE_COMPILE_SPECS, compile_state_datapack
from .pipeline import export_web_bundle, run_state_delimitation, verify_release
from .runner import execute_shard, package_shard, verify_attestation
from .schemas import load_rules


STATE_CONFIGS = {
    "gujarat": ("spec/state-gujarat-v1.yaml", Path("runs/datapacks/gujarat"), Path("runs/releases/gujarat-v1")),
    "himachal": ("spec/state-himachal-v1.yaml", Path("runs/datapacks/himachal"), Path("runs/releases/himachal-v1")),
    "tamilnadu": ("spec/state-tamilnadu-v1.yaml", Path("runs/datapacks/tamilnadu"), Path("runs/releases/tamilnadu-v1")),
    "maharashtra": ("spec/state-maharashtra-v1.yaml", Path("runs/datapacks/maharashtra"), Path("runs/releases/maharashtra-v1")),
    "rajasthan": ("spec/state-rajasthan-v1.yaml", Path("runs/datapacks/rajasthan"), Path("runs/releases/rajasthan-v1")),
    "assam": ("spec/state-assam-v1.yaml", Path("runs/datapacks/assam"), Path("runs/releases/assam-v1")),
    "tripura": ("spec/state-tripura-v1.yaml", Path("runs/datapacks/tripura"), Path("runs/releases/tripura-v1")),
    "meghalaya": ("spec/state-meghalaya-v1.yaml", Path("runs/datapacks/meghalaya"), Path("runs/releases/meghalaya-v1")),
    "arunachal": ("spec/state-arunachal-v1.yaml", Path("runs/datapacks/arunachal"), Path("runs/releases/arunachal-v1")),
    "jammu-kashmir": ("spec/state-jammu-kashmir-v1.yaml", Path("runs/datapacks/jammu-kashmir"), Path("runs/releases/jammu-kashmir-v1")),
    "ladakh": ("spec/state-ladakh-v1.yaml", Path("runs/datapacks/ladakh"), Path("runs/releases/ladakh-v1")),
    "punjab": ("spec/state-punjab-v1.yaml", Path("runs/datapacks/punjab"), Path("runs/releases/punjab-v1")),
    "chandigarh": ("spec/state-chandigarh-v1.yaml", Path("runs/datapacks/chandigarh"), Path("runs/releases/chandigarh-v1")),
    "delhi": ("spec/state-delhi-v1.yaml", Path("runs/datapacks/delhi"), Path("runs/releases/delhi-v1")),
    "bihar": ("spec/state-bihar-v1.yaml", Path("runs/datapacks/bihar"), Path("runs/releases/bihar-v1")),
    "west-bengal": ("spec/state-west-bengal-v1.yaml", Path("runs/datapacks/west-bengal"), Path("runs/releases/west-bengal-v1")),
    "manipur": ("spec/state-manipur-v1.yaml", Path("runs/datapacks/manipur"), Path("runs/releases/manipur-v1")),
    "andhra-pradesh": ("spec/state-andhra-pradesh-v1.yaml", Path("runs/datapacks/andhra-pradesh"), Path("runs/releases/andhra-pradesh-v1")),
    "telangana": ("spec/state-telangana-v1.yaml", Path("runs/datapacks/telangana"), Path("runs/releases/telangana-v1")),
    "karnataka": ("spec/state-karnataka-v1.yaml", Path("runs/datapacks/karnataka"), Path("runs/releases/karnataka-v1")),
    "kerala": ("spec/state-kerala-v1.yaml", Path("runs/datapacks/kerala"), Path("runs/releases/kerala-v1")),
    "andaman-nicobar": ("spec/state-andaman-nicobar-v1.yaml", Path("runs/datapacks/andaman-nicobar"), Path("runs/releases/andaman-nicobar-v1")),
    "lakshadweep": ("spec/state-lakshadweep-v1.yaml", Path("runs/datapacks/lakshadweep"), Path("runs/releases/lakshadweep-v1")),
    "dnhdd": ("spec/state-dnhdd-v1.yaml", Path("runs/datapacks/dnhdd"), Path("runs/releases/dnhdd-v1")),
    "sikkim": ("spec/state-sikkim-v1.yaml", Path("runs/datapacks/sikkim"), Path("runs/releases/sikkim-v1")),
    "mizoram": ("spec/state-mizoram-v1.yaml", Path("runs/datapacks/mizoram"), Path("runs/releases/mizoram-v1")),
    "puducherry": ("spec/state-puducherry-v1.yaml", Path("runs/datapacks/puducherry"), Path("runs/releases/puducherry-v1")),
    "goa": ("spec/state-goa-v1.yaml", Path("runs/datapacks/goa"), Path("runs/releases/goa-v1")),
    "nagaland": ("spec/state-nagaland-v1.yaml", Path("runs/datapacks/nagaland"), Path("runs/releases/nagaland-v1")),
    "uttarakhand": ("spec/state-uttarakhand-v1.yaml", Path("runs/datapacks/uttarakhand"), Path("runs/releases/uttarakhand-v1")),
    "haryana": ("spec/state-haryana-v1.yaml", Path("runs/datapacks/haryana"), Path("runs/releases/haryana-v1")),
    "chhattisgarh": ("spec/state-chhattisgarh-v1.yaml", Path("runs/datapacks/chhattisgarh"), Path("runs/releases/chhattisgarh-v1")),
    "jharkhand": ("spec/state-jharkhand-v1.yaml", Path("runs/datapacks/jharkhand"), Path("runs/releases/jharkhand-v1")),
    "odisha": ("spec/state-odisha-v1.yaml", Path("runs/datapacks/odisha"), Path("runs/releases/odisha-v1")),
    "madhya-pradesh": ("spec/state-madhya-pradesh-v1.yaml", Path("runs/datapacks/madhya-pradesh"), Path("runs/releases/madhya-pradesh-v1")),
    "uttar-pradesh": ("spec/state-uttar-pradesh-v1.yaml", Path("runs/datapacks/uttar-pradesh"), Path("runs/releases/uttar-pradesh-v1")),
}


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="open-delimitation", description="India Open Delimitation CLI")
    sub = parser.add_subparsers(dest="cmd", required=True)

    state_keys = list(STATE_CONFIGS.keys())
    p_dp = sub.add_parser("build-datapack", help="Compile a state's geospatial datapack")
    p_dp.add_argument("state", choices=[*state_keys, "all"])

    p_run = sub.add_parser("run", help="Run the 4-stage constitutional delimitation engine")
    p_run.add_argument("state", choices=state_keys)
    p_run.add_argument("--output", type=Path, default=None)
    p_run.add_argument("--recom-steps", type=int, default=250)
    p_run.add_argument("--export-web", action="store_true", default=True)

    p_ver = sub.add_parser("verify", help="Independently verify a release directory")
    p_ver.add_argument("release_dir", type=Path)
    p_ver.add_argument("--datapack", type=Path, default=None)

    p_srv = sub.add_parser("serve", help="Launch the interactive browser workbench")
    p_srv.add_argument("--port", type=int, default=8765)
    p_srv.add_argument("--host", type=str, default="127.0.0.1")

    p_site = sub.add_parser("build-site", help="Export 100% static GitHub Pages / Cloudflare bundle")
    p_site.add_argument("--output", type=Path, default=Path("dist"))

    p_runr = sub.add_parser("runner", help="Distributed volunteer/CI shard runner")
    r_sub = p_runr.add_subparsers(dest="runner_cmd", required=True)
    r_pkg = r_sub.add_parser("package")
    r_pkg.add_argument("state", choices=state_keys)
    r_pkg.add_argument("--output", type=Path, required=True)
    r_exe = r_sub.add_parser("execute")
    r_exe.add_argument("shard_dir", type=Path)
    r_exe.add_argument("--output", type=Path, required=True)
    r_exe.add_argument("--recom-steps", type=int, default=120)
    r_ver = r_sub.add_parser("verify")
    r_ver.add_argument("work_dir", type=Path)
    r_ver.add_argument("--expected-sha", type=str, default=None)

    p_parse = sub.add_parser("parse-submission", help="Parse a natural-language citizen delimitation submission")
    p_parse.add_argument("text", type=str, help="Citizen grievance, physical fact, rule proposal, or query in any Indian language")
    p_parse.add_argument("--state", type=str, default=None, help="Optional state slug hint")
    p_parse.add_argument("--model", choices=["distilled", "local"], default="distilled")

    p_fetch = sub.add_parser("fetch", help="Download public replication data from Harvard Dataverse or live upstream APIs")
    mode_g = p_fetch.add_mutually_exclusive_group()
    mode_g.add_argument("--dataverse", action="store_true", help="Fetch SHA-256 verified archives from Harvard Dataverse DOI (default)")
    mode_g.add_argument("--live", action="store_true", help="Fetch fresh layers directly from live Esri IAB2024, BharAtlas & GEM-15 endpoints")
    p_fetch.add_argument("--state", choices=[*state_keys, "all"], default="all", help="State slug for --live Esri/GEM-15 fetch")
    p_fetch.add_argument("--manifest", type=Path, default=Path("data/dataverse-manifest.json"), help="Path to Dataverse manifest JSON")

    args = parser.parse_args(argv)

    if args.cmd == "build-datapack":
        targets = state_keys if args.state == "all" else [args.state]
        for st in targets:
            spec_p, dp_dir, _ = STATE_CONFIGS[st]
            rules = load_rules(spec_p)
            m = compile_state_datapack(st, rules, dp_dir)
            print(json.dumps(m, indent=2))

    elif args.cmd == "run":
        spec_p, dp_dir, default_out = STATE_CONFIGS[args.state]
        out_dir = args.output or default_out
        rep = run_state_delimitation(dp_dir, spec_p, out_dir, recom_steps=args.recom_steps)
        if args.export_web:
            export_web_bundle(out_dir, dp_dir, Path("web/data") / args.state)
        print(json.dumps({k: v for k, v in rep.items() if k != "citizen_rules"}, indent=2))

    elif args.cmd == "verify":
        res = verify_release(args.release_dir, args.datapack)
        print(json.dumps(res, indent=2))
        if not res["ok"]:
            sys.exit(1)

    elif args.cmd == "serve":
        from .server import serve_workbench

        serve_workbench(host=args.host, port=args.port)

    elif args.cmd == "build-site":
        out = args.output
        if out.exists():
            shutil.rmtree(out)
        shutil.copytree(Path("web"), out)
        print(f"Built static workbench at {out}")

    elif args.cmd == "runner":
        if args.runner_cmd == "package":
            spec_p, dp_dir, _ = STATE_CONFIGS[args.state]
            m = package_shard(args.state, dp_dir, Path(spec_p), args.output)
            print(json.dumps(m, indent=2))
        elif args.runner_cmd == "execute":
            att = execute_shard(args.shard_dir, args.output, recom_steps=args.recom_steps)
            print(json.dumps(att, indent=2))
        elif args.runner_cmd == "verify":
            v = verify_attestation(args.work_dir, expected_assignments_sha256=args.expected_sha)
            print(json.dumps(v, indent=2))
            if not v["ok"]:
                sys.exit(1)


    elif args.cmd == "parse-submission":
        from .civic_slm import parse_citizen_submission

        res = parse_citizen_submission(
            args.text,
            state_hint=args.state,
            prefer_hf_transformers=(args.model == "local"),
        )
        print(json.dumps(res, ensure_ascii=False, indent=2))

    elif args.cmd == "fetch":
        import hashlib
        import tarfile
        import requests

        if args.live:
            from .bharatlas import prefetch_bharatlas_layers
            from .gem15 import prefetch_gem15_cells_for_bbox
            import pyarrow as pa
            import pyarrow.parquet as pq
            from shapely import make_valid
            from shapely.geometry import shape

            print("Prefetching live BharAtlas CC0/CC-BY GeoParquet layers...", flush=True)
            prefetch_bharatlas_layers(max_workers=6)
            targets = state_keys if args.state == "all" else [args.state]
            out_esri_dir = Path("runs/public-sources/esri_iab2024")
            out_esri_dir.mkdir(parents=True, exist_ok=True)
            esri_url = "https://livingatlas.esri.in/server/rest/services/IAB2024/Village_Demographics_2024/MapServer/0/query"
            fields = (
                "objectid,name,subdistrict,district,lgd_statecode,lgd_districtcode,"
                "lgd_subdistrictcode,lgd_villagecode,censuscode2011,level_2011,tru_2011,"
                "tot_p_2011,p_sc_2011,p_st_2011"
            )
            for st in targets:
                spec = STATE_COMPILE_SPECS[st]
                sc = int(spec["state_code_int"])
                dest = out_esri_dir / f"{st}.parquet"
                if not dest.exists():
                    print(f"Fetching live Esri IAB2024 polygons for {st} (state={sc})...", flush=True)
                    r_ids = requests.get(esri_url, params={"where": f"lgd_statecode={sc}", "returnIdsOnly": "true", "f": "json"}, timeout=30)
                    r_ids.raise_for_status()
                    oids = sorted(r_ids.json().get("objectIds") or [])
                    rows = []
                    for i in range(0, len(oids), 500):
                        r = requests.post(
                            esri_url,
                            data={
                                "objectIds": ",".join(str(x) for x in oids[i : i + 500]),
                                "outFields": fields,
                                "outSR": 4326,
                                "returnGeometry": "true",
                                "f": "geojson",
                            },
                            timeout=120,
                        )
                        r.raise_for_status()
                        for feat in r.json().get("features", []):
                            p = feat.get("properties") or {}
                            geom_obj = feat.get("geometry")
                            if not geom_obj:
                                continue
                            g = shape(geom_obj)
                            if not g.is_valid:
                                g = make_valid(g)
                            if g.is_empty:
                                continue
                            rows.append(
                                {
                                    "objectid": int(p.get("objectid") or 0),
                                    "wkb_wgs84": g.wkb,
                                    "name": str(p.get("name") or ""),
                                    "subdistrict": str(p.get("subdistrict") or ""),
                                    "district": str(p.get("district") or ""),
                                    "lgd_statecode": sc,
                                    "lgd_districtcode": str(p.get("lgd_districtcode") or ""),
                                    "lgd_subdistrictcode": str(p.get("lgd_subdistrictcode") or ""),
                                    "lgd_villagecode": str(p.get("lgd_villagecode") or ""),
                                    "censuscode2011": str(p.get("censuscode2011") or ""),
                                    "level_2011": str(p.get("level_2011") or "Village"),
                                    "tru_2011": str(p.get("tru_2011") or ""),
                                    "tot_p_2011": int(p.get("tot_p_2011") or 0),
                                    "p_sc_2011": int(p.get("p_sc_2011") or 0),
                                    "p_st_2011": int(p.get("p_st_2011") or 0),
                                }
                            )
                    pq.write_table(pa.Table.from_pylist(rows), dest, compression="zstd")
                    print(f"  Saved {dest} ({len(rows):,d} units)", flush=True)
                prefetch_gem15_cells_for_bbox(tuple(spec["bbox"]))
            print("Live upstream fetch complete.")
        else:
            manifest = json.loads(args.manifest.read_text(encoding="utf-8"))
            dl_dir = Path("runs/dataverse-downloads")
            dl_dir.mkdir(parents=True, exist_ok=True)
            print(f"Fetching public Harvard Dataverse archive {manifest['doi_url']}...", flush=True)
            for fentry in manifest.get("files", []):
                fname = str(fentry["filename"])
                url = str(fentry["download_url"])
                exp_sha = str(fentry["sha256"])
                dest = dl_dir / fname
                if not dest.exists() or hashlib.sha256(dest.read_bytes()).hexdigest() != exp_sha:
                    print(f"  Downloading {fname} ({fentry['size_bytes']/1048576:.1f} MB)...", flush=True)
                    tmp = dest.with_suffix(".tmp")
                    with requests.get(url, stream=True, timeout=(30, 600)) as r:
                        r.raise_for_status()
                        h = hashlib.sha256()
                        with tmp.open("wb") as fh:
                            for ch in r.iter_content(chunk_size=1024 * 1024):
                                if ch:
                                    fh.write(ch)
                                    h.update(ch)
                    got_sha = h.hexdigest()
                    if got_sha != exp_sha:
                        tmp.unlink(missing_ok=True)
                        raise RuntimeError(f"SHA-256 mismatch for {fname}: expected {exp_sha}, got {got_sha}")
                    tmp.replace(dest)
                if fname.endswith(".tar.gz"):
                    if fname.startswith("datapacks-"):
                        target_dir = Path("runs/datapacks")
                    elif fname.startswith("public-reference-"):
                        target_dir = Path("runs/public-sources")
                    elif fname.startswith("verified-36state-releases"):
                        target_dir = Path("runs/releases")
                    else:
                        target_dir = Path("runs")
                    target_dir.mkdir(parents=True, exist_ok=True)
                    with tarfile.open(dest, "r:gz") as tf:
                        tf.extractall(target_dir, filter="data")
                    print(f"  [OK] Verified & extracted {fname} -> {target_dir}", flush=True)
            print(f"All Harvard Dataverse replication files verified and ready ({manifest['doi_url']}).")


if __name__ == "__main__":
    main()
