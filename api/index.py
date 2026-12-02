"""Stateless Vercel Python serverless API for India Open Delimitation.

Stdlib-only (zero native binary wheel dependencies on Vercel):
- GET /api/states : lists all published state benchmarks from web/data/*/report.json
- GET /api/config : advertises CARTO Voyager proxy availability when CARTO_API_KEY is set
- GET /api/tile/carto-voyager/{z}/{x}/{y}.png : server-side CARTO Voyager tile proxy using CARTO_API_KEY
- GET /api/carto-style.json : server-side CARTO Voyager GL style JSON proxy
- GET/POST /api/docket : Level-3 Anti-Astroturfing Firewall validator & SHA-256 receipt issuer
"""

from __future__ import annotations

import hashlib
from http.server import BaseHTTPRequestHandler
import json
import os
from pathlib import Path
import re
from urllib.parse import urlparse
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
WEB_DATA = ROOT / "web" / "data"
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

ALLOWED_LEVEL3_FACT_TYPES = frozenset(
    {
        "bridge_crossing",
        "ferry_link",
        "seasonal_closure",
        "shared_canal_command",
        "shared_grazing_common",
        "shared_facility_catchment",
    }
)
FORBIDDEN_CLAIM_FIELDS = frozenset(
    {
        "target_seat",
        "target_constituency",
        "custom_weight",
        "weight_override",
        "party",
        "candidate",
        "religion",
        "caste",
        "vote_share",
        "seat_override",
    }
)
FORBIDDEN_TEXT_PATTERNS = re.compile(
    r"\b(bjp|congress|inc|aap|dmk|aiadmk|shiv\s*sena|ncp|party|mla\s+preference|vote\s+bank|hindu|muslim|christian|sikh|patidar|maratha|vanniyar|thevar|override\s+seat)\b",
    re.I,
)
TILE_RE = re.compile(r"^/api/tile/carto-voyager/(\d+)/(\d+)/(\d+)\.png$")


def _sha256_canonical(obj: dict) -> str:
    raw = json.dumps(obj, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def _validate_level3_claim(payload: dict) -> tuple[bool, dict]:
    if not isinstance(payload, dict):
        return False, {"accepted": False, "status": "rejected_by_firewall", "code": "INVALID_SCHEMA", "reason": "Claim must be a JSON object."}
    bad_keys = sorted(FORBIDDEN_CLAIM_FIELDS.intersection({str(k).lower() for k in payload.keys()}))
    if bad_keys:
        return False, {
            "accepted": False,
            "status": "rejected_by_firewall",
            "code": "FORBIDDEN_FIELD",
            "reason": f"Constitutional firewall blocks subjective/override fields: {', '.join(bad_keys)}.",
        }
    fact_type = str(payload.get("fact_type", "")).strip()
    if fact_type not in ALLOWED_LEVEL3_FACT_TYPES:
        return False, {
            "accepted": False,
            "status": "rejected_by_firewall",
            "code": "DISALLOWED_FACT_TYPE",
            "reason": f"Fact category '{fact_type}' is blocked; only verifiable physical-layer facts are permitted.",
        }
    atom_a = str(payload.get("atom_a", "")).strip()
    atom_b = str(payload.get("atom_b", "")).strip()
    if not atom_a or not atom_b or atom_a == atom_b:
        return False, {
            "accepted": False,
            "status": "rejected_by_firewall",
            "code": "INVALID_ENDPOINTS",
            "reason": "Two distinct geographic unit or constituency IDs are required.",
        }
    src_url = str(payload.get("source_url", "")).strip()
    if not (src_url.startswith("https://") or src_url.startswith("http://")):
        return False, {
            "accepted": False,
            "status": "rejected_by_firewall",
            "code": "MISSING_PUBLIC_CITATION",
            "reason": "A verifiable public http(s) citation URL is mandatory.",
        }
    summary = str(payload.get("evidence_summary", "")).strip()
    if len(summary) < 12 or FORBIDDEN_TEXT_PATTERNS.search(summary):
        return False, {
            "accepted": False,
            "status": "rejected_by_firewall",
            "code": "PARTISAN_OR_INSUFFICIENT_TEXT",
            "reason": "Summary must describe objective non-partisan physical evidence (>= 12 chars).",
        }
    u, v = (atom_a, atom_b) if atom_a < atom_b else (atom_b, atom_a)
    fact_key = f"{fact_type}::{u}::{v}"
    canonical = {
        "state": str(payload.get("state", "gujarat")).lower(),
        "fact_type": fact_type,
        "atom_a": u,
        "atom_b": v,
        "source_url": src_url,
        "fact_key": fact_key,
    }
    return True, {
        "accepted": True,
        "status": "verified_fact",
        "fact_key": fact_key,
        "duplicate_count": 1,
        "reason": "Validated by Constitutional Level-3 Firewall; idempotent key computed (scored symmetrically statewide).",
        "receipt_sha256": _sha256_canonical(canonical),
    }


class handler(BaseHTTPRequestHandler):
    def _send_json(self, obj: dict, status: int = 200) -> None:
        raw = json.dumps(obj, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:
        path = urlparse(self.path).path

        if path == "/api/config":
            has_key = bool(os.environ.get("CARTO_API_KEY", "").strip())
            self._send_json(
                {
                    "hasCartoKey": has_key,
                    "cartoVoyagerTileUrl": "/api/tile/carto-voyager/{z}/{x}/{y}.png"
                    if has_key
                    else "https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png",
                    "cartoVoyagerStyleUrl": "/api/carto-style.json" if has_key else None,
                    "defaultBasemap": "google_hybrid",
                }
            )
            return

        if path == "/api/states":
            states = []
            for st in STATE_ORDER:
                rep_p = WEB_DATA / st / "report.json"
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

        if path == "/api/docket":
            self._send_json({"docket": []})
            return

        if path == "/api/carto-style.json":
            key = os.environ.get("CARTO_API_KEY", "").strip()
            target = (
                f"https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json?key={key}"
                if key
                else "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json"
            )
            try:
                req = Request(target, headers={"User-Agent": "IndiaOpenDelimitation/1.0"})
                with urlopen(req, timeout=10) as resp:
                    body = resp.read()
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Cache-Control", "public, max-age=3600")
                self.end_headers()
                self.wfile.write(body)
            except Exception:
                self._send_json({"error": "Upstream CARTO style unavailable"}, 502)
            return

        m = TILE_RE.match(path)
        if m:
            z, x, y = m.groups()
            key = os.environ.get("CARTO_API_KEY", "").strip()
            target = (
                f"https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key={key}"
                if key
                else f"https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png"
            )
            try:
                req = Request(target, headers={"User-Agent": "IndiaOpenDelimitation/1.0"})
                with urlopen(req, timeout=10) as resp:
                    body = resp.read()
                self.send_response(200)
                self.send_header("Content-Type", "image/png")
                self.send_header("Cache-Control", "public, max-age=86400")
                self.end_headers()
                self.wfile.write(body)
            except Exception:
                self.send_response(502)
                self.end_headers()
            return

        self._send_json({"error": "Not found"}, 404)

    def do_POST(self) -> None:
        path = urlparse(self.path).path
        if path != "/api/docket":
            self._send_json({"error": "Not found"}, 404)
            return
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(min(max(length, 0), 256_000))
        try:
            payload = json.loads(body.decode("utf-8"))
        except Exception:
            self._send_json({"error": "Invalid JSON"}, 400)
            return
        ok, res = _validate_level3_claim(payload)
        self._send_json(res, status=201 if ok else 422)
