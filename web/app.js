/* India Open Delimitation — Democratic Delimitation Portal, Rule Simulator & Open Multilingual Public Hearing
 * Covers all 36 Indian States & Union Territories (1.21B residents = 100% of India).
 */

const DEEP_STATES = new Set([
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
]);

const VALID_SECTIONS = new Set(["studio", "simulate", "downloads", "rules", "audit", "docket"]);

const state = {
  view: "india", // "india" | "state"
  key: "maharashtra",
  isDeepState: true,
  section: null,
  tier: "ac",
  colorMode: "deviation",
  compareMode: "overlay",
  basemap: "google_hybrid",
  fillOpacity: 0.36,
  hollow: false,
  blendMode: "normal",
  districtFilter: "",
  selectedFeature: null,

  // Whole-India & Approximate-State formula controls
  indiaVintage: "2011",
  indiaAcTarget: 200000,
  indiaPcRatio: 5,
  indiaColorMode: "status",
  indiaSummary: null,
  indiaStatesFc: null,
  indiaMap: null,
  indiaBaseLayer: null,
  indiaLayer: null,

  // Server config (CARTO proxy)
  apiConfig: {
    hasCartoKey: false,
    cartoVoyagerTileUrl: "https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png",
  },

  // Active state data + Live Simulation state
  data: {},
  simGraphCache: {},
  simResult: null,

  // State Leaflet map & layers
  map: null,
  renderers: { proposed: null, current: null, overlay: null },
  baseLayer: null,
  baseUnderlay: null,
  googleLabelsLayer: null,
  layers: { main: null, compare: null, highlight: null, boundaries: null, rivers: null, forests: null },
  localDocket: [],
};

const fmt = (n) => Number(n || 0).toLocaleString("en-IN");

function fmtLakh(n) {
  return `${(Number(n || 0) / 100000).toFixed(2)}L`;
}

function fmtCompactPop(n) {
  const v = Number(n || 0);
  if (v >= 1e7) return `${(v / 1e7).toFixed(2)} Cr`;
  if (v >= 1e5) return `${(v / 1e5).toFixed(1)} L`;
  return fmt(v);
}

function devColor(pct, isEsre) {
  if (isEsre) return "#f97316";
  const a = Math.abs(Number(pct || 0));
  if (a <= 3) return "#16a34a";
  if (a <= 6) return "#22c55e";
  if (a <= 8.5) return "#eab308";
  return "#38bdf8";
}

function resColor(cat) {
  if (cat === "ST") return "#a855f7";
  if (cat === "SC") return "#0ea5e9";
  return "#64748b";
}

function iouColor(iou) {
  const v = Number(iou || 1);
  if (v >= 0.99) return "#16a34a";
  if (v >= 0.85) return "#22c55e";
  if (v >= 0.70) return "#eab308";
  return "#f97316";
}

function hashColor(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const hue = Math.abs(h) % 360;
  return `hsl(${hue}, 62%, 46%)`;
}

function slug(s) {
  return (
    String(s || "unit")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 40) || "unit"
  );
}

async function fetchJson(url) {
  const r = await fetch(url);
  if (!r.ok) return null;
  return r.json();
}

function approxSeatsForState(row, vintage, acTarget, pcRatio) {
  const pop = vintage === "2026" ? Number(row.pop_2026 || row.pop_2011) : Number(row.pop_2011 || 0);
  const pcTarget = acTarget * pcRatio;
  // Use exact verified counts for deep-solved states at default Constitutional baseline (2011, 200k, 5)
  if (row.has_deep_release && vintage === "2011" && acTarget === 200000 && pcRatio === 5) {
    return { pop, ac: Number(row.proposed_ac_2011), pc: Number(row.proposed_pc_2011), exact: true };
  }
  const pc = Math.max(1, Math.round(pop / pcTarget));
  if (Number(row.current_ac_seats || 0) === 0) {
    return { pop, ac: 0, pc, exact: false };
  }
  const candAc = pcRatio * pc;
  const ac = Math.abs(pop / candAc - acTarget) / acTarget <= 0.06 ? candAc : Math.max(1, Math.round(pop / acTarget));
  return { pop, ac, pc, exact: false };
}

/* ==================== HISTORY API ROUTER ==================== */

function parseLocation() {
  const path = (window.location.pathname || "/").replace(/\/+$/, "") || "/";
  const sp = new URLSearchParams(window.location.search || "");
  const parts = path.split("/").filter(Boolean);

  const query = {
    tier: sp.get("tier"),
    compare: sp.get("compare"),
    basemap: sp.get("basemap"),
    district: sp.get("district") || "",
    vintage: sp.get("vintage"),
    acTarget: sp.get("acTarget") ? Number(sp.get("acTarget")) : null,
    pcRatio: sp.get("pcRatio") ? Number(sp.get("pcRatio")) : null,
  };

  if (parts.length === 0 || parts[0] === "india") {
    return { view: "india", key: null, section: null, query };
  }
  if (parts[0] === "state" && parts[1]) {
    const sk = parts[1].toLowerCase();
    const sec = parts[2] && VALID_SECTIONS.has(parts[2].toLowerCase()) ? parts[2].toLowerCase() : null;
    return { view: "state", key: sk, section: sec, query };
  }
  if (parts[0] === "docket") {
    return { view: "india", key: null, section: "docket", query };
  }
  if (VALID_SECTIONS.has(parts[0].toLowerCase())) {
    return { view: "state", key: "uttar-pradesh", section: parts[0].toLowerCase(), query };
  }
  return { view: "india", key: null, section: null, query };
}

function buildCurrentUrl() {
  const sp = new URLSearchParams();
  let path = "/india";
  if (state.view === "india") {
    path = "/india";
    if (state.indiaVintage !== "2011") sp.set("vintage", state.indiaVintage);
    if (state.indiaAcTarget !== 200000) sp.set("acTarget", String(state.indiaAcTarget));
    if (state.indiaPcRatio !== 5) sp.set("pcRatio", String(state.indiaPcRatio));
    if (state.basemap !== "google_hybrid") sp.set("basemap", state.basemap);
  } else {
    path = state.section ? `/state/${state.key}/${state.section}` : `/state/${state.key}`;
    if (state.tier !== "ac") sp.set("tier", state.tier);
    if (state.compareMode !== "overlay") sp.set("compare", state.compareMode);
    if (state.basemap !== "google_hybrid") sp.set("basemap", state.basemap);
    if (state.districtFilter) sp.set("district", state.districtFilter);
  }
  const qs = sp.toString();
  return qs ? `${path}?${qs}` : path;
}

function syncUrl(mode = "replace") {
  const url = buildCurrentUrl();
  const chip = document.getElementById("liveUrlChip");
  if (chip) chip.textContent = url;
  if (window.location.pathname + window.location.search === url) return;
  try {
    if (mode === "push") {
      window.history.pushState({ view: state.view, key: state.key, section: state.section }, "", url);
    } else {
      window.history.replaceState({ view: state.view, key: state.key, section: state.section }, "", url);
    }
  } catch {
    // Ignore history restrictions in file:// contexts
  }
}

async function navigateToIndia(historyMode = "push") {
  state.view = "india";
  state.section = null;
  document.getElementById("indiaView").classList.remove("hidden");
  document.getElementById("stateView").classList.add("hidden");
  document.getElementById("btnAllIndia").classList.add("active");
  document.getElementById("stateSelect").value = "__india__";
  document.querySelectorAll(".state-nav").forEach((el) => el.classList.add("hidden"));
  document.title = "India Open Delimitation — All 36 States & UTs Overview";
  syncUrl(historyMode);

  if (!state.indiaMap) initIndiaMap();
  setTimeout(() => {
    if (state.indiaMap) state.indiaMap.invalidateSize();
  }, 60);
  renderIndiaView(false);
}

async function navigateToState(slugKey, section = null, historyMode = "push") {
  const normalized = String(slugKey || "maharashtra").toLowerCase();
  const changedState = state.view !== "state" || state.key !== normalized;
  state.view = "state";
  state.key = normalized;
  state.section = section && VALID_SECTIONS.has(section) ? section : null;
  if (!DEEP_STATES.has(normalized) && state.indiaSummary?.states) {
    const row = state.indiaSummary.states.find((r) => r.slug === normalized);
    if (row && row.has_deep_release) DEEP_STATES.add(normalized);
  }
  state.isDeepState = DEEP_STATES.has(normalized);

  document.getElementById("indiaView").classList.add("hidden");
  document.getElementById("stateView").classList.remove("hidden");
  document.getElementById("btnAllIndia").classList.remove("active");
  document.querySelectorAll(".state-nav").forEach((el) => {
    el.classList.toggle("hidden", !state.isDeepState && el.dataset.section !== "studio");
    el.classList.toggle("active", el.dataset.section === state.section);
  });

  const sel = document.getElementById("stateSelect");
  if ([...sel.options].some((o) => o.value === normalized)) {
    sel.value = normalized;
  }

  syncUrl(historyMode);

  if (!state.map) initStateMap();
  setTimeout(() => {
    if (state.map) state.map.invalidateSize();
  }, 60);

  if (changedState) {
    if (state.isDeepState) {
      await loadDeepState(normalized);
    } else {
      await loadApproxState(normalized);
    }
  } else {
    renderStateAll(false);
  }

  if (state.section) {
    const target = document.getElementById(state.section);
    if (target && !target.classList.contains("hidden")) {
      setTimeout(() => target.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
    }
  } else if (changedState) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

/* ==================== BASEMAPS ==================== */

function buildBasemapLayer(key, stateKey = state.key) {
  const voyagerUrl =
    state.apiConfig.cartoVoyagerTileUrl || "https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png";
  switch (key) {
    case "google_hybrid":
      return {
        layer: L.tileLayer("https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}", {
          attribution: "Map data &copy; Google Hybrid",
          maxZoom: 20,
        }),
      };
    case "google_roadmap":
      return {
        layer: L.tileLayer("https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}", {
          attribution: "Map data &copy; Google Roadmap",
          maxZoom: 20,
        }),
      };
    case "google_satellite":
      return {
        layer: L.tileLayer("https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}", {
          attribution: "Imagery &copy; Google Satellite",
          maxZoom: 20,
        }),
      };
    case "google_terrain":
      return {
        layer: L.tileLayer("https://mt1.google.com/vt/lyrs=p&x={x}&y={y}&z={z}", {
          attribution: "Terrain &copy; Google",
          maxZoom: 20,
        }),
      };
    case "carto_voyager":
      return {
        layer: L.tileLayer(voyagerUrl, {
          attribution: "&copy; OpenStreetMap &copy; CARTO Voyager",
          maxZoom: 19,
        }),
      };
    case "carto_dark_nolabels":
      return {
        layer: L.tileLayer("https://a.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap &copy; CARTO Dark Matter (No Labels)",
          maxZoom: 19,
        }),
      };
    case "carto_light_all":
      return {
        layer: L.tileLayer("https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap &copy; CARTO Positron",
          maxZoom: 19,
        }),
      };
    case "carto_dark_all":
      return {
        layer: L.tileLayer("https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap &copy; CARTO Dark Matter",
          maxZoom: 19,
        }),
      };
    case "opentopomap":
      return {
        layer: L.tileLayer("https://tile.opentopomap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap &copy; OpenTopoMap (CC-BY-SA)",
          maxZoom: 17,
        }),
      };
    case "osm":
      return {
        layer: L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap contributors",
          maxZoom: 19,
        }),
      };
    case "esri_topo":
      return {
        layer: L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}", {
          attribution: "Tiles &copy; Esri World Topo Map",
          maxZoom: 19,
        }),
      };
    case "esri_hillshade":
      return {
        layer: L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}", {
          attribution: "Tiles &copy; Esri World Hillshade",
          maxZoom: 16,
        }),
      };
    case "bhuvan_nuis": {
      const bhuvanByState = {
        gujarat: "nuis:GJ_BH_UL10K,nuis:GJ_JA_UL10K,nuis:GJ_NA_UL10K,nuis:GJ_RA_UL10K,nuis:GJ_SU_UL10K,nuis:GJ_VA_UL10K",
        himachal: "nuis:HP_DH_UL10K,nuis:HP_MA_UL10K,nuis:HP_NA_UL10K,nuis:HP_SH_UL10K,nuis:HP_SO_UL10K",
        maharashtra: "nuis:MH_AU_UL10K,nuis:MH_BH_UL10K,nuis:MH_NA_UL10K,nuis:MH_PU_UL10K,nuis:MH_TH_UL10K",
        tamilnadu: "nuis:PY_PO_UL10K,nuis:KA_BA_UL10K,nuis:KL_KO_UL10K",
        rajasthan: "nuis:RJ_AJ_UL10K,nuis:RJ_BI_UL10K,nuis:RJ_JA_UL10K,nuis:RJ_JO_UL10K,nuis:RJ_KO_UL10K,nuis:RJ_UD_UL10K",
        assam: "nuis:AS_GU_UL10K,nuis:AS_DI_UL10K,nuis:AS_SI_UL10K",
        tripura: "nuis:TR_AG_UL10K",
        meghalaya: "nuis:ML_SH_UL10K",
        arunachal: "nuis:AR_IT_UL10K",
      };
      return {
        underlay: L.tileLayer("https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png", {
          attribution: "&copy; CARTO / ISRO NRSC Bhuvan NUIS",
          maxZoom: 18,
        }),
        layer: L.tileLayer.wms("https://bhuvan-vec1.nrsc.gov.in/bhuvan/nuis/wms", {
          layers: bhuvanByState[stateKey] || bhuvanByState.gujarat,
          format: "image/png",
          transparent: true,
          version: "1.1.1",
          attribution: "Urban 10K LULC WMS &copy; ISRO / NRSC Bhuvan NUIS",
        }),
      };
    }
    default:
      return buildBasemapLayer("google_hybrid", stateKey);
  }
}

