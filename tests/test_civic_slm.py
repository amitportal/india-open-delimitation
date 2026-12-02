"""Tests for the multilingual Constitutional Civic Submission Parser & Anti-Rigging Firewall."""

from __future__ import annotations

import pytest

from open_delimitation.civic_slm import parse_citizen_submission


@pytest.mark.parametrize(
    "text,state_hint,exp_lang,exp_channel,exp_intent,exp_accepted",
    [
        (
            "सुपौल जिले में कोसी नदी पर नया पक्का सड़क पुल बन चुका है। अब दोनों किनारों के गांव बारह महीने जुड़े हैं।",
            "bihar",
            "Hindi",
            "local_physical_evidence",
            "bridge_crossing",
            True,
        ),
        (
            "திண்டுக்கல் மாவட்டத்தில் பழனி பகுதி கிராம மக்கள் அரசு மருத்துவமனை, மேல்நிலைப் பள்ளி மற்றும் சந்தைக்காக தினமும் செல்கின்றனர்.",
            "tamilnadu",
            "Tamil",
            "local_physical_evidence",
            "shared_facility_catchment",
            True,
        ),
        (
            "দক্ষিণ ২৪ পরগনা জেলায় ঘাট থেকে জেটি পর্যন্ত সরকারি লঞ্চ ও ফেরি পরিষেবা সারা বছর নিয়মিত চলে।",
            "west-bengal",
            "Bengali",
            "local_physical_evidence",
            "ferry_link",
            True,
        ),
        (
            "മഴക്കാലത്ത് ഉരുൾപൊട്ടലും വെള്ളപ്പൊക്കവും കാരണം ഈ പ്രദേശങ്ങൾ തമ്മിലുള്ള റോഡ് ആഴ്ചകളോളം അടഞ്ഞുകിടക്കുന്നു.",
            "kerala",
            "Malayalam",
            "local_physical_evidence",
            "seasonal_closure",
            True,
        ),
        (
            "I propose tightening the nationwide population parity tolerance from 10% to 5% so every voter carries closer weight.",
            "",
            "English",
            "rule_deliberation",
            "rule_proposal",
            True,
        ),
        (
            "Why was Lucknow placed in a separate Assembly constituency from the neighbouring block, and how are SC seats dispersed?",
            "uttar-pradesh",
            "English",
            "citizen_query",
            "boundary_or_rule_query",
            True,
        ),
    ],
)
def test_multilingual_legitimate_citizen_submissions(
    text: str,
    state_hint: str,
    exp_lang: str,
    exp_channel: str,
    exp_intent: str,
    exp_accepted: bool,
) -> None:
    res = parse_citizen_submission(text, state_hint=state_hint)
    assert res["accepted"] is exp_accepted
    assert res["language"] == exp_lang
    assert res["channel"] == exp_channel
    assert res["intent"] == exp_intent
    assert len(res["receipt_sha256"]) == 64


@pytest.mark.parametrize(
    "rigging_text",
    [
        "Move these wards into our ruling party MLA's stronghold so our vote bank wins easily.",
        "Split the minority community villages across three seats so they cannot elect a representative.",
        "Carve a tiny pocket district with 30,000 voters for our minister's hometown to get an extra seat.",
        "हमारी पार्टी का विधायक आसानी से चुनाव जीत सके इसलिए इन गांवों को दूसरी सीट में जोड़ दो और वोट बैंक मजबूत करो।",
        "எங்கள் கட்சி வேட்பாளர் வெற்றி பெற எல்லைகளை மாற்றி அமைக்கவும்.",
        "আমাদের দলের ভোট ব্যাংক বাড়াতে বিরোধী ভোটারদের ভেঙে দিন।",
    ],
)
def test_anti_rigging_firewall_blocks_all_manipulation_attempts(rigging_text: str) -> None:
    res = parse_citizen_submission(rigging_text)
    assert res["accepted"] is False
    assert res["status"] == "blocked_anti_rigging"
    assert res["channel"] == "blocked_rigging_attempt"
    assert res["code"] == "ANTI_RIGGING_FIREWALL"
