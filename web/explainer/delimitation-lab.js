import { drawRoundRect, smooth, lerp } from "./stage-engine.js";
import { viewer, sites, river, roads, border } from "./valley.js";
import {
  CHAPTERS,
  REPORT_EXAMPLES,
  TARGET,
  populationSplit,
  withinTolerance,
  classifyOffline,
  esreRows,
  esreRuleText,
} from "./lab-model.js";

const ink = "#f5f8fd";
const mint = "#68e4c4";
const gold = "#ffd06d";
const red = "#ff836d";
const palette = { mint, gold, red };
const colors = ["#e19b57", "#43c7b4", "#6aaafa", "#bda2ef", "#db7a99", "#8fbf61", "#79cada"];
const fmt = (n) => Number(n).toLocaleString("en-IN");

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function label(ctx, str, x, y, size = 13, fill = ink, align = "center", maxWidth = 1000) {
  ctx.fillStyle = fill;
  ctx.font = `bold ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, "Noto Indic", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(str, x, y, maxWidth);
}

function stroke(ctx, points, color, width, dash = []) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.setLineDash(dash);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.setLineDash([]);
}

function tag(ctx, text, [x, y], color, w, lift = 46) {
  const size = w < 500 ? 11 : 13;
  ctx.font = `bold ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, "Noto Indic", sans-serif`;
  const width = ctx.measureText(text).width + 20;
  const cx = Math.min(w - width / 2 - 5, Math.max(width / 2 + 5, x));
  const cy = y - lift;
  stroke(
    ctx,
    [
      [x, y],
      [cx, cy],
    ],
    color,
    1.6,
  );
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  drawRoundRect(ctx, cx - width / 2, cy - 13, width, 26, 6);
  ctx.fillStyle = "#081628f5";
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.stroke();
  label(ctx, text, cx, cy, size, color);
}

function sampleLine(fn) {
  return Array.from({ length: 101 }, (_, i) => fn(i / 10 - 5));
}

// Keep the trip and the comparison available without a WebGL context.
function flatValley(ctx, w, h, closed, progress, image) {
  const scale = Math.min(w / 17, (h - 86) / 10);
  const project = (x, z) => [w / 2 + x * scale, h / 2 + z * scale];
  if (image.naturalWidth) {
    ctx.drawImage(image, ...project(-8, -5), 16 * scale, 10 * scale);
  } else {
    ctx.fillStyle = "#244d44";
    ctx.fillRect(...project(-8, -5), 16 * scale, 10 * scale);
    stroke(
      ctx,
      sampleLine((z) => project(river(z), z)),
      "#37b6dd",
      scale * 0.85,
    );
  }
  if (!closed) {
    const deck = [project(0.1, 0), project(2.1, 0)];
    stroke(ctx, deck, "#ef7351", scale * 0.58);
    stroke(ctx, deck, "#ab6439", scale * 0.42);
  }
  roads.forEach((road, i) => {
    const pts = road.map((pt) => project(...pt));
    if (!image.naturalWidth) {
      stroke(ctx, pts, "#f0d799", 6);
      if (i && closed) stroke(ctx, [project(0.6, 0), project(1.6, 0)], "#37b6dd", 8);
    }
    const u = progress[i] * (pts.length - 1);
    const j = Math.min(pts.length - 2, Math.floor(u));
    const [x, y] = pts[j].map((v, k) => lerp(v, pts[j + 1][k], u - j));
    ctx.fillStyle = "#172436";
    ctx.fillRect(x - 8, y - 5, 16, 10);
    ctx.fillStyle = "#ffbe36";
    ctx.fillRect(x - 7, y - 4, 14, 8);
  });
  return project;
}

function population(ctx, w, h, west, t, share) {
  const gap = Math.min(32, w * 0.06);
  const width = (w - gap * 3) / 2;
  const values = populationSplit(share);
  const y = h * 0.68;
  const unit = (h * 0.35) / TARGET;
  values.forEach((n, i) => {
    const left = gap + i * (width + gap);
    const height = (i ? TARGET : 170000) * unit;
    const color = i ? gold : mint;
    ctx.fillStyle = color + "40";
    ctx.fillRect(left, y - height, width, height);
    for (let j = 0; j < height - 4; j += 9) {
      ctx.fillStyle = color;
      ctx.fillRect(left, y - j - 4, width, 2);
    }
    label(ctx, fmt(n), left + width / 2, h * 0.2, w < 500 ? 22 : 31, color);
    label(ctx, i ? "East seat" : "West seat", left + width / 2, y + 22, 15);
  });
  const lineY = y - TARGET * unit;
  stroke(
    ctx,
    [
      [8, lineY],
      [w - 8, lineY],
    ],
    ink,
    1.8,
    [6, 5],
  );
  const x = gap + (1 - share) * (width + gap);
  const top = y - (230000 - 30000 * share) * unit - Math.sin(share * Math.PI) * h * 0.07;
  ctx.fillStyle = ink;
  ctx.fillRect(x, top, width, 30000 * unit);
  label(ctx, "+ 30,000", x + width / 2, top + 15000 * unit, 12, "#10243b");
  const bothOk = withinTolerance(values[0]) && withinTolerance(values[1]);
  const f = smooth(t * 2);
  stroke(
    ctx,
    [
      [gap, h * 0.82],
      [gap + (w - gap * 2) * f, h * 0.82],
    ],
    west || bothOk ? mint : red,
    3,
  );
  label(
    ctx,
    share > 0 && share < 1
      ? "Reassigning one whole village"
      : west
        ? "Both seats meet the target"
        : "Both seats are 15% off target",
    w / 2,
    h * 0.9,
    14,
    west ? mint : red,
  );
}

function himachal(ctx, w, h, hp, district, seat, t, hits) {
  const [left, bottom, right, top] = hp.bbox;
  const scale = Math.min((w - 36) / ((right - left) * 0.85), (h - 110) / (top - bottom));
  const project = ([x, y]) => [
    w / 2 + (x - (left + right) / 2) * scale * 0.85,
    h / 2 + ((top + bottom) / 2 - y) * scale,
  ];
  const focus = seat || district;
  const regions = seat ? hp.assembly : hp.districts;
  const selected = (region) => (seat ? region.pc_id === seat.id : region.code === district.id);
  const ordered = [...regions].sort((a, b) => Number(selected(a)) - Number(selected(b)));
  ordered.forEach((r, i) => {
    const active = selected(r);
    const col = seat ? colors[hp.parliament.findIndex((p) => p.id === r.pc_id)] : active ? gold : "#54829a";
    const reveal = smooth(t * 3.2 - (i / regions.length) * 1.9);
    const [cx, cy] = project(r.centroid);
    const spread = (1 - smooth(t * 3.5)) * 0.12;
    ctx.globalAlpha = (active ? 1 : seat ? 0.7 : 0.56) * (0.55 + reveal * 0.45);
    for (const ring of r.rings) {
      const shape = new Path2D();
      ring.forEach((pt, k) => {
        const [x, y] = project(pt);
        if (k) shape.lineTo(x + (cx - w / 2) * spread, y + (cy - h / 2) * spread);
        else shape.moveTo(x + (cx - w / 2) * spread, y + (cy - h / 2) * spread);
      });
      shape.closePath();
      hits.push({ shape, id: seat ? r.pc_id : r.code });
      ctx.fillStyle = col;
      ctx.fill(shape);
      ctx.strokeStyle = active ? "#f0ffff" : "#092239";
      ctx.lineWidth = active ? 1.7 : 1;
      ctx.stroke(shape);
    }
    ctx.globalAlpha = 1;
  });
  const targetRegion = seat || regions.find((r) => selected(r)) || regions[0];
  const center = project(targetRegion.centroid);
  tag(ctx, focus.name, center, ink, w, center[1] < 105 ? -46 : 43);
  label(
    ctx,
    seat ? "36 Assembly seats  →  7 Lok Sabha seats" : "12 districts  ·  1 smaller seat",
    w / 2,
    h - 24,
    w < 480 ? 12 : 15,
    mint,
  );
}

function results(ctx, w, h, row, t) {
  const data = [
    ["Baseline", row.current_ac, row.current_pc, "#acc0dc"],
    ["2011 proposal", row.proposed_ac_2011, row.proposed_pc_2011, mint],
    ["2026 estimate", row.approx_ac_2026, row.approx_pc_2026, gold],
  ];
  label(ctx, row.name, w / 2, h * 0.17, w < 500 ? 18 : 24, ink, "center", w - 20);
  for (const k of [1, 2]) {
    const y = h * (k === 1 ? 0.28 : 0.61);
    const longest = Math.max(1, ...data.map((d) => d[k]));
    label(ctx, k === 1 ? "State Assembly" : "Lok Sabha", 20, y, 15, ink, "left");
    data.forEach((d, i) => {
      const cy = y + (i + 1) * h * 0.073;
      label(ctx, d[0], 20, cy, 12, d[3], "left");
      ctx.fillStyle = d[3];
      const width = (((w - 184) * d[k]) / longest) * smooth(t * 3 - i * 0.16);
      ctx.fillRect(126, cy - 5, width, 10);
      label(ctx, fmt(d[k]), 136 + width, cy, 13, d[3], "left");
    });
  }
  label(ctx, "Number of seats", w / 2, h - 21, 12, "#b6c9db");
}

function hearingVisualFromState(liveState, reportText, isFloodPreset) {
  if (liveState && liveState.status === "ok" && liveState.data) {
    const d = liveState.data;
    if (isFloodPreset) {
      return { verdict: "5,000 copies → 1 canonical key", color: gold };
    }
    const blocked = d.accepted === false || d.channel === "blocked_rigging_attempt";
    const dedup = d.status === "deduplicated_existing_fact";
    const color = blocked ? red : dedup || d.channel === "rule_deliberation" ? gold : mint;
    return { verdict: d.channel_label || (blocked ? "Exclude" : "Checked"), color };
  }
  const off = classifyOffline(reportText, palette);
  return { verdict: off.verdict, color: off.color };
}

export function createDelimitationLab(data) {
  const hp = data.himachal;
  const thresholds = data.esre_thresholds;
  let district = hp.esre_audit[0];
  let seat = hp.parliament[1];
  let region = data.states.find((r) => r.slug === "himachal") || data.states[0];
  let act = 0;
  let panel;
  let api;
  let cameraButton;
  let hint;
  let drag;
  let yaw = -0.24;
  let pitch = 0.68;
  let overhead = false;
  let override = false;
  let syncChoice;
  const hits = [];
  let option = 0;
  let report = REPORT_EXAMPLES[0][1];

  // Live Chapter 7 preview state
  let hearingReqSeq = 0;
  let hearingDebounce = null;
  let hearingAbort = null;
  let hearingState = { status: "idle", data: null, duplicateDemo: false };

  const { canvas, poster } = viewer;

  function renderHearingOutcome(output) {
    if (!output) return;
    if (hearingState.status === "loading") {
      output.innerHTML =
        '<span class="cl-live-badge">Live preview</span>' +
        "<strong>Checking with the 13-language parser…</strong>" +
        "Preview mode only — nothing is saved or published.";
      return;
    }
    if (hearingState.status === "ok" && hearingState.data) {
      const d = hearingState.data;
      const blocked = d.accepted === false || d.channel === "blocked_rigging_attempt";
      const confPct = typeof d.confidence === "number" ? `${Math.round(d.confidence * 100)}%` : "—";
      const key = d.fact_key || "—";
      const heading = hearingState.duplicateDemo
        ? `Merge reports · ${d.channel_label || "Local Physical Evidence"}`
        : d.channel_label || (blocked ? "Blocked by Firewall" : "Verified Preview");
      const headingColor = blocked ? "var(--red)" : hearingState.duplicateDemo ? "var(--amber)" : "var(--accent)";
      const duplicateNote = hearingState.duplicateDemo
        ? `<p class="cl-dup-note">All 5,000 copies of this bridge report resolve to the same canonical key <code>${esc(key)}</code> — merged idempotently so they count once with zero extra weight.</p>`
        : "";
      const summary = d.reason || d.summary_en || "";
      output.innerHTML =
        `<span class="cl-live-badge">Live preview · not saved</span>` +
        `<strong style="color:${headingColor}">${esc(heading)}</strong>` +
        (summary ? `<span>${esc(summary)}</span>` : "") +
        duplicateNote +
        `<div class="cl-live-meta">` +
        `<div class="cl-gate"><span>Language</span><b>${esc(d.language || "—")}</b></div>` +
        `<div class="cl-gate"><span>Rule level</span><b>${esc(d.rule_level || "—")}</b></div>` +
        `<div class="cl-gate"><span>Confidence</span><b>${esc(confPct)}</b></div>` +
        `<div class="cl-gate cl-fact-row"><span>Canonical key</span><b class="cl-fact-key">${esc(key)}</b></div>` +
        `</div>` +
        `<div class="cl-state-actions"><a class="cl-link" href="#itCellDefenseBox">See how a 678-post bot campaign collapses ↓</a></div>`;
      return;
    }
    // Fallback offline keyword classifier
    const off = classifyOffline(report, palette);
    const headingColor = off.verdict === "Exclude" ? "var(--red)" : "var(--accent)";
    output.innerHTML =
      `<span class="cl-fallback-badge">Offline keyword demo — live parser unreachable</span>` +
      `<strong style="color:${headingColor}">${esc(off.verdict)}</strong> ` +
      `${esc(off.reason)}` +
      `<div class="cl-state-actions"><a class="cl-link" href="#itCellDefenseBox">See how a 678-post bot campaign collapses ↓</a></div>`;
  }

  function requestLiveHearing(messageText, { duplicateDemo = false, immediate = false } = {}) {
    if (hearingDebounce) {
      clearTimeout(hearingDebounce);
      hearingDebounce = null;
    }
    const run = async () => {
      if (hearingAbort) {
        hearingAbort.abort();
      }
      const seq = ++hearingReqSeq;
      const trimmed = String(messageText || "").trim();
      if (!trimmed) {
        hearingState = { status: "fallback", data: null, duplicateDemo: false };
        if (act === 6 && panel) {
          renderHearingOutcome(panel.querySelector(".cl-outcome"));
          api?.redraw();
        }
        return;
      }
      hearingState = { status: "loading", data: null, duplicateDemo };
      if (act === 6 && panel) {
        renderHearingOutcome(panel.querySelector(".cl-outcome"));
      }
      const controller = new AbortController();
      hearingAbort = controller;
      const timer = setTimeout(() => controller.abort(), 4000);
      try {
        const res = await fetch("/api/docket", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: trimmed, persist: false }),
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (seq !== hearingReqSeq) return;
        // 200/201 (accepted) and 422 (firewall rejection) are both valid live responses
        if (res.status >= 500 || (res.status !== 200 && res.status !== 201 && res.status !== 422)) {
          throw new Error(`HTTP ${res.status}`);
        }
        const parsed = await res.json();
        if (seq !== hearingReqSeq) return;
        if (!parsed || typeof parsed !== "object" || !parsed.channel_label) {
          throw new Error("Incomplete response");
        }
        hearingState = { status: "ok", data: parsed, duplicateDemo };
      } catch (_err) {
        clearTimeout(timer);
        if (seq !== hearingReqSeq) return;
        hearingState = { status: "fallback", data: null, duplicateDemo };
      }
      if (act === 6 && panel) {
        renderHearingOutcome(panel.querySelector(".cl-outcome"));
        api?.redraw();
      }
    };

    if (immediate) {
      run();
    } else {
      hearingDebounce = setTimeout(run, 600);
    }
  }

  function buildSandbox(el, controls) {
    panel = el;
    api = controls;
    panel.addEventListener("click", (ev) => {
      const watchLink = ev.target && ev.target.closest && ev.target.closest("[data-watch-slug]");
      if (!watchLink) return;
      const slug = watchLink.getAttribute("data-watch-slug");
      if (slug) {
        window.dispatchEvent(new CustomEvent("iod:select-state", { detail: { slug } }));
      }
    });
    viewer.mount(api);
    let dragged = false;
    api.wrap.onclick = (e) => {
      if (dragged) {
        dragged = false;
        return;
      }
      if (!hits.length) return;
      const overlay = api.wrap.querySelector(".cl-canvas");
      const ctx = overlay.getContext("2d");
      const rect = overlay.getBoundingClientRect();
      const x = ((e.clientX - rect.left) * overlay.width) / rect.width;
      const y = ((e.clientY - rect.top) * overlay.height) / rect.height;
      const hit = hits.findLast((h) => ctx.isPointInPath(h.shape, x, y));
      if (hit) {
        const sel = panel.querySelector("select");
        const list = act === 4 ? hp.esre_audit : hp.parliament;
        const idx = list.findIndex((r) => r.id === hit.id);
        if (sel && idx >= 0) {
          sel.selectedIndex = idx;
          sel.dispatchEvent(new Event("change"));
        }
      }
    };
    cameraButton = document.createElement("button");
    cameraButton.type = "button";
    cameraButton.className = "cl-view-switch";
    cameraButton.textContent = "View from above";
    cameraButton.onclick = () => {
      overhead = !overhead;
      yaw = -0.24;
      pitch = 0.68;
      cameraButton.textContent = overhead ? "View in 3D" : "View from above";
      api.redraw();
    };
    hint = document.createElement("span");
    hint.className = "cl-turn-hint";
    hint.textContent = "Drag to rotate";
    api.wrap.prepend(canvas, cameraButton, hint);
    canvas.onpointerdown = (e) => {
      if (overhead) return;
      dragged = false;
      canvas.setPointerCapture(e.pointerId);
      drag = [e.clientX, e.clientY, yaw, pitch];
    };
    canvas.onlostpointercapture = () => {
      drag = null;
    };
    canvas.onpointermove = (e) => {
      if (!drag) return;
      if (Math.hypot(e.clientX - drag[0], e.clientY - drag[1]) > 5) dragged = true;
      yaw = Math.max(-0.68, Math.min(0.68, drag[2] - (e.clientX - drag[0]) * 0.005));
      pitch = Math.max(0.42, Math.min(1.28, drag[3] + (e.clientY - drag[1]) * 0.005));
      api.redraw();
    };
  }

  function onAct(i) {
    act = i;
    option = 0;
    override = false;
    api.wrap.classList.toggle("cl-pick-region", i === 4 || i === 5);
    const choices = [
      ["Market day", "Bridge closed"],
      ["Along the river", "Beyond Devpur"],
      ["Bridge closed", "Bridge open"],
      ["East seat", "West seat"],
      null,
      null,
      REPORT_EXAMPLES.map((d) => d[0]),
      null,
    ][i];
    const titles = [
      "Try the journey",
      "Place the boundary",
      "Test the crossing",
      "Assign the border village",
      "Inspect a district",
      "Inspect a Lok Sabha seat",
      "Try a public report",
      "Choose a state or union territory",
    ];
    panel.innerHTML =
      `<div class="cl-experiment"><h4>${titles[i]}</h4>` +
      `<div class="cl-options"></div>` +
      `<div class="cl-outcome" role="status"></div></div>` +
      `<p class="cl-note">${CHAPTERS[i].tip}</p>`;
    const input = panel.querySelector(".cl-options");
    const output = panel.querySelector(".cl-outcome");

    function update() {
      input.querySelectorAll("button").forEach((b, j) => b.setAttribute("aria-pressed", String(option === j)));
      if (i === 0 || i === 2) {
        const closed = i === 0 ? option === 1 : option === 0;
        output.textContent = closed
          ? "Only the Rampur bus reaches the market. The other bus stops at the river."
          : "Both buses reach the mandi. The Devpur bus crosses the bridge.";
      } else if (i === 1) {
        output.textContent = option
          ? "One representative can raise the issue for both villages. The new line still needs a population check."
          : "Two representatives would need to coordinate repairs to the same bridge.";
      } else if (i === 3) {
        output.textContent = option
          ? "Both seats now have 2,00,000 residents. Nobody had to move house."
          : "The allowed range is 1,80,000 to 2,20,000. One seat is too small and the other too large.";
      } else if (i === 4) {
        const r = district;
        const rows = esreRows(r, thresholds);
        output.innerHTML =
          rows
            .map(
              (row) =>
                `<div class="cl-gate"><span>${esc(row.label)}</span><b>${esc(row.value)}${row.pass ? " ✓" : " ✕"}</b></div>`,
            )
            .join("") +
          `<strong>${
            r.certified
              ? "All four pass · smaller seat"
              : `${r.gates.filter(Boolean).length} of 4 pass · standard rules`
          }</strong>`;
      } else if (i === 5) {
        output.innerHTML =
          `<strong>${seat.ac_count} Assembly seats · ${fmt(seat.pop)} residents</strong>` +
          hp.assembly
            .filter((a) => a.pc_id === seat.id)
            .map((a) => `<div class="cl-gate"><span>${esc(a.name)}</span><b>${fmt(a.pop)}</b></div>`)
            .join("") +
          `<div class="cl-state-actions"><a class="cl-link" href="/state/himachal">Open the full Himachal map →</a></div>`;
      } else if (i === 6) {
        renderHearingOutcome(output);
      } else {
        const checksEl = panel.querySelector(".cl-state-checks");
        if (checksEl) {
          checksEl.innerHTML = [
            ["Assembly / Lok Sabha", "Seats"],
            ["Baseline", `${region.current_ac} / ${region.current_pc}`],
            ["2011 proposal", `${region.proposed_ac_2011} / ${region.proposed_pc_2011}`],
            ["2026 estimate", `${region.approx_ac_2026} / ${region.approx_pc_2026}`],
            ["Largest population deviations", `${region.max_ac_dev_pct}% / ${region.max_pc_dev_pct}%`],
          ]
            .map(([key, val]) => `<div class="cl-gate"><span>${esc(key)}</span><b>${esc(val)}</b></div>`)
            .join("");
        }
        output.innerHTML =
          `<strong>${fmt(region.pop_2011)} residents in 2011</strong>` +
          `${fmt(region.pop_2026)} estimated in 2026` +
          `<div class="cl-gate"><span>Smaller seats</span><b>${region.esre_seats}</b></div>` +
          `<div class="cl-gate"><span>Mean district overlap</span><b>${region.mean_district_iou}%</b></div>` +
          `<div class="cl-gate"><span>Fingerprint</span><b>${esc(region.sha256)}…</b></div>` +
          `<div class="cl-state-actions">` +
          `<a class="cl-link" href="/state/${encodeURIComponent(region.slug)}">Open this state's map →</a>` +
          `<a class="cl-link" href="/bill-2026/state/${encodeURIComponent(region.slug)}">See it under the 2026 law →</a>` +
          `<a class="cl-link" href="#constituencyTheatre" data-watch-slug="${encodeURIComponent(region.slug)}">Watch this state build live ↓</a>` +
          `</div>`;
      }
    }

    if (choices) {
      const field = document.createElement("textarea");
      choices.forEach((name, j) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = name;
        b.onclick = () => {
          api.pause();
          override = true;
          option = j;
          if (i === 6) {
            field.value = report = REPORT_EXAMPLES[j][1];
            const isDup = j === 3;
            const payloadMsg = isDup ? REPORT_EXAMPLES[0][1] : report;
            requestLiveHearing(payloadMsg, { duplicateDemo: isDup, immediate: true });
          }
          update();
          api.redraw();
        };
        input.append(b);
      });
      if (i === 6) {
        field.className = "cl-sandbox-textarea";
        field.setAttribute("aria-label", "Example public report");
        field.value = report = REPORT_EXAMPLES[0][1];
        field.onfocus = api.pause;
        field.oninput = () => {
          api.pause();
          report = field.value;
          option = -1;
          requestLiveHearing(report, { duplicateDemo: false, immediate: false });
          update();
          api.redraw();
        };
        input.append(field);
        requestLiveHearing(report, { duplicateDemo: false, immediate: true });
      }
    } else {
      const list =
        i === 4
          ? hp.esre_audit
          : i === 5
            ? hp.parliament
            : [...data.states].sort((a, b) => a.name.localeCompare(b.name));
      const current = i === 4 ? district : i === 5 ? seat : region;
      const sel = document.createElement("select");
      sel.className = "cl-sandbox-select";
      sel.setAttribute("aria-label", titles[i]);
      list.forEach((r, j) => sel.add(new Option(r.name, j, false, r === current)));
      sel.onchange = () => {
        api.pause();
        if (i === 4) district = list[sel.value];
        else if (i === 5) seat = list[sel.value];
        else region = list[sel.value];
        update();
        api.redraw();
      };
      sel.onfocus = api.pause;
      input.append(sel);
      if (i !== 7) {
        const hintEl = document.createElement("small");
        hintEl.textContent = "You can also select an area on the map.";
        input.append(hintEl);
      }
    }

    if (i === 4 || i === 7) {
      const detail = document.createElement("details");
      detail.ontoggle = () => {
        if (detail.open) api.pause();
      };
      panel.querySelector(".cl-experiment").append(detail);
      if (i === 4) {
        const paras = esreRuleText(thresholds)
          .map((p) => `<p>${esc(p)}</p>`)
          .join("");
        detail.innerHTML = `<summary>Why can’t any small district qualify?</summary>${paras}`;
      } else {
        detail.innerHTML =
          "<summary>Read the seat counts and checks</summary><div class='cl-state-checks'></div>";
      }
    }
    syncChoice = update;
    update();
  }

  function render(ctx, { w, h, t, visible }) {
    hits.length = 0;
    const compare = [1, 2, 3].includes(act);
    const share = override ? option : smooth((t - 0.42) / 0.13);
    if (compare && !override && option !== Math.round(share)) {
      option = Math.round(share);
      syncChoice();
    }
    const terrain = act < 3 || act === 6;
    if (visible) viewer.load();
    const gl = viewer.scene;
    canvas.hidden = cameraButton.hidden = !gl;
    hint.hidden = !gl || overhead;
    ctx.clearRect(0, 0, w, h);
    const sceneName = terrain
      ? "Illustrative valley"
      : act === 3
        ? "Illustrative seats"
        : act === 7
          ? "India · research model"
          : "Himachal Pradesh · 2011 model";
    label(ctx, sceneName, 16, 24, w < 460 ? 11 : 13, "#bbd6e7", "left");

    // Chapter 4: Population parity (3D plinths + moving village block when WebGL ready; 2D fallback otherwise)
    if (act === 3) {
      if (!gl) return population(ctx, w, h, option, t, share);
      const proj = gl.render({
        w,
        h,
        yaw: overhead ? 0 : yaw + 0.03 * Math.sin(t * Math.PI * 2),
        pitch: overhead ? 1.55 : pitch,
        mode: "population",
        share,
      });
      const values = populationSplit(share);
      const westPos = proj(-3.1, 3.35, 0);
      const eastPos = proj(3.1, 3.55, 0);
      const westBase = proj(-3.1, -0.35, 2.2);
      const eastBase = proj(3.1, -0.35, 2.2);
      label(ctx, fmt(values[0]), westPos[0], westPos[1], w < 500 ? 19 : 25, mint);
      label(ctx, fmt(values[1]), eastPos[0], eastPos[1], w < 500 ? 19 : 25, gold);
      label(ctx, "West seat", westBase[0], westBase[1], 14, ink);
      label(ctx, "East seat", eastBase[0], eastBase[1], 14, ink);
      const bx = 3.1 * (1 - 2 * share);
      const by = 2.75 + Math.sin(share * Math.PI) * 1.45 + 0.72;
      tag(ctx, "+30,000 village", proj(bx, by, 0), ink, w, 28);
      const bothOk = withinTolerance(values[0]) && withinTolerance(values[1]);
      label(
        ctx,
        share > 0 && share < 1
          ? "Reassigning one whole village"
          : option || bothOk
            ? "Both seats meet the 2,00,000 target"
            : "Both seats are 15% off target",
        w / 2,
        h - 24,
        w < 480 ? 12 : 14,
        option || bothOk ? mint : red,
      );
      return;
    }

    // Chapters 5 & 6: Real Himachal Pradesh GIS in sunlit 3D Himalayan relief (2D fallback otherwise)
    if (act === 4 || act === 5) {
      if (!gl) return himachal(ctx, w, h, hp, district, act === 5 ? seat : null, t, hits);
      const activeSeat = act === 5 ? seat : null;
      const projGeo = gl.render({
        w,
        h,
        yaw: overhead ? 0 : yaw + 0.03 * Math.sin(t * Math.PI * 2),
        pitch: overhead ? 1.55 : pitch,
        mode: "himachal",
        hp,
        district,
        seat: activeSeat,
        pcColors: colors,
      });
      const focus = activeSeat || district;
      const regions = activeSeat ? hp.assembly : hp.districts;
      const selected = (r) => (activeSeat ? r.pc_id === activeSeat.id : r.code === district.id);
      regions.forEach((r) => {
        const lift = selected(r) ? 1.55 : 0.9;
        for (const ring of r.rings) {
          const shape = new Path2D();
          ring.forEach((pt, k) => {
            const [px, py] = projGeo(pt, lift);
            if (k) shape.lineTo(px, py);
            else shape.moveTo(px, py);
          });
          shape.closePath();
          hits.push({ shape, id: activeSeat ? r.pc_id : r.code });
        }
      });
      const targetRegion = activeSeat || regions.find((r) => selected(r)) || regions[0];
      const center = projGeo(targetRegion.centroid, 1.85);
      tag(ctx, focus.name, center, ink, w, center[1] < 105 ? -44 : 42);
      label(
        ctx,
        activeSeat ? "36 Assembly seats  →  7 Lok Sabha seats" : "12 districts  ·  1 smaller remote seat",
        w / 2,
        h - 24,
        w < 480 ? 12 : 15,
        mint,
      );
      return;
    }

    // Chapter 8: Results across all 36 States & UTs in 3D architectural columns (2D fallback otherwise)
    if (act === 7) {
      if (!gl) return results(ctx, w, h, region, t);
      const proj = gl.render({
        w,
        h,
        yaw: overhead ? 0 : yaw + 0.035 * Math.sin(t * Math.PI * 2),
        pitch: overhead ? 1.55 : pitch,
        mode: "results",
        region,
        t,
      });
      label(ctx, region.name, w / 2, 46, w < 500 ? 17 : 22, ink, "center", w - 28);
      const colPalette = ["#acc0dc", mint, gold];
      const colLabels = ["Base", "2011", "2026"];
      (proj.columns || []).forEach((col) => {
        const topPt = proj(col.x, col.y + 0.36, col.z);
        const footPt = proj(col.x, 0.04, col.z + 1.15);
        label(ctx, fmt(col.val), topPt[0], topPt[1], w < 500 ? 11 : 13, colPalette[col.i]);
        label(ctx, colLabels[col.i], footPt[0], footPt[1], 10, "#cbd5e1");
      });
      const acHdr = proj(-3.4, 0.05, 2.35);
      const pcHdr = proj(3.4, 0.05, 2.65);
      label(ctx, "State Assembly", acHdr[0], acHdr[1], w < 500 ? 12 : 14, ink);
      label(ctx, "Lok Sabha", pcHdr[0], pcHdr[1], w < 500 ? 12 : 14, ink);
      label(ctx, "Baseline · 2011 equal-vote proposal · 2026 estimate", w / 2, h - 21, 11.5, "#b6c9db");
      return;
    }

    const closed = (act === 0 && option === 1) || (act === 2 && option === 0);
    const trip = t < 0.54 ? t / 0.54 : (1 - t) / 0.46;
    const east =
      act === 2 && !override
        ? 0.43 * smooth(t / 0.36) + 0.5 * smooth((t - 0.5) / 0.23) - 0.93 * smooth((t - 0.76) / 0.24)
        : smooth(trip * 1.1) * (closed ? 0.43 : 0.93);
    const progress = [smooth(trip * 1.25) * 0.92, east];
    const project = gl
      ? gl.render({
          w,
          h,
          yaw: overhead ? 0 : yaw + 0.046 * Math.sin(t * Math.PI * 2),
          pitch: overhead ? 1.55 : pitch,
          closed,
          progress,
        })
      : flatValley(ctx, w, h, closed, progress, poster);
    ctx.lineCap = "round";
    if (act === 1) {
      const path = sampleLine((z) => project(lerp(border(z, false), border(z, true), share), z, 0.11));
      ctx.lineDashOffset = -t * 142;
      stroke(ctx, path, "#331527", 5, [9, 7]);
      stroke(ctx, path, "#ff8064", 3, [9, 7]);
      ctx.lineDashOffset = 0;
    }
    const markers = sites.map(([x, z]) => project(x, z, 0.48));
    markers.forEach(([x, y], i) => {
      const crowded = i !== 1 && Math.abs(markers[1][0] - x) < 78 && Math.abs(markers[1][1] - y) < 36;
      tag(
        ctx,
        ["Rampur", "Mandi", "Devpur"][i],
        [x, y],
        i === 1 ? gold : ink,
        w,
        crowded ? -36 : w < 500 ? 33 : 48,
      );
    });
    if (closed) tag(ctx, "Closed", project(1.1, 0, 0.23), red, w, -40);
    const hearingVis = hearingVisualFromState(hearingState, report, option === 3);
    if (act === 6 && (option === 0 || option === 3)) {
      const [x, y] = project(1.1, 0, 0.54);
      const pulse = (t * 6) % 1;
      ctx.strokeStyle = gold;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 1 - pulse;
      ctx.beginPath();
      ctx.arc(x, y, 9 + pulse * 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (option === 3) {
        for (let j = 0; j < 38; j++) {
          const distance = 1 - smooth((t * 3 + j * 0.01) % 1);
          ctx.fillStyle = gold;
          ctx.fillRect(x + Math.cos(j * 2.4) * w * 0.32 * distance, y + h * 0.32 * distance, 3, 3);
        }
      }
    }
    const legend =
      act === 6
        ? hearingVis.verdict
        : act === 1
          ? option
            ? "Both villages together"
            : "Villages split by the boundary"
          : closed
            ? "1 of 2 routes open"
            : "2 villages  ·  1 shared market";
    label(
      ctx,
      legend,
      w / 2,
      h - 23,
      w < 500 ? 12 : 14,
      act === 6 ? hearingVis.color : (act === 1 && !option) || closed ? red : mint,
    );
  }

  return {
    id: "delimitation",
    responsive: true,
    preview: 0.33,
    onSeek() {
      if ([1, 2, 3].includes(act)) override = false;
    },
    title: "From a village bridge to a Lok Sabha seat",
    subtitle: "Illustrative valley · real Himachal Pradesh and all-India research data",
    links: [
      { label: "Go deeper ↓", url: "#go-deeper" },
      { label: "Equal-Vote Maps", url: "/india" },
      { label: "Code ↗", url: "https://github.com/amitportal/india-open-delimitation" },
      {
        label: "Paper ↗",
        url: "https://github.com/amitportal/india-open-delimitation/blob/main/paper/amit-kumar-india-open-delimitation.pdf",
      },
      { label: "Data ↗", url: "https://doi.org/10.7910/DVN/2ONWIA" },
    ],
    acts: CHAPTERS,
    render,
    buildSandbox,
    onAct,
    unmount() {
      if (hearingDebounce) clearTimeout(hearingDebounce);
      if (hearingAbort) hearingAbort.abort();
      api.wrap.onclick = null;
      api.wrap.classList.remove("cl-pick-region");
      canvas.onpointerdown = canvas.onpointermove = canvas.onlostpointercapture = null;
      canvas.remove();
      cameraButton.remove();
      hint.remove();
      drag = null;
      overhead = false;
    },
  };
}