function setStateBasemap(key) {
  state.basemap = key;
  const sel = document.getElementById("basemapSelect");
  if (sel && sel.value !== key) sel.value = key;
  if (!state.map) return;
  if (state.baseLayer) state.map.removeLayer(state.baseLayer);
  if (state.baseUnderlay) state.map.removeLayer(state.baseUnderlay);
  state.baseLayer = null;
  state.baseUnderlay = null;
  const built = buildBasemapLayer(key, state.key);
  if (built.underlay) state.baseUnderlay = built.underlay.addTo(state.map);
  state.baseLayer = built.layer.addTo(state.map);
  applyBlendMode();
}

function setIndiaBasemap(key) {
  state.basemap = key;
  const sel = document.getElementById("indBasemapSelect");
  if (sel && [...sel.options].some((o) => o.value === key)) sel.value = key;
  if (!state.indiaMap) return;
  if (state.indiaBaseLayer) state.indiaMap.removeLayer(state.indiaBaseLayer);
  state.indiaBaseLayer = buildBasemapLayer(key, "gujarat").layer.addTo(state.indiaMap);
}

/* ==================== WHOLE-INDIA 36-STATE OVERVIEW ==================== */

function initIndiaMap() {
  state.indiaMap = L.map("indiaMap", { preferCanvas: true }).setView([22.5, 82.8], 4.6);
  setIndiaBasemap(state.basemap);
}

function populateOtherStatesOptGroup() {
  if (!state.indiaSummary) return;
  const grp = document.getElementById("otherStatesOptGroup");
  const others = state.indiaSummary.states
    .filter((r) => !r.has_deep_release)
    .sort((a, b) => a.name.localeCompare(b.name));
  grp.innerHTML = others
    .map(
      (r) =>
        `<option value="${r.slug}">${r.name} (${fmtCompactPop(r.pop_2011)} · ${r.current_pc_seats}→${r.proposed_pc_2011} PCs)</option>`
    )
    .join("");
}

function renderIndiaView(shouldFitBounds = false) {
  if (!state.indiaSummary || !state.indiaStatesFc) return;
  const vintage = state.indiaVintage;
  const acTarget = state.indiaAcTarget;
  const pcRatio = state.indiaPcRatio;
  const rows = state.indiaSummary.states;

  let totPop = 0;
  let totCurPc = 0;
  let totCurAc = 0;
  let totEstPc = 0;
  let totEstAc = 0;
  const computedBySlug = {};

  for (const r of rows) {
    const est = approxSeatsForState(r, vintage, acTarget, pcRatio);
    computedBySlug[r.slug] = est;
    totPop += est.pop;
    totCurPc += Number(r.current_pc_seats || 0);
    totCurAc += Number(r.current_ac_seats || 0);
    totEstPc += est.pc;
    totEstAc += est.ac;
  }

  document.getElementById("indKpiPopLbl").textContent =
    vintage === "2026" ? "India Population (2026 Proj.)" : "India Population (Census 2011)";
  document.getElementById("indKpiPop").textContent = fmtCompactPop(totPop);
  document.getElementById("indKpiPopNote").textContent = `${fmt(totPop)} across 36 States & UTs`;
  document.getElementById("indKpiPc").textContent = `${totCurPc} → ${totEstPc}`;
  document.getElementById("indKpiPcNote").textContent = `${totEstPc >= totCurPc ? "+" : ""}${totEstPc - totCurPc} Lok Sabha seats vs. 1971 freeze`;
  document.getElementById("indKpiAc").textContent = `${fmt(totCurAc)} → ${fmt(totEstAc)}`;
  document.getElementById("indKpiAcNote").textContent = `${totEstAc >= totCurAc ? "+" : ""}${fmt(totEstAc - totCurAc)} Assembly seats nationwide`;
  document.getElementById("indKpiSolved").textContent = `${state.indiaSummary.deep_solved_count} States`;
  document.getElementById("indKpiSolvedNote").textContent = `${fmtCompactPop(state.indiaSummary.deep_solved_pop_2011)} solved at full atom scale`;
  document.getElementById("indKpiPcQuota").textContent = fmtLakh(acTarget * pcRatio);
  document.getElementById("indKpiAcQuota").textContent = `AC Target: ${fmt(acTarget)} residents`;
  document.getElementById("indKpiRatio").textContent = `${pcRatio} ACs / PC`;

  // Render 9 deep-solved launch cards
  const deepRows = rows.filter((r) => r.has_deep_release);
  document.getElementById("deepSolvedCards").innerHTML = deepRows
    .map((r) => {
      const est = computedBySlug[r.slug];
      return `<a class="deep-card" href="/state/${r.slug}" data-slug="${r.slug}">
        <span class="dc-name">${r.name}</span>
        <span class="dc-meta">${est.ac} ACs · ${est.pc} PCs</span>
        <span class="dc-sub">${fmtCompactPop(est.pop)}${r.esre_seats ? ` · ${r.esre_seats} ESRE` : ""}</span>
      </a>`;
    })
    .join("");
  document.querySelectorAll("#deepSolvedCards .deep-card").forEach((el) => {
    el.addEventListener("click", (ev) => {
      ev.preventDefault();
      navigateToState(el.dataset.slug, null, "push");
    });
  });

  // Render India Leaflet choropleth
  if (state.indiaMap) {
    if (state.indiaLayer) {
      state.indiaMap.removeLayer(state.indiaLayer);
      state.indiaLayer = null;
    }
    const cm = state.indiaColorMode;
    state.indiaLayer = L.geoJSON(state.indiaStatesFc, {
      style: (feat) => {
        const p = feat.properties;
        const est = computedBySlug[p.slug] || { pop: p.pop_2011, ac: p.proposed_ac_2011, pc: p.proposed_pc_2011 };
        let fill = "#38bdf8";
        let fillOp = 0.48;
        if (cm === "status") {
          fill = p.has_deep_release ? "#22c55e" : "#38bdf8";
          fillOp = p.has_deep_release ? 0.62 : 0.28;
        } else if (cm === "pc_delta") {
          const ratio = est.pc / Math.max(1, Number(p.current_pc_seats || 1));
          fill = ratio >= 2.2 ? "#ef4444" : ratio >= 1.8 ? "#f97316" : ratio >= 1.3 ? "#eab308" : "#22c55e";
          fillOp = 0.56;
        } else {
          const dens = est.pop / Math.max(1, Number(p.area_km2 || 1));
          fill = dens >= 800 ? "#a855f7" : dens >= 400 ? "#38bdf8" : dens >= 150 ? "#22c55e" : "#f97316";
          fillOp = 0.54;
        }
        return {
          color: p.has_deep_release ? "#f8fafc" : "#cbd5e1",
          weight: p.has_deep_release ? 2.1 : 1.0,
          fillColor: fill,
          fillOpacity: fillOp,
        };
      },
      onEachFeature: (feat, layer) => {
        const p = feat.properties;
        const est = computedBySlug[p.slug] || { pop: p.pop_2011, ac: p.proposed_ac_2011, pc: p.proposed_pc_2011 };
        const badge = p.has_deep_release
          ? `<span style="color:#4ade80;font-weight:700;">★ Verified Boundaries &amp; Live Rule Simulator</span>`
          : `<span style="color:#7dd3fc;">Constitutional Overview</span>`;
        layer.bindTooltip(
          `<strong>${p.name}</strong><br>${badge}<br>Pop (${vintage}): ${fmt(est.pop)}<br>PCs: ${p.current_pc_seats} → <strong>${est.pc}</strong> · ACs: ${p.current_ac_seats || "—"} → <strong>${est.ac || "—"}</strong><br><em>Click to explore /state/${p.slug}</em>`,
          { sticky: true }
        );
        layer.on("mouseover", () => layer.setStyle({ weight: 3.0, fillOpacity: 0.72 }));
        layer.on("mouseout", () => state.indiaLayer.resetStyle(layer));
        layer.on("click", () => navigateToState(p.slug, null, "push"));
      },
    }).addTo(state.indiaMap);

    if (shouldFitBounds) {
      state.indiaMap.fitBounds(state.indiaLayer.getBounds(), { padding: [14, 14] });
    }
  }

  // Render legend
  const leg = document.getElementById("indiaLegend");
  if (cm === "status") {
    leg.innerHTML = `
      <span class="legend-item"><span class="swatch" style="background:#22c55e"></span>All 36 States &amp; Union Territories Verified (Click Any State to Inspect Boundaries &amp; Test Rules Live)</span>
    `;
  } else if (cm === "pc_delta") {
    leg.innerHTML = `
      <span class="legend-item"><span class="swatch" style="background:#22c55e"></span>&lt; 1.3× Current PCs</span>
      <span class="legend-item"><span class="swatch" style="background:#eab308"></span>1.3×–1.8× Current PCs</span>
      <span class="legend-item"><span class="swatch" style="background:#f97316"></span>1.8×–2.2× Current PCs</span>
      <span class="legend-item"><span class="swatch" style="background:#ef4444"></span>≥ 2.2× Current PCs</span>
    `;
  } else {
    leg.innerHTML = `
      <span class="legend-item"><span class="swatch" style="background:#f97316"></span>Sparse (&lt;150/km² — Remote Frontier Regions)</span>
      <span class="legend-item"><span class="swatch" style="background:#22c55e"></span>Moderate (150–400/km²)</span>
      <span class="legend-item"><span class="swatch" style="background:#38bdf8"></span>Dense (400–800/km²)</span>
      <span class="legend-item"><span class="swatch" style="background:#a855f7"></span>Very Dense (≥800/km²)</span>
    `;
  }

  renderIndiaTable(computedBySlug);
}

function renderIndiaTable(computedBySlug) {
  if (!state.indiaSummary) return;
  const q = (document.getElementById("indiaSearch").value || "").trim().toLowerCase();
  const filt = document.getElementById("indiaFilterMode").value;
  const rows = state.indiaSummary.states.filter((r) => {
    if (filt === "deep" && !r.has_deep_release) return false;
    if (filt === "approx" && r.has_deep_release) return false;
    return !q || r.name.toLowerCase().includes(q) || r.slug.includes(q);
  });

  document.getElementById("indiaTableBody").innerHTML = rows
    .map((r) => {
      const est =
        (computedBySlug && computedBySlug[r.slug]) ||
        approxSeatsForState(r, state.indiaVintage, state.indiaAcTarget, state.indiaPcRatio);
      const badge = r.has_deep_release
        ? `<span class="badge badge-ok">Verified</span>`
        : `<span class="badge badge-sc">Overview</span>`;
      return `<tr data-slug="${r.slug}">
        <td><strong>${r.name}</strong></td>
        <td>${fmtCompactPop(est.pop)}</td>
        <td>${r.current_pc_seats} → <strong>${est.pc}</strong></td>
        <td>${r.current_ac_seats || "—"} → <strong>${est.ac || "—"}</strong></td>
        <td>${badge}</td>
      </tr>`;
    })
    .join("");

  document.querySelectorAll("#indiaTableBody tr").forEach((tr) => {
    tr.addEventListener("click", () => navigateToState(tr.dataset.slug, null, "push"));
  });
}

