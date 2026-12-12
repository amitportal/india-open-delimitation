"""Local interactive workbench HTTP server with Open Multilingual Public Hearing Portal & Anti-Rigging Firewall."""

from __future__ import annotations

from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import sqlite3
from typing import Any
from urllib.parse import urlparse
from urllib.request import Request, urlopen

from .civic_slm import HF_DATASET_REPO, HF_DOCKET_REPO, HF_MODEL_REPO, parse_citizen_submission
from .firewall import compile_level3_docket, sha256_json


ROOT_DIR = Path(__file__).resolve().parents[2]
WEB_ROOT = ROOT_DIR / "web"
DOCKET_DB = Path("runs/public_docket.sqlite")
STATE_ORDER = (
    "uttar-pradesh",
    "maharashtra",
    "bihar",
    "west-bengal",
    "madhya-pradesh",
    "tamilnadu",
    "rajasthan",
    "karnataka",
    "gujarat",
    "andhra-pradesh",
    "odisha",
    "telangana",
    "kerala",
    "jharkhand",
    "assam",
    "punjab",
    "chhattisgarh",
    "haryana",
    "delhi",
    "jammu-kashmir",
    "uttarakhand",
    "himachal",
    "tripura",
    "meghalaya",
    "manipur",
    "nagaland",
    "goa",
    "arunachal",
    "puducherry",
    "mizoram",
    "chandigarh",
    "sikkim",
    "dnhdd",
    "andaman-nicobar",
    "ladakh",
    "lakshadweep",
)
SPA_ROUTE_RE = re.compile(r"^/(india|simulate|downloads|rules|audit|docket|state/[a-z0-9_-]+(?:/[a-z0-9_-]+)?)/?$")
BILL2026_ROUTE_RE = re.compile(r"^/bill-2026(?:/state/[a-z0-9_-]+|/[a-z0-9_-]+)?/?$")
EXPLAINER_ROUTE_RE = re.compile(r"^/(what-is-a-constituency|constituency|explainer)/?$")
HOWITWORKS_ROUTE_RE = re.compile(r"^/(how-it-works|what-if|guide)/?$")
TILE_RE = re.compile(r"^/api/tile/carto-voyager/(\d+)/(\d+)/(\d+)\.png$")


def _load_dotenv_key(name: str = "CARTO_API_KEY") -> str:
    val = os.environ.get(name, "").strip()
    if val:
        return val
    env_file = ROOT_DIR / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            s = line.strip()
            if not s or s.startswith("#") or "=" not in s:
                continue
            k, v = s.split("=", 1)
            if k.strip() == name:
                return v.strip().strip('"').strip("'")
    return ""


def _init_docket_db(db_path: Path) -> None:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(db_path) as con:
        con.execute(
            """
            CREATE TABLE IF NOT EXISTS claims (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                state TEXT NOT NULL,
                claim_json TEXT NOT NULL,
                status TEXT NOT NULL,
                code TEXT NOT NULL,
                reason TEXT NOT NULL,
                fact_key TEXT
            )
            """
        )


