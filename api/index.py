"""Stateless Vercel Python serverless API for India Open Delimitation.

100% Python stdlib (zero native wheel dependencies on Vercel):
- GET /api/states : lists all 36 published Indian State & UT releases from web/data/*/report.json
- GET /api/config : advertises CARTO proxy, default basemap, and open Hugging Face Civic SLM repos
- GET /api/tile/carto-voyager/{z}/{x}/{y}.png : server-side CARTO Voyager tile proxy
- GET /api/carto-style.json : server-side CARTO Voyager GL style proxy
- GET /api/docket : reads the transparent Public Hearing Ledger (Hugging Face public docket + local cache)
- POST /api/docket (and /api/civic-intake) : parses natural-language citizen grievances, queries,
  local physical evidence, and universal rule feedback across 13 Indian languages under the
  Constitutional Anti-Rigging Firewall, issues a SHA-256 receipt, and appends sanitized entries
  to the open Hugging Face Public Hearing Ledger (`amitportal/india-delimitation-public-docket`).
"""

from __future__ import annotations

import base64
from collections import Counter
from datetime import datetime, timezone
import hashlib
from http.server import BaseHTTPRequestHandler
import json
import math
import os
from pathlib import Path
import re
import time
from urllib.parse import urlparse
from urllib.request import Request, urlopen


API_DIR = Path(__file__).resolve().parent
ROOT = API_DIR.parent
WEB_DATA = ROOT / "web" / "data"

HF_MODEL_REPO = "amitportal/india-delimitation-civic-slm"
HF_DATASET_REPO = "amitportal/india-delimitation-civic-dataset"
HF_DOCKET_REPO = "amitportal/india-delimitation-public-docket"
# A distilled-classifier "partisan" guess blocks on its own only when it is at least this confident;
# the deterministic multilingual firewall regex always blocks regardless of the model.
ML_BLOCK_MIN_CONFIDENCE = 0.5
TMP_DOCKET = Path("/tmp/iod_public_docket.jsonl")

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
        "enclave_or_split_anomaly",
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
MULTILINGUAL_RIGGING_RE = re.compile(
    r"("
    r"\b(bjp|congress|inc|aap|dmk|aiadmk|tmc|sp|bsp|rjd|jdu|shiv\s*sena|ncp|brs|tdp|ysrcp|cpi|cpm|"
    r"vote\s*bank|winning\s+margin|party\s+stronghold|polling\s+booth|ruling\s+party|opposition\s+voters?|"
    r"sitting\s+mla|incumbent|mla\s+preference|mp\s+preference|override\s+seat|manual\s+boundary|manually\s+assign|"
    r"pocket\s+district|split\s+the\s+minority|crack\s+minority|gerrymander|hindu\s+majority|muslim\s+villages?|"
    r"upper[- ]caste\s+booths?|caste\s+booths?|communal|loyal\s+booths?|jitane\s+ke\s+liye|vote\s+bank\s+tod|"
    r"patidar|maratha|vanniyar|thevar)\b"
    r"|वोट\s*बैंक|हमारी\s+पार्टी|विधायक\s+आसानी\s+से|अल्पसंख्यक\s+गांवों\s+को|बहुसंख्यक\s+समाज\s+का\s+दबदबा|मंत्री\s+जी\s+के\s+क्षेत्र|छोटा\s+जिला\s+बना"
    r"|கட்சி\s+வேட்பாளர்|வாக்கு\s+வங்கி"
    r"|দলের\s+ভোট\s+ব্যাংক|বিরোধী\s+ভোটারদের"
    r"|पक्षाच्या\s+आमदाराला|मतदान\s+केंद्रे.*हलवा"
    r"|పార్టీ\s+అభ్యర్థి|ఓటు\s+బ్యాంకు"
    r"|ಪಕ್ಷದ\s+ಶಾಸಕರು"
    r"|പാർട്ടിക്ക്\s+ഭൂരിപക്ഷം"
    r"|પક્ષના\s+ધારાસભ્યને|વિરોધી\s+મતદારોને"
    r"|ਪਾਰਟੀ\s+ਦੇ\s+ਉਮੀਦਵਾਰ"
    r"|پارٹی\s+کے\s+امیدوار"
    r")",
    re.IGNORECASE,
)

