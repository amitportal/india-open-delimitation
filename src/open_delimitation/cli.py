"""Command-line interface for India Open Delimitation."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import shutil
import sys

from .datapack import (
    STATE_COMPILE_SPECS,
    compile_arunachal_datapack,
    compile_assam_datapack,
    compile_gujarat_datapack,
    compile_himachal_datapack,
    compile_maharashtra_datapack,
    compile_meghalaya_datapack,
    compile_named_state_datapack,
    compile_rajasthan_datapack,
    compile_tamilnadu_datapack,
    compile_tripura_datapack,
)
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

    args = parser.parse_args(argv)

    if args.cmd == "build-datapack":
        targets = state_keys if args.state == "all" else [args.state]
        compilers = {
            "gujarat": compile_gujarat_datapack,
            "himachal": compile_himachal_datapack,
            "tamilnadu": compile_tamilnadu_datapack,
            "maharashtra": compile_maharashtra_datapack,
            "rajasthan": compile_rajasthan_datapack,
            "assam": compile_assam_datapack,
            "tripura": compile_tripura_datapack,
            "meghalaya": compile_meghalaya_datapack,
            "arunachal": compile_arunachal_datapack,
        }
        for st in targets:
            spec_p, dp_dir, _ = STATE_CONFIGS[st]
            rules = load_rules(spec_p)
            if st in compilers:
                m = compilers[st](rules, dp_dir)
            elif st in STATE_COMPILE_SPECS:
                m = compile_named_state_datapack(st, rules, dp_dir)
            else:
                raise KeyError(f"No datapack compiler registered for {st}")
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


if __name__ == "__main__":
    main()
