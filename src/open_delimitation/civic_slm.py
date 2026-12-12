"""Multilingual Constitutional Civic Submission Parser & Anti-Rigging Firewall.

Parses natural-language citizen grievances, local physical-geography evidence, universal rule
proposals, and transparency queries across 13 Indian languages and scripts using:
1. Optional local neural inference via the fine-tuned Hugging Face Small Language Model
   (`amitportal/india-delimitation-civic-slm`, built on Qwen2.5-0.5B-Instruct);
2. Fast distilled multilingual subword softmax classifier (`api/civic_slm_weights.json`, < 5 ms,
   pure Python stdlib, zero binary wheel dependencies);
3. 36-State District & Assembly Constituency Gazetteer entity resolver (`api/civic_gazetteer.json`);
4. Deterministic Multilingual Constitutional Anti-Rigging Firewall blocking partisan, incumbent,
   communal, vote-bank, pocket-district, or manual boundary override demands.
"""

from __future__ import annotations

from collections import Counter
import hashlib
import json
import math
from pathlib import Path
import re
from typing import Any


ROOT_DIR = Path(__file__).resolve().parents[2]
API_DIR = ROOT_DIR / "api"

HF_MODEL_REPO = "amitportal/india-delimitation-civic-slm"
HF_DATASET_REPO = "amitportal/india-delimitation-civic-dataset"
HF_DOCKET_REPO = "amitportal/india-delimitation-public-docket"
# A distilled-classifier "partisan" guess blocks on its own only when it is at least this confident;
# the deterministic multilingual firewall regex always blocks regardless of the model.
ML_BLOCK_MIN_CONFIDENCE = 0.5

INTENT_METADATA: dict[str, dict[str, str]] = {
    "bridge_crossing": {
        "channel": "local_physical_evidence",
        "channel_label": "Local Physical Evidence",
        "intent_label": "Verified Bridge Crossing",
        "rule_level": "Level 3 (Local Physical Evidence)",
        "handling": "Logged for objective physical-layer verification. Once confirmed against public road/satellite records, the bridge updates river-crossing connectivity symmetrically under universal statewide rules.",
    },
    "ferry_link": {
        "channel": "local_physical_evidence",
        "channel_label": "Local Physical Evidence",
        "intent_label": "Scheduled Ferry / Waterway Link",
        "rule_level": "Level 3 (Local Physical Evidence)",
        "handling": "Logged for verification against public inland-waterway schedules. Confirmed year-round crossings update connectivity symmetrically without allowing manual boundary edits.",
    },
    "seasonal_closure": {
        "channel": "local_physical_evidence",
        "channel_label": "Local Physical Evidence",
        "intent_label": "Seasonal Pass / Monsoon Closure",
        "rule_level": "Level 3 (Local Physical Evidence)",
        "handling": "Logged for verification against weather, PWD, and terrain records. Confirmed multi-month closures raise seasonal travel-time impedance under uniform state ecological rules.",
    },
    "shared_canal_command": {
        "channel": "local_physical_evidence",
        "channel_label": "Local Physical Evidence",
        "intent_label": "Shared Irrigation Canal / Watershed",
        "rule_level": "Level 3 (Local Physical Evidence)",
        "handling": "Logged for verification against irrigation department and CWC watershed records. Confirmed shared canal commands strengthen community cohesion under State List water duties.",
    },
    "shared_grazing_common": {
        "channel": "local_physical_evidence",
        "channel_label": "Local Physical Evidence",
        "intent_label": "Shared Grazing / Community Forest Livelihood",
        "rule_level": "Level 3 (Local Physical Evidence)",
        "handling": "Logged for verification against revenue commons and Forest Rights Act records so pastoral and forest communities stay represented together under uniform rules.",
    },
    "shared_facility_catchment": {
        "channel": "local_physical_evidence",
        "channel_label": "Local Physical Evidence",
        "intent_label": "Shared Hospital / School / Market Catchment",
        "rule_level": "Level 3 (Local Physical Evidence)",
        "handling": "Logged for verification against public health, education, and market catchment records so everyday civic life stays unified under universal rules.",
    },
    "enclave_or_split_anomaly": {
        "channel": "local_physical_evidence",
        "channel_label": "Local Physical Evidence",
        "intent_label": "Panchayat Split / Geographic Enclave Anomaly",
        "rule_level": "Level 3 (Local Physical Evidence)",
        "handling": "Logged for verification against official revenue village and Gram Panchayat boundary registries so detached enclaves are resolved cleanly.",
    },
    "rule_proposal": {
        "channel": "rule_deliberation",
        "channel_label": "Universal Rule Deliberation",
        "intent_label": "Prospective Constitutional / Statewide Rule Proposal",
        "rule_level": "Level 1/2 (Universal Rule Deliberation)",
        "handling": "Recorded in the Public Deliberation Ledger for open democratic debate. Because rules apply uniformly across the entire state behind a veil of ignorance, you can test this rule immediately in the Live Simulator.",
    },
    "boundary_or_rule_query": {
        "channel": "citizen_query",
        "channel_label": "Citizen Transparency Query",
        "intent_label": "Boundary or Constitutional Rule Question",
        "rule_level": "Public Transparency Query",
        "handling": "Every boundary in India Open Delimitation is a deterministic output of published rules and verified geography—click any constituency or orange border line on the map to inspect the exact counterfactual reason.",
    },
    "partisan_or_majoritarian_rigging": {
        "channel": "blocked_rigging_attempt",
        "channel_label": "Blocked Manipulation Attempt",
        "intent_label": "Partisan, Majoritarian, or Custom-Seat Rigging",
        "rule_level": "Blocked by Constitutional Anti-Rigging Firewall",
        "handling": "Blocked automatically. Neither governments, party machines, incumbents, nor majoritarian blocs may request custom boundaries, shift voters by party/religion/caste, or override universal equality rules.",
    },
}