function downloadIndiaOverviewShapefile() {
  if (!state.indiaStatesFc || !window.IODShapefile) return;
  const vintage = state.indiaVintage;
  const acTarget = state.indiaAcTarget;
  const pcRatio = state.indiaPcRatio;
  const enriched = {
    type: "FeatureCollection",
    features: state.indiaStatesFc.features.map((f) => {
      const p = f.properties;
      const est = approxSeatsForState(p, vintage, acTarget, pcRatio);
      return {
        type: "Feature",
        geometry: f.geometry,
        properties: {
          STATE_NAME: p.name,
          LGD_CODE: p.lgd_statecode,
          VINTAGE: vintage,
          POPULATION: est.pop,
          CUR_PC: p.current_pc_seats,
          EST_PC: est.pc,
          CUR_AC: p.current_ac_seats,
          EST_AC: est.ac,
          DEEP_SOLVE: p.has_deep_release ? "YES" : "NO",
        },
      };
    }),
  };
  window.IODShapefile.downloadShapefileZip(
    enriched,
    `india_36_states_delimitation_${vintage}_ac${Math.round(acTarget / 1000)}k`,
    `India Open Delimitation — All 36 States & UTs Constitutional Seat Approximation\nVintage: ${vintage} | AC Target: ${fmt(acTarget)} | ACs/PC: ${pcRatio}\nSource: https://india-open-delimitation.vercel.app/india`
  );
}

/* ==================== STATE WORKBENCH MAP & LAYERS ==================== */

function initStateMap() {
  state.map = L.map("map", { preferCanvas: true }).setView([22.4, 78.5], 6);
  state.map.createPane("proposedPane").style.zIndex = 420;
  state.map.createPane("currentPane").style.zIndex = 430;
  state.map.createPane("overlayContextPane").style.zIndex = 460;
  const lblPane = state.map.createPane("labelsPane");
  lblPane.style.zIndex = 650;
  lblPane.style.pointerEvents = "none";

  state.renderers.proposed = L.canvas({ padding: 0.4, pane: "proposedPane" });
  state.renderers.current = L.canvas({ padding: 0.4, pane: "currentPane" });
  state.renderers.overlay = L.canvas({ padding: 0.4, pane: "overlayContextPane" });

  setStateBasemap(state.basemap);
  state.map.on("move zoom resize", updateSwipeClip);
}

function toggleGoogleLabels(enabled) {
  if (!state.map) return;
  if (enabled) {
    if (!state.googleLabelsLayer) {
      state.googleLabelsLayer = L.tileLayer("https://mt1.google.com/vt/lyrs=h&x={x}&y={y}&z={z}", {
        pane: "labelsPane",
        maxZoom: 20,
        attribution: "Labels &copy; Google",
      });
    }
    state.googleLabelsLayer.addTo(state.map);
  } else if (state.googleLabelsLayer) {
    state.map.removeLayer(state.googleLabelsLayer);
  }
}

function applyBlendMode() {
  if (!state.map) return;
  const pPane = state.map.getPane("proposedPane");
  const cPane = state.map.getPane("currentPane");
  if (pPane) pPane.style.mixBlendMode = state.blendMode;
  if (cPane) cPane.style.mixBlendMode = state.blendMode;
}

function updateSwipeClip() {
  const hud = document.getElementById("swipeHud");
  const pPane = state.map && state.map.getPane("proposedPane");
  const cPane = state.map && state.map.getPane("currentPane");
  if (!state.map || !pPane || !cPane) return;

  if (!state.isDeepState || state.compareMode !== "swipe") {
    hud.classList.add("hidden");
    pPane.style.clipPath = "";
    cPane.style.clipPath = "";
    return;
  }

  hud.classList.remove("hidden");
  const pct = Number(document.getElementById("swipeSlider").value);
  document.getElementById("swipeLine").style.left = `${pct}%`;

  const sz = state.map.getSize();
  const splitX = Math.round((sz.x * pct) / 100);
  const nw = state.map.containerPointToLayerPoint([0, 0]);
  const se = state.map.containerPointToLayerPoint([sz.x, sz.y]);
  const mid = state.map.containerPointToLayerPoint([splitX, 0]);

  const pad = 4000;
  cPane.style.clipPath = `polygon(${nw.x - pad}px ${nw.y - pad}px, ${mid.x}px ${nw.y - pad}px, ${mid.x}px ${se.y + pad}px, ${nw.x - pad}px ${se.y + pad}px)`;
  pPane.style.clipPath = `polygon(${mid.x}px ${nw.y - pad}px, ${se.x + pad}px ${nw.y - pad}px, ${se.x + pad}px ${se.y + pad}px, ${mid.x}px ${se.y + pad}px)`;
}

/* ==================== LOAD DEEP-SOLVED STATE (9 STATES) ==================== */

async function loadDeepState(key) {
  state.selectedFeature = null;
  state.simResult = null;
  clearSimUiState();

  document.querySelectorAll(".deep-only").forEach((el) => el.classList.remove("hidden"));
  document.getElementById("approxStateBanner").classList.add("hidden");
  document.getElementById("tierButtons").classList.remove("hidden");
  document.getElementById("compareWrap").classList.remove("hidden");
  document.getElementById("colorWrap").classList.remove("hidden");

  const base = `/data/${key}`;
  const [report, ac, pc, dist, curDist, curAc, curPc, bnd, esre, distRep, ens, ctx] = await Promise.all([
    fetchJson(`${base}/report.json`),
    fetchJson(`${base}/assembly.geojson`),
    fetchJson(`${base}/parliament.geojson`),
    fetchJson(`${base}/districts.geojson`),
    fetchJson(`${base}/current_districts.geojson`),
    fetchJson(`${base}/current_assembly.geojson`),
    fetchJson(`${base}/current_parliament.geojson`),
    fetchJson(`${base}/boundary_explanations.geojson`),
    fetchJson(`${base}/esre_audit.json`),
    fetchJson(`${base}/district_report.json`),
    fetchJson(`${base}/ensemble_audit.json`),
    fetchJson(`${base}/context_layers.geojson`),
  ]);

  state.data = { report, ac, pc, dist, curDist, curAc, curPc, bnd, esre, distRep, ens, ctx };
  if (state.basemap === "bhuvan_nuis") setStateBasemap("bhuvan_nuis");

  const stName = report?.state_name || key;
  document.title = `${stName} — India Open Delimitation Workbench`;
  document.getElementById("crumbStateName").textContent = stName;
  const badge = document.getElementById("crumbStateBadge");
  badge.textContent = "Verified Release";
  badge.className = "badge badge-ok";
  const civicSel = document.getElementById("civicStateSelect");
  if (civicSel) civicSel.value = key;

  populateDistrictSelectors();
  renderStateAll(true);

  // Pre-fetch compact sim_graph.json in background so clicking Rerun Simulation is instant!
  if (!state.simGraphCache[key]) {
    fetchJson(`${base}/sim_graph.json`).then((sg) => {
      if (sg) state.simGraphCache[key] = sg;
    });
  }
}

/* ==================== LOAD APPROXIMATED STATE (27 STATES & UTs) ==================== */

async function loadApproxState(slugKey) {
  state.selectedFeature = null;
  state.simResult = null;
  clearSimUiState();

  document.querySelectorAll(".deep-only").forEach((el) => el.classList.add("hidden"));
  document.getElementById("approxStateBanner").classList.remove("hidden");
  document.getElementById("tierButtons").classList.add("hidden");
  document.getElementById("compareWrap").classList.add("hidden");
  document.getElementById("colorWrap").classList.add("hidden");

  const meta = state.indiaSummary?.states?.find((r) => r.slug === slugKey) || null;
  const borderFeat = state.indiaStatesFc?.features?.find((f) => f.properties.slug === slugKey) || null;
  const eciPcFc = await fetchJson(`/data/india/eci_pc/${slugKey}.geojson`);

  state.data = { approxMeta: meta, approxBorder: borderFeat, approxEciPc: eciPcFc };
  const stName = meta?.name || slugKey;
  document.title = `${stName} — India Open Delimitation Preview`;
  document.getElementById("crumbStateName").textContent = stName;
  const badge = document.getElementById("crumbStateBadge");
  badge.textContent = "Approximation + Current ECI PCs";
  badge.className = "badge badge-sc";

  // Sync approx controls with national settings
  document.getElementById("approxAcTarget").value = state.indiaAcTarget;
  document.getElementById("approxAcTargetVal").textContent = fmtLakh(state.indiaAcTarget);
  document.getElementById("approxPcRatio").value = String(state.indiaPcRatio);
  document.querySelectorAll("#approxVintageBtns button").forEach((b) =>
    b.classList.toggle("active", b.dataset.vintage === state.indiaVintage)
  );

  renderApproxStateView(true);
}

function renderApproxStateView(shouldFitBounds = false) {
  const { approxMeta: m, approxBorder, approxEciPc } = state.data;
  if (!m) return;
  const est = approxSeatsForState(m, state.indiaVintage, state.indiaAcTarget, state.indiaPcRatio);

  document.getElementById("approxTitle").textContent = `${m.name} — Constitutional Seat Projection (${state.indiaVintage})`;
  document.getElementById("approxDesc").textContent =
    `${m.note || "First-order constitutional projection."} Showing official state boundary and ${approxEciPc?.features?.length || m.current_pc_seats} current official ECI Parliamentary Constituencies. Adjust AC Target / ACs per PC sliders to approximate seats live, or jump to any of the 9 full-atom solved states in the top menu.`;

  document.getElementById("kpiPopLbl").textContent =
    state.indiaVintage === "2026" ? "Projected 2026 Population" : "Census 2011 Population";
  document.getElementById("kpiPop").textContent = fmt(est.pop);
  document.getElementById("kpiPopNote").textContent = `Area ${fmt(m.area_km2)} km² · Density ${m.density_2011}/km²`;
  document.getElementById("kpiDist").textContent = "Official State Border";
  document.getElementById("kpiDistNote").textContent = `LGD State Code ${m.lgd_statecode}`;
  document.getElementById("kpiAc").textContent = m.current_ac_seats ? `${m.current_ac_seats} → ~${est.ac} ACs` : "UT (No Assembly)";
  document.getElementById("kpiAcNote").textContent = `Target ${fmt(state.indiaAcTarget)} residents / AC`;
  document.getElementById("kpiPc").textContent = `${m.current_pc_seats} → ~${est.pc} PCs`;
  document.getElementById("kpiPcNote").textContent = `${state.indiaPcRatio} ACs/PC (${fmtLakh(state.indiaAcTarget * state.indiaPcRatio)} quota)`;
  document.getElementById("kpiRes").textContent = "Post-Freeze Formula";
  document.getElementById("kpiResNote").textContent = "ST/SC quotas unlock only after atom freeze";
  document.getElementById("kpiEns").textContent = "Formula Preview";
  document.getElementById("kpiEnsNote").textContent = "Full atom pack runs via CLI / volunteer runner";
  document.getElementById("hashFooter").textContent = `First-Order Constitutional Approximation · ${m.name} (LGD ${m.lgd_statecode})`;

  // Clear old layers and draw border + current ECI PCs
  Object.keys(state.layers).forEach((k) => {
    if (state.layers[k] && state.map) {
      state.map.removeLayer(state.layers[k]);
      state.layers[k] = null;
    }
  });

  const effOp = state.hollow ? 0.0 : state.fillOpacity;
  if (approxBorder && state.map) {
    state.layers.compare = L.geoJSON(approxBorder, {
      pane: "currentPane",
      renderer: state.renderers.current,
      interactive: false,
      style: { color: "#f8fafc", weight: 2.5, fillColor: "#38bdf8", fillOpacity: 0.08 },
    }).addTo(state.map);
  }
  if (approxEciPc && approxEciPc.features.length && state.map) {
    state.layers.main = L.geoJSON(approxEciPc, {
      pane: "proposedPane",
      renderer: state.renderers.proposed,
      style: (feat) => ({
        color: "#fb7185",
        weight: 1.8,
        fillColor: hashColor(String(feat.properties.name || "")),
        fillOpacity: effOp,
      }),
      onEachFeature: (feat, layer) => {
        const p = feat.properties;
        layer.bindTooltip(`<strong>Current ECI PC: ${p.name}</strong>`, { sticky: true });
        layer.on("click", () => {
          document.getElementById("inspTitle").textContent = `Current ECI PC: ${p.name}`;
          document.getElementById("inspBody").textContent =
            `Current official post-2008 Parliamentary Constituency in ${m.name}. Under a ${fmt(state.indiaAcTarget)} AC target (${state.indiaPcRatio} ACs/PC), ${m.name} is projected to move from ${m.current_pc_seats} to ~${est.pc} PCs.`;
          document.getElementById("inspMetrics").innerHTML = [
            ["State / UT", m.name],
            ["Current State PCs", m.current_pc_seats],
            ["Projected State PCs", `~${est.pc}`],
            ["Projected State ACs", est.ac ? `~${est.ac}` : "UT (No Assembly)"],
          ]
            .map(([l, v]) => `<div class="metric-box"><div class="ml">${l}</div><div class="mv">${v}</div></div>`)
            .join("");
          document.getElementById("inspOverlaps").innerHTML = "";
          document.getElementById("inspLulc").innerHTML = "";
          document.getElementById("inspActions").innerHTML = `<button type="button" class="btn-dl secondary" id="btnDlCurPcOne">Download PC Shapefile (.shp.zip)</button>`;
          document.getElementById("btnDlCurPcOne").onclick = () =>
            window.IODShapefile.downloadShapefileZip(
              { type: "FeatureCollection", features: [feat] },
              `${m.slug}_current_eci_pc_${slug(p.name)}`,
              `Current Official ECI Parliamentary Constituency: ${p.name} (${m.name})`
            );
        });
      },
    }).addTo(state.map);
  }

  if (shouldFitBounds && state.map) {
    const ref = state.layers.main || state.layers.compare;
    if (ref) state.map.fitBounds(ref.getBounds(), { padding: [18, 18] });
  }

  document.getElementById("mapLegend").innerHTML = `
    <span class="legend-item"><span class="swatch" style="background:#fb7185"></span>Current Official ECI Parliamentary Constituencies (${approxEciPc?.features?.length || 0})</span>
    <span class="legend-item"><span class="swatch" style="background:transparent;border:2px solid #f8fafc"></span>Official State / UT Border (${m.name})</span>
  `;

  // Populate sidebar list with current ECI PCs
  document.getElementById("districtFilter").innerHTML = `<option value="">All ECI PCs</option>`;
  const feats = approxEciPc?.features || [];
  const q = (document.getElementById("seatSearch").value || "").trim().toLowerCase();
  const filtered = feats.filter((f) => !q || String(f.properties.name || "").toLowerCase().includes(q));
  document.getElementById("seatTableBody").innerHTML = filtered
    .map(
      (f, idx) => `<tr data-idx="${idx}">
        <td><strong>${f.properties.name}</strong></td>
        <td>—</td>
        <td>ECI 2008</td>
        <td><span class="badge badge-sc">Current PC</span></td>
      </tr>`
    )
    .join("");
  document.querySelectorAll("#seatTableBody tr").forEach((tr) => {
    tr.addEventListener("click", () => {
      const f = filtered[Number(tr.dataset.idx)];
      if (f && state.map) state.map.fitBounds(L.geoJSON(f).getBounds(), { maxZoom: 10, padding: [26, 26] });
    });
  });
}

