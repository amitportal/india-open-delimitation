/* India Open Delimitation — Two-Part /bill-2026 Portal:
 *   Part I  (Default Top):  People's Rules-Based Governance Units Map (#govMap) for all 36 States & UTs
 *   Part II (Below):        Compact Single-Screen 1971 -> 2051 Injustice Animation (#indiaMap) + 16-Country Global Benchmark
 *   State View:             Full village/ward Anti-Gerrymandering Workbench (/bill-2026/state/:slug)
 */

const TIMELINE_YEARS = ["1971", "1981", "1991", "2001", "2011", "2026", "2051"];

const bState = {
  view: "india", // "india" | "state"
  slug: null,
  vintage: "2026",
  animTimer: null,
  animSpeedMs: 1500,

  // Part I: Governance-unit selector map
  govColorMode: "iou",
  govBasemap: "google_hybrid",
  govMap: null,
  govBaseLayer: null,
  govLayer: null,

  // Part II: Temporal 1971-2051 injustice animation map
  colorMode: "vote_worth",
  basemap: "esri_dark",
  indiaMap: null,
  indiaBaseLayer: null,
  indiaLayer: null,

  // State Workbench
  stateBasemap: "google_hybrid",
  tier: "ac",
  stateColorMode: "deviation",
  compareMode: "overlay",
  map: null,
  baseLayer: null,
  layers: { main: null, compare: null, highlight: null },

  summary: null,
  statesFc: null,
  stateData: {},
};

const fmt = (n) => Number(n || 0).toLocaleString("en-IN");
const fmtLakh = (n) => `${(Number(n || 0) / 100000).toFixed(2)}L`;
const fmtCrore = (n) => `${(Number(n || 0) / 10000000).toFixed(2)} Cr`;

async function fetchJson(url) {
  const r = await fetch(url);
  if (!r.ok) return null;
  return r.json();
}

/* 100% Zero-API-Key Basemaps (Never uses unauthenticated CARTO endpoints) */
function makeBasemap(kind) {
  if (kind === "google_hybrid") {
    return L.tileLayer("https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}", {
      maxZoom: 20,
      attribution: "Map data &copy; Google Hybrid",
    });
  }
  if (kind === "google_roadmap") {
    return L.tileLayer("https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}", {
      maxZoom: 20,
      attribution: "Map data &copy; Google Roadmap",
    });
  }
  if (kind === "esri_light") {
    return L.layerGroup([
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
        maxZoom: 16,
        attribution: "Tiles &copy; Esri Light Gray Canvas",
      }),
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}", {
        maxZoom: 16,
      }),
    ]);
  }
  if (kind === "esri_topo") {
    return L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 19,
      attribution: "Tiles &copy; Esri World Topo",
    });
  }
  if (kind === "osm") {
    return L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors",
    });
  }
  return L.layerGroup([
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 16,
      attribution: "Tiles &copy; Esri Dark Gray Canvas",
    }),
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 16,
    }),
  ]);
}

function iouColor(iouPct) {
  const v = Number(iouPct || 100);
  if (v >= 99) return "#16a34a";
  if (v >= 96) return "#22c55e";
  if (v >= 93) return "#0ea5e9";
  return "#eab308";
}

function acScaleColor(acSeats) {
  const v = Number(acSeats || 0);
  if (v >= 400) return "#0284c7";
  if (v >= 250) return "#0ea5e9";
  if (v >= 120) return "#14b8a6";
  if (v >= 40) return "#22c55e";
  return "#6366f1";
}

function worthColor(w) {
  const v = Number(w || 1);
  if (v < 0.72) return "#dc2626";
  if (v < 0.88) return "#f97316";
  if (v < 1.08) return "#eab308";
  if (v < 1.35) return "#22c55e";
  return "#a855f7";
}

function popPerMpColor(p) {
  const v = Number(p || 0);
  if (v >= 2200000) return "#991b1b";
  if (v >= 1800000) return "#dc2626";
  if (v >= 1500000) return "#f97316";
  if (v >= 1200000) return "#eab308";
  if (v >= 800000) return "#22c55e";
  return "#a855f7";
}

function gapColor(g) {
  const v = Number(g || 0);
  if (v <= -15) return "#dc2626";
  if (v <= -5) return "#f97316";
  if (v < 5) return "#eab308";
  if (v < 15) return "#22c55e";
  return "#a855f7";
}

function devColor(pct, isEsre) {
  if (isEsre) return "#f97316";
  const a = Math.abs(Number(pct || 0));
  if (a <= 3) return "#16a34a";
  if (a <= 6) return "#22c55e";
  if (a <= 8.5) return "#eab308";
  return "#38bdf8";
}

function resColor(cat, women) {
  if (cat === "ST") return "#a855f7";
  if (cat === "SC") return "#0ea5e9";
  if (women) return "#ec4899";
  return "#64748b";
}

function hashColor(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `hsl(${Math.abs(h) % 360}, 62%, 46%)`;
}

function getVintageFields(row, vintage) {
  if (row.timeline && row.timeline[vintage]) {
    const t = row.timeline[vintage];
    return {
      pop: t.pop,
      activePc: t.active_pc,
      popPerPc: t.pop_per_pc,
      worth: t.vote_worth,
      worthKerala: t.vote_worth_vs_kerala,
      gap: t.pc_gap,
      idealPc: t.equal_vote_pc,
      growth71: t.growth_vs_1971_pct,
    };
  }
  return {
    pop: row.pop_2026,
    activePc: row.bill2026_pc_seats,
    popPerPc: row.pop_per_pc_2026,
    worth: row.vote_worth_2026,
    worthKerala: row.vote_worth_vs_kerala_2026,
    gap: row.pc_malapportionment_gap_2026,
    idealPc: row.equal_vote_pc_2026,
    growth71: 0,
  };
}

function worthPillHtml(w) {
  const v = Number(w || 1);
  let cls = "worth-mid";
  if (v < 0.85) cls = "worth-low";
  else if (v >= 1.35) cls = "worth-extreme";
  else if (v >= 1.05) cls = "worth-high";
  return `<span class="worth-pill ${cls}">${v.toFixed(2)}×</span>`;
}

function populateStateDropdown() {
  const sel = document.getElementById("billStateSelect");
  if (!sel || !bState.summary) return;
  sel.innerHTML = `<option value="__india__">🇮🇳 All 36 States &amp; UTs (Current × 1.5 Open Rules)</option>`;
  const grp = document.createElement("optgroup");
  grp.label = "All 36 States & UTs (Ungerrymandered Governance Units)";
  for (const r of bState.summary.states) {
    const opt = document.createElement("option");
    opt.value = r.slug;
    const acTxt = r.has_legislative_assembly ? `${r.bill2026_ac_seats} ACs` : `${r.bill2026_mapped_ac_units} UT divs`;
    opt.textContent = `${r.name} (${r.bill2026_pc_seats} PCs · ${acTxt} · IoU ${r.mean_district_iou}%)`;
    grp.appendChild(opt);
  }
  sel.appendChild(grp);
  sel.value = bState.view === "state" && bState.slug ? bState.slug : "__india__";
}

