/* India Open Delimitation — Enacted 2026 Bill (+50% / 2051 Freeze) Audit & Anti-Gerrymandering Shield */

const bState = {
  view: "india", // "india" | "state"
  slug: null,
  vintage: "2026", // "2011" | "2026" | "2051"
  colorMode: "vote_worth",
  basemap: "carto_dark_all",
  stateBasemap: "google_hybrid",
  tier: "ac",
  stateColorMode: "deviation",
  compareMode: "overlay",
  summary: null,
  statesFc: null,
  indiaMap: null,
  indiaBaseLayer: null,
  indiaLayer: null,
  map: null,
  baseLayer: null,
  layers: { main: null, compare: null, highlight: null },
  stateData: {},
};

const fmt = (n) => Number(n || 0).toLocaleString("en-IN");
const fmtLakh = (n) => `${(Number(n || 0) / 100000).toFixed(2)}L`;

async function fetchJson(url) {
  const r = await fetch(url);
  if (!r.ok) return null;
  return r.json();
}

function makeBasemap(kind) {
  if (kind === "google_hybrid") {
    return L.tileLayer("https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}", { maxZoom: 19, attribution: "Google" });
  }
  if (kind === "carto_light_all") {
    return L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", { maxZoom: 19, attribution: "CARTO" });
  }
  if (kind === "osm") {
    return L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "OSM" });
  }
  return L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", { maxZoom: 19, attribution: "CARTO" });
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
  if (vintage === "2011") {
    return {
      pop: row.pop_2011,
      popPerPc: row.pop_per_pc_2011,
      worth: row.vote_worth_2011,
      gap: row.pc_malapportionment_gap_2011,
      idealPc: row.equal_vote_pc_2011,
    };
  }
  if (vintage === "2051") {
    return {
      pop: row.pop_2051_proj,
      popPerPc: row.pop_per_pc_2051,
      worth: row.vote_worth_2051,
      gap: row.pc_malapportionment_gap_2051,
      idealPc: Math.round(row.pop_2051_proj / 1000000),
    };
  }
  return {
    pop: row.pop_2026,
    popPerPc: row.pop_per_pc_2026,
    worth: row.vote_worth_2026,
    gap: row.pc_malapportionment_gap_2026,
    idealPc: row.equal_vote_pc_2026,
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
  sel.innerHTML = `<option value="__india__">🇮🇳 All-India 2026 Bill Malapportionment Audit (36 States &amp; UTs)</option>`;
  const grp = document.createElement("optgroup");
  grp.label = "All 36 States & UTs (Enacted +50% Quotas · Anti-Gerrymandering Redraw)";
  for (const r of bState.summary.states) {
    const opt = document.createElement("option");
    opt.value = r.slug;
    const acTxt = r.has_legislative_assembly ? `${r.bill2026_ac_seats} ACs` : `${r.bill2026_mapped_ac_units} UT divs`;
    opt.textContent = `${r.name} (${r.bill2026_pc_seats} PCs · ${acTxt} · Vote Worth ${r.vote_worth_2026.toFixed(2)}×)`;
    grp.appendChild(opt);
  }
  sel.appendChild(grp);
  sel.value = bState.view === "state" && bState.slug ? bState.slug : "__india__";
}