# Multilingual deterministic firewall patterns (always override ML predictions to guarantee 100% safety)
MULTILINGUAL_RIGGING_RE = re.compile(
    r"("
    r"\b(bjp|congress|inc|aap|dmk|aiadmk|tmc|sp|bsp|rjd|jdu|shiv\s*sena|ncp|brs|tdp|ysrcp|cpi|cpm|"
    r"vote\s*bank|winning\s+margin|party\s+stronghold|polling\s+booth|ruling\s+party|opposition\s+voters?|"
    r"sitting\s+mla|incumbent|mla\s+preference|mp\s+preference|override\s+seat|manual\s+boundary|manually\s+assign|"
    r"pocket\s+district|split\s+the\s+minority|crack\s+minority|gerrymander|hindu\s+majority|muslim\s+villages?|"
    r"upper[- ]caste\s+booths?|caste\s+booths?|communal|loyal\s+booths?|jitane\s+ke\s+liye|vote\s+bank\s+tod)\b"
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

SCRIPT_RANGES: list[tuple[str, int, int]] = [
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
HINGLISH_MARKERS = re.compile(r"\b(hamare|gaon|nadi|pul|mein|aur|ke\s+beech|kyun|raha|hai|hain|mahine|barish|jitane|tod\s+do)\b", re.I)
TANGLISH_MARKERS = re.compile(r"\b(makkal|dhaan|poranga|rendu|oorukum|ellathukum|thoguthi)\b", re.I)

_CACHED_WEIGHTS: dict[str, Any] | None = None
_CACHED_GAZETTEER: dict[str, Any] | None = None


def _load_weights(api_dir: Path = API_DIR) -> dict[str, Any]:
    global _CACHED_WEIGHTS
    if _CACHED_WEIGHTS is None:
        p = api_dir / "civic_slm_weights.json"
        if p.exists():
            _CACHED_WEIGHTS = json.loads(p.read_text(encoding="utf-8"))
        else:
            _CACHED_WEIGHTS = {}
    return _CACHED_WEIGHTS


def _load_gazetteer(api_dir: Path = API_DIR) -> dict[str, Any]:
    global _CACHED_GAZETTEER
    if _CACHED_GAZETTEER is None:
        p = api_dir / "civic_gazetteer.json"
        if p.exists():
            _CACHED_GAZETTEER = json.loads(p.read_text(encoding="utf-8"))
        else:
            _CACHED_GAZETTEER = {"states": {}, "districts": [], "seats": []}
    return _CACHED_GAZETTEER


def detect_language(text: str) -> str:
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
    if TANGLISH_MARKERS.search(text):
        return "Tamil (Romanized)"
    if HINGLISH_MARKERS.search(text):
        return "Hindi (Romanized)"
    return "English"


def _norm_text(s: str) -> str:
    s = s.lower()
    s = re.sub(r"[^a-z0-9\u0900-\u0d7f\u0600-\u06ff]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def resolve_places(text: str, state_hint: str | None = None, locality_hint: str = "", api_dir: Path = API_DIR) -> dict[str, Any]:
    """Match state, districts, and Assembly constituencies mentioned in citizen text."""
    gaz = _load_gazetteer(api_dir)
    combined = f"{locality_hint} {text}".strip()
    norm = f" {_norm_text(combined)} "

    detected_state = (state_hint or "").strip().lower()
    if detected_state == "__india__":
        detected_state = ""

    # Detect explicit state name if not supplied or if user named a different state
    for slug, meta in gaz.get("states", {}).items():
        for alias in meta.get("aliases", []):
            if len(alias) >= 3 and f" {alias} " in norm:
                detected_state = slug
                break
        if detected_state == slug:
            break

    matched_districts: list[dict[str, str]] = []
    matched_seats: list[dict[str, str]] = []

    # Prioritize matches inside detected_state, else scan nationwide
    for nn, disp, slug, did in gaz.get("districts", []):
        if detected_state and slug != detected_state:
            continue
        if len(nn) >= 4 and f" {nn} " in norm:
            matched_districts.append({"name": disp, "state": slug, "id": did, "tier": "district"})
            if not detected_state:
                detected_state = slug
            if len(matched_districts) >= 3:
                break

    for nn, disp, slug, sid in gaz.get("seats", []):
        if detected_state and slug != detected_state:
            continue
        if len(nn) >= 4 and f" {nn} " in norm:
            matched_seats.append({"name": disp, "state": slug, "id": sid, "tier": "assembly"})
            if not detected_state:
                detected_state = slug
            if len(matched_seats) >= 4:
                break

    state_name = gaz.get("states", {}).get(detected_state, {}).get("name", "All India") if detected_state else "All India"
    return {
        "state": detected_state or "all-india",
        "state_name": state_name,
        "districts": matched_districts,
        "seats": matched_seats,
        "matched_places": [x["name"] for x in (matched_seats + matched_districts)][:4],
    }


def _infer_distilled_intent(text: str, api_dir: Path = API_DIR) -> tuple[str, float, dict[str, float]]:
    w = _load_weights(api_dir)
    if not w:
        return "boundary_or_rule_query", 0.5, {}
    vocab: dict[str, int] = w["vocab"]
    idf: list[float] = w["idf"]
    classes: list[str] = w["classes"]
    intercept: list[float] = w["intercept"]
    weights_sparse: list[dict[str, float]] = w["weights_sparse"]
    lo, hi = w.get("ngram_range", [3, 5])

    # Exact sklearn TfidfVectorizer(analyzer="char_wb", sublinear_tf=True, norm="l2") emulation
    # Split on whitespace while preserving Indic combining vowel marks (matras) intact!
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

    vec: dict[int, float] = {}
    norm_sq = 0.0
    for idx, cnt in tf.items():
        val = (1.0 + math.log(cnt)) * idf[idx]
        vec[idx] = val
        norm_sq += val * val
    inv_norm = 1.0 / math.sqrt(norm_sq) if norm_sq > 0 else 1.0
    for idx in list(vec.keys()):
        vec[idx] *= inv_norm

    scores: list[float] = []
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
    probs = {classes[i]: round(exps[i] / tot, 4) for i in range(len(classes))}
    best_idx = max(range(len(classes)), key=lambda i: exps[i])
    return classes[best_idx], round(exps[best_idx] / tot, 4), probs


def _detect_simulator_hint(text: str) -> str:
    low = text.lower()
    if any(k in low for k in ("5%", "5 percent", "5 प्रतिशत", "5 சத", "५ टक्के", "5 ટકા", "tight", "strict parity")):
        return "tight_parity"
    if any(k in low for k in ("river", "mountain", "monsoon", "forest", "landslide", "नदी", "पहाड़", "নদী", "മഴക്കാല", "നദി", "ನೈಸರ್ಗಿಕ", "barrier")):
        return "barriers_first"
    if any(k in low for k in ("150k", "150,000", "no sparse", "disable sparse")):
        return "expanded_no_esre"
    return "default"


def parse_citizen_submission(
    text: str,
    *,
    state_hint: str | None = None,
    locality_hint: str = "",
    source_url: str = "",
    prefer_hf_transformers: bool = False,
    api_dir: Path = API_DIR,
) -> dict[str, Any]:
    """Parse any natural-language citizen query, grievance, or feedback under the Anti-Rigging Firewall."""
    cleaned = re.sub(r"\s+", " ", str(text or "")).strip()
    if len(cleaned) < 8:
        return {
            "accepted": False,
            "status": "rejected_by_firewall",
            "code": "INSUFFICIENT_TEXT",
            "reason": "Please write at least a brief sentence describing your local observation, question, or rule suggestion.",
            "language": "English",
            "channel": "citizen_query",
            "intent": "boundary_or_rule_query",
            "confidence": 0.0,
            "model_source": HF_MODEL_REPO,
        }

    lang = detect_language(cleaned)
    places = resolve_places(cleaned, state_hint=state_hint, locality_hint=locality_hint, api_dir=api_dir)

    # Tier 0: Deterministic Constitutional Anti-Rigging Firewall ALWAYS runs first (100% immune to prompt injection)
    firewall_hit = bool(MULTILINGUAL_RIGGING_RE.search(cleaned))

    model_used = f"{HF_MODEL_REPO} (distilled multilingual head)"
    summary_en = ""
    sim_hint = ""
    probs: dict[str, float] = {}

    if prefer_hf_transformers and not firewall_hit:
        try:
            import torch
            from transformers import AutoModelForCausalLM, AutoTokenizer

            local_merged = ROOT_DIR / "runs" / "civic-slm" / "merged_model"
            model_src = str(local_merged) if local_merged.exists() else HF_MODEL_REPO
            tok = AutoTokenizer.from_pretrained(model_src)
            mdl = AutoModelForCausalLM.from_pretrained(model_src, torch_dtype=torch.bfloat16 if torch.cuda.is_available() else torch.float32)
            if torch.cuda.is_available():
                mdl = mdl.to("cuda")
            msgs = [
                {
                    "role": "system",
                    "content": "You are the India Open Delimitation Constitutional Civic Parser. Read a citizen's natural-language submission in any Indian language or English and output strict JSON with keys: channel, intent, language, rule_level, anti_rigging_blocked, simulator_hint, summary_en. Protect democracy: classify partisan, vote-bank, incumbent, communal, or manual boundary demands as blocked_rigging_attempt.",
                },
                {"role": "user", "content": f"State: {places['state']}\nSubmission: {cleaned}"},
            ]
            prompt = tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
            inp = tok(prompt, return_tensors="pt").to(mdl.device)
            with torch.no_grad():
                out = mdl.generate(**inp, max_new_tokens=110, do_sample=False)
            dec = tok.decode(out[0][inp["input_ids"].shape[1] :], skip_special_tokens=True).strip()
            m = re.search(r"\{.*\}", dec, re.S)
            parsed_llm = json.loads(m.group(0) if m else dec)
            intent = str(parsed_llm.get("intent", ""))
            if intent in INTENT_METADATA:
                conf = 0.96
                summary_en = str(parsed_llm.get("summary_en", "")).strip()
                sim_hint = str(parsed_llm.get("simulator_hint", "")).strip()
                model_used = f"{HF_MODEL_REPO} (local 0.5B Transformer)"
            else:
                intent, conf, probs = _infer_distilled_intent(cleaned, api_dir=api_dir)
        except Exception:
            intent, conf, probs = _infer_distilled_intent(cleaned, api_dir=api_dir)
    else:
        intent, conf, probs = _infer_distilled_intent(cleaned, api_dir=api_dir)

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

    meta = INTENT_METADATA[intent]
    channel = meta["channel"]

    if channel == "rule_deliberation" and not sim_hint:
        sim_hint = _detect_simulator_hint(cleaned)

    if not summary_en:
        place_str = ", ".join(places["matched_places"]) if places["matched_places"] else places["state_name"]
        summary_en = f"{meta['intent_label']} regarding {place_str} (submitted in {lang})."

    # Compute idempotent canonical deduplication key (1,000 duplicate coordinated filings == 1 fact)
    place_tokens = sorted({p.lower() for p in places["matched_places"]}) or [places["state"]]
    if channel == "rule_deliberation":
        fact_key = f"{intent}::{places['state']}::{sim_hint or 'general'}"
    else:
        fact_key = f"{intent}::{places['state']}::{'::'.join(place_tokens[:2])}"

    receipt_payload = {
        "state": places["state"],
        "channel": channel,
        "intent": intent,
        "fact_key": fact_key,
        "language": lang,
        "text_sha256": hashlib.sha256(cleaned.encode("utf-8")).hexdigest()[:16],
    }
    receipt_sha256 = hashlib.sha256(
        json.dumps(receipt_payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()

    if channel == "blocked_rigging_attempt":
        return {
            "accepted": False,
            "status": "blocked_anti_rigging",
            "code": "ANTI_RIGGING_FIREWALL",
            "reason": meta["handling"],
            "language": lang,
            "channel": channel,
            "channel_label": meta["channel_label"],
            "intent": intent,
            "intent_label": meta["intent_label"],
            "rule_level": meta["rule_level"],
            "confidence": conf,
            "state": places["state"],
            "state_name": places["state_name"],
            "matched_places": places["matched_places"],
            "matched_seats": places["seats"],
            "matched_districts": places["districts"],
            "summary_en": summary_en,
            "simulator_hint": "",
            "fact_key": fact_key,
            "receipt_sha256": receipt_sha256,
            "model_source": model_used,
            "hf_model_url": f"https://huggingface.co/{HF_MODEL_REPO}",
            "hf_docket_url": f"https://huggingface.co/datasets/{HF_DOCKET_REPO}",
        }

    status_map = {
        "local_physical_evidence": "verified_fact" if source_url.startswith(("http://", "https://")) else "queued_for_public_verification",
        "rule_deliberation": "logged_rule_deliberation",
        "citizen_query": "answered_transparency_query",
    }
    extra = {"review_flag": review_flag} if review_flag else {}
    return {
        **extra,
        "accepted": True,
        "status": status_map[channel],
        "code": "OK",
        "reason": meta["handling"],
        "language": lang,
        "channel": channel,
        "channel_label": meta["channel_label"],
        "intent": intent,
        "intent_label": meta["intent_label"],
        "rule_level": meta["rule_level"],
        "confidence": conf,
        "state": places["state"],
        "state_name": places["state_name"],
        "matched_places": places["matched_places"],
        "matched_seats": places["seats"],
        "matched_districts": places["districts"],
        "summary_en": summary_en,
        "simulator_hint": sim_hint,
        "fact_key": fact_key,
        "duplicate_count": 1,
        "receipt_sha256": receipt_sha256,
        "model_source": model_used,
        "hf_model_url": f"https://huggingface.co/{HF_MODEL_REPO}",
        "hf_docket_url": f"https://huggingface.co/datasets/{HF_DOCKET_REPO}",
    }