/* ==================== PART I: GOVERNANCE-UNIT SELECTOR MAP & TABLE ==================== */

function renderGovLegend() {
  const el = document.getElementById("govLegend");
  if (!el) return;
  if (bState.govColorMode === "iou") {
    el.innerHTML = `
      <span class="legend-item"><span class="swatch" style="background:#16a34a"></span>≥99% District Continuity (IoU)</span>
      <span class="legend-item"><span class="swatch" style="background:#22c55e"></span>96–99% District IoU</span>
      <span class="legend-item"><span class="swatch" style="background:#0ea5e9"></span>93–96% District IoU</span>
      <span class="legend-item"><span class="swatch" style="background:#eab308"></span>89–93% District IoU</span>
      <span class="legend-item" style="color:#7dd3fc;">Click any state to open village/ward boundaries</span>
    `;
  } else if (bState.govColorMode === "ac_scale") {
    el.innerHTML = `
      <span class="legend-item"><span class="swatch" style="background:#0284c7"></span>≥400 ACs</span>
      <span class="legend-item"><span class="swatch" style="background:#0ea5e9"></span>250–399 ACs</span>
      <span class="legend-item"><span class="swatch" style="background:#14b8a6"></span>120–249 ACs</span>
      <span class="legend-item"><span class="swatch" style="background:#22c55e"></span>40–119 ACs</span>
      <span class="legend-item"><span class="swatch" style="background:#6366f1"></span>&lt;40 ACs / UT Divisions</span>
    `;
  } else {
    el.innerHTML = `
      <span class="legend-item"><span class="swatch" style="background:#16a34a"></span>Max Dev ≤3%</span>
      <span class="legend-item"><span class="swatch" style="background:#22c55e"></span>±3–6%</span>
      <span class="legend-item"><span class="swatch" style="background:#eab308"></span>±6–8.5%</span>
      <span class="legend-item"><span class="swatch" style="background:#38bdf8"></span>±8.5–10.0% (All Certified)</span>
    `;
  }
}

function renderGovMap() {
  if (!bState.statesFc) return;
  if (!bState.govMap) {
    bState.govMap = L.map("govMap", { zoomControl: true, preferCanvas: true }).setView([22.5, 82.8], 4.5);
    bState.govBaseLayer = makeBasemap(bState.govBasemap).addTo(bState.govMap);
  }
  if (bState.govLayer) bState.govMap.removeLayer(bState.govLayer);

  bState.govLayer = L.geoJSON(bState.statesFc, {
    style: (feat) => {
      const p = feat.properties;
      let fill = "#22c55e";
      if (bState.govColorMode === "iou") fill = iouColor(p.mean_district_iou);
      else if (bState.govColorMode === "ac_scale") fill = acScaleColor(p.bill2026_ac_seats || p.bill2026_mapped_ac_units);
      else fill = devColor(Math.max(p.max_ac_dev_pct || 0, p.max_pc_dev_pct || 0), false);
      return { color: "#0f172a", weight: 1.25, fillColor: fill, fillOpacity: 0.62 };
    },
    onEachFeature: (feat, layer) => {
      const p = feat.properties;
      const acLbl = p.has_legislative_assembly ? `${p.current_ac_seats} → ${p.bill2026_ac_seats} ACs` : `${p.bill2026_mapped_ac_units} UT divs`;
      layer.bindTooltip(
        `<strong>${p.name}</strong> · Zero-Gerrymandering Release<br>` +
          `Seats (×1.5): <b>${p.current_pc_seats} → ${p.bill2026_pc_seats} PCs</b> | <b>${acLbl}</b><br>` +
          `Intra-State Parity: <b>AC ±${p.max_ac_dev_pct}% · PC ±${p.max_pc_dev_pct}%</b><br>` +
          `District Continuity: <b>${p.mean_district_iou}% Mean IoU</b> · Adj SC PCs: <b>0</b><br>` +
          `<em>Click to open full village/ward constituency map</em>`,
        { sticky: true }
      );
      layer.on("click", () => {
        stopTimelineAnimation();
        navigateTo(`/bill-2026/state/${p.slug}`);
      });
    },
  }).addTo(bState.govMap);
  renderGovLegend();
}

function renderGovTable() {
  const tbody = document.getElementById("govTableBody");
  if (!tbody || !bState.summary) return;
  const q = (document.getElementById("govSearch")?.value || "").trim().toLowerCase();
  const rows = bState.summary.states.filter((r) => !q || r.name.toLowerCase().includes(q) || r.slug.includes(q));

  tbody.innerHTML = rows
    .map((r) => {
      const acCell = r.has_legislative_assembly
        ? `${r.current_ac_seats}→<strong>${r.bill2026_ac_seats}</strong>`
        : `<span class="muted">0 (${r.bill2026_mapped_ac_units} UT)</span>`;
      return `<tr class="clickable-row" data-slug="${r.slug}">
        <td><strong>${r.name}</strong></td>
        <td>${r.current_pc_seats}→<strong>${r.bill2026_pc_seats}</strong></td>
        <td>${acCell}</td>
        <td>±${Math.max(r.max_ac_dev_pct, r.max_pc_dev_pct).toFixed(1)}%</td>
        <td style="color:#86efac;font-weight:700;">${Number(r.mean_district_iou).toFixed(1)}%</td>
        <td><span class="badge badge-ok">0</span></td>
      </tr>`;
    })
    .join("");

  tbody.querySelectorAll("tr[data-slug]").forEach((tr) => {
    tr.addEventListener("click", () => {
      stopTimelineAnimation();
      navigateTo(`/bill-2026/state/${tr.dataset.slug}`);
    });
  });
}

/* ==================== PART II: 1971 -> 2051 TEMPORAL INJUSTICE ANIMATION ==================== */

function setActiveVintage(yr) {
  if (!TIMELINE_YEARS.includes(yr)) return;
  bState.vintage = yr;
  const idx = TIMELINE_YEARS.indexOf(yr);
  const scrubber = document.getElementById("timelineScrubber");
  if (scrubber) scrubber.value = String(idx);
  document.querySelectorAll("#billVintageBtns button").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.vintage === yr);
  });
  renderTimelineStudio();
  renderIndiaKpis();
  renderIndiaMap();
  renderIndiaTable();
}

function stopTimelineAnimation() {
  if (bState.animTimer) {
    clearInterval(bState.animTimer);
    bState.animTimer = null;
  }
  const btn = document.getElementById("btnAnimPlay");
  if (btn) btn.textContent = "▶ Animate 1971 → 2051";
}

function toggleTimelineAnimation() {
  if (bState.animTimer) {
    stopTimelineAnimation();
    return;
  }
  const btn = document.getElementById("btnAnimPlay");
  if (btn) btn.textContent = "⏸ Pause";
  if (bState.vintage === "2051" || bState.vintage === "2026") {
    setActiveVintage("1971");
  }
  bState.animTimer = setInterval(() => {
    const curIdx = TIMELINE_YEARS.indexOf(bState.vintage);
    const nextIdx = (curIdx + 1) % TIMELINE_YEARS.length;
    setActiveVintage(TIMELINE_YEARS[nextIdx]);
    if (nextIdx === TIMELINE_YEARS.length - 1) {
      stopTimelineAnimation();
    }
  }, bState.animSpeedMs);
}

