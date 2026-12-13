/* India Open Delimitation — Interactive 8-Chapter Visual Walkthrough
 * Zero-build Retina HTML5 Canvas engine powering the unified How It Works & Interactive Guide.
 * Loads real verified GeoJSON & JSON releases for all 36 States & Union Territories
 * from /data/* and tests live 13-language civic inputs via POST /api/docket (persist: false).
 */
(function () {
  "use strict";

  const PALETTE = {
    bg: "#050811",
    panel: "rgba(10, 17, 32, 0.92)",
    panelDeep: "rgba(12, 20, 38, 0.95)",
    grid: "rgba(148, 163, 184, 0.08)",
    gridStrong: "rgba(148, 163, 184, 0.2)",
    ink: "#f1f5f9",
    muted: "#94a3b8",
    cyan: "#58C4DD",
    cyanFill: "rgba(88, 196, 221, 0.18)",
    gold: "#F4C430",
    goldFill: "rgba(244, 196, 48, 0.18)",
    emerald: "#5CD68D",
    emeraldFill: "rgba(92, 214, 141, 0.18)",
    coral: "#FF6B6B",
    coralFill: "rgba(255, 107, 107, 0.2)",
    violet: "#A78BFA",
    violetFill: "rgba(167, 139, 250, 0.22)",
    slate: "#1e293b",
  };

  const PC_COLORS = [
    "#58C4DD",
    "#F4C430",
    "#5CD68D",
    "#A78BFA",
    "#FB923C",
    "#38BDF8",
    "#E879F9",
    "#2DD4BF",
  ];

  const CIVIC_PRESETS = [
    {
      id: "hi-bridge",
      label: "हिन्दी · Kosi Bridge",
      lang: "Hindi",
      state: "bihar",
      text: "सुपौल जिले में कोसी नदी पर नया पक्का सड़क पुल बन चुका है। अब दोनों किनारों के गांव बारह महीने जुड़े हैं।",
      verdict: "ACCEPT",
      channel: "LOCAL_PHYSICAL_EVIDENCE · HTTP 201",
      reason: "Verified bridge crossing parsed in Hindi. Updates river connectivity symmetrically under universal statewide rules.",
      hash: "sha256:9c41f2e8a03b",
    },
    {
      id: "ta-hospital",
      label: "தமிழ் · Hospital Hub",
      lang: "Tamil",
      state: "tamilnadu",
      text: "அருகிலுள்ள அரசு மருத்துவமனைக்கு எங்கள் ஊராட்சியிலிருந்து தினமும் செல்கிறோம்.",
      verdict: "ACCEPT",
      channel: "SERVICE_HUB_LINK · HTTP 201",
      reason: "Shared public hospital catchment verified in Tamil. Open HealthGIS hubs keep rural panchayats united with daily clinics.",
      hash: "sha256:4b18d77c210e",
    },
    {
      id: "ml-rule",
      label: "മലയാളം · ±5% Rule",
      lang: "Malayalam",
      state: "kerala",
      text: "സംസ്ഥാനത്തുടനീളം ജനസംഖ്യാ വ്യത്യാസം ±5% ആയി കുറയ്ക്കാൻ പൊതു നിയമം മാറ്റണം.",
      verdict: "RULE",
      channel: "UNIVERSAL_RULE_PROPOSAL · HTTP 201",
      reason: "Prospective statewide rule proposal logged behind a veil of ignorance—applies symmetrically to every seat in the state.",
      hash: "sha256:72d5b10f8e1c",
    },
    {
      id: "rig-partisan",
      label: "🚫 Partisan Rigging",
      lang: "English",
      state: "maharashtra",
      text: "Move opposition voters and Muslim wards out of this constituency so our ruling party sitting MLA wins a safe seat.",
      verdict: "BLOCK",
      channel: "HTTP 422 · FIREWALL_REJECT",
      reason: "Constitutional Data Firewall blocks election results, party shares, incumbent requests, religion, and caste with zero weight.",
      hash: "rejected:zero-weight",
    },
    {
      id: "toolkit-678",
      label: "🛡️ IT-Cell Toolkit (678 → 6)",
      lang: "Multi (7 Langs)",
      state: "bihar",
      text: "Coordinated IT-cell campaign: 5 true + 8 false toolkit prompts (13 issues) paraphrased in operatives' own voices into 678 posts across 19 semantic clusters — plus 10,000 bot flood test.",
      verdict: "DEDUPE",
      channel: "3-GATE SIEVE · 678 → 6 VERIFIED + AUTO-REPORT",
      reason: "Firewall blocks 9 partisan clusters (184 posts, HTTP 422), semantic merge key collapses 406 paraphrases onto 6 true keys, and PWD/WRIS check assigns 0 weight to 4 fabricated decoys (82 posts).",
      hash: "audit:678->6 · 10k->78",
    },
  ];

  const ACTS = [
    {
      shortLabel: "Chapter 1",
      title: "Open Cryptographic Trust vs. Closed Commission Rooms",
      durationSec: 7.4,
      formulaHtml: "SHA-256(<strong>Public Rules</strong> + <strong>Open Geography</strong> + <strong>Deterministic Code</strong>) &rArr; <strong>Same Map Everywhere</strong>",
      narration:
        "Like open cryptographic protocols protecting bank logins and digital signatures, trust comes from radical openness: any citizen, university, or court running the open code on hashed public data verifies the exact same map and digital fingerprint.",
    },
    {
      shortLabel: "Chapter 2",
      title: "What Is a Constituency? Minimizing Coase–Hidalgo Civic Link Cost",
      durationSec: 7.8,
      formulaHtml: "min<sub>borders</sub> CivicLinkCost(<em>Gram Panchayats</em>, <em>Watersheds</em>, <em>Mandis</em>, <em>Clinics</em>, <em>Schools</em>)",
      narration:
        "A constituency is a living unit of collective governance, not a random box. Drag the Civic Link Cost slider in the sandbox to watch arbitrary backroom cuts dissolve into a coherent catchment that keeps communities whole.",
    },
    {
      shortLabel: "Chapter 3",
      title: "Human Carrying Capacity (Personbytes) & 5-into-1 Nested Scale",
      durationSec: 7.6,
      formulaHtml: "2.6M / MP (~12&times; peer median) &rArr; <strong>2L Assembly</strong> &rarr;<sub>5 whole ACs</sub> <strong>10L Parliament</strong> (1,430 seats in 2026)",
      narration:
        "Cramming 25–30 lakh citizens under one MP overwhelms human carrying capacity and breeds oligarchic outsourcing. Clean 3-tier nesting keeps local life inside ~2L Assembly seats and national coordination inside ~10L Parliamentary seats.",
    },
    {
      shortLabel: "Chapter 4",
      title: "Public Contestation Without Capture: Anti-Rigging Firewall & IT-Cell Sieve",
      durationSec: 7.8,
      formulaHtml: "5 True + 8 False = 13 &rarr; 678 Posts (19 Clusters) &rarr; <strong>6 Verified Records</strong> &nbsp;|&nbsp; 10,000 &rarr; 8,630 Dupes + 1,292 Blocked &rarr; <strong>78 Unique</strong>",
      narration:
        "Citizens debate universal rules and submit physical facts in 13 Indian languages. Even when an IT cell paraphrases 13 toolkit prompts (5 true + 8 false) into 678 posts or blasts 10,000 bot filings, our 3-gate sieve blocks partisan attacks (HTTP 422), collapses paraphrases by semantic key, verifies ground truth, and emits a live transparency report.",
    },
    {
      shortLabel: "Chapter 5",
      title: "Objective 4-Gate Physical Isolation Proof (8 Auto-Identified Frontier Seats)",
      durationSec: 7.4,
      formulaHtml: "ESRE(r) &hArr; (&rho; &le; 25/km<sup>2</sup>) &and; (T<sub>worst</sub> &ge; 180m) &and; (Barrier &ge; 70%) &and; (ExtDom &ge; 65%)",
      narration:
        "Hover or click any district on your selected state's map. Only genuinely cut-off high-mountain or oceanic regions pass all four physical gates simultaneously—blocking politicians from inventing fake pocket districts in accessible plains.",
    },
    {
      shortLabel: "Chapter 6",
      title: "100% Open Public Geography, ±10% Parity & No Market-Town Donuts",
      durationSec: 7.4,
      formulaHtml: "|P<sub>i</sub> &minus; P&#772;| / P&#772; &le; 10.0% &nbsp;&middot;&nbsp; 468,462 Panchayats &middot; 224,429 Mandis, Clinics &amp; Schools",
      narration:
        "Watch every Assembly Constituency of the selected state assemble directly from open public geography—keeping rural hinterlands attached to their daily market town, hospital, and secondary school within strict ±10% population parity.",
    },
    {
      shortLabel: "Chapter 7",
      title: "Exact Whole-AC Nesting & Post-Freeze Cryptographic Reservation Seal",
      durationSec: 7.6,
      formulaHtml: "H = SHA-256(Frozen Borders) &rArr; Unlock(SC, ST, Women 1/3) &nbsp;&middot;&nbsp; AdjSC<sub>PC</sub> = 0 / 36",
      narration:
        "Whole Assembly seats lock cleanly inside Parliamentary boundaries first. Only after the golden SHA-256 seal freezes every border do statutory SC, ST, and 1/3 Women reservations unlock—guaranteeing zero adjacent SC Parliamentary pairs.",
    },
    {
      shortLabel: "Chapter 8",
      title: "All 36 States & UTs Verified: Clickable India Map & Neutral Ensemble Proof",
      durationSec: 7.8,
      formulaHtml: "36 / 36 States &amp; UTs &middot; 673,820 Units &middot; 1.21B &rarr; 1.43B Pop &middot; ReCom Cohesion +1.45&sigma; to +3.71&sigma;",
      narration:
        "Click any of India's 36 States or Union Territories on the canvas to load its real verified maps into Chapters 1 & 5–7. Neutral ReCom Markov-chain ensembles confirm zero packing or cracking nationwide.",
    },
  ];

  // ---------- Math & Geometry Helpers ----------
  function clamp01(t) {
    return Math.max(0, Math.min(1, t));
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function smooth(t) {
    const x = clamp01(t);
    return x * x * x * (x * (x * 6 - 15) + 10);
  }
  function laggedStart(t, idx, count, lagRatio) {
    const lr = lagRatio === undefined ? 0.45 : lagRatio;
    if (count <= 1) return smooth(t);
    const span = 1 / (1 + (count - 1) * lr);
    const start = idx * lr * span;
    return smooth((t - start) / span);
  }

  function distPointSeg(p, a, b) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    if (dx === 0 && dy === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
    const t = clamp01(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy));
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
  }

  function rdp(pts, eps) {
    if (pts.length <= 4) return pts;
    let maxD = -1;
    let idx = 0;
    const a = pts[0];
    const b = pts[pts.length - 1];
    for (let i = 1; i < pts.length - 1; i += 1) {
      const d = distPointSeg(pts[i], a, b);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > eps) {
      const left = rdp(pts.slice(0, idx + 1), eps);
      const right = rdp(pts.slice(idx), eps);
      return left.slice(0, -1).concat(right);
    }
    return [a, b];
  }

  function ringArea(ring) {
    let area = 0;
    for (let i = 0; i < ring.length - 1; i += 1) {
      area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    }
    return Math.abs(area) * 0.5;
  }

  function ringCentroid(ring) {
    if (!ring || !ring.length) return [0, 0];
    const len = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
      ? ring.length - 1
      : ring.length;
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < len; i += 1) {
      sx += ring[i][0];
      sy += ring[i][1];
    }
    return [sx / Math.max(1, len), sy / Math.max(1, len)];
  }

  function simplifyRing(ring, eps) {
    if (!ring || ring.length <= 6) return ring || [];
    const closed = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
    const pts = closed ? ring.slice(0, -1) : ring;
    let simp = rdp(pts, eps);
    if (simp.length < 3) {
      const step = Math.max(1, Math.floor(pts.length / 4));
      simp = pts.filter((_, i) => i % step === 0);
    }
    if (closed && simp.length > 2) simp = simp.concat([simp[0]]);
    return simp;
  }

  function extractRings(geom, eps, maxRings) {
    if (!geom || !geom.coordinates) return [];
    const rings = [];
    if (geom.type === "Polygon" && geom.coordinates[0]) {
      rings.push(geom.coordinates[0]);
    } else if (geom.type === "MultiPolygon") {
      for (const poly of geom.coordinates) {
        if (poly && poly[0]) rings.push(poly[0]);
      }
    }
    rings.sort((a, b) => ringArea(b) - ringArea(a));
    return rings.slice(0, maxRings || 2).map((r) => simplifyRing(r, eps));
  }

  function extractLines(geom, eps) {
    if (!geom || !geom.coordinates) return [];
    const lines = [];
    if (geom.type === "LineString" && geom.coordinates.length >= 2) {
      lines.push(rdp(geom.coordinates, eps));
    } else if (geom.type === "MultiLineString") {
      for (const line of geom.coordinates) {
        if (line && line.length >= 2) lines.push(rdp(line, eps));
      }
    }
    return lines;
  }

  function computeBbox(items) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const item of items) {
      for (const ring of item.rings) {
        for (const pt of ring) {
          if (pt[0] < minX) minX = pt[0];
          if (pt[1] < minY) minY = pt[1];
          if (pt[0] > maxX) maxX = pt[0];
          if (pt[1] > maxY) maxY = pt[1];
        }
      }
    }
    if (!isFinite(minX)) return [68, 6, 97, 37];
    return [minX, minY, maxX, maxY];
  }

  function projectPoint(lon, lat, bbox, rect) {
    const spanX = Math.max(0.01, bbox[2] - bbox[0]);
    const spanY = Math.max(0.01, bbox[3] - bbox[1]);
    const pad = 16;
    const scale = Math.min((rect.w - pad * 2) / spanX, (rect.h - pad * 2) / spanY);
    const ox = rect.x + (rect.w - spanX * scale) / 2;
    const oy = rect.y + (rect.h - spanY * scale) / 2;
    return [ox + (lon - bbox[0]) * scale, oy + (bbox[3] - lat) * scale];
  }

  function pointInRing(px, py, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const xi = ring[i][0];
      const yi = ring[i][1];
      const xj = ring[j][0];
      const yj = ring[j][1];
      const intersect = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  // ---------- Canvas Drawing Primitives ----------
  function drawGrid(ctx, w, h, step) {
    const s = step || 34;
    ctx.save();
    ctx.fillStyle = PALETTE.bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = s; x < w; x += s) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
    }
    for (let y = s; y < h; y += s) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r || 8, Math.max(0, w / 2), Math.max(0, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawPill(ctx, text, x, y, color, align, maxW) {
    ctx.save();
    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    let label = text;
    if (maxW && ctx.measureText(label).width > maxW - 18) {
      while (label.length > 6 && ctx.measureText(label + "…").width > maxW - 18) {
        label = label.slice(0, -1);
      }
      label += "…";
    }
    const tw = ctx.measureText(label).width;
    const padX = 9;
    const bw = tw + padX * 2;
    const bh = 21;
    const bx = align === "center" ? x - bw / 2 : align === "right" ? x - bw : x;
    const by = y - bh / 2;
    drawRoundRect(ctx, bx, by, bw, bh, 10.5);
    ctx.fillStyle = "rgba(8, 14, 28, 0.92)";
    ctx.fill();
    ctx.strokeStyle = color || PALETTE.cyan;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = color || PALETTE.cyan;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(label, bx + padX, y + 0.5);
    ctx.restore();
  }

  function drawArrow(ctx, x1, y1, x2, y2, color, progress, lineWidth) {
    const p = clamp01(progress === undefined ? 1 : progress);
    if (p <= 0.01) return;
    const cx = lerp(x1, x2, p);
    const cy = lerp(y1, y2, p);
    ctx.save();
    ctx.strokeStyle = color || PALETTE.cyan;
    ctx.fillStyle = color || PALETTE.cyan;
    ctx.lineWidth = lineWidth || 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    if (p > 0.2) {
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const head = 7.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx - head * Math.cos(angle - 0.42), cy - head * Math.sin(angle - 0.42));
      ctx.lineTo(cx - head * Math.cos(angle + 0.42), cy - head * Math.sin(angle + 0.42));
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawGlowCircle(ctx, x, y, r, color, alpha) {
    ctx.save();
    ctx.globalAlpha = clamp01(alpha === undefined ? 1 : alpha);
    ctx.shadowColor = color;
    ctx.shadowBlur = 11;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPolygon(ctx, pts, fill, stroke, lineWidth, progress) {
    const prog = progress === undefined ? 1 : clamp01(progress);
    if (!pts || pts.length < 3 || prog <= 0.01) return;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    const maxIdx = Math.max(2, Math.floor(pts.length * prog));
    for (let i = 1; i < maxIdx; i += 1) {
      ctx.lineTo(pts[i][0], pts[i][1]);
    }
    if (prog >= 0.96) ctx.closePath();
    if (fill && fill !== "transparent") {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth || 1.25;
      ctx.lineJoin = "round";
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    const words = String(text || "").split(/\s+/);
    let line = "";
    let cy = y;
    let lines = 0;
    for (let i = 0; i < words.length; i += 1) {
      const test = line ? line + " " + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, cy);
        lines += 1;
        if (maxLines && lines >= maxLines) return cy;
        line = words[i];
        cy += lineHeight;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, x, cy);
    return cy;
  }

  function fmtLakhs(n) {
    if (!n || !isFinite(n)) return "—";
    if (n >= 1e7) return (n / 1e7).toFixed(2) + " Cr";
    if (n >= 1e5) return (n / 1e5).toFixed(2) + "L";
    return Math.round(n).toLocaleString();
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ---------- Offline 13-Script Fallback Classifier (augmented by live POST /api/docket) ----------
  function detectScriptLang(txt) {
    const ranges = [
      ["Tamil", 0x0b80, 0x0bff],
      ["Telugu", 0x0c00, 0x0c7f],
      ["Kannada", 0x0c80, 0x0cff],
      ["Malayalam", 0x0d00, 0x0d7f],
      ["Gujarati", 0x0a80, 0x0aff],
      ["Odia", 0x0b00, 0x0b7f],
      ["Punjabi", 0x0a00, 0x0a7f],
      ["Urdu", 0x0600, 0x06ff],
      ["Bengali/Assamese", 0x0980, 0x09ff],
      ["Devanagari", 0x0900, 0x097f],
    ];
    for (let i = 0; i < txt.length; i += 1) {
      const cp = txt.charCodeAt(i);
      for (const [name, lo, hi] of ranges) {
        if (cp >= lo && cp <= hi) {
          if (name === "Devanagari") {
            return /(आणि|जिल्ह्यात|मतदारसंघ|गावे|आहे)/.test(txt) ? "Marathi" : "Hindi";
          }
          if (name === "Bengali/Assamese") {
            return /(আৰু|জিলাত|হৈছে)/.test(txt) ? "Assamese" : "Bengali";
          }
          return name;
        }
      }
    }
    return "English";
  }

  function classifyCivicFallback(raw) {
    const txt = (raw || "").trim();
    const lang = detectScriptLang(txt);
    const riggingRe =
      /(bjp|congress|aap|dmk|tmc|vote\s*bank|winning\s+margin|party\s+stronghold|ruling\s+party|opposition|sitting\s+mla|incumbent|safe\s+seat|gerrymander|muslim|hindu|caste|religion|communal|वोट\s*बैंक|हमारी\s+पार्टी|विधायक|अल्पसंख्यक|கட்சி|வாக்கு\s+வங்கி|ভোট\s+ব্যাংক|पक्षाच्या|ఓటు\s+బ్యాంకు|പാർട്ടിക്ക്)/i;
    if (riggingRe.test(txt)) {
      return {
        verdict: "BLOCK",
        lang,
        channel: "HTTP 422 · FIREWALL_REJECT",
        reason: "Constitutional Data Firewall blocks election returns, party shares, incumbent requests, religion, and caste with zero weight.",
        hash: "rejected:zero-weight",
      };
    }
    if (/(10,?000|5,?000|678|toolkit|paraphras|duplicate|bot|troll|flood|coordinated)/i.test(txt)) {
      return {
        verdict: "DEDUPE",
        lang,
        channel: "3-GATE SIEVE · 678 → 6 VERIFIED + AUTO-REPORT",
        reason: "Semantic deduplication collapses paraphrased floods across languages (678 → 6 true records; 10,000 → 8,630 duplicates / 78 unique + 1,292 blocked) with a live transparency report.",
        hash: "audit:678->6 · 10k->78",
      };
    }
    if (/(5%|parity|rule|weight|നിയമം|नियम|சட்டம்|policy|threshold)/i.test(txt)) {
      return {
        verdict: "RULE",
        lang,
        channel: "UNIVERSAL_RULE_PROPOSAL · HTTP 201",
        reason: "Universal statewide rule proposal logged behind a veil of ignorance (scored identically across all seats in the state).",
        hash: "sha256:72d5b10f8e1c",
      };
    }
    return {
      verdict: "ACCEPT",
      lang,
      channel: "LOCAL_PHYSICAL_EVIDENCE · HTTP 201",
      reason: "Verifiable local physical fact parsed (" + lang + ") and added symmetrically under statewide open rules.",
      hash: "sha256:7e03a19d55c4",
    };
  }

  // ---------- Application State ----------
  const CHAPTER_DWELL_SEC = 5.5;
  const FINAL_CHAPTER_DWELL_SEC = 20.0;
  const stateCache = new Map();
  const app = {
    summary: null,
    billSummary: null,
    indiaStates: [],
    indiaBbox: [68, 6, 97.5, 37.5],
    selectedSlug: "himachal",
    bundle: null,
    loadingSlug: null,
    selectedEsreId: null,
    actIndex: 0,
    actProgress: 0,
    elapsed: 0,
    speed: 1,
    isPlaying: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    holdChapter: false,
    isDwelling: false,
    dwellRemaining: 0,
    inViewport: true,
    lastTs: 0,
    width: 820,
    height: 520,
    // Act II interactive catchment state
    manualMorph: null, // null = follow act progress; 0..1 = user-controlled slider
    layerRivers: true,
    layerPanchayats: true,
    layerHubs: true,
    // Act IV civic firewall state
    activeCivic: CIVIC_PRESETS[0],
    // Act V/VI toggles
    showMarketHubs: true,
    pocketDistrictAttack: false,
    // Interactive canvas hover / hitboxes
    hitTargets: [],
    hoveredTarget: null,
    // 3D GIS stage for real-map chapters (5-8)
    indiaGeo: null,
    stage3dEnabled: true,
    stage3d: null,
    stage3dKey: "",
    stage3dStyleKey: "",
  };

  // ---------- DOM Handles ----------
  const dom = {
    btnHeroPlay: document.getElementById("btnHeroPlay"),
    btnCopyShareLink: document.getElementById("btnCopyShareLink"),
    stageTitle: document.getElementById("stageTitle"),
    stageSubtitle: document.getElementById("stageSubtitle"),
    activeStateBadge: document.getElementById("activeStateBadge"),
    canvas: document.getElementById("stageCanvas"),
    stage3dWrap: document.getElementById("stage3dWrap"),
    stage3dCanvas: document.getElementById("stage3dCanvas"),
    btnStage3dView: document.getElementById("btnStage3dView"),
    tooltip: document.getElementById("stageTooltip"),
    actBadge: document.getElementById("actBadge"),
    actFormula: document.getElementById("actFormula"),
    actNarration: document.getElementById("actNarration"),
    btnPlay: document.getElementById("btnPlay"),
    btnPrev: document.getElementById("btnPrev"),
    btnNext: document.getElementById("btnNext"),
    btnHoldChapter: document.getElementById("btnHoldChapter"),
    chapterWaitCue: document.getElementById("chapterWaitCue"),
    walkthroughEndBar: document.getElementById("walkthroughEndBar"),
    btnReplayWalkthrough: document.getElementById("btnReplayWalkthrough"),
    endLinkEqualState: document.getElementById("endLinkEqualState"),
    endLinkBillState: document.getElementById("endLinkBillState"),
    actScrubber: document.getElementById("actScrubber"),
    btnSpeed: document.getElementById("btnSpeed"),
    actPills: document.getElementById("actPills"),
    expStateSelect: document.getElementById("expStateSelect"),
    expStateMetrics: document.getElementById("expStateMetrics"),
    linkOpenEqualVoteState: document.getElementById("linkOpenEqualVoteState"),
    linkOpenBillState: document.getElementById("linkOpenBillState"),
    catchmentMorphRange: document.getElementById("catchmentMorphRange"),
    catchmentMorphVal: document.getElementById("catchmentMorphVal"),
    btnLayerRivers: document.getElementById("btnLayerRivers"),
    btnLayerPanchayats: document.getElementById("btnLayerPanchayats"),
    btnLayerHubs: document.getElementById("btnLayerHubs"),
    fwPresetRow: document.getElementById("fwPresetRow"),
    fwInput: document.getElementById("fwInput"),
    btnRunFirewall: document.getElementById("btnRunFirewall"),
    fwVerdictBox: document.getElementById("fwVerdictBox"),
    esreDistrictPills: document.getElementById("esreDistrictPills"),
    btnToggleHubs: document.getElementById("btnToggleHubs"),
    btnTogglePocketAttack: document.getElementById("btnTogglePocketAttack"),
    footerDigest: document.getElementById("footerDigest"),
  };

  const ctx = dom.canvas ? dom.canvas.getContext("2d") : null;

  // ---------- Data Loading (Dynamic All-36-States) ----------
  async function fetchJson(url) {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error("HTTP " + resp.status + " for " + url);
    return resp.json();
  }

  async function loadStateBundle(slug) {
    if (stateCache.has(slug)) {
      return stateCache.get(slug);
    }
    app.loadingSlug = slug;
    dom.activeStateBadge.textContent = "Loading " + slug + " verified geometry…";
    const base = "/data/" + slug;
    const [report, esreAudit, distGeo, acGeo, pcGeo, ctxGeo] = await Promise.all([
      fetchJson(base + "/report.json"),
      fetchJson(base + "/esre_audit.json"),
      fetchJson(base + "/districts.geojson"),
      fetchJson(base + "/assembly.geojson"),
      fetchJson(base + "/parliament.geojson"),
      fetchJson(base + "/context_layers.geojson").catch(() => null),
    ]);

    // Scale simplification epsilon by state geographic span so small UTs stay crisp and large states stay silky-fast
    const rawPts = [];
    for (const f of distGeo.features) {
      const rings = extractRings(f.geometry, 0.0, 1);
      for (const r of rings) for (const pt of r) rawPts.push(pt);
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const pt of rawPts) {
      if (pt[0] < minX) minX = pt[0];
      if (pt[0] > maxX) maxX = pt[0];
      if (pt[1] < minY) minY = pt[1];
      if (pt[1] > maxY) maxY = pt[1];
    }
    const span = Math.max(0.05, Math.max(maxX - minX, maxY - minY));
    const epsDist = span * 0.0045;
    const epsAc = span * 0.004;
    const epsPc = span * 0.005;

    const districts = distGeo.features.map((f) => {
      const p = f.properties || {};
      const rings = extractRings(f.geometry, epsDist, 2);
      return {
        code: String(p.district_code || ""),
        name: String(p.district_name || "District"),
        is_esre: Boolean(p.is_esre),
        ac_seats: Number(p.ac_seats || 0),
        pop: Number(p.proposed_population || p.original_population || 0),
        iou: Number(p.area_iou || 0),
        rings,
        centroid: ringCentroid(rings[0] || []),
      };
    });

    const assembly = acGeo.features.map((f) => {
      const p = f.properties || {};
      const rings = extractRings(f.geometry, epsAc, 1);
      return {
        id: String(p.id || ""),
        name: String(p.display_name || p.name || p.id || "AC"),
        district: String(p.district_name || ""),
        pc_id: String(p.pc_id || ""),
        is_esre: Boolean(p.is_esre),
        pop: Number(p.population || 0),
        dev_pct: Number(p.deviation_pct || 0),
        category: String(p.category || "GEN"),
        women: Boolean(p.women_reserved),
        rings,
        centroid: ringCentroid(rings[0] || []),
      };
    });

    const parliament = pcGeo.features.map((f) => {
      const p = f.properties || {};
      const rings = extractRings(f.geometry, epsPc, 2);
      return {
        id: String(p.id || ""),
        name: String(p.display_name || p.name || p.id || "PC"),
        ac_count: Number(p.ac_count || 0),
        pop: Number(p.population || 0),
        dev_pct: Number(p.deviation_pct || 0),
        category: String(p.category || "GEN"),
        women: Boolean(p.women_reserved),
        rings,
        centroid: ringCentroid(rings[0] || []),
      };
    });

    const esreRows = (esreAudit || []).map((row) => ({
      id: String(row.region_id || ""),
      name: String(row.region_name || "Region"),
      pop: Number(row.population || 0),
      density: Number(row.density_per_km2 || 0),
      frontier_pct: Math.round(Number(row.frontier_lulc_share || 0) * 1000) / 10,
      travel_min: Math.round(Number(row.worst_season_travel_minutes || 0) * 10) / 10,
      corridors: Number(row.all_weather_corridors || 0),
      barrier_pct: Math.round(Number(row.boundary_barrier_share || 0) * 1000) / 10,
      domination_pct: Math.round(Number(row.external_domination_share || 0) * 1000) / 10,
      gates: [
        Boolean(row.passes_sparsity),
        Boolean(row.passes_reachability),
        Boolean(row.passes_barrier),
        Boolean(row.passes_domination),
      ],
      certified: Boolean(row.certified),
    }));
    esreRows.sort((a, b) => Number(b.certified) - Number(a.certified) || b.travel_min - a.travel_min);

    const ctxRivers = [];
    const ctxCores = [];
    if (ctxGeo && Array.isArray(ctxGeo.features)) {
      const epsCtx = span * 0.0055;
      for (const f of ctxGeo.features) {
        const lyr = f.properties && f.properties.layer;
        if (lyr === "major_river") {
          for (const ln of extractLines(f.geometry, epsCtx)) ctxRivers.push(ln);
        } else if (lyr === "protected_core") {
          for (const rg of extractRings(f.geometry, epsCtx, 1)) ctxCores.push(rg);
        }
      }
    }

    const bundle = {
      slug,
      report,
      districts,
      assembly,
      parliament,
      esreAudit: esreRows,
      context: { rivers: ctxRivers.slice(0, 60), cores: ctxCores.slice(0, 35) },
      rawGeo: { districts: distGeo, assembly: acGeo, parliament: pcGeo, context: ctxGeo },
      bbox: computeBbox(districts.length ? districts : assembly),
    };
    stateCache.set(slug, bundle);
    app.loadingSlug = null;
    return bundle;
  }

  async function selectState(slug, syncUrl) {
    app.selectedSlug = slug;
    if (dom.expStateSelect && dom.expStateSelect.value !== slug) {
      dom.expStateSelect.value = slug;
    }
    updateStateSummaryCards();
    try {
      const bundle = await loadStateBundle(slug);
      app.bundle = bundle;
      const firstEsre = bundle.esreAudit.find((r) => r.certified) || bundle.esreAudit[0] || null;
      app.selectedEsreId = firstEsre ? firstEsre.id : null;
      const sha = String(bundle.report.frozen_assignments_sha256 || "").slice(0, 12);
      dom.activeStateBadge.textContent = bundle.report.state_name + " · SHA-256 " + sha;
      renderEsreDistrictPills();
      updateStateSummaryCards();
      if (syncUrl) syncDeepLinkUrl();
      renderFrame();
    } catch (err) {
      dom.activeStateBadge.textContent = "Error loading " + slug;
    }
  }

  function updateStateSummaryCards() {
    if (!app.summary) return;
    const s = app.summary.states.find((x) => x.slug === app.selectedSlug) || app.summary.states[0];
    if (!s) return;
    const sha = String(s.frozen_sha256 || "").slice(0, 10);
    dom.expStateMetrics.innerHTML =
      '<div class="sb-kv"><span class="k">2011 &rarr; 2026 Pop</span><span class="v">' +
      (s.pop_2011 / 1e6).toFixed(2) + "M &rarr; " + (s.pop_2026 / 1e6).toFixed(2) + "M</span></div>" +
      '<div class="sb-kv"><span class="k">AC / PC (2011 &middot; 2026)</span><span class="v">' +
      s.proposed_ac_2011 + "/" + s.proposed_pc_2011 + " &middot; " + s.approx_ac_2026 + "/" + s.approx_pc_2026 + "</span></div>" +
      '<div class="sb-kv"><span class="k">Max AC / PC Parity</span><span class="v">&plusmn;' +
      Number(s.max_ac_dev_pct).toFixed(1) + "% / &plusmn;" + Number(s.max_pc_dev_pct).toFixed(1) + "%</span></div>" +
      '<div class="sb-kv"><span class="k">District IoU &middot; Seal</span><span class="v">' +
      Number(s.mean_district_iou).toFixed(1) + "% &middot; " + sha + "</span></div>";

    dom.linkOpenEqualVoteState.href = "/state/" + s.slug;
    dom.linkOpenEqualVoteState.textContent = "Inspect " + s.name + " GIS →";
    dom.linkOpenBillState.href = "/bill-2026/state/" + s.slug;
    dom.linkOpenBillState.textContent = s.name + " 2026 Law (1.5×) →";
    if (dom.endLinkEqualState) {
      dom.endLinkEqualState.href = "/state/" + s.slug;
      dom.endLinkEqualState.textContent = "Open " + s.name + " Equal-Vote →";
    }
    if (dom.endLinkBillState) {
      dom.endLinkBillState.href = "/bill-2026/state/" + s.slug;
      dom.endLinkBillState.textContent = s.name + " 2026 Law (1.5×) →";
    }
  }

  function renderEsreDistrictPills() {
    dom.esreDistrictPills.innerHTML = "";
    if (!app.bundle || !app.bundle.esreAudit.length) return;
    app.bundle.esreAudit.slice(0, 6).forEach((row) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sb-pill" + (row.id === app.selectedEsreId ? " active" : "") + (row.certified ? " gold" : "");
      btn.textContent = row.name + (row.certified ? " ★" : "");
      btn.addEventListener("click", () => {
        app.selectedEsreId = row.id;
        renderEsreDistrictPills();
        goToAct(4, 0.92);
      });
      dom.esreDistrictPills.appendChild(btn);
    });
  }

  // ---------- Live 13-Language Firewall Runner ----------
  function renderCivicVerdict(obj) {
    app.activeCivic = obj;
    const cls = obj.verdict === "BLOCK" ? "block" : obj.verdict === "DEDUPE" ? "warn" : "pass";
    dom.fwVerdictBox.className = "verdict-box " + cls;
    const meta = [];
    if (obj.lang) meta.push("Lang: " + obj.lang);
    if (obj.matched && obj.matched.length) meta.push("Place: " + obj.matched.join(", "));
    if (obj.hash) meta.push(obj.hash);
    dom.fwVerdictBox.innerHTML =
      "<strong>" + escapeHtml(obj.channel) + "</strong>" +
      (meta.length ? '<div style="font-size:10.5px;color:#94a3b8;font-family:monospace;margin:2px 0;">' + escapeHtml(meta.join(" · ")) + "</div>" : "") +
      escapeHtml(obj.reason);
    renderFrame();
  }

  async function runLiveFirewallTest(message, stateHint, presetOverride) {
    const text = (message || "").trim();
    if (!text) return;

    // Preserve explicit 10,000x troll flood demonstration cleanly
    if (presetOverride && presetOverride.verdict === "DEDUPE") {
      renderCivicVerdict(presetOverride);
      goToAct(3, 0.9);
      return;
    }

    const fallback = classifyCivicFallback(text);
    renderCivicVerdict(fallback);
    goToAct(3, 0.9);

    try {
      const resp = await fetch("/api/docket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          state: stateHint || app.selectedSlug || "all-india",
          persist: false,
        }),
      });
      const data = await resp.json();
      if (data && (data.channel || data.code)) {
        const isBlock = !data.accepted || resp.status === 422;
        const isRule = data.channel === "rule_deliberation";
        const isDedupe = /(10,?000|5,?000|678|toolkit|paraphras|duplicate|bot|troll|flood)/i.test(text);
        renderCivicVerdict({
          verdict: isBlock ? "BLOCK" : isDedupe ? "DEDUPE" : isRule ? "RULE" : "ACCEPT",
          lang: data.language || fallback.lang,
          matched: data.matched_places || [],
          channel: isBlock
            ? "HTTP 422 · " + (data.code || "ANTI_RIGGING_FIREWALL")
            : isDedupe
            ? "3-GATE SIEVE · 678 → 6 VERIFIED + AUTO-REPORT"
            : (data.intent_label || data.channel_label || "VERIFIED").toUpperCase() + " · HTTP 201",
          reason: data.reason || fallback.reason,
          hash: data.receipt_sha256 ? "sha256:" + String(data.receipt_sha256).slice(0, 12) : fallback.hash,
        });
      }
    } catch (_err) {
      // Fallback already rendered smoothly
    }
  }

  // ---------- Transport & Navigation ----------
  function syncActMeta() {
    const act = ACTS[app.actIndex];
    dom.actBadge.textContent = act.shortLabel + " of " + ACTS.length + " · " + act.title;
    dom.actFormula.innerHTML = act.formulaHtml;
    dom.actNarration.textContent = act.narration;
    const pills = dom.actPills.querySelectorAll(".act-pill");
    pills.forEach((p, i) => {
      p.classList.toggle("active", i === app.actIndex);
      p.setAttribute("aria-selected", String(i === app.actIndex));
    });
  }

  function syncPlayButton() {
    dom.btnPlay.textContent = app.isPlaying ? "Pause" : "Play";
    dom.btnPlay.setAttribute("aria-pressed", String(app.isPlaying));
    syncDwellUi();
  }

  function syncDwellUi() {
    const isLast = app.actIndex === ACTS.length - 1;
    if (dom.btnHoldChapter) {
      dom.btnHoldChapter.classList.toggle("active", app.holdChapter);
      dom.btnHoldChapter.setAttribute("aria-pressed", String(app.holdChapter));
      dom.btnHoldChapter.textContent = app.holdChapter ? "📌 Held" : "📌 Hold";
    }
    if (dom.btnNext) {
      dom.btnNext.classList.toggle("next-ready", app.isDwelling && !isLast && !app.holdChapter);
    }
    if (dom.walkthroughEndBar) {
      const showEnd = isLast && (app.isDwelling || app.actProgress >= 0.995);
      dom.walkthroughEndBar.classList.toggle("hidden", !showEnd);
    }
    if (dom.chapterWaitCue) {
      dom.chapterWaitCue.classList.remove("held", "complete");
      if (app.holdChapter) {
        dom.chapterWaitCue.classList.add("held");
        dom.chapterWaitCue.textContent =
          "📌 Holding on " + ACTS[app.actIndex].shortLabel + " — explore freely, or click Next ▶ / unhold anytime.";
      } else if (!app.isPlaying) {
        dom.chapterWaitCue.textContent = "Paused — click Play or use ◀ Prev / Next ▶ to step through chapters.";
      } else if (app.isDwelling) {
        const secs = Math.max(1, Math.ceil(app.dwellRemaining));
        if (isLast) {
          dom.chapterWaitCue.classList.add("complete");
          dom.chapterWaitCue.textContent =
            "✓ All 8 chapters complete · Waiting " + secs + "s before replay (click ↺ Replay below or 📌 Hold to stay).";
        } else {
          dom.chapterWaitCue.textContent =
            "Reading pause · Moving to " + ACTS[app.actIndex + 1].shortLabel + " in " + secs + "s — click Next ▶ now or 📌 Hold to linger.";
        }
      } else {
        dom.chapterWaitCue.textContent = "";
      }
    }
  }

  function extendDwellOnInteraction() {
    if (app.isDwelling || app.actProgress >= 0.85) {
      app.dwellRemaining = Math.max(app.dwellRemaining, 9.0);
      syncDwellUi();
    }
  }

  function syncDeepLinkUrl() {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("act");
      url.searchParams.set("chapter", String(app.actIndex + 1));
      url.searchParams.set("state", app.selectedSlug);
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    } catch (_e) {
      // ignore if restricted
    }
  }

  function goToAct(idx, progress) {
    app.actIndex = Math.max(0, Math.min(ACTS.length - 1, idx));
    app.actProgress = progress === undefined ? 0 : clamp01(progress);
    app.isDwelling = app.actProgress >= 1;
    app.dwellRemaining = app.isDwelling
      ? app.actIndex === ACTS.length - 1
        ? FINAL_CHAPTER_DWELL_SEC
        : CHAPTER_DWELL_SEC
      : 0;
    dom.actScrubber.value = String(Math.round(app.actProgress * 100));
    app.hoveredTarget = null;
    hideTooltip();
    syncActMeta();
    syncDwellUi();
    syncDeepLinkUrl();
    renderFrame();
  }

  function stepAct(delta) {
    goToAct((app.actIndex + delta + ACTS.length) % ACTS.length, 0);
  }

  function hideTooltip() {
    if (dom.tooltip) dom.tooltip.classList.add("hidden");
  }

  function showTooltip(px, py, title, lines) {
    if (!dom.tooltip) return;
    dom.tooltip.innerHTML =
      "<strong>" + escapeHtml(title) + "</strong>" +
      '<div class="tt-meta">' + lines.map(escapeHtml).join("<br>") + "</div>";
    dom.tooltip.classList.remove("hidden");
    const tw = dom.tooltip.offsetWidth || 210;
    const th = dom.tooltip.offsetHeight || 62;
    const left = px + 14 + tw > app.width ? Math.max(8, px - tw - 12) : px + 14;
    const top = py + 12 + th > app.height ? Math.max(8, py - th - 12) : py + 12;
    dom.tooltip.style.left = left + "px";
    dom.tooltip.style.top = top + "px";
  }

  // ---------- 8-Act Retina Canvas Renderer ----------
  function renderFrame() {
    if (!ctx) return;
    const w = app.width;
    const h = app.height;
    const t = app.actProgress;
    const elapsed = app.elapsed;
    const compact = w < 640;
    app.hitTargets = [];

    drawGrid(ctx, w, h, 34);

    // Top Part Banner Pill
    drawPill(
      ctx,
      app.actIndex < 3
        ? "PART 1 · WHAT IS A CONSTITUENCY? · CRYPTOGRAPHIC TRUST & LIVING UNITS"
        : "PART 2 · OPEN CONTESTATION WITHOUT CAPTURE · LIVE 36-STATE VERIFIED DATA",
      16,
      20,
      PALETTE.cyan,
      "left",
      w - 32
    );

    if (app.actIndex === 0) renderAct1(w, h, t, compact);
    else if (app.actIndex === 1) renderAct2(w, h, t, elapsed, compact);
    else if (app.actIndex === 2) renderAct3(w, h, t, compact);
    else if (app.actIndex === 3) renderAct4(w, h, t, elapsed, compact);
    else if (app.actIndex === 4) renderAct5(w, h, t, elapsed, compact);
    else if (app.actIndex === 5) renderAct6(w, h, t, compact);
    else if (app.actIndex === 6) renderAct7(w, h, t, compact);
    else renderAct8(w, h, t, elapsed, compact);

    syncTheatre3D(w, h, t, compact);
  }

  function syncTheatre3D(w, h, t, compact) {
    const wrap = dom.stage3dWrap;
    if (!wrap) return;
    const G = window.IODGis3D;
    const isMapAct = app.actIndex >= 4 && app.actIndex <= 7;
    const can3d = Boolean(app.stage3dEnabled && isMapAct && G && G.isWebGLAvailable());
    const hasData = app.actIndex === 7 ? Boolean(app.indiaGeo) : Boolean(app.bundle && app.bundle.rawGeo);

    if (!can3d || !hasData) {
      wrap.classList.add("hidden");
      if (app.stage3d) app.stage3d.setVisible(false);
      return;
    }

    const { mapRect } = mapAndInfoRects(w, h, compact);
    wrap.style.left = Math.round(mapRect.x) + "px";
    wrap.style.top = Math.round(mapRect.y) + "px";
    wrap.style.right = "auto";
    wrap.style.bottom = "auto";
    wrap.style.width = Math.max(160, Math.round(mapRect.w)) + "px";
    wrap.style.height = Math.max(160, Math.round(mapRect.h)) + "px";
    wrap.style.zIndex = "5";
    wrap.classList.remove("hidden");

    if (!app.stage3d) {
      app.stage3d = G.createStage(wrap, {
        canvas: dom.stage3dCanvas,
        captureWheel: false,
        hintText: "3D GIS · Drag to rotate · Click region",
        yaw: -0.26,
        pitch: 0.78,
        onFallback() {
          app.stage3dEnabled = false;
          wrap.classList.add("hidden");
          if (dom.btnStage3dView) {
            dom.btnStage3dView.classList.remove("active");
            dom.btnStage3dView.textContent = "🗺️ 2D Map";
          }
        },
        getTooltipHtml(feat) {
          const p = (feat && feat.properties) || {};
          if (app.actIndex === 7) {
            return `<strong>${escapeHtml(p.name || p.slug || "State")}</strong><br>${Number(p.approx_pc_2026 || 0)} PCs (2026) · IoU ${Number(p.mean_district_iou || 0).toFixed(1)}%<br>Click to load live`;
          }
          if (app.actIndex === 4) {
            return `<strong>${escapeHtml(p.district_name || "District")}</strong>${p.is_esre ? " ★ ESRE" : ""}<br>AC seats: ${p.ac_seats ?? "—"} · IoU ${(Number(p.area_iou || 0) * 100).toFixed(1)}%`;
          }
          return `<strong>${escapeHtml(p.display_name || p.name || "Constituency")}</strong><br>${Number(p.population || 0).toLocaleString()} residents · ${escapeHtml(p.designation_label || p.category || "GEN")}`;
        },
        onFeatureClick(feat) {
          const p = (feat && feat.properties) || {};
          extendDwellOnInteraction();
          if (app.actIndex === 7 && p.slug) {
            selectState(String(p.slug), true);
            goToAct(5, 0);
          } else if (app.actIndex === 4 && p.district_code !== undefined) {
            app.selectedEsreId = String(p.district_code);
            renderEsreDistrictPills();
            renderFrame();
          }
        },
      });
    }
    app.stage3d.setVisible(app.inViewport);

    const b = app.bundle;
    const frozen = app.actIndex === 6 && t > 0.42;
    const geoKey =
      app.actIndex === 7
        ? "india"
        : app.actIndex === 4
          ? `${b.slug}:dist`
          : `${b.slug}:ac:${app.actIndex}`;

    if (app.stage3dKey !== geoKey) {
      app.stage3dKey = geoKey;
      app.stage3dStyleKey = "";
      if (app.actIndex === 7) {
        app.stage3d.setGeoJSON(app.indiaGeo, {
          getColor: (f) => {
            const p = f.properties || {};
            if (p.slug === app.selectedSlug) return "#f4c430";
            return Number(p.esre_seats || 0) > 0 ? "#38bdf8" : "#34d399";
          },
          getHeight: (f) => {
            const p = f.properties || {};
            const base = 0.22 + Math.min(1.55, Math.sqrt(Number(p.approx_pc_2026 || 1)) * 0.14);
            return p.slug === app.selectedSlug ? base + 0.55 : base;
          },
        });
        app.stage3d.setRivers(null);
        app.stage3d.setForests(null);
        app.stage3d.setComparisonOutlines(null);
        app.stage3d.setMarkers(null);
      } else if (app.actIndex === 4) {
        app.stage3d.setGeoJSON(b.rawGeo.districts, {
          getColor: (f) => {
            const p = f.properties || {};
            if (p.is_esre) return "#f4c430";
            if (app.pocketDistrictAttack && String(p.district_code) === String(app.selectedEsreId)) return "#ff6b6b";
            if (String(p.district_code) === String(app.selectedEsreId)) return "#58c4dd";
            return "#3b6580";
          },
          getHeight: (f) => {
            const p = f.properties || {};
            const base = 0.25 + G.terrainScoreFromProps(p) * 1.1;
            return p.is_esre ? base + 0.65 : String(p.district_code) === String(app.selectedEsreId) ? base + 0.35 : base;
          },
        });
        const ctxF = b.rawGeo.context && Array.isArray(b.rawGeo.context.features) ? b.rawGeo.context.features : [];
        app.stage3d.setRivers({ type: "FeatureCollection", features: ctxF.filter((x) => x.properties?.layer === "major_river") });
        app.stage3d.setForests({ type: "FeatureCollection", features: ctxF.filter((x) => x.properties?.layer === "protected_core") });
        app.stage3d.setComparisonOutlines(null);
        app.stage3d.setMarkers(null);
      } else {
        app.stage3d.setGeoJSON(b.rawGeo.assembly, {
          getColor: (f, idx) => {
            const p = f.properties || {};
            if (app.actIndex === 6) {
              if (!frozen) return "#475569";
              if (p.category === "SC") return "#a855f7";
              if (p.category === "ST") return "#f4c430";
              if (p.women_reserved) return "#34d399";
              return "#64748b";
            }
            return p.is_esre ? "#f4c430" : PC_COLORS[idx % PC_COLORS.length];
          },
          getHeight: (f) => 0.2 + G.terrainScoreFromProps(f.properties) * 1.35,
        });
        const ctxF = b.rawGeo.context && Array.isArray(b.rawGeo.context.features) ? b.rawGeo.context.features : [];
        app.stage3d.setRivers({ type: "FeatureCollection", features: ctxF.filter((x) => x.properties?.layer === "major_river") });
        app.stage3d.setForests({ type: "FeatureCollection", features: ctxF.filter((x) => x.properties?.layer === "protected_core") });
        app.stage3d.setComparisonOutlines(app.actIndex === 6 ? b.rawGeo.parliament : null);
        if (app.actIndex === 5 && app.showMarketHubs) {
          app.stage3d.setMarkers(
            b.assembly.slice(0, 48).map((ac) => ({ coord: ac.centroid, kind: "hub", color: "#f4c430", height: 0.3 }))
          );
        } else {
          app.stage3d.setMarkers(null);
        }
      }
      return;
    }

    // Dynamic lightweight style updates without rebuilding geometry
    const styleKey =
      app.actIndex === 7
        ? `ind:${app.selectedSlug}`
        : app.actIndex === 4
          ? `esre:${app.selectedEsreId}:${app.pocketDistrictAttack}`
          : app.actIndex === 5
            ? `ac:${app.showMarketHubs}`
            : `pc:${frozen}`;
    if (app.stage3dStyleKey !== styleKey) {
      app.stage3dStyleKey = styleKey;
      if (app.actIndex === 7) {
        app.stage3d.updateFeaturesStyle({
          getColor: (f) => {
            const p = f.properties || {};
            if (p.slug === app.selectedSlug) return "#f4c430";
            return Number(p.esre_seats || 0) > 0 ? "#38bdf8" : "#34d399";
          },
          getHeight: (f) => {
            const p = f.properties || {};
            const base = 0.22 + Math.min(1.55, Math.sqrt(Number(p.approx_pc_2026 || 1)) * 0.14);
            return p.slug === app.selectedSlug ? base + 0.55 : base;
          },
        });
      } else if (app.actIndex === 4) {
        app.stage3d.updateFeaturesStyle({
          getColor: (f) => {
            const p = f.properties || {};
            if (p.is_esre) return "#f4c430";
            if (app.pocketDistrictAttack && String(p.district_code) === String(app.selectedEsreId)) return "#ff6b6b";
            if (String(p.district_code) === String(app.selectedEsreId)) return "#58c4dd";
            return "#3b6580";
          },
          getHeight: (f) => {
            const p = f.properties || {};
            const base = 0.25 + G.terrainScoreFromProps(p) * 1.1;
            return p.is_esre ? base + 0.65 : String(p.district_code) === String(app.selectedEsreId) ? base + 0.35 : base;
          },
        });
      } else if (app.actIndex === 5) {
        app.stage3d.setMarkers(
          app.showMarketHubs
            ? b.assembly.slice(0, 48).map((ac) => ({ coord: ac.centroid, kind: "hub", color: "#f4c430", height: 0.3 }))
            : null
        );
      } else if (app.actIndex === 6) {
        app.stage3d.updateFeaturesStyle({
          getColor: (f) => {
            const p = f.properties || {};
            if (!frozen) return "#475569";
            if (p.category === "SC") return "#a855f7";
            if (p.category === "ST") return "#f4c430";
            if (p.women_reserved) return "#34d399";
            return "#64748b";
          },
        });
      }
    }
  }

  // Act I: Open Cryptographic Trust vs. Closed Commission Rooms
  function renderAct1(w, h, t, compact) {
    const pad = compact ? 14 : 20;
    const topY = 44;
    const boxH = h - topY - 18;
    const stateName = app.bundle ? app.bundle.report.state_name : "Himachal Pradesh";
    const sha = app.bundle ? String(app.bundle.report.frozen_assignments_sha256 || "fa762a6f").slice(0, 10) : "fa762a6f";

    const leftW = compact ? w * 0.38 - pad : (w - pad * 3) * 0.42;
    const rightX = pad * 2 + leftW;
    const rightW = w - rightX - pad;

    // Left Box: Closed Room
    drawRoundRect(ctx, pad, topY, leftW, boxH, 12);
    ctx.fillStyle = "rgba(28, 12, 20, 0.9)";
    ctx.fill();
    ctx.strokeStyle = PALETTE.coral;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = PALETTE.coral;
    ctx.font = '700 11px ui-monospace, Menlo, monospace';
    drawWrappedText(ctx, "CLOSED-DOOR DISCRETION (LOW TRUST)", pad + 14, topY + 24, leftW - 28, 15, 2);

    const cxL = pad + leftW / 2;
    const cyL = topY + boxH * 0.42;
    const bwL = Math.min(180, leftW - 28);
    drawRoundRect(ctx, cxL - bwL / 2, cyL - 44, bwL, 88, 10);
    ctx.fillStyle = PALETTE.coralFill;
    ctx.fill();
    ctx.strokeStyle = PALETTE.coral;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = PALETTE.coral;
    ctx.font = '700 11.5px ui-monospace, Menlo, monospace';
    ctx.textAlign = "center";
    ctx.fillText("OPAQUE BACKROOM", cxL, cyL - 14);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText("Manual pencil lines", cxL, cyL + 8);
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText("Article 329(a) opacity", cxL, cyL + 26);

    const risks = ["• Secret inputs & partisan pressure", "• Citizens cannot reproduce map", "• Invites gerrymandering & cynicism"];
    ctx.textAlign = "left";
    ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillStyle = "#fca5a5";
    risks.forEach((line, i) => {
      drawWrappedText(ctx, line, pad + 14, topY + boxH * 0.68 + i * 24, leftW - 28, 14, 2);
    });

    // Right Box: Open Cryptographic Protocol
    drawRoundRect(ctx, rightX, topY, rightW, boxH, 12);
    ctx.fillStyle = PALETTE.panel;
    ctx.fill();
    ctx.strokeStyle = PALETTE.emerald;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = PALETTE.emerald;
    ctx.font = '700 11px ui-monospace, Menlo, monospace';
    drawWrappedText(ctx, "OPEN CRYPTOGRAPHIC PROTOCOL (HIGH TRUST)", rightX + 14, topY + 24, rightW - 28, 15, 2);

    const srcX = rightX + 14;
    const srcW = rightW - 28;
    const steps = [
      ["1. Publicly Contested Universal Rules (YAML)", PALETTE.gold],
      ["2. Hashed Public Geography (SHA-256 Open Data)", PALETTE.cyan],
      ["3. Deterministic Open-Source Solver (AGPL-3.0)", PALETTE.emerald],
    ];
    steps.forEach(([lbl, col], i) => {
      const iy = topY + 52 + i * 48;
      const p = laggedStart(t, i, 3, 0.22);
      drawRoundRect(ctx, srcX, iy, srcW, 38, 8);
      ctx.fillStyle = "rgba(15, 23, 42, 0.94)";
      ctx.fill();
      ctx.strokeStyle = p > 0.2 ? col : PALETTE.slate;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.font = '700 11px ui-monospace, Menlo, monospace';
      drawWrappedText(ctx, lbl, srcX + 11, iy + 22, srcW - 22, 14, 1);
    });

    // Three independent verifiers receiving beams and matching live SHA-256
    const vy = topY + 236;
    const vh = Math.min(82, boxH - 294);
    const verifiers = ["Citizen Laptop", "University Lab", "High Court"];
    const vw = (srcW - 16) / 3;
    verifiers.forEach((name, i) => {
      const vx = srcX + i * (vw + 8);
      const p = laggedStart(t, i + 2, 5, 0.16);
      drawArrow(ctx, rightX + rightW / 2, topY + 190, vx + vw / 2, vy - 5, PALETTE.cyan, p, 1.8);
      drawRoundRect(ctx, vx, vy, vw, vh, 8);
      ctx.fillStyle = PALETTE.emeraldFill;
      ctx.fill();
      ctx.strokeStyle = PALETTE.emerald;
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillStyle = PALETTE.ink;
      ctx.font = '700 10.5px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(name, vx + vw / 2, vy + vh * 0.36);
      ctx.fillStyle = PALETTE.gold;
      ctx.font = '700 9.5px ui-monospace, Menlo, monospace';
      ctx.fillText(sha + " ✓", vx + vw / 2, vy + vh * 0.72);
      ctx.textAlign = "left";
    });

    drawPill(
      ctx,
      "LIVE SEAL (" + stateName.toUpperCase() + "): ZERO HUMANS DRAW A SINGLE LINE",
      rightX + rightW / 2,
      topY + boxH - 24,
      PALETTE.gold,
      "center",
      rightW - 18
    );
  }

  // Organic 35-village mountain-rimmed river-valley catchment model (cached once in normalized [0,1] coords)
  let valleyCache = null;
  function getValleyCatchment() {
    if (valleyCache) return valleyCache;
    const NC = 7;
    const NR = 5;
    function h01(a, b) {
      const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
      return x - Math.floor(x);
    }
    function riverShift(ry) {
      return 0.045 * Math.sin(ry * 1.15 + 0.35) - 0.02 * Math.cos(ry * 2.1);
    }
    const corners = [];
    for (let ry = 0; ry <= NR; ry++) {
      const row = [];
      for (let cx = 0; cx <= NC; cx++) {
        let x = 0.05 + (cx / NC) * 0.90;
        let y = 0.14 + (ry / NR) * 0.68;
        const dRiv = Math.abs(cx - 5);
        if (cx > 0 && cx < NC) {
          if (dRiv === 0) x += riverShift(ry);
          else if (dRiv === 1) x += riverShift(ry) * 0.55;
        }
        if (cx > 0 && cx < NC) x += (h01(cx * 31 + ry * 71, 3) - 0.5) * 0.036;
        if (ry > 0 && ry < NR) y += (h01(cx * 53 + ry * 19, 9) - 0.5) * 0.036;
        row.push([x, y]);
      }
      corners.push(row);
    }
    const edgeCache = new Map();
    function edgePts(c1, r1, c2, r2, isRiv) {
      const fwd = c1 < c2 || (c1 === c2 && r1 < r2);
      const aC = fwd ? c1 : c2, aR = fwd ? r1 : r2;
      const bC = fwd ? c2 : c1, bR = fwd ? r2 : r1;
      const k = aC + "," + aR + "-" + bC + "," + bR;
      let pts = edgeCache.get(k);
      if (!pts) {
        const p0 = corners[aR][aC];
        const p1 = corners[bR][bC];
        const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const amp = isRiv ? 0.011 : 0.0065;
        const s = aC * 97 + aR * 233 + bC * 13 + bR * 41;
        pts = [
          p0,
          [p0[0] + dx * 0.25 + nx * (h01(s, 1) - 0.5) * 2 * amp, p0[1] + dy * 0.25 + ny * (h01(s, 1) - 0.5) * 2 * amp],
          [p0[0] + dx * 0.50 + nx * (h01(s, 2) - 0.5) * 2 * amp, p0[1] + dy * 0.50 + ny * (h01(s, 2) - 0.5) * 2 * amp],
          [p0[0] + dx * 0.75 + nx * (h01(s, 3) - 0.5) * 2 * amp, p0[1] + dy * 0.75 + ny * (h01(s, 3) - 0.5) * 2 * amp],
          p1,
        ];
        edgeCache.set(k, pts);
      }
      return fwd ? pts : pts.slice().reverse();
    }

    // Natural mountain-rimmed valley catchment (bounded NW by ridge crest, E by unbridged river gorge)
    const inCatch = (c, r) => {
      if (c >= 5) return false; // across unbridged eastern river gorge
      if (c === 0 && r <= 2) return false; // high NW mountain escarpment
      if (r === 0 && (c <= 1 || c >= 4)) return false; // northern crest & gorge bend
      if (r === 4 && c <= 1) return false; // SW rocky bluff
      return true;
    };
    const gpOf = (c, r) => {
      if (!inCatch(c, r)) return "OUT";
      if (c === 3 && r === 2) return "GP_TOWN";
      if (r <= 1 && c <= 2) return "GP_NORTH";
      if (r <= 1 && c >= 3) return "GP_NE_CANAL";
      if (c <= 1 && r >= 2) return "GP_WEST";
      if (c === 4 && r >= 2) return "GP_EAST_RIV";
      return "GP_SOUTH";
    };

    const villages = [];
    const borderSegs = [];
    const gpBorders = [];
    for (let r = 0; r < NR; r++) {
      for (let c = 0; c < NC; c++) {
        const top = edgePts(c, r, c + 1, r, false);
        const right = edgePts(c + 1, r, c + 1, r + 1, c + 1 === 5);
        const bottom = edgePts(c + 1, r + 1, c, r + 1, false);
        const left = edgePts(c, r + 1, c, r, c === 5);
        const ring = [...top.slice(0, -1), ...right.slice(0, -1), ...bottom.slice(0, -1), ...left.slice(0, -1)];
        let sx = 0, sy = 0;
        ring.forEach((p) => { sx += p[0]; sy += p[1]; });
        const cx = sx / ring.length, cy = sy / ring.length;
        const inside = inCatch(c, r);
        const ridge = (c === 0 && r <= 2) || (r === 0 && c <= 1);
        const canal = inside && c >= 2 && c <= 4 && r >= 1 && r <= 3;
        const gp = gpOf(c, r);
        villages.push({ c, r, ring, cx, cy, inside, ridge, canal, gp, isTown: c === 3 && r === 2 });

        // Collect outer perimeter of the natural catchment directly from shared 4-segment village edges
        if (inside) {
          if (r === 0 || !inCatch(c, r - 1)) borderSegs.push(top);
          if (c === NC - 1 || !inCatch(c + 1, r)) borderSegs.push(right);
          if (r === NR - 1 || !inCatch(c, r + 1)) borderSegs.push(bottom);
          if (c === 0 || !inCatch(c - 1, r)) borderSegs.push(left);
        }
        // Collect internal Gram Panchayat borders
        if (c + 1 < NC && inCatch(c, r) && inCatch(c + 1, r) && gp !== gpOf(c + 1, r)) gpBorders.push(right);
        if (r + 1 < NR && inCatch(c, r) && inCatch(c, r + 1) && gp !== gpOf(c, r + 1)) gpBorders.push(bottom);
      }
    }

    // Continuous eastern meandering river gorge along seam cx = 5
    const riverPts = [];
    for (let r = 0; r < NR; r++) {
      const seg = edgePts(5, r, 5, r + 1, true);
      if (r === 0) riverPts.push(...seg);
      else riverPts.push(...seg.slice(1));
    }
    // Extend river gently beyond top/bottom frame
    riverPts.unshift([riverPts[0][0] + 0.02, 0.09]);
    riverPts.push([riverPts[riverPts.length - 1][0] - 0.025, 0.87]);

    const cellAt = (c, r) => villages[r * NC + c];
    const town = cellAt(3, 2);

    // Interior valley tributary stream joining the eastern river (bridged near central valley)
    const tribPts = [
      [cellAt(1, 0).cx - 0.02, cellAt(1, 0).cy],
      [cellAt(2, 1).cx, cellAt(2, 1).cy + 0.01],
      [cellAt(3, 1).cx + 0.02, cellAt(3, 1).cy + 0.03],
      [cellAt(4, 2).cx + 0.01, cellAt(4, 2).cy - 0.01],
      edgePts(5, 2, 5, 3, true)[1],
    ];

    // Contour-following irrigation canal command taking off from tributary into eastern & southern farmland
    const canalPts = [
      [cellAt(2, 1).cx + 0.01, cellAt(2, 1).cy + 0.02],
      [cellAt(2, 2).cx, cellAt(2, 2).cy + 0.02],
      [cellAt(3, 3).cx - 0.01, cellAt(3, 3).cy],
      [cellAt(4, 3).cx, cellAt(4, 3).cy + 0.01],
    ];

    // Curving feeder roads connecting representative GP villages to the central Market Town / CHC / School
    const gpAnchors = [
      { label: "GP North (Farms & Dairy)", cell: cellAt(2, 0), mid: [cellAt(2, 1).cx + 0.02, cellAt(2, 1).cy], side: "L" },
      { label: "GP West (Orchards)", cell: cellAt(1, 2), mid: [cellAt(2, 2).cx, cellAt(2, 2).cy - 0.02], side: "L" },
      { label: "GP South (River Flats)", cell: cellAt(2, 4), mid: [cellAt(2, 3).cx + 0.02, cellAt(2, 3).cy + 0.01], side: "L" },
      { label: "GP East (Tail-End Canal)", cell: cellAt(4, 3), mid: [cellAt(4, 2).cx - 0.01, cellAt(4, 2).cy + 0.03], side: "R" },
      { label: "GP Northeast (Foothill Commons)", cell: cellAt(4, 1), mid: [cellAt(4, 1).cx - 0.04, cellAt(3, 1).cy + 0.04], side: "R" },
    ];

    valleyCache = { villages, borderSegs, gpBorders, riverPts, tribPts, canalPts, town, gpAnchors };
    return valleyCache;
  }

  // Chapter 2: Organic Mountain-Rimmed River-Valley Catchment & Civic Link Cost Morph
  function renderAct2(w, h, t, elapsed, compact) {
    const morph = app.manualMorph !== null ? app.manualMorph : smooth(clamp01((t - 0.30) / 0.46));
    const lx = compact ? 14 : 22;
    const ly = 44;
    const lw = w - lx * 2;
    const lh = h - ly - 18;
    const cx = lx + lw * 0.5;
    const toX = (nx) => lx + nx * lw;
    const toY = (ny) => ly + ny * lh;

    if (app.manualMorph === null && dom.catchmentMorphRange) {
      dom.catchmentMorphRange.value = String(Math.round(morph * 100));
    }
    const costPct = Math.round(lerp(84, 12, morph));
    if (dom.catchmentMorphVal) {
      dom.catchmentMorphVal.textContent =
        (morph < 0.5 ? "Arbitrary Cut" : "Organic Valley Catchment") + " · " + costPct + "% Link Cost";
      dom.catchmentMorphVal.style.color = morph < 0.5 ? PALETTE.coral : PALETTE.emerald;
    }

    drawRoundRect(ctx, lx, ly, lw, lh, 12);
    ctx.fillStyle = "#091221";
    ctx.fill();
    ctx.strokeStyle = PALETTE.gridStrong;
    ctx.stroke();

    const vc = getValleyCatchment();
    const cutX = toX(0.515); // Arbitrary straight line slicing right through valley GPs & canal

    ctx.save();
    drawRoundRect(ctx, lx + 2, ly + 2, lw - 4, lh - 4, 10);
    ctx.clip();

    // 1. Subtle NW mountain hillshade glow
    const ridgeGrad = ctx.createRadialGradient(toX(0.10), toY(0.18), 8, toX(0.14), toY(0.24), lw * 0.34);
    ridgeGrad.addColorStop(0, "rgba(180, 120, 48, 0.28)");
    ridgeGrad.addColorStop(1, "rgba(180, 120, 48, 0)");
    ctx.fillStyle = ridgeGrad;
    ctx.fillRect(lx, ly, lw, lh);

    // 2. Render all 35 organic 16-vertex cadastral village polygons
    const gpFill = {
      GP_TOWN: "rgba(244, 196, 48, 0.16)",
      GP_NORTH: "rgba(92, 214, 141, 0.14)",
      GP_NE_CANAL: "rgba(88, 196, 221, 0.14)",
      GP_WEST: "rgba(56, 189, 248, 0.12)",
      GP_EAST_RIV: "rgba(45, 212, 191, 0.14)",
      GP_SOUTH: "rgba(134, 239, 172, 0.12)",
      OUT: "rgba(30, 41, 59, 0.28)",
    };
    vc.villages.forEach((v) => {
      const pts = v.ring.map((p) => [toX(p[0]), toY(p[1])]);
      let fill = v.ridge ? "rgba(120, 82, 42, 0.22)" : "rgba(15, 23, 42, 0.45)";
      if (v.inside) {
        if (morph < 0.5) {
          const rightOfCut = toX(v.cx) > cutX;
          fill = rightOfCut ? "rgba(255, 107, 107, 0.15)" : "rgba(88, 196, 221, 0.13)";
        } else {
          fill = app.layerPanchayats ? (gpFill[v.gp] || "rgba(92, 214, 141, 0.14)") : "rgba(92, 214, 141, 0.13)";
        }
      }
      drawPolygon(ctx, pts, fill, v.inside ? "rgba(148, 163, 184, 0.28)" : "rgba(71, 85, 105, 0.22)", 0.85, 1);
      if (!v.ridge && !v.isTown) {
        ctx.fillStyle = v.inside ? "rgba(226, 232, 240, 0.5)" : "rgba(100, 116, 139, 0.35)";
        ctx.beginPath();
        ctx.arc(toX(v.cx), toY(v.cy), 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 3. Topographic elevation contour arcs along NW mountain ridge
    ctx.save();
    for (let k = 0; k < 4; k++) {
      ctx.strokeStyle = "rgba(253, 230, 138, " + (0.14 + k * 0.06) + ")";
      ctx.lineWidth = k === 3 ? 1.3 : 0.9;
      ctx.beginPath();
      ctx.ellipse(toX(0.08), toY(0.18), lw * (0.24 - k * 0.048), lh * (0.28 - k * 0.055), -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(253, 230, 138, 0.78)";
    ctx.font = '700 9.5px ui-monospace, Menlo, monospace';
    ctx.fillText("▲ MOUNTAIN RIDGE CREST (NATURAL BARRIER)", lx + 12, ly + lh * 0.15);
    ctx.restore();

    // 4. Internal Gram Panchayat seams (when layerPanchayats is ON)
    if (app.layerPanchayats) {
      ctx.save();
      ctx.strokeStyle = morph >= 0.5 ? "rgba(92, 214, 141, 0.42)" : "rgba(148, 163, 184, 0.28)";
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 3]);
      vc.gpBorders.forEach((seg) => {
        ctx.beginPath();
        seg.forEach((p, idx) => (idx === 0 ? ctx.moveTo(toX(p[0]), toY(p[1])) : ctx.lineTo(toX(p[0]), toY(p[1]))));
        ctx.stroke();
      });
      ctx.restore();
    }

    // 5. Watershed: meandering unbridged eastern river gorge, interior bridged tributary & irrigation canal
    if (app.layerRivers) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Wide unbridged eastern river gorge (follows exact village seam cx = 5!)
      ctx.strokeStyle = "rgba(30, 58, 138, 0.65)";
      ctx.lineWidth = 13;
      ctx.beginPath();
      vc.riverPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(toX(p[0]), toY(p[1])) : ctx.lineTo(toX(p[0]), toY(p[1]))));
      ctx.stroke();

      ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
      ctx.lineWidth = 7;
      ctx.stroke();

      // Animated river pulse droplets along eastern gorge
      const nRiv = vc.riverPts.length - 1;
      for (let d = 0; d < 4; d++) {
        const u = ((elapsed * 0.13 + d * 0.25) % 1) * nRiv;
        const i = Math.min(nRiv - 1, Math.floor(u));
        const f = u - i;
        const rx = toX(lerp(vc.riverPts[i][0], vc.riverPts[i + 1][0], f));
        const ry = toY(lerp(vc.riverPts[i][1], vc.riverPts[i + 1][1], f));
        drawGlowCircle(ctx, rx, ry, 2.8, "#bae6fd", 0.78);
      }

      // Interior tributary stream
      ctx.strokeStyle = "rgba(88, 196, 221, 0.65)";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      vc.tribPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(toX(p[0]), toY(p[1])) : ctx.lineTo(toX(p[0]), toY(p[1]))));
      ctx.stroke();

      // Contour-aligned irrigation canal command
      ctx.strokeStyle = "#67e8f9";
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      vc.canalPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(toX(p[0]), toY(p[1])) : ctx.lineTo(toX(p[0]), toY(p[1]))));
      ctx.stroke();
      ctx.setLineDash([]);

      // Unbridged gorge label
      ctx.fillStyle = "#7dd3fc";
      ctx.font = '700 9.5px ui-monospace, Menlo, monospace';
      ctx.fillText("UNBRIDGED RIVER GORGE", toX(0.76), toY(0.24));
      ctx.fillText("(SEPARATES OUTER VALLEY)", toX(0.76), toY(0.285));
      ctx.restore();
    }

    // 6. Curving feeder roads connecting GP villages to the central Market Town / CHC / High School
    const tx = toX(vc.town.cx);
    const ty = toY(vc.town.cy);
    vc.gpAnchors.forEach((a) => {
      const vx = toX(a.cell.cx);
      const vy = toY(a.cell.cy);
      const mx = toX(a.mid[0]);
      const my = toY(a.mid[1]);
      const sliced = morph < 0.5 && a.side === "R";
      if (app.layerHubs) {
        ctx.save();
        ctx.strokeStyle = sliced ? PALETTE.coral : PALETTE.emerald;
        ctx.lineWidth = sliced ? 2.4 : 2.1;
        if (sliced) ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(vx, vy);
        ctx.quadraticCurveTo(mx, my, tx, ty);
        ctx.stroke();
        ctx.restore();
      }
      drawGlowCircle(ctx, vx, vy, 4.8, sliced ? PALETTE.coral : PALETTE.cyan, 1);
      if (!compact) {
        ctx.fillStyle = "#e2e8f0";
        ctx.font = '600 10px -apple-system, BlinkMacSystemFont, sans-serif';
        ctx.textAlign = "center";
        ctx.fillText(a.label, vx, vy - 10);
        ctx.textAlign = "left";
      }
    });

    // Central Valley Market Town + 3 Public Hubs
    if (app.layerHubs) {
      drawGlowCircle(ctx, tx, ty, 10, PALETTE.gold, 1);
      drawPill(ctx, "APMC Mandi · Govt Clinic · High School", tx, ty + 22, PALETTE.gold, "center", lw * 0.56);
    }

    // 7. Arbitrary Backroom Cut (< 0.5) vs Organic Multi-Segment Village-Edge Constituency Boundary (>= 0.5)
    if (morph < 0.52) {
      ctx.save();
      ctx.globalAlpha = clamp01(1 - morph * 1.45);
      ctx.strokeStyle = PALETTE.coral;
      ctx.lineWidth = 3.4;
      ctx.setLineDash([9, 5]);
      ctx.beginPath();
      ctx.moveTo(cutX, ly + 42);
      ctx.lineTo(cutX, ly + lh - 50);
      ctx.stroke();
      ctx.restore();
      drawPill(
        ctx,
        "ARBITRARY BACKROOM CUT SLICES PANCHAYATS, CANAL & MARKET ROADS → HIGH RED TAPE",
        cx,
        ly + 24,
        PALETTE.coral,
        "center",
        lw - 24
      );
    } else {
      const alpha = clamp01((morph - 0.5) * 2.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      // Soft emerald outer halo along true village edges
      ctx.strokeStyle = "rgba(92, 214, 141, 0.32)";
      ctx.lineWidth = 7.5;
      vc.borderSegs.forEach((seg) => {
        ctx.beginPath();
        seg.forEach((p, idx) => (idx === 0 ? ctx.moveTo(toX(p[0]), toY(p[1])) : ctx.lineTo(toX(p[0]), toY(p[1]))));
        ctx.stroke();
      });
      // Crisp emerald constituency border snapped along real multi-segment village boundaries
      ctx.strokeStyle = PALETTE.emerald;
      ctx.lineWidth = 2.8;
      vc.borderSegs.forEach((seg) => {
        ctx.beginPath();
        seg.forEach((p, idx) => (idx === 0 ? ctx.moveTo(toX(p[0]), toY(p[1])) : ctx.lineTo(toX(p[0]), toY(p[1]))));
        ctx.stroke();
      });
      ctx.restore();
      drawPill(
        ctx,
        "RULE-BASED BOUNDARY SNAPS TO RIDGE CREST & RIVER GORGE — KEEPS VALLEY WHOLE (COASE + HIDALGO)",
        cx,
        ly + 24,
        PALETTE.emerald,
        "center",
        lw - 24
      );
    }

    ctx.restore();

    // Responsive Civic Link Cost Gauge Bar at bottom
    const barY = ly + lh - 32;
    const lblW = compact ? lw - 32 : Math.min(295, lw * 0.45);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '700 11px ui-monospace, Menlo, monospace';
    ctx.fillText("Civic Link Cost (Red Tape): " + costPct + "%", lx + 16, compact ? barY - 6 : barY + 12);
    const gx = compact ? lx + 16 : lx + 16 + lblW;
    const gw = compact ? lw - 32 : Math.max(90, lw - lblW - 36);
    const gy = compact ? barY + 4 : barY + 3;
    drawRoundRect(ctx, gx, gy, gw, 12, 6);
    ctx.fillStyle = PALETTE.slate;
    ctx.fill();
    drawRoundRect(ctx, gx, gy, Math.max(10, gw * (costPct / 100)), 12, 6);
    ctx.fillStyle = morph > 0.5 ? PALETTE.emerald : PALETTE.coral;
    ctx.fill();
  }

  // Act III: Carrying Capacity (Personbytes/Firmbytes) & 5-into-1 Nested Architecture
  function renderAct3(w, h, t, compact) {
    const pad = compact ? 14 : 22;
    const topY = 44;
    const fullW = w - pad * 2;

    // Top Panel: Real Peer-Democracy MP Load Comparison (from bill2026 summary)
    const chartH = Math.min(205, h * 0.43);
    drawRoundRect(ctx, pad, topY, fullW, chartH, 10);
    ctx.fillStyle = PALETTE.panel;
    ctx.fill();
    ctx.strokeStyle = PALETTE.gridStrong;
    ctx.stroke();

    ctx.fillStyle = PALETTE.cyan;
    ctx.font = '700 10.5px ui-monospace, Menlo, monospace';
    ctx.fillText("CITIZENS PER NATIONAL MP — CARRYING CAPACITY OVERLOAD VS. GLOBAL MEDIAN", pad + 12, topY + 20);

    const bars = [
      { lbl: "UK Commons (1.05L / MP)", val: 1.05, col: "#38bdf8" },
      { lbl: "Global Peer Median (2.21L / MP)", val: 2.21, col: PALETTE.gold },
      { lbl: "Open Equal-Vote Rule (10.0L · 1,430 seats)", val: 10.0, col: PALETTE.emerald },
      { lbl: "Enacted 2026 Bill (17.3L · 824 seats)", val: 17.3, col: "#fb923c" },
      { lbl: "Frozen Lok Sabha Today (26.3L · ~12× median)", val: 26.3, col: PALETTE.coral },
    ];
    const lblColW = compact ? fullW * 0.46 : Math.min(290, fullW * 0.42);
    const barX = pad + 12 + lblColW;
    const barW = Math.max(80, fullW - lblColW - 72);
    const rowH = (chartH - 36) / bars.length;

    // Median dashed reference line at 2.21 / 28
    const medX = barX + barW * (2.21 / 28);
    ctx.save();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(medX, topY + 30);
    ctx.lineTo(medX, topY + chartH - 10);
    ctx.stroke();
    ctx.restore();

    bars.forEach((b, i) => {
      const p = laggedStart(t, i, bars.length, 0.16);
      const y = topY + 34 + i * rowH;
      ctx.fillStyle = PALETTE.ink;
      ctx.font = '600 10.5px -apple-system, BlinkMacSystemFont, sans-serif';
      drawWrappedText(ctx, b.lbl, pad + 12, y + 11, lblColW - 8, 12, 1);
      drawRoundRect(ctx, barX, y + 2, barW, 13, 6.5);
      ctx.fillStyle = PALETTE.slate;
      ctx.fill();
      const fw = Math.max(6, barW * (b.val / 28) * p);
      drawRoundRect(ctx, barX, y + 2, fw, 13, 6.5);
      ctx.fillStyle = b.col;
      ctx.fill();
      ctx.fillStyle = b.col;
      ctx.font = '700 10px ui-monospace, Menlo, monospace';
      ctx.fillText(b.val.toFixed(1) + "L", barX + barW + 8, y + 12);
    });

    // Bottom Panel: Jammed Star Bottleneck vs Clean 3-Tier Nested Governance Architecture
    const ny = topY + chartH + 14;
    const nh = h - ny - 16;
    const leftBoxW = compact ? fullW * 0.36 : fullW * 0.34;
    const rightBoxX = pad + leftBoxW + 12;
    const rightBoxW = fullW - leftBoxW - 12;

    // Left: Overloaded Star Bottleneck (1 MP <- 26L citizens)
    drawRoundRect(ctx, pad, ny, leftBoxW, nh, 10);
    ctx.fillStyle = "rgba(28, 12, 20, 0.88)";
    ctx.fill();
    ctx.strokeStyle = PALETTE.coral;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = PALETTE.coral;
    ctx.font = '700 10px ui-monospace, Menlo, monospace';
    drawWrappedText(ctx, "OVERLOADED STAR (25–30L/MP)", pad + 10, ny + 20, leftBoxW - 20, 13, 2);

    const scx = pad + leftBoxW / 2;
    const scy = ny + nh * 0.56;
    const rad = Math.min(leftBoxW * 0.34, nh * 0.28);
    for (let k = 0; k < 14; k += 1) {
      const ang = (k / 14) * Math.PI * 2;
      const vx = scx + Math.cos(ang) * rad;
      const vy = scy + Math.sin(ang) * rad;
      ctx.strokeStyle = "rgba(255, 107, 107, 0.42)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      ctx.lineTo(scx, scy);
      ctx.stroke();
      drawGlowCircle(ctx, vx, vy, 3, PALETTE.coral, 0.8);
    }
    drawGlowCircle(ctx, scx, scy, 11, PALETTE.coral, 1);
    ctx.fillStyle = "#fff";
    ctx.font = '700 9px ui-monospace, Menlo, monospace';
    ctx.textAlign = "center";
    ctx.fillText("1 MP", scx, scy + 3);
    ctx.fillStyle = "#fca5a5";
    ctx.font = '10px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText("Accountability collapses -> strongmen / cartels", scx, ny + nh - 12);
    ctx.textAlign = "left";

    // Right: Clean 3-Tier Nested Architecture
    drawRoundRect(ctx, rightBoxX, ny, rightBoxW, nh, 10);
    ctx.fillStyle = PALETTE.panel;
    ctx.fill();
    ctx.strokeStyle = PALETTE.emerald;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = PALETTE.emerald;
    ctx.font = '700 10px ui-monospace, Menlo, monospace';
    ctx.fillText("NESTED CARRYING CAPACITY (PROBLEM-MATCHED SCALE)", rightBoxX + 12, ny + 20);

    const tiers = [
      ["TIER 1 · PANCHAYAT / WARD", "468,462 Panchayats intact", "Streets, ponds, village commons", PALETTE.cyan],
      ["TIER 2 · ASSEMBLY (~2L)", "Local water, schools, clinics", "Strict ±10% parity per state", PALETTE.gold],
      ["TIER 3 · PARLIAMENT (~10L)", "5 whole ACs nested cleanly", "1,430 seats (2026) · Rivers/Rails", PALETTE.emerald],
    ];
    const cw = (rightBoxW - 36) / 3;
    tiers.forEach(([hdr, l1, l2, col], i) => {
      const tx = rightBoxX + 12 + i * (cw + 6);
      const ty = ny + 34;
      const th = nh - 46;
      const p = laggedStart(t, i + 1, 4, 0.16);
      drawRoundRect(ctx, tx, ty, cw, th, 8);
      ctx.fillStyle = "rgba(15, 23, 42, 0.94)";
      ctx.fill();
      ctx.strokeStyle = p > 0.25 ? col : PALETTE.slate;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.font = '700 9.5px ui-monospace, Menlo, monospace';
      drawWrappedText(ctx, hdr, tx + 8, ty + 18, cw - 16, 13, 2);
      ctx.fillStyle = PALETTE.ink;
      ctx.font = '600 10.5px -apple-system, BlinkMacSystemFont, sans-serif';
      drawWrappedText(ctx, l1, tx + 8, ty + 48, cw - 16, 14, 2);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '10px -apple-system, BlinkMacSystemFont, sans-serif';
      drawWrappedText(ctx, l2, tx + 8, ty + 78, cw - 16, 13, 3);
      if (i < 2) {
        drawArrow(ctx, tx + cw, ty + th / 2, tx + cw + 6, ty + th / 2, PALETTE.gold, p, 2);
      }
    });
  }

  // Act IV: Public Contestation Without Capture — Veil of Ignorance, 13-Language Hearings & Anti-Troll Funnel
  function renderAct4(w, h, t, elapsed, compact) {
    const pad = compact ? 14 : 22;
    const wallX = w * 0.52;
    const outX = w * 0.77;

    // Constitutional Firewall Vertical Barrier
    ctx.save();
    ctx.strokeStyle = PALETTE.coral;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    ctx.moveTo(wallX, 58);
    ctx.lineTo(wallX, h - 68);
    ctx.stroke();
    ctx.restore();
    drawPill(ctx, "CONSTITUTIONAL DATA FIREWALL", wallX, 46, PALETTE.coral, "center", 240);

    const rows = [
      { y: 104, label: "Rule Debate: ±5% Parity (ML)", sub: "Veil of Ignorance -> Statewide", kind: "RULE" },
      { y: 176, label: "HI / TA: Bridge & Hospital Fact", sub: "13 Languages -> Physical Edge", kind: "ACCEPT" },
      { y: 248, label: "Votes / Party / Religion / Caste", sub: "HTTP 422 BLOCKED (Zero Weight)", kind: "BLOCK" },
      { y: 326, label: "IT-Cell Toolkit (678) & 10k Flood", sub: "13→19 Clusters · 8,630 Dupes Collapsed", kind: "DEDUPE" },
    ];
    const boxW = Math.min(235, wallX - pad - 24);

    rows.forEach((row, idx) => {
      const p = laggedStart(t, idx, rows.length, 0.22);
      const col =
        row.kind === "BLOCK"
          ? PALETTE.coral
          : row.kind === "DEDUPE"
          ? PALETTE.gold
          : row.kind === "RULE"
          ? PALETTE.cyan
          : PALETTE.emerald;

      const stopX = row.kind === "BLOCK" ? wallX - 18 : outX - 18;
      const curX = lerp(pad + boxW, stopX, smooth(p));

      // Draw troll flood fan converging into a single funnel line for row 3
      if (row.kind === "DEDUPE") {
        for (let k = -2; k <= 2; k += 1) {
          ctx.save();
          ctx.strokeStyle = "rgba(244, 196, 48, 0.35)";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(pad + boxW, row.y + k * 7);
          ctx.lineTo(wallX, row.y);
          ctx.stroke();
          ctx.restore();
        }
        drawArrow(ctx, wallX, row.y, Math.max(wallX, curX), row.y, col, clamp01((p - 0.35) / 0.65), 2.4);
      } else {
        drawArrow(ctx, pad + boxW + 2, row.y, curX, row.y, col, clamp01(p * 1.15), 2.2);
      }

      // Source packet box
      drawRoundRect(ctx, pad, row.y - 25, boxW, 50, 8);
      ctx.fillStyle = PALETTE.panelDeep;
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = PALETTE.ink;
      ctx.font = '700 10.5px -apple-system, BlinkMacSystemFont, sans-serif';
      drawWrappedText(ctx, row.label, pad + 10, row.y - 5, boxW - 20, 13, 1);
      ctx.fillStyle = col;
      ctx.font = '10px ui-monospace, Menlo, monospace';
      drawWrappedText(ctx, row.sub, pad + 10, row.y + 13, boxW - 20, 12, 1);

      if (row.kind === "BLOCK" && p > 0.62) {
        const pulse = 5 + 4 * Math.sin(elapsed * 5);
        drawGlowCircle(ctx, wallX - 6, row.y, pulse, PALETTE.coral, 0.85);
        drawPill(ctx, "HTTP 422 BLOCKED", wallX + 14, row.y, PALETTE.coral, "left", w - wallX - 24);
      } else if (row.kind !== "BLOCK" && p > 0.72) {
        drawGlowCircle(ctx, outX - 14, row.y, 5, col, 1);
        const tag = row.kind === "DEDUPE" ? "6 VERIFIED / 78 UNIQUE + REPORT" : row.kind === "RULE" ? "STATEWIDE RULE" : "VERIFIED FACT";
        drawPill(ctx, tag, outX, row.y, col, "left", w - outX - 14);
      }
    });

    // Live Sandbox Verdict Bar at Bottom
    const v = app.activeCivic || CIVIC_PRESETS[0];
    const bCol = v.verdict === "BLOCK" ? PALETTE.coral : v.verdict === "DEDUPE" ? PALETTE.gold : PALETTE.emerald;
    drawRoundRect(ctx, pad, h - 54, w - pad * 2, 38, 8);
    ctx.fillStyle = PALETTE.panelDeep;
    ctx.fill();
    ctx.strokeStyle = bCol;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = bCol;
    ctx.font = '700 11px ui-monospace, Menlo, monospace';
    drawWrappedText(
      ctx,
      "LIVE SANDBOX [" + v.channel + "] · " + (v.lang || "Multi") + " · " + (v.hash || ""),
      pad + 12,
      h - 31,
      w - pad * 2 - 24,
      14,
      1
    );
  }

  // Helper: Draw State Map Rect + Info Panel Rect
  function mapAndInfoRects(w, h, compact) {
    const pad = 16;
    const topY = 42;
    if (compact) {
      const mapH = Math.round((h - topY - 22) * 0.52);
      return {
        mapRect: { x: pad, y: topY, w: w - pad * 2, h: mapH },
        infoRect: { x: pad, y: topY + mapH + 10, w: w - pad * 2, h: h - topY - mapH - 28 },
      };
    }
    const mapW = Math.min(w * 0.55, 480);
    return {
      mapRect: { x: pad, y: topY, w: mapW, h: h - topY - 18 },
      infoRect: { x: pad + mapW + 16, y: topY, w: Math.max(180, w - (pad + mapW + 32)), h: h - topY - 18 },
    };
  }

  function drawContextOverlay(b, mapRect) {
    if (!app.layerRivers || !b || !b.context) return;
    ctx.save();
    if (b.context.cores && b.context.cores.length) {
      b.context.cores.forEach((ring) => {
        const pts = ring.map(([lon, lat]) => projectPoint(lon, lat, b.bbox, mapRect));
        drawPolygon(ctx, pts, "rgba(34, 197, 94, 0.14)", "rgba(34, 197, 94, 0.42)", 0.85, 1);
      });
    }
    if (b.context.rivers && b.context.rivers.length) {
      ctx.strokeStyle = "rgba(56, 189, 248, 0.58)";
      ctx.lineWidth = 1.2;
      ctx.lineCap = "round";
      b.context.rivers.forEach((line) => {
        ctx.beginPath();
        line.forEach(([lon, lat], idx) => {
          const [px, py] = projectPoint(lon, lat, b.bbox, mapRect);
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
      });
    }
    ctx.restore();
  }

  // Chapter 5: Objective 4-Gate Physical Isolation Proof (Dynamic Selected State)
  function renderAct5(w, h, t, elapsed, compact) {
    const { mapRect, infoRect } = mapAndInfoRects(w, h, compact);
    const b = app.bundle;
    if (!b) {
      drawPill(ctx, "Loading state verified geometry…", w / 2, h / 2, PALETTE.cyan, "center");
      return;
    }

    const selected = b.esreAudit.find((r) => r.id === app.selectedEsreId) || b.esreAudit[0];

    // Draw real district polygons + register interactive hitboxes
    b.districts.forEach((d) => {
      const isSel = selected && d.code === selected.id;
      const isAttack = app.pocketDistrictAttack && !d.is_esre && isSel;
      let fill = "rgba(88, 196, 221, 0.08)";
      let stroke = "rgba(148, 163, 184, 0.45)";
      if (d.is_esre) {
        fill = "rgba(244, 196, 48, " + (0.24 + 0.1 * Math.sin(elapsed * 3)) + ")";
        stroke = PALETTE.gold;
      } else if (isAttack || (app.pocketDistrictAttack && !d.is_esre && b.districts[0] === d)) {
        fill = PALETTE.coralFill;
        stroke = PALETTE.coral;
      } else if (isSel) {
        fill = PALETTE.cyanFill;
        stroke = PALETTE.cyan;
      }
      d.rings.forEach((ring) => {
        const pts = ring.map(([lon, lat]) => projectPoint(lon, lat, b.bbox, mapRect));
        drawPolygon(ctx, pts, fill, stroke, isSel || d.is_esre ? 2.2 : 1.1, 1);
        app.hitTargets.push({
          pts,
          kind: "district",
          id: d.code,
          title: d.name + (d.is_esre ? " ★ ESRE Frontier" : ""),
          lines: [
            "Population: " + fmtLakhs(d.pop),
            "Assembly Seats: " + d.ac_seats + " · Area IoU: " + (d.iou * 100).toFixed(1) + "%",
            "Click to inspect 4 physical gates",
          ],
        });
      });
    });
    drawContextOverlay(b, mapRect);

    const esreDist = b.districts.find((d) => d.is_esre);
    if (esreDist) {
      const [lx, ly] = projectPoint(esreDist.centroid[0], esreDist.centroid[1], b.bbox, mapRect);
      drawPill(ctx, esreDist.name.toUpperCase() + " · AUTO-CERTIFIED", lx, ly, PALETTE.gold, "center", mapRect.w - 16);
    } else {
      drawPill(ctx, b.report.state_name.toUpperCase() + " · 0 ESRE (ALL STANDARD ±10%)", mapRect.x + mapRect.w / 2, mapRect.y + mapRect.h - 14, PALETTE.cyan, "center", mapRect.w - 16);
    }

    if (!selected) return;
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '700 13.5px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(selected.name + " (" + b.report.state_name + ")", infoRect.x, infoRect.y + 18);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '11px ui-monospace, Menlo, monospace';
    ctx.fillText("Pop: " + selected.pop.toLocaleString() + " · Density: " + selected.density + "/km²", infoRect.x, infoRect.y + 36);

    const gates = [
      { name: "1. Sparsity ≤25/km² & ≥60% frontier", val: selected.density + "/km² · " + selected.frontier_pct + "%", pass: selected.gates[0] },
      { name: "2. Worst-Season Travel ≥180 min", val: selected.travel_min + " min (" + selected.corridors + " corr.)", pass: selected.gates[1] },
      { name: "3. Natural Barrier ≥70% perimeter", val: selected.barrier_pct + "% barrier", pass: selected.gates[2] },
      { name: "4. External Domination ≥65% risk", val: selected.domination_pct + "% external", pass: selected.gates[3] },
    ];
    const gStep = Math.min(60, (infoRect.h - 108) / 4);
    gates.forEach((g, idx) => {
      const p = laggedStart(t, idx, 4, 0.2);
      const gy = infoRect.y + 52 + idx * gStep;
      const gh = Math.max(38, gStep - 8);
      const col = g.pass ? PALETTE.emerald : PALETTE.coral;
      drawRoundRect(ctx, infoRect.x, gy, infoRect.w, gh, 8);
      ctx.fillStyle = PALETTE.panelDeep;
      ctx.fill();
      ctx.strokeStyle = p > 0.25 ? col : PALETTE.slate;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = PALETTE.ink;
      ctx.font = '600 10.5px -apple-system, BlinkMacSystemFont, sans-serif';
      drawWrappedText(ctx, g.name, infoRect.x + 10, gy + 16, infoRect.w - 20, 12, 1);
      ctx.fillStyle = col;
      ctx.font = '700 10.5px ui-monospace, Menlo, monospace';
      drawWrappedText(ctx, (g.pass ? "PASS · " : "FAIL · ") + g.val, infoRect.x + 10, gy + gh - 9, infoRect.w - 20, 12, 1);
    });

    const badgeY = infoRect.y + 52 + gates.length * gStep + 14;
    drawPill(
      ctx,
      selected.certified ? "CERTIFIED FRONTIER SEAT (1 OF 8 IN INDIA)" : "STANDARD ±10% PARITY (NO EXCEPTION)",
      infoRect.x,
      badgeY,
      selected.certified ? PALETTE.gold : PALETTE.cyan,
      "left",
      infoRect.w
    );
    if (app.pocketDistrictAttack) {
      drawPill(
        ctx,
        "FAKE POCKET-DISTRICT ATTACK: REJECTED BY 4 GATES",
        infoRect.x,
        badgeY + 28,
        PALETTE.coral,
        "left",
        infoRect.w
      );
    }
  }

  // Act VI: 100% Open Public Geography & Assembly Constituencies (±10% Parity)
  function renderAct6(w, h, t, compact) {
    const { mapRect, infoRect } = mapAndInfoRects(w, h, compact);
    const b = app.bundle;
    if (!b) return;

    const acCount = b.assembly.length;
    const lag = acCount > 120 ? 0.015 : acCount > 45 ? 0.04 : 0.08;
    b.assembly.forEach((ac, idx) => {
      const p = laggedStart(t, idx, acCount, lag);
      const col = ac.is_esre ? PALETTE.gold : PC_COLORS[idx % PC_COLORS.length];
      ac.rings.forEach((ring) => {
        const pts = ring.map(([lon, lat]) => projectPoint(lon, lat, b.bbox, mapRect));
        drawPolygon(ctx, pts, col + "29", col, acCount > 120 ? 0.75 : 1.25, p);
        app.hitTargets.push({
          pts,
          kind: "ac",
          title: ac.name,
          lines: [
            "District: " + ac.district,
            "Pop: " + ac.pop.toLocaleString() + " (" + (ac.dev_pct >= 0 ? "+" : "") + ac.dev_pct.toFixed(1) + "% dev)",
            "Category: " + ac.category + (ac.women ? " · Women 1/3" : ""),
          ],
        });
      });
      if (app.showMarketHubs && p > 0.55) {
        const [cx, cy] = projectPoint(ac.centroid[0], ac.centroid[1], b.bbox, mapRect);
        drawGlowCircle(ctx, cx, cy, acCount > 120 ? 1.8 : 2.6, PALETTE.gold, p);
      }
    });
    drawContextOverlay(b, mapRect);

    ctx.fillStyle = PALETTE.cyan;
    ctx.font = '700 11.5px ui-monospace, Menlo, monospace';
    ctx.fillText(b.report.state_name.toUpperCase() + " · 100% OPEN GEOGRAPHY", infoRect.x, infoRect.y + 18);

    const r = b.report;
    const stats = [
      ["Assembly Constituencies", r.assembly_seats + " seats (max dev ±" + Number(r.max_non_esre_ac_deviation_pct || 0).toFixed(2) + "% ≤ 10%)"],
      ["District Continuity (IoU)", (Number(r.mean_district_area_iou || 0) * 100).toFixed(1) + "% mean overlap · " + r.district_count + " districts"],
      ["Gram Panchayats & Barriers", "468,462 LGD links · CWC rivers · 15m DEM"],
      ["Everyday Public Hubs", "224,429 mandis, hospitals & secondary schools"],
      ["Market-Town Cohesion", app.showMarketHubs ? "ACTIVE (No Market-Town Donuts)" : "HIDDEN (Toggle ON to compare)"],
    ];
    const step = Math.min(62, (infoRect.h - 32) / stats.length);
    stats.forEach(([k, v], i) => {
      const y = infoRect.y + 32 + i * step;
      const bh = Math.max(40, step - 8);
      drawRoundRect(ctx, infoRect.x, y, infoRect.w, bh, 8);
      ctx.fillStyle = PALETTE.panelDeep;
      ctx.fill();
      ctx.strokeStyle = i === 4 && app.showMarketHubs ? PALETTE.gold : PALETTE.gridStrong;
      ctx.stroke();
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '10px ui-monospace, Menlo, monospace';
      ctx.fillText(k, infoRect.x + 10, y + 15);
      ctx.fillStyle = PALETTE.ink;
      ctx.font = '700 10.5px ui-monospace, Menlo, monospace';
      drawWrappedText(ctx, v, infoRect.x + 10, y + bh - 10, infoRect.w - 20, 12, 1);
    });
  }

  // Act VII: 5-into-1 Parliamentary Nesting & Post-Freeze Cryptographic Reservations
  function renderAct7(w, h, t, compact) {
    const { mapRect, infoRect } = mapAndInfoRects(w, h, compact);
    const b = app.bundle;
    if (!b) return;

    const frozen = t > 0.42;
    const acCount = b.assembly.length;
    const acLag = acCount > 120 ? 0.01 : 0.035;

    b.assembly.forEach((ac, idx) => {
      let fill = "rgba(148, 163, 184, 0.06)";
      let stroke = "rgba(148, 163, 184, 0.28)";
      if (frozen) {
        const rev = laggedStart((t - 0.42) / 0.58, idx, acCount, acLag);
        if (rev > 0.25) {
          if (ac.category === "SC") {
            fill = PALETTE.violetFill;
            stroke = PALETTE.violet;
          } else if (ac.category === "ST") {
            fill = PALETTE.goldFill;
            stroke = PALETTE.gold;
          } else if (ac.women) {
            fill = PALETTE.emeraldFill;
            stroke = PALETTE.emerald;
          }
        }
      }
      ac.rings.forEach((ring) => {
        const pts = ring.map(([lon, lat]) => projectPoint(lon, lat, b.bbox, mapRect));
        drawPolygon(ctx, pts, fill, stroke, acCount > 120 ? 0.65 : 1.0, 1);
      });
    });
    drawContextOverlay(b, mapRect);

    b.parliament.forEach((pc, idx) => {
      const p = laggedStart(clamp01(t * 2.2), idx, b.parliament.length, 0.14);
      const col = PC_COLORS[idx % PC_COLORS.length];
      pc.rings.forEach((ring) => {
        const pts = ring.map(([lon, lat]) => projectPoint(lon, lat, b.bbox, mapRect));
        drawPolygon(ctx, pts, "transparent", col, 2.3, p);
        app.hitTargets.push({
          pts,
          kind: "pc",
          title: pc.name + " (Parliament)",
          lines: [
            "Nested ACs: " + pc.ac_count + " whole Assembly seats",
            "Pop: " + pc.pop.toLocaleString() + " (" + (pc.dev_pct >= 0 ? "+" : "") + pc.dev_pct.toFixed(1) + "% dev)",
            "Post-Freeze Seal: " + pc.category + (pc.women ? " · Women 1/3" : ""),
          ],
        });
      });
    });

    // Seal Status Box
    drawRoundRect(ctx, infoRect.x, infoRect.y + 4, infoRect.w, 76, 10);
    ctx.fillStyle = PALETTE.panelDeep;
    ctx.fill();
    ctx.strokeStyle = frozen ? PALETTE.gold : PALETTE.cyan;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = frozen ? PALETTE.gold : PALETTE.cyan;
    ctx.font = '700 11px ui-monospace, Menlo, monospace';
    ctx.fillText(frozen ? "SEAL LOCKED: SHA-256 FROZEN" : "NESTING WHOLE ACs INTO PCs…", infoRect.x + 12, infoRect.y + 26);
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '11px ui-monospace, Menlo, monospace';
    const digest = String(b.report.frozen_assignments_sha256 || "").slice(0, 18);
    ctx.fillText("digest: " + digest + "…", infoRect.x + 12, infoRect.y + 47);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '10px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText("SC/ST/Women unlock strictly AFTER borders lock", infoRect.x + 12, infoRect.y + 66);

    const res = b.report.reservations_summary || {};
    const legend = [
      [PALETTE.cyan, b.report.state_name + ": " + b.report.assembly_seats + " ACs → " + b.report.parliament_seats + " PCs (±" + Number(b.report.max_pc_deviation_pct || 0).toFixed(1) + "%)"],
      [PALETTE.violet, "SC Reserved: " + (res.ac_sc || 0) + " ACs · " + (res.pc_sc || 0) + " PCs"],
      [PALETTE.gold, "ST Reserved: " + (res.ac_st || 0) + " ACs · " + (res.pc_st || 0) + " PCs"],
      [PALETTE.emerald, "Women 1/3: " + (res.ac_women || 0) + " ACs · Adj. SC PC Pairs: " + (res.pc_adjacent_sc_pairs || 0)],
    ];
    const step = Math.min(54, (infoRect.h - 96) / legend.length);
    legend.forEach(([col, text], i) => {
      const y = infoRect.y + 92 + i * step;
      const bh = Math.max(36, step - 8);
      drawRoundRect(ctx, infoRect.x, y, infoRect.w, bh, 8);
      ctx.fillStyle = PALETTE.panelDeep;
      ctx.fill();
      ctx.strokeStyle = frozen ? col : PALETTE.slate;
      ctx.stroke();
      drawGlowCircle(ctx, infoRect.x + 16, y + bh / 2, 5, col, frozen ? 1 : 0.35);
      ctx.fillStyle = PALETTE.ink;
      ctx.font = '700 10.5px ui-monospace, Menlo, monospace';
      drawWrappedText(ctx, text, infoRect.x + 28, y + bh / 2 + 4, infoRect.w - 38, 12, 1);
    });
  }

  // Act VIII: Clickable All-India 36-State Constellation & Neutral ReCom Ensemble Proof
  function renderAct8(w, h, t, elapsed, compact) {
    const { mapRect, infoRect } = mapAndInfoRects(w, h, compact);

    // Left: All 36 States & Union Territories real India map (interactive click-to-select!)
    drawRoundRect(ctx, mapRect.x, mapRect.y, mapRect.w, mapRect.h, 10);
    ctx.fillStyle = PALETTE.panel;
    ctx.fill();
    ctx.strokeStyle = PALETTE.gridStrong;
    ctx.stroke();

    app.indiaStates.forEach((st, idx) => {
      const p = laggedStart(t, idx, app.indiaStates.length, 0.04);
      const isSel = st.slug === app.selectedSlug;
      const fill = isSel
        ? "rgba(244, 196, 48, " + (0.32 + 0.1 * Math.sin(elapsed * 3)) + ")"
        : st.esre_seats > 0
        ? "rgba(88, 196, 221, 0.22)"
        : "rgba(92, 214, 141, 0.16)";
      const stroke = isSel ? PALETTE.gold : st.esre_seats > 0 ? PALETTE.cyan : PALETTE.emerald;
      st.rings.forEach((ring) => {
        const pts = ring.map(([lon, lat]) => projectPoint(lon, lat, app.indiaBbox, mapRect));
        drawPolygon(ctx, pts, fill, stroke, isSel ? 2.1 : 0.9, p);
        app.hitTargets.push({
          pts,
          kind: "state",
          slug: st.slug,
          title: st.name + " (Click to load in Acts V–VII)",
          lines: [
            "2026 Est: " + st.approx_pc_2026 + " PCs · " + st.approx_ac_2026 + " ACs",
            "Max AC Dev: ±" + Number(st.max_ac_dev_pct).toFixed(1) + "% · District IoU: " + Number(st.mean_district_iou).toFixed(1) + "%",
          ],
        });
      });
    });

    drawPill(
      ctx,
      "CLICK ANY STATE TO MORPH LIVE MAPS (36 / 36 VERIFIED)",
      mapRect.x + mapRect.w / 2,
      mapRect.y + mapRect.h - 15,
      PALETTE.gold,
      "center",
      mapRect.w - 16
    );

    // Right Top: Neutral ReCom Markov-Chain Bell Curve
    const curveH = Math.min(175, infoRect.h * 0.42);
    drawRoundRect(ctx, infoRect.x, infoRect.y, infoRect.w, curveH, 10);
    ctx.fillStyle = PALETTE.panelDeep;
    ctx.fill();
    ctx.strokeStyle = PALETTE.gridStrong;
    ctx.stroke();

    const baseLine = infoRect.y + curveH - 28;
    ctx.save();
    ctx.beginPath();
    const steps = 64;
    for (let i = 0; i <= steps; i += 1) {
      const u = i / steps;
      const z = lerp(-3.5, 4.5, u);
      const yVal = Math.exp(-0.5 * z * z);
      const px = infoRect.x + 16 + u * (infoRect.w - 32);
      const py = baseLine - yVal * (curveH - 72) * smooth(t);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = PALETTE.cyan;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();

    const obsU = (3.1 - -3.5) / 8.0;
    const obsX = infoRect.x + 16 + obsU * (infoRect.w - 32);
    drawArrow(ctx, obsX, infoRect.y + 34, obsX, baseLine - 4, PALETTE.emerald, smooth(t), 2.3);
    drawPill(ctx, "COHESION (+1.45σ TO +3.71σ)", obsX, infoRect.y + 20, PALETTE.emerald, "center", infoRect.w - 20);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '10px ui-monospace, Menlo, monospace';
    ctx.fillText("Neutral ReCom Ensemble Audit · Zero Packing", infoRect.x + 12, baseLine + 16);

    // Right Bottom: National Open Benchmark Scorecard
    const cardY = infoRect.y + curveH + 12;
    const cardH = infoRect.h - curveH - 12;
    drawRoundRect(ctx, infoRect.x, cardY, infoRect.w, cardH, 10);
    ctx.fillStyle = PALETTE.panelDeep;
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = PALETTE.gold;
    ctx.font = '700 10.5px ui-monospace, Menlo, monospace';
    ctx.fillText("ALL-INDIA OPEN DELIMITATION BENCHMARK", infoRect.x + 12, cardY + 20);

    const items = [
      "✓ 36 / 36 States & Union Territories solved",
      "✓ 673,820 villages, towns & municipal wards",
      "✓ 1.21B (2011) → 1.43B (2026 scale · 1,430 PCs)",
      "✓ 8 auto-identified remote frontier seats",
      "✓ 0 adjacent SC Parliamentary pairs nationwide",
      "✓ Open rules, live browser simulator & SHP export",
    ];
    const rowStep = Math.min(27, (cardH - 34) / items.length);
    items.forEach((line, i) => {
      const p = laggedStart(t, i, items.length, 0.14);
      ctx.save();
      ctx.globalAlpha = p;
      ctx.fillStyle = i >= 4 ? PALETTE.cyan : PALETTE.emerald;
      ctx.font = '10.5px ui-monospace, Menlo, monospace';
      drawWrappedText(ctx, line, infoRect.x + 12, cardY + 42 + i * rowStep, infoRect.w - 24, 13, 1);
      ctx.restore();
    });
  }

  // ---------- Event Binding & Animation Loop ----------
  function bindCanvasInteraction() {
    if (!dom.canvas) return;
    const getCanvasPos = (ev) => {
      const rect = dom.canvas.getBoundingClientRect();
      return [ev.clientX - rect.left, ev.clientY - rect.top];
    };

    dom.canvas.addEventListener("mousemove", (ev) => {
      const [px, py] = getCanvasPos(ev);
      let hit = null;
      for (let i = app.hitTargets.length - 1; i >= 0; i -= 1) {
        if (pointInRing(px, py, app.hitTargets[i].pts)) {
          hit = app.hitTargets[i];
          break;
        }
      }
      app.hoveredTarget = hit;
      if (hit) {
        dom.canvas.style.cursor = "pointer";
        showTooltip(px, py, hit.title, hit.lines);
      } else {
        dom.canvas.style.cursor = "crosshair";
        hideTooltip();
      }
    });

    dom.canvas.addEventListener("mouseleave", () => {
      app.hoveredTarget = null;
      hideTooltip();
    });

    dom.canvas.addEventListener("click", (ev) => {
      const [px, py] = getCanvasPos(ev);
      for (let i = app.hitTargets.length - 1; i >= 0; i -= 1) {
        const hit = app.hitTargets[i];
        if (pointInRing(px, py, hit.pts)) {
          if (hit.kind === "district" && hit.id) {
            app.selectedEsreId = hit.id;
            renderEsreDistrictPills();
            renderFrame();
          } else if (hit.kind === "state" && hit.slug) {
            selectState(hit.slug, true);
          }
          break;
        }
      }
    });
  }

  function bindControls() {
    // Act chapter pills
    dom.actPills.innerHTML = "";
    ACTS.forEach((act, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "act-pill" + (idx === 0 ? " active" : "");
      btn.textContent = act.shortLabel;
      btn.setAttribute("role", "tab");
      btn.addEventListener("click", () => goToAct(idx, 0));
      dom.actPills.appendChild(btn);
    });

    dom.btnPlay.addEventListener("click", () => {
      app.isPlaying = !app.isPlaying;
      syncPlayButton();
    });

    dom.btnHeroPlay.addEventListener("click", () => {
      app.isPlaying = true;
      syncPlayButton();
      const shell = document.getElementById("constituencyTheatre");
      if (shell) shell.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    dom.btnPrev.addEventListener("click", () => stepAct(-1));
    dom.btnNext.addEventListener("click", () => stepAct(1));

    if (dom.btnHoldChapter) {
      dom.btnHoldChapter.addEventListener("click", () => {
        app.holdChapter = !app.holdChapter;
        syncDwellUi();
      });
    }

    if (dom.btnReplayWalkthrough) {
      dom.btnReplayWalkthrough.addEventListener("click", () => {
        app.holdChapter = false;
        app.isPlaying = true;
        syncPlayButton();
        goToAct(0, 0);
      });
    }

    dom.actScrubber.addEventListener("input", () => {
      app.actProgress = clamp01(Number(dom.actScrubber.value) / 100);
      app.isDwelling = app.actProgress >= 1;
      app.dwellRemaining = app.isDwelling
        ? app.actIndex === ACTS.length - 1
          ? FINAL_CHAPTER_DWELL_SEC
          : CHAPTER_DWELL_SEC
        : 0;
      if (app.actIndex === 1) app.manualMorph = null;
      syncDwellUi();
      renderFrame();
    });

    dom.btnSpeed.addEventListener("click", () => {
      const speeds = [0.75, 1, 1.5];
      app.speed = speeds[(speeds.indexOf(app.speed) + 1) % speeds.length];
      dom.btnSpeed.textContent = app.speed + "× Speed";
    });

    dom.btnCopyShareLink.addEventListener("click", async () => {
      syncDeepLinkUrl();
      const orig = dom.btnCopyShareLink.textContent;
      try {
        await navigator.clipboard.writeText(window.location.href);
        dom.btnCopyShareLink.textContent = "✓ Link Copied!";
      } catch (_e) {
        dom.btnCopyShareLink.textContent = "URL Updated in Address Bar";
      }
      setTimeout(() => {
        dom.btnCopyShareLink.textContent = orig;
      }, 2200);
    });

    if (dom.btnStage3dView) {
      dom.btnStage3dView.addEventListener("click", () => {
        app.stage3dEnabled = !app.stage3dEnabled;
        dom.btnStage3dView.classList.toggle("active", app.stage3dEnabled);
        dom.btnStage3dView.setAttribute("aria-pressed", String(app.stage3dEnabled));
        dom.btnStage3dView.textContent = app.stage3dEnabled ? "🏔️ 3D GIS" : "🗺️ 2D Map";
        renderFrame();
      });
    }

    // Keyboard shortcuts (ignored while typing or when walkthrough canvas is off-screen)
    window.addEventListener("keydown", (ev) => {
      if (!app.inViewport) return;
      const tag = (ev.target && ev.target.tagName) || "";
      if (tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT") return;
      if (ev.code === "Space") {
        ev.preventDefault();
        app.isPlaying = !app.isPlaying;
        syncPlayButton();
      } else if (ev.key === "ArrowRight") {
        stepAct(1);
      } else if (ev.key === "ArrowLeft") {
        stepAct(-1);
      } else if (ev.key >= "1" && ev.key <= "8") {
        goToAct(Number(ev.key) - 1, 0);
      }
    });

    // Jump-to-Act buttons inside companion essay cards
    document.querySelectorAll("[data-jump-act]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-jump-act") || 0);
        goToAct(idx, 0);
        const shell = document.getElementById("constituencyTheatre");
        if (shell) shell.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    // Panel 1: 36-State selector
    dom.expStateSelect.addEventListener("change", () => {
      extendDwellOnInteraction();
      selectState(dom.expStateSelect.value, true);
    });

    // Panel 2: Act II Catchment Morph Slider & Layer Toggles
    dom.catchmentMorphRange.addEventListener("input", () => {
      app.manualMorph = clamp01(Number(dom.catchmentMorphRange.value) / 100);
      if (app.actIndex !== 1) goToAct(1, 0.85);
      else renderFrame();
      extendDwellOnInteraction();
    });

    const toggleLayer = (btn, key) => {
      btn.addEventListener("click", () => {
        app[key] = !app[key];
        btn.classList.toggle("active", app[key]);
        if (app.actIndex !== 1) goToAct(1, 0.85);
        else renderFrame();
        extendDwellOnInteraction();
      });
    };
    toggleLayer(dom.btnLayerRivers, "layerRivers");
    toggleLayer(dom.btnLayerPanchayats, "layerPanchayats");
    toggleLayer(dom.btnLayerHubs, "layerHubs");

    // Panel 3: Act IV 13-Language Firewall Presets & Runner
    dom.fwPresetRow.innerHTML = "";
    CIVIC_PRESETS.forEach((p, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sb-pill" + (idx === 0 ? " active" : "") + (p.verdict === "BLOCK" ? " danger" : p.verdict === "DEDUPE" ? " gold" : "");
      btn.textContent = p.label;
      btn.addEventListener("click", () => {
        dom.fwPresetRow.querySelectorAll(".sb-pill").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        dom.fwInput.value = p.text;
        runLiveFirewallTest(p.text, p.state, p);
      });
      dom.fwPresetRow.appendChild(btn);
    });
    dom.fwInput.value = CIVIC_PRESETS[0].text;
    renderCivicVerdict(CIVIC_PRESETS[0]);

    dom.btnRunFirewall.addEventListener("click", () => {
      runLiveFirewallTest(dom.fwInput.value, app.selectedSlug, null);
    });

    // Panel 4: Market Hubs & Pocket-District Attack toggles
    dom.btnToggleHubs.addEventListener("click", () => {
      app.showMarketHubs = !app.showMarketHubs;
      dom.btnToggleHubs.classList.toggle("active", app.showMarketHubs);
      dom.btnToggleHubs.textContent = "Market-Town Hubs: " + (app.showMarketHubs ? "ON" : "OFF");
      goToAct(5, 0.92);
      extendDwellOnInteraction();
    });

    dom.btnTogglePocketAttack.addEventListener("click", () => {
      app.pocketDistrictAttack = !app.pocketDistrictAttack;
      dom.btnTogglePocketAttack.classList.toggle("active", app.pocketDistrictAttack);
      goToAct(4, 0.92);
      extendDwellOnInteraction();
    });
  }

  function bindResizeAndVisibility() {
    const updateSize = () => {
      const rect = dom.canvas.parentElement.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      app.width = rect.width;
      app.height = rect.height;
      dom.canvas.width = Math.round(rect.width * dpr);
      dom.canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderFrame();
    };
    if ("ResizeObserver" in window) {
      new ResizeObserver(updateSize).observe(dom.canvas.parentElement);
    } else {
      window.addEventListener("resize", updateSize);
    }
    updateSize();

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(
        (entries) => {
          app.inViewport = entries.some((e) => e.isIntersecting);
        },
        { threshold: 0.05 }
      ).observe(dom.canvas.parentElement);
    }
  }

  function loop(ts) {
    const dt = app.lastTs ? Math.min((ts - app.lastTs) / 1000, 0.08) : 0.016;
    app.lastTs = ts;
    if (app.inViewport) {
      app.elapsed += dt;
      if (app.isPlaying) {
        if (app.isDwelling) {
          app.actProgress = 1;
          if (!app.holdChapter) {
            app.dwellRemaining -= dt;
            if (app.dwellRemaining <= 0) {
              app.actIndex = (app.actIndex + 1) % ACTS.length;
              app.actProgress = 0;
              app.isDwelling = false;
              app.dwellRemaining = 0;
              if (app.actIndex !== 1) app.manualMorph = null;
              syncActMeta();
            }
          }
          syncDwellUi();
        } else {
          const dur = (ACTS[app.actIndex] && ACTS[app.actIndex].durationSec) || 7.2;
          app.actProgress += (dt * app.speed) / dur;
          if (app.actProgress >= 1) {
            app.actProgress = 1;
            app.isDwelling = true;
            app.dwellRemaining = app.actIndex === ACTS.length - 1 ? FINAL_CHAPTER_DWELL_SEC : CHAPTER_DWELL_SEC;
            syncDwellUi();
          }
        }
        dom.actScrubber.value = String(Math.round(app.actProgress * 100));
      }
      renderFrame();
    }
    window.requestAnimationFrame(loop);
  }

  // ---------- Bootstrap ----------
  async function init() {
    if (!dom.canvas || !ctx) return;
    bindControls();
    bindCanvasInteraction();
    bindResizeAndVisibility();

    // Parse optional deep-link query (?chapter=1..8 or legacy ?act=1..8 & state=<slug>)
    // Default to Chapter 6 (real verified state Assembly map & market hubs) so visitors scrolling past
    // the introductory 3D valley story immediately see real state boundaries assembling live.
    const params = new URLSearchParams(window.location.search);
    const chParam = Number(params.get("chapter") || params.get("act"));
    if (chParam >= 1 && chParam <= ACTS.length) {
      app.actIndex = chParam - 1;
    } else {
      app.actIndex = 5;
    }
    const stateParam = (params.get("state") || "").trim().toLowerCase();

    // Sync seamlessly when a visitor clicks "Watch this state build live ↓" inside #citizen-lab Chapter 8
    window.addEventListener("iod:select-state", (ev) => {
      const slug = ev && ev.detail && ev.detail.slug;
      if (!slug) return;
      selectState(slug, true);
      if ([1, 2, 3].includes(app.actIndex)) goToAct(5, 0);
      else goToAct(app.actIndex, 0);
    });

    syncActMeta();
    syncPlayButton();
    window.requestAnimationFrame(loop);

    try {
      const [summary, statesGeo, billSummary] = await Promise.all([
        fetchJson("/data/india/summary.json"),
        fetchJson("/data/india/states.geojson"),
        fetchJson("/data/bill2026/india/summary.json").catch(() => null),
      ]);
      app.summary = summary;
      app.billSummary = billSummary;
      app.indiaGeo = statesGeo;

      // Populate all 36 States & Union Territories dropdown
      dom.expStateSelect.innerHTML = "";
      summary.states.forEach((s) => {
        const opt = document.createElement("option");
        opt.value = s.slug;
        opt.textContent = s.name + " (" + s.approx_pc_2026 + " PC in 2026 · " + s.proposed_pc_2011 + " PC 2011)";
        dom.expStateSelect.appendChild(opt);
      });

      // Simplify All-India 36-state polygons for Act VIII clickable constellation
      app.indiaStates = statesGeo.features.map((f) => {
        const p = f.properties || {};
        return {
          slug: String(p.slug || ""),
          name: String(p.name || ""),
          approx_pc_2026: Number(p.approx_pc_2026 || 0),
          approx_ac_2026: Number(p.approx_ac_2026 || 0),
          esre_seats: Number(p.esre_seats || 0),
          max_ac_dev_pct: Number(p.max_ac_dev_pct || 0),
          mean_district_iou: Number(p.mean_district_iou || 0),
          rings: extractRings(f.geometry, 0.08, 2),
        };
      });
      app.indiaBbox = computeBbox(app.indiaStates);

      dom.stageSubtitle.textContent =
        "Verified across all " +
        summary.total_states_uts +
        " States & UTs · 673,820 villages & wards · " +
        summary.approx_total_pc_2026.toLocaleString() +
        " Lok Sabha seats (2026 scale) · Zero manual line-drawing";
      dom.footerDigest.textContent =
        summary.deep_solved_count +
        " / " +
        summary.total_states_uts +
        " States & UTs Verified · 0 Adjacent SC PC Pairs Nationwide";

      const validSlugs = new Set(summary.states.map((s) => s.slug));
      const initialSlug = validSlugs.has(stateParam) ? stateParam : "himachal";
      await selectState(initialSlug, false);
    } catch (_err) {
      dom.stageSubtitle.textContent = "Loaded visual engine — select a Chapter to inspect the visual walkthrough.";
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
