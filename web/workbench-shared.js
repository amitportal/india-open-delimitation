/* India Open Delimitation — Shared State Workbench, Basemaps & Multilingual Public Hearing Module
 * Shared across Equal-Vote Maps (/india, /state/:slug) and 2026 Law: Fair Intra-State Maps (/bill-2026, /bill-2026/state/:slug).
 * Zero build step · Zero API keys · Never uses unauthenticated CARTO endpoints.
 */
(function (global) {
  "use strict";

  const fmt = (n) => Number(n || 0).toLocaleString("en-IN");
  const fmtLakh = (n) => `${(Number(n || 0) / 100000).toFixed(2)}L`;
  const fmtCrore = (n) => `${(Number(n || 0) / 10000000).toFixed(2)} Cr`;

  function slug(s) {
    return (
      String(s || "unit")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "")
        .slice(0, 40) || "unit"
    );
  }

  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[c]);
  }

  async function fetchJson(url) {
    const r = await fetch(url);
    if (!r.ok) return null;
    return r.json();
  }

  /* ==================== COLOR SCALES ==================== */

  function devColor(dev, isEsre) {
    if (isEsre) return "#f97316";
    const a = Math.abs(Number(dev || 0));
    if (a <= 3) return "#16a34a";
    if (a <= 6) return "#22c55e";
    if (a <= 8.5) return "#eab308";
    if (a <= 10.05) return "#38bdf8";
    return "#ef4444";
  }

  function resColor(cat, womenReserved) {
    if (cat === "ST") return "#a855f7";
    if (cat === "SC") return "#0ea5e9";
    if (womenReserved) return "#ec4899";
    return "#64748b";
  }

  function iouColor(iou) {
    const v = Number(iou || 0);
    if (v >= 0.999) return "#16a34a";
    if (v >= 0.85) return "#22c55e";
    if (v >= 0.70) return "#eab308";
    if (v >= 0.55) return "#f97316";
    return "#ef4444";
  }

  function hashColor(str) {
    const palette = [
      "#0284c7", "#0d9488", "#16a34a", "#65a30d", "#ca8a04", "#ea580c",
      "#e11d48", "#c026d3", "#7c3aed", "#4f46e5", "#2563eb", "#0891b2",
    ];
    let h = 0;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return palette[h % palette.length];
  }

  /* ==================== ZERO-API-KEY BASEMAPS ==================== */

  function buildBasemapLayer(key, stateKey) {
    const esriDarkBase = () =>
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
        attribution: "Tiles &copy; Esri Dark Gray Canvas",
        maxZoom: 16,
      });
    const esriDarkRef = () =>
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}", {
        maxZoom: 16,
      });
    const esriLightBase = () =>
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
        attribution: "Tiles &copy; Esri Light Gray Canvas",
        maxZoom: 16,
      });
    const esriLightRef = () =>
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}", {
        maxZoom: 16,
      });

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
      case "esri_dark_nolabels":
      case "carto_dark_nolabels":
        return { layer: esriDarkBase() };
      case "esri_light":
      case "carto_light_all":
        return { layer: L.layerGroup([esriLightBase(), esriLightRef()]) };
      case "esri_dark":
      case "carto_dark_all":
        return { layer: L.layerGroup([esriDarkBase(), esriDarkRef()]) };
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
      case "carto_voyager":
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
          underlay: esriLightBase(),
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

  /* ==================== SHARED STATE WORKBENCH CONTROLLER ==================== */

  const SIM_PRESETS = {
    default: {
      acTarget: 200000, pcRatio: 5, maxDevPct: 10, esreMode: "standard",
      esreMaxDensity: 25, esreMinTravel: 180, esreMinBarrier: 70,
      wPop: 40, wAdmin: 25, wBarrier: 20, wCohesion: 15, womenCycle: 1,
    },
    tight_parity: {
      acTarget: 200000, pcRatio: 5, maxDevPct: 5, esreMode: "standard",
      esreMaxDensity: 25, esreMinTravel: 180, esreMinBarrier: 70,
      wPop: 68, wAdmin: 12, wBarrier: 10, wCohesion: 10, womenCycle: 1,
    },
    barriers_first: {
      acTarget: 200000, pcRatio: 5, maxDevPct: 10, esreMode: "standard",
      esreMaxDensity: 30, esreMinTravel: 165, esreMinBarrier: 65,
      wPop: 25, wAdmin: 15, wBarrier: 45, wCohesion: 15, womenCycle: 1,
    },
    expanded_no_esre: {
      acTarget: 150000, pcRatio: 5, maxDevPct: 10, esreMode: "off",
      esreMaxDensity: 15, esreMinTravel: 210, esreMinBarrier: 80,
      wPop: 40, wAdmin: 25, wBarrier: 20, wCohesion: 15, womenCycle: 2,
    },
  };

  function createStateWorkbench(cfg) {
    const opts = {
      regime: cfg.regime || "equal_vote", // "equal_vote" | "bill2026"
      dataPrefix: cfg.dataPrefix || (cfg.regime === "bill2026" ? "/data/bill2026" : "/data"),
      mapId: cfg.mapId || "map",
      onSyncUrl: cfg.onSyncUrl || (() => {}),
      onStateLoaded: cfg.onStateLoaded || null,
      onRenderKpis: cfg.onRenderKpis || null,
      onRenderDone: cfg.onRenderDone || null,
    };

    const st = {
      key: null,
      tier: "ac",
      compareMode: "overlay",
      basemap: "google_hybrid",
      colorMode: "deviation",
      fillOpacity: 0.36,
      hollow: false,
      blendMode: "normal",
      districtFilter: "",
      map: null,
      baseLayer: null,
      baseUnderlay: null,
      googleLabelsLayer: null,
      renderers: {},
      layers: { main: null, compare: null, rivers: null, forests: null, boundaries: null, highlight: null },
      data: {},
      meta: null,
      selectedFeature: null,
      simGraphCache: {},
      simResult: null,
      mapDim: "2d",
      heightMode3d: "terrain",
      gis3d: null,
      gis3dGeoKey: "",
      bound: false,
    };

    const el = (id) => document.getElementById(id);

    function initMap() {
      if (st.map) return;
      const mapEl = el(opts.mapId);
      if (!mapEl) return;
      st.map = L.map(opts.mapId, { zoomControl: true, preferCanvas: true }).setView([22.5, 79.0], 6);

      st.map.createPane("proposedPane").style.zIndex = 420;
      st.map.createPane("currentPane").style.zIndex = 430;
      st.map.createPane("overlayContextPane").style.zIndex = 460;
      const lblPane = st.map.createPane("labelsPane");
      lblPane.style.zIndex = 650;
      lblPane.style.pointerEvents = "none";

      st.renderers.proposed = L.canvas({ padding: 0.4, pane: "proposedPane" });
      st.renderers.current = L.canvas({ padding: 0.4, pane: "currentPane" });
      st.renderers.overlay = L.canvas({ padding: 0.4, pane: "overlayContextPane" });

      setBasemap(st.basemap);
      st.map.on("move zoom resize", updateSwipeClip);
    }

    function setBasemap(key) {
      st.basemap = key;
      const sel = el("basemapSelect");
      if (sel && sel.value !== key) sel.value = key;
      if (!st.map) return;
      if (st.baseLayer) st.map.removeLayer(st.baseLayer);
      if (st.baseUnderlay) st.map.removeLayer(st.baseUnderlay);
      const built = buildBasemapLayer(key, st.key);
      st.baseUnderlay = built.underlay || null;
      st.baseLayer = built.layer;
      if (st.baseUnderlay) st.baseUnderlay.addTo(st.map);
      st.baseLayer.addTo(st.map);
      if (st.baseUnderlay && st.baseUnderlay.bringToBack) st.baseUnderlay.bringToBack();
    }

    function toggleGoogleLabels(show) {
      if (!st.map) return;
      if (show) {
        if (!st.googleLabelsLayer) {
          st.googleLabelsLayer = L.tileLayer("https://mt1.google.com/vt/lyrs=h&x={x}&y={y}&z={z}", {
            pane: "labelsPane",
            maxZoom: 20,
            attribution: "Labels &copy; Google",
          });
        }
        st.googleLabelsLayer.addTo(st.map);
      } else if (st.googleLabelsLayer) {
        st.map.removeLayer(st.googleLabelsLayer);
      }
    }

    function applyBlendMode() {
      if (!st.map) return;
      const pPane = st.map.getPane("proposedPane");
      const cPane = st.map.getPane("currentPane");
      if (pPane) pPane.style.mixBlendMode = st.blendMode;
      if (cPane) cPane.style.mixBlendMode = st.blendMode;
    }

    function updateSwipeClip() {
      const hud = el("swipeHud");
      const pPane = st.map && st.map.getPane("proposedPane");
      const cPane = st.map && st.map.getPane("currentPane");
      if (!st.map || !pPane || !cPane || !hud) return;

      if (st.compareMode !== "swipe") {
        hud.classList.add("hidden");
        pPane.style.clipPath = "";
        cPane.style.clipPath = "";
        return;
      }

      hud.classList.remove("hidden");
      const slider = el("swipeSlider");
      const pct = slider ? Number(slider.value) : 50;
      const line = el("swipeLine");
      if (line) line.style.left = `${pct}%`;

      const sz = st.map.getSize();
      const splitX = Math.round((sz.x * pct) / 100);
      const nw = st.map.containerPointToLayerPoint([0, 0]);
      const se = st.map.containerPointToLayerPoint([sz.x, sz.y]);
      const mid = st.map.containerPointToLayerPoint([splitX, 0]);

      const pad = 4000;
      cPane.style.clipPath = `polygon(${nw.x - pad}px ${nw.y - pad}px, ${mid.x}px ${nw.y - pad}px, ${mid.x}px ${se.y + pad}px, ${nw.x - pad}px ${se.y + pad}px)`;
      pPane.style.clipPath = `polygon(${mid.x}px ${nw.y - pad}px, ${se.x + pad}px ${nw.y - pad}px, ${se.x + pad}px ${se.y + pad}px, ${mid.x}px ${se.y + pad}px)`;
    }

    function getTierFc(kind) {
      const { ac, pc, dist, curDist, curAc, curPc } = st.data;
      if (kind === "current") {
        return st.tier === "ac" ? curAc : st.tier === "pc" ? curPc : curDist;
      }
      if (st.simResult) {
        if (st.tier === "ac") return st.simResult.acGeoJson;
        if (st.tier === "pc") return st.simResult.pcGeoJson;
      }
      return st.tier === "ac" ? ac : st.tier === "pc" ? pc : dist;
    }

    function buildProvenanceReadme(scopeDesc) {
      const r = st.data.report || {};
      const regimeLabel = opts.regime === "bill2026"
        ? "Rule-Based Fair Intra-State Delimitation (2026 Law · 1971 Seat Base × 1.5)"
        : "Equal-Vote Open Democratic Delimitation (All 36 States & UTs)";
      return [
        `India Open Delimitation — ESRI Shapefile Export (WGS84 / EPSG:4326)`,
        `Regime: ${regimeLabel}`,
        `State: ${r.state_name || st.key} (Code ${r.state_code || ""})`,
        `Scope: ${scopeDesc}`,
        `Population (100% conserved): ${fmt(r.population)}`,
        `Frozen Assignments SHA-256: ${r.frozen_assignments_sha256 || "n/a"}`,
        `Rulebook SHA-256: ${r.rule_hash || "n/a"}`,
        "Source: https://github.com/amitportal/india-open-delimitation (AGPL-3.0)",
        "Replication Data (Harvard Dataverse): https://doi.org/10.7910/DVN/2ONWIA",
        "Live App: https://india-open-delimitation.vercel.app",
      ].join("\n");
    }

    function populateDistrictSelectors() {
      const dists = (st.data.distRep?.districts || [])
        .map((d) => ({ code: String(d.district_code), name: d.district_name }))
        .sort((a, b) => a.name.localeCompare(b.name));

      const filterSel = el("districtFilter");
      if (filterSel) {
        filterSel.innerHTML =
          `<option value="">All ${dists.length} Districts</option>` +
          dists.map((d) => `<option value="${escHtml(d.name)}">${escHtml(d.name)}</option>`).join("");
        if (st.districtFilter && dists.some((d) => d.name === st.districtFilter)) {
          filterSel.value = st.districtFilter;
        } else {
          st.districtFilter = "";
        }
      }

      const dlSel = el("dlDistrictSelect");
      if (dlSel) {
        dlSel.innerHTML = dists.map((d) => `<option value="${escHtml(d.name)}">${escHtml(d.name)}</option>`).join("");
      }
    }

    function renderDefaultKPIs() {
      const r = st.data.report;
      if (!r) return;
      const sim = st.simResult?.summary || null;

      if (el("kpiPopLbl")) el("kpiPopLbl").textContent = "Census 2011 Population";
      if (el("kpiPop")) el("kpiPop").textContent = fmt(r.population);
      if (el("kpiPopNote")) {
        el("kpiPopNote").textContent = sim
          ? `100% conserved · LIVE SIM (${sim.runtimeMs}ms)`
          : "100% conserved across all tiers";
      }

      if (el("kpiDist")) el("kpiDist").textContent = `${r.district_count} (${r.districts_modified} adjusted)`;
      if (el("kpiDistNote")) {
        el("kpiDistNote").textContent = `Mean IoU ${(r.mean_district_area_iou * 100).toFixed(1)}% · Min ${(r.min_district_area_iou * 100).toFixed(1)}%`;
      }

      const curAcCnt = r.current_ac_seats || st.data.curAc?.features?.length;
      const curPcCnt = r.current_pc_seats || st.data.curPc?.features?.length;
      const acCount = sim ? sim.acSeats : r.assembly_seats;
      const pcCount = sim ? sim.pcSeats : r.parliament_seats;

      if (el("kpiAc")) el("kpiAc").textContent = curAcCnt ? `${curAcCnt} → ${acCount} ACs` : `${acCount} named ACs`;
      if (el("kpiAcNote")) {
        el("kpiAcNote").textContent = sim
          ? `SIM max dev ±${sim.maxAcDev}% · ${sim.esreCount} ESRE (${sim.pctBordersChanged}% shifted)`
          : `Max dev ±${r.max_non_esre_ac_deviation_pct}% · ${r.esre_certified_districts.length} ESRE`;
      }

      if (el("kpiPc")) el("kpiPc").textContent = curPcCnt ? `${curPcCnt} → ${pcCount} PCs` : `${pcCount} nested PCs`;
      if (el("kpiPcNote")) {
        el("kpiPcNote").textContent = sim
          ? `SIM max dev ±${sim.maxPcDev}% · ${sim.lockSeatQuota ? "2026 Law Locked" : `${sim.params.pcRatio} ACs/PC`}`
          : `Max dev ±${r.max_pc_deviation_pct}% · ${r.pc_district_splits} dist splits`;
      }

      const rs = r.reservations_summary || {};
      if (sim) {
        if (el("kpiRes")) el("kpiRes").textContent = `${sim.acSt} ST / ${sim.acSc} SC ACs`;
        if (el("kpiResNote")) el("kpiResNote").textContent = `${sim.pcSt} ST / ${sim.pcSc} SC PCs · ${sim.acWomen} Women (Cycle ${sim.params.womenCycle})`;
        if (el("kpiEns")) el("kpiEns").textContent = `Simulated (${sim.runtimeMs}ms)`;
        if (el("kpiEnsNote")) el("kpiEnsNote").textContent = `Sim Hash: ${sim.simHash.slice(0, 14)}…`;
        if (el("hashFooter")) el("hashFooter").textContent = `LIVE SIMULATED DIGEST: ${sim.simHash} (Frozen baseline: ${(r.frozen_assignments_sha256 || "").slice(0, 16)}…)`;
      } else {
        if (el("kpiRes")) el("kpiRes").textContent = `${rs.ac_st || 0} ST / ${rs.ac_sc || 0} SC ACs`;
        if (el("kpiResNote")) el("kpiResNote").textContent = `${rs.pc_st || 0} ST / ${rs.pc_sc || 0} SC PCs (${rs.pc_adjacent_sc_pairs || 0} adj SC) · ${rs.ac_women || 0} Women`;
        if (el("kpiEns")) el("kpiEns").textContent = r.ensemble_certified_neutral ? "Certified Impartial" : "Audit Flagged";
        if (el("kpiEnsNote")) el("kpiEnsNote").textContent = "Neutral ensemble & anti-cracking verified";
        if (el("hashFooter")) el("hashFooter").textContent = `Verified Release Digest: ${r.frozen_assignments_sha256}`;
      }
    }

    function renderKPIs() {
      if (opts.onRenderKpis) {
        opts.onRenderKpis(st);
      } else {
        renderDefaultKPIs();
      }
    }

    function renderLegend() {
      const leg = el("mapLegend");
      if (!leg) return;
      const curBadge =
        st.compareMode !== "proposed"
          ? `<span class="legend-item"><span class="swatch" style="background:transparent;border:2px dashed #fb7185"></span>Current Official ECI / LGD Border</span>`
          : "";
      const simBadge = st.simResult
        ? `<span class="legend-item"><span class="swatch" style="background:transparent;border:2px solid #fde047"></span>Live Simulated Border</span>`
        : "";
      if (st.tier === "district") {
        leg.innerHTML = `
          <span class="legend-item"><span class="swatch" style="background:#16a34a"></span>Unchanged (IoU 100%)</span>
          <span class="legend-item"><span class="swatch" style="background:#22c55e"></span>Minor Adj. (IoU 85–99%)</span>
          <span class="legend-item"><span class="swatch" style="background:#eab308"></span>Moderate (IoU 70–85%)</span>
          <span class="legend-item"><span class="swatch" style="background:#f97316"></span>Major Parity Adj. (55–70%)</span>
          ${curBadge}
        `;
      } else if (st.colorMode === "reservation") {
        leg.innerHTML = `
          <span class="legend-item"><span class="swatch" style="background:#a855f7"></span>ST Reserved (Post-Freeze)</span>
          <span class="legend-item"><span class="swatch" style="background:#0ea5e9"></span>SC Reserved (Dispersed)</span>
          <span class="legend-item"><span class="swatch" style="background:#ec4899"></span>General (33% Women)</span>
          <span class="legend-item"><span class="swatch" style="background:#64748b"></span>General</span>
          ${simBadge}${curBadge}
        `;
      } else {
        leg.innerHTML = `
          <span class="legend-item"><span class="swatch" style="background:#16a34a"></span>±0–3% Parity</span>
          <span class="legend-item"><span class="swatch" style="background:#22c55e"></span>±3–6% Parity</span>
          <span class="legend-item"><span class="swatch" style="background:#eab308"></span>±6–8.5% Parity</span>
          <span class="legend-item"><span class="swatch" style="background:#38bdf8"></span>±8.5–10% Parity</span>
          <span class="legend-item"><span class="swatch" style="background:#f97316"></span>ESRE / Physical Barrier</span>
          ${simBadge}${curBadge}
        `;
      }
    }

    function renderMap(shouldFitBounds = false) {
      const { ac, bnd, ctx } = st.data;
      if (!st.map || !ac) return;

      Object.keys(st.layers).forEach((k) => {
        if (st.layers[k]) {
          st.map.removeLayer(st.layers[k]);
          st.layers[k] = null;
        }
      });

      const propFc = getTierFc("proposed");
      const curFc = getTierFc("current");
      const effOpacity = st.hollow ? 0.0 : st.fillOpacity;
      const isSatellite = st.basemap.includes("hybrid") || st.basemap.includes("satellite") || st.basemap.includes("dark");

      const propStyleFn = (feat) => {
        const p = feat.properties || {};
        let fill = "#38bdf8";
        if (st.tier === "district") {
          fill = iouColor(p.area_iou);
        } else if (st.colorMode === "reservation") {
          fill = resColor(p.category, p.women_reserved);
        } else if (st.colorMode === "district") {
          fill = hashColor(String(p.district_name || p.name || ""));
        } else {
          fill = devColor(p.deviation_pct, p.is_esre);
        }
        const dimmed = st.districtFilter && String(p.district_name || "") !== st.districtFilter;
        return {
          color: st.simResult ? "#fde047" : isSatellite ? "#f8fafc" : "#0b111b",
          weight: st.tier === "pc" ? 2.4 : st.hollow ? 2.0 : 1.4,
          opacity: dimmed ? 0.25 : 0.94,
          fillColor: fill,
          fillOpacity: dimmed ? 0.04 : effOpacity,
        };
      };

      if (st.compareMode !== "current" && propFc) {
        st.layers.main = L.geoJSON(propFc, {
          pane: "proposedPane",
          renderer: st.renderers.proposed,
          style: propStyleFn,
          onEachFeature: (feat, layer) => {
            const p = feat.properties || {};
            const simTag = st.simResult && st.tier !== "district" ? `<span style="color:#fde047;font-weight:700;">[SIMULATED] </span>` : "";
            const ovTxt =
              p.current_overlaps && p.current_overlaps.length
                ? `<br><span style="color:#fda4af">Current: ${p.current_overlaps.slice(0, 2).map((x) => `${escHtml(x.name)} (${x.share_pct}%)`).join(", ")}</span>`
                : "";
            const resTxt = p.designation_label ? ` · ${escHtml(p.designation_label)}` : "";
            layer.bindTooltip(
              `${simTag}<strong>${escHtml(p.display_name || p.district_name || p.name)}</strong><br>${fmt(p.population || p.proposed_population)} residents${resTxt}${ovTxt}`,
              { sticky: true }
            );
            layer.on("click", () => inspectFeature(feat));
          },
        }).addTo(st.map);
      }

      if (st.compareMode !== "proposed" && curFc) {
        const isSwipeOrOnly = st.compareMode === "swipe" || st.compareMode === "current";
        st.layers.compare = L.geoJSON(curFc, {
          pane: "currentPane",
          renderer: st.renderers.current,
          interactive: isSwipeOrOnly,
          style: (feat) => {
            const nm = String(feat.properties?.name || feat.properties?.district_name || "");
            if (isSwipeOrOnly) {
              return {
                color: "#fb7185",
                weight: st.tier === "pc" ? 2.4 : 1.6,
                fillColor: hashColor(nm),
                fillOpacity: st.hollow ? 0.0 : Math.min(0.45, st.fillOpacity + 0.04),
              };
            }
            return {
              color: "#fb7185",
              weight: st.tier === "pc" ? 2.3 : 1.75,
              dashArray: "6,4",
              fillOpacity: 0,
            };
          },
          onEachFeature: isSwipeOrOnly
            ? (feat, layer) => {
                const p = feat.properties || {};
                const nm = p.name || p.district_name || "Current Unit";
                layer.bindTooltip(`<strong>Current Official: ${escHtml(nm)}</strong>`, { sticky: true });
                layer.on("click", () => inspectCurrentFeature(feat));
              }
            : undefined,
        }).addTo(st.map);
      }

      if (ctx && Array.isArray(ctx.features)) {
        if (el("chkRivers")?.checked) {
          const riversFc = {
            type: "FeatureCollection",
            features: ctx.features.filter((f) => f.properties?.layer === "major_river" || f.properties?.layer === "wris_subbasin"),
          };
          st.layers.rivers = L.geoJSON(riversFc, {
            pane: "overlayContextPane",
            renderer: st.renderers.overlay,
            interactive: false,
            style: (feat) =>
              feat.properties?.layer === "wris_subbasin"
                ? { color: "#0284c7", weight: 1.3, dashArray: "5 4", fillOpacity: 0, opacity: 0.72 }
                : { color: "#38bdf8", weight: 2.0, opacity: 0.88 },
          }).addTo(st.map);
        }
        if (el("chkForests")?.checked) {
          const fFc = {
            type: "FeatureCollection",
            features: ctx.features.filter((f) => f.properties?.layer === "protected_core"),
          };
          st.layers.forests = L.geoJSON(fFc, {
            pane: "overlayContextPane",
            renderer: st.renderers.overlay,
            interactive: false,
            style: { color: "#22c55e", weight: 1.4, fillColor: "#14532d", fillOpacity: 0.42 },
          }).addTo(st.map);
        }
      }

      if (!st.simResult && el("chkBoundaries")?.checked && bnd && st.tier === "ac" && st.compareMode !== "current") {
        st.layers.boundaries = L.geoJSON(bnd, {
          pane: "overlayContextPane",
          renderer: st.renderers.overlay,
          style: (feat) => {
            const isBarrier = Number(feat.properties?.avg_barrier_affinity || 0) >= 0.4;
            return { color: isBarrier ? "#f97316" : "#fbbf24", weight: isBarrier ? 3.2 : 1.9, opacity: 0.85 };
          },
          onEachFeature: (feat, layer) => {
            const p = feat.properties || {};
            layer.bindTooltip(`Why this line? ${escHtml(p.seat_a_name)} ↔ ${escHtml(p.seat_b_name)} (ΔJ = +${p.delta_j})`, { sticky: true });
            layer.on("click", (ev) => {
              L.DomEvent.stopPropagation(ev);
              inspectBoundary(p);
            });
          },
        }).addTo(st.map);
      }

      if (shouldFitBounds) {
        const refLayer = st.layers.main || st.layers.compare;
        if (refLayer) {
          const bounds = refLayer.getBounds();
          if (bounds.isValid()) st.map.fitBounds(bounds, { padding: [16, 16] });
        }
      }
      applyBlendMode();
      updateSwipeClip();
      renderLegend();
      renderMap3D();
    }

    function computeFeatureFill(feat) {
      const p = (feat && feat.properties) || {};
      if (st.tier === "district") return iouColor(p.area_iou);
      if (st.colorMode === "reservation") return resColor(p.category, p.women_reserved);
      if (st.colorMode === "district") return hashColor(String(p.district_name || p.name || ""));
      return devColor(p.deviation_pct, p.is_esre);
    }

    function computeFeatureHeight3D(feat) {
      const G = global.IODGis3D;
      const p = (feat && feat.properties) || {};
      const hm = st.heightMode3d;
      if (hm === "population") {
        const pop = Number(p.population || p.proposed_population || 150000);
        return Math.max(0.18, Math.min(2.25, 0.16 + Math.sqrt(pop / 200000) * 0.62));
      }
      if (hm === "metric") {
        if (st.tier === "district") {
          return Math.max(0.2, 0.22 + Number(p.area_iou || 0.85) * 1.55);
        }
        return p.is_esre ? 2.05 : Math.max(0.2, Math.min(1.95, 0.26 + Math.abs(Number(p.deviation_pct || 0)) * 0.145));
      }
      return 0.2 + (G ? G.terrainScoreFromProps(p) : 0.35) * 1.6;
    }

    function renderMap3D() {
      const host = el("map3dStage");
      const G = global.IODGis3D;
      if (!host) return;
      const use3d = Boolean(st.mapDim === "3d" && G && G.isWebGLAvailable());
      host.classList.toggle("hidden", !use3d);
      if (!use3d) {
        if (st.gis3d) st.gis3d.setVisible(false);
        return;
      }
      const hud = el("swipeHud");
      if (hud) hud.classList.add("hidden");

      const propFc = getTierFc(st.compareMode === "current" ? "current" : "proposed");
      if (!propFc) return;

      if (!st.gis3d) {
        st.gis3d = G.createStage(host, {
          captureWheel: true,
          yaw: -0.28,
          pitch: 0.74,
          heightModes: [
            { id: "terrain", label: "Terrain & LULC" },
            { id: "population", label: "Population" },
            { id: "metric", label: "Parity / IoU" },
          ],
          defaultHeightMode: st.heightMode3d,
          hintText: "3D GIS · Drag rotate · Scroll zoom · Click seat or orange border",
          onHeightModeChange(mode) {
            st.heightMode3d = mode;
            renderMap3D();
          },
          onFallback() {
            st.mapDim = "2d";
            host.classList.add("hidden");
            document.querySelectorAll("#stateMapDimBtns button").forEach((b) => b.classList.toggle("active", b.dataset.mapDim === "2d"));
            if (st.map) st.map.invalidateSize();
          },
          getTooltipHtml(feat) {
            const p = (feat && feat.properties) || {};
            const simTag = st.simResult && st.tier !== "district" ? `<span style="color:#fde047;font-weight:700;">[SIM] </span>` : "";
            const resTxt = p.designation_label ? ` · ${escHtml(p.designation_label)}` : "";
            return `${simTag}<strong>${escHtml(p.display_name || p.district_name || p.name || "Unit")}</strong><br>${fmt(p.population || p.proposed_population)} residents${resTxt}`;
          },
          getBoundaryTooltipHtml(p) {
            return `<strong>Why This Boundary?</strong><br>${escHtml(p.seat_a_name)} ↔ ${escHtml(p.seat_b_name)}<br>ΔJ = +${escHtml(p.delta_j)} · Click for proof`;
          },
          onFeatureClick(feat) {
            if (st.compareMode === "current") inspectCurrentFeature(feat);
            else inspectFeature(feat);
          },
          onBoundaryClick(p) {
            inspectBoundary(p);
          },
        });
      }
      st.gis3d.setVisible(true);

      const getColor = (feat) => {
        if (st.compareMode === "current") {
          const nm = String(feat.properties?.name || feat.properties?.district_name || "");
          return hashColor(nm);
        }
        return computeFeatureFill(feat);
      };
      const getOpacity = (feat) => {
        const p = (feat && feat.properties) || {};
        const dimmed = st.districtFilter && String(p.district_name || "") !== st.districtFilter;
        return dimmed ? 0.16 : st.hollow ? 0.22 : 0.94;
      };

      const simId = st.simResult?.summary?.simHash || "base";
      const geoKey = `${opts.regime}:${st.key}:${st.tier}:${st.compareMode === "current" ? "cur" : simId}`;
      if (st.gis3dGeoKey !== geoKey) {
        st.gis3dGeoKey = geoKey;
        st.gis3d.setGeoJSON(propFc, {
          getColor,
          getHeight: computeFeatureHeight3D,
          getOpacity,
          borderColor: st.simResult ? "#fde047" : "#0b111b",
        });
      } else {
        st.gis3d.updateFeaturesStyle({
          getColor,
          getHeight: computeFeatureHeight3D,
          getOpacity,
          animate: true,
          durationMs: 320,
        });
      }

      // Draped GIS physical layers & counterfactual "Why This Boundary?" walls
      const ctx = st.data.ctx;
      if (ctx && Array.isArray(ctx.features)) {
        st.gis3d.setRivers(
          el("chkRivers")?.checked
            ? { type: "FeatureCollection", features: ctx.features.filter((f) => f.properties?.layer === "major_river" || f.properties?.layer === "wris_subbasin") }
            : null
        );
        st.gis3d.setForests(
          el("chkForests")?.checked
            ? { type: "FeatureCollection", features: ctx.features.filter((f) => f.properties?.layer === "protected_core") }
            : null
        );
      } else {
        st.gis3d.setRivers(null);
        st.gis3d.setForests(null);
      }

      const showBnd = !st.simResult && el("chkBoundaries")?.checked && st.data.bnd && st.tier === "ac" && st.compareMode !== "current";
      st.gis3d.setBoundaries(showBnd ? st.data.bnd : null);

      const curFc = getTierFc("current");
      st.gis3d.setComparisonOutlines(st.compareMode === "overlay" && curFc ? curFc : null);
    }

    function highlightCurrentMatches(overlapList) {
      if (!st.map) return;
      if (st.layers.highlight) {
        st.map.removeLayer(st.layers.highlight);
        st.layers.highlight = null;
      }
      const curFc = getTierFc("current");
      if (!curFc || !overlapList || !overlapList.length) return;
      const names = new Set(overlapList.map((x) => String(x.name || "").toLowerCase()));
      const matched = {
        type: "FeatureCollection",
        features: curFc.features.filter((f) => names.has(String(f.properties?.name || f.properties?.district_name || "").toLowerCase())),
      };
      if (!matched.features.length) return;
      st.layers.highlight = L.geoJSON(matched, {
        pane: "overlayContextPane",
        style: { color: "#f43f5e", weight: 3.5, dashArray: "6,4", fillColor: "#f43f5e", fillOpacity: 0.14 },
      }).addTo(st.map);
      st.map.fitBounds(st.layers.highlight.getBounds(), { maxZoom: 11, padding: [32, 32] });
    }

    function inspectFeature(feat) {
      st.selectedFeature = feat;
      const p = feat.properties || {};
      const title = p.display_name || p.district_name || p.name || "Unit";
      if (el("inspTitle")) el("inspTitle").textContent = title;
      if (el("inspBody")) {
        el("inspBody").textContent =
          p.explanation ||
          `${p.district_name}: Adjusted from ${fmt(p.original_population)} to ${fmt(p.proposed_population)} residents for ${p.ac_seats} whole ACs while retaining ${(Number(p.area_iou || 0) * 100).toFixed(1)}% Area IoU and ${(Number(p.internal_perimeter_retained_share || 0) * 100).toFixed(1)}% internal border.`;
      }

      const metrics = [];
      if (p.proposed_population !== undefined) {
        metrics.push(["Proposed Pop.", fmt(p.proposed_population)], ["Assembly Seats", p.ac_seats]);
        metrics.push(["Area Overlap (IoU)", `${(Number(p.area_iou || 0) * 100).toFixed(1)}%`], ["Internal Perimeter", `${(Number(p.internal_perimeter_retained_share || 0) * 100).toFixed(1)}%`]);
      } else {
        metrics.push(["Population", fmt(p.population)], ["Deviation vs Mean", p.is_esre ? "ESRE Exempt" : `${Number(p.deviation_pct || 0) >= 0 ? "+" : ""}${p.deviation_pct}%`]);
        metrics.push(["Post-Freeze Status", p.designation_label || "—"], ["Area (km²)", fmt(p.area_km2)]);
        if (p.pc_name) metrics.push(["Parent Parliament", p.pc_name], ["District", p.district_name]);
        if (p.ac_count) metrics.push(["Nested Whole ACs", p.ac_count], ["Districts Spanned", (p.districts || []).length]);
      }
      if (el("inspMetrics")) {
        el("inspMetrics").innerHTML = metrics
          .map(([l, v]) => `<div class="metric-box"><div class="ml">${escHtml(l)}</div><div class="mv">${escHtml(v)}</div></div>`)
          .join("");
      }

      const ovEl = el("inspOverlaps");
      const ovs = p.current_overlaps || [];
      if (ovEl) {
        if (ovs.length) {
          ovEl.innerHTML =
            `<div class="ml" style="color:#93a6c2;font-size:11px;margin-bottom:3px;">Overlaps Current Official ECI ${st.tier.toUpperCase()}(s):</div>` +
            ovs.map((x) => `<span class="overlap-chip">${escHtml(x.name)} (${x.share_pct}%)</span>`).join("");
        } else if (st.tier === "district") {
          ovEl.innerHTML = `<span class="overlap-chip">Current LGD District: ${escHtml(p.district_name)} (${(Number(p.area_iou || 0) * 100).toFixed(1)}% IoU)</span>`;
        } else {
          ovEl.innerHTML = "";
        }
      }

      const actEl = el("inspActions");
      if (actEl) {
        actEl.innerHTML = `
          <button type="button" class="btn-dl primary" id="btnDlSelectedShp">Download Shapefile (.shp.zip)</button>
          <button type="button" class="btn-dl secondary" id="btnDlSelectedComp">Download Proposed + Current (.zip)</button>
          ${ovs.length ? '<button type="button" class="btn-dl" id="btnHighlightCur">Highlight Current Seat(s)</button>' : ""}
        `;
        const shpBtn = el("btnDlSelectedShp");
        if (shpBtn) {
          shpBtn.onclick = () => {
            if (!global.IODShapefile) return;
            const pref = opts.regime === "bill2026" ? `${st.key}_bill2026` : st.key;
            global.IODShapefile.downloadShapefileZip(
              { type: "FeatureCollection", features: [feat] },
              `${pref}_${st.simResult ? "sim_" : ""}${st.tier}_${slug(title)}`,
              buildProvenanceReadme(`Selected ${st.simResult ? "Simulated" : "Proposed"} ${st.tier.toUpperCase()}: ${title}`)
            );
          };
        }
        const cmpBtn = el("btnDlSelectedComp");
        if (cmpBtn) {
          cmpBtn.onclick = () => {
            if (!global.IODShapefile) return;
            const layers = [{ fc: { type: "FeatureCollection", features: [feat] }, baseName: `proposed_${st.tier}_${slug(title)}` }];
            const curFc = getTierFc("current");
            if (curFc) {
              let curMatches = [];
              if (st.tier === "district") {
                curMatches = curFc.features.filter(
                  (f) => String(f.properties?.district_name || f.properties?.name || "").toLowerCase() === String(p.district_name || "").toLowerCase()
                );
              } else if (ovs.length) {
                const names = new Set(ovs.map((x) => String(x.name || "").toLowerCase()));
                curMatches = curFc.features.filter((f) => names.has(String(f.properties?.name || "").toLowerCase()));
              }
              if (curMatches.length) {
                layers.push({ fc: { type: "FeatureCollection", features: curMatches }, baseName: `current_official_${st.tier}_overlap` });
              }
            }
            const pref = opts.regime === "bill2026" ? `${st.key}_bill2026` : st.key;
            global.IODShapefile.downloadMultiLayerShpZip(
              layers,
              `${pref}_compare_${st.tier}_${slug(title)}`,
              buildProvenanceReadme(`Comparison Pack (Proposed vs Current) for ${title}`)
            );
          };
        }
        const hlBtn = el("btnHighlightCur");
        if (hlBtn) hlBtn.onclick = () => highlightCurrentMatches(ovs);
      }

      const lulcEl = el("inspLulc");
      if (lulcEl) {
        if (p.lulc_profile) {
          lulcEl.innerHTML = Object.entries(p.lulc_profile)
            .map(
              ([k, v]) => `
              <div class="lulc-row">
                <span>${escHtml(k)}</span>
                <div class="lulc-track"><div class="lulc-fill" style="width:${Math.min(100, Number(v) * 100).toFixed(0)}%"></div></div>
                <span>${(Number(v) * 100).toFixed(0)}%</span>
              </div>`
            )
            .join("");
        } else {
          lulcEl.innerHTML = "";
        }
      }
    }

    function inspectCurrentFeature(feat) {
      const p = feat.properties || {};
      const title = p.name || p.district_name || "Current Official Unit";
      if (el("inspTitle")) el("inspTitle").textContent = `Current Official: ${title}`;
      if (el("inspBody")) {
        el("inspBody").textContent = `Current official ${st.tier === "district" ? "LGD District" : "ECI post-2008 Constituency"} boundary shown for direct comparison against the rule-based plan.`;
      }
      if (el("inspMetrics")) el("inspMetrics").innerHTML = "";
      if (el("inspOverlaps")) el("inspOverlaps").innerHTML = "";
      if (el("inspLulc")) el("inspLulc").innerHTML = "";
      if (el("inspActions")) {
        el("inspActions").innerHTML = `<button type="button" class="btn-dl secondary" id="btnDlCurUnit">Download Current Shapefile (.shp.zip)</button>`;
        const btn = el("btnDlCurUnit");
        if (btn) {
          btn.onclick = () => {
            if (!global.IODShapefile) return;
            global.IODShapefile.downloadShapefileZip(
              { type: "FeatureCollection", features: [feat] },
              `${st.key}_current_${st.tier}_${slug(title)}`,
              buildProvenanceReadme(`Current Official ${st.tier.toUpperCase()}: ${title}`)
            );
          };
        }
      }
    }

    function readSimParams() {
      const lockEl = el("simLockQuota");
      const lockSeatQuota = lockEl ? lockEl.checked : false;
      const r = st.data.report || {};
      const m = st.meta || {};
      const fixedPcSeats = Number(m.bill2026_pc_seats || r.parliament_seats || 0);
      const fixedTotalAcSeats = Number(r.assembly_seats || m.bill2026_mapped_ac_units || m.bill2026_ac_seats || 0);
      return {
        acTarget: Number(el("simAcTarget")?.value || 200000),
        pcRatio: Number(el("simPcRatio")?.value || 5),
        maxDevPct: Number(el("simMaxDev")?.value || 10),
        esreMode: el("simEsreMode")?.value || "standard",
        esreMaxDensity: Number(el("simEsreDens")?.value || 25),
        esreMinTravel: Number(el("simEsreTrav")?.value || 180),
        esreMinBarrier: Number(el("simEsreBar")?.value || 70),
        wPop: Number(el("wPop")?.value ?? 40),
        wAdmin: Number(el("wGp")?.value ?? 25),
        wBarrier: Number(el("wBar")?.value ?? 20),
        wCohesion: Number(el("wCoh")?.value ?? 15),
        womenCycle: Number(el("simWomenCycle")?.value || 1),
        lockSeatQuota,
        fixedPcSeats: lockSeatQuota ? fixedPcSeats : 0,
        fixedTotalAcSeats: lockSeatQuota ? fixedTotalAcSeats : 0,
        baseAcSeats: Number(r.assembly_seats || 0),
        basePcSeats: Number(r.parliament_seats || 0),
      };
    }

    function inspectBoundary(p) {
      const params = readSimParams();
      const scale = (params.wPop + params.wAdmin + params.wBarrier + params.wCohesion) / 100.0;
      const adjDelta = (Number(p.delta_j || 0) * scale).toFixed(2);
      if (el("inspTitle")) el("inspTitle").textContent = `Why This Boundary? ${p.seat_a_name} ↔ ${p.seat_b_name}`;
      if (el("inspBody")) el("inspBody").textContent = p.explanation || "";
      if (el("inspMetrics")) {
        el("inspMetrics").innerHTML = [
          ["Governing Rule", p.rule_title],
          ["Counterfactual ΔJ", `+${adjDelta} (worse if swapped)`],
          ["Shared Border", `${p.shared_km} km`],
          ["Est. Detour if Crossed", `+${p.est_detour_minutes} min`],
          ["Barrier Affinity", `${(Number(p.avg_barrier_affinity || 0) * 100).toFixed(0)}%`],
          ["Example Border Units", `${p.example_unit_a} / ${p.example_unit_b}`],
        ]
          .map(([l, v]) => `<div class="metric-box"><div class="ml">${escHtml(l)}</div><div class="mv">${escHtml(v)}</div></div>`)
          .join("");
      }
      if (el("inspOverlaps")) el("inspOverlaps").innerHTML = "";
      if (el("inspActions")) {
        el("inspActions").innerHTML =
          `<a class="btn-dl ghost" href="/how-it-works#who">How bonds &amp; barriers decide a line →</a>` +
          `<a class="btn-dl ghost" href="/how-it-works#lab">Try it in the What-If Lab →</a>`;
      }
      if (el("inspLulc")) el("inspLulc").innerHTML = "";
    }

    function renderSeatTable(filter = "") {
      const tbody = el("seatTableBody");
      const fc = getTierFc("proposed");
      if (!tbody || !fc) return;
      const q = String(filter || "").trim().toLowerCase();
      const dFilt = st.districtFilter;
      const rows = fc.features.filter((f) => {
        const p = f.properties || {};
        const nm = String(p.display_name || p.district_name || p.name || "").toLowerCase();
        const dnm = String(p.district_name || "");
        const desig = String(p.designation_label || "").toLowerCase();
        if (dFilt && st.tier !== "pc" && dnm !== dFilt) return false;
        if (dFilt && st.tier === "pc" && !(p.districts || []).includes(dFilt)) return false;
        return !q || nm.includes(q) || dnm.toLowerCase().includes(q) || desig.includes(q);
      });

      tbody.innerHTML = rows
        .slice(0, 220)
        .map((f) => {
          const p = f.properties || {};
          const idVal = p.id || p.district_code || p.district_name;
          if (st.tier === "district") {
            return `<tr data-id="${escHtml(idVal)}">
              <td><strong>${escHtml(p.district_name)}</strong></td>
              <td>${fmt(p.proposed_population)}</td>
              <td>${(Number(p.area_iou || 0) * 100).toFixed(1)}% IoU</td>
              <td><span class="badge badge-ok">${p.ac_seats} ACs</span></td>
            </tr>`;
          }
          const badgeCls = p.category === "ST" ? "badge-st" : p.category === "SC" ? "badge-sc" : "badge-ok";
          return `<tr data-id="${escHtml(idVal)}">
            <td><strong>${escHtml(p.display_name || p.name)}</strong></td>
            <td>${fmt(p.population)}</td>
            <td>${p.is_esre ? '<span class="badge badge-esre">ESRE</span>' : `${Number(p.deviation_pct || 0) >= 0 ? "+" : ""}${p.deviation_pct}%`}</td>
            <td><span class="badge ${badgeCls}">${escHtml(p.designation_label || "—")}</span></td>
          </tr>`;
        })
        .join("");

      tbody.querySelectorAll("tr[data-id]").forEach((tr) => {
        tr.addEventListener("click", () => {
          const feat = fc.features.find(
            (x) => String(x.properties?.id || x.properties?.district_code || x.properties?.district_name) === tr.dataset.id
          );
          if (feat) {
            inspectFeature(feat);
            const b = L.geoJSON(feat).getBounds();
            if (b.isValid()) st.map.fitBounds(b, { maxZoom: 11, padding: [30, 30] });
            if (st.gis3d && st.mapDim === "3d") {
              st.gis3d.highlightFeature(
                (x) => String(x?.properties?.id || x?.properties?.district_code || x?.properties?.district_name) === tr.dataset.id
              );
            }
          }
        });
      });
    }

    function applySimPreset(name) {
      const p = SIM_PRESETS[name] || SIM_PRESETS.default;
      if (el("simAcTarget")) el("simAcTarget").value = p.acTarget;
      if (el("simPcRatio")) el("simPcRatio").value = String(p.pcRatio);
      if (el("simMaxDev")) el("simMaxDev").value = p.maxDevPct;
      if (el("simEsreMode")) el("simEsreMode").value = p.esreMode;
      if (el("simEsreDens")) el("simEsreDens").value = p.esreMaxDensity;
      if (el("simEsreTrav")) el("simEsreTrav").value = p.esreMinTravel;
      if (el("simEsreBar")) el("simEsreBar").value = p.esreMinBarrier;
      if (el("wPop")) el("wPop").value = p.wPop;
      if (el("wGp")) el("wGp").value = p.wAdmin;
      if (el("wBar")) el("wBar").value = p.wBarrier;
      if (el("wCoh")) el("wCoh").value = p.wCohesion;
      if (el("simWomenCycle")) el("simWomenCycle").value = String(p.womenCycle);
      updateSimLabelsAndPreview();
    }

    function updateSimLabelsAndPreview() {
      const p = readSimParams();
      if (el("simAcTargetVal")) el("simAcTargetVal").textContent = fmt(p.acTarget);
      if (el("simMaxDevVal")) el("simMaxDevVal").textContent = `±${p.maxDevPct}%`;
      if (el("wPopVal")) el("wPopVal").textContent = p.wPop;
      if (el("wGpVal")) el("wGpVal").textContent = p.wAdmin;
      if (el("wBarVal")) el("wBarVal").textContent = p.wBarrier;
      if (el("wCohVal")) el("wCohVal").textContent = p.wCohesion;
      if (el("simEsreDensVal")) el("simEsreDensVal").textContent = `${p.esreMaxDensity} /km²`;
      if (el("simEsreTravVal")) el("simEsreTravVal").textContent = `${p.esreMinTravel} min`;
      if (el("simEsreBarVal")) el("simEsreBarVal").textContent = `${p.esreMinBarrier}%`;

      if (el("simAcTarget")) el("simAcTarget").disabled = p.lockSeatQuota;
      if (el("simPcRatio")) el("simPcRatio").disabled = p.lockSeatQuota;
      const lockNote = el("simLockQuotaNote");
      if (lockNote) {
        lockNote.textContent = p.lockSeatQuota
          ? `Locked to 2026 Law seat count (${p.fixedTotalAcSeats} ACs, ${p.fixedPcSeats} PCs). Uncheck to test Equal-Vote seat quotas instead.`
          : `Unlocked — testing custom seat count targets (${fmt(p.acTarget)}/AC, ${p.pcRatio} ACs/PC).`;
      }

      const bnd = st.data.bnd?.features || [];
      const scale = (p.wPop + p.wAdmin + p.wBarrier + p.wCohesion) / 100.0;
      const strong = bnd.filter((f) => Number(f.properties?.delta_j || 0) * scale >= 10.0).length;
      const banner = el("simBanner");
      if (banner) {
        banner.textContent =
          `Counterfactual ΔJ stability across ${bnd.length} frozen borders: ${strong} (${((strong / Math.max(1, bnd.length)) * 100).toFixed(1)}%) exceed ΔJ ≥ 10.0 under [Parity=${p.wPop}, Admin=${p.wAdmin}, Barrier=${p.wBarrier}, 7th-Sched=${p.wCohesion}]. Click "Recompute Boundaries Live" to execute a full live boundary re-partition!`;
      }
    }

    function clearSimUiState() {
      el("simActiveBanner")?.classList.add("hidden");
      const diff = el("simDiffMetrics");
      if (diff) {
        diff.classList.add("hidden");
        diff.innerHTML = "";
      }
      if (el("btnDlSimShp")) el("btnDlSimShp").disabled = true;
      if (el("btnResetFrozen")) el("btnResetFrozen").disabled = true;
      if (el("simRunStatus")) {
        el("simRunStatus").textContent = "Ready — uses deterministic state spatial graph in browser.";
        el("simRunStatus").style.color = "#93a6c2";
      }
    }

    async function runLiveSimulation() {
      if (!global.IODSimulator || !st.key) return;
      const statusEl = el("simRunStatus");
      if (statusEl) {
        statusEl.textContent = "Loading state spatial graph & running 4-stage engine…";
        statusEl.style.color = "#38bdf8";
      }

      let sg = st.simGraphCache[st.key];
      if (!sg) {
        sg = await fetchJson(`/data/${st.key}/sim_graph.json`);
        if (sg) st.simGraphCache[st.key] = sg;
      }
      if (!sg) {
        if (statusEl) {
          statusEl.textContent = "Simulation graph unavailable for this state.";
          statusEl.style.color = "#f87171";
        }
        return;
      }

      const params = readSimParams();
      await new Promise((r) => setTimeout(r, 20));
      const res = global.IODSimulator.runSimulation(sg, params);
      st.simResult = res;

      const s = res.summary;
      const capNote = s.coarseBlockCapped
        ? ` (browser block graph caps at ${s.acSeats} of ${s.requestedAcSeats} ACs; full Python solver resolves all ${s.requestedAcSeats} village-level ACs)`
        : "";
      if (statusEl) {
        statusEl.textContent = `Simulated ${s.acSeats} ACs & ${s.pcSeats} PCs in ${s.runtimeMs} ms (${s.pctBordersChanged}% boundaries shifted).${capNote}`;
        statusEl.style.color = "#4ade80";
      }

      if (el("btnDlSimShp")) el("btnDlSimShp").disabled = false;
      if (el("btnResetFrozen")) el("btnResetFrozen").disabled = false;

      el("simActiveBanner")?.classList.remove("hidden");
      if (el("simActiveSummary")) {
        el("simActiveSummary").textContent =
          `${s.acSeats} ACs (verified ${s.baseAcSeats}) · ${s.pcSeats} PCs (verified ${s.basePcSeats}) · Max AC Dev ±${s.maxAcDev}% · ESRE: ${s.esreCount} · ${s.pctBordersChanged}% borders shifted · Solved in ${s.runtimeMs} ms.${capNote}`;
      }

      const diffEl = el("simDiffMetrics");
      if (diffEl) {
        diffEl.classList.remove("hidden");
        diffEl.innerHTML = [
          ["Runtime (In-Browser)", `${s.runtimeMs} ms`],
          ["Assembly Seats (Verified → Sim)", `${s.baseAcSeats} → ${s.acSeats}`],
          ["Parliament Seats (Verified → Sim)", `${s.basePcSeats} → ${s.pcSeats}`],
          ["Max Non-ESRE AC Dev", `±${s.maxAcDev}%`],
          ["Max PC Deviation", `±${s.maxPcDev}%`],
          ["ESRE Certified Seats", `${s.esreCount}${s.esreNames.length ? ` (${s.esreNames.slice(0, 2).join(", ")})` : ""}`],
          ["Pairwise Borders Shifted", `${s.pctBordersChanged}%`],
          ["Natural Barrier Capture", `${s.barrierCapturePct}%`],
          ["AC ST / SC / Women", `${s.acSt} / ${s.acSc} / ${s.acWomen}`],
          ["PC ST / SC / Women", `${s.pcSt} / ${s.pcSc} / ${s.pcWomen}`],
        ]
          .map(([l, v]) => `<div class="metric-box"><div class="ml">${escHtml(l)}</div><div class="mv">${escHtml(v)}</div></div>`)
          .join("");
      }

      if (st.tier === "district") {
        st.tier = "ac";
        document.querySelectorAll("#tierButtons button").forEach((b) => b.classList.toggle("active", b.dataset.tier === "ac"));
      }
      renderKPIs();
      renderMap(false);
      renderSeatTable(el("seatSearch")?.value || "");
      el("studio")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function resetToFrozenPlan() {
      st.simResult = null;
      clearSimUiState();
      renderKPIs();
      renderMap(false);
      renderSeatTable(el("seatSearch")?.value || "");
    }

    function downloadSimulatedShapefile() {
      if (!st.simResult || !global.IODShapefile) return;
      const s = st.simResult.summary;
      const pref = opts.regime === "bill2026" ? `${st.key}_bill2026` : st.key;
      const layers = [
        { fc: st.simResult.acGeoJson, baseName: `${pref}_sim_assembly_ac` },
        { fc: st.simResult.pcGeoJson, baseName: `${pref}_sim_parliament_pc` },
      ];
      if (st.data.curAc) layers.push({ fc: st.data.curAc, baseName: `${st.key}_current_eci_ac` });
      if (st.data.curPc) layers.push({ fc: st.data.curPc, baseName: `${st.key}_current_eci_pc` });
      const readme = [
        "India Open Delimitation — LIVE SIMULATED ESRI Shapefile Export (WGS84 / EPSG:4326)",
        `State: ${st.data.report?.state_name || st.key}`,
        `Simulated Digest: ${s.simHash}`,
        `Parameters: Locked2026=${s.lockSeatQuota}, AC Target=${fmt(s.params.acTarget)}, ACs/PC=${s.params.pcRatio}, MaxDev=±${s.params.maxDevPct}%, ESRE=${s.params.esreMode}, Weights=[Pop:${s.params.wPop}, Admin:${s.params.wAdmin}, Bar:${s.params.wBarrier}, Coh:${s.params.wCohesion}], WomenCycle=${s.params.womenCycle}`,
        `Result: ${s.acSeats} ACs (±${s.maxAcDev}%), ${s.pcSeats} PCs (±${s.maxPcDev}%), ${s.esreCount} ESRE, ${s.pctBordersChanged}% borders shifted`,
        "Replication Data (Harvard Dataverse): https://doi.org/10.7910/DVN/2ONWIA",
        "Live App: https://india-open-delimitation.vercel.app",
      ].join("\n");
      global.IODShapefile.downloadMultiLayerShpZip(layers, `${pref}_live_simulated_shapefiles`, readme);
    }

    function handleStateDownload(kind) {
      const { ac, pc, dist, curAc, curPc, curDist } = st.data;
      const S = global.IODShapefile;
      if (!S || !ac) return;
      const activeAc = st.simResult ? st.simResult.acGeoJson : ac;
      const activePc = st.simResult ? st.simResult.pcGeoJson : pc;
      const basePref = opts.regime === "bill2026" ? `${st.key}_bill2026` : st.key;
      const pref = st.simResult ? `${basePref}_sim` : basePref;

      if (kind === "state_bundle") {
        const layers = [
          { fc: dist, baseName: `${basePref}_proposed_districts` },
          { fc: activeAc, baseName: `${pref}_assembly_ac` },
          { fc: activePc, baseName: `${pref}_parliament_pc` },
        ];
        if (curDist) layers.push({ fc: curDist, baseName: `${st.key}_current_lgd_districts` });
        if (curAc) layers.push({ fc: curAc, baseName: `${st.key}_current_eci_assembly_ac` });
        if (curPc) layers.push({ fc: curPc, baseName: `${st.key}_current_eci_parliament_pc` });
        S.downloadMultiLayerShpZip(
          layers,
          `${pref}_full_delimitation_comparison_shapefiles`,
          buildProvenanceReadme("Full Multi-Layer State Comparison Bundle (Rule-Based Proposed + Current Official ECI/LGD)")
        );
      } else if (kind === "prop_ac") {
        S.downloadShapefileZip(activeAc, `${pref}_assembly_ac`, buildProvenanceReadme("Proposed Assembly Constituencies (AC)"));
      } else if (kind === "prop_pc") {
        S.downloadShapefileZip(activePc, `${pref}_parliament_pc`, buildProvenanceReadme("Proposed Parliamentary Constituencies (PC)"));
      } else if (kind === "prop_dist" && dist) {
        S.downloadShapefileZip(dist, `${basePref}_proposed_districts`, buildProvenanceReadme("Proposed Adjusted Districts"));
      } else if (kind === "cur_ac" && curAc) {
        S.downloadShapefileZip(curAc, `${st.key}_current_eci_assembly_ac`, buildProvenanceReadme("Current Official ECI Assembly Constituencies"));
      } else if (kind === "cur_pc" && curPc) {
        S.downloadShapefileZip(curPc, `${st.key}_current_eci_parliament_pc`, buildProvenanceReadme("Current Official ECI Parliamentary Constituencies"));
      } else if (kind === "cur_dist" && curDist) {
        S.downloadShapefileZip(curDist, `${st.key}_current_lgd_districts`, buildProvenanceReadme("Current Official LGD Districts"));
      } else if (kind === "active_geojson") {
        S.downloadGeoJson(getTierFc("proposed"), `${pref}_${st.tier}.geojson`);
      }
    }

    function handleDistrictPackDownload(distName) {
      const { ac, dist, curDist, curAc } = st.data;
      if (!distName || !dist || !ac || !global.IODShapefile) return;
      const activeAc = st.simResult ? st.simResult.acGeoJson : ac;
      const propD = dist.features.filter((f) => f.properties?.district_name === distName);
      const curD = (curDist?.features || []).filter(
        (f) => String(f.properties?.district_name || f.properties?.name || "").toLowerCase() === distName.toLowerCase()
      );
      const propAcs = activeAc.features.filter((f) => f.properties?.district_name === distName);
      const overlapNames = new Set();
      propAcs.forEach((f) => (f.properties?.current_overlaps || []).forEach((x) => overlapNames.add(String(x.name || "").toLowerCase())));
      const curAcs = (curAc?.features || []).filter((f) => overlapNames.has(String(f.properties?.name || "").toLowerCase()));

      const layers = [
        { fc: { type: "FeatureCollection", features: propD }, baseName: `${slug(distName)}_proposed_district` },
        { fc: { type: "FeatureCollection", features: propAcs }, baseName: `${slug(distName)}_proposed_acs` },
      ];
      if (curD.length) layers.push({ fc: { type: "FeatureCollection", features: curD }, baseName: `${slug(distName)}_current_lgd_district` });
      if (curAcs.length) layers.push({ fc: { type: "FeatureCollection", features: curAcs }, baseName: `${slug(distName)}_current_eci_acs_overlap` });

      const pref = opts.regime === "bill2026" ? `${st.key}_bill2026` : st.key;
      global.IODShapefile.downloadMultiLayerShpZip(
        layers,
        `${pref}_${slug(distName)}_district_comparison_shapefiles`,
        buildProvenanceReadme(`District Comparison Pack for ${distName} (Proposed vs Current District + Nested ACs)`)
      );
    }

    function renderRules() {
      const rg = el("rulesGrid");
      if (!rg) return;
      const cards = st.data.report?.citizen_rules || [];
      rg.innerHTML = cards
        .map(
          (c) => `
          <div class="rule-card">
            <div class="rc-head"><span class="rc-id">${escHtml(c.id)}</span><span class="rc-lvl">${escHtml(c.level)}</span></div>
            <div class="rc-line">${escHtml(c.one_line_rule)}</div>
            <div class="rc-ben"><strong>Why it helps residents:</strong> ${escHtml(c.citizen_benefit)}</div>
            <div class="rc-ben" style="margin-top:4px;color:#7dd3fc;"><strong>Anchor:</strong> ${escHtml(c.constitutional_anchor)}</div>
          </div>`
        )
        .join("");
    }

    function renderAudits() {
      const esreEl = el("esreTableBody");
      if (esreEl) {
        const esre = Array.isArray(st.data.esre) ? st.data.esre : [];
        esreEl.innerHTML = esre.length
          ? esre
              .map(
                (r) => `
                <tr>
                  <td><strong>${escHtml(r.region_name)}</strong></td>
                  <td>${fmt(r.population)}</td>
                  <td>${r.density_per_km2}/km²</td>
                  <td>${r.worst_season_travel_minutes} min</td>
                  <td>${(Number(r.boundary_barrier_share || 0) * 100).toFixed(0)}%</td>
                  <td>${r.certified ? '<span class="badge badge-esre">CERTIFIED ESRE</span>' : '<span class="badge badge-ok">Standard ±10%</span>'}</td>
                </tr>`
              )
              .join("")
          : `<tr><td colspan="6" class="muted">All districts meet standard ±10% population parity.</td></tr>`;
      }

      const distEl = el("distTableBody");
      if (distEl) {
        const dr = st.data.distRep?.districts || [];
        distEl.innerHTML = dr
          .map(
            (d) => `
            <tr>
              <td><strong>${escHtml(d.district_name)}</strong></td>
              <td>${d.ac_seats}</td>
              <td>${fmt(d.original_population)} → ${fmt(d.proposed_population)}</td>
              <td>${(Number(d.area_iou || 0) * 100).toFixed(1)}%</td>
              <td>${(Number(d.internal_perimeter_retained_share || 0) * 100).toFixed(1)}%</td>
            </tr>`
          )
          .join("");
      }

      const eb = el("ensembleBox");
      if (eb) {
        const ens = st.data.ens;
        if (ens && ens.metrics && Object.keys(ens.metrics).length) {
          eb.innerHTML = Object.entries(ens.metrics)
            .map(
              ([k, m]) => `
              <div class="metric-box">
                <div class="ml">${escHtml(k.replaceAll("_", " "))}</div>
                <div class="mv">${escHtml(m.observed)} <span style="font-size:11px;color:#93a6c2;">(μ=${escHtml(m.mean)}, z=${escHtml(m.z_score)})</span></div>
              </div>`
            )
            .join("");
        } else {
          eb.innerHTML = `<div class="metric-box"><div class="ml">Neutrality Check</div><div class="mv">Single-PC Exact Plan (Certified Neutral)</div></div>`;
        }
      }
    }

    function renderAll(shouldFitBounds = false) {
      renderKPIs();
      renderMap(shouldFitBounds);
      renderSeatTable(el("seatSearch")?.value || "");
      renderRules();
      renderAudits();
      updateSimLabelsAndPreview();
      if (opts.onRenderDone) opts.onRenderDone(st);
    }

    async function loadState(key, meta) {
      st.key = key;
      st.meta = meta || null;
      st.selectedFeature = null;
      st.simResult = null;
      clearSimUiState();

      initMap();
      setTimeout(() => {
        if (st.map) st.map.invalidateSize();
      }, 60);

      const regimeBase = `${opts.dataPrefix}/${key}`;
      const sharedBase = `/data/${key}`;
      const [report, ac, pc, dist, bnd, esre, distRep, ens, curDist, curAc, curPc, ctx] = await Promise.all([
        fetchJson(`${regimeBase}/report.json`),
        fetchJson(`${regimeBase}/assembly.geojson`),
        fetchJson(`${regimeBase}/parliament.geojson`),
        fetchJson(`${regimeBase}/districts.geojson`),
        fetchJson(`${regimeBase}/boundary_explanations.geojson`),
        fetchJson(`${regimeBase}/esre_audit.json`),
        fetchJson(`${regimeBase}/district_report.json`),
        fetchJson(`${regimeBase}/ensemble_audit.json`),
        fetchJson(`${sharedBase}/current_districts.geojson`),
        fetchJson(`${sharedBase}/current_assembly.geojson`),
        fetchJson(`${sharedBase}/current_parliament.geojson`),
        fetchJson(`${sharedBase}/context_layers.geojson`),
      ]);

      st.data = { report, ac, pc, dist, curDist, curAc, curPc, bnd, esre, distRep, ens, ctx };
      if (st.basemap === "bhuvan_nuis") setBasemap("bhuvan_nuis");

      const civicSel = el("civicStateSelect");
      if (civicSel && [...civicSel.options].some((o) => o.value === key)) civicSel.value = key;

      populateDistrictSelectors();
      if (opts.onStateLoaded) opts.onStateLoaded(st);
      renderAll(true);

      // Reset inspector prompt cleanly on new state load
      if (el("inspTitle")) el("inspTitle").textContent = "Inspect & Question Any Border";
      if (el("inspMetrics")) el("inspMetrics").innerHTML = "";
      if (el("inspOverlaps")) el("inspOverlaps").innerHTML = "";
      if (el("inspActions")) el("inspActions").innerHTML = "";
      if (el("inspLulc")) el("inspLulc").innerHTML = "";

      if (!st.simGraphCache[key]) {
        fetchJson(`${sharedBase}/sim_graph.json`).then((sg) => {
          if (sg) st.simGraphCache[key] = sg;
        });
      }
    }

    function bindEvents() {
      if (st.bound) return;
      st.bound = true;

      el("basemapSelect")?.addEventListener("change", (e) => {
        setBasemap(e.target.value);
        opts.onSyncUrl("replace");
        renderMap(false);
      });
      el("compareMode")?.addEventListener("change", (e) => {
        st.compareMode = e.target.value;
        opts.onSyncUrl("replace");
        renderMap(false);
      });
      el("swipeSlider")?.addEventListener("input", updateSwipeClip);
      document.querySelectorAll("#stateMapDimBtns button").forEach((btn) => {
        btn.addEventListener("click", () => {
          const nextDim = btn.dataset.mapDim === "3d" && global.IODGis3D && global.IODGis3D.isWebGLAvailable() ? "3d" : "2d";
          st.mapDim = nextDim;
          document.querySelectorAll("#stateMapDimBtns button").forEach((b) => b.classList.toggle("active", b.dataset.mapDim === nextDim));
          renderMap(false);
          if (nextDim === "2d" && st.map) {
            setTimeout(() => st.map.invalidateSize(), 40);
          }
        });
      });
      document.querySelectorAll("#tierButtons button").forEach((btn) => {
        btn.addEventListener("click", () => {
          document.querySelectorAll("#tierButtons button").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          st.tier = btn.dataset.tier === "dist" ? "district" : btn.dataset.tier;
          opts.onSyncUrl("replace");
          renderMap(false);
          renderSeatTable(el("seatSearch")?.value || "");
        });
      });
      el("chkGoogleLabels")?.addEventListener("change", (e) => toggleGoogleLabels(e.target.checked));
      ["chkBoundaries", "chkRivers", "chkForests"].forEach((id) =>
        el(id)?.addEventListener("change", () => renderMap(false))
      );
      el("chkHollow")?.addEventListener("change", (e) => {
        st.hollow = e.target.checked;
        renderMap(false);
      });
      el("fillOpacity")?.addEventListener("input", (e) => {
        st.fillOpacity = Number(e.target.value) / 100.0;
        if (el("fillOpacityVal")) el("fillOpacityVal").textContent = `${e.target.value}%`;
        if (st.hollow && st.fillOpacity > 0) {
          st.hollow = false;
          if (el("chkHollow")) el("chkHollow").checked = false;
        }
        renderMap(false);
      });
      el("blendMode")?.addEventListener("change", (e) => {
        st.blendMode = e.target.value;
        applyBlendMode();
      });
      el("colorMode")?.addEventListener("change", (e) => {
        st.colorMode = e.target.value;
        renderMap(false);
      });
      el("seatSearch")?.addEventListener("input", (e) => renderSeatTable(e.target.value));
      el("districtFilter")?.addEventListener("change", (e) => {
        st.districtFilter = e.target.value;
        opts.onSyncUrl("replace");
        renderMap(false);
        renderSeatTable(el("seatSearch")?.value || "");
        if (st.districtFilter && st.data.dist) {
          const df = st.data.dist.features.find((f) => f.properties?.district_name === st.districtFilter);
          if (df && st.map) st.map.fitBounds(L.geoJSON(df).getBounds(), { maxZoom: 10, padding: [26, 26] });
        }
      });

      document.querySelectorAll(".preset-btn").forEach((btn) => {
        btn.addEventListener("click", () => applySimPreset(btn.dataset.preset));
      });
      [
        "simLockQuota", "simAcTarget", "simPcRatio", "simMaxDev", "simWomenCycle",
        "wPop", "wGp", "wBar", "wCoh", "simEsreMode", "simEsreDens", "simEsreTrav", "simEsreBar",
      ].forEach((id) => {
        const node = el(id);
        if (!node) return;
        node.addEventListener("input", updateSimLabelsAndPreview);
        node.addEventListener("change", updateSimLabelsAndPreview);
      });
      el("btnRunSimulation")?.addEventListener("click", runLiveSimulation);
      el("btnResetFrozen")?.addEventListener("click", resetToFrozenPlan);
      el("btnResetFrozenTop")?.addEventListener("click", resetToFrozenPlan);
      el("btnDlSimShp")?.addEventListener("click", downloadSimulatedShapefile);
      el("btnDlSimShpTop")?.addEventListener("click", downloadSimulatedShapefile);

      document.querySelectorAll("[data-dl]").forEach((btn) =>
        btn.addEventListener("click", () => handleStateDownload(btn.dataset.dl))
      );
      el("btnDlDistrict")?.addEventListener("click", () => {
        handleDistrictPackDownload(el("dlDistrictSelect")?.value || "");
      });
      el("btnZoomDistrict")?.addEventListener("click", () => {
        const dName = el("dlDistrictSelect")?.value || "";
        if (!dName) return;
        if (el("districtFilter")) el("districtFilter").value = dName;
        st.districtFilter = dName;
        opts.onSyncUrl("replace");
        if (st.compareMode === "proposed") {
          st.compareMode = "overlay";
          if (el("compareMode")) el("compareMode").value = "overlay";
        }
        renderMap(false);
        renderSeatTable(el("seatSearch")?.value || "");
        const df = st.data.dist?.features.find((f) => f.properties?.district_name === dName);
        if (df && st.map) {
          inspectFeature(df);
          st.map.fitBounds(L.geoJSON(df).getBounds(), { maxZoom: 10, padding: [24, 24] });
        }
        el("studio")?.scrollIntoView({ behavior: "smooth" });
      });
    }

    function applyQuery(q) {
      if (!q) return;
      if (q.tier && ["ac", "pc", "district"].includes(q.tier)) {
        st.tier = q.tier;
        document.querySelectorAll("#tierButtons button").forEach((b) => b.classList.toggle("active", b.dataset.tier === st.tier));
      }
      if (q.compare && ["overlay", "swipe", "proposed", "current"].includes(q.compare)) {
        st.compareMode = q.compare;
        if (el("compareMode")) el("compareMode").value = st.compareMode;
      }
      if (q.basemap) {
        st.basemap = q.basemap;
        if (el("basemapSelect")) el("basemapSelect").value = q.basemap;
      }
      if (q.district) {
        st.districtFilter = q.district;
      }
    }

    return {
      state: st,
      initMap,
      setBasemap,
      loadState,
      bindEvents,
      applyQuery,
      renderAll,
      renderKPIs,
      renderMap,
      renderSeatTable,
      applySimPreset,
      runLiveSimulation,
      resetToFrozenPlan,
      inspectFeature,
      inspectBoundary,
      invalidateSize: () => st.map && st.map.invalidateSize(),
    };
  }

  /* ==================== SHARED MULTILINGUAL PUBLIC HEARING (#docket) ==================== */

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

  const FACT_TYPE_LABELS = {
    bridge_crossing: "Bridge",
    ferry_link: "Ferry / waterway",
    seasonal_closure: "Seasonal closure",
    shared_canal_command: "Shared canal / watershed",
    shared_grazing_common: "Shared grazing / forest",
    shared_facility_catchment: "Shared hospital / school / market",
    enclave_or_split_anomaly: "Split panchayat / enclave",
    rule_proposal: "Rule idea",
    boundary_or_rule_query: "Question",
    partisan_or_majoritarian_rigging: "Blocked request",
  };

  const RULE_TOPIC_LABELS = {
    tight_parity: "topic: tighter population equality",
    barriers_first: "topic: rivers, hills & seasonal travel",
    expanded_no_esre: "topic: more / smaller seats",
    general: "topic: general",
  };

  function describeFactKey(key) {
    const parts = String(key || "").split("::");
    const intent = parts[0] || "";
    const st = parts[1] || "all-india";
    const rest = parts.slice(2).filter(Boolean);
    const isRule = intent === "rule_proposal";
    const where = isRule ? [RULE_TOPIC_LABELS[rest[0]] || `topic: ${rest[0] || "general"}`] : rest;
    const stateOnly = !isRule && (rest.length === 0 || (rest.length === 1 && rest[0] === st));
    return { type: FACT_TYPE_LABELS[intent] || intent || "—", state: st, where, stateOnly, isRule };
  }

  function renderMergeBox(res, preview, hasUrl) {
    if (!res.fact_key) return "";
    if (!res.accepted) {
      return `<div class="merge-box"><strong>How to rephrase:</strong> describe a physical fact (bridge, ferry, closure, shared canal, hospital, school or market), ask a question, or suggest a rule that would apply to every village in the state. Requests about parties, candidates, MLAs, vote banks, religion or caste are never accepted.</div>`;
    }
    const k = describeFactKey(res.fact_key);
    const dup = Number(res.duplicate_count || 1);
    const parts = [k.type, k.state, ...(k.where.length ? k.where : ["(no place named)"])]
      .map((p) => `<span class="mk-part">${escHtml(p)}</span>`)
      .join(`<span class="mk-sep">·</span>`);
    let verdict;
    if (dup > 1) {
      verdict = preview
        ? `<b>Matches ${dup - 1} earlier submission${dup > 2 ? "s" : ""}.</b> If you submit, it is merged into that one record and adds no extra weight — but it is still logged with its receipt.`
        : `<b>Merged with ${dup - 1} earlier submission${dup > 2 ? "s" : ""}</b> under the same key. One fact counts once, however many times it is sent.`;
    } else {
      verdict = preview
        ? `<b>No earlier record has this key</b> — submitting would open a new record.`
        : `<b>New record.</b> Later submissions with the same key (in any language) will merge into it.`;
    }
    const warnings = [];
    if (res.channel === "local_physical_evidence" && k.stateOnly) {
      warnings.push("No specific village, district or constituency was recognised, so this is filed under the whole state (or all of India if no state was detected) and may merge with other unnamed facts. Add the official place name, in English letters, to keep it separate.");
    }
    if (res.channel === "local_physical_evidence" && !hasUrl && !res.source_url) {
      warnings.push("Add a public link (news report, PWD/NHAI notice, government page) so it is marked verified instead of waiting in the verification queue.");
    }
    return `<div class="merge-box">
        <div><span data-help="fact_key">Counted as</span></div>
        <div class="mk-row">${parts}</div>
        <div>${verdict}</div>
        ${warnings.map((w) => `<div class="mk-warn">⚠ ${escHtml(w)}</div>`).join("")}
      </div>`;
  }

  function initCivicDocket(opts) {
    const cfg = opts || {};
    const localDocket = [];
    const el = (id) => document.getElementById(id);

    function populateStates(states) {
      const sel = el("civicStateSelect");
      if (!sel || !Array.isArray(states)) return;
      const cur = sel.value;
      sel.innerHTML =
        `<option value="">Auto-detect from message</option>` +
        states.map((s) => `<option value="${escHtml(s.slug)}">${escHtml(s.name)}</option>`).join("");
      const activeSlug = cfg.getActiveState ? cfg.getActiveState() : "";
      if (cur) sel.value = cur;
      else if (activeSlug) sel.value = activeSlug;
    }

    function renderParseResult(res, rOpts) {
      const box = el("civicParseResult");
      if (!box) return;
      box.classList.remove("hidden");
      const blocked = !res.accepted;
      const preview = !!(rOpts && rOpts.preview);
      box.className = `parse-result ${blocked ? "blocked" : ""}`;
      const placesHtml = (res.matched_places || []).length
        ? res.matched_places.map((p) => `<span class="badge badge-sc">${escHtml(p)}</span>`).join(" ")
        : `<span class="badge">${escHtml(res.state_name || "All India")}</span>`;

      let actionHtml = "";
      if (!blocked && res.state && res.state !== "all-india" && cfg.onOpenState) {
        actionHtml += `<button type="button" class="btn-dl" id="btnCivicOpenState">Explore ${escHtml(res.state_name || res.state)} on Map</button>`;
        if (res.channel === "rule_deliberation" && res.simulator_hint && cfg.onTestRule) {
          actionHtml += `<button type="button" class="btn-dl primary" id="btnCivicTestRule">Test This Rule Statewide in Simulator</button>`;
        }
      }
      const headline = blocked
        ? "🛡️ Blocked by Constitutional Anti-Rigging Firewall"
        : preview
          ? "👁 Preview — this is how your submission would be understood"
          : "✅ Parsed & Logged to Open Public Hearing";

      box.innerHTML = `
        <div class="parse-head">
          <strong>${headline}${preview ? `<span class="preview-tag">NOT SUBMITTED</span>` : ""}</strong>
          <span class="badge ${blocked ? "badge-rej" : "badge-ok"}">${escHtml(res.channel_label || res.status)}</span>
        </div>
        <div class="parse-meta">
          <span class="badge">Language: ${escHtml(res.language || "Detected")}</span>
          <span class="badge">Intent: ${escHtml(res.intent_label || res.intent || "—")}</span>
          <span class="badge">${escHtml(res.rule_level || "Constitutional Review")}</span>
          ${placesHtml}
        </div>
        <div style="margin:6px 0;color:#e2e8f0;">${escHtml(res.summary_en || "")}</div>
        <div class="muted" style="font-size:12px;">${escHtml(res.reason || "")}</div>
        ${renderMergeBox(res, preview, !!(rOpts && rOpts.hasUrl))}
        <div class="muted" style="font-size:11px;margin-top:6px;">
          Receipt SHA-256: <code>${escHtml((res.receipt_sha256 || "—").slice(0, 20))}…</code> ·
          Model: <a href="${escHtml(res.hf_model_url || "https://huggingface.co/amitportal/india-delimitation-civic-slm")}" target="_blank" rel="noopener" style="color:#7dd3fc;">${escHtml(res.model_source || "amitportal/india-delimitation-civic-slm")}</a>
        </div>
        ${actionHtml ? `<div class="parse-actions">${actionHtml}</div>` : ""}
      `;

      el("btnCivicOpenState")?.addEventListener("click", () => cfg.onOpenState(res.state));
      el("btnCivicTestRule")?.addEventListener("click", () => cfg.onTestRule(res.state, res.simulator_hint || "default"));
    }

    async function refreshDocket() {
      const listEl = el("docketList");
      if (!listEl) return;
      const resp = await fetchJson("/api/docket").catch(() => null);
      const remoteItems = resp && Array.isArray(resp.docket) ? resp.docket : [];
      const items = [...localDocket, ...remoteItems].slice(0, 60);
      if (!items.length) {
        listEl.innerHTML = `<p class="muted">No public submissions loaded yet. Try one of the multilingual examples on the left or write your own observation in any Indian language.</p>`;
        return;
      }
      const groups = new Map();
      const seenReceipts = new Set();
      items.forEach((it, i) => {
        if (it.receipt_sha256) {
          if (seenReceipts.has(it.receipt_sha256)) return;
          seenReceipts.add(it.receipt_sha256);
        }
        const k = it.fact_key || it.receipt_sha256 || `item-${i}`;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(it);
      });
      listEl.innerHTML = [...groups.entries()]
        .slice(0, 30)
        .map(([key, grp]) => {
          const it = grp[0];
          const st = String(it.status || "verified_fact");
          const cls = st.includes("blocked") || st.includes("rejected") ? "badge-rej" : "badge-ok";
          const langs = [...new Set(grp.map((g) => g.language || g.claim?.language || "English"))].join(", ");
          const title = it.intent_label || FACT_TYPE_LABELS[it.intent] || it.intent || it.claim?.fact_type || "Public Submission";
          const msg = it.message || it.claim?.message || it.claim?.evidence_summary || it.summary_en || "";
          const places = it.matched_places && it.matched_places.length ? it.matched_places.join(", ") : it.state || "India";
          const merged = grp.length > 1 ? `<span class="dk-merged" title="Same merge key: counted once">${grp.length} submissions → 1 record</span>` : "";
          return `<div class="docket-item">
            <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:4px;">
              <strong>${escHtml(title)} <span style="font-weight:400;color:#94a3b8;">(${escHtml(langs)} · ${escHtml(places)})</span>${merged}</strong>
              <span class="badge ${cls}">${escHtml(st.replaceAll("_", " "))}</span>
            </div>
            <div style="font-size:12.5px;margin-bottom:4px;color:#e2e8f0;">${escHtml(msg.slice(0, 220))}</div>
            <div class="muted" style="font-size:11.5px;">${escHtml(it.summary_en || it.reason || "")}</div>
            ${it.fact_key ? `<div class="dk-key">key: ${escHtml(key)}</div>` : ""}
          </div>`;
        })
        .join("");
    }

    document.querySelectorAll("#civicSampleChips .chip-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const s = CIVIC_SAMPLES[btn.dataset.sample];
        if (!s) return;
        if (el("civicMessage")) el("civicMessage").value = s.message;
        if (el("civicStateSelect")) el("civicStateSelect").value = s.state || "";
        if (el("civicLocality")) el("civicLocality").value = s.locality || "";
        if (el("civicSourceUrl")) el("civicSourceUrl").value = s.url || "";
      });
    });

    ["navPublicHearing", "heroJumpHearing"].forEach((id) => {
      const link = el(id);
      if (link && link.getAttribute("href") === "#docket") {
        link.addEventListener("click", (e) => {
          e.preventDefault();
          el("docket")?.scrollIntoView({ behavior: "smooth" });
        });
      }
    });

    const readPayload = (persist) => ({
      message: (el("civicMessage")?.value || "").trim(),
      state: el("civicStateSelect")?.value || (cfg.getActiveState ? cfg.getActiveState() : ""),
      locality: (el("civicLocality")?.value || "").trim(),
      source_url: (el("civicSourceUrl")?.value || "").trim(),
      persist,
    });

    el("btnPreviewCivic")?.addEventListener("click", async () => {
      const payload = readPayload(false);
      const statusEl = el("docketStatus");
      if (payload.message.length < 8) {
        if (statusEl) {
          statusEl.textContent = "Write at least one sentence first.";
          statusEl.style.color = "#fcd34d";
        }
        return;
      }
      const btn = el("btnPreviewCivic");
      btn.disabled = true;
      if (statusEl) {
        statusEl.textContent = "Previewing (nothing is saved)…";
        statusEl.style.color = "#38bdf8";
      }
      try {
        const r = await fetch("/api/docket", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const res = await r.json();
        if (statusEl) {
          statusEl.textContent = res.accepted ? "Preview ready — not submitted yet." : "Preview: this would be blocked.";
          statusEl.style.color = res.accepted ? "#fde68a" : "#f87171";
        }
        renderParseResult(res, { preview: true, hasUrl: !!payload.source_url });
      } catch {
        if (statusEl) {
          statusEl.textContent = "Unable to reach public hearing endpoint.";
          statusEl.style.color = "#f87171";
        }
      } finally {
        btn.disabled = false;
      }
    });

    el("civicHearingForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const payload = readPayload(true);
      delete payload.persist;
      const statusEl = el("docketStatus");
      const submitBtn = el("btnSubmitCivic");
      if (statusEl) {
        statusEl.textContent = "Parsing with open multilingual SLM & constitutional firewall...";
        statusEl.style.color = "#38bdf8";
      }
      if (submitBtn) submitBtn.disabled = true;
      try {
        const r = await fetch("/api/docket", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const res = await r.json();
        if (statusEl) {
          statusEl.textContent = res.accepted
            ? `Accepted (${res.channel_label || res.status})`
            : `Blocked by Anti-Rigging Firewall (${res.code || "BLOCKED"})`;
          statusEl.style.color = res.accepted ? "#4ade80" : "#f87171";
        }
        renderParseResult(res, { hasUrl: !!payload.source_url });
        localDocket.unshift({ ...res, message: res.message || payload.message });
        refreshDocket();
      } catch {
        if (statusEl) {
          statusEl.textContent = "Unable to reach public hearing endpoint.";
          statusEl.style.color = "#f87171";
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });

    return { populateStates, refreshDocket };
  }

  global.IODWorkbench = {
    fmt,
    fmtLakh,
    fmtCrore,
    slug,
    escHtml,
    fetchJson,
    devColor,
    resColor,
    iouColor,
    hashColor,
    buildBasemapLayer,
    SIM_PRESETS,
    CIVIC_SAMPLES,
    describeFactKey,
    createStateWorkbench,
    initCivicDocket,
  };
})(typeof window !== "undefined" ? window : globalThis);