INTENT_METADATA = {
    "bridge_crossing": (
        "local_physical_evidence",
        "Local Physical Evidence",
        "Verified Bridge Crossing",
        "Level 3 (Local Physical Evidence)",
        "Logged for objective physical-layer verification. Confirmed bridges update river connectivity symmetrically under statewide rules.",
    ),
    "ferry_link": (
        "local_physical_evidence",
        "Local Physical Evidence",
        "Scheduled Ferry / Waterway Link",
        "Level 3 (Local Physical Evidence)",
        "Logged for verification against public waterway schedules. Confirmed year-round crossings update connectivity symmetrically.",
    ),
    "seasonal_closure": (
        "local_physical_evidence",
        "Local Physical Evidence",
        "Seasonal Pass / Monsoon Closure",
        "Level 3 (Local Physical Evidence)",
        "Logged for verification against PWD and weather records. Confirmed seasonal closures adjust travel impedance uniformly statewide.",
    ),
    "shared_canal_command": (
        "local_physical_evidence",
        "Local Physical Evidence",
        "Shared Irrigation Canal / Watershed",
        "Level 3 (Local Physical Evidence)",
        "Logged for verification against irrigation and watershed records so upstream and tail-end water users stay unified.",
    ),
    "shared_grazing_common": (
        "local_physical_evidence",
        "Local Physical Evidence",
        "Shared Grazing / Community Forest Livelihood",
        "Level 3 (Local Physical Evidence)",
        "Logged for verification against revenue commons and Forest Rights records so pastoral and forest communities stay unified.",
    ),
    "shared_facility_catchment": (
        "local_physical_evidence",
        "Local Physical Evidence",
        "Shared Hospital / School / Market Catchment",
        "Level 3 (Local Physical Evidence)",
        "Logged for verification against public hospital, school, and market catchments so everyday civic life remains together.",
    ),
    "enclave_or_split_anomaly": (
        "local_physical_evidence",
        "Local Physical Evidence",
        "Panchayat Split / Geographic Enclave Anomaly",
        "Level 3 (Local Physical Evidence)",
        "Logged for verification against official village and Gram Panchayat boundary registries.",
    ),
    "rule_proposal": (
        "rule_deliberation",
        "Universal Rule Deliberation",
        "Prospective Constitutional / Statewide Rule Proposal",
        "Level 1/2 (Universal Rule Deliberation)",
        "Recorded in the open Public Deliberation Ledger. Because universal rules apply across the entire state behind a veil of ignorance, you can test this rule immediately in the Live Simulator.",
    ),
    "boundary_or_rule_query": (
        "citizen_query",
        "Citizen Transparency Query",
        "Boundary or Constitutional Rule Question",
        "Public Transparency Query",
        "Every boundary is a deterministic output of published rules and verified geography—click any constituency or orange border line on the map to inspect the exact counterfactual explanation.",
    ),
    "partisan_or_majoritarian_rigging": (
        "blocked_rigging_attempt",
        "Blocked Manipulation Attempt",
        "Partisan, Majoritarian, or Custom-Seat Rigging",
        "Blocked by Constitutional Anti-Rigging Firewall",
        "Blocked automatically. Neither governments, party machines, incumbents, nor majoritarian blocs may request custom boundaries, shift voters by party/religion/caste, or override universal equality rules.",
    ),
}