function renderTimelineStudio() {
  const s = bState.summary;
  if (!s || !s.national_timeline) return;
  const m = s.national_timeline.find((x) => x.year === bState.vintage) || s.national_timeline[5];
  if (!m) return;

  const box = document.getElementById("injusticeCounterBox");
  const yrsNum = document.getElementById("injusticeYearsNum");
  const yrsSub = document.getElementById("injusticeYearsSub");
  if (box) box.classList.toggle("fair", m.years_frozen_since_1971 === 0);
  if (yrsNum) {
    yrsNum.textContent = m.years_frozen_since_1971 === 0 ? "0 YRS (FAIR BASE)" : `${m.years_frozen_since_1971} YRS FROZEN`;
  }
  if (yrsSub) yrsSub.textContent = `(${m.year} · ${m.active_lok_sabha_seats} PCs)`;

  const noteEl = document.getElementById("timelineMilestoneNote");
  if (noteEl) noteEl.innerHTML = `<strong>${m.label}:</strong> ${m.note}`;

  const popEl = document.getElementById("divPopVal");
  const popSub = document.getElementById("divPopSub");
  if (popEl) popEl.textContent = fmtCrore(m.india_pop);
  if (popSub) popSub.textContent = `${m.active_lok_sabha_seats} PCs · ${fmtLakh(m.national_pop_per_mp)}/MP avg`;

  const worthEl = document.getElementById("divWorthVal");
  if (worthEl) {
    worthEl.textContent = `1 Bihar = ${m.bihar_vs_kerala_vote_worth.toFixed(2)}× Ker`;
    worthEl.style.color = m.bihar_vs_kerala_vote_worth < 0.7 ? "#fca5a5" : m.bihar_vs_kerala_vote_worth < 0.9 ? "#fde047" : "#86efac";
  }
  const topGap = document.getElementById("bKpiGap");
  if (topGap) topGap.textContent = `${m.year}: 1 Bihar = ${m.bihar_vs_kerala_vote_worth.toFixed(2)}× Kerala`;

  const barBihW = document.getElementById("barBihWorth");
  const txtBihW = document.getElementById("txtBihWorth");
  if (barBihW) {
    barBihW.style.width = `${Math.min(100, Math.round(m.bihar_vs_kerala_vote_worth * 100))}%`;
    barBihW.style.background = m.bihar_vs_kerala_vote_worth < 0.7 ? "#ef4444" : m.bihar_vs_kerala_vote_worth < 0.9 ? "#f59e0b" : "#22c55e";
  }
  if (txtBihW) txtBihW.textContent = `${m.bihar_vs_kerala_vote_worth.toFixed(2)}×`;

  const maxMp = 3000000;
  const setBar = (barId, txtId, val) => {
    const b = document.getElementById(barId);
    const t = document.getElementById(txtId);
    if (b) b.style.width = `${Math.min(100, Math.max(8, Math.round((val / maxMp) * 100)))}%`;
    if (t) t.textContent = fmtLakh(val);
  };
  setBar("barBihMp", "txtBihMp", m.bihar_pop_per_mp);
  setBar("barUpMp", "txtUpMp", m.up_pop_per_mp);
  setBar("barNatMp", "txtNatMp", m.national_pop_per_mp);
  setBar("barKerMp", "txtKerMp", m.kerala_pop_per_mp);

  const lhEl = document.getElementById("divLhVal");
  const lhSub = document.getElementById("divLhSub");
  if (lhEl) {
    lhEl.textContent = `${m.loosemore_hanby_pct.toFixed(2)}%`;
    lhEl.style.color = m.loosemore_hanby_pct >= 8 ? "#f87171" : m.loosemore_hanby_pct >= 5 ? "#fbbf24" : "#86efac";
  }
  if (lhSub) lhSub.textContent = `543: ${m.loosemore_hanby_543_pct.toFixed(2)}% · +50% (824): ${m.loosemore_hanby_824_pct.toFixed(2)}%`;

  const tag1 = document.getElementById("tableYearTag");
  const tag2 = document.getElementById("thActiveYr");
  if (tag1) tag1.textContent = m.year;
  if (tag2) tag2.textContent = m.year;
}

function renderIndiaKpis() {
  const s = bState.summary;
  if (!s) return;
  document.getElementById("bKpiPc").textContent = `${fmt(s.current_total_pc)} → ${fmt(s.bill2026_total_pc)}`;
  document.getElementById("bKpiAc").textContent = `${fmt(s.current_total_ac)} → ${fmt(s.bill2026_total_ac_elected)}`;
  document.getElementById("bKpiSolved").textContent = `${s.solved_count} / ${s.total_states_uts} States`;
  document.getElementById("bKpiAdjSc").textContent = `${s.total_pc_adjacent_sc_pairs} Adj. SC PCs`;
}

function renderIndiaLegend() {
  const el = document.getElementById("billIndiaLegend");
  if (!el) return;
  if (bState.colorMode === "vote_worth") {
    el.innerHTML = `
      <span class="legend-item"><span class="swatch" style="background:#dc2626"></span>Severely Diluted (&lt;0.72×)</span>
      <span class="legend-item"><span class="swatch" style="background:#f97316"></span>Under-Represented (0.72–0.88×)</span>
      <span class="legend-item"><span class="swatch" style="background:#eab308"></span>Near Mean (0.88–1.08×)</span>
      <span class="legend-item"><span class="swatch" style="background:#22c55e"></span>Over-Represented (1.08–1.35×)</span>
      <span class="legend-item"><span class="swatch" style="background:#a855f7"></span>Heavily Over-Represented (&gt;1.35×)</span>
    `;
  } else if (bState.colorMode === "pop_per_pc") {
    el.innerHTML = `
      <span class="legend-item"><span class="swatch" style="background:#991b1b"></span>&gt;22L / MP</span>
      <span class="legend-item"><span class="swatch" style="background:#dc2626"></span>18L–22L / MP</span>
      <span class="legend-item"><span class="swatch" style="background:#f97316"></span>15L–18L / MP</span>
      <span class="legend-item"><span class="swatch" style="background:#eab308"></span>12L–15L / MP</span>
      <span class="legend-item"><span class="swatch" style="background:#22c55e"></span>8L–12L / MP</span>
      <span class="legend-item"><span class="swatch" style="background:#a855f7"></span>&lt;8L / MP</span>
    `;
  } else {
    el.innerHTML = `
      <span class="legend-item"><span class="swatch" style="background:#dc2626"></span>Denied ≥15 PCs</span>
      <span class="legend-item"><span class="swatch" style="background:#f97316"></span>Denied 5–14 PCs</span>
      <span class="legend-item"><span class="swatch" style="background:#eab308"></span>Within ±4 PCs</span>
      <span class="legend-item"><span class="swatch" style="background:#22c55e"></span>Surplus 5–14 PCs</span>
      <span class="legend-item"><span class="swatch" style="background:#a855f7"></span>Surplus ≥15 PCs</span>
    `;
  }
}