def create_app_handler(web_dir: Path = WEB_ROOT, docket_db: Path = DOCKET_DB):
    _init_docket_db(docket_db)
    carto_api_key = _load_dotenv_key("CARTO_API_KEY")

    # Preload known atom IDs or seat IDs per state for structured Level-3 validation
    known_ids: dict[str, set[str]] = {}
    for st in STATE_ORDER:
        ids: set[str] = set()
        dp_manifest = Path(f"runs/datapacks/{st}/atoms.parquet")
        if dp_manifest.exists():
            import pyarrow.parquet as pq

            ids.update(str(x) for x in pq.read_table(dp_manifest, columns=["atom_id"])["atom_id"].to_pylist())
        ac_geo = web_dir / "data" / st / "assembly.geojson"
        if ac_geo.exists():
            for f in json.loads(ac_geo.read_text(encoding="utf-8"))["features"]:
                ids.add(str(f["properties"]["id"]))
        known_ids[st] = ids

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
            return

        def _send_json(self, obj: Any, status: int = 200) -> None:
            raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(raw)

        def _send_file(self, path: Path) -> None:
            if not path.exists() or not path.is_file():
                self.send_error(HTTPStatus.NOT_FOUND)
                return
            ext = path.suffix.lower()
            ctype = {
                ".html": "text/html; charset=utf-8",
                ".css": "text/css; charset=utf-8",
                ".js": "application/javascript; charset=utf-8",
                ".json": "application/json; charset=utf-8",
                ".geojson": "application/geo+json; charset=utf-8",
                ".svg": "image/svg+xml",
                ".png": "image/png",
                ".pdf": "application/pdf",
                ".zip": "application/zip",
            }.get(ext, "application/octet-stream")
            data = path.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self) -> None:
            parsed = urlparse(self.path)
            path = parsed.path

            if path == "/api/config":
                self._send_json(
                    {
                        "hasCartoKey": bool(carto_api_key),
                        "cartoVoyagerTileUrl": "/api/tile/carto-voyager/{z}/{x}/{y}.png"
                        if carto_api_key
                        else "https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png",
                        "cartoVoyagerStyleUrl": "/api/carto-style.json" if carto_api_key else None,
                        "defaultBasemap": "google_hybrid",
                        "hfModelRepo": HF_MODEL_REPO,
                        "hfDatasetRepo": HF_DATASET_REPO,
                        "hfDocketRepo": HF_DOCKET_REPO,
                    }
                )
                return

            if path == "/api/carto-style.json":
                target = (
                    f"https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json?key={carto_api_key}"
                    if carto_api_key
                    else "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json"
                )
                try:
                    req = Request(target, headers={"User-Agent": "IndiaOpenDelimitation/2.0"})
                    with urlopen(req, timeout=10) as resp:
                        body = resp.read()
                    self.send_response(200)
                    self.send_header("Content-Type", "application/json; charset=utf-8")
                    self.send_header("Content-Length", str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)
                except Exception:
                    self._send_json({"error": "CARTO style unavailable"}, 502)
                return

            m = TILE_RE.match(path)
            if m:
                z, x, y = m.groups()
                target = (
                    f"https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key={carto_api_key}"
                    if carto_api_key
                    else f"https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png"
                )
                try:
                    req = Request(target, headers={"User-Agent": "IndiaOpenDelimitation/2.0"})
                    with urlopen(req, timeout=10) as resp:
                        body = resp.read()
                    self.send_response(200)
                    self.send_header("Content-Type", "image/png")
                    self.send_header("Content-Length", str(len(body)))
                    self.send_header("Cache-Control", "public, max-age=86400")
                    self.end_headers()
                    self.wfile.write(body)
                except Exception:
                    self.send_error(HTTPStatus.BAD_GATEWAY)
                return

            if path == "/api/states":
                states = []
                for st in STATE_ORDER:
                    rep_p = web_dir / "data" / st / "report.json"
                    if rep_p.exists():
                        r = json.loads(rep_p.read_text(encoding="utf-8"))
                        states.append(
                            {
                                "key": st,
                                "state_name": r["state_name"],
                                "population": r["population"],
                                "districts": r["district_count"],
                                "assembly_seats": r["assembly_seats"],
                                "parliament_seats": r["parliament_seats"],
                                "current_ac_seats": r.get("current_ac_seats"),
                                "current_pc_seats": r.get("current_pc_seats"),
                            }
                        )
                self._send_json({"states": states})
                return

            if path.startswith("/api/state/"):
                parts = path.strip("/").split("/")
                if len(parts) == 3:
                    st = parts[2]
                    rep_p = web_dir / "data" / st / "report.json"
                    if not rep_p.exists():
                        self._send_json({"error": "Unknown state"}, 404)
                        return
                    self._send_json(json.loads(rep_p.read_text(encoding="utf-8")))
                    return

            if path == "/api/docket":
                with sqlite3.connect(docket_db) as con:
                    rows = con.execute(
                        "SELECT id, created_at, state, claim_json, status, code, reason, fact_key "
                        "FROM claims ORDER BY id DESC LIMIT 100"
                    ).fetchall()
                items = []
                for r in rows:
                    cobj = json.loads(r[3])
                    items.append(
                        {
                            "id": r[0],
                            "created_at": r[1],
                            "state": r[2],
                            "claim": cobj,
                            "message": cobj.get("message") or cobj.get("evidence_summary", ""),
                            "language": cobj.get("language", "English"),
                            "channel": cobj.get("channel", "local_physical_evidence"),
                            "intent": cobj.get("intent") or cobj.get("fact_type", ""),
                            "matched_places": cobj.get("matched_places", []),
                            "summary_en": cobj.get("summary_en", ""),
                            "status": r[4],
                            "code": r[5],
                            "reason": r[6],
                            "fact_key": r[7],
                        }
                    )
                self._send_json({"docket": items, "hf_docket_url": f"https://huggingface.co/datasets/{HF_DOCKET_REPO}"})
                return

            if path == "/api/bill2026/states":
                summary_p = web_dir / "data" / "bill2026" / "india" / "summary.json"
                if summary_p.exists():
                    self._send_json(json.loads(summary_p.read_text(encoding="utf-8")))
                else:
                    self._send_json({"states": []})
                return

            # 3Blue1Brown Visual Guide standalone page routes -> serve what-is-a-constituency.html with 200 OK
            if EXPLAINER_ROUTE_RE.match(path):
                self._send_file(web_dir / "what-is-a-constituency.html")
                return

            # Plain-language "How It Works" explainer & What-If Lab
            if HOWITWORKS_ROUTE_RE.match(path):
                self._send_file(web_dir / "how-it-works.html")
                return

            # 2026 Bill (+50% / 2051 Freeze) standalone page routes -> serve bill-2026.html with 200 OK
            if BILL2026_ROUTE_RE.match(path):
                self._send_file(web_dir / "bill-2026.html")
                return

            # SPA client-side History API routes -> serve index.html with 200 OK
            if path in ("/", "") or SPA_ROUTE_RE.match(path):
                self._send_file(web_dir / "index.html")
                return

            # Single source of truth for the research paper PDF
            if path in ("/amit-kumar-india-open-delimitation.pdf", "/paper.pdf"):
                self._send_file(ROOT_DIR / "paper" / "amit-kumar-india-open-delimitation.pdf")
                return

            # Static files under web/
            rel = path.lstrip("/")
            target = (web_dir / rel).resolve()
            if not str(target).startswith(str(web_dir.resolve())):
                self.send_error(HTTPStatus.FORBIDDEN)
                return
            self._send_file(target)

        def do_POST(self) -> None:
            parsed = urlparse(self.path)
            if parsed.path not in ("/api/docket", "/api/civic-intake"):
                self._send_json({"error": "Not found"}, 404)
                return
            length = int(self.headers.get("Content-Length", "0"))
            body = self.rfile.read(min(length, 512_000))
            try:
                payload = json.loads(body.decode("utf-8"))
            except Exception:
                self._send_json({"error": "Invalid JSON"}, 400)
                return

            # Natural-language multilingual civic submission path
            if isinstance(payload, dict) and "message" in payload:
                res = parse_citizen_submission(
                    str(payload.get("message", "")),
                    state_hint=str(payload.get("state", "")),
                    locality_hint=str(payload.get("locality", "")),
                    source_url=str(payload.get("source_url", "")),
                )
                persist = bool(payload.get("persist", True))
                state = res.get("state", "all-india")
                stored = {
                    **payload,
                    "language": res.get("language", "English"),
                    "channel": res.get("channel", ""),
                    "intent": res.get("intent", ""),
                    "matched_places": res.get("matched_places", []),
                    "summary_en": res.get("summary_en", ""),
                }
                if not res.get("accepted"):
                    if persist:
                        with sqlite3.connect(docket_db) as con:
                            con.execute(
                                "INSERT INTO claims(state, claim_json, status, code, reason, fact_key) VALUES (?, ?, ?, ?, ?, ?)",
                                (state, json.dumps(stored, ensure_ascii=False), res["status"], res["code"], res["reason"], res.get("fact_key")),
                            )
                    self._send_json(res, status=422)
                    return

                # Idempotent merge check runs for previews too (read-only), so citizens can see
                # whether their submission would join an existing record before submitting.
                with sqlite3.connect(docket_db) as con:
                    existing = con.execute(
                        "SELECT COUNT(*) FROM claims WHERE state = ? AND fact_key = ? AND status NOT LIKE 'blocked%' AND status NOT LIKE 'rejected%'",
                        (state, res["fact_key"]),
                    ).fetchone()[0]
                    if existing > 0:
                        res["status"] = "deduplicated_existing_fact"
                        res["duplicate_count"] = existing + 1
                        res["reason"] = "Duplicate submission merged idempotently under the same canonical key (zero extra weight granted to coordinated floods)."
                    if persist:
                        con.execute(
                            "INSERT INTO claims(state, claim_json, status, code, reason, fact_key) VALUES (?, ?, ?, ?, ?, ?)",
                            (state, json.dumps(stored, ensure_ascii=False), res["status"], "OK", res["reason"], res["fact_key"]),
                        )
                res["preview"] = not persist
                self._send_json(res, status=201)
                return

            # Backward-compatible structured Level-3 fact claim path
            state = str(payload.get("state", "gujarat")).lower()
            valid_ids = known_ids.get(state, set())
            if not valid_ids:
                valid_ids = {str(payload.get("atom_a", "")), str(payload.get("atom_b", ""))} - {""}

            verified, rejected = compile_level3_docket([payload], valid_ids)
            if rejected:
                rej = rejected[0]
                with sqlite3.connect(docket_db) as con:
                    con.execute(
                        "INSERT INTO claims(state, claim_json, status, code, reason, fact_key) VALUES (?, ?, ?, ?, ?, ?)",
                        (state, json.dumps(payload), "rejected_by_firewall", rej.code, rej.reason, None),
                    )
                self._send_json(
                    {
                        "accepted": False,
                        "status": "rejected_by_firewall",
                        "code": rej.code,
                        "reason": rej.reason,
                    },
                    status=422,
                )
                return

            vf = verified[0]
            with sqlite3.connect(docket_db) as con:
                existing = con.execute(
                    "SELECT COUNT(*) FROM claims WHERE state = ? AND fact_key = ? AND status = 'verified_fact'",
                    (state, vf.fact_key),
                ).fetchone()[0]
                status_lbl = "deduplicated_existing_fact" if existing > 0 else "verified_fact"
                reason = (
                    "Duplicate factual submission merged idempotently (zero extra weight granted)."
                    if existing > 0
                    else "Accepted into Level-3 factual layer docket; scored symmetrically statewide under Level-2 rules."
                )
                con.execute(
                    "INSERT INTO claims(state, claim_json, status, code, reason, fact_key) VALUES (?, ?, ?, ?, ?, ?)",
                    (state, json.dumps(payload), status_lbl, "OK", reason, vf.fact_key),
                )
            self._send_json(
                {
                    "accepted": True,
                    "status": status_lbl,
                    "fact_key": vf.fact_key,
                    "duplicate_count": existing + 1,
                    "reason": reason,
                    "receipt_sha256": sha256_json(vf.to_dict()),
                },
                status=201,
            )

    return Handler


def serve_workbench(host: str = "127.0.0.1", port: int = 8765) -> None:
    handler = create_app_handler()
    server = ThreadingHTTPServer((host, port), handler)
    print(f"India Open Delimitation workbench running at http://{host}:{port}", flush=True)
    server.serve_forever()