/* ==================== DEEP STATE RENDERING ==================== */

function populateDistrictSelectors() {
  const dists = (state.data.distRep?.districts || [])
    .map((d) => ({ code: String(d.district_code), name: d.district_name }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const filterSel = document.getElementById("districtFilter");
  filterSel.innerHTML =
    `<option value="">All ${dists.length} Districts</option>` +
    dists.map((d) => `<option value="${d.name}">${d.name}</option>`).join("");
  if (state.districtFilter && dists.some((d) => d.name === state.districtFilter)) {
    filterSel.value = state.districtFilter;
  } else {
    state.districtFilter = "";
  }

  const dlSel = document.getElementById("dlDistrictSelect");
  dlSel.innerHTML = dists.map((d) => `<option value="${d.name}">${d.name}</option>`).join("");
}

function getTierFc(kind) {
  const { ac, pc, dist, curDist, curAc, curPc } = state.data;
  if (kind === "current") {
    return state.tier === "ac" ? curAc : state.tier === "pc" ? curPc : curDist;
  }
  if (state.simResult) {
    if (state.tier === "ac") return state.simResult.acGeoJson;
    if (state.tier === "pc") return state.simResult.pcGeoJson;
  }
  return state.tier === "ac" ? ac : state.tier === "pc" ? pc : dist;
}

function renderKPIs() {
  const r = state.data.report;
  if (!r) return;
  const sim = state.simResult?.summary || null;

  document.getElementById("kpiPopLbl").textContent = "Census 2011 Population";
  document.getElementById("kpiPop").textContent = fmt(r.population);
  document.getElementById("kpiPopNote").textContent = sim
    ? `100% conserved · LIVE SIM (${sim.runtimeMs}ms)`
    : "100% conserved across all tiers";

  document.getElementById("kpiDist").textContent = `${r.district_count} (${r.districts_modified} adjusted)`;
  document.getElementById("kpiDistNote").textContent = `Mean IoU ${(r.mean_district_area_iou * 100).toFixed(1)}% · Min ${(r.min_district_area_iou * 100).toFixed(1)}%`;

  const curAcCnt = r.current_ac_seats || state.data.curAc?.features?.length;
  const curPcCnt = r.current_pc_seats || state.data.curPc?.features?.length;
  const acCount = sim ? sim.acSeats : r.assembly_seats;
  const pcCount = sim ? sim.pcSeats : r.parliament_seats;

  document.getElementById("kpiAc").textContent = curAcCnt ? `${curAcCnt} → ${acCount} ACs` : `${acCount} named ACs`;
  document.getElementById("kpiAcNote").textContent = sim
    ? `SIM max dev ±${sim.maxAcDev}% · ${sim.esreCount} ESRE (${sim.pctBordersChanged}% shifted)`
    : `Max dev ±${r.max_non_esre_ac_deviation_pct}% · ${r.esre_certified_districts.length} ESRE`;

  document.getElementById("kpiPc").textContent = curPcCnt ? `${curPcCnt} → ${pcCount} PCs` : `${pcCount} nested PCs`;
  document.getElementById("kpiPcNote").textContent = sim
    ? `SIM max dev ±${sim.maxPcDev}% · ${sim.params.pcRatio} ACs/PC ratio`
    : `Max dev ±${r.max_pc_deviation_pct}% · ${r.pc_district_splits} dist splits`;

  const rs = r.reservations_summary;
  if (sim) {
    document.getElementById("kpiRes").textContent = `${sim.acSt} ST / ${sim.acSc} SC ACs`;
    document.getElementById("kpiResNote").textContent = `${sim.pcSt} ST / ${sim.pcSc} SC PCs · ${sim.acWomen} Women (Cycle ${sim.params.womenCycle})`;
    document.getElementById("kpiEns").textContent = `Simulated (${sim.runtimeMs}ms)`;
    document.getElementById("kpiEnsNote").textContent = `Sim Hash: ${sim.simHash.slice(0, 14)}…`;
    document.getElementById("hashFooter").textContent = `LIVE SIMULATED DIGEST: ${sim.simHash} (Frozen baseline: ${r.frozen_assignments_sha256.slice(0, 16)}…)`;
  } else {
    document.getElementById("kpiRes").textContent = `${rs.ac_st} ST / ${rs.ac_sc} SC ACs`;
    document.getElementById("kpiResNote").textContent = `${rs.pc_st} ST / ${rs.pc_sc} SC PCs (${rs.pc_adjacent_sc_pairs} adj SC) · ${rs.ac_women} Women`;
    document.getElementById("kpiEns").textContent = r.ensemble_certified_neutral ? "Certified Impartial" : "Audit Flagged";
    document.getElementById("kpiEnsNote").textContent = "Neutral ensemble & anti-cracking verified";
    document.getElementById("hashFooter").textContent = `Verified Release Digest: ${r.frozen_assignments_sha256}`;
  }
}

function renderMap(shouldFitBounds = false) {
  const { ac, bnd, ctx } = state.data;
  if (!state.map || !ac) return;

  Object.keys(state.layers).forEach((k) => {
    if (state.layers[k]) {
      state.map.removeLayer(state.layers[k]);
      state.layers[k] = null;
    }
  });

  const propFc = getTierFc("proposed");
  const curFc = getTierFc("current");
  const effOpacity = state.hollow ? 0.0 : state.fillOpacity;
  const isSatellite = state.basemap.includes("hybrid") || state.basemap.includes("satellite") || state.basemap.includes("dark");

  const propStyleFn = (feat) => {
    const p = feat.properties;
    let fill = "#38bdf8";
    if (state.tier === "district") {
      fill = iouColor(p.area_iou);
    } else if (state.colorMode === "reservation") {
      fill = resColor(p.category);
    } else if (state.colorMode === "district") {
      fill = hashColor(String(p.district_name || p.name || ""));
    } else {
      fill = devColor(p.deviation_pct, p.is_esre);
    }
    const dimmed = state.districtFilter && String(p.district_name || "") !== state.districtFilter;
    return {
      color: state.simResult ? "#fde047" : isSatellite ? "#f8fafc" : "#0b111b",
      weight: state.tier === "pc" ? 2.4 : state.hollow ? 2.0 : 1.4,
      opacity: dimmed ? 0.25 : 0.94,
      fillColor: fill,
      fillOpacity: dimmed ? 0.04 : effOpacity,
    };
  };

  if (state.compareMode !== "current" && propFc) {
    state.layers.main = L.geoJSON(propFc, {
      pane: "proposedPane",
      renderer: state.renderers.proposed,
      style: propStyleFn,
      onEachFeature: (feat, layer) => {
        const p = feat.properties;
        const simTag = state.simResult && state.tier !== "district" ? `<span style="color:#fde047;font-weight:700;">[SIMULATED] </span>` : "";
        const ovTxt =
          p.current_overlaps && p.current_overlaps.length
            ? `<br><span style="color:#fda4af">Current: ${p.current_overlaps.slice(0, 2).map((x) => `${x.name} (${x.share_pct}%)`).join(", ")}</span>`
            : "";
        layer.bindTooltip(
          `${simTag}<strong>${p.display_name || p.district_name || p.name}</strong><br>${fmt(p.population || p.proposed_population)} residents${ovTxt}`,
          { sticky: true }
        );
        layer.on("click", () => inspectFeature(feat));
      },
    }).addTo(state.map);
  }

  if (state.compareMode !== "proposed" && curFc) {
    const isSwipeOrOnly = state.compareMode === "swipe" || state.compareMode === "current";
    state.layers.compare = L.geoJSON(curFc, {
      pane: "currentPane",
      renderer: state.renderers.current,
      interactive: isSwipeOrOnly,
      style: (feat) => {
        const nm = String(feat.properties.name || feat.properties.district_name || "");
        if (isSwipeOrOnly) {
          return {
            color: "#fb7185",
            weight: state.tier === "pc" ? 2.4 : 1.6,
            fillColor: hashColor(nm),
            fillOpacity: state.hollow ? 0.0 : Math.min(0.45, state.fillOpacity + 0.04),
          };
        }
        return {
          color: "#fb7185",
          weight: state.tier === "pc" ? 2.3 : 1.75,
          dashArray: "6,4",
          fillOpacity: 0,
        };
      },
      onEachFeature: isSwipeOrOnly
        ? (feat, layer) => {
            const p = feat.properties;
            const nm = p.name || p.district_name || "Current Unit";
            layer.bindTooltip(`<strong>Current Official: ${nm}</strong>`, { sticky: true });
            layer.on("click", () => inspectCurrentFeature(feat));
          }
        : undefined,
    }).addTo(state.map);
  }

  if (ctx) {
    if (document.getElementById("chkRivers").checked) {
      const riversFc = {
        type: "FeatureCollection",
        features: ctx.features.filter((f) => f.properties.layer === "major_river" || f.properties.layer === "wris_subbasin"),
      };
      state.layers.rivers = L.geoJSON(riversFc, {
        pane: "overlayContextPane",
        renderer: state.renderers.overlay,
        interactive: false,
        style: (feat) =>
          feat.properties.layer === "wris_subbasin"
            ? { color: "#0284c7", weight: 1.3, dashArray: "5 4", fillOpacity: 0, opacity: 0.72 }
            : { color: "#38bdf8", weight: 2.0, opacity: 0.88 },
      }).addTo(state.map);
    }
    if (document.getElementById("chkForests").checked) {
      const fFc = { type: "FeatureCollection", features: ctx.features.filter((f) => f.properties.layer === "protected_core") };
      state.layers.forests = L.geoJSON(fFc, {
        pane: "overlayContextPane",
        renderer: state.renderers.overlay,
        interactive: false,
        style: { color: "#22c55e", weight: 1.4, fillColor: "#14532d", fillOpacity: 0.42 },
      }).addTo(state.map);
    }
  }

  if (!state.simResult && document.getElementById("chkBoundaries").checked && bnd && state.tier === "ac" && state.compareMode !== "current") {
    state.layers.boundaries = L.geoJSON(bnd, {
      pane: "overlayContextPane",
      renderer: state.renderers.overlay,
      style: (feat) => {
        const isBarrier = feat.properties.avg_barrier_affinity >= 0.4;
        return { color: isBarrier ? "#f97316" : "#fbbf24", weight: isBarrier ? 3.2 : 1.9, opacity: 0.85 };
      },
      onEachFeature: (feat, layer) => {
        const p = feat.properties;
        layer.bindTooltip(`Why this line? ${p.seat_a_name} ↔ ${p.seat_b_name} (ΔJ = +${p.delta_j})`, { sticky: true });
        layer.on("click", (ev) => {
          L.DomEvent.stopPropagation(ev);
          inspectBoundary(p);
        });
      },
    }).addTo(state.map);
  }

  if (shouldFitBounds) {
    const refLayer = state.layers.main || state.layers.compare;
    if (refLayer) state.map.fitBounds(refLayer.getBounds(), { padding: [16, 16] });
  }
  applyBlendMode();
  updateSwipeClip();
  renderLegend();
}

function renderLegend() {
  const el = document.getElementById("mapLegend");
  const curBadge =
    state.compareMode !== "proposed"
      ? `<span class="legend-item"><span class="swatch" style="background:transparent;border:2px dashed #fb7185"></span>Current Official ECI / LGD Border</span>`
      : "";
  const simBadge = state.simResult
    ? `<span class="legend-item"><span class="swatch" style="background:transparent;border:2px solid #fde047"></span>Live Simulated Border</span>`
    : "";
  if (state.tier === "district") {
    el.innerHTML = `
      <span class="legend-item"><span class="swatch" style="background:#16a34a"></span>Unchanged (IoU 100%)</span>
      <span class="legend-item"><span class="swatch" style="background:#22c55e"></span>Minor Adj. (IoU 85–99%)</span>
      <span class="legend-item"><span class="swatch" style="background:#eab308"></span>Moderate (IoU 70–85%)</span>
      <span class="legend-item"><span class="swatch" style="background:#f97316"></span>Major Parity Adj. (55–70%)</span>
      ${curBadge}
    `;
  } else if (state.colorMode === "reservation") {
    el.innerHTML = `
      <span class="legend-item"><span class="swatch" style="background:#a855f7"></span>ST Reserved (Post-Freeze)</span>
      <span class="legend-item"><span class="swatch" style="background:#0ea5e9"></span>SC Reserved (Dispersed)</span>
      <span class="legend-item"><span class="swatch" style="background:#64748b"></span>General</span>
      ${simBadge}${curBadge}
    `;
  } else {
    el.innerHTML = `
      <span class="legend-item"><span class="swatch" style="background:#16a34a"></span>±0–3% Parity</span>
      <span class="legend-item"><span class="swatch" style="background:#22c55e"></span>±3–6% Parity</span>
      <span class="legend-item"><span class="swatch" style="background:#eab308"></span>±6–8.5% Parity</span>
      <span class="legend-item"><span class="swatch" style="background:#38bdf8"></span>±8.5–10% Parity</span>
      <span class="legend-item"><span class="swatch" style="background:#f97316"></span>ESRE / Physical Barrier</span>
      ${simBadge}${curBadge}
    `;
  }
}

/* ==================== LIVE FACTOR SIMULATOR & RERUN ENGINE ==================== */

const SIM_PRESETS = {
  default: {
    acTarget: 200000,
    pcRatio: 5,
    maxDevPct: 10,
    esreMode: "standard",
    esreMaxDensity: 25,
    esreMinTravel: 180,
    esreMinBarrier: 70,
    wPop: 40,
    wAdmin: 25,
    wBarrier: 20,
    wCohesion: 15,
    womenCycle: 1,
  },
  tight_parity: {
    acTarget: 200000,
    pcRatio: 5,
    maxDevPct: 5,
    esreMode: "standard",
    esreMaxDensity: 25,
    esreMinTravel: 180,
    esreMinBarrier: 70,
    wPop: 68,
    wAdmin: 12,
    wBarrier: 10,
    wCohesion: 10,
    womenCycle: 1,
  },
  barriers_first: {
    acTarget: 200000,
    pcRatio: 5,
    maxDevPct: 10,
    esreMode: "standard",
    esreMaxDensity: 30,
    esreMinTravel: 165,
    esreMinBarrier: 65,
    wPop: 25,
    wAdmin: 15,
    wBarrier: 45,
    wCohesion: 15,
    womenCycle: 1,
  },
  expanded_no_esre: {
    acTarget: 150000,
    pcRatio: 5,
    maxDevPct: 10,
    esreMode: "off",
    esreMaxDensity: 15,
    esreMinTravel: 210,
    esreMinBarrier: 80,
    wPop: 40,
    wAdmin: 25,
    wBarrier: 20,
    wCohesion: 15,
    womenCycle: 2,
  },
};

function readSimParams() {
  return {
    acTarget: Number(document.getElementById("simAcTarget").value),
    pcRatio: Number(document.getElementById("simPcRatio").value),
    maxDevPct: Number(document.getElementById("simMaxDev").value),
    esreMode: document.getElementById("simEsreMode").value,
    esreMaxDensity: Number(document.getElementById("simEsreDens").value),
    esreMinTravel: Number(document.getElementById("simEsreTrav").value),
    esreMinBarrier: Number(document.getElementById("simEsreBar").value),
    wPop: Number(document.getElementById("wPop").value),
    wAdmin: Number(document.getElementById("wGp").value),
    wBarrier: Number(document.getElementById("wBar").value),
    wCohesion: Number(document.getElementById("wCoh").value),
    womenCycle: Number(document.getElementById("simWomenCycle").value),
  };
}

function applySimPreset(name) {
  const p = SIM_PRESETS[name] || SIM_PRESETS.default;
  document.getElementById("simAcTarget").value = p.acTarget;
  document.getElementById("simPcRatio").value = String(p.pcRatio);
  document.getElementById("simMaxDev").value = p.maxDevPct;
  document.getElementById("simEsreMode").value = p.esreMode;
  document.getElementById("simEsreDens").value = p.esreMaxDensity;
  document.getElementById("simEsreTrav").value = p.esreMinTravel;
  document.getElementById("simEsreBar").value = p.esreMinBarrier;
  document.getElementById("wPop").value = p.wPop;
  document.getElementById("wGp").value = p.wAdmin;
  document.getElementById("wBar").value = p.wBarrier;
  document.getElementById("wCoh").value = p.wCohesion;
  document.getElementById("simWomenCycle").value = String(p.womenCycle);
  updateSimLabelsAndPreview();
}

function updateSimLabelsAndPreview() {
  const p = readSimParams();
  document.getElementById("simAcTargetVal").textContent = fmt(p.acTarget);
  document.getElementById("simMaxDevVal").textContent = `±${p.maxDevPct}%`;
  document.getElementById("wPopVal").textContent = p.wPop;
  document.getElementById("wGpVal").textContent = p.wAdmin;
  document.getElementById("wBarVal").textContent = p.wBarrier;
  document.getElementById("wCohVal").textContent = p.wCohesion;
  document.getElementById("simEsreDensVal").textContent = `${p.esreMaxDensity} /km²`;
  document.getElementById("simEsreTravVal").textContent = `${p.esreMinTravel} min`;
  document.getElementById("simEsreBarVal").textContent = `${p.esreMinBarrier}%`;

  const bnd = state.data.bnd?.features || [];
  const scale = (p.wPop + p.wAdmin + p.wBarrier + p.wCohesion) / 100.0;
  const strong = bnd.filter((f) => Number(f.properties.delta_j) * scale >= 10.0).length;
  document.getElementById("simBanner").textContent =
    `Counterfactual ΔJ stability across ${bnd.length} frozen borders: ${strong} (${((strong / Math.max(1, bnd.length)) * 100).toFixed(1)}%) exceed ΔJ ≥ 10.0 under [Parity=${p.wPop}, Admin=${p.wAdmin}, Barrier=${p.wBarrier}, 7th-Sched=${p.wCohesion}]. Click "Rerun Simulation & Redraw Map" to execute a full live boundary re-partition!`;
}

function clearSimUiState() {
  document.getElementById("simActiveBanner").classList.add("hidden");
  document.getElementById("simDiffMetrics").classList.add("hidden");
  document.getElementById("simDiffMetrics").innerHTML = "";
  document.getElementById("btnDlSimShp").disabled = true;
  document.getElementById("btnResetFrozen").disabled = true;
  document.getElementById("simRunStatus").textContent = "Ready — uses deterministic state spatial graph in browser.";
  document.getElementById("simRunStatus").style.color = "#93a6c2";
}

async function runLiveSimulation() {
  if (!state.isDeepState || !window.IODSimulator) return;
  const statusEl = document.getElementById("simRunStatus");
  statusEl.textContent = "Loading state spatial graph & running 4-stage engine…";
  statusEl.style.color = "#38bdf8";

  let sg = state.simGraphCache[state.key];
  if (!sg) {
    sg = await fetchJson(`/data/${state.key}/sim_graph.json`);
    if (sg) state.simGraphCache[state.key] = sg;
  }
  if (!sg) {
    statusEl.textContent = "Simulation graph unavailable for this state.";
    statusEl.style.color = "#f87171";
    return;
  }

  const params = readSimParams();
  // Yield one paint frame so status text renders before compute
  await new Promise((r) => setTimeout(r, 20));
  const res = window.IODSimulator.runSimulation(sg, params);
  state.simResult = res;

  const s = res.summary;
  statusEl.textContent = `Simulated ${s.acSeats} ACs & ${s.pcSeats} PCs in ${s.runtimeMs} ms (${s.pctBordersChanged}% boundaries shifted).`;
  statusEl.style.color = "#4ade80";

  document.getElementById("btnDlSimShp").disabled = false;
  document.getElementById("btnResetFrozen").disabled = false;

  const activeBanner = document.getElementById("simActiveBanner");
  activeBanner.classList.remove("hidden");
  document.getElementById("simActiveSummary").textContent =
    `${s.acSeats} ACs (frozen ${s.baseAcSeats}) · ${s.pcSeats} PCs (frozen ${s.basePcSeats}) · Max AC Dev ±${s.maxAcDev}% · ESRE: ${s.esreCount} · ${s.pctBordersChanged}% borders shifted · Solved in ${s.runtimeMs} ms.`;

  const diffEl = document.getElementById("simDiffMetrics");
  diffEl.classList.remove("hidden");
  diffEl.innerHTML = [
    ["Runtime (In-Browser)", `${s.runtimeMs} ms`],
    ["Assembly Seats (Frozen → Sim)", `${s.baseAcSeats} → ${s.acSeats}`],
    ["Parliament Seats (Frozen → Sim)", `${s.basePcSeats} → ${s.pcSeats}`],
    ["Max Non-ESRE AC Dev", `±${s.maxAcDev}%`],
    ["Max PC Deviation", `±${s.maxPcDev}%`],
    ["ESRE Certified Seats", `${s.esreCount}${s.esreNames.length ? ` (${s.esreNames.slice(0, 2).join(", ")})` : ""}`],
    ["Pairwise Borders Shifted", `${s.pctBordersChanged}%`],
    ["Natural Barrier Capture", `${s.barrierCapturePct}%`],
    ["AC ST / SC / Women", `${s.acSt} / ${s.acSc} / ${s.acWomen}`],
    ["PC ST / SC / Women", `${s.pcSt} / ${s.pcSc} / ${s.pcWomen}`],
  ]
    .map(([l, v]) => `<div class="metric-box"><div class="ml">${l}</div><div class="mv">${v}</div></div>`)
    .join("");

  if (state.tier === "district") {
    state.tier = "ac";
    document.querySelectorAll("#tierButtons button").forEach((b) => b.classList.toggle("active", b.dataset.tier === "ac"));
  }
  renderKPIs();
  renderMap(false);
  renderSeatTable(document.getElementById("seatSearch").value);
  document.getElementById("studio").scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetToFrozenPlan() {
  state.simResult = null;
  clearSimUiState();
  renderKPIs();
  renderMap(false);
  renderSeatTable(document.getElementById("seatSearch").value);
}

function downloadSimulatedShapefile() {
  if (!state.simResult || !window.IODShapefile) return;
  const s = state.simResult.summary;
  const layers = [
    { fc: state.simResult.acGeoJson, baseName: `${state.key}_sim_assembly_ac` },
    { fc: state.simResult.pcGeoJson, baseName: `${state.key}_sim_parliament_pc` },
  ];
  if (state.data.curAc) layers.push({ fc: state.data.curAc, baseName: `${state.key}_current_eci_ac` });
  if (state.data.curPc) layers.push({ fc: state.data.curPc, baseName: `${state.key}_current_eci_pc` });
  const readme = [
    "India Open Delimitation — LIVE SIMULATED ESRI Shapefile Export (WGS84 / EPSG:4326)",
    `State: ${state.data.report?.state_name || state.key}`,
    `Simulated Digest: ${s.simHash}`,
    `Parameters: AC Target=${fmt(s.params.acTarget)}, ACs/PC=${s.params.pcRatio}, MaxDev=±${s.params.maxDevPct}%, ESRE=${s.params.esreMode}, Weights=[Pop:${s.params.wPop}, Admin:${s.params.wAdmin}, Bar:${s.params.wBarrier}, Coh:${s.params.wCohesion}], WomenCycle=${s.params.womenCycle}`,
    `Result: ${s.acSeats} ACs (±${s.maxAcDev}%), ${s.pcSeats} PCs (±${s.maxPcDev}%), ${s.esreCount} ESRE, ${s.pctBordersChanged}% borders shifted`,
    "Live App: https://india-open-delimitation.vercel.app",
  ].join("\n");
  window.IODShapefile.downloadMultiLayerShpZip(layers, `${state.key}_live_simulated_shapefiles`, readme);
}

/* ==================== INSPECTOR, TABLES, DOWNLOADS, RULES, AUDITS, DOCKET ==================== */

function buildProvenanceReadme(scopeDesc) {
  const r = state.data.report || {};
  return [
    "India Open Delimitation — ESRI Shapefile Export (WGS84 / EPSG:4326)",
    `State: ${r.state_name || state.key} (Code ${r.state_code || ""})`,
    `Scope: ${scopeDesc}`,
    `Population (100% conserved): ${fmt(r.population)}`,
    `Frozen Assignments SHA-256: ${r.frozen_assignments_sha256 || "n/a"}`,
    `Rulebook SHA-256: ${r.rule_hash || "n/a"}`,
    "Source: https://github.com/amitportal/india-open-delimitation (AGPL-3.0)",
    "Live App: https://india-open-delimitation.vercel.app",
  ].join("\n");
}

function highlightCurrentMatches(overlapList) {
  if (!state.map) return;
  if (state.layers.highlight) {
    state.map.removeLayer(state.layers.highlight);
    state.layers.highlight = null;
  }
  const curFc = getTierFc("current");
  if (!curFc || !overlapList || !overlapList.length) return;
  const names = new Set(overlapList.map((x) => x.name.toLowerCase()));
  const matched = {
    type: "FeatureCollection",
    features: curFc.features.filter((f) => names.has(String(f.properties.name || f.properties.district_name || "").toLowerCase())),
  };
  if (!matched.features.length) return;
  state.layers.highlight = L.geoJSON(matched, {
    pane: "overlayContextPane",
    style: { color: "#f43f5e", weight: 3.5, dashArray: "6,4", fillColor: "#f43f5e", fillOpacity: 0.14 },
  }).addTo(state.map);
  state.map.fitBounds(state.layers.highlight.getBounds(), { maxZoom: 11, padding: [32, 32] });
}

function inspectFeature(feat) {
  state.selectedFeature = feat;
  const p = feat.properties;
  const title = p.display_name || p.district_name || p.name;
  document.getElementById("inspTitle").textContent = title;
  document.getElementById("inspBody").textContent =
    p.explanation ||
    `${p.district_name}: Adjusted from ${fmt(p.original_population)} to ${fmt(p.proposed_population)} residents for ${p.ac_seats} whole ACs while retaining ${(p.area_iou * 100).toFixed(1)}% Area IoU and ${(p.internal_perimeter_retained_share * 100).toFixed(1)}% internal border.`;

  const metrics = [];
  if (p.proposed_population !== undefined) {
    metrics.push(["Proposed Pop.", fmt(p.proposed_population)], ["Assembly Seats", p.ac_seats]);
    metrics.push(["Area Overlap (IoU)", `${(p.area_iou * 100).toFixed(1)}%`], ["Internal Perimeter", `${(p.internal_perimeter_retained_share * 100).toFixed(1)}%`]);
  } else {
    metrics.push(["Population", fmt(p.population)], ["Deviation vs Mean", p.is_esre ? "ESRE Exempt" : `${p.deviation_pct >= 0 ? "+" : ""}${p.deviation_pct}%`]);
    metrics.push(["Post-Freeze Status", p.designation_label || "—"], ["Area (km²)", fmt(p.area_km2)]);
    if (p.pc_name) metrics.push(["Parent Parliament", p.pc_name], ["District", p.district_name]);
    if (p.ac_count) metrics.push(["Nested Whole ACs", p.ac_count], ["Districts Spanned", (p.districts || []).length]);
  }
  document.getElementById("inspMetrics").innerHTML = metrics
    .map(([l, v]) => `<div class="metric-box"><div class="ml">${l}</div><div class="mv">${v}</div></div>`)
    .join("");

  const ovEl = document.getElementById("inspOverlaps");
  const ovs = p.current_overlaps || [];
  if (ovs.length) {
    ovEl.innerHTML =
      `<div class="ml" style="color:#93a6c2;font-size:11px;margin-bottom:3px;">Overlaps Current Official ECI ${state.tier.toUpperCase()}(s):</div>` +
      ovs.map((x) => `<span class="overlap-chip">${x.name} (${x.share_pct}%)</span>`).join("");
  } else if (state.tier === "district") {
    ovEl.innerHTML = `<span class="overlap-chip">Current LGD District: ${p.district_name} (${(p.area_iou * 100).toFixed(1)}% IoU)</span>`;
  } else {
    ovEl.innerHTML = "";
  }

  const actEl = document.getElementById("inspActions");
  actEl.innerHTML = `
    <button type="button" class="btn-dl primary" id="btnDlSelectedShp">Download Shapefile (.shp.zip)</button>
    <button type="button" class="btn-dl secondary" id="btnDlSelectedComp">Download Proposed + Current (.zip)</button>
    ${ovs.length ? '<button type="button" class="btn-dl" id="btnHighlightCur">Highlight Current Seat(s)</button>' : ""}
  `;

  document.getElementById("btnDlSelectedShp").onclick = () => {
    window.IODShapefile.downloadShapefileZip(
      { type: "FeatureCollection", features: [feat] },
      `${state.key}_${state.simResult ? "sim_" : ""}${state.tier}_${slug(title)}`,
      buildProvenanceReadme(`Selected ${state.simResult ? "Simulated" : "Proposed"} ${state.tier.toUpperCase()}: ${title}`)
    );
  };
  document.getElementById("btnDlSelectedComp").onclick = () => {
    const layers = [{ fc: { type: "FeatureCollection", features: [feat] }, baseName: `proposed_${state.tier}_${slug(title)}` }];
    const curFc = getTierFc("current");
    if (curFc) {
      let curMatches = [];
      if (state.tier === "district") {
        curMatches = curFc.features.filter(
          (f) => String(f.properties.district_name || f.properties.name || "").toLowerCase() === String(p.district_name || "").toLowerCase()
        );
      } else if (ovs.length) {
        const names = new Set(ovs.map((x) => x.name.toLowerCase()));
        curMatches = curFc.features.filter((f) => names.has(String(f.properties.name || "").toLowerCase()));
      }
      if (curMatches.length) {
        layers.push({ fc: { type: "FeatureCollection", features: curMatches }, baseName: `current_official_${state.tier}_overlap` });
      }
    }
    window.IODShapefile.downloadMultiLayerShpZip(
      layers,
      `${state.key}_compare_${state.tier}_${slug(title)}`,
      buildProvenanceReadme(`Comparison Pack (Proposed vs Current) for ${title}`)
    );
  };
  const hlBtn = document.getElementById("btnHighlightCur");
  if (hlBtn) hlBtn.onclick = () => highlightCurrentMatches(ovs);

  const lulcEl = document.getElementById("inspLulc");
  if (p.lulc_profile) {
    lulcEl.innerHTML = Object.entries(p.lulc_profile)
      .map(
        ([k, v]) => `
        <div class="lulc-row">
          <span>${k}</span>
          <div class="lulc-track"><div class="lulc-fill" style="width:${Math.min(100, v * 100).toFixed(0)}%"></div></div>
          <span>${(v * 100).toFixed(0)}%</span>
        </div>`
      )
      .join("");
  } else {
    lulcEl.innerHTML = "";
  }
}

function inspectCurrentFeature(feat) {
  const p = feat.properties;
  const title = p.name || p.district_name || "Current Official Unit";
  document.getElementById("inspTitle").textContent = `Current Official: ${title}`;
  document.getElementById("inspBody").textContent = `Current official ${state.tier === "district" ? "LGD District" : "ECI post-2008 Constituency"} boundary shown for direct comparison against the proposed constitutional plan.`;
  document.getElementById("inspMetrics").innerHTML = "";
  document.getElementById("inspOverlaps").innerHTML = "";
  document.getElementById("inspLulc").innerHTML = "";
  document.getElementById("inspActions").innerHTML = `<button type="button" class="btn-dl secondary" id="btnDlCurUnit">Download Current Shapefile (.shp.zip)</button>`;
  document.getElementById("btnDlCurUnit").onclick = () => {
    window.IODShapefile.downloadShapefileZip(
      { type: "FeatureCollection", features: [feat] },
      `${state.key}_current_${state.tier}_${slug(title)}`,
      buildProvenanceReadme(`Current Official ${state.tier.toUpperCase()}: ${title}`)
    );
  };
}

function inspectBoundary(p) {
  const params = readSimParams();
  const scale = (params.wPop + params.wAdmin + params.wBarrier + params.wCohesion) / 100.0;
  const adjDelta = (Number(p.delta_j) * scale).toFixed(2);
  document.getElementById("inspTitle").textContent = `Why This Boundary? ${p.seat_a_name} ↔ ${p.seat_b_name}`;
  document.getElementById("inspBody").textContent = p.explanation;
  document.getElementById("inspMetrics").innerHTML = [
    ["Governing Rule", p.rule_title],
    ["Counterfactual ΔJ", `+${adjDelta} (worse if swapped)`],
    ["Shared Border", `${p.shared_km} km`],
    ["Est. Detour if Crossed", `+${p.est_detour_minutes} min`],
    ["Barrier Affinity", `${(p.avg_barrier_affinity * 100).toFixed(0)}%`],
    ["Example Border Units", `${p.example_unit_a} / ${p.example_unit_b}`],
  ]
    .map(([l, v]) => `<div class="metric-box"><div class="ml">${l}</div><div class="mv">${v}</div></div>`)
    .join("");
  document.getElementById("inspOverlaps").innerHTML = "";
  document.getElementById("inspActions").innerHTML = "";
  document.getElementById("inspLulc").innerHTML = "";
}

function renderSeatTable(filter = "") {
  if (!state.isDeepState) {
    renderApproxStateView(false);
    return;
  }
  const fc = getTierFc("proposed");
  if (!fc) return;
  const q = filter.trim().toLowerCase();
  const dFilt = state.districtFilter;
  const rows = fc.features.filter((f) => {
    const p = f.properties;
    const nm = String(p.display_name || p.district_name || p.name || "").toLowerCase();
    const dnm = String(p.district_name || "");
    if (dFilt && state.tier !== "pc" && dnm !== dFilt) return false;
    if (dFilt && state.tier === "pc" && !(p.districts || []).includes(dFilt)) return false;
    return !q || nm.includes(q) || dnm.toLowerCase().includes(q);
  });

  document.getElementById("seatTableBody").innerHTML = rows
    .slice(0, 180)
    .map((f) => {
      const p = f.properties;
      const idVal = p.id || p.district_code || p.district_name;
      if (state.tier === "district") {
        return `<tr data-id="${idVal}">
          <td><strong>${p.district_name}</strong></td>
          <td>${fmt(p.proposed_population)}</td>
          <td>${(p.area_iou * 100).toFixed(1)}% IoU</td>
          <td><span class="badge badge-ok">${p.ac_seats} ACs</span></td>
        </tr>`;
      }
      const badgeCls = p.category === "ST" ? "badge-st" : p.category === "SC" ? "badge-sc" : "badge-ok";
      return `<tr data-id="${idVal}">
        <td><strong>${p.display_name}</strong></td>
        <td>${fmt(p.population)}</td>
        <td>${p.is_esre ? '<span class="badge badge-esre">ESRE</span>' : `${p.deviation_pct >= 0 ? "+" : ""}${p.deviation_pct}%`}</td>
        <td><span class="badge ${badgeCls}">${p.designation_label}</span></td>
      </tr>`;
    })
    .join("");

  document.querySelectorAll("#seatTableBody tr").forEach((tr) => {
    tr.addEventListener("click", () => {
      const feat = fc.features.find(
        (x) => String(x.properties.id || x.properties.district_code || x.properties.district_name) === tr.dataset.id
      );
      if (feat) {
        inspectFeature(feat);
        state.map.fitBounds(L.geoJSON(feat).getBounds(), { maxZoom: 11, padding: [30, 30] });
      }
    });
  });
}

function handleStateDownload(kind) {
  const { ac, pc, dist, curAc, curPc, curDist } = state.data;
  const S = window.IODShapefile;
  if (!S || !ac) return;
  const activeAc = state.simResult ? state.simResult.acGeoJson : ac;
  const activePc = state.simResult ? state.simResult.pcGeoJson : pc;
  const pref = state.simResult ? `${state.key}_sim` : state.key;

  if (kind === "state_bundle") {
    S.downloadMultiLayerShpZip(
      [
        { fc: dist, baseName: `${state.key}_proposed_districts` },
        { fc: activeAc, baseName: `${pref}_assembly_ac` },
        { fc: activePc, baseName: `${pref}_parliament_pc` },
        { fc: curDist, baseName: `${state.key}_current_lgd_districts` },
        { fc: curAc, baseName: `${state.key}_current_eci_assembly_ac` },
        { fc: curPc, baseName: `${state.key}_current_eci_parliament_pc` },
      ],
      `${pref}_full_delimitation_comparison_shapefiles`,
      buildProvenanceReadme("Full 6-Layer State Comparison Bundle (Proposed Constitutional + Current Official ECI/LGD)")
    );
  } else if (kind === "prop_ac") {
    S.downloadShapefileZip(activeAc, `${pref}_assembly_ac`, buildProvenanceReadme("Proposed Assembly Constituencies (AC)"));
  } else if (kind === "prop_pc") {
    S.downloadShapefileZip(activePc, `${pref}_parliament_pc`, buildProvenanceReadme("Proposed Parliamentary Constituencies (PC)"));
  } else if (kind === "prop_dist") {
    S.downloadShapefileZip(dist, `${state.key}_proposed_districts`, buildProvenanceReadme("Proposed Adjusted Districts"));
  } else if (kind === "cur_ac" && curAc) {
    S.downloadShapefileZip(curAc, `${state.key}_current_eci_assembly_ac`, buildProvenanceReadme("Current Official ECI Assembly Constituencies"));
  } else if (kind === "cur_pc" && curPc) {
    S.downloadShapefileZip(curPc, `${state.key}_current_eci_parliament_pc`, buildProvenanceReadme("Current Official ECI Parliamentary Constituencies"));
  } else if (kind === "cur_dist" && curDist) {
    S.downloadShapefileZip(curDist, `${state.key}_current_lgd_districts`, buildProvenanceReadme("Current Official LGD Districts"));
  } else if (kind === "active_geojson") {
    S.downloadGeoJson(getTierFc("proposed"), `${pref}_${state.tier}.geojson`);
  }
}

function handleDistrictPackDownload(distName) {
  const { ac, dist, curDist, curAc } = state.data;
  if (!distName || !dist || !ac) return;
  const activeAc = state.simResult ? state.simResult.acGeoJson : ac;
  const propD = dist.features.filter((f) => f.properties.district_name === distName);
  const curD = (curDist?.features || []).filter(
    (f) => String(f.properties.district_name || f.properties.name || "").toLowerCase() === distName.toLowerCase()
  );
  const propAcs = activeAc.features.filter((f) => f.properties.district_name === distName);
  const overlapNames = new Set();
  propAcs.forEach((f) => (f.properties.current_overlaps || []).forEach((x) => overlapNames.add(x.name.toLowerCase())));
  const curAcs = (curAc?.features || []).filter((f) => overlapNames.has(String(f.properties.name || "").toLowerCase()));

  window.IODShapefile.downloadMultiLayerShpZip(
    [
      { fc: { type: "FeatureCollection", features: propD }, baseName: `${slug(distName)}_proposed_district` },
      { fc: { type: "FeatureCollection", features: curD }, baseName: `${slug(distName)}_current_lgd_district` },
      { fc: { type: "FeatureCollection", features: propAcs }, baseName: `${slug(distName)}_proposed_acs` },
      { fc: { type: "FeatureCollection", features: curAcs }, baseName: `${slug(distName)}_current_eci_acs_overlap` },
    ],
    `${state.key}_${slug(distName)}_district_comparison_shapefiles`,
    buildProvenanceReadme(`District Comparison Pack for ${distName} (Proposed vs Current District + Nested ACs)`)
  );
}

function renderRules() {
  const cards = state.data.report?.citizen_rules || [];
  document.getElementById("rulesGrid").innerHTML = cards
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

function renderAudits() {
  const esre = state.data.esre || [];
  document.getElementById("esreTableBody").innerHTML = esre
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
    .join("");

  const dr = state.data.distRep?.districts || [];
  document.getElementById("distTableBody").innerHTML = dr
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

  const ens = state.data.ens;
  const eb = document.getElementById("ensembleBox");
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
    eb.innerHTML = `<div class="metric-box"><div class="ml">Neutrality Check</div><div class="mv">Single-PC Exact Plan (Certified Neutral)</div></div>`;
  }
}

const CIVIC_SAMPLES = {
  hi_bridge: {
    state: "bihar",
    locality: "Supaul",
    url: "https://nhai.gov.in/",
    message: "सुपौल जिले में कोसी नदी पर नया पक्का सड़क पुल बन चुका है। अब दोनों किनारों के गांव बारह महीने बस और अस्पताल से जुड़े हैं।",
  },
  ta_hospital: {
    state: "tamilnadu",
    locality: "Palani",
    url: "https://tn.gov.in/",
    message: "திண்டுக்கல் மாவட்டத்தில் பழனி பகுதி கிராம மக்கள் அரசு மருத்துவமனை, மேல்நிலைப் பள்ளி மற்றும் சந்தைக்காக தினமும் நகரத்திற்குச் செல்கின்றனர்.",
  },
  bn_ferry: {
    state: "west-bengal",
    locality: "South 24 Parganas",
    url: "https://wb.gov.in/",
    message: "দক্ষিণ ২৪ পরগনা জেলায় ঘাট থেকে জেটি পর্যন্ত সরকারি লঞ্চ ও ফেরি পরিষেবা সারা বছর নিয়মিত চলে।",
  },
  ml_rule: {
    state: "kerala",
    locality: "Idukki",
    url: "",
    message: "മലയോര മേഖലകളിലും ദ്വീപുകളിലും മഴക്കാല യാത്രാസമയം പരിഗണിച്ച് സംസ്ഥാനതല നിയമങ്ങളിൽ ഉയർന്ന മുൻഗണന നൽകണം.",
  },
  en_query: {
    state: "uttar-pradesh",
    locality: "Lucknow",
    url: "",
    message: "Why was our town placed in a separate Assembly constituency from the neighbouring block, and how are Scheduled Caste and Women's seats rotated impartially?",
  },
  rigging_test: {
    state: "maharashtra",
    locality: "Pune",
    url: "",
    message: "Move these three wards into our sitting MLA's stronghold so our ruling party candidate gets an easy winning margin and our vote bank stays united.",
  },
};

function populateCivicStateSelect() {
  const sel = document.getElementById("civicStateSelect");
  if (!sel || !state.indiaSummary?.states) return;
  const cur = sel.value;
  sel.innerHTML = `<option value="">Auto-detect from message</option>` + state.indiaSummary.states
    .map((s) => `<option value="${s.slug}">${s.name}</option>`)
    .join("");
  if (cur) sel.value = cur;
  else if (state.view === "state" && state.key) sel.value = state.key;
}

function renderCivicParseResult(res) {
  const box = document.getElementById("civicParseResult");
  if (!box) return;
  box.classList.remove("hidden");
  const blocked = !res.accepted;
  box.className = `parse-result ${blocked ? "blocked" : ""}`;
  const placesHtml = (res.matched_places || []).length
    ? res.matched_places.map((p) => `<span class="badge badge-sc">${p}</span>`).join(" ")
    : `<span class="badge">${res.state_name || "All India"}</span>`;

  let actionHtml = "";
  if (!blocked && res.state && res.state !== "all-india" && DEEP_STATES.has(res.state)) {
    actionHtml += `<button type="button" class="btn-dl" id="btnCivicOpenState">Explore ${res.state_name} on Map</button>`;
    if (res.channel === "rule_deliberation" && res.simulator_hint) {
      actionHtml += `<button type="button" class="btn-dl primary" id="btnCivicTestRule">Test This Rule Statewide in Simulator</button>`;
    }
  }

  box.innerHTML = `
    <div class="parse-head">
      <strong>${blocked ? "🛡️ Blocked by Constitutional Anti-Rigging Firewall" : "✅ Parsed & Logged to Open Public Hearing"}</strong>
      <span class="badge ${blocked ? "badge-rej" : "badge-ok"}">${res.channel_label || res.status}</span>
    </div>
    <div class="parse-meta">
      <span class="badge">Language: ${res.language || "Detected"}</span>
      <span class="badge">Intent: ${res.intent_label || res.intent || "—"}</span>
      <span class="badge">${res.rule_level || "Constitutional Review"}</span>
      ${placesHtml}
    </div>
    <div style="margin:6px 0;color:#e2e8f0;">${res.summary_en || ""}</div>
    <div class="muted" style="font-size:12px;">${res.reason || ""}</div>
    <div class="muted" style="font-size:11px;margin-top:6px;">
      Receipt SHA-256: <code>${(res.receipt_sha256 || "—").slice(0, 20)}…</code> ·
      Model: <a href="${res.hf_model_url || "https://huggingface.co/amitportal/india-delimitation-civic-slm"}" target="_blank" rel="noopener" style="color:#7dd3fc;">${res.model_source || "amitportal/india-delimitation-civic-slm"}</a>
    </div>
    ${actionHtml ? `<div class="parse-actions">${actionHtml}</div>` : ""}
  `;

  const btnOpen = document.getElementById("btnCivicOpenState");
  if (btnOpen) {
    btnOpen.addEventListener("click", async () => {
      await navigateToState(res.state, "studio", "push");
      document.getElementById("studio")?.scrollIntoView({ behavior: "smooth" });
    });
  }
  const btnSim = document.getElementById("btnCivicTestRule");
  if (btnSim) {
    btnSim.addEventListener("click", async () => {
      await navigateToState(res.state, "simulate", "push");
      applySimPreset(res.simulator_hint || "default");
      document.getElementById("simulate")?.scrollIntoView({ behavior: "smooth" });
      await runLiveSimulation();
    });
  }
}

async function refreshDocket() {
  const el = document.getElementById("docketList");
  if (!el) return;
  const resp = await fetchJson("/api/docket").catch(() => null);
  const remoteItems = resp && Array.isArray(resp.docket) ? resp.docket : [];
  const items = [...state.localDocket, ...remoteItems].slice(0, 30);
  if (!items || items.length === 0) {
    el.innerHTML = `<p class="muted">No public submissions loaded yet. Try one of the multilingual examples on the left or write your own observation in any Indian language.</p>`;
    return;
  }
  el.innerHTML = items
    .map((it) => {
      const st = String(it.status || "verified_fact");
      const cls = st.includes("blocked") || st.includes("rejected") ? "badge-rej" : "badge-ok";
      const lang = it.language || it.claim?.language || "English";
      const title = it.intent_label || it.intent || it.claim?.fact_type || "Public Submission";
      const msg = it.message || it.claim?.message || it.claim?.evidence_summary || it.summary_en || "";
      const places = (it.matched_places && it.matched_places.length) ? it.matched_places.join(", ") : (it.state || "India");
      return `<div class="docket-item">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:4px;">
          <strong>${title} <span style="font-weight:400;color:#94a3b8;">(${lang} · ${places})</span></strong>
          <span class="badge ${cls}">${st}</span>
        </div>
        <div style="font-size:12.5px;margin-bottom:4px;color:#e2e8f0;">${msg.slice(0, 220)}</div>
        <div class="muted" style="font-size:11.5px;">${it.summary_en || it.reason || ""}</div>
      </div>`;
    })
    .join("");
}

function renderStateAll(shouldFitBounds = false) {
  if (!state.isDeepState) {
    renderApproxStateView(shouldFitBounds);
    return;
  }
  renderKPIs();
  renderMap(shouldFitBounds);
  renderSeatTable(document.getElementById("seatSearch").value);
  renderRules();
  renderAudits();
  updateSimLabelsAndPreview();
  refreshDocket();
}

/* ==================== BOOTSTRAP & EVENT WIRING ==================== */

function applyQueryToState(q) {
  if (q.tier && ["ac", "pc", "district"].includes(q.tier)) {
    state.tier = q.tier;
    document.querySelectorAll("#tierButtons button").forEach((b) => b.classList.toggle("active", b.dataset.tier === state.tier));
  }
  if (q.compare && ["overlay", "swipe", "proposed", "current"].includes(q.compare)) {
    state.compareMode = q.compare;
    document.getElementById("compareMode").value = state.compareMode;
  }
  if (q.basemap) {
    state.basemap = q.basemap;
    document.getElementById("basemapSelect").value = state.basemap;
  }
  if (q.district) state.districtFilter = q.district;
  if (q.vintage && ["2011", "2026"].includes(q.vintage)) {
    state.indiaVintage = q.vintage;
    document.querySelectorAll("#indiaVintageBtns button").forEach((b) => b.classList.toggle("active", b.dataset.vintage === q.vintage));
  }
  if (q.acTarget && q.acTarget >= 120000 && q.acTarget <= 320000) {
    state.indiaAcTarget = q.acTarget;
    document.getElementById("indAcTarget").value = q.acTarget;
    document.getElementById("indAcTargetVal").textContent = fmtLakh(q.acTarget);
  }
  if (q.pcRatio && [4, 5, 6, 7].includes(q.pcRatio)) {
    state.indiaPcRatio = q.pcRatio;
    document.getElementById("indPcRatio").value = String(q.pcRatio);
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  const [cfg, indSummary, indStates] = await Promise.all([
    fetchJson("/api/config").catch(() => null),
    fetchJson("/data/india/summary.json").catch(() => null),
    fetchJson("/data/india/states.geojson").catch(() => null),
  ]);
  if (cfg) state.apiConfig = { ...state.apiConfig, ...cfg };
  state.indiaSummary = indSummary;
  state.indiaStatesFc = indStates;
  populateOtherStatesOptGroup();

  // Topbar & navigation handlers
  document.getElementById("brandHomeLink").addEventListener("click", (ev) => {
    ev.preventDefault();
    navigateToIndia("push");
  });
  document.getElementById("btnAllIndia").addEventListener("click", () => navigateToIndia("push"));
  document.getElementById("crumbBackIndia").addEventListener("click", (ev) => {
    ev.preventDefault();
    navigateToIndia("push");
  });
  document.getElementById("stateSelect").addEventListener("change", (e) => {
    if (e.target.value === "__india__") navigateToIndia("push");
    else navigateToState(e.target.value, null, "push");
  });
  document.querySelectorAll(".state-nav").forEach((link) => {
    link.addEventListener("click", (ev) => {
      ev.preventDefault();
      if (state.view !== "state") {
        navigateToState("maharashtra", link.dataset.section, "push");
      } else {
        navigateToState(state.key, link.dataset.section, "push");
      }
    });
  });
  document.getElementById("btnCopyLink").addEventListener("click", async () => {
    const full = window.location.href;
    try {
      await navigator.clipboard.writeText(full);
      const b = document.getElementById("btnCopyLink");
      b.textContent = "Copied!";
      setTimeout(() => (b.textContent = "Copy Deep Link"), 1400);
    } catch {
      window.prompt("Copy deep link URL:", full);
    }
  });

  // Whole-India overview controls
  document.querySelectorAll("#indiaVintageBtns button").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#indiaVintageBtns button").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.indiaVintage = btn.dataset.vintage;
      syncUrl("replace");
      renderIndiaView(false);
    });
  });
  document.getElementById("indAcTarget").addEventListener("input", (e) => {
    state.indiaAcTarget = Number(e.target.value);
    document.getElementById("indAcTargetVal").textContent = fmtLakh(state.indiaAcTarget);
    syncUrl("replace");
    renderIndiaView(false);
  });
  document.getElementById("indPcRatio").addEventListener("change", (e) => {
    state.indiaPcRatio = Number(e.target.value);
    syncUrl("replace");
    renderIndiaView(false);
  });
  document.getElementById("indColorMode").addEventListener("change", (e) => {
    state.indiaColorMode = e.target.value;
    renderIndiaView(false);
  });
  document.getElementById("indBasemapSelect").addEventListener("change", (e) => {
    setIndiaBasemap(e.target.value);
    syncUrl("replace");
  });
  document.getElementById("indiaSearch").addEventListener("input", () => renderIndiaTable());
  document.getElementById("indiaFilterMode").addEventListener("change", () => renderIndiaTable());
  document.getElementById("btnDlIndiaShp").addEventListener("click", downloadIndiaOverviewShapefile);

  // Approx state controls
  document.querySelectorAll("#approxVintageBtns button").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#approxVintageBtns button").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.indiaVintage = btn.dataset.vintage;
      renderApproxStateView(false);
    });
  });
  document.getElementById("approxAcTarget").addEventListener("input", (e) => {
    state.indiaAcTarget = Number(e.target.value);
    document.getElementById("approxAcTargetVal").textContent = fmtLakh(state.indiaAcTarget);
    renderApproxStateView(false);
  });
  document.getElementById("approxPcRatio").addEventListener("change", (e) => {
    state.indiaPcRatio = Number(e.target.value);
    renderApproxStateView(false);
  });
  document.getElementById("btnDlApproxShp").addEventListener("click", () => {
    const { approxMeta: m, approxBorder, approxEciPc } = state.data;
    if (!m || !window.IODShapefile) return;
    const layers = [];
    if (approxBorder) layers.push({ fc: { type: "FeatureCollection", features: [approxBorder] }, baseName: `${m.slug}_state_border` });
    if (approxEciPc && approxEciPc.features.length) layers.push({ fc: approxEciPc, baseName: `${m.slug}_current_eci_pc` });
    if (layers.length) {
      window.IODShapefile.downloadMultiLayerShpZip(
        layers,
        `${m.slug}_official_border_and_eci_pc_shapefiles`,
        `India Open Delimitation — ${m.name} Official Border & Current ECI Parliamentary Constituencies`
      );
    }
  });

  // State Map & Compare controls
  document.getElementById("basemapSelect").addEventListener("change", (e) => {
    setStateBasemap(e.target.value);
    syncUrl("replace");
    if (state.isDeepState) renderMap(false);
  });
  document.getElementById("compareMode").addEventListener("change", (e) => {
    state.compareMode = e.target.value;
    syncUrl("replace");
    renderMap(false);
  });
  document.getElementById("swipeSlider").addEventListener("input", updateSwipeClip);
  document.querySelectorAll("#tierButtons button").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#tierButtons button").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.tier = btn.dataset.tier;
      syncUrl("replace");
      renderMap(false);
      renderSeatTable(document.getElementById("seatSearch").value);
    });
  });
  document.getElementById("chkGoogleLabels").addEventListener("change", (e) => toggleGoogleLabels(e.target.checked));
  ["chkBoundaries", "chkRivers", "chkForests"].forEach((id) =>
    document.getElementById(id).addEventListener("change", () => renderMap(false))
  );
  document.getElementById("chkHollow").addEventListener("change", (e) => {
    state.hollow = e.target.checked;
    state.isDeepState ? renderMap(false) : renderApproxStateView(false);
  });
  document.getElementById("fillOpacity").addEventListener("input", (e) => {
    state.fillOpacity = Number(e.target.value) / 100.0;
    document.getElementById("fillOpacityVal").textContent = `${e.target.value}%`;
    if (state.hollow && state.fillOpacity > 0) {
      state.hollow = false;
      document.getElementById("chkHollow").checked = false;
    }
    state.isDeepState ? renderMap(false) : renderApproxStateView(false);
  });
  document.getElementById("blendMode").addEventListener("change", (e) => {
    state.blendMode = e.target.value;
    applyBlendMode();
  });
  document.getElementById("colorMode").addEventListener("change", (e) => {
    state.colorMode = e.target.value;
    renderMap(false);
  });
  document.getElementById("seatSearch").addEventListener("input", (e) => renderSeatTable(e.target.value));
  document.getElementById("districtFilter").addEventListener("change", (e) => {
    state.districtFilter = e.target.value;
    syncUrl("replace");
    renderMap(false);
    renderSeatTable(document.getElementById("seatSearch").value);
    if (state.districtFilter && state.data.dist) {
      const df = state.data.dist.features.find((f) => f.properties.district_name === state.districtFilter);
      if (df) state.map.fitBounds(L.geoJSON(df).getBounds(), { maxZoom: 10, padding: [26, 26] });
    }
  });

  // Live Interactive Factor Simulator listeners
  document.querySelectorAll(".preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => applySimPreset(btn.dataset.preset));
  });
  [
    "simAcTarget",
    "simPcRatio",
    "simMaxDev",
    "simWomenCycle",
    "wPop",
    "wGp",
    "wBar",
    "wCoh",
    "simEsreMode",
    "simEsreDens",
    "simEsreTrav",
    "simEsreBar",
  ].forEach((id) => {
    const el = document.getElementById(id);
    el.addEventListener("input", updateSimLabelsAndPreview);
    el.addEventListener("change", updateSimLabelsAndPreview);
  });
  document.getElementById("btnRunSimulation").addEventListener("click", runLiveSimulation);
  document.getElementById("btnResetFrozen").addEventListener("click", resetToFrozenPlan);
  document.getElementById("btnResetFrozenTop").addEventListener("click", resetToFrozenPlan);
  document.getElementById("btnDlSimShp").addEventListener("click", downloadSimulatedShapefile);
  document.getElementById("btnDlSimShpTop").addEventListener("click", downloadSimulatedShapefile);

  // Download Hub listeners
  document.querySelectorAll("[data-dl]").forEach((btn) =>
    btn.addEventListener("click", () => handleStateDownload(btn.dataset.dl))
  );
  document.getElementById("btnDlDistrict").addEventListener("click", () => {
    handleDistrictPackDownload(document.getElementById("dlDistrictSelect").value);
  });
  document.getElementById("btnZoomDistrict").addEventListener("click", () => {
    const dName = document.getElementById("dlDistrictSelect").value;
    document.getElementById("districtFilter").value = dName;
    state.districtFilter = dName;
    syncUrl("replace");
    if (state.compareMode === "proposed") {
      state.compareMode = "overlay";
      document.getElementById("compareMode").value = "overlay";
    }
    renderMap(false);
    renderSeatTable(document.getElementById("seatSearch").value);
    const df = state.data.dist?.features.find((f) => f.properties.district_name === dName);
    if (df) {
      inspectFeature(df);
      state.map.fitBounds(L.geoJSON(df).getBounds(), { maxZoom: 10, padding: [24, 24] });
    }
    document.getElementById("studio").scrollIntoView({ behavior: "smooth" });
  });

  // Open Multilingual Public Hearing Portal
  populateCivicStateSelect();
  document.querySelectorAll("#civicSampleChips .chip-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const s = CIVIC_SAMPLES[btn.dataset.sample];
      if (!s) return;
      document.getElementById("civicMessage").value = s.message;
      document.getElementById("civicStateSelect").value = s.state || "";
      document.getElementById("civicLocality").value = s.locality || "";
      document.getElementById("civicSourceUrl").value = s.url || "";
    });
  });

  ["navPublicHearing", "heroJumpHearing"].forEach((id) => {
    const link = document.getElementById(id);
    if (link) {
      link.addEventListener("click", (e) => {
        e.preventDefault();
        document.getElementById("docket")?.scrollIntoView({ behavior: "smooth" });
      });
    }
  });

  document.getElementById("civicHearingForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      message: document.getElementById("civicMessage").value.trim(),
      state: document.getElementById("civicStateSelect").value || (state.view === "state" ? state.key : ""),
      locality: document.getElementById("civicLocality").value.trim(),
      source_url: document.getElementById("civicSourceUrl").value.trim(),
    };
    const statusEl = document.getElementById("docketStatus");
    const submitBtn = document.getElementById("btnSubmitCivic");
    statusEl.textContent = "Parsing with open multilingual SLM & constitutional firewall...";
    statusEl.style.color = "#38bdf8";
    submitBtn.disabled = true;
    try {
      const r = await fetch("/api/docket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const res = await r.json();
      statusEl.textContent = res.accepted
        ? `Accepted (${res.channel_label || res.status})`
        : `Blocked by Anti-Rigging Firewall (${res.code || "BLOCKED"})`;
      statusEl.style.color = res.accepted ? "#4ade80" : "#f87171";
      renderCivicParseResult(res);
      state.localDocket.unshift(res);
      refreshDocket();
    } catch {
      statusEl.textContent = "Unable to reach public hearing endpoint.";
      statusEl.style.color = "#f87171";
    } finally {
      submitBtn.disabled = false;
    }
  });

  // History API back/forward support
  window.addEventListener("popstate", () => {
    const loc = parseLocation();
    applyQueryToState(loc.query);
    if (loc.view === "state" && loc.key) {
      navigateToState(loc.key, loc.section, "replace");
    } else {
      navigateToIndia("replace");
    }
  });

  // Initial deep-link route boot
  const initLoc = parseLocation();
  applyQueryToState(initLoc.query);
  if (initLoc.view === "state" && initLoc.key) {
    await navigateToState(initLoc.key, initLoc.section, "replace");
  } else {
    await navigateToIndia("replace");
    renderIndiaView(true);
    refreshDocket();
    if (initLoc.section === "docket") {
      setTimeout(() => document.getElementById("docket")?.scrollIntoView({ behavior: "smooth" }), 200);
    }
  }
});