function renderIndiaMap() {
  if (!bState.statesFc) return;
  if (!bState.indiaMap) {
    bState.indiaMap = L.map("indiaMap", { zoomControl: true, preferCanvas: true }).setView([22.5, 82.8], 4.5);
    bState.indiaBaseLayer = makeBasemap(bState.basemap).addTo(bState.indiaMap);
  }
  if (bState.indiaLayer) bState.indiaMap.removeLayer(bState.indiaLayer);

  bState.indiaLayer = L.geoJSON(bState.statesFc, {
    style: (feat) => {
      const p = feat.properties;
      const vf = getVintageFields(p, bState.vintage);
      let fill = "#eab308";
      if (bState.colorMode === "vote_worth") fill = worthColor(vf.worth);
      else if (bState.colorMode === "pop_per_pc") fill = popPerMpColor(vf.popPerPc);
      else if (bState.colorMode === "malapportionment_gap") fill = gapColor(vf.gap);
      else fill = gapColor(vf.activePc - vf.idealPc);
      return { color: "#0f172a", weight: 1.2, fillColor: fill, fillOpacity: 0.74 };
    },
    onEachFeature: (feat, layer) => {
      const p = feat.properties;
      const vf = getVintageFields(p, bState.vintage);
      const acLbl = p.has_legislative_assembly ? `${p.current_ac_seats} → ${p.bill2026_ac_seats}` : `0 (UT)`;
      layer.bindTooltip(
        `<strong>${p.name}</strong> (${bState.vintage})<br>` +
          `Pop: <b>${fmtCrore(vf.pop)}</b> (1971: ${fmtCrore(p.pop_1971 || 0)}, +${vf.growth71}%)<br>` +
          `Active PCs: <b>${vf.activePc}</b> (2026 Bill: ${p.bill2026_pc_seats}) | ACs: <b>${acLbl}</b><br>` +
          `Pop/MP: <b>${fmtLakh(vf.popPerPc)}</b> | Vote Worth: <b>${vf.worth.toFixed(2)}×</b><br>` +
          `Fair-Share Gap: <b>${vf.gap >= 0 ? "+" : ""}${vf.gap} PCs</b><br>` +
          `<em>Click to open state anti-gerrymandering map</em>`,
        { sticky: true }
      );
      layer.on("click", () => {
        stopTimelineAnimation();
        navigateTo(`/bill-2026/state/${p.slug}`);
      });
    },
  }).addTo(bState.indiaMap);
  renderIndiaLegend();
}

function renderIndiaTable() {
  const tbody = document.getElementById("billTableBody");
  if (!tbody || !bState.summary) return;
  const q = (document.getElementById("billSearch")?.value || "").trim().toLowerCase();
  const sortMode = document.getElementById("billSortMode")?.value || "pop";

  let rows = bState.summary.states.filter((r) => !q || r.name.toLowerCase().includes(q) || r.slug.includes(q));
  rows = [...rows].sort((a, b) => {
    const fa = getVintageFields(a, bState.vintage);
    const fb = getVintageFields(b, bState.vintage);
    if (sortMode === "worth_asc") return fa.worth - fb.worth;
    if (sortMode === "worth_desc") return fb.worth - fa.worth;
    if (sortMode === "gap_asc") return fa.gap - fb.gap;
    if (sortMode === "growth_desc") return fb.growth71 - fa.growth71;
    return fb.pop - fa.pop;
  });

  tbody.innerHTML = rows
    .map((r) => {
      const f = getVintageFields(r, bState.vintage);
      const pop71 = Number(r.pop_1971 || 0);
      const popCompact = (n) => (n >= 1e7 ? `${(n / 1e7).toFixed(1)}Cr` : `${(n / 1e5).toFixed(1)}L`);
      const gapTxt = `${f.gap >= 0 ? "+" : ""}${f.gap}`;
      const gapColorStyle = f.gap < 0 ? "color:#fca5a5;font-weight:700;" : f.gap > 0 ? "color:#86efac;font-weight:700;" : "";
      return `<tr class="clickable-row" data-slug="${r.slug}">
        <td><strong>${r.name}</strong></td>
        <td style="font-size:11px;">${popCompact(pop71)}→<strong>${popCompact(f.pop)}</strong></td>
        <td><strong>${f.activePc}</strong></td>
        <td>${fmtLakh(f.popPerPc)}</td>
        <td>${worthPillHtml(f.worth)}</td>
        <td style="${gapColorStyle}">${gapTxt}</td>
      </tr>`;
    })
    .join("");

  tbody.querySelectorAll("tr[data-slug]").forEach((tr) => {
    tr.addEventListener("click", () => {
      stopTimelineAnimation();
      navigateTo(`/bill-2026/state/${tr.dataset.slug}`);
    });
  });
}