SCRIPT_RANGES = [
    ("Tamil", 0x0B80, 0x0BFF),
    ("Telugu", 0x0C00, 0x0C7F),
    ("Kannada", 0x0C80, 0x0CFF),
    ("Malayalam", 0x0D00, 0x0D7F),
    ("Gujarati", 0x0A80, 0x0AFF),
    ("Odia", 0x0B00, 0x0B7F),
    ("Punjabi", 0x0A00, 0x0A7F),
    ("Urdu", 0x0600, 0x06FF),
    ("Bengali/Assamese", 0x0980, 0x09FF),
    ("Devanagari", 0x0900, 0x097F),
]
MARATHI_MARKERS = ("आणि", "जिल्ह्यात", "जिल्ह्यातील", "गावे", "मतदारसंघ", "पावसाळ्यात", "पूल", "शाळा", "आहे", "असते", "आमची")
ASSAMESE_MARKERS = ("\u09f0", "\u09f1", "আৰু", "জিলাত", "হৈছে", "দলং", "বাৰিষা")
HINGLISH_RE = re.compile(r"\b(hamare|gaon|nadi|pul|mein|aur|ke\s+beech|kyun|raha|hai|hain|mahine|barish|jitane|tod\s+do)\b", re.I)
TANGLISH_RE = re.compile(r"\b(makkal|dhaan|poranga|rendu|oorukum|ellathukum|thoguthi)\b", re.I)

TILE_RE = re.compile(r"^/api/tile/carto-voyager/(\d+)/(\d+)/(\d+)\.png$")

_WEIGHTS_CACHE: dict | None = None
_GAZ_CACHE: dict | None = None


def _get_weights() -> dict:
    global _WEIGHTS_CACHE
    if _WEIGHTS_CACHE is None:
        p = API_DIR / "civic_slm_weights.json"
        _WEIGHTS_CACHE = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    return _WEIGHTS_CACHE


def _get_gazetteer() -> dict:
    global _GAZ_CACHE
    if _GAZ_CACHE is None:
        p = API_DIR / "civic_gazetteer.json"
        _GAZ_CACHE = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {"states": {}, "districts": [], "seats": []}
    return _GAZ_CACHE


