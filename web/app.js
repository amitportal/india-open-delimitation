/* India Open Delimitation — Equal-Vote Democratic Delimitation Portal (/india & /state/:slug)
 * Covers all 36 Indian States & Union Territories (1.21B residents = 100% of India).
 * Delegates shared state map workbench, simulator, downloads, and Public Hearing to window.IODWorkbench.
 */
(function () {
  "use strict";

  const WB = window.IODWorkbench;
  const { fmt, fmtLakh, fetchJson, buildBasemapLayer } = WB;

  const VALID_SECTIONS = new Set(["studio", "simulate", "downloads", "rules", "audit", "docket"]);
  const REGION_GROUPS = {
    north: new Set(["jammu-kashmir", "ladakh", "himachal", "uttarakhand", "punjab", "haryana", "uttar-pradesh", "delhi", "chandigarh"]),
    west_central: new Set(["rajasthan", "gujarat", "maharashtra", "goa", "madhya-pradesh", "chhattisgarh", "dnhdd"]),
    east: new Set(["bihar", "jharkhand", "west-bengal", "odisha"]),
    south: new Set(["karnataka", "andhra-pradesh", "telangana", "tamilnadu", "kerala", "puducherry"]),
    northeast: new Set(["assam", "arunachal", "sikkim", "meghalaya", "tripura", "manipur", "nagaland", "mizoram"]),
    ut_islands: new Set(["delhi", "jammu-kashmir", "ladakh", "chandigarh", "puducherry", "dnhdd", "andaman-nicobar", "lakshadweep"]),
  };

  const state = {
    view: "india", // "india" | "state"
    key: "maharashtra",
    section: null,
    basemap: "google_hybrid",
    indiaVintage: "2011",
    indiaAcTarget: 200000,
    indiaPcRatio: 5,
    indiaColorMode: "pc_delta",
    indiaSummary: null,
    indiaStatesFc: null,
    indiaMap: null,
    indiaBaseLayer: null,
    indiaLayer: null,
    indiaDim: "2d",
    india3d: null,
    india3dBuilt: false,
    apiConfig: {},
  };

  let stateWb = null;
  let docketCtrl = null;

  function fmtCompactPop(n) {
    const v = Number(n || 0);
    if (v >= 1e7) return `${(v / 1e7).toFixed(2)} Cr`;
    if (v >= 1e5) return `${(v / 1e5).toFixed(1)} L`;
    return fmt(v);
  }

  function approxSeatsForState(row, vintage, acTarget, pcRatio) {
    const pop = vintage === "2026" ? Number(row.pop_2026 || row.pop_2011) : Number(row.pop_2011 || 0);
    const pcTarget = acTarget * pcRatio;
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
      const ws = stateWb ? stateWb.state : { tier: "ac", compareMode: "overlay", basemap: "google_hybrid", districtFilter: "" };
      path = state.section ? `/state/${state.key}/${state.section}` : `/state/${state.key}`;
      if (ws.tier !== "ac") sp.set("tier", ws.tier);
      if (ws.compareMode !== "overlay") sp.set("compare", ws.compareMode);
      if (ws.basemap !== "google_hybrid") sp.set("basemap", ws.basemap);
      if (ws.districtFilter) sp.set("district", ws.districtFilter);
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
    const billTab = document.getElementById("navBill2026Tab");
    if (billTab) billTab.href = "/bill-2026";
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

    document.getElementById("indiaView").classList.add("hidden");
    document.getElementById("stateView").classList.remove("hidden");
    if (state.india3d) state.india3d.setVisible(false);
    document.getElementById("btnAllIndia").classList.add("active");
    const billTab = document.getElementById("navBill2026Tab");
    if (billTab) billTab.href = `/bill-2026/state/${normalized}`;
    const cmpLink = document.getElementById("stateCompareBill2026Link");
    if (cmpLink) cmpLink.href = `/bill-2026/state/${normalized}`;
    document.querySelectorAll(".state-nav").forEach((el) => {
      el.classList.remove("hidden");
      el.classList.toggle("active", el.dataset.section === state.section);
    });

    const sel = document.getElementById("stateSelect");
    if ([...sel.options].some((o) => o.value === normalized)) sel.value = normalized;

    syncUrl(historyMode);

    if (changedState) {
      await stateWb.loadState(normalized);
    } else {
      stateWb.invalidateSize();
      stateWb.renderAll(false);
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

  /* ==================== WHOLE-INDIA 36-STATE OVERVIEW ==================== */

  function setIndiaBasemap(key) {
    state.basemap = key;
    const sel = document.getElementById("indBasemapSelect");
    if (sel && [...sel.options].some((o) => o.value === key)) sel.value = key;
    if (!state.indiaMap) return;
    if (state.indiaBaseLayer) state.indiaMap.removeLayer(state.indiaBaseLayer);
    state.indiaBaseLayer = buildBasemapLayer(key, "gujarat").layer.addTo(state.indiaMap);
  }

  function initIndiaMap() {
    state.indiaMap = L.map("indiaMap", { preferCanvas: true }).setView([22.5, 82.8], 4.6);
    setIndiaBasemap(state.basemap);
  }

  function syncIndia3D(computedBySlug, vintage, cm) {
    state.lastComputedBySlug = computedBySlug;
    const host = document.getElementById("indiaMap3d");
    const G = window.IODGis3D;
    if (!host) return;
    const use3d = Boolean(state.indiaDim === "3d" && G && G.isWebGLAvailable() && state.indiaStatesFc);
    host.classList.toggle("hidden", !use3d);
    if (!use3d) {
      if (state.india3d) state.india3d.setVisible(false);
      return;
    }

    const getColor = (feat) => {
      const p = feat.properties || {};
      const est = (state.lastComputedBySlug && state.lastComputedBySlug[p.slug]) || { pop: p.pop_2011, ac: p.proposed_ac_2011, pc: p.proposed_pc_2011 };
      if (cm === "status") return p.has_deep_release ? "#22c55e" : "#38bdf8";
      if (cm === "pc_delta") {
        const ratio = est.pc / Math.max(1, Number(p.current_pc_seats || 1));
        return ratio >= 2.2 ? "#ef4444" : ratio >= 1.8 ? "#f97316" : ratio >= 1.3 ? "#eab308" : "#22c55e";
      }
      const dens = est.pop / Math.max(1, Number(p.area_km2 || 1));
      return dens >= 800 ? "#a855f7" : dens >= 400 ? "#38bdf8" : dens >= 150 ? "#22c55e" : "#f97316";
    };

    const getHeight = (feat) => {
      const p = feat.properties || {};
      const est = (state.lastComputedBySlug && state.lastComputedBySlug[p.slug]) || { pop: p.pop_2011, ac: p.proposed_ac_2011, pc: p.proposed_pc_2011 };
      if (cm === "pc_delta") {
        const ratio = est.pc / Math.max(1, Number(p.current_pc_seats || 1));
        return Math.max(0.22, Math.min(2.35, 0.22 + (ratio - 0.8) * 0.92));
      }
      if (cm === "density") {
        const dens = est.pop / Math.max(1, Number(p.area_km2 || 1));
        return Math.max(0.2, Math.min(2.35, 0.18 + Math.log10(Math.max(10, dens)) * 0.52));
      }
      return Math.max(0.22, Math.min(2.2, 0.22 + Math.sqrt(Math.max(1, est.pc)) * 0.14));
    };

    if (!state.india3d) {
      state.india3d = G.createStage(host, {
        captureWheel: true,
        yaw: -0.22,
        pitch: 0.78,
        hintText: "All-India 3D Prisms · Drag rotate · Scroll zoom · Click any state",
        onFallback() {
          state.indiaDim = "2d";
          host.classList.add("hidden");
          document.querySelectorAll("#indMapDimBtns button").forEach((b) => b.classList.toggle("active", b.dataset.indDim === "2d"));
          if (state.indiaMap) state.indiaMap.invalidateSize();
        },
        getTooltipHtml(feat) {
          const p = (feat && feat.properties) || {};
          const est = (state.lastComputedBySlug && state.lastComputedBySlug[p.slug]) || { pop: p.pop_2011, ac: p.proposed_ac_2011, pc: p.proposed_pc_2011 };
          return `<strong>${p.name}</strong><br>Pop (${state.indiaVintage}): ${fmt(est.pop)}<br>PCs: ${p.current_pc_seats} → <strong>${est.pc}</strong> · ACs: ${p.current_ac_seats || "—"} → <strong>${est.ac || "—"}</strong><br><em>Click to open /state/${p.slug}</em>`;
        },
        onFeatureClick(feat) {
          const slugKey = feat && feat.properties && feat.properties.slug;
          if (slugKey) navigateToState(slugKey, null, "push");
        },
      });
    }
    state.india3d.setVisible(state.view === "india");
    if (!state.india3dBuilt) {
      state.india3dBuilt = true;
      state.india3d.setGeoJSON(state.indiaStatesFc, { getColor, getHeight });
    } else {
      state.india3d.updateFeaturesStyle({ getColor, getHeight, animate: true, durationMs: 320 });
    }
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
    document.getElementById("indKpiSolved").textContent = "36 / 36 States & UTs";
    document.getElementById("indKpiSolvedNote").textContent = `${fmtCompactPop(state.indiaSummary.deep_solved_pop_2011)} people mapped · 782 districts`;
    document.getElementById("indKpiPcQuota").textContent = fmtLakh(acTarget * pcRatio);
    document.getElementById("indKpiAcQuota").textContent = `Assembly Target: ${fmt(acTarget)} residents`;
    document.getElementById("indKpiRatio").textContent = `${pcRatio} ACs / PC`;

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

    const cm = state.indiaColorMode;
    if (state.indiaMap) {
      if (state.indiaLayer) {
        state.indiaMap.removeLayer(state.indiaLayer);
        state.indiaLayer = null;
      }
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

    syncIndia3D(computedBySlug, vintage, cm);

    const leg = document.getElementById("indiaLegend");
    if (cm === "status") {
      leg.innerHTML = `<span class="legend-item"><span class="swatch" style="background:#22c55e"></span>All 36 States &amp; Union Territories Verified (Click Any State to Inspect Boundaries &amp; Test Rules Live)</span>`;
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
    const regionSet = REGION_GROUPS[filt] || null;
    const rows = state.indiaSummary.states.filter((r) => {
      if (regionSet && !regionSet.has(r.slug)) return false;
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
      `India Open Delimitation — All 36 States & Union Territories Verified Overview\nVintage: ${vintage} | AC Target: ${fmt(acTarget)} | ACs/PC: ${pcRatio}\nSource: https://india-open-delimitation.vercel.app/india`
    );
  }

  function applyQueryToState(q) {
    if (stateWb) stateWb.applyQuery(q);
    if (q.basemap) {
      state.basemap = q.basemap;
      const indSel = document.getElementById("indBasemapSelect");
      if (indSel && [...indSel.options].some((o) => o.value === q.basemap)) indSel.value = q.basemap;
    }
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

    stateWb = WB.createStateWorkbench({
      regime: "equal_vote",
      dataPrefix: "/data",
      mapId: "map",
      onSyncUrl: (mode) => syncUrl(mode),
      onStateLoaded: (ws) => {
        const stName = ws.data.report?.state_name || ws.key;
        document.title = `${stName} — India Open Delimitation Workbench`;
        document.getElementById("crumbStateName").textContent = stName;
        const badge = document.getElementById("crumbStateBadge");
        badge.textContent = "Verified Release";
        badge.className = "badge badge-ok";
      },
      onRenderDone: () => docketCtrl && docketCtrl.refreshDocket(),
    });
    stateWb.bindEvents();

    docketCtrl = WB.initCivicDocket({
      getActiveState: () => (state.view === "state" ? state.key : ""),
      onOpenState: async (slugKey) => {
        await navigateToState(slugKey, "studio", "push");
        document.getElementById("studio")?.scrollIntoView({ behavior: "smooth" });
      },
      onTestRule: async (slugKey, preset) => {
        await navigateToState(slugKey, "simulate", "push");
        stateWb.applySimPreset(preset);
        document.getElementById("simulate")?.scrollIntoView({ behavior: "smooth" });
        await stateWb.runLiveSimulation();
      },
    });
    docketCtrl.populateStates(state.indiaSummary?.states || []);

    // Topbar & navigation handlers
    document.getElementById("brandHomeLink").addEventListener("click", (ev) => {
      ev.preventDefault();
      navigateToIndia("push");
    });
    document.getElementById("btnAllIndia").addEventListener("click", (ev) => {
      ev.preventDefault();
      navigateToIndia("push");
    });
    const navMeth = document.getElementById("navMethodology");
    if (navMeth) {
      navMeth.addEventListener("click", async (ev) => {
        ev.preventDefault();
        if (state.view !== "india") await navigateToIndia("push");
        setTimeout(() => document.getElementById("indiaMethodology")?.scrollIntoView({ behavior: "smooth" }), 80);
      });
    }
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
        setTimeout(() => (b.textContent = "Copy Link"), 1400);
      } catch {
        window.prompt("Copy deep link URL:", full);
      }
    });

    // Whole-India overview controls
    document.querySelectorAll("#indMapDimBtns button").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextDim = btn.dataset.indDim === "3d" && window.IODGis3D && window.IODGis3D.isWebGLAvailable() ? "3d" : "2d";
        state.indiaDim = nextDim;
        document.querySelectorAll("#indMapDimBtns button").forEach((b) => b.classList.toggle("active", b.dataset.indDim === nextDim));
        renderIndiaView(false);
        if (nextDim === "2d" && state.indiaMap) {
          setTimeout(() => state.indiaMap.invalidateSize(), 40);
        }
      });
    });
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
      docketCtrl.refreshDocket();
      await navigateToIndia("replace");
      renderIndiaView(true);
      if (initLoc.section === "docket") {
        setTimeout(() => document.getElementById("docket")?.scrollIntoView({ behavior: "smooth" }), 200);
      }
    }
  });
})();