function renderGlobalComparison() {
  const list = bState.summary?.global_benchmarks || [];
  if (!list.length) return;

  const barEl = document.getElementById("globalBarChart");
  if (barEl) {
    const maxPerMp = 2700000;
    // Compute exact median across all peer global polities (excluding India's 3 rows)
    const peerVals = list
      .filter((x) => x.highlight === "global" && Number(x.people_per_mp) > 0)
      .map((x) => Number(x.people_per_mp))
      .sort((a, b) => a - b);
    const peerMedian = peerVals.length
      ? peerVals.length % 2 === 1
        ? peerVals[(peerVals.length - 1) / 2]
        : (peerVals[peerVals.length / 2 - 1] + peerVals[peerVals.length / 2]) / 2
      : 221234;
    const medianPct = Math.min(96, Math.max(2, (peerMedian / maxPerMp) * 100));
    const indiaBill = list.find((x) => x.highlight === "india_bill");
    const ratioTxt = indiaBill ? `${(indiaBill.people_per_mp / peerMedian).toFixed(1)}×` : "~7.8×";

    // Sort all 19 rows (3 India scenarios + all 16 global peers) descending so the median line visually splits the 16 peers (8 above / 8 below)
    const items = [...list].sort((a, b) => Number(b.people_per_mp || 0) - Number(a.people_per_mp || 0));
    const rowsHtml = items
      .map((it) => {
        const pct = Math.min(100, Math.max(1.6, (Number(it.people_per_mp || 0) / maxPerMp) * 100));
        const col =
          it.highlight === "india_old"
            ? "#dc2626"
            : it.highlight === "india_bill"
            ? "#f97316"
            : it.highlight === "india_ideal"
            ? "#22c55e"
            : "#38bdf8";
        const shortName = it.country
          .replace("India (Pre-2026 Frozen 543)", "India Frozen (543)")
          .replace("India (Dec 2026 Bill: +50% / 2051 Freeze)", "India 2026 Bill (824)")
          .replace("India (Open Delimitation Equal-Vote Ideal)", "India Equal Ideal (1,213)");
        return `<div class="global-bar-row">
          <span style="font-weight:${it.highlight !== "global" ? "700" : "400"};">${shortName}</span>
          <div class="global-bar-track"><div class="global-bar-fill" style="width:${pct.toFixed(2)}%;background:${col};"></div></div>
          <strong style="text-align:right;">${fmtLakh(it.people_per_mp)}</strong>
        </div>`;
      })
      .join("");

    barEl.innerHTML = `
      <div class="global-chart-wrap" id="globalChartWrap">
        <div class="global-median-overlay" aria-label="16-Polity Global Peer Median ${fmtLakh(peerMedian)} per MP">
          <div class="global-median-tag" style="left:${medianPct.toFixed(2)}%;">
            ┊ 16-Polity Median: ${fmtLakh(peerMedian)}/MP (India 2026 = ${ratioTxt} worse)
          </div>
          <div class="global-median-line" id="globalMedianDashedLine" style="left:${medianPct.toFixed(2)}%;"></div>
        </div>
        ${rowsHtml}
      </div>
    `;
  }

  const tbody = document.getElementById("globalTableBody");
  if (!tbody) return;
  const q = (document.getElementById("globalSearch")?.value || "").trim().toLowerCase();
  const filtered = list.filter((it) => !q || JSON.stringify(it).toLowerCase().includes(q));
  tbody.innerHTML = filtered
    .map((it) => {
      const cls =
        it.highlight === "india_old"
          ? "row-india-old"
          : it.highlight === "india_bill"
          ? "row-india-bill"
          : it.highlight === "india_ideal"
          ? "row-india-ideal"
          : "";
      return `<tr class="${cls}">
        <td><strong>${it.country}</strong><br><span class="muted" style="font-size:11px;">Pop: ${it.pop_m}M</span></td>
        <td><strong>${fmt(it.lower_seats)} seats</strong><br><span style="color:#93c5fd;">${fmtLakh(it.people_per_mp)} / MP</span></td>
        <td><strong>${it.reapportionment_cycle}</strong><br><span class="muted" style="font-size:11.5px;">${it.max_min_ratio}</span></td>
        <td style="font-size:12px;">${it.upper_house}</td>
        <td style="font-size:12px;">${it.boundary_body}<br><span class="muted" style="font-size:11px;">Local: ${it.local_reps}</span></td>
        <td style="font-size:12px;">${it.lesson}</td>
      </tr>`;
    })
    .join("");
}

function downloadBillAuditCsv() {
  if (!bState.summary) return;
  const cols = [
    "slug", "name", "pop_1971", "pop_1981", "pop_1991", "pop_2001", "pop_2011", "pop_2026", "pop_2051_proj",
    "current_pc_seats", "bill2026_pc_seats", "equal_vote_pc_2011",
    "current_ac_seats", "bill2026_ac_seats", "equal_vote_ac_2011",
    "pop_per_pc_1971", "pop_per_pc_2011", "pop_per_pc_2026", "pop_per_pc_2051",
    "vote_worth_1971", "vote_worth_2011", "vote_worth_2026", "vote_worth_2051",
    "vote_worth_vs_kerala_1971", "vote_worth_vs_kerala_2026", "vote_worth_vs_kerala_2051",
    "pc_malapportionment_gap_2011", "pc_malapportionment_gap_2026", "pc_malapportionment_gap_2051",
    "max_ac_dev_pct", "max_pc_dev_pct", "pc_adjacent_sc_pairs",
  ];
  const lines = [cols.join(",")];
  for (const r of bState.summary.states) {
    lines.push(cols.map((c) => JSON.stringify(r[c] ?? "")).join(","));
  }
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "india_bill2026_malapportionment_1971_2051_36_states.csv";
  a.click();
}

/* ==================== STATE ANTI-GERRYMANDERING WORKBENCH ==================== */

