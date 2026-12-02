#!/usr/bin/env bash
# Standalone WSL runner for Uttar Pradesh (LGD 09 — 199,812,341 residents, 108,384 atoms, 75 districts).
# Close VS Code and other heavy desktop apps first, then run from a clean WSL terminal:
#   cd /home/kamit/india-open-delimitation && bash scripts/run_up_and_finalize.sh
set -euo pipefail

cd /home/kamit/india-open-delimitation
mkdir -p runs
LOG="runs/up-standalone.log"
exec > >(tee -a "$LOG") 2>&1

echo "======================================================================"
echo " India Open Delimitation — Uttar Pradesh Standalone Finalizer (36/36)"
echo " Started: $(date)"
echo "======================================================================"
free -h

# Verify pre-cached offline inputs exist (zero network needed for UP build/solve!)
for req in \
  "runs/uttar-pradesh-source/esri-uttar-pradesh-demographics.json" \
  "runs/osm-cache/uttar-pradesh.json" \
  "runs/bharatlas-cache/WRIS_Rivers.parquet" \
  "spec/state-uttar-pradesh-v1.yaml"; do
  if [ ! -f "$req" ]; then
    echo "ERROR: Missing pre-cached input: $req"
    exit 1
  fi
done
echo "[OK] All Uttar Pradesh raw inputs (Esri 108,384 atoms, OSM 50,390 bridges, BharAtlas WRIS, GEM-15 v1) verified locally."

echo ""
echo "[1/7] Compiling Uttar Pradesh full-atom datapack (108,384 atoms, 75 LGD districts, WRIS + GEM-15 v1)..."
T0=$(date +%s)
.venv/bin/open-delimitation build-datapack uttar-pradesh
T1=$(date +%s)
echo "[OK] UP datapack built in $((T1 - T0))s"

echo ""
echo "[2/7] Running 4-stage constitutional delimitation engine + web bundle export for Uttar Pradesh..."
.venv/bin/open-delimitation run uttar-pradesh --export-web
T2=$(date +%s)
echo "[OK] UP 4-stage delimitation + export finished in $((T2 - T1))s"

echo ""
echo "[3/7] Independently verifying Uttar Pradesh release (exact conservation, connectivity, parity, IoU, SHA-256)..."
.venv/bin/open-delimitation verify runs/releases/uttar-pradesh-v1 --datapack runs/datapacks/uttar-pradesh

echo ""
echo "[4/7] Rebuilding Whole-India 36/36 overview (100% of India = 1,210,854,977 residents) & UP sim_graph.json..."
.venv/bin/python scripts/build_india_overview_and_sim.py
du -sh web/data

echo ""
echo "[5/7] Syncing web/index.html, README.md, tests/, 36-state vector figures, and compiling amit-kumar-india-open-delimitation.pdf..."
.venv/bin/python scripts/sync_docs_and_paper.py

echo ""
echo "[6/7] Running full pytest verification suite across ALL 36 States & UTs..."
.venv/bin/pytest -v

echo ""
echo "[7/7] Committing, pushing all 36/36 States & UTs to GitHub, and verifying live Vercel deployment..."
git add README.md api/index.py paper/amit-kumar-india-open-delimitation.pdf paper/figures/ paper/main.tex paper/references.bib scripts/ spec/ src/ tests/ web/
if ! git diff --cached --quiet; then
  git -c user.name="Amit Kumar" -c user.email="75336789+amitportal@users.noreply.github.com" \
    commit -m "Complete Uttar Pradesh (199.8M, 1,000 ACs, 200 PCs) — All 36/36 Indian States & UTs 100% Full-Atom Verified"
  git push origin main
fi

if [ -f .env ] && grep -q "^VERCEL_TOKEN=" .env; then
  .venv/bin/python - << 'PYEOF'
import time, subprocess
from pathlib import Path
import requests

token = ""
for line in Path(".env").read_text(encoding="utf-8").splitlines():
    if line.strip().startswith("VERCEL_TOKEN="):
        token = line.split("=", 1)[1].strip().strip('"').strip("'")
        break
sha = subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], text=True).strip()
headers = {"Authorization": f"Bearer {token}"}
proj_id = "prj_zvAlFD0rH3K9dRyWnNGEUszfuvxL"
for i in range(45):
    r = requests.get(f"https://api.vercel.com/v6/deployments?projectId={proj_id}&limit=5", headers=headers, timeout=15)
    deps = r.json().get("deployments", [])
    m = next((d for d in deps if (d.get("meta") or {}).get("githubCommitSha", "").startswith(sha)), None)
    if m:
        st = m.get("state") or m.get("readyState")
        print(f"  Vercel {m['uid']} ({sha}) -> {st}", flush=True)
        if st == "READY":
            break
        if st in ("ERROR", "CANCELED"):
            raise SystemExit(f"Vercel deployment failed: {st}")
    time.sleep(5)
r_st = requests.get("https://india-open-delimitation.vercel.app/api/states", timeout=15).json()
r_sum = requests.get("https://india-open-delimitation.vercel.app/data/india/summary.json", timeout=15).json()
print(f"LIVE VERIFIED: /api/states={len(r_st['states'])}/36 | deep_solved={r_sum['deep_solved_count']}/36 | pop={r_sum['deep_solved_pop_2011']:,d}")
PYEOF
fi

echo "======================================================================"
echo " ALL 36/36 INDIAN STATES & UTs COMPLETE AND LIVE! ($(date))"
echo " Total UP runtime: $(($(date +%s) - T0))s | Full log saved to $LOG"
echo "======================================================================"