function renderIndiaKpis() {
  const s = bState.summary;
  if (!s) return;
  document.getElementById("bKpiPc").textContent = `${fmt(s.current_total_pc)} → ${fmt(s.bill2026_total_pc)}`;
  document.getElementById("bKpiAc").textContent = `${fmt(s.current_total_ac)} → ${fmt(s.bill2026_total_ac_elected)}`;
  document.getElementById("bKpiSolved").textContent = `${s.solved_count} / ${s.total_states_uts} States`;
  document.getElementById("bKpiAdjSc").textContent = `${s.total_pc_adjacent_sc_pairs} Adj. SC PCs`;

  const bihar = s.states.find((r) => r.slug === "bihar");
  const kerala = s.states.find((r) => r.slug === "kerala");
  const v = bState.vintage;
  if (bihar && kerala) {
    const bf = getVintageFields(bihar, v);
    const kf = getVintageFields(kerala, v);
    const ratio = (kf.popPerPc / bf.popPerPc).toFixed(2);
    document.getElementById("bKpiRatioLbl").textContent = `Major-State Vote Worth Gap (${v})`;
    document.getElementById("bKpiGap").textContent = `1 Bihar = ${ratio} Kerala`;
    document.getElementById("bKpiGapNote").textContent = `Bihar ${fmtLakh(bf.popPerPc)}/MP vs. Kerala ${fmtLakh(kf.popPerPc)}/MP`;
  }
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
      else fill = gapColor(p.bill2026_pc_seats - vf.idealPc);
      return { color: "#0f172a", weight: 1.2, fillColor: fill, fillOpacity: 0.72 };
    },
    onEachFeature: (feat, layer) => {
      const p = feat.properties;
      const vf = getVintageFields(p, bState.vintage);
      const acLbl = p.has_legislative_assembly ? `${p.current_ac_seats} → ${p.bill2026_ac_seats}` : `0 (UT)`;
      layer.bindTooltip(
        `<strong>${p.name}</strong><br>` +
          `2026 Bill PCs: <b>${p.current_pc_seats} → ${p.bill2026_pc_seats}</b> | ACs: <b>${acLbl}</b><br>` +
          `${bState.vintage} Pop/MP: <b>${fmtLakh(vf.popPerPc)}</b> | Vote Worth: <b>${vf.worth.toFixed(2)}×</b><br>` +
          `Fair-824 Gap: <b>${vf.gap >= 0 ? "+" : ""}${vf.gap} PCs</b><br>` +
          `<em>Click to open anti-gerrymandering map</em>`,
        { sticky: true }
      );
      layer.on("click", () => navigateTo(`/bill-2026/state/${p.slug}`));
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
    return fb.pop - fa.pop;
  });

  tbody.innerHTML = rows
    .map((r) => {
      const f = getVintageFields(r, bState.vintage);
      const acCell = r.has_legislative_assembly ? `${r.current_ac_seats}→<strong>${r.bill2026_ac_seats}</strong>` : `<span class="muted">UT (0)</span>`;
      const gapTxt = `${f.gap >= 0 ? "+" : ""}${f.gap}`;
      const gapColorStyle = f.gap < 0 ? "color:#fca5a5;font-weight:700;" : f.gap > 0 ? "color:#86efac;font-weight:700;" : "";
      return `<tr class="clickable-row" data-slug="${r.slug}">
        <td><strong>${r.name}</strong></td>
        <td>${r.current_pc_seats}→<strong>${r.bill2026_pc_seats}</strong></td>
        <td>${acCell}</td>
        <td>${fmtLakh(f.popPerPc)}</td>
        <td>${worthPillHtml(f.worth)}</td>
        <td style="${gapColorStyle}">${gapTxt}</td>
      </tr>`;
    })
    .join("");

  tbody.querySelectorAll("tr[data-slug]").forEach((tr) => {
    tr.addEventListener("click", () => navigateTo(`/bill-2026/state/${tr.dataset.slug}`));
  });
}

function downloadBillAuditCsv() {
  if (!bState.summary) return;
  const cols = [
    "slug", "name", "pop_2011", "pop_2026", "pop_2051_proj",
    "current_pc_seats", "bill2026_pc_seats", "equal_vote_pc_2011",
    "current_ac_seats", "bill2026_ac_seats", "equal_vote_ac_2011",
    "pop_per_pc_2011", "pop_per_pc_2026", "pop_per_pc_2051",
    "vote_worth_2011", "vote_worth_2026", "vote_worth_2051",
    "vote_worth_vs_kerala_2026", "pc_malapportionment_gap_2011", "pc_malapportionment_gap_2026", "pc_malapportionment_gap_2051",
    "max_ac_dev_pct", "max_pc_dev_pct", "pc_adjacent_sc_pairs",
  ];
  const lines = [cols.join(",")];
  for (const r of bState.summary.states) {
    lines.push(cols.map((c) => JSON.stringify(r[c] ?? "")).join(","));
  }
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "india_bill2026_malapportionment_36_states.csv";
  a.click();
}