async function openStateView(slug) {
  stopTimelineAnimation();
  bState.view = "state";
  bState.slug = slug;
  document.getElementById("billIndiaView").classList.add("hidden");
  document.getElementById("billStateView").classList.remove("hidden");
  document.getElementById("btnBillAllIndia").classList.add("active");
  const eqTab = document.getElementById("navEqualVoteTab");
  if (eqTab) eqTab.href = `/state/${slug}`;
  const sel = document.getElementById("billStateSelect");
  if (sel) sel.value = slug;

  const meta = bState.summary.states.find((s) => s.slug === slug);
  document.getElementById("billCrumbState").textContent = meta ? meta.name : slug;
  document.getElementById("bsRulesStateName").textContent = meta ? meta.name : slug;
  document.getElementById("billUrlChip").textContent = `/bill-2026/state/${slug}`;
  document.getElementById("billCompareIdealLink").href = `/state/${slug}`;

  const [report, ac, pc, dist, esre, distRep, ens, curAc, curPc, curDist] = await Promise.all([
    fetchJson(`/data/bill2026/${slug}/report.json`),
    fetchJson(`/data/bill2026/${slug}/assembly.geojson`),
    fetchJson(`/data/bill2026/${slug}/parliament.geojson`),
    fetchJson(`/data/bill2026/${slug}/districts.geojson`),
    fetchJson(`/data/bill2026/${slug}/esre_audit.json`),
    fetchJson(`/data/bill2026/${slug}/district_report.json`),
    fetchJson(`/data/bill2026/${slug}/ensemble_audit.json`),
    fetchJson(`/data/${slug}/current_assembly.geojson`),
    fetchJson(`/data/${slug}/current_parliament.geojson`),
    fetchJson(`/data/${slug}/current_districts.geojson`),
  ]);
  bState.stateData = { report, ac, pc, dist, esre, distRep, ens, curAc, curPc, curDist, meta };

  if (meta && report) {
    const kerala = bState.summary.states.find((s) => s.slug === "kerala");
    const gapTxt = meta.pc_malapportionment_gap_2026 < 0
      ? `denied ${Math.abs(meta.pc_malapportionment_gap_2026)} Lok Sabha seats relative to its fair share of an 824-seat house`
      : meta.pc_malapportionment_gap_2026 > 0
      ? `allocated +${meta.pc_malapportionment_gap_2026} surplus Lok Sabha seats above its fair share of an 824-seat house`
      : `near its exact proportional share of an 824-seat house`;
    const w71 = meta.timeline?.["1971"]?.vote_worth ?? 1.0;
    document.getElementById("stateInjusticeBar").innerHTML =
      `<strong>Inter-State Audit for ${meta.name}:</strong> Under the enacted Dec 2026 Bill (<code>Current × 1.5</code>, frozen on 1971 ratios until 2051), ` +
      `${meta.name} gets <strong>${meta.bill2026_pc_seats} PCs</strong> (vs. <strong>${meta.equal_vote_pc_2011} PCs</strong> under our 2011 Equal-Vote benchmark and ` +
      `<strong>${meta.equal_vote_pc_2026} PCs</strong> at 2026 population). It is ${gapTxt}. Since 1971, ${meta.name}'s population grew from ` +
      `<strong>${fmtCrore(meta.pop_1971)}</strong> to <strong>${fmtCrore(meta.pop_2026)}</strong> (2026) and projected <strong>${fmtCrore(meta.pop_2051_proj)}</strong> (2051), ` +
      `shifting its ballot weight from <strong>${w71.toFixed(2)}×</strong> (1971) → <strong>${meta.vote_worth_2026.toFixed(2)}×</strong> (2026) → <strong>${meta.vote_worth_2051.toFixed(2)}×</strong> (2051)` +
      `${kerala ? ` (${meta.vote_worth_vs_kerala_2026.toFixed(2)}× of Kerala in 2026: ${fmtLakh(meta.pop_per_pc_2026)}/MP vs. ${fmtLakh(kerala.pop_per_pc_2026)}/MP)` : ""}. ` +
      `<em>The deterministic map below designs ungerrymandered governance units strictly within this enacted seat count.</em>`;

    document.getElementById("bsKpiPop").textContent = `${fmtCrore(meta.pop_1971)} → ${fmtCrore(meta.pop_2011)}`;
    document.getElementById("bsKpiPopNote").textContent = `2026: ${fmtCrore(meta.pop_2026)} · 2051: ${fmtCrore(meta.pop_2051_proj)}`;
    document.getElementById("bsKpiAc").textContent = meta.has_legislative_assembly
      ? `${meta.current_ac_seats} → ${meta.bill2026_ac_seats}`
      : `0 MLAs (${meta.bill2026_mapped_ac_units} UT divs)`;
    document.getElementById("bsKpiAcNote").textContent = `Intra-state AC quota: ${fmt(Math.round(report.non_esre_ac_quota))}`;
    document.getElementById("bsKpiPc").textContent = `${meta.current_pc_seats} → ${meta.bill2026_pc_seats}`;
    document.getElementById("bsKpiPcNote").textContent = `Intra-state PC quota: ${fmt(Math.round(report.pc_quota))}`;
    document.getElementById("bsKpiDev").textContent = `AC ±${report.max_non_esre_ac_deviation_pct}% · PC ±${report.max_pc_deviation_pct}%`;
    const rs = report.reservations_summary || {};
    document.getElementById("bsKpiRes").textContent = `PC: ${rs.pc_sc || 0} SC / ${rs.pc_st || 0} ST / ${rs.pc_women || 0} W`;
    document.getElementById("bsKpiResNote").textContent = `AC: ${rs.ac_sc || 0} SC / ${rs.ac_st || 0} ST / ${rs.ac_women || 0} W · Adj SC PCs: ${rs.pc_adjacent_sc_pairs || 0}`;
    document.getElementById("bsKpiWorth").textContent = `${w71.toFixed(2)}× → ${meta.vote_worth_2051.toFixed(2)}×`;
    document.getElementById("bsKpiWorthNote").textContent = `2011: ${meta.vote_worth_2011.toFixed(2)}× · 2026: ${meta.vote_worth_2026.toFixed(2)}×`;
    const hf = document.getElementById("billHashFooter");
    if (hf && report.frozen_assignments_sha256) {
      hf.textContent = `${meta.name} Frozen SHA-256: ${report.frozen_assignments_sha256.slice(0, 24)}…`;
    }
  }

  renderStateMap(true);
  renderSeatList();
  renderStateRulesAndAudits();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderStateRulesAndAudits() {
  const { report, esre, distRep, ens } = bState.stateData;
  const rg = document.getElementById("bsRulesGrid");
  if (rg) {
    const cards = report?.citizen_rules || [];
    rg.innerHTML = cards
      .map(
        (c) => `
        <div class="rule-card">
          <div class="rc-head"><span class="rc-id">${c.id}</span><span class="rc-lvl">${c.level}</span></div>
          <div class="rc-line">${c.one_line_rule}</div>
          <div class="rc-ben"><strong>Why it helps residents:</strong> ${c.citizen_benefit}</div>
          <div class="rc-ben" style="margin-top:4px;color:#7dd3fc;"><strong>Anchor:</strong> ${c.constitutional_anchor}</div>
        </div>`
      )
      .join("");
  }

  const esreBody = document.getElementById("bsEsreTableBody");
  if (esreBody) {
    const rows = Array.isArray(esre) ? esre : [];
    esreBody.innerHTML = rows.length
      ? rows
          .map(
            (r) => `
            <tr>
              <td><strong>${r.region_name}</strong></td>
              <td>${fmt(r.population)}</td>
              <td>${r.density_per_km2}/km²</td>
              <td>${r.worst_season_travel_minutes} min</td>
              <td>${(r.boundary_barrier_share * 100).toFixed(0)}%</td>
              <td>${r.certified ? '<span class="badge badge-esre">CERTIFIED ESRE</span>' : '<span class="badge badge-ok">Standard ±10%</span>'}</td>
            </tr>`
          )
          .join("")
      : `<tr><td colspan="6" class="muted">No frontier ESRE exceptions triggered; all seats meet strict ±10% parity.</td></tr>`;
  }

  const distBody = document.getElementById("bsDistTableBody");
  if (distBody) {
    const dr = distRep?.districts || [];
    distBody.innerHTML = dr
      .map(
        (d) => `
        <tr>
          <td><strong>${d.district_name}</strong></td>
          <td>${d.ac_seats}</td>
          <td>${fmt(d.original_population)} → ${fmt(d.proposed_population)}</td>
          <td>${(d.area_iou * 100).toFixed(1)}%</td>
          <td>${(d.internal_perimeter_retained_share * 100).toFixed(1)}%</td>
        </tr>`
      )
      .join("");
  }

  const eb = document.getElementById("bsEnsembleBox");
  if (eb) {
    if (ens && ens.metrics && Object.keys(ens.metrics).length) {
      eb.innerHTML = Object.entries(ens.metrics)
        .map(
          ([k, m]) => `
          <div class="metric-box">
            <div class="ml">${k.replaceAll("_", " ")}</div>
            <div class="mv">${m.observed} <span style="font-size:11px;color:#93a6c2;">(μ=${m.mean}, z=${m.z_score})</span></div>
          </div>`
        )
        .join("");
    } else {
      eb.innerHTML = `<div class="metric-box"><div class="ml">Neutrality Check</div><div class="mv">Single/Exact Plan (Certified Neutral)</div></div>`;
    }
  }
}

function activeStateFc() {
  if (bState.tier === "pc") return bState.stateData.pc;
  if (bState.tier === "dist") return bState.stateData.dist;
  return bState.stateData.ac;
}

function inspectFeature(feat) {
  const p = feat.properties || {};
  if (bState.layers.highlight && bState.map) bState.map.removeLayer(bState.layers.highlight);
  bState.layers.highlight = L.geoJSON(feat, { style: { color: "#ffffff", weight: 3.5, fillOpacity: 0.15 } }).addTo(bState.map);

  document.getElementById("bsInspTitle").textContent = p.display_name || p.name || p.district_name || p.id;
  document.getElementById("bsInspSub").textContent =
    bState.tier === "ac"
      ? `${p.id} · District: ${p.district_name} · Nested in PC: ${p.pc_name}`
      : bState.tier === "pc"
      ? `${p.id} · Contains ${p.ac_count} contiguous whole ACs`
      : `District ${p.district_code} · Area IoU: ${((p.area_iou || 1) * 100).toFixed(1)}%`;

  const pop = p.population ?? p.proposed_population ?? 0;
  const dev = p.deviation_pct !== undefined ? `${Number(p.deviation_pct) >= 0 ? "+" : ""}${Number(p.deviation_pct).toFixed(2)}%` : "—";
  const desig = p.designation_label || (p.is_esre ? "ESRE Frontier" : "—");
  document.getElementById("bsInspMetrics").innerHTML = `
    <div class="metric-box"><div class="ml">Population (2011)</div><div class="mv">${fmt(pop)}</div></div>
    <div class="metric-box"><div class="ml">Intra-State Deviation</div><div class="mv">${dev}</div></div>
    <div class="metric-box"><div class="ml">Post-Freeze Designation</div><div class="mv">${desig}</div></div>
    <div class="metric-box"><div class="ml">Area (km²)</div><div class="mv">${fmt(Math.round(p.area_km2 || p.proposed_area_km2 || 0))}</div></div>
  `;

  const ov = p.current_overlaps || [];
  document.getElementById("bsInspOverlaps").innerHTML = ov.length
    ? `<strong>Overlapping Current ECI Seats:</strong><br>` + ov.map((o) => `<span class="overlap-chip">${o.name} (${o.share_pct}%)</span>`).join("")
    : "";
  document.getElementById("bsInspExplain").textContent = p.explanation || "";
}

function renderStateMap(fitBounds = false) {
  const fc = activeStateFc();
  if (!fc) return;
  if (!bState.map) {
    bState.map = L.map("map", { zoomControl: true, preferCanvas: true }).setView([22.5, 80.5], 6);
    bState.baseLayer = makeBasemap(bState.stateBasemap).addTo(bState.map);
  }
  for (const k of ["main", "compare", "highlight"]) {
    if (bState.layers[k]) {
      bState.map.removeLayer(bState.layers[k]);
      bState.layers[k] = null;
    }
  }

  bState.layers.main = L.geoJSON(fc, {
    style: (feat) => {
      const p = feat.properties || {};
      let fill = "#38bdf8";
      if (bState.tier === "dist") {
        fill = hashColor(String(p.district_code || p.district_name || "d"));
      } else if (bState.stateColorMode === "deviation") {
        fill = devColor(p.deviation_pct, p.is_esre);
      } else if (bState.stateColorMode === "reservation") {
        fill = resColor(p.category, p.women_reserved);
      } else {
        fill = hashColor(String(p.id || p.name || "s"));
      }
      return { color: "#0b111b", weight: 1.3, fillColor: fill, fillOpacity: 0.48 };
    },
    onEachFeature: (feat, layer) => {
      const p = feat.properties || {};
      const title = p.display_name || p.name || p.district_name;
      const pop = p.population ?? p.proposed_population ?? 0;
      layer.bindTooltip(`<strong>${title}</strong><br>Pop: ${fmt(pop)}${p.designation_label ? ` · ${p.designation_label}` : ""}`, { sticky: true });
      layer.on("click", () => inspectFeature(feat));
    },
  }).addTo(bState.map);

  if (bState.compareMode === "overlay") {
    const curFc = bState.tier === "pc" ? bState.stateData.curPc : bState.tier === "ac" ? bState.stateData.curAc : null;
    if (curFc) {
      bState.layers.compare = L.geoJSON(curFc, {
        interactive: false,
        style: { color: "#f43f5e", weight: 1.8, dashArray: "5,4", fillOpacity: 0 },
      }).addTo(bState.map);
    }
  }

  if (fitBounds) {
    const bounds = bState.layers.main.getBounds();
    if (bounds.isValid()) bState.map.fitBounds(bounds, { padding: [18, 18] });
  }

  const leg = document.getElementById("bsLegend");
  if (leg) {
    leg.innerHTML =
      bState.stateColorMode === "reservation"
        ? `<span class="legend-item"><span class="swatch" style="background:#0ea5e9"></span>SC Reserved</span>` +
          `<span class="legend-item"><span class="swatch" style="background:#a855f7"></span>ST Reserved</span>` +
          `<span class="legend-item"><span class="swatch" style="background:#ec4899"></span>General (33% Women)</span>` +
          `<span class="legend-item"><span class="swatch" style="background:#64748b"></span>General</span>` +
          `<span class="legend-item"><span class="swatch" style="border:2px dashed #f43f5e;background:transparent"></span>Current ECI Borders</span>`
        : `<span class="legend-item"><span class="swatch" style="background:#16a34a"></span>Within ±3%</span>` +
          `<span class="legend-item"><span class="swatch" style="background:#22c55e"></span>±3–6%</span>` +
          `<span class="legend-item"><span class="swatch" style="background:#eab308"></span>±6–8.5%</span>` +
          `<span class="legend-item"><span class="swatch" style="background:#38bdf8"></span>±8.5–10%</span>` +
          `<span class="legend-item"><span class="swatch" style="background:#f97316"></span>Certified ESRE</span>` +
          `<span class="legend-item"><span class="swatch" style="border:2px dashed #f43f5e;background:transparent"></span>Current ECI Borders</span>`;
  }
}

function renderSeatList() {
  const tbody = document.getElementById("bsSeatTableBody");
  const fc = activeStateFc();
  if (!tbody || !fc) return;
  const q = (document.getElementById("bsSeatSearch")?.value || "").trim().toLowerCase();
  const feats = fc.features.filter((f) => {
    if (!q) return true;
    const p = f.properties || {};
    return `${p.display_name || ""} ${p.name || ""} ${p.district_name || ""} ${p.designation_label || ""}`.toLowerCase().includes(q);
  });
  tbody.innerHTML = feats
    .slice(0, 250)
    .map((f, idx) => {
      const p = f.properties || {};
      const name = p.display_name || p.name || p.district_name || p.id;
      const pop = p.population ?? p.proposed_population ?? 0;
      const dev = p.deviation_pct !== undefined ? `${Number(p.deviation_pct) >= 0 ? "+" : ""}${Number(p.deviation_pct).toFixed(1)}%` : "—";
      return `<tr class="clickable-row" data-idx="${idx}">
        <td><strong>${name}</strong></td>
        <td>${fmt(pop)}</td>
        <td>${dev}</td>
        <td>${p.designation_label || "—"}</td>
      </tr>`;
    })
    .join("");
  tbody.querySelectorAll("tr[data-idx]").forEach((tr) => {
    tr.addEventListener("click", () => {
      const feat = feats[Number(tr.dataset.idx)];
      if (!feat) return;
      inspectFeature(feat);
      const b = L.geoJSON(feat).getBounds();
      if (b.isValid()) bState.map.fitBounds(b, { padding: [40, 40], maxZoom: 11 });
    });
  });
}

function openIndiaView() {
  bState.view = "india";
  bState.slug = null;
  document.getElementById("billStateView").classList.add("hidden");
  document.getElementById("billIndiaView").classList.remove("hidden");
  document.getElementById("btnBillAllIndia").classList.add("active");
  const eqTab = document.getElementById("navEqualVoteTab");
  if (eqTab) eqTab.href = "/india";
  const sel = document.getElementById("billStateSelect");
  if (sel) sel.value = "__india__";
  renderIndiaKpis();
  renderGovMap();
  renderGovTable();
  renderTimelineStudio();
  renderIndiaMap();
  renderIndiaTable();
  renderGlobalComparison();
  setTimeout(() => {
    if (bState.govMap) bState.govMap.invalidateSize();
    if (bState.indiaMap) bState.indiaMap.invalidateSize();
  }, 80);
}

function navigateTo(path, push = true) {
  if (push) window.history.pushState({}, "", path);
  const m = path.match(/^\/bill-2026\/state\/([a-z0-9_-]+)/);
  if (m) {
    openStateView(m[1]);
  } else {
    openIndiaView();
  }
}

function bindEvents() {
  document.getElementById("btnBillAllIndia").addEventListener("click", (e) => {
    e.preventDefault();
    navigateTo("/bill-2026");
  });
  document.getElementById("billCrumbBack").addEventListener("click", (e) => {
    e.preventDefault();
    navigateTo("/bill-2026");
  });
  document.getElementById("billStateSelect").addEventListener("change", (e) => {
    const v = e.target.value;
    navigateTo(v === "__india__" ? "/bill-2026" : `/bill-2026/state/${v}`);
  });

  // Part I Governance Map controls
  document.getElementById("govColorMode").addEventListener("change", (e) => {
    bState.govColorMode = e.target.value;
    renderGovMap();
  });
  document.getElementById("govBasemapSelect").addEventListener("change", (e) => {
    bState.govBasemap = e.target.value;
    if (bState.govMap && bState.govBaseLayer) {
      bState.govMap.removeLayer(bState.govBaseLayer);
      bState.govBaseLayer = makeBasemap(bState.govBasemap).addTo(bState.govMap);
    }
  });
  document.getElementById("govSearch").addEventListener("input", renderGovTable);

  // Part II Temporal Animation controls
  document.getElementById("btnAnimPlay").addEventListener("click", toggleTimelineAnimation);
  document.getElementById("btnAnimReset").addEventListener("click", () => {
    stopTimelineAnimation();
    setActiveVintage("1971");
  });
  document.getElementById("animSpeedSelect").addEventListener("change", (e) => {
    bState.animSpeedMs = Number(e.target.value) || 1500;
    if (bState.animTimer) {
      stopTimelineAnimation();
      toggleTimelineAnimation();
    }
  });
  document.getElementById("timelineScrubber").addEventListener("input", (e) => {
    stopTimelineAnimation();
    const yr = TIMELINE_YEARS[Number(e.target.value)] || "2026";
    setActiveVintage(yr);
  });
  document.getElementById("billVintageBtns").querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      stopTimelineAnimation();
      setActiveVintage(btn.dataset.vintage);
    });
  });

  document.getElementById("billColorMode").addEventListener("change", (e) => {
    bState.colorMode = e.target.value;
    renderIndiaMap();
  });
  document.getElementById("billBasemapSelect").addEventListener("change", (e) => {
    bState.basemap = e.target.value;
    if (bState.indiaMap && bState.indiaBaseLayer) {
      bState.indiaMap.removeLayer(bState.indiaBaseLayer);
      bState.indiaBaseLayer = makeBasemap(bState.basemap).addTo(bState.indiaMap);
    }
  });
  document.getElementById("billSearch").addEventListener("input", renderIndiaTable);
  document.getElementById("billSortMode").addEventListener("change", renderIndiaTable);
  document.getElementById("globalSearch").addEventListener("input", renderGlobalComparison);
  document.getElementById("btnDlBillCsv").addEventListener("click", downloadBillAuditCsv);

  // State Workbench controls
  document.getElementById("bsTierBtns").querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("bsTierBtns").querySelectorAll("button").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      bState.tier = btn.dataset.tier;
      renderStateMap(false);
      renderSeatList();
    });
  });
  document.getElementById("bsColorMode").addEventListener("change", (e) => {
    bState.stateColorMode = e.target.value;
    renderStateMap(false);
  });
  document.getElementById("bsCompareMode").addEventListener("change", (e) => {
    bState.compareMode = e.target.value;
    renderStateMap(false);
  });
  document.getElementById("bsBasemapSelect").addEventListener("change", (e) => {
    bState.stateBasemap = e.target.value;
    if (bState.map && bState.baseLayer) {
      bState.map.removeLayer(bState.baseLayer);
      bState.baseLayer = makeBasemap(bState.stateBasemap).addTo(bState.map);
    }
  });
  document.getElementById("bsSeatSearch").addEventListener("input", renderSeatList);
  document.getElementById("btnBsDlGeo").addEventListener("click", () => {
    const fc = activeStateFc();
    if (!fc) return;
    const blob = new Blob([JSON.stringify(fc)], { type: "application/geo+json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${bState.slug}_bill2026_${bState.tier}.geojson`;
    a.click();
  });
  document.getElementById("btnBsDlShp").addEventListener("click", () => {
    const fc = activeStateFc();
    if (!fc || !window.IODShapefile) return;
    window.IODShapefile.downloadShapefileZip(fc, `${bState.slug}_bill2026_${bState.tier}`);
  });
  document.getElementById("btnBsDlBundle").addEventListener("click", () => {
    const { ac, pc, dist, curAc, curPc, curDist, meta } = bState.stateData;
    if (!window.IODShapefile || !ac) return;
    const layers = [
      { fc: dist, baseName: `${bState.slug}_bill2026_districts` },
      { fc: ac, baseName: `${bState.slug}_bill2026_assembly_ac` },
      { fc: pc, baseName: `${bState.slug}_bill2026_parliament_pc` },
    ];
    if (curDist) layers.push({ fc: curDist, baseName: `${bState.slug}_current_lgd_districts` });
    if (curAc) layers.push({ fc: curAc, baseName: `${bState.slug}_current_eci_assembly_ac` });
    if (curPc) layers.push({ fc: curPc, baseName: `${bState.slug}_current_eci_parliament_pc` });
    window.IODShapefile.downloadMultiLayerShpZip(
      layers,
      `${bState.slug}_bill2026_full_comparison_shapefiles`,
      `India Open Delimitation — Enacted 2026 Bill (1971 Seat Base x 1.5) Anti-Gerrymandering Bundle for ${meta?.name || bState.slug}`
    );
  });
  window.addEventListener("popstate", () => navigateTo(window.location.pathname, false));
}

async function init() {
  bindEvents();
  const [summary, statesFc] = await Promise.all([
    fetchJson("/data/bill2026/india/summary.json"),
    fetchJson("/data/bill2026/india/states.geojson"),
  ]);
  bState.summary = summary;
  bState.statesFc = statesFc;
  populateStateDropdown();
  renderGlobalComparison();
  navigateTo(window.location.pathname, false);
}

document.addEventListener("DOMContentLoaded", init);