def _sha256_canonical(obj: dict) -> str:
    raw = json.dumps(obj, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def _detect_language(text: str) -> str:
    counts: Counter[str] = Counter()
    for ch in text:
        cp = ord(ch)
        for name, lo, hi in SCRIPT_RANGES:
            if lo <= cp <= hi:
                counts[name] += 1
                break
    if counts:
        top = counts.most_common(1)[0][0]
        if top == "Devanagari":
            return "Marathi" if any(m in text for m in MARATHI_MARKERS) else "Hindi"
        if top == "Bengali/Assamese":
            return "Assamese" if any(m in text for m in ASSAMESE_MARKERS) else "Bengali"
        return top
    if TANGLISH_RE.search(text):
        return "Tamil (Romanized)"
    if HINGLISH_RE.search(text):
        return "Hindi (Romanized)"
    return "English"


def _norm_text(s: str) -> str:
    s = re.sub(r"[^a-z0-9\u0900-\u0d7f\u0600-\u06ff]+", " ", s.lower())
    return re.sub(r"\s+", " ", s).strip()


def _resolve_places(text: str, state_hint: str = "", locality_hint: str = "") -> dict:
    gaz = _get_gazetteer()
    norm = f" {_norm_text(f'{locality_hint} {text}')} "
    st = (state_hint or "").strip().lower()
    if st in ("__india__", "all-india"):
        st = ""

    for slug, meta in gaz.get("states", {}).items():
        for alias in meta.get("aliases", []):
            if len(alias) >= 3 and f" {alias} " in norm:
                st = slug
                break
        if st == slug:
            break

    matched_districts = []
    matched_seats = []
    for nn, disp, slug, did in gaz.get("districts", []):
        if st and slug != st:
            continue
        if len(nn) >= 4 and f" {nn} " in norm:
            matched_districts.append({"name": disp, "state": slug, "id": did, "tier": "district"})
            if not st:
                st = slug
            if len(matched_districts) >= 3:
                break
    for nn, disp, slug, sid in gaz.get("seats", []):
        if st and slug != st:
            continue
        if len(nn) >= 4 and f" {nn} " in norm:
            matched_seats.append({"name": disp, "state": slug, "id": sid, "tier": "assembly"})
            if not st:
                st = slug
            if len(matched_seats) >= 4:
                break

    st_name = gaz.get("states", {}).get(st, {}).get("name", "All India") if st else "All India"
    return {
        "state": st or "all-india",
        "state_name": st_name,
        "districts": matched_districts,
        "seats": matched_seats,
        "matched_places": [x["name"] for x in (matched_seats + matched_districts)][:4],
    }


def _infer_intent(text: str) -> tuple[str, float, dict]:
    w = _get_weights()
    if not w:
        return "boundary_or_rule_query", 0.5, {}
    vocab = w["vocab"]
    idf = w["idf"]
    classes = w["classes"]
    intercept = w["intercept"]
    weights_sparse = w["weights_sparse"]
    lo, hi = w.get("ngram_range", [3, 5])

    tokens = [t for t in re.sub(r'[.,!?;:()\[\]{}"\'।॥|—–-]+', " ", text.lower()).split() if t]
    tf: Counter[int] = Counter()
    for tok in tokens:
        padded = f" {tok} "
        L = len(padded)
        for n in range(lo, hi + 1):
            if L < n:
                continue
            for i in range(L - n + 1):
                idx = vocab.get(padded[i : i + n])
                if idx is not None:
                    tf[idx] += 1
    if not tf:
        return "boundary_or_rule_query", 0.5, {}
    vec = {}
    norm_sq = 0.0
    for idx, cnt in tf.items():
        val = (1.0 + math.log(cnt)) * idf[idx]
        vec[idx] = val
        norm_sq += val * val
    inv_norm = 1.0 / math.sqrt(norm_sq) if norm_sq > 0 else 1.0
    for idx in list(vec.keys()):
        vec[idx] *= inv_norm

    scores = []
    for c_idx in range(len(classes)):
        s = intercept[c_idx]
        wm = weights_sparse[c_idx]
        for idx, val in vec.items():
            wv = wm.get(str(idx))
            if wv is not None:
                s += wv * val
        scores.append(s)
    max_s = max(scores)
    exps = [math.exp(s - max_s) for s in scores]
    tot = sum(exps)
    best_i = max(range(len(classes)), key=lambda i: exps[i])
    probs = {classes[i]: round(exps[i] / tot, 4) for i in range(len(classes))}
    return classes[best_i], round(exps[best_i] / tot, 4), probs


def _sim_hint(text: str) -> str:
    low = text.lower()
    if any(k in low for k in ("5%", "5 percent", "5 प्रतिशत", "5 சத", "५ टक्के", "5 ટકા", "tight", "strict parity")):
        return "tight_parity"
    if any(k in low for k in ("river", "mountain", "monsoon", "forest", "landslide", "नदी", "पहाड़", "নদী", "മഴക്കാല", "നദി", "ನೈಸರ್ಗಿಕ", "barrier")):
        return "barriers_first"
    if any(k in low for k in ("150k", "150,000", "no sparse", "disable sparse")):
        return "expanded_no_esre"
    return "default"


def _parse_natural_submission(payload: dict) -> tuple[bool, dict]:
    message = re.sub(r"\s+", " ", str(payload.get("message", "")).strip())
    if len(message) < 8:
        return False, {
            "accepted": False,
            "status": "rejected_by_firewall",
            "code": "INSUFFICIENT_TEXT",
            "reason": "Please write at least a brief sentence describing your local observation, question, or rule suggestion.",
        }
    bad_keys = sorted(FORBIDDEN_CLAIM_FIELDS.intersection({str(k).lower() for k in payload.keys()}))
    if bad_keys:
        return False, {
            "accepted": False,
            "status": "blocked_anti_rigging",
            "code": "FORBIDDEN_FIELD",
            "reason": f"Constitutional firewall blocks subjective or override fields: {', '.join(bad_keys)}.",
        }

    lang = _detect_language(message)
    places = _resolve_places(message, str(payload.get("state", "")), str(payload.get("locality", "")))
    firewall_hit = bool(MULTILINGUAL_RIGGING_RE.search(message))
    intent, conf, probs = _infer_intent(message)
    review_flag = ""
    # The deterministic firewall is authoritative. A low-confidence ML "partisan" guess alone must not
    # silence a genuine physical fact or rule idea: route to the runner-up intent and flag for review.
    if not firewall_hit and intent == "partisan_or_majoritarian_rigging" and conf < ML_BLOCK_MIN_CONFIDENCE and probs:
        alt = max((k for k in probs if k != "partisan_or_majoritarian_rigging"), key=lambda k: probs[k])
        intent, conf = alt, probs[alt]
        review_flag = "ml_low_confidence_partisan_signal"
    if firewall_hit:
        intent = "partisan_or_majoritarian_rigging"
        conf = max(conf, 0.99)

    channel, ch_label, int_label, rule_level, handling = INTENT_METADATA[intent]
    sim_hint = _sim_hint(message) if channel == "rule_deliberation" else ""
    place_str = ", ".join(places["matched_places"]) if places["matched_places"] else places["state_name"]
    summary_en = f"{int_label} regarding {place_str} (submitted in {lang})."
    place_tokens = sorted({p.lower() for p in places["matched_places"]}) or [places["state"]]
    fact_key = (
        f"{intent}::{places['state']}::{sim_hint or 'general'}"
        if channel == "rule_deliberation"
        else f"{intent}::{places['state']}::{'::'.join(place_tokens[:2])}"
    )
    src_url = str(payload.get("source_url", "")).strip()
    if src_url and not src_url.startswith(("http://", "https://")):
        src_url = ""

    receipt = _sha256_canonical(
        {
            "state": places["state"],
            "channel": channel,
            "intent": intent,
            "fact_key": fact_key,
            "language": lang,
            "msg_hash": hashlib.sha256(message.encode("utf-8")).hexdigest()[:16],
        }
    )

    common = {
        "language": lang,
        "channel": channel,
        "channel_label": ch_label,
        "intent": intent,
        "intent_label": int_label,
        "rule_level": rule_level,
        "confidence": conf,
        "state": places["state"],
        "state_name": places["state_name"],
        "matched_places": places["matched_places"],
        "matched_seats": places["seats"],
        "matched_districts": places["districts"],
        "summary_en": summary_en,
        "simulator_hint": sim_hint,
        "fact_key": fact_key,
        "source_url": src_url,
        "message": message[:600],
        "receipt_sha256": receipt,
        "model_source": f"{HF_MODEL_REPO} (distilled multilingual head)",
        "hf_model_url": f"https://huggingface.co/{HF_MODEL_REPO}",
        "hf_docket_url": f"https://huggingface.co/datasets/{HF_DOCKET_REPO}",
    }
    if review_flag:
        common["review_flag"] = review_flag
    if channel == "blocked_rigging_attempt":
        return False, {
            **common,
            "accepted": False,
            "status": "blocked_anti_rigging",
            "code": "ANTI_RIGGING_FIREWALL",
            "reason": handling,
        }

    status_map = {
        "local_physical_evidence": "verified_fact" if src_url else "queued_for_public_verification",
        "rule_deliberation": "logged_rule_deliberation",
        "citizen_query": "answered_transparency_query",
    }
    return True, {
        **common,
        "accepted": True,
        "status": status_map[channel],
        "code": "OK",
        "duplicate_count": 1,
        "reason": handling,
    }


def _validate_legacy_claim(payload: dict) -> tuple[bool, dict]:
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
    if len(summary) < 12 or MULTILINGUAL_RIGGING_RE.search(summary):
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


def _fetch_hf_docket_lines() -> list[dict]:
    items: list[dict] = []
    try:
        url = f"https://huggingface.co/datasets/{HF_DOCKET_REPO}/resolve/main/docket.jsonl"
        req = Request(url, headers={"User-Agent": "IndiaOpenDelimitation/2.0"})
        with urlopen(req, timeout=5) as resp:
            raw = resp.read().decode("utf-8", errors="ignore")
        for line in raw.splitlines():
            line = line.strip()
            if line:
                items.append(json.loads(line))
    except Exception:
        pass
    if TMP_DOCKET.exists():
        try:
            seen = {it.get("receipt_sha256") for it in items if it.get("receipt_sha256")}
            for line in TMP_DOCKET.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if not line:
                    continue
                obj = json.loads(line)
                if obj.get("receipt_sha256") not in seen:
                    items.append(obj)
                    seen.add(obj.get("receipt_sha256"))
        except Exception:
            pass
    return list(reversed(items[-60:]))


_LEDGER_CACHE: dict = {"items": None, "at": 0.0}


def _cached_ledger(max_age_s: float = 60.0) -> list[dict]:
    """Public ledger lines with a short in-memory cache (keeps POST latency low on Vercel)."""
    now = time.time()
    if _LEDGER_CACHE["items"] is None or now - float(_LEDGER_CACHE["at"]) > max_age_s:
        _LEDGER_CACHE["items"] = _fetch_hf_docket_lines()
        _LEDGER_CACHE["at"] = now
    return list(_LEDGER_CACHE["items"] or [])


def _count_existing_fact(state: str, fact_key: str) -> int:
    """Count accepted ledger records sharing this idempotent merge key (blocked/rejected never count)."""
    n = 0
    for it in _cached_ledger():
        st = str(it.get("status", ""))
        if st.startswith("blocked") or st.startswith("rejected"):
            continue
        if it.get("fact_key") == fact_key and str(it.get("state", "all-india")) == state:
            n += 1
    return n


def _append_public_ledger(entry: dict) -> bool:
    """Append sanitized public submission to /tmp and (when HF_TOKEN is set) to the HF Public Docket repo."""
    line = json.dumps(entry, ensure_ascii=False, separators=(",", ":"))
    try:
        with TMP_DOCKET.open("a", encoding="utf-8") as fh:
            fh.write(line + "\n")
    except Exception:
        pass

    hf_token = os.environ.get("HF_TOKEN", "").strip()
    if not hf_token:
        return False
    try:
        url = f"https://huggingface.co/datasets/{HF_DOCKET_REPO}/resolve/main/docket.jsonl"
        req = Request(url, headers={"Authorization": f"Bearer {hf_token}", "User-Agent": "IndiaOpenDelimitation/2.0"})
        existing_text = ""
        try:
            with urlopen(req, timeout=5) as resp:
                existing_text = resp.read().decode("utf-8", errors="ignore").strip()
        except Exception:
            existing_text = ""
        new_content = (existing_text + "\n" + line + "\n").lstrip("\n")
        b64 = base64.b64encode(new_content.encode("utf-8")).decode("ascii")
        ndjson = (
            json.dumps({"key": "header", "value": {"summary": f"Public hearing entry ({entry.get('state')}, {entry.get('channel')})"}})
            + "\n"
            + json.dumps({"key": "file", "value": {"content": b64, "path": "docket.jsonl", "encoding": "base64"}})
            + "\n"
        ).encode("utf-8")
        commit_url = f"https://huggingface.co/api/datasets/{HF_DOCKET_REPO}/commit/main"
        c_req = Request(
            commit_url,
            data=ndjson,
            method="POST",
            headers={
                "Authorization": f"Bearer {hf_token}",
                "Content-Type": "application/x-ndjson",
                "User-Agent": "IndiaOpenDelimitation/2.0",
            },
        )
        with urlopen(c_req, timeout=8) as resp:
            return 200 <= resp.status < 300
    except Exception:
        return False


class handler(BaseHTTPRequestHandler):
    def _send_json(self, obj: dict, status: int = 200) -> None:
        raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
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
                    "hfModelRepo": HF_MODEL_REPO,
                    "hfDatasetRepo": HF_DATASET_REPO,
                    "hfDocketRepo": HF_DOCKET_REPO,
                    "hasPublicLedgerSync": bool(os.environ.get("HF_TOKEN", "").strip()),
                }
            )
            return

        if path == "/api/bill2026/states":
            summary_p = WEB_DATA / "bill2026" / "india" / "summary.json"
            if summary_p.exists():
                self._send_json(json.loads(summary_p.read_text(encoding="utf-8")))
            else:
                self._send_json({"states": []})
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
            self._send_json({"docket": _fetch_hf_docket_lines(), "hf_docket_url": f"https://huggingface.co/datasets/{HF_DOCKET_REPO}"})
            return

        if path == "/api/carto-style.json":
            key = os.environ.get("CARTO_API_KEY", "").strip()
            target = (
                f"https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json?key={key}"
                if key
                else "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json"
            )
            try:
                req = Request(target, headers={"User-Agent": "IndiaOpenDelimitation/2.0"})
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
                req = Request(target, headers={"User-Agent": "IndiaOpenDelimitation/2.0"})
                with urlopen(req, timeout=10) as resp:
                    body = resp.read()
                self.send_response(200)
                self.send_header("Content-Type", "image/png")
                self.send_header("Cache-Control", "public, max-age=86400")
                self.end_headers()
                self.wfile.write(body)
            except Exception:
                self._send_json({"error": "Upstream tile unavailable"}, 502)
            return

        self._send_json({"error": "Not found"}, 404)

    def do_POST(self) -> None:
        path = urlparse(self.path).path
        if path not in ("/api/docket", "/api/civic-intake"):
            self._send_json({"error": "Not found"}, 404)
            return
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(min(length, 256_000))
        try:
            payload = json.loads(body.decode("utf-8"))
        except Exception:
            self._send_json({"error": "Invalid JSON body"}, 400)
            return

        if isinstance(payload, dict) and "message" in payload:
            ok, result = _parse_natural_submission(payload)
            persist = bool(payload.get("persist", True))
            if ok and result.get("fact_key"):
                # Idempotent merge check (read-only for previews): same key => one record, zero extra weight.
                existing = _count_existing_fact(result.get("state", "all-india"), result["fact_key"])
                if existing > 0:
                    result["status"] = "deduplicated_existing_fact"
                    result["duplicate_count"] = existing + 1
                    result["reason"] = (
                        "Duplicate submission merged idempotently under the same canonical key "
                        "(zero extra weight granted to coordinated floods)."
                    )
            result["preview"] = not persist
            ledger_entry = {
                "created_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "state": result.get("state", "all-india"),
                "language": result.get("language", "English"),
                "channel": result.get("channel", "citizen_query"),
                "intent": result.get("intent", "boundary_or_rule_query"),
                "rule_level": result.get("rule_level", ""),
                "status": result.get("status", ""),
                "matched_places": result.get("matched_places", []),
                "message": result.get("message", ""),
                "summary_en": result.get("summary_en", ""),
                "source_url": result.get("source_url", ""),
                "fact_key": result.get("fact_key", ""),
                "receipt_sha256": result.get("receipt_sha256", ""),
            }
            if persist and result.get("receipt_sha256"):
                result["persisted_to_hf_ledger"] = _append_public_ledger(ledger_entry)
                _LEDGER_CACHE["items"] = None
            self._send_json(result, status=201 if ok else 422)
            return

        ok, result = _validate_legacy_claim(payload)
        self._send_json(result, status=201 if ok else 422)