async function openStateView(slug) {
  bState.view = "state";
  bState.slug = slug;
  document.getElementById("billIndiaView").classList.add("hidden");
  document.getElementById("billStateView").classList.remove("hidden");
  document.getElementById("btnBillAllIndia").classList.remove("active");
  const sel = document.getElementById("billStateSelect");
  if (sel) sel.value = slug;

  const meta = bState.summary.states.find((s) => s.slug === slug);
  document.getElementById("billCrumbState").textContent = meta ? meta.name : slug;
  document.getElementById("billUrlChip").textContent = `/bill-2026/state/${slug}`;
  document.getElementById("billCompareIdealLink").href = `/state/${slug}`;

  const [report, ac, pc, dist, curAc, curPc] = await Promise.all([
    fetchJson(`/data/bill2026/${slug}/report.json`),
    fetchJson(`/data/bill2026/${slug}/assembly.geojson`),
    fetchJson(`/data/bill2026/${slug}/parliament.geojson`),
    fetchJson(`/data/bill2026/${slug}/districts.geojson`),
    fetchJson(`/data/${slug}/current_assembly.geojson`),
    fetchJson(`/data/${slug}/current_parliament.geojson`),
  ]);
  bState.stateData = { report, ac, pc, dist, curAc, curPc, meta };

  if (meta && report) {
    const kerala = bState.summary.states.find((s) => s.slug === "kerala");
    const gapTxt = meta.pc_malapportionment_gap_2026 < 0
      ? `denied ${Math.abs(meta.pc_malapportionment_gap_2026)} Lok Sabha seats relative to its fair share of an 824-seat house`
      : meta.pc_malapportionment_gap_2026 > 0
      ? `allocated +${meta.pc_malapportionment_gap_2026} surplus Lok Sabha seats above its fair share of an 824-seat house`
      : `near its exact proportional share of an 824-seat house`;
    document.getElementById("stateInjusticeBar").innerHTML =
      `<strong>Inter-State Audit for ${meta.name}:</strong> Under the enacted Dec 2026 Bill (<code>Current + 50%</code>, frozen on 1971 ratios until 2051), ` +
      `${meta.name} gets <strong>${meta.bill2026_pc_seats} PCs</strong> (vs. <strong>${meta.equal_vote_pc_2011} PCs</strong> under our 2011 Equal-Vote benchmark and ` +
      `<strong>${meta.equal_vote_pc_2026} PCs</strong> at 2026 population). It is ${gapTxt}. Each ${meta.name} resident's parliamentary ballot carries ` +
      `<strong>${meta.vote_worth_2026.toFixed(2)}×</strong> the national mean weight (<strong>${meta.vote_worth_vs_kerala_2026.toFixed(2)}×</strong> of a Kerala voter in 2026` +
      `${kerala ? `: ${fmtLakh(meta.pop_per_pc_2026)}/MP vs. ${fmtLakh(kerala.pop_per_pc_2026)}/MP` : ""}). ` +
      `<em>The deterministic map below prevents backroom intra-state gerrymandering strictly within this enacted seat count.</em>`;

    document.getElementById("bsKpiPop").textContent = fmt(report.population);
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
    document.getElementById("bsKpiWorth").textContent = `${meta.vote_worth_2026.toFixed(2)}× (2026)`;
    document.getElementById("bsKpiWorthNote").textContent = `2011: ${meta.vote_worth_2011.toFixed(2)}× · 2051: ${meta.vote_worth_2051.toFixed(2)}×`;
  }

  renderStateMap(true);
  renderSeatList();
}

function activeStateFc() {
  if (bState.tier === "pc") return bState.stateData.pc;
  if (bState.tier === "dist") return bState.stateData.dist;
  return bState.stateData.ac;
}

function inspectFeature(feat, layer) {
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
      layer.on("click", () => inspectFeature(feat, layer));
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
  const sel = document.getElementById("billStateSelect");
  if (sel) sel.value = "__india__";
  renderIndiaKpis();
  renderIndiaMap();
  renderIndiaTable();
  setTimeout(() => bState.indiaMap && bState.indiaMap.invalidateSize(), 60);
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
  document.getElementById("btnBillAllIndia").addEventListener("click", () => navigateTo("/bill-2026"));
  document.getElementById("brandBillHome").addEventListener("click", (e) => {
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
  document.getElementById("billVintageBtns").querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("billVintageBtns").querySelectorAll("button").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      bState.vintage = btn.dataset.vintage;
      renderIndiaKpis();
      renderIndiaMap();
      renderIndiaTable();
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
  document.getElementById("btnDlBillCsv").addEventListener("click", downloadBillAuditCsv);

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
  navigateTo(window.location.pathname, false);
}

document.addEventListener("DOMContentLoaded", init);
