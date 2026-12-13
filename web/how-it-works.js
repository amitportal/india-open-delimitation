/* India Open Delimitation — "How It Works" page: pipeline stepper, Bond Calculator,
 * seat arithmetic, What-If Lab (uses whatif-engine.js), Public Hearing merge-key checker, glossary.
 * Zero-build vanilla JS.
 */
(function () {
  "use strict";

  const E = window.WhatIfEngine;
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => Number(n || 0).toLocaleString("en-IN");
  const esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  window.IOD_HELP_CONTEXT = () => ({
    key: "hiw",
    tour: [
      { sel: "#pipeSteps", t: "The 8 steps", b: "Click any step to see what happens, what decides it and what people can change." },
      { sel: "#bondForm", t: "Bond Calculator", b: "Tick what two neighbouring villages share and watch how strongly they are tied." },
      { sel: "#arithOut", t: "Seat arithmetic", b: "See how many seats a district gets and when its border has to move." },
      { sel: "#scenarioList", t: "What-If scenarios", b: "Move a school, build a canal or bridge, let families migrate, or redraw a district line." },
      { sel: "#labMap", t: "The toy state", b: "Colours are Assembly seats; white lines are districts; dashed outlines show villages that changed seat." },
      { sel: "#labResult", t: "Read the verdict", b: "“Must anything change?” checks the hard rules; “Full re-run” shows the best-scoring map." },
      { sel: "#btnCompare", t: "Same or different?", b: "Check whether two Public Hearing submissions would be merged into one record." },
    ],
  });

  /* ================================================================== */
  /* 1. Pipeline stepper                                                */
  /* ================================================================== */
  const PIPE = [
    {
      ico: "📜",
      t: "Rules first",
      what: "People debate and publish the rulebook — seat size targets, the ±10% equality limit, the panchayat and barrier weights — before any map exists. The same rules apply to every village in the state.",
      decides: "Open public deliberation on universal rules (Level 1 national, Level 2 per state). No exceptions for named places.",
      you: "Propose a rule idea in the Public Hearing, or test one in the main portal's “Test Rules Live” simulator.",
    },
    {
      ico: "🏘️",
      t: "Villages & wards",
      what: "6.7 lakh revenue villages and town wards are the building blocks, each with its Census headcount. A village is never split. Each block is identified by its location, so renaming or renumbering IDs cannot change the map.",
      decides: "Census population tables and official village / ward boundaries.",
      you: "Report a panchayat split or an enclave that looks wrong in the official records.",
    },
    {
      ico: "🔗",
      t: "Links between neighbours",
      what: "Every pair of neighbouring villages gets a bond (shared panchayat, mandi, hospital, school, canal water, grazing land, forest, quick roads) and a barrier (unbridged river, ridge, mountain pass, protected forest).",
      decides: "Open geography and public service locations, scored by the published formula.",
      you: "Report a new bridge, a year-round ferry, a seasonal closure, or a shared canal / hospital / school / market.",
      link: ["#who", "See the Bond Calculator"],
    },
    {
      ico: "🏔️",
      t: "Remote frontier check",
      what: "A very remote, sparse area may keep its own under-sized seat only if it passes all four physical tests together: density, worst-season travel ≥ 180 min, ≥ 70% natural-barrier border, ≥ 65% risk of being outvoted.",
      decides: "Measured terrain, travel time and population — never a list of state names.",
      you: "Debate the thresholds (they are sliders in the simulator).",
    },
    {
      ico: "🧱",
      t: "Districts",
      what: "Start from today's LGD districts. Each district gets seats = its population ÷ the state quota. If that does not fit a whole number of seats within ±8.2%, whole border panchayats or talukas move to a neighbouring district. HQs stay put and ≥ 55% of each district's area is kept.",
      decides: "Population arithmetic plus district-continuity rules.",
      you: "See the seat arithmetic calculator below.",
      link: ["#districts", "Seat arithmetic"],
    },
    {
      ico: "🗺️",
      t: "Assembly seats",
      what: "Inside each district the villages are grouped into ACs that are equal in population (±10%), connected, keep panchayats whole, and cut weak links or follow barriers. Of all maps that obey these must-rules, the one with the lowest published score J is chosen.",
      decides: "Hard rules first, then the six weighted costs.",
      you: "Try the What-If Lab to see how one change on the ground ripples (or doesn't).",
      link: ["#lab", "Open the What-If Lab"],
    },
    {
      ico: "🏛️",
      t: "Parliament seats",
      what: "Exactly 5 whole, neighbouring ACs form one PC. Here Union-subject links (railways, national highways, river basins) weigh more, and keeping districts together is preferred.",
      decides: "Nesting rules and the Parliament-tier weights.",
      you: "Change ACs per PC in the simulator to see the effect.",
    },
    {
      ico: "🔒",
      t: "Freeze, reserve, audit",
      what: "The finished boundaries are fingerprinted (SHA-256) and published. Only then are SC/ST counts unsealed to choose reserved seats by formula (no two SC Parliament seats side by side) and rotate one-third Women's seats. Anyone can re-run the code and get the same map; a neutral ensemble of random valid maps checks for hidden packing or cracking.",
      decides: "Formula-based reservation and open verification.",
      you: "Download the maps and checksums; run `open-delimitation verify` yourself.",
    },
  ];

  function renderPipeline() {
    const wrap = $("pipeSteps");
    wrap.innerHTML = PIPE.map(
      (p, i) =>
        `<button type="button" role="tab" class="pipe-step${i === 0 ? " active" : ""}" data-i="${i}" aria-selected="${i === 0}">
          <span class="ps-n">${i + 1}</span><span class="ps-ico">${p.ico}</span><span class="ps-t">${esc(p.t)}</span>
        </button>`
    ).join("");
    const show = (i) => {
      wrap.querySelectorAll(".pipe-step").forEach((b) => {
        const on = Number(b.dataset.i) === i;
        b.classList.toggle("active", on);
        b.setAttribute("aria-selected", String(on));
      });
      const p = PIPE[i];
      $("pipeDetail").innerHTML = `
        <div class="pd-title">${p.ico} Step ${i + 1}: ${esc(p.t)}</div>
        <div class="pd-grid">
          <div><div class="pd-k">What happens</div><p>${esc(p.what)}</p></div>
          <div><div class="pd-k">What decides it</div><p>${esc(p.decides)}</p></div>
          <div><div class="pd-k">What people can do</div><p>${esc(p.you)}</p>${p.link ? `<a href="${p.link[0]}" class="pd-link">${esc(p.link[1])} →</a>` : ""}</div>
        </div>`;
    };
    wrap.addEventListener("click", (ev) => {
      const b = ev.target.closest(".pipe-step");
      if (b) show(Number(b.dataset.i));
    });
    show(0);
  }

  /* ================================================================== */
  /* 2. Weights chart                                                   */
  /* ================================================================== */
  const TERM_LABELS = {
    population: ["Population imbalance", "population_variance", "Squared distance of every seat from the average (on top of the hard ±10% limit)."],
    panchayat: ["Split Gram Panchayats", "gp_split_penalty", "Per split, averaged over seats."],
    taluka: ["Split talukas", "subdistrict_split_penalty", "Per split, averaged over seats."],
    bonds: ["Bonds cut", "severed_cohesion_weight", "Sum of the bonds on every link a boundary crosses."],
    barriers: ["Barriers followed (bonus)", "natural_barrier_cut_bonus", "Subtracted: boundaries along rivers, ridges and forests earn points back."],
    travel: ["Travel spread", "hub_travel_time_weight", "How far residents live from the seat's population centre."],
  };

  function renderWeightsChart() {
    const w = E.RULES.acWeights;
    const max = Math.max(...Object.values(w));
    $("weightsChart").innerHTML = Object.entries(TERM_LABELS)
      .map(([k, [label, key, note]]) => {
        const v = w[key];
        const neg = k === "barriers";
        return `<div class="wc-row" title="${esc(note)}">
          <div class="wc-label">${esc(label)}</div>
          <div class="wc-track"><div class="wc-fill ${neg ? "neg" : ""}" style="width:${(v / max) * 100}%"></div></div>
          <div class="wc-val">${neg ? "−" : ""}${v}</div>
        </div>`;
      })
      .join("");
  }

  /* ================================================================== */
  /* 3. Bond Calculator                                                 */
  /* ================================================================== */
  const BOND_PRESETS = {
    same_gp: {
      label: "Same panchayat",
      v: { same_gp: true, same_subdistrict: true, shared_apmc_catchment: true, shared_health_catchment: true, shared_school_catchment: true, road: 9 },
    },
    town: {
      label: "Village & its market town",
      v: { same_subdistrict: true, shared_apmc_catchment: true, shared_health_catchment: true, shared_school_catchment: true, hub_hinterland_link: true, shared_nh_corridor: true, irrB: "0.05", road: 7 },
    },
    river: {
      label: "Across an unbridged river",
      v: { shared_apmc_catchment: true, river: "wide", road: 60, irrA: "0.58", irrB: "0.58" },
    },
    bridged: { label: "…after a bridge is built", v: { shared_apmc_catchment: true, river: "bridged", road: 15, irrA: "0.58", irrB: "0.58" } },
    canal: {
      label: "Canal-irrigated neighbours",
      v: { same_subdistrict: true, shared_apmc_catchment: true, irrA: "0.78", irrB: "0.78", same_wris_subbasin: true, road: 10 },
    },
    pass: { label: "Across a mountain pass", v: { crosses_high_pass: true, elev: 600, irrA: "0.15", irrB: "0.15", pastoral: 50, road: 200 } },
    hills: { label: "Hill herders", v: { same_subdistrict: true, irrA: "0.15", irrB: "0.15", pastoral: 55, forest: 40, road: 25 } },
  };

  function setBondForm(values) {
    const f = $("bondForm");
    f.reset();
    Object.entries(values || {}).forEach(([k, v]) => {
      const el = f.elements[k];
      if (!el) return;
      if (el.type === "checkbox") el.checked = !!v;
      else el.value = String(v);
    });
    renderBond();
  }

  function readBond() {
    const f = $("bondForm");
    const g = (n) => f.elements[n];
    const river = g("river").value;
    const facts = ["shared_canal_command", "shared_grazing_common", "shared_facility_catchment", "bridge_crossing", "seasonal_closure"].filter(
      (k) => g(`f_${k}`).checked
    );
    const past = Number(g("pastoral").value) / 100;
    const forest = Number(g("forest").value) / 100;
    const au = { irrigation_score: Number(g("irrA").value), lulc_l1_pastoral: past, lulc_l1_forest: forest };
    const av = { irrigation_score: Number(g("irrB").value), lulc_l1_pastoral: past, lulc_l1_forest: forest };
    const e = {
      same_gp: g("same_gp").checked,
      same_subdistrict: g("same_subdistrict").checked,
      shared_apmc_catchment: g("shared_apmc_catchment").checked,
      shared_health_catchment: g("shared_health_catchment").checked,
      shared_school_catchment: g("shared_school_catchment").checked,
      hub_hinterland_link: g("hub_hinterland_link").checked,
      shared_nh_corridor: g("shared_nh_corridor").checked,
      shared_rail_corridor: g("shared_rail_corridor").checked,
      same_wris_subbasin: g("same_wris_subbasin").checked,
      crosses_high_pass: g("crosses_high_pass").checked,
      crosses_protected_core: g("crosses_protected_core").checked,
      crosses_wris_basin: g("crosses_wris_basin").checked,
      crosses_unbridged_river: river === "unbridged",
      crosses_wris_river_poly: river === "wide",
      has_highway_bridge: river === "bridged",
      road_travel_minutes: Number(g("road").value),
      elev_diff_m: Number(g("elev").value),
      mid_slope_deg: 0,
      level3_fact_types: facts,
    };
    $("bondPastVal").textContent = `${Math.round(past * 100)}%`;
    $("bondForVal").textContent = `${Math.round(forest * 100)}%`;
    $("bondRoadVal").textContent = `${g("road").value} min`;
    $("bondElevVal").textContent = `${g("elev").value} m`;
    return { au, av, e };
  }

  const PART_META = {
    water: ["Shared water", "#38bdf8"],
    grazing: ["Grazing", "#a3e635"],
    forest: ["Forest", "#22c55e"],
    service: ["Mandi / hospital / school / panchayat", "#f59e0b"],
    road: ["Road", "#94a3b8"],
    highway: ["Highway", "#64748b"],
    basin: ["Same sub-basin", "#0ea5e9"],
    scheduled: ["Scheduled Area", "#a855f7"],
    livelihood: ["Coast / mining / eco-zone", "#f472b6"],
  };

  function renderBond() {
    const { au, av, e } = readBond();
    const g = E.edgeGovernance(au, av, e);
    const net = 10 * g.ac - 8 * g.barrier;
    let verdict;
    let vcls;
    if (net >= 50) {
      verdict = "Very likely to stay in the same seat";
      vcls = "v-strong";
    } else if (net >= 35) {
      verdict = "Usually stay together";
      vcls = "v-good";
    } else if (net >= 15) {
      verdict = "Could go either way — population balance decides";
      vcls = "v-mid";
    } else {
      verdict = "A natural place for a boundary";
      vcls = "v-weak";
    }
    const total = Object.values(g.parts).reduce((a, b) => a + b, 0) || 1;
    const bar = Object.entries(g.parts)
      .filter(([, v]) => v > 0.005)
      .map(([k, v]) => `<div class="bp-seg" style="width:${(v / total) * 100}%;background:${PART_META[k][1]}" title="${esc(PART_META[k][0])}: ${v.toFixed(2)}"></div>`)
      .join("");
    const legend = Object.entries(g.parts)
      .filter(([, v]) => v > 0.005)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `<li><span class="sw" style="background:${PART_META[k][1]}"></span>${esc(PART_META[k][0])}<b>${v.toFixed(2)}</b></li>`)
      .join("");
    const reasons = g.reasons.length
      ? g.reasons.map(([r, v]) => `<li>${esc(r)} <b>${v > 0 ? "+" : ""}${v.toFixed(2)}</b></li>`).join("")
      : "<li>None — nothing physical separates them.</li>";
    const scale = Math.max(0, Math.min(100, (net / 70) * 100));
    $("bondOut").innerHTML = `
      <div class="bo-nums">
        <div class="bo-num"><div class="bo-k"><span data-help="bond">Assembly bond</span></div><div class="bo-v">${g.ac.toFixed(2)}</div></div>
        <div class="bo-num"><div class="bo-k">Parliament bond</div><div class="bo-v">${g.pc.toFixed(2)}</div></div>
        <div class="bo-num"><div class="bo-k"><span data-help="barrier">Barrier</span></div><div class="bo-v">${g.barrier.toFixed(2)}</div></div>
      </div>
      <div class="bo-verdict ${vcls}">
        <div class="bo-vt">${esc(verdict)}</div>
        <div class="bo-gauge"><div class="bo-gauge-fill" style="width:${scale}%"></div></div>
        <div class="bo-vs">Cost of drawing a line between them: <b>10 × ${g.ac.toFixed(2)} − 8 × ${g.barrier.toFixed(2)} = ${net.toFixed(1)}</b> points
          (half of all real neighbouring pairs score about 45). Main reason: <b>${esc(g.dominantLabel)}</b>.</div>
      </div>
      <div class="bo-sub">What the Assembly bond is made of${g.attenuation < 0.999 ? ` <span class="muted">(× ${g.attenuation.toFixed(2)} because the barrier weakens every tie)</span>` : ""}</div>
      <div class="bond-parts">${bar || '<div class="bp-seg" style="width:100%;background:#334155"></div>'}</div>
      <ul class="bp-legend">${legend || "<li>No shared ties.</li>"}</ul>
      <div class="bo-sub">Barrier reasons</div>
      <ul class="bp-legend">${reasons}</ul>
      <p class="hiw-note">This is not a probability. The hard rules come first: if equal population cannot be reached any other way, even a strong bond can be cut — but the software will choose the cheapest cut it can find.</p>`;
  }

  function initBond() {
    $("bondPresets").innerHTML = Object.entries(BOND_PRESETS)
      .map(([k, p]) => `<button type="button" class="btn-dl ghost preset-btn" data-bond-preset="${k}">${esc(p.label)}</button>`)
      .join("");
    $("bondPresets").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-bond-preset]");
      if (!b) return;
      $("bondPresets").querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
      setBondForm(BOND_PRESETS[b.dataset.bondPreset].v);
    });
    $("bondForm").addEventListener("input", renderBond);
    $("bondForm").addEventListener("change", renderBond);
    setBondForm(BOND_PRESETS.same_gp.v);
    $("bondPresets").querySelector("button").classList.add("active");
  }

  /* ================================================================== */
  /* 4. Seat arithmetic + band chart                                    */
  /* ================================================================== */
  function lakhStr(n) {
    if (n >= 1e7) return `${(n / 1e7).toFixed(2)} crore`;
    return `${(n / 1e5).toFixed(2)} lakh`;
  }

  function renderArith() {
    const P = Number($("arState").value) * 1e5;
    const T = Number($("arTarget").value);
    const D = Number($("arDist").value) * 1e5;
    $("arStateVal").textContent = lakhStr(P);
    $("arTargetVal").textContent = lakhStr(T);
    $("arDistVal").textContent = lakhStr(D);
    const K = Math.max(1, Math.round(P / T));
    const q = P / K;
    const exact = D / q;
    const tol = E.RULES.districtDeviation;
    const k = Math.max(1, Math.round(exact));
    const lo = k * q * (1 - tol);
    const hi = k * q * (1 + tol);
    const fits = D >= lo && D <= hi;
    let html = `
      <div class="ar-row"><span>Seats in the state</span><b>${fmt(K)}</b><em>= ${lakhStr(P)} ÷ ${lakhStr(T)}, rounded</em></div>
      <div class="ar-row"><span data-help="quota">Quota per seat</span><b>${fmt(Math.round(q))}</b><em>= state population ÷ ${fmt(K)} seats</em></div>
      <div class="ar-row"><span>Your district's exact share</span><b>${exact.toFixed(2)} seats</b><em>= ${lakhStr(D)} ÷ quota</em></div>
      <div class="ar-row"><span>Nearest whole number</span><b>${k} seat${k > 1 ? "s" : ""}</b><em>fits if population is ${lakhStr(lo)} – ${lakhStr(hi)} (±8.2%)</em></div>`;
    if (fits) {
      html += `<div class="ar-verdict ok">✅ <b>The district keeps its borders.</b> ${k} AC${k > 1 ? "s are" : " is"} drawn inside it, averaging ${fmt(Math.round(D / k))} people (${(((D / k - q) / q) * 100).toFixed(1)}% from the quota).</div>`;
    } else {
      const over = D > hi;
      const moveOut = over ? D - hi : 0;
      const moveIn = over ? 0 : lo - D;
      const alt = over ? k + 1 : Math.max(1, k - 1);
      const altLo = alt * q * (1 - tol);
      const altHi = alt * q * (1 + tol);
      const altNeed = D < altLo ? altLo - D : D > altHi ? D - altHi : 0;
      html += `<div class="ar-verdict warn">⚠️ <b>${k} seats don't fit within ±8.2%.</b> Two options are compared and the one that changes the district least is chosen:
        <ul>
          <li>Keep ${k} seats and ${over ? `move about <b>${fmt(Math.ceil(moveOut))}</b> people (whole border panchayats) <b>out</b> to a neighbour` : `take in about <b>${fmt(Math.ceil(moveIn))}</b> people (whole border panchayats) <b>from</b> a neighbour`}.</li>
          <li>Use ${alt} seat${alt > 1 ? "s" : ""}${altNeed > 0 ? ` and move about <b>${fmt(Math.ceil(altNeed))}</b> people` : " with no transfer"}.</li>
        </ul>
        District HQs stay put and at least 55% of the district's area is kept.</div>`;
    }
    $("arithOut").innerHTML = html;
    drawBandChart(exact);
  }

  function drawBandChart(marker) {
    const svg = $("bandChart");
    const maxS = 8.5;
    const x0 = 30;
    const x1 = 880;
    const sx = (s) => x0 + ((s - 0.5) / (maxS - 0.5)) * (x1 - x0);
    const tol = E.RULES.districtDeviation;
    let out = `<line x1="${x0}" y1="78" x2="${x1}" y2="78" stroke="#475569" stroke-width="1"/>`;
    for (let k = 1; k <= 8; k++) {
      const a = sx(k * (1 - tol));
      const b = sx(Math.min(maxS, k * (1 + tol)));
      out += `<rect x="${a}" y="40" width="${Math.max(1, b - a)}" height="30" rx="4" fill="rgba(34,197,94,0.35)" stroke="#22c55e"/>`;
      out += `<text x="${(a + b) / 2}" y="60" text-anchor="middle" font-size="12" fill="#bbf7d0" font-weight="700">${k}</text>`;
    }
    for (let s = 1; s <= 8; s++) {
      out += `<line x1="${sx(s)}" y1="74" x2="${sx(s)}" y2="82" stroke="#64748b"/><text x="${sx(s)}" y="96" text-anchor="middle" font-size="11" fill="#93a6c2">${s}.0</text>`;
    }
    out += `<text x="${x0}" y="114" font-size="11" fill="#93a6c2">District population measured in “seats' worth” (district population ÷ quota). Gaps = no whole number fits.</text>`;
    out += `<text x="${x0}" y="28" font-size="11" fill="#93a6c2">Green: populations that fit that many seats within ±8.2%</text>`;
    if (marker > 0.5 && marker < maxS) {
      out += `<line x1="${sx(marker)}" y1="32" x2="${sx(marker)}" y2="80" stroke="#eab308" stroke-width="3"/><circle cx="${sx(marker)}" cy="32" r="5" fill="#eab308"/>`;
      out += `<text x="${Math.min(x1 - 60, sx(marker) + 8)}" y="36" font-size="11" fill="#fde68a" font-weight="700">your district</text>`;
    }
    svg.innerHTML = out;
  }

  function initArith() {
    ["arState", "arTarget", "arDist"].forEach((id) => $(id).addEventListener("input", renderArith));
    renderArith();
  }

  /* ================================================================== */
  /* 5. What-If Lab                                                     */
  /* ================================================================== */
  const PALETTE = ["#0ea5e9", "#f97316", "#22c55e", "#a855f7", "#eab308", "#ec4899", "#14b8a6", "#ef4444", "#84cc16", "#6366f1", "#f59e0b", "#06b6d4"];
  const lab = {
    params: { acTarget: 27500, maxDeviation: E.RULES.maxDeviation, weights: Object.assign({}, E.RULES.acWeights) },
    base: null,
    baseWorld: null,
    geom: null,
    scenario: "build_canal",
    variant: null,
    amount: null,
    view: "full",
    dim: "3d",
    stage3d: null,
    stage3dWorldKey: "",
    color: "seat",
    showBonds: false,
    showPop: false,
    selected: null,
    selectedEdge: null,
    cache: new Map(),
    current: null,
  };

  function paramsKey() {
    return JSON.stringify([lab.params.maxDeviation, lab.params.weights]);
  }

  function ensureBase() {
    if (lab.base && lab.baseKey === paramsKey()) return;
    lab.baseWorld = E.buildWorld({ scenario: "baseline" });
    lab.base = E.solveBaseline(lab.baseWorld, lab.params);
    lab.baseKey = paramsKey();
    lab.cache.clear();
  }

  function runScenario() {
    ensureBase();
    const sc = E.SCENARIOS[lab.scenario];
    const amount = sc.slider ? (lab.amount ?? sc.slider.value) : undefined;
    const key = `${lab.scenario}|${lab.variant || ""}|${amount ?? ""}|${paramsKey()}`;
    if (lab.cache.has(key)) return lab.cache.get(key);
    const opts = { scenario: lab.scenario };
    if (lab.variant) opts.variant = lab.variant;
    if (amount !== undefined) opts.amount = amount;
    const world = E.buildWorld(opts);
    let res;
    if (lab.scenario === "baseline") {
      res = { world, repair: lab.base, full: lab.base };
    } else {
      const repair = E.solvePlan(world, Object.assign({}, lab.params, { mode: "repair", warmStart: lab.base }));
      const full = E.solvePlan(world, Object.assign({}, lab.params, { mode: "full", warmStart: lab.base }));
      res = { world, repair, full };
    }
    res.dRepair = E.diffPlans(lab.base, res.repair);
    res.dFull = E.diffPlans(lab.base, res.full);
    res.todayOnNew = scoreTodayOn(world);
    lab.cache.set(key, res);
    return res;
  }

  /** Score today's seats under the scenario's inputs (same quota & edges as the new world). */
  function scoreTodayOn(world) {
    const seats = lab.base.seats.map((s) => s.villages.slice());
    const sc = E.scorePlan(world, seats, lab.params);
    const devs = seats.map((vs) => {
      const p = vs.reduce((a, id) => a + world.villages[id].population, 0);
      return { pop: p, dev: (p - sc.quota) / sc.quota };
    });
    return { quota: sc.quota, devs, ev: sc.ev };
  }

  function seatColorIndex(plan, diff, seatIdx) {
    if (plan === lab.base || !diff) return seatIdx;
    return diff.seatMap.get(seatIdx);
  }

  function hubColor(id) {
    if (!id) return "#1f2937";
    let h = 2166136261;
    for (let i = 0; i < id.length; i++) {
      h ^= id.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `hsl(${Math.abs(h) % 360}, 55%, 45%)`;
  }

  function currentView(res) {
    if (lab.view === "today") return { plan: lab.base, world: lab.baseWorld, diff: null, label: "Today" };
    if (lab.view === "repair") return { plan: res.repair, world: res.world, diff: res.dRepair, label: "What must change" };
    return { plan: res.full, world: res.world, diff: res.dFull, label: "Full re-run" };
  }

  function drawLab() {
    const res = lab.current;
    if (!res) return;
    const { plan, world, diff } = currentView(res);
    const svg = $("labMap");
    const V = world.villages;
    const geom = lab.geom || (lab.geom = E.buildGeometry(world));
    const owner = plan.owner;
    const distOf = plan.alloc.districtOf;
    const movedSet = new Set(diff ? diff.moved : []);
    const edgeByKey = new Map(world.edges.map((e) => [e.key, e]));

    let out = `<defs>
      <radialGradient id="valleyBg" cx="46%" cy="44%" r="68%">
        <stop offset="0%" stop-color="#132235"/>
        <stop offset="100%" stop-color="#09111d"/>
      </radialGradient>
      <radialGradient id="hillShade" cx="18%" cy="88%" r="36%">
        <stop offset="0%" stop-color="#a16207" stop-opacity="0.34"/>
        <stop offset="55%" stop-color="#78350f" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="#78350f" stop-opacity="0"/>
      </radialGradient>
      <pattern id="forestCanopy" width="12" height="12" patternUnits="userSpaceOnUse">
        <circle cx="4" cy="4" r="2.2" fill="rgba(74,222,128,0.28)"/>
        <circle cx="9.5" cy="9" r="1.8" fill="rgba(134,239,172,0.22)"/>
      </pattern>
      <marker id="arrowHead" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
        <path d="M0,0 L8,4 L0,8 z" fill="#fde68a"/>
      </marker>
    </defs>
    <rect x="0" y="0" width="600" height="480" fill="url(#valleyBg)"/>
    <rect x="0" y="0" width="600" height="480" fill="url(#hillShade)" pointer-events="none"/>`;

    // 1. Organic 16-vertex cadastral village polygons
    V.forEach((v) => {
      const cell = geom.cells[v.id];
      let fill;
      if (lab.color === "seat") fill = PALETTE[seatColorIndex(plan, diff, owner.get(v.id)) % PALETTE.length];
      else if (lab.color === "district") fill = distOf.get(v.id) === "W" ? "#1d4ed8" : "#b45309";
      else if (lab.color === "school") fill = hubColor(v.nearest_school_id);
      else if (lab.color === "mandi") fill = hubColor(v.nearest_apmc_id);
      else if (lab.color === "health") fill = hubColor(v.nearest_health_id);
      else fill = `hsl(195, 78%, ${18 + v.irrigation_score * 48}%)`;
      const op = lab.color === "seat" ? 0.56 : 0.72;
      out += `<path d="${cell.path}" fill="${fill}" fill-opacity="${op}" stroke="rgba(15,23,42,0.52)" stroke-width="0.9" stroke-linejoin="round" data-v="${v.id}" class="lab-cell"><title>${esc(v.name)} · ${fmt(v.population)} people · Elev ${v.mean_elevation_m}m</title></path>`;
      if (v.sanctuary) {
        out += `<path d="${cell.path}" fill="url(#forestCanopy)" stroke="rgba(34,197,94,0.45)" stroke-width="1" pointer-events="none"/>`;
      }
      if (v.level_2011 === "Town") {
        // Organic urban footprint halo
        out += `<circle cx="${cell.cx}" cy="${cell.cy}" r="18" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.72)" stroke-width="1.4" stroke-dasharray="3 2" pointer-events="none"/>`;
      } else if (!v.sanctuary) {
        // Subtle settlement hamlet dot
        out += `<circle cx="${cell.cx}" cy="${cell.cy}" r="1.9" fill="rgba(241,245,249,0.45)" pointer-events="none"/>`;
      }
    });

    // 2. Topographic contour rings over SW hills (elevation relief)
    geom.hillContours.forEach((hc, idx) => {
      out += `<ellipse cx="${hc.cx}" cy="${hc.cy}" rx="${hc.rx}" ry="${hc.ry}" transform="rotate(${hc.rot} ${hc.cx} ${hc.cy})" fill="none" stroke="rgba(253,230,138,${0.18 + idx * 0.07})" stroke-width="${idx === 3 ? 1.3 : 0.9}" stroke-dasharray="${idx === 0 ? "5 4" : "none"}" pointer-events="none"/>`;
    });
    const peak = geom.hillContours[3];
    out += `<text x="${peak.cx}" y="${peak.cy + 3}" text-anchor="middle" font-size="8.5" fill="#fde68a" opacity="0.78" font-weight="700" pointer-events="none">▲ 900m RIDGE</text>`;

    // 3. Curving regional roads & National Highway
    geom.localRoadPaths.forEach((d) => {
      out += `<path d="${d}" fill="none" stroke="rgba(203,213,225,0.28)" stroke-width="2.2" stroke-linecap="round" pointer-events="none"/>`;
    });
    out += `<path d="${geom.nhPath}" fill="none" stroke="rgba(15,23,42,0.65)" stroke-width="4.4" stroke-linecap="round" pointer-events="none"/>`;
    out += `<path d="${geom.nhPath}" fill="none" stroke="#e2e8f0" stroke-opacity="0.72" stroke-width="2.1" stroke-dasharray="7 5" stroke-linecap="round" pointer-events="none"/>`;

    // 4. Contour-aligned irrigation canal & distributaries (when active)
    if (world.canalCells && world.canalCells.length) {
      const mainPts = world.canalCells.slice(0, 5).map((id) => [geom.cells[id].cx, geom.cells[id].cy]);
      out += `<path d="${geom.smoothPath(mainPts)}" fill="none" stroke="#0891b2" stroke-width="6.5" stroke-opacity="0.5" stroke-linecap="round" pointer-events="none"/>`;
      out += `<path d="${geom.smoothPath(mainPts)}" fill="none" stroke="#67e8f9" stroke-width="3.2" stroke-linecap="round" pointer-events="none"/>`;
      [[6, 4, 6, 5], [5, 4, 5, 5], [5, 5, 5, 6], [6, 5, 6, 6]].forEach(([c1, r1, c2, r2]) => {
        const p1 = geom.cells[E.idOf(c1, r1)];
        const p2 = geom.cells[E.idOf(c2, r2)];
        const midX = ((p1.cx + p2.cx) / 2 + 5).toFixed(1);
        const midY = ((p1.cy + p2.cy) / 2).toFixed(1);
        out += `<path d="M${p1.cx},${p1.cy} Q${midX},${midY} ${p2.cx},${p2.cy}" fill="none" stroke="#67e8f9" stroke-width="2.1" stroke-opacity="0.82" stroke-linecap="round" pointer-events="none"/>`;
      });
    }

    // 5. Winding foothill tributary + meandering main river following exact village seam + angled bridges
    out += `<path d="${geom.tributaryPath}" fill="none" stroke="#38bdf8" stroke-width="2.4" stroke-opacity="0.65" stroke-linecap="round" pointer-events="none"/>`;
    out += `<path d="${geom.riverPath}" fill="none" stroke="#1e3a8a" stroke-width="11" stroke-opacity="0.6" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>`;
    out += `<path d="${geom.riverPath}" fill="none" stroke="#3b82f6" stroke-width="7.2" stroke-opacity="0.92" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>`;
    out += `<path d="${geom.riverPath}" fill="none" stroke="#bae6fd" stroke-width="1.6" stroke-opacity="0.55" stroke-dasharray="10 9" stroke-linecap="round" pointer-events="none"/>`;
    (world.bridgedRows || []).forEach((r) => {
      const br = geom.bridgeAtRow(r);
      out += `<g transform="translate(${br.x} ${br.y}) rotate(${br.angle})" pointer-events="none"><rect x="-15" y="-4.5" width="30" height="9" rx="2.5" fill="#e7e5e4" stroke="#44403c" stroke-width="1.3"/><line x1="-11" y1="0" x2="11" y2="0" stroke="#78716c" stroke-width="1" stroke-dasharray="3 2"/><title>All-weather road bridge</title></g>`;
    });

    // 6. Optional bonds & barriers graph overlay (curved links between organic centroids)
    if (lab.showBonds) {
      world.edges.forEach((e) => {
        const a = geom.cells[e.u];
        const b = geom.cells[e.v];
        out += `<line x1="${a.cx}" y1="${a.cy}" x2="${b.cx}" y2="${b.cy}" stroke="#bbf7d0" stroke-opacity="0.72" stroke-width="${(0.4 + e.gov.ac * 0.8).toFixed(2)}" stroke-linecap="round" pointer-events="none"/>`;
        if (e.gov.barrier >= 0.4) {
          out += `<line x1="${a.cx}" y1="${a.cy}" x2="${b.cx}" y2="${b.cy}" stroke="#f87171" stroke-width="2" stroke-dasharray="3 3" pointer-events="none"/>`;
        }
      });
    }

    // 7. Seasonal closure markers along actual shared seam
    (world.closureEdges || []).forEach((k) => {
      const pts = geom.sharedBorders.get(k);
      const mid = pts ? pts[Math.floor(pts.length / 2)] : null;
      if (mid) {
        out += `<circle cx="${mid[0]}" cy="${mid[1]}" r="9" fill="#7f1d1d" stroke="#fca5a5" stroke-width="1.2" pointer-events="none"/>`;
        out += `<text x="${mid[0]}" y="${mid[1] + 4}" text-anchor="middle" font-size="11" fill="#fecaca" font-weight="900" pointer-events="none">✕</text>`;
      }
    });

    // 8. Organic District Walls & Clickable "Why This Line?" AC Boundaries
    geom.sharedBorders.forEach((pts, key) => {
      const [u, v] = key.split(":").map(Number);
      const isDist = distOf.get(u) !== distOf.get(v);
      const isAc = !isDist && owner.get(u) !== owner.get(v);
      if (!isDist && !isAc) return;
      const d = "M" + pts.map((p) => `${p[0]},${p[1]}`).join(" L");
      const isSelEdge = lab.selectedEdge === key;
      const e = edgeByKey.get(key);
      const isBar = e && e.gov.barrier >= 0.4;
      if (isDist) {
        out += `<path d="${d}" fill="none" stroke="#020617" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>`;
        out += `<path d="${d}" fill="none" stroke="${isSelEdge ? "#fde047" : "#f8fafc"}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>`;
      } else {
        out += `<path d="${d}" fill="none" stroke="#020617" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>`;
        out += `<path d="${d}" fill="none" stroke="${isSelEdge ? "#fde047" : isBar ? "#f97316" : "#fbbf24"}" stroke-width="${isSelEdge ? 3.4 : isBar ? 2.4 : 1.7}" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>`;
      }
      // Wide invisible click target so citizens can click ANY border line to ask "Why This Line?"
      out += `<path d="${d}" fill="none" stroke="transparent" stroke-width="11" stroke-linecap="round" data-edge="${key}" style="cursor:pointer;"><title>Click to inspect why this ${isDist ? "district" : "AC"} boundary is here (${esc(V[u].name)} ↔ ${esc(V[v].name)})</title></path>`;
    });

    // 9. Changed-seat highlight & selected-village organic outline
    V.forEach((v) => {
      const cell = geom.cells[v.id];
      if (movedSet.has(v.id)) {
        out += `<path d="${cell.path}" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-dasharray="5 3" stroke-linejoin="round" pointer-events="none"/>`;
      }
      if (lab.selected === v.id) {
        out += `<path d="${cell.path}" fill="none" stroke="#fde047" stroke-width="3.2" stroke-linejoin="round" pointer-events="none"/>`;
      }
    });

    // 10. Public hubs (positioned organically around village centroid)
    const off = { mandi: [-13, -10], health: [0, -14], school: [13, -10] };
    const ico = { mandi: "🏪", health: "🏥", school: "🏫" };
    world.hubs.forEach((h) => {
      const cell = geom.cells[E.idOf(h.c, h.r)];
      const [ox, oy] = off[h.kind];
      out += `<text x="${(cell.cx + ox).toFixed(1)}" y="${(cell.cy + oy).toFixed(1)}" text-anchor="middle" font-size="13" pointer-events="none">${ico[h.kind]}<title>${esc(h.label)}</title></text>`;
    });
    if (world.scenario === "move_school") {
      const moved = world.hubs.find((h) => /relocated/.test(h.label));
      const orig = moved && lab.baseWorld.hubs.find((h) => h.id === moved.id);
      if (moved && orig) {
        const c1 = geom.cells[E.idOf(orig.c, orig.r)];
        const c2 = geom.cells[E.idOf(moved.c, moved.r)];
        out += `<path d="M${c1.cx + 12},${c1.cy - 10} Q${(c1.cx + c2.cx) / 2},${(c1.cy + c2.cy) / 2 - 22} ${c2.cx + 12},${c2.cy - 10}" fill="none" stroke="#fde68a" stroke-width="2.2" stroke-dasharray="4 3" marker-end="url(#arrowHead)" pointer-events="none"/>` +
          `<text x="${c1.cx + 12}" y="${c1.cy - 10}" text-anchor="middle" font-size="13" opacity="0.35" pointer-events="none">🏫</text>`;
      }
    }

    // 11. Migration badges
    (world.migrateFrom || []).forEach((id) => {
      const cell = geom.cells[id];
      out += `<circle cx="${cell.cx - 12}" cy="${cell.cy + 12}" r="7.5" fill="#ef4444" stroke="#7f1d1d" pointer-events="none"/><text x="${cell.cx - 12}" y="${cell.cy + 16}" text-anchor="middle" font-size="11" fill="#fff" font-weight="900" pointer-events="none">−</text>`;
    });
    (world.migrateTo || []).forEach((id) => {
      const cell = geom.cells[id];
      out += `<circle cx="${cell.cx - 12}" cy="${cell.cy + 12}" r="7.5" fill="#22c55e" stroke="#14532d" pointer-events="none"/><text x="${cell.cx - 12}" y="${cell.cy + 16}" text-anchor="middle" font-size="11" fill="#052e16" font-weight="900" pointer-events="none">+</text>`;
    });

    // 12. Town labels, optional population numbers, and district titles
    V.forEach((v) => {
      const cell = geom.cells[v.id];
      if (v.level_2011 === "Town") {
        out += `<text x="${cell.cx}" y="${cell.cy + 12}" text-anchor="middle" font-size="9.5" fill="#fff" font-weight="800" stroke="#020617" stroke-width="2.4" paint-order="stroke" pointer-events="none">${v.c <= 4 ? "PASHCHIM TOWN" : "PURVA TOWN"}</text>`;
      }
      if (lab.showPop) {
        out += `<text x="${cell.cx}" y="${cell.cy + (v.level_2011 === "Town" ? 23 : 11)}" text-anchor="middle" font-size="9.5" fill="#f8fafc" font-weight="700" stroke="#020617" stroke-width="2" paint-order="stroke" pointer-events="none">${(v.population / 1000).toFixed(1)}k</text>`;
      }
    });
    out += `<text x="155" y="472" text-anchor="middle" font-size="10.5" fill="#e2e8f0" opacity="0.92" font-weight="700" letter-spacing="0.06em" pointer-events="none">PASHCHIM DISTRICT</text>`;
    out += `<text x="445" y="472" text-anchor="middle" font-size="10.5" fill="#e2e8f0" opacity="0.92" font-weight="700" letter-spacing="0.06em" pointer-events="none">PURVA DISTRICT</text>`;
    svg.innerHTML = out;
    drawLegend(plan, diff);
    syncLab3D(plan, world, diff, geom, movedSet, edgeByKey);
  }

  function labVillageColor(v, plan, diff, owner, distOf) {
    if (lab.color === "seat") return PALETTE[seatColorIndex(plan, diff, owner.get(v.id)) % PALETTE.length];
    if (lab.color === "district") return distOf.get(v.id) === "W" ? "#1d4ed8" : "#b45309";
    if (lab.color === "school") return hubColor(v.nearest_school_id);
    if (lab.color === "mandi") return hubColor(v.nearest_apmc_id);
    if (lab.color === "health") return hubColor(v.nearest_health_id);
    const pct = Math.round(18 + v.irrigation_score * 48);
    return `hsl(195, 78%, ${pct}%)`;
  }

  function syncLab3D(plan, world, diff, geom, movedSet, edgeByKey) {
    const host = $("labMap3d");
    const svg = $("labMap");
    if (!host || !svg) return;
    const G = window.IODGis3D;
    const use3d = Boolean(lab.dim === "3d" && G && G.isWebGLAvailable());
    host.classList.toggle("hidden", !use3d);
    svg.classList.toggle("hidden", use3d);
    if (!use3d) {
      if (lab.stage3d) lab.stage3d.setVisible(false);
      return;
    }

    const V = world.villages;
    const owner = plan.owner;
    const distOf = plan.alloc.districtOf;

    if (!lab.stage3d) {
      lab.stage3d = G.createStage(host, {
        isGeo: false,
        captureWheel: false,
        yaw: -0.26,
        pitch: 0.72,
        hintText: "80-Village 3D Valley · Drag to rotate · Click village or boundary wall",
        onFallback() {
          lab.dim = "2d";
          host.classList.add("hidden");
          svg.classList.remove("hidden");
          const btns = $("labDimBtns");
          if (btns) btns.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.labDim === "2d"));
        },
        getTooltipHtml(feat) {
          const p = (feat && feat.properties) || {};
          const v = (lab.current && currentView(lab.current).world.villages[p.id]) || p;
          const curPlan = lab.current && currentView(lab.current).plan;
          const acNum = curPlan ? curPlan.owner.get(p.id) + 1 : "";
          return `<strong>${esc(v.name || "Village")}</strong> · AC ${acNum}<br>${fmt(v.population || 0)} people · Elev ${v.mean_elevation_m || 0}m · Slope ${v.slope_deg || 0}°`;
        },
        getBoundaryTooltipHtml(p) {
          return `<strong>Why This Line?</strong> ${esc(p.seat_a_name || "")} ↔ ${esc(p.seat_b_name || "")}<br>${esc(p.rule_title || "")}`;
        },
        onFeatureClick(feat) {
          if (!feat || !feat.properties) return;
          lab.selected = Number(feat.properties.id);
          lab.selectedEdge = null;
          drawLab();
          renderInspect();
        },
        onBoundaryClick(p) {
          if (!p || !p.edge_key) return;
          lab.selectedEdge = String(p.edge_key);
          lab.selected = null;
          drawLab();
          renderInspect();
        },
      });
    }
    lab.stage3d.setVisible(true);

    const getColor = (feat) => {
      const id = feat.properties.id;
      const v = V[id];
      return labVillageColor(v, plan, diff, owner, distOf);
    };
    const getHeight = (feat) => {
      const id = feat.properties.id;
      const v = V[id];
      const base = 0.22 + G.terrainScoreFromProps(v) * 1.68;
      const bump = movedSet.has(id) ? 0.24 : 0;
      const selBump = lab.selected === id ? 0.16 : 0;
      return base + bump + selBump;
    };

    if (!lab.stage3dWorldKey) {
      lab.stage3dWorldKey = "built";
      const villageFc = {
        type: "FeatureCollection",
        features: V.map((v) => {
          const cell = geom.cells[v.id];
          const ring = cell.ring.concat([cell.ring[0]]);
          return {
            type: "Feature",
            properties: {
              id: v.id,
              name: v.name,
              population: v.population,
              mean_elevation_m: v.mean_elevation_m,
              slope_deg: v.slope_deg,
              sanctuary: Boolean(v.sanctuary),
            },
            geometry: { type: "Polygon", coordinates: [ring] },
          };
        }),
      };
      lab.stage3d.setGeoJSON(villageFc, {
        bbox: [0, 0, 600, 480],
        isGeo: false,
        bevelEnabled: true,
        simplifyTol: 0.005,
        getColor,
        getHeight,
      });
      const forestFc = {
        type: "FeatureCollection",
        features: V.filter((v) => v.sanctuary).map((v) => {
          const cell = geom.cells[v.id];
          return {
            type: "Feature",
            properties: { layer: "protected_core" },
            geometry: { type: "Polygon", coordinates: [cell.ring.concat([cell.ring[0]])] },
          };
        }),
      };
      lab.stage3d.setForests(forestFc);
    } else {
      lab.stage3d.updateFeaturesStyle({ getColor, getHeight, animate: true, durationMs: 320 });
    }

    // Rivers + active irrigation canal
    const riverFeats = [
      { type: "Feature", properties: { layer: "major_river" }, geometry: { type: "LineString", coordinates: geom.riverPts } },
    ];
    if (world.canalCells && world.canalCells.length) {
      const mainPts = world.canalCells.slice(0, 5).map((id) => [geom.cells[id].cx, geom.cells[id].cy]);
      riverFeats.push({ type: "Feature", properties: { layer: "major_river" }, geometry: { type: "LineString", coordinates: mainPts } });
    }
    lab.stage3d.setRivers({ type: "FeatureCollection", features: riverFeats });

    // District & AC boundary walls (clickable in 3D!)
    const bndFeats = [];
    geom.sharedBorders.forEach((pts, key) => {
      const [u, v] = key.split(":").map(Number);
      const isDist = distOf.get(u) !== distOf.get(v);
      const isAc = !isDist && owner.get(u) !== owner.get(v);
      if (!isDist && !isAc) return;
      const e = edgeByKey.get(key);
      const isBar = e && e.gov.barrier >= 0.4;
      const isSel = lab.selectedEdge === key;
      bndFeats.push({
        type: "Feature",
        properties: {
          edge_key: key,
          seat_a_name: V[u].name,
          seat_b_name: V[v].name,
          rule_title: isDist ? "District Wall (Pashchim | Purva)" : isBar ? `Natural Barrier (${e.gov.dominantLabel})` : "Assembly Seat Boundary",
          delta_j: isDist ? 42 : isBar ? 32 : 16,
          avg_barrier_affinity: isDist ? 0.9 : isBar ? e.gov.barrier : 0.2,
          wall_color: isSel ? "#fde047" : isDist ? "#f8fafc" : isBar ? "#f97316" : "#fbbf24",
          wall_emissive: isSel ? "#854d0e" : isDist ? "#475569" : isBar ? "#7c2d12" : "#713f12",
        },
        geometry: { type: "LineString", coordinates: pts },
      });
    });
    lab.stage3d.setBoundaries({ type: "FeatureCollection", features: bndFeats });

    // 3D Civic Hub buildings (mandis, hospitals, schools) + active bridges
    const hubColors = { mandi: "#f59e0b", health: "#fb7185", school: "#38bdf8" };
    const markers = world.hubs.map((h) => {
      const v = V[E.idOf(h.c, h.r)];
      const cell = geom.cells[v.id];
      const liftY = 0.25 + G.terrainScoreFromProps(v) * 1.68;
      return { coord: [cell.cx, cell.cy], kind: h.kind, color: hubColors[h.kind] || "#fbbf24", y: liftY, height: 0.42 };
    });
    (world.bridgedRows || []).forEach((r) => {
      const br = geom.bridgeAtRow(r);
      markers.push({ coord: [br.x, br.y], kind: "hub", color: "#fde047", y: 0.85, height: 0.28 });
    });
    lab.stage3d.setMarkers(markers);
    if (lab.selected != null) {
      lab.stage3d.highlightFeature((f) => f && f.properties && f.properties.id === lab.selected);
    }
  }

  function drawLegend(plan, diff) {
    let modeHtml = "";
    if (lab.color === "seat") {
      modeHtml = plan.seats
        .map((s, i) => {
          const ci = seatColorIndex(plan, diff, i);
          return `<span class="legend-item"><span class="swatch" style="background:${PALETTE[ci % PALETTE.length]}"></span>AC ${ci + 1} <em>${(s.deviation * 100 >= 0 ? "+" : "") + (s.deviation * 100).toFixed(1)}%</em></span>`;
        })
        .join("");
    } else if (lab.color === "district") {
      modeHtml = `<span class="legend-item"><span class="swatch" style="background:#1d4ed8"></span>Pashchim</span><span class="legend-item"><span class="swatch" style="background:#b45309"></span>Purva</span>`;
    } else if (lab.color === "irrigation") {
      modeHtml = `<span class="legend-item"><span class="swatch" style="background:hsl(195,80%,20%)"></span>dry / town</span><span class="legend-item"><span class="swatch" style="background:hsl(195,80%,57%)"></span>canal-irrigated</span>`;
    } else {
      modeHtml = `<span class="legend-item">Each colour = villages whose nearest ${lab.color === "mandi" ? "mandi" : lab.color === "school" ? "senior-secondary school" : "hospital"} is the same</span>`;
    }
    $("labLegend").innerHTML = `${modeHtml}
      <span class="legend-sep"></span>
      <span class="legend-item"><span class="lg-line white"></span>District line</span>
      <span class="legend-item"><span class="lg-line dark"></span>AC line</span>
      <span class="legend-item"><span class="lg-line river"></span>River</span>
      <span class="legend-item"><span class="lg-line nh"></span>Nat. highway</span>
      <span class="legend-item"><span class="lg-moved"></span>Changed seat</span>
      <span class="legend-item">🏪 mandi · 🏥 hospital · 🏫 school · ▲ hills</span>`;
  }

  function villageList(ids, V, max) {
    const names = ids.slice(0, max || 6).map((id) => V[id].name);
    return names.join(", ") + (ids.length > (max || 6) ? ` and ${ids.length - (max || 6)} more` : "");
  }

  function termDeltaText(before, after) {
    const items = Object.keys(TERM_LABELS)
      .map((k) => [k, after[k] - before[k]])
      .filter(([, d]) => Math.abs(d) > 0.05)
      .sort((a, b) => a[1] - b[1]);
    if (!items.length) return "";
    return items
      .slice(0, 3)
      .map(([k, d]) => `${TERM_LABELS[k][0].toLowerCase()} ${d > 0 ? "+" : ""}${d.toFixed(1)}`)
      .join(", ");
  }

  function renderLabResult() {
    const res = lab.current;
    const sc = E.SCENARIOS[lab.scenario];
    const V = res.world.villages;
    const base = lab.base;
    const todayNew = res.todayOnNew;
    const fullPlan = res.full;
    const rep = res.repair;
    const parts = [];
    parts.push(`<div class="lr-head">${sc.icon} ${esc(sc.title)}</div>`);
    parts.push(`<p class="lr-short">${esc(sc.short)}</p>`);
    parts.push(`<div class="lr-touch"><b>What changes in the inputs:</b> ${esc(sc.touches || "")}</div>`);

    if (lab.scenario === "baseline") {
      parts.push(`<div class="verdict ok"><div class="v-title">Today's map</div><div class="v-body">${base.seats.length} Assembly seats: ${base.alloc.seats.W} in Pashchim, ${base.alloc.seats.E} in Purva. Every seat is within ±10% (largest gap ${(base.ev.maxDev * 100).toFixed(1)}%). Score J = <b>${base.ev.J.toFixed(1)}</b>. Pick a scenario on the left to change something.</div></div>`);
      parts.push(scoreTable(base.ev.terms, null));
      $("labResult").innerHTML = parts.join("");
      return;
    }

    // ---- Must anything change? (hard rules)
    const seatsChanged = Object.keys(base.alloc.seats).some((d) => base.alloc.seats[d] !== rep.alloc.seats[d]);
    const transfers = rep.alloc.transfers || [];
    const violators = todayNew.devs
      .map((d, i) => ({ i, dev: d.dev }))
      .filter((d) => Math.abs(d.dev) > lab.params.maxDeviation + 1e-9);
    let forcedHtml;
    let forced = false;
    if (seatsChanged) {
      forced = true;
      const exact = rep.alloc.exact;
      forcedHtml = `<b>Yes — seats follow people.</b> Seats per district are re-counted from population: Pashchim ${base.alloc.seats.W} → <b>${rep.alloc.seats.W}</b> (exact share ${exact.W.toFixed(2)}), Purva ${base.alloc.seats.E} → <b>${rep.alloc.seats.E}</b> (exact share ${exact.E.toFixed(2)}).`;
      if (transfers.length) forcedHtml += ` To fit the ±8.2% district band, ${villageList(transfers.map((t) => t.id), V)} move${transfers.length === 1 ? "s" : ""} to ${transfers[0].to === "E" ? "Purva" : "Pashchim"} district.`;
      forcedHtml += ` The ACs of the affected districts have to be re-fitted (${res.dRepair.moved.length} villages change seat).`;
    } else if (transfers.length) {
      forced = true;
      forcedHtml = `<b>Yes.</b> ${transfers[0].from === "W" ? "Pashchim" : "Purva"} no longer fits a whole number of seats within ±8.2%, so ${villageList(transfers.map((t) => t.id), V)} move${transfers.length === 1 ? "s" : ""} to the neighbouring district first. Then the fewest possible villages change AC: <b>${res.dRepair.moved.length}</b>.`;
    } else if (violators.length) {
      forced = true;
      const vtxt = violators.map((v) => `AC ${v.i + 1} would be at ${(v.dev * 100 >= 0 ? "+" : "") + (v.dev * 100).toFixed(1)}%`).join("; ");
      forcedHtml = `<b>Yes.</b> ${vtxt} — outside the ±10% limit. The fewest possible villages switch seat to fix it (${res.dRepair.moved.length}): <b>${villageList(res.dRepair.moved, V)}</b>.`;
    } else if (lab.scenario === "district_redraw") {
      forced = true;
      forcedHtml = `<b>Yes.</b> ACs must sit inside one district, and seats per district are re-counted.`;
    } else {
      const maxDev = Math.max(...todayNew.devs.map((d) => Math.abs(d.dev)));
      forcedHtml = `<b>No.</b> Every AC is still within ±10% (largest gap ${(maxDev * 100).toFixed(1)}%), still one connected piece and still inside its district. Today's map stays valid — only the preference score changes.`;
    }

    // ---- Full re-run
    const nFull = res.dFull.moved.length;
    let fullHtml;
    const scoreLine = `Score J (lower is better): today's map ${base.ev.J.toFixed(1)}${Math.abs(todayNew.ev.J - base.ev.J) > 0.05 ? ` → ${todayNew.ev.J.toFixed(1)} with the new inputs` : ""}; best re-run ${fullPlan.ev.J.toFixed(1)}.`;
    if (nFull === 0) {
      fullHtml = `<b>No village switches.</b> Today's map is still the best one the rules can find. ${scoreLine}${fullPlan.closest ? ` The closest alternative (moving ${esc(V[fullPlan.closest.village].name)}) would be ${fullPlan.closest.dJ.toFixed(1)} points worse.` : ""}`;
    } else {
      const td = termDeltaText(todayNew.ev.terms, fullPlan.ev.terms);
      fullHtml = `<b>${nFull} village${nFull > 1 ? "s switch" : " switches"} seat:</b> ${esc(villageList(res.dFull.moved, V, 8))}. ${scoreLine}${td ? ` Biggest changes: ${esc(td)}.` : ""}`;
      if (nFull >= 8 && !seatsChanged)
        fullHtml += ` <span class="muted">Many maps score almost the same, so a small change in the inputs can reshuffle several villages. That is why the project publishes rules and audits thousands of random valid maps, instead of defending any single line.</span>`;
    }

    parts.push(`<div class="verdict-grid">
      <div class="verdict ${forced ? "warn" : "ok"}"><div class="v-title">Must anything change? <span class="muted">(hard rules)</span></div><div class="v-body">${forcedHtml}</div>
        <button type="button" class="btn-dl ghost" data-set-view="repair">Show on map</button></div>
      <div class="verdict"><div class="v-title">Full re-run <span class="muted">(best score under the same rules)</span></div><div class="v-body">${fullHtml}</div>
        <button type="button" class="btn-dl ghost" data-set-view="full">Show on map</button></div>
    </div>`);

    // ---- Changed links
    const baseEdges = new Map(lab.baseWorld.edges.map((e) => [e.key, e]));
    const changed = res.world.edges
      .map((e) => {
        const b = baseEdges.get(e.key);
        return { e, dAc: e.gov.ac - b.gov.ac, dBar: e.gov.barrier - b.gov.barrier, b };
      })
      .filter((x) => Math.abs(x.dAc) > 0.01 || Math.abs(x.dBar) > 0.01)
      .sort((a, b) => Math.abs(b.dAc) + 8 * Math.abs(b.dBar) - (Math.abs(a.dAc) + 8 * Math.abs(a.dBar)));
    if (changed.length) {
      const up = changed.filter((x) => x.dAc > 0).length;
      const down = changed.filter((x) => x.dAc < 0).length;
      parts.push(`<div class="lr-sub">${changed.length} link${changed.length > 1 ? "s" : ""} between neighbours changed (${up} stronger, ${down} weaker):</div>
        <ul class="lr-links">${changed
          .slice(0, 5)
          .map(
            (x) =>
              `<li><b>${esc(V[x.e.u].name)} – ${esc(V[x.e.v].name)}</b>: bond ${x.b.gov.ac.toFixed(2)} → ${x.e.gov.ac.toFixed(2)}${Math.abs(x.dBar) > 0.01 ? `, barrier ${x.b.gov.barrier.toFixed(2)} → ${x.e.gov.barrier.toFixed(2)}` : ""}${(fullPlan.owner.get(x.e.u) !== fullPlan.owner.get(x.e.v)) ? ' <span class="cut-tag">AC line</span>' : ""}</li>`
          )
          .join("")}</ul>`);
    } else if (/migrate/.test(lab.scenario)) {
      parts.push(`<div class="lr-sub">No bonds or barriers changed — only headcounts.</div>`);
    }

    parts.push(scoreTable(todayNew.ev.terms, fullPlan.ev.terms, "Today's map, new inputs"));
    $("labResult").innerHTML = parts.join("");
  }

  function scoreTable(before, after, beforeLabel) {
    const rows = Object.entries(TERM_LABELS)
      .map(([k, [label]]) => {
        const b = before[k];
        const a = after ? after[k] : null;
        const d = after ? a - b : null;
        return `<tr><td>${esc(label)}</td><td>${b.toFixed(1)}</td>${after ? `<td>${a.toFixed(1)}</td><td class="${d < -0.05 ? "good" : d > 0.05 ? "bad" : ""}">${d > 0 ? "+" : ""}${d.toFixed(1)}</td>` : ""}</tr>`;
      })
      .join("");
    const tb = Object.values(before).reduce((x, y) => x + y, 0);
    const ta = after ? Object.values(after).reduce((x, y) => x + y, 0) : null;
    return `<details class="lr-score"><summary>Score breakdown (<span data-help="objective_j">J</span>)</summary>
      <table class="score-table"><thead><tr><th>Cost</th><th>${esc(beforeLabel || "Today")}</th>${after ? "<th>Re-run</th><th>Δ</th>" : ""}</tr></thead>
      <tbody>${rows}<tr class="tot"><td>Total J</td><td>${tb.toFixed(1)}</td>${after ? `<td>${ta.toFixed(1)}</td><td>${ta - tb > 0 ? "+" : ""}${(ta - tb).toFixed(1)}</td>` : ""}</tr></tbody></table></details>`;
  }

  function renderInspect() {
    const box = $("labInspect");
    if (!lab.current || (lab.selected == null && !lab.selectedEdge)) {
      box.innerHTML = `<div class="li-hint">👆 Click any <b>village</b> to see its services and links — or click any <b>orange/white boundary line</b> to ask why the rules placed the border there.</div>`;
      return;
    }
    const { plan, world } = currentView(lab.current);
    const V = world.villages;
    if (lab.selectedEdge) {
      const e = world.edges.find((x) => x.key === lab.selectedEdge);
      const [u, v] = lab.selectedEdge.split(":").map(Number);
      const vu = V[u];
      const vv = V[v];
      const isDist = plan.alloc.districtOf.get(u) !== plan.alloc.districtOf.get(v);
      const acU = plan.owner.get(u) + 1;
      const acV = plan.owner.get(v) + 1;
      const why = isDist
        ? "Hard District Wall: Assembly constituencies must remain wholly inside one district (Pashchim vs. Purva)."
        : e && e.gov.barrier >= 0.4
        ? `Natural Barrier Seam (${e.gov.dominantLabel}): following this physical barrier earns a bonus (−8 × ${e.gov.barrier.toFixed(2)}) instead of forcing neighbours across it.`
        : `Minimum-Cost Parity Cut: population equality (±10%) requires a split between AC ${acU} and AC ${acV}, and this edge severs a weaker bond (${e ? e.gov.ac.toFixed(2) : "—"}) than neighbouring village pairs.`;
      box.innerHTML = `
        <div class="li-title">Why This Line? ${esc(vu.name)} ↔ ${esc(vv.name)}</div>
        <div class="li-facts">
          <span><b>${isDist ? "District Border" : `AC ${acU} | AC ${acV}`}</b></span>
          <span>Bond cut: <b>${e ? e.gov.ac.toFixed(2) : "—"}</b></span>
          <span>Barrier bonus: <b>${e ? e.gov.barrier.toFixed(2) : "—"}</b></span>
          <span>ΔElev: ${Math.abs(vu.mean_elevation_m - vv.mean_elevation_m)}m</span>
        </div>
        <p style="margin:6px 0 0;font-size:12.4px;line-height:1.5;color:#e2e8f0;">${esc(why)}</p>`;
      return;
    }
    const v = V[lab.selected];
    const seatIdx = plan.owner.get(v.id);
    const hubLabel = (id) => (world.hubs.find((h) => h.id === id) || {}).label || "none nearby";
    const links = world.edges
      .filter((e) => e.u === v.id || e.v === v.id)
      .map((e) => {
        const o = V[e.u === v.id ? e.v : e.u];
        const cut = plan.owner.get(o.id) !== seatIdx;
        return `<tr><td>${esc(o.name)}</td><td>${e.gov.ac.toFixed(2)}</td><td>${e.gov.barrier.toFixed(2)}</td><td>${esc(e.gov.dominantLabel)}</td><td>${cut ? '<span class="cut-tag">line</span>' : "same AC"}</td></tr>`;
      })
      .join("");
    box.innerHTML = `
      <div class="li-title">${esc(v.name)} <span class="muted">· ${v.district_code === "W" ? "Pashchim" : "Purva"} district${plan.alloc.districtOf.get(v.id) !== v.district_code ? " (moved to " + (plan.alloc.districtOf.get(v.id) === "W" ? "Pashchim" : "Purva") + ")" : ""}</span></div>
      <div class="li-facts">
        <span><b>${fmt(v.population)}</b> people</span><span>GP ${esc(v.gp_code)}</span><span>Taluka ${esc(v.subdistrict_code)}</span>
        <span>Elev ${v.mean_elevation_m}m</span><span>Irrigation ${v.irrigation_score.toFixed(2)}</span><span>AC ${seatIdx + 1}</span>
      </div>
      <div class="li-hubs">🏪 ${esc(hubLabel(v.nearest_apmc_id))}<br>🏥 ${esc(hubLabel(v.nearest_health_id))}<br>🏫 ${esc(hubLabel(v.nearest_school_id))}</div>
      <table class="li-table"><thead><tr><th>Neighbour</th><th>Bond</th><th>Barrier</th><th>Main reason</th><th></th></tr></thead><tbody>${links}</tbody></table>`;
  }

  function renderScenarioList() {
    $("scenarioList").innerHTML = Object.entries(E.SCENARIOS)
      .map(
        ([k, s]) =>
          `<button type="button" role="option" class="scenario-btn${k === lab.scenario ? " active" : ""}" data-sc="${k}" aria-selected="${k === lab.scenario}"><span class="sb-ico">${s.icon}</span><span>${esc(s.title)}</span></button>`
      )
      .join("");
  }

  function renderScenarioControls() {
    const sc = E.SCENARIOS[lab.scenario];
    let html = "";
    if (sc.variants) {
      if (!lab.variant || !sc.variants.some((v) => v.id === lab.variant)) lab.variant = sc.variants[0].id;
      html += `<div class="sc-variants">${sc.variants
        .map((v) => `<label class="toggle"><input type="radio" name="scVariant" value="${v.id}" ${v.id === lab.variant ? "checked" : ""}> ${esc(v.label)}</label>`)
        .join("")}</div>`;
    } else {
      lab.variant = null;
    }
    if (sc.slider) {
      const val = lab.amount ?? sc.slider.value;
      html += `<label class="sim-field"><span>${esc(sc.slider.label)}: <strong id="labAmountVal">${fmt(val)}</strong></span>
        <input type="range" id="labAmount" min="${sc.slider.min}" max="${sc.slider.max}" step="${sc.slider.step}" value="${val}"></label>`;
    }
    $("scenarioControls").innerHTML = html;
    const sl = $("labAmount");
    if (sl) {
      sl.addEventListener("input", () => ($("labAmountVal").textContent = fmt(sl.value)));
      sl.addEventListener("change", () => {
        lab.amount = Number(sl.value);
        recompute();
      });
    }
    $("scenarioControls")
      .querySelectorAll('input[name="scVariant"]')
      .forEach((r) =>
        r.addEventListener("change", () => {
          lab.variant = r.value;
          recompute();
        })
      );
  }

  function renderWeightFields() {
    const w = lab.params.weights;
    const fields = Object.entries(TERM_LABELS)
      .map(([, [label, key]]) => {
        const v = w[key];
        return `<label class="sim-field"><span>${esc(label)}: <strong data-wv="${key}">${v}</strong></span><input type="range" data-weight="${key}" min="0" max="${Math.max(80, E.RULES.acWeights[key] * 2)}" step="1" value="${v}"></label>`;
      })
      .join("");
    $("labWeightFields").innerHTML =
      fields +
      `<label class="sim-field"><span data-help="deviation">Equality limit: <strong id="labDevVal">±${Math.round(lab.params.maxDeviation * 100)}%</strong></span><input type="range" id="labDev" min="6" max="15" step="1" value="${Math.round(lab.params.maxDeviation * 100)}"></label>
      <p class="hiw-note">These are the rulebook's Assembly-tier weights. Changing them redraws <em>today's</em> map too (a few seconds), because a rule applies to every village.</p>`;
    let t = null;
    const schedule = () => {
      clearTimeout(t);
      t = setTimeout(recompute, 450);
    };
    $("labWeightFields")
      .querySelectorAll("[data-weight]")
      .forEach((inp) =>
        inp.addEventListener("input", () => {
          lab.params.weights = Object.assign({}, lab.params.weights, { [inp.dataset.weight]: Number(inp.value) });
          $("labWeightFields").querySelector(`[data-wv="${inp.dataset.weight}"]`).textContent = inp.value;
          schedule();
        })
      );
    $("labDev").addEventListener("input", (e) => {
      lab.params.maxDeviation = Number(e.target.value) / 100;
      $("labDevVal").textContent = `±${e.target.value}%`;
      schedule();
    });
  }

  function setBusy(on) {
    $("labBusy").classList.toggle("hidden", !on);
  }

  function recompute() {
    setBusy(true);
    setTimeout(() => {
      try {
        lab.current = runScenario();
        if (lab.scenario === "baseline") lab.view = "today";
        $("labViewBtns")
          .querySelectorAll("button")
          .forEach((b) => b.classList.toggle("active", b.dataset.view === lab.view));
        drawLab();
        renderLabResult();
        renderInspect();
      } catch (err) {
        $("labResult").innerHTML = `<div class="verdict warn">Could not compute this scenario: ${esc(err && err.message)}</div>`;
      } finally {
        setBusy(false);
      }
    }, 30);
  }

  function selectScenario(key, variant) {
    lab.scenario = key;
    lab.variant = variant || null;
    lab.amount = null;
    const sc = E.SCENARIOS[key];
    // Default view: forced changes for population scenarios, full re-run for infrastructure
    lab.view = key === "baseline" ? "today" : sc.slider || key === "district_redraw" ? "repair" : "full";
    renderScenarioList();
    renderScenarioControls();
    recompute();
  }

  function initLab() {
    if (!E) {
      $("labResult").innerHTML = `<div class="verdict warn">The What-If engine failed to load.</div>`;
      return;
    }
    renderScenarioList();
    renderScenarioControls();
    renderWeightFields();
    $("scenarioList").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-sc]");
      if (b) selectScenario(b.dataset.sc);
    });
    $("labViewBtns").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-view]");
      if (!b) return;
      lab.view = b.dataset.view;
      $("labViewBtns")
        .querySelectorAll("button")
        .forEach((x) => x.classList.toggle("active", x === b));
      drawLab();
      renderInspect();
    });
    const labDimBtns = $("labDimBtns");
    if (labDimBtns) {
      const hasGL = Boolean(window.IODGis3D && window.IODGis3D.isWebGLAvailable());
      if (!hasGL) {
        lab.dim = "2d";
        labDimBtns.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x.dataset.labDim === "2d"));
      }
      labDimBtns.addEventListener("click", (ev) => {
        const b = ev.target.closest("[data-lab-dim]");
        if (!b) return;
        lab.dim = b.dataset.labDim === "3d" && window.IODGis3D && window.IODGis3D.isWebGLAvailable() ? "3d" : "2d";
        labDimBtns.querySelectorAll("button").forEach((x) => x.classList.toggle("active", x.dataset.labDim === lab.dim));
        drawLab();
      });
    }
    $("labResult").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-set-view]");
      if (!b) return;
      lab.view = b.dataset.setView;
      $("labViewBtns")
        .querySelectorAll("button")
        .forEach((x) => x.classList.toggle("active", x.dataset.view === lab.view));
      drawLab();
      renderInspect();
    });
    $("labColor").addEventListener("change", (e) => {
      lab.color = e.target.value;
      drawLab();
    });
    $("labShowBonds").addEventListener("change", (e) => {
      lab.showBonds = e.target.checked;
      drawLab();
    });
    $("labShowPop").addEventListener("change", (e) => {
      lab.showPop = e.target.checked;
      drawLab();
    });
    $("labMap").addEventListener("click", (ev) => {
      const edgeEl = ev.target.closest("[data-edge]");
      if (edgeEl) {
        lab.selectedEdge = edgeEl.getAttribute("data-edge");
        lab.selected = null;
        drawLab();
        renderInspect();
        return;
      }
      const r = ev.target.closest("[data-v]");
      if (!r) return;
      lab.selected = Number(r.getAttribute("data-v"));
      lab.selectedEdge = null;
      drawLab();
      renderInspect();
    });
    $("btnLabResetWeights").addEventListener("click", () => {
      lab.params = { acTarget: 27500, maxDeviation: E.RULES.maxDeviation, weights: Object.assign({}, E.RULES.acWeights) };
      renderWeightFields();
      recompute();
    });
    document.querySelectorAll("[data-lab]").forEach((b) =>
      b.addEventListener("click", () => {
        selectScenario(b.dataset.lab, b.dataset.variant);
        $("lab").scrollIntoView({ behavior: "smooth", block: "start" });
      })
    );
    // Lazy first run when the lab scrolls into view (keeps the page snappy on phones)
    const start = () => {
      if (lab.started) return;
      lab.started = true;
      const fromHash = new URLSearchParams(window.location.search).get("scenario");
      selectScenario(fromHash && E.SCENARIOS[fromHash] ? fromHash : lab.scenario);
    };
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((en) => en.isIntersecting)) {
          start();
          io.disconnect();
        }
      });
      io.observe($("lab"));
    } else start();
    renderInspect();
  }

  /* ================================================================== */
  /* 7. Same-or-different merge-key checker                             */
  /* ================================================================== */
  const TYPE_LABELS = {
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

  async function previewOne(message, st, locality) {
    const r = await fetch("/api/docket", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, state: st, locality, persist: false }),
    });
    return r.json();
  }

  function keyChips(res) {
    if (!res.fact_key) return `<span class="mk-part">${esc(res.reason || res.code || "—")}</span>`;
    const p = res.fact_key.split("::");
    const label = TYPE_LABELS[p[0]] || p[0];
    return [label, p[1], ...(p.slice(2).length ? p.slice(2) : ["(no place)"])].map((x) => `<span class="mk-part">${esc(x)}</span>`).join('<span class="mk-sep">·</span>');
  }

  async function runCompare() {
    const btn = $("btnCompare");
    const out = $("cmpResult");
    const a = $("cmpA").value.trim();
    const b = $("cmpB").value.trim();
    if (a.length < 8 || b.length < 8) {
      out.innerHTML = `<div class="verdict warn">Write at least one sentence in each box.</div>`;
      return;
    }
    btn.disabled = true;
    out.innerHTML = `<div class="muted">Asking the parser (preview — nothing is saved)…</div>`;
    try {
      const st = $("cmpState").value;
      const [ra, rb] = await Promise.all([previewOne(a, st, $("cmpALoc").value.trim()), previewOne(b, st, $("cmpBLoc").value.trim())]);
      const pa = String(ra.fact_key || "").split("::");
      const pb = String(rb.fact_key || "").split("::");
      let verdict;
      let cls;
      if (!ra.accepted || !rb.accepted) {
        verdict = `<b>At least one would be blocked</b> (${!ra.accepted ? "A" : ""}${!ra.accepted && !rb.accepted ? " and " : ""}${!rb.accepted ? "B" : ""}). Blocked submissions never count. Rephrase as a physical fact, a question or a statewide rule idea.`;
        cls = "warn";
      } else if (ra.fact_key === rb.fact_key) {
        verdict = `<b>Same record.</b> Both have the merge key above, so the second would be merged into the first and add no extra weight — whatever the language.`;
        cls = "ok";
        if (pa.length <= 3 && (pa[2] === pa[1] || !pa[2]) && pa[0] !== "rule_proposal")
          verdict += ` <span class="mk-warn">⚠ But neither names a recognised place, so they are filed under the whole state together with every other unnamed fact of this type. Add the place in English letters.</span>`;
      } else {
        const why = [];
        if (pa[0] !== pb[0]) why.push(`different type (${TYPE_LABELS[pa[0]] || pa[0]} vs ${TYPE_LABELS[pb[0]] || pb[0]})`);
        if (pa[1] !== pb[1]) why.push(`different state (${pa[1]} vs ${pb[1]})`);
        if (pa.slice(2).join("|") !== pb.slice(2).join("|")) why.push(`different ${pa[0] === "rule_proposal" ? "topic" : "places"} (${pa.slice(2).join(", ") || "none"} vs ${pb.slice(2).join(", ") || "none"})`);
        verdict = `<b>Different records</b> — ${esc(why.join("; "))}. Each would be logged and checked separately.`;
        cls = "info";
      }
      out.innerHTML = `
        <div class="cmp-cols">
          <div><div class="cmp-k">A · ${esc(ra.language || "")} · ${esc(ra.intent_label || ra.status || "")}</div><div class="mk-row">${keyChips(ra)}</div></div>
          <div><div class="cmp-k">B · ${esc(rb.language || "")} · ${esc(rb.intent_label || rb.status || "")}</div><div class="mk-row">${keyChips(rb)}</div></div>
        </div>
        <div class="verdict ${cls}">${verdict}</div>`;
    } catch (e) {
      out.innerHTML = `<div class="verdict warn">Could not reach the parser (/api/docket). Run <code>uv run open-delimitation serve</code> locally or open the deployed site.</div>`;
    } finally {
      btn.disabled = false;
    }
  }

  async function initCompare() {
    $("btnCompare").addEventListener("click", runCompare);
    try {
      const r = await fetch("/data/india/summary.json");
      if (r.ok) {
        const s = await r.json();
        $("cmpState").innerHTML =
          `<option value="">Auto-detect</option>` + (s.states || []).map((x) => `<option value="${esc(x.slug)}">${esc(x.name)}</option>`).join("");
      }
    } catch (e) {
      /* optional */
    }
  }

  /* ================================================================== */
  /* 7b. Interactive 3-Stage Open Data & TESSERA 10m Lens (#future-data)*/
  /* ================================================================== */
  const FUTURE_STAGES = {
    blind: {
      eyebrow: "Stage 1 · Blind Geometry or Backroom Line-Drawing",
      color: "#fca5a5",
      title: "Why People Fear Arbitrary Lines — Blank Polygons Know Nothing About Daily Life",
      body: "When borders are drawn in secret rooms or from empty population polygons alone, the map cannot see whether a river has a bridge, which villages share a canal, or which market town families visit every week.",
      bullets: [
        "Straight or politically convenient cuts slice straight through Gram Panchayats and shared canal commands.",
        "Market towns get detached from the surrounding villages that rely on their mandi, hospital, and high school.",
        "Citizens get zero transparent explanation for why a village was placed on one side of a border.",
      ],
    },
    today: {
      eyebrow: "Stage 2 · Live Today Across All 36 States & Union Territories",
      color: "#7dd3fc",
      title: "Truthful Open Geography Already Captures Living Communities Without Human Discretion",
      body: "Even with today's published open datasets, deterministic rules draw coherent constituencies that keep local administration, physical barriers, and everyday public hubs intact.",
      bullets: [
        "673,820 indivisible village & ward units + 468,462 Gram Panchayat links + 96%–98% district continuity preserved.",
        "CWC rivers, basins & canals, 15m bare-earth terrain, MoEFCC wildlife cores, and DAHD livestock grazing commons.",
        "224,429 verified public APMC mandis, government hospitals, and senior-secondary schools + clickable “Why This Boundary?” proofs.",
      ],
    },
    tessera: {
      eyebrow: "Stage 3 · Next-Gen Census 2027 + Open CC0 10m TESSERA + Deliberated Civic Data",
      color: "#86efac",
      title: "Knowing Places, Work, Shopping, Ecology & True Civic Link Costs at 10m Resolution",
      body: "We are only using a fraction of what truthful public data can tell the rules. Combining Census 2027 blocks with open CC0 10m TESSERA satellite embeddings and future publicly deliberated open datasets makes constituencies dramatically truer to lived human geography.",
      bullets: [
        "500m living-condition rings (TESSERA 10m): captures neighbourhood settlement density, water/flood reality, and local infrastructure.",
        "2km working-landscape rings (TESSERA 10m): detects shared crop calendars, canal/groundwater synchrony, orchards, pastures & community forests.",
        "Publicly researched & deliberated open civic flows: where residents commute to work, shop, and study, plus seasonal travel times — continuously enriching constituencies as more open public data is published.",
      ],
    },
  };

  function renderFutureStage(stageKey) {
    const svg = $("futureLensSvg");
    const detail = $("futureLensDetail");
    if (!svg || !detail) return;
    const info = FUTURE_STAGES[stageKey] || FUTURE_STAGES.tessera;

    detail.innerHTML = `
      <div class="eyebrow" style="color:${info.color};">${esc(info.eyebrow)}</div>
      <h3>${esc(info.title)}</h3>
      <p style="margin:0 0 6px;">${esc(info.body)}</p>
      <ul>${info.bullets.map((b) => `<li>${esc(b)}</li>`).join("")}</ul>
    `;

    // Deterministic SVG visual showing the exact same river-and-hills valley under each data fidelity level
    let out = `<defs>
      <radialGradient id="flBg" cx="45%" cy="48%" r="70%"><stop offset="0%" stop-color="#102033"/><stop offset="100%" stop-color="#050a14"/></radialGradient>
      <radialGradient id="flHill" cx="15%" cy="22%" r="36%"><stop offset="0%" stop-color="#b45309" stop-opacity="0.34"/><stop offset="100%" stop-color="#b45309" stop-opacity="0"/></radialGradient>
    </defs>
    <rect x="0" y="0" width="600" height="330" fill="url(#flBg)"/>`;

    // Stage 3 fine 10m TESSERA micro-raster mosaic (crop plots, hamlets, floodplains, orchards, forest canopy)
    if (stageKey === "tessera") {
      for (let r = 0; r < 20; r++) {
        for (let c = 0; c < 36; c++) {
          const x = 14 + c * 16;
          const y = 14 + r * 15;
          const h = Math.abs(Math.sin(c * 12.9898 + r * 78.233) * 43758.5453) % 1;
          const isHill = c < 9 && r < 7;
          const isRiverZone = Math.abs(c - (25 + Math.sin(r * 0.42) * 2.2)) < 2.1;
          const isTown = Math.hypot(c - 15, r - 10) < 3.6;
          const isCanalBelt = c >= 10 && c <= 23 && r >= 8 && r <= 16;
          let col = "#14532d";
          let op = 0.22 + h * 0.2;
          if (isHill) { col = h > 0.45 ? "#78350f" : "#166534"; op = 0.34; }
          else if (isRiverZone) { col = "#0369a1"; op = 0.32; }
          else if (isTown) { col = "#d97706"; op = 0.42; }
          else if (isCanalBelt) { col = h > 0.35 ? "#15803d" : "#0e7490"; op = 0.38; }
          out += `<rect x="${x}" y="${y}" width="15" height="14" rx="2" fill="${col}" fill-opacity="${op.toFixed(2)}"/>`;
        }
      }
    }

    // Terrain contour arcs (visible in Stage 2 & Stage 3)
    if (stageKey !== "blind") {
      out += `<rect x="0" y="0" width="600" height="330" fill="url(#flHill)"/>`;
      [0, 1, 2].forEach((k) => {
        out += `<ellipse cx="78" cy="64" rx="${118 - k * 32}" ry="${72 - k * 20}" transform="rotate(-14 78 64)" fill="none" stroke="rgba(253,230,138,${0.18 + k * 0.08})" stroke-width="1.1"/>`;
      });
      out += `<text x="64" y="56" text-anchor="middle" font-size="9" fill="#fde68a" font-weight="700" opacity="0.82">▲ RIDGE</text>`;
    }

    // Meandering eastern river gorge (faint in Stage 1 to show blind cut ignores it; crisp in Stages 2–3)
    const rivD = "M438,10 Q456,78 424,148 T446,246 T422,324";
    out += `<path d="${rivD}" fill="none" stroke="#3b82f6" stroke-width="${stageKey === "blind" ? 5 : 9}" stroke-opacity="${stageKey === "blind" ? 0.25 : 0.85}" stroke-linecap="round"/>`;
    if (stageKey !== "blind") {
      out += `<path d="M126,112 Q220,148 310,164 T424,162" fill="none" stroke="#67e8f9" stroke-width="2.6" stroke-dasharray="6 4" stroke-opacity="0.82" stroke-linecap="round"/>`;
      out += `<text x="458" y="88" font-size="9" fill="#7dd3fc" font-weight="700">UNBRIDGED</text><text x="458" y="100" font-size="9" fill="#7dd3fc" font-weight="700">RIVER GORGE</text>`;
    }

    // Villages + Central Market Town
    const town = [258, 168];
    const hubs = [
      [152, 118, "Dairy GP"],
      [148, 224, "Orchard GP"],
      [252, 268, "River Flats GP"],
      [356, 232, "Canal Tail GP"],
      [352, 114, "Foothill GP"],
    ];

    if (stageKey === "blind") {
      // Crude straight backroom rectangle slicing right across town & river
      out += `<rect x="46" y="42" width="234" height="248" fill="rgba(248,113,113,0.12)" stroke="#f87171" stroke-width="2.8" stroke-dasharray="8 5"/>`;
      out += `<rect x="280" y="42" width="276" height="248" fill="rgba(148,163,184,0.08)" stroke="#94a3b8" stroke-width="1.6" stroke-dasharray="5 5"/>`;
      hubs.forEach(([x, y]) => {
        out += `<circle cx="${x}" cy="${y}" r="5" fill="#94a3b8"/>`;
      });
      out += `<circle cx="${town[0]}" cy="${town[1]}" r="8" fill="#f87171"/>`;
      out += `<line x1="280" y1="36" x2="280" y2="298" stroke="#ef4444" stroke-width="3.5"/>`;
      out += `<text x="300" y="28" text-anchor="middle" font-size="11" fill="#fecaca" font-weight="800">BLIND STRAIGHT CUT SLICES MARKET TOWN, CANAL &amp; VILLAGES</text>`;
    } else {
      // Organic village catchment boundary snapping to ridge & river seam
      const orgPoly = "M142,68 Q195,58 262,64 Q332,62 396,76 Q430,108 424,148 Q418,198 438,246 Q424,284 366,294 Q282,302 194,292 Q122,278 106,226 Q98,176 112,126 Z";
      out += `<path d="${orgPoly}" fill="${stageKey === "tessera" ? "rgba(34,197,94,0.12)" : "rgba(56,189,248,0.12)"}" stroke="${stageKey === "tessera" ? "#4ade80" : "#38bdf8"}" stroke-width="3" stroke-linejoin="round"/>`;

      // Stage 3: concentric 500m living-condition & 2km working-landscape TESSERA habitation rings + work/shop flows
      if (stageKey === "tessera") {
        out += `<circle cx="${town[0]}" cy="${town[1]}" r="34" fill="rgba(250,204,21,0.12)" stroke="#facc15" stroke-width="1.6" stroke-dasharray="4 3"/>`;
        out += `<circle cx="${town[0]}" cy="${town[1]}" r="86" fill="rgba(74,222,128,0.06)" stroke="#4ade80" stroke-width="1.5" stroke-dasharray="7 4"/>`;
        out += `<text x="${town[0] + 38}" y="${town[1] - 26}" font-size="9.5" fill="#fef08a" font-weight="700">500m Living Ring</text>`;
        out += `<text x="${town[0] + 64}" y="${town[1] - 74}" font-size="9.5" fill="#86efac" font-weight="700">2km Working Landscape (TESSERA 10m)</text>`;
      }

      // Curving feeder / commute / shopping desire lines
      hubs.forEach(([x, y, lbl]) => {
        const mx = ((x + town[0]) / 2 + (y > town[1] ? 10 : -10)).toFixed(1);
        const my = ((y + town[1]) / 2 - 8).toFixed(1);
        out += `<path d="M${x},${y} Q${mx},${my} ${town[0]},${town[1]}" fill="none" stroke="${stageKey === "tessera" ? "#4ade80" : "#38bdf8"}" stroke-width="${stageKey === "tessera" ? 2.4 : 1.7}" stroke-opacity="0.82"/>`;
        if (stageKey === "tessera") {
          out += `<circle cx="${x}" cy="${y}" r="16" fill="none" stroke="rgba(134,239,172,0.45)" stroke-width="1" stroke-dasharray="3 2"/>`;
        }
        out += `<circle cx="${x}" cy="${y}" r="5.2" fill="${stageKey === "tessera" ? "#4ade80" : "#38bdf8"}" stroke="#050a14" stroke-width="1.2"/>`;
        out += `<text x="${x}" y="${y - 9}" text-anchor="middle" font-size="9.5" fill="#e2e8f0" font-weight="600">${lbl}</text>`;
      });

      // Central hub
      out += `<circle cx="${town[0]}" cy="${town[1]}" r="9.5" fill="#facc15" stroke="#050a14" stroke-width="1.5"/>`;
      out += `<text x="${town[0]}" y="${town[1] + 22}" text-anchor="middle" font-size="10" fill="#fef08a" font-weight="800" stroke="#050a14" stroke-width="2.4" paint-order="stroke">Mandi · Clinic · School · Work Hub</text>`;
      out += `<text x="300" y="24" text-anchor="middle" font-size="11" fill="${stageKey === "tessera" ? "#86efac" : "#7dd3fc"}" font-weight="800">${
        stageKey === "tessera"
          ? "TESSERA 10m + DELIBERATED CIVIC FLOWS: KNOWS LAND, WORK, ECOLOGY & LINK COSTS"
          : "TODAY'S OPEN GEOGRAPHY: HUGS RIDGE & RIVER, KEEPS 224k PUBLIC HUBS INTACT"
      }</text>`;
    }

    svg.innerHTML = out;
    syncFuture3D(stageKey);
  }

  const future3dState = {
    enabled: true,
    stageKey: "tessera",
    ready: false,
    loading: false,
    THREE: null,
    renderer: null,
    scene: null,
    camera: null,
    groups: null,
    yaw: -0.34,
    pitch: 0.72,
    dirty: true,
  };

  function renderFuture3DFrame() {
    const f = future3dState;
    if (!f.ready || !f.renderer || !f.enabled) return;
    const host = $("futureLens3d");
    if (!host || host.classList.contains("hidden")) return;
    const w = host.clientWidth || 580;
    const h = host.clientHeight || 330;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    f.renderer.setSize(w, h, false);
    f.renderer.setPixelRatio(dpr);
    const aspect = Math.max(0.5, w / Math.max(1, h));
    const spanH = 10.6;
    const spanW = spanH * aspect;
    f.camera.left = -spanW * 0.5;
    f.camera.right = spanW * 0.5;
    f.camera.top = spanH * 0.5;
    f.camera.bottom = -spanH * 0.5;
    const d = 24;
    f.camera.position.set(d * Math.cos(f.pitch) * Math.sin(f.yaw), d * Math.sin(f.pitch) + 0.5, d * Math.cos(f.pitch) * Math.cos(f.yaw));
    f.camera.lookAt(0, 0.45, 0);
    f.camera.updateProjectionMatrix();

    f.groups.blind.visible = f.stageKey === "blind";
    f.groups.today.visible = f.stageKey === "today";
    f.groups.tessera.visible = f.stageKey === "tessera";
    f.renderer.render(f.scene, f.camera);
    f.dirty = false;
  }

  function buildFuture3DScene(T, host) {
    host.innerHTML = "";
    host.classList.add("gis3d-host");
    const canvas = document.createElement("canvas");
    canvas.className = "gis3d-canvas";
    canvas.setAttribute("aria-label", "3D GIS comparison of Blind Polygons, Today's Open Geography, and TESSERA 10m");
    host.appendChild(canvas);

    const hint = document.createElement("div");
    hint.className = "gis3d-hud";
    hint.innerHTML = `<div class="gis3d-hint">3D Data Resolution Lens · Drag to rotate</div>`;
    host.appendChild(hint);

    const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene();
    const sun = new T.DirectionalLight(0xfff1d6, 2.05);
    sun.position.set(-9, 16, 8);
    sun.castShadow = true;
    scene.add(sun, new T.HemisphereLight(0xe0f2fe, 0x334155, 1.38));

    const camera = new T.OrthographicCamera(-8, 8, 5, -5, 0.1, 100);

    // Shared stratified base plinth
    for (const [y, h, c] of [
      [-0.12, 0.24, "#243b4f"],
      [-0.36, 0.24, "#886946"],
      [-0.66, 0.36, "#425365"],
    ]) {
      const m = new T.Mesh(new T.BoxGeometry(13.6, h, 8.6), new T.MeshStandardMaterial({ color: c, roughness: 0.85, flatShading: true }));
      m.position.y = y;
      scene.add(m);
    }

    const blind = new T.Group();
    const today = new T.Group();
    const tessera = new T.Group();
    scene.add(blind, today, tessera);

    // Stage 1: Blind flat slabs sliced by an arbitrary straight red wall
    const slabMat = new T.MeshStandardMaterial({ color: "#475569", roughness: 0.78, flatShading: true });
    const leftSlab = new T.Mesh(new T.BoxGeometry(6.1, 0.42, 7.6), slabMat);
    leftSlab.position.set(-3.2, 0.21, 0);
    const rightSlab = new T.Mesh(new T.BoxGeometry(6.1, 0.42, 7.6), slabMat);
    rightSlab.position.set(3.2, 0.21, 0);
    const cutWall = new T.Mesh(
      new T.BoxGeometry(0.18, 1.55, 7.8),
      new T.MeshStandardMaterial({ color: "#ef4444", emissive: "#7f1d1d", emissiveIntensity: 0.65, transparent: true, opacity: 0.9 })
    );
    cutWall.position.set(0, 0.9, 0);
    blind.add(leftSlab, rightSlab, cutWall);

    // Helper: sculpted valley terrain mesh shared by Stage 2 (Today) & Stage 3 (TESSERA 10m)
    function elevAt(x, z) {
      const ridge = Math.max(0, 2.2 * Math.exp(-(((x + 4.4) ** 2) / 6.5 + ((z + 2.4) ** 2) / 5.5)));
      const rivX = 2.6 + Math.sin(z * 0.72) * 0.75;
      const gorge = 0.65 * Math.exp(-(((x - rivX) ** 2) / 0.42));
      const plateau = x > rivX + 0.6 ? 0.55 : 0;
      return Math.max(0.02, 0.42 + ridge + plateau - gorge);
    }

    function addTerrainAndHubs(targetGrp, isTessera) {
      const nx = 34;
      const nz = 22;
      const pos = [];
      const col = [];
      const tmpC = new T.Color();
      for (let j = 0; j < nz; j++) {
        for (let i = 0; i < nx; i++) {
          const x0 = -6.2 + (i / nx) * 12.4;
          const x1 = -6.2 + ((i + 1) / nx) * 12.4;
          const z0 = -3.8 + (j / nz) * 7.6;
          const z1 = -3.8 + ((j + 1) / nz) * 7.6;
          const xm = (x0 + x1) * 0.5;
          const zm = (z0 + z1) * 0.5;
          const y00 = elevAt(x0, z0);
          const y10 = elevAt(x1, z0);
          const y11 = elevAt(x1, z1);
          const y01 = elevAt(x0, z1);
          const rivX = 2.6 + Math.sin(zm * 0.72) * 0.75;
          const isRiver = Math.abs(xm - rivX) < 0.48;
          const isRidge = y00 > 1.35;
          const isTown = Math.hypot(xm + 0.6, zm - 0.1) < 1.15;
          let hex = "#4b8262";
          if (isRiver) hex = "#0ea5e9";
          else if (isRidge) hex = "#8b795e";
          else if (isTown) hex = "#d97706";
          else if (isTessera) {
            const h = Math.abs(Math.sin(i * 12.98 + j * 78.23) * 43758.5) % 1;
            hex = h > 0.68 ? "#84cc16" : h > 0.36 ? "#22c55e" : "#14b8a6";
          } else {
            hex = xm > rivX ? "#64748b" : "#3f7d65";
          }
          tmpC.set(hex);
          pos.push(x0, y00, z0, x0, y01, z1, x1, y11, z1, x1, y11, z1, x1, y10, z0, x0, y00, z0);
          for (let k = 0; k < 6; k++) col.push(tmpC.r, tmpC.g, tmpC.b);
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute("color", new T.Float32BufferAttribute(col, 3));
      geo.computeVertexNormals();
      const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.72 }));
      mesh.receiveShadow = true;
      targetGrp.add(mesh);

      // Glowing organic boundary wall following the eastern river gorge!
      const wallVerts = [];
      for (let s = 0; s < 24; s++) {
        const z0 = -3.7 + (s / 24) * 7.4;
        const z1 = -3.7 + ((s + 1) / 24) * 7.4;
        const x0 = 2.6 + Math.sin(z0 * 0.72) * 0.75;
        const x1 = 2.6 + Math.sin(z1 * 0.72) * 0.75;
        const y0 = elevAt(x0, z0) + 0.08;
        const y1 = elevAt(x1, z1) + 0.08;
        wallVerts.push(x0, y0, z0, x1, y1, z1, x1, y1 + 0.85, z1, x1, y1 + 0.85, z1, x0, y0 + 0.85, z0, x0, y0, z0);
      }
      const wGeo = new T.BufferGeometry();
      wGeo.setAttribute("position", new T.Float32BufferAttribute(wallVerts, 3));
      wGeo.computeVertexNormals();
      targetGrp.add(
        new T.Mesh(
          wGeo,
          new T.MeshStandardMaterial({
            color: isTessera ? "#4ade80" : "#f97316",
            emissive: isTessera ? "#166534" : "#9a3412",
            emissiveIntensity: 0.55,
            side: T.DoubleSide,
            transparent: true,
            opacity: 0.88,
          })
        )
      );

      // 3D Civic Hubs (Mandi, Hospital, School)
      for (const [hx, hz, colHex] of [
        [-0.6, 0.1, "#f59e0b"],
        [-2.7, -0.7, "#38bdf8"],
        [-2.2, 1.5, "#fb7185"],
        [0.4, 1.9, "#22c55e"],
      ]) {
        const y = elevAt(hx, hz);
        const body = new T.Mesh(new T.BoxGeometry(0.45, 0.42, 0.38), new T.MeshStandardMaterial({ color: "#fef3c7", roughness: 0.55 }));
        body.position.set(hx, y + 0.21, hz);
        const roof = new T.Mesh(new T.ConeGeometry(0.36, 0.28, 4), new T.MeshStandardMaterial({ color: colHex, roughness: 0.45 }));
        roof.rotation.y = Math.PI * 0.25;
        roof.position.set(hx, y + 0.54, hz);
        targetGrp.add(body, roof);
      }

      if (isTessera) {
        // 500m living-condition ring + 2km working-landscape ring + 10m micro-voxels around Market Town
        const ty = elevAt(-0.6, 0.1) + 0.16;
        const ring500 = new T.Mesh(
          new T.RingGeometry(0.95, 1.12, 36),
          new T.MeshBasicMaterial({ color: "#4ade80", side: T.DoubleSide, transparent: true, opacity: 0.9 })
        );
        ring500.rotation.x = -Math.PI / 2;
        ring500.position.set(-0.6, ty, 0.1);
        const ring2k = new T.Mesh(
          new T.RingGeometry(2.35, 2.52, 44),
          new T.MeshBasicMaterial({ color: "#38bdf8", side: T.DoubleSide, transparent: true, opacity: 0.85 })
        );
        ring2k.rotation.x = -Math.PI / 2;
        ring2k.position.set(-0.6, ty + 0.04, 0.1);
        targetGrp.add(ring500, ring2k);

        // Raised 10m TESSERA land-use micro-voxels
        const voxCols = ["#84cc16", "#22c55e", "#f59e0b", "#38bdf8", "#a855f7"];
        for (let k = 0; k < 28; k++) {
          const ang = (k / 28) * Math.PI * 2;
          const rad = 1.3 + (k % 3) * 0.55;
          const vx = -0.6 + Math.cos(ang) * rad;
          const vz = 0.1 + Math.sin(ang) * rad * 0.82;
          if (vx > 2.1) continue;
          const vy = elevAt(vx, vz);
          const vh = 0.18 + (k % 4) * 0.09;
          const vox = new T.Mesh(
            new T.BoxGeometry(0.26, vh, 0.26),
            new T.MeshStandardMaterial({ color: voxCols[k % voxCols.length], roughness: 0.45 })
          );
          vox.position.set(vx, vy + vh * 0.5, vz);
          targetGrp.add(vox);
        }
      }
    }

    addTerrainAndHubs(today, false);
    addTerrainAndHubs(tessera, true);

    let drag = null;
    canvas.addEventListener("pointerdown", (ev) => {
      drag = [ev.clientX, ev.clientY, future3dState.yaw, future3dState.pitch];
    });
    canvas.addEventListener("pointermove", (ev) => {
      if (!drag) return;
      future3dState.yaw = Math.max(-1.1, Math.min(1.1, drag[2] - (ev.clientX - drag[0]) * 0.006));
      future3dState.pitch = Math.max(0.36, Math.min(1.42, drag[3] + (ev.clientY - drag[1]) * 0.005));
      renderFuture3DFrame();
    });
    canvas.addEventListener("pointerup", () => {
      drag = null;
    });
    canvas.addEventListener("pointerleave", () => {
      drag = null;
    });
    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(() => renderFuture3DFrame()).observe(host);
    }

    future3dState.THREE = T;
    future3dState.renderer = renderer;
    future3dState.scene = scene;
    future3dState.camera = camera;
    future3dState.groups = { blind, today, tessera };
    future3dState.ready = true;
    renderFuture3DFrame();
  }

  function syncFuture3D(stageKey) {
    future3dState.stageKey = stageKey || "tessera";
    const host = $("futureLens3d");
    const svg = $("futureLensSvg");
    const btn = $("btnFutureDim");
    if (!host || !svg) return;
    const G = window.IODGis3D;
    const use3d = Boolean(future3dState.enabled && G && G.isWebGLAvailable());
    host.classList.toggle("hidden", !use3d);
    svg.classList.toggle("hidden", use3d);
    if (btn) btn.textContent = use3d ? "🗺️ 2D Diagram" : "🏔️ 3D View";
    if (!use3d) return;

    if (future3dState.ready) {
      renderFuture3DFrame();
    } else if (!future3dState.loading) {
      future3dState.loading = true;
      G.loadThree()
        .then((T) => buildFuture3DScene(T, host))
        .catch(() => {
          future3dState.enabled = false;
          host.classList.add("hidden");
          svg.classList.remove("hidden");
          if (btn) btn.textContent = "🏔️ 3D View";
        });
    }
  }

  function initFutureDataExplorer() {
    const btns = document.querySelectorAll("#futureStageBtns [data-future-stage]");
    if (!btns.length) return;
    const dimBtn = $("btnFutureDim");
    if (dimBtn) {
      if (!(window.IODGis3D && window.IODGis3D.isWebGLAvailable())) {
        future3dState.enabled = false;
      }
      dimBtn.addEventListener("click", () => {
        if (!(window.IODGis3D && window.IODGis3D.isWebGLAvailable())) return;
        future3dState.enabled = !future3dState.enabled;
        syncFuture3D(future3dState.stageKey);
      });
    }
    btns.forEach((btn) => {
      btn.addEventListener("click", () => {
        btns.forEach((b) => b.classList.toggle("active", b === btn));
        renderFutureStage(btn.dataset.futureStage);
      });
    });
    renderFutureStage("tessera");
  }

  /* ================================================================== */
  /* 1. 3D Three.js Multi-Valley Terrain & Civic Link Cost Equilibrium  */
  /* ================================================================== */
  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function gorgeCenterU(v) {
    return 0.43 + 0.068 * Math.sin(v * 3.3 + 0.35) - 0.028 * Math.cos(v * 5.8 - 0.5);
  }

  function saddleSeamOptU(v) {
    return -0.145 + 0.048 * Math.sin(v * 3.9 + 0.25) - 0.018 * v;
  }

  function saddleSeamGreedyU(v) {
    return -0.365 + 0.042 * Math.sin(v * 3.6 - 0.4);
  }

  function overGorgeSeamU(v) {
    return 0.69 + 0.052 * Math.sin(v * 3.4 + 0.15);
  }

  // Continuous sub-Himalayan / foothill-confluence-gorge-plateau heightfield (u, v in [-1, 1])
  function terrainHeight(u, v) {
    // 1. High NW-to-North Dhar Mountain Ridge crest + spurs
    const ridgeLine = -0.52 + 0.22 * u + 0.08 * Math.sin(u * 4.1);
    const ridgeDist = Math.max(0, ridgeLine - v);
    let h = 0.58 + 3.45 * Math.pow(clamp01(ridgeDist / 0.78), 1.48);
    // NW massif peak & secondary foothill spurs
    h += 1.25 * Math.exp(-(((u + 0.72) * (u + 0.72)) / 0.22 + ((v + 0.7) * (v + 0.7)) / 0.18));
    h += 0.55 * Math.exp(-(((u + 0.15) * (u + 0.15)) / 0.14 + ((v + 0.78) * (v + 0.78)) / 0.12));

    // 2. West foothill terrace slope (slightly higher than central alluvial valley)
    const westSlope = 0.48 * (1 / (1 + Math.exp((u + 0.26) * 6.5)));
    h += westSlope * (0.65 + 0.35 * clamp01((0.6 - v) / 1.2));

    // 3. Contested low watershed saddle between West & Central (u ~ -0.20)
    const saddleBump = 0.42 * Math.exp(-(((u + 0.21) * (u + 0.21)) / 0.018)) * Math.exp(-(((v - 0.1) * (v - 0.1)) / 0.52));
    h += saddleBump;

    // 4. Broad Central Sangam Alluvial Confluence depression (u ~ 0.08, v ~ 0.25)
    const centralFlat = 0.24 * Math.exp(-(((u - 0.08) * (u - 0.08)) / 0.1 + ((v - 0.26) * (v - 0.26)) / 0.34));
    h -= centralFlat;

    // 5. Elevated East Dryland & Tank Plateau across the river gorge (u > 0.50)
    const gU = gorgeCenterU(v);
    const eastPlateau = 0.68 * (1 / (1 + Math.exp(-(u - (gU + 0.08)) * 12)));
    const plateauBasin = 0.22 * Math.exp(-(((u - 0.75) * (u - 0.75)) / 0.07 + ((v - 0.18) * (v - 0.18)) / 0.22));
    h += eastPlateau - plateauBasin;

    // 6. Deep carved meandering eastern river gorge (natural unbridged barrier!)
    const gDist = u - gU;
    const gorgeCut = 1.08 * Math.exp(-(gDist * gDist) / 0.0048);
    h -= gorgeCut;

    // 7. Shallow interior bridged tributary stream through Central Valley
    const tribU = 0.06 + 0.06 * Math.sin(v * 3.1 + 1.1) - 0.08 * Math.max(0, 0.2 - v);
    const tribCut = 0.14 * Math.exp(-(((u - tribU) * (u - tribU)) / 0.0024)) * clamp01((v + 0.45) / 0.4);
    h -= tribCut;

    // 8. Fine organic topographic micro-relief (gullies & foothills)
    h += 0.09 * Math.sin(u * 8.4 + v * 5.2) * Math.cos(u * 5.1 - v * 7.6);
    h += 0.045 * Math.sin(u * 16.2 - v * 11.4);

    return Math.max(-0.22, h);
  }

  // Smooth monotone cubic Hermite (PCHIP) interpolation over physically calibrated multi-basin knots
  const CLC_KNOTS = [
    // [pct, extRedTape, intOverload]
    [0, 82, 4],
    [8, 76, 6],   // Preset 1: Sliced Micro-Cuts (82%)
    [18, 52, 6],  // Transition out of grid slicing
    [30, 31, 8],  // Preset 2: 1-Seat Greedy Local Minimum (39% — trap!)
    [40, 37, 9],  // Inter-valley saddle tug-of-war hump (46%)
    [56, 8, 6],   // Preset 3: Joint 3-Valley Global Optimum ★ (14%)
    [68, 13, 17], // Starting to push past river gorge
    [80, 17, 32], // Preset 4: Cross-Gorge Grab (49% ↑)
    [92, 8, 57],  // Collapsing into giant basin
    [100, 4, 72], // Preset 5: Over-Merged Mega-Seat (76% ↑↑)
  ];

  function interpKnotColumn(pct, colIdx) {
    const x = Math.max(0, Math.min(100, Number(pct) || 0));
    const n = CLC_KNOTS.length;
    if (x <= CLC_KNOTS[0][0]) return CLC_KNOTS[0][colIdx];
    if (x >= CLC_KNOTS[n - 1][0]) return CLC_KNOTS[n - 1][colIdx];

    // Precompute clamped PCHIP slopes so local min (30), hump (40), and global min (56) never overshoot
    const slopes = new Array(n).fill(0);
    const secants = [];
    for (let i = 0; i < n - 1; i++) {
      secants.push((CLC_KNOTS[i + 1][colIdx] - CLC_KNOTS[i][colIdx]) / (CLC_KNOTS[i + 1][0] - CLC_KNOTS[i][0]));
    }
    slopes[0] = secants[0];
    slopes[n - 1] = secants[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (secants[i - 1] * secants[i] <= 0) slopes[i] = 0;
      else slopes[i] = (secants[i - 1] + secants[i]) / 2;
    }

    let i = 0;
    while (i < n - 2 && x > CLC_KNOTS[i + 1][0]) i++;
    const x0 = CLC_KNOTS[i][0];
    const x1 = CLC_KNOTS[i + 1][0];
    const y0 = CLC_KNOTS[i][colIdx];
    const y1 = CLC_KNOTS[i + 1][colIdx];
    const h = x1 - x0;
    const t = (x - x0) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * y0 +
      (t3 - 2 * t2 + t) * h * slopes[i] +
      (-2 * t3 + 3 * t2) * y1 +
      (t3 - t2) * h * slopes[i + 1]
    );
  }

  function evaluateCivicEquilibrium(rawPct) {
    const pct = Math.max(0, Math.min(100, Number(rawPct) || 0));
    const extCost = Math.round(interpKnotColumn(pct, 1) * 10) / 10;
    const intCost = Math.round(interpKnotColumn(pct, 2) * 10) / 10;
    const totalCost = Math.round((extCost + intCost) * 10) / 10;

    let regime, shortLabel, seatsLabel, scaleLabel, saddleStatus, gorgeStatus, summary, tone;
    if (pct < 20) {
      regime = "sliced";
      shortLabel = "Sliced Micro-Cuts";
      seatsLabel = "5 fragmented slices";
      scaleLabel = "~1.2L each (severed)";
      saddleStatus = "Sliced across 3 cuts";
      gorgeStatus = "Cut straight across";
      tone = "#f87171";
      summary =
        "Arbitrary straight boxes slice right through shared contour canals, Gram Panchayats, and mandi roads. External red-tape friction is extreme (9 daily-life links cut across administrative walls).";
    } else if (pct < 45) {
      regime = "local_min";
      shortLabel = pct <= 35 ? "1-Seat Greedy Local Min (Trap)" : "Inter-Valley Saddle Tug-of-War";
      seatsLabel = "3 seats (unbalanced)";
      scaleLabel = "West 1.55L · Central 2.45L";
      saddleStatus = "Grabbed by Central (canal cut!)";
      gorgeStatus = "Mostly intact";
      tone = "#facc15";
      summary =
        "Greedy single-seat local minimum: Central grabs the 2 Contested Saddle GPs to look compact in isolation, dipping cost to 39% — but it decapitates West Foothill's contour canal and forces a neighbouring tug-of-war.";
    } else if (pct <= 65) {
      regime = "optimum";
      shortLabel = "Joint 3-Valley Optimum ★";
      seatsLabel = "3 balanced basins";
      scaleLabel = "~2.0L each (±3% parity)";
      saddleStatus = "Kept with West canal";
      gorgeStatus = "Natural eastern seam ✓";
      tone = "#4ade80";
      summary =
        "Global multi-neighbourhood optimum (14%): all 3 surrounding valleys settle jointly along the NW ridge, watershed saddle, and unbridged river gorge — zero GPs split, canals & hubs intact, human-scale voice preserved.";
    } else if (pct <= 88) {
      regime = "cross_gorge";
      shortLabel = "Cross-Gorge Over-Expansion ↑";
      seatsLabel = "2.5 seats (bloated Central)";
      scaleLabel = "Central ~3.2L · Rump 0.9L";
      saddleStatus = "Intact";
      gorgeStatus = "Violated! 3h canyon detour";
      tone = "#fb923c";
      summary =
        "Pushing past the optimum drives Civic Link Cost back UP: Central crosses the deep unbridged eastern river gorge to swallow plateau villages, imposing 3-hour detours and 2.5-to-1 outvoting of plateau livelihoods.";
    } else {
      regime = "mega";
      shortLabel = "Over-Merged Mega-Seat ↑↑";
      seatsLabel = "1 bloated super-seat";
      scaleLabel = "~6.0L across 3 valleys";
      saddleStatus = "Dissolved inside mega-unit";
      gorgeStatus = "Trapped inside 1 seat!";
      tone = "#a78bfa";
      summary =
        "Merging all three ecologies into one mega-constituency removes outer lines (4% red tape) yet spikes internal overload to 72%: face-to-face tacit knowhow (personbytes) collapses and remote valleys lose real voice.";
    }

    return {
      pct,
      extCost,
      intCost,
      totalCost,
      regime,
      shortLabel,
      seatsLabel,
      scaleLabel,
      saddleStatus,
      gorgeStatus,
      summary,
      tone,
    };
  }

  // Expose pure model for verification & AST/Node tests
  window.IODCivicEquilibrium = {
    evaluateAt: evaluateCivicEquilibrium,
    terrainHeight,
  };

  // Assign a 3D terrain point (u, v) to a constituency ID [0=West, 1=Central, 2=East, 3/4=Fragmented slices, 5=Mega]
  function basinOwnerAt(u, v, pct) {
    if (pct < 20) {
      // Arbitrary straight vertical/horizontal backroom grid cuts ignoring ridges & rivers!
      const s = pct / 20;
      const shift = 0.04 * s;
      if (u < -0.44 + shift) return 0;
      if (u < -0.02 + shift) return v < 0.08 ? 3 : 1;
      if (u < 0.44 - shift) return v < 0.14 ? 1 : 4;
      return 2;
    }
    if (pct < 45) {
      // Greedy single-seat local minimum: Central grabs the 2 Contested Saddle GPs (-0.36.. -0.14)
      const t = clamp01((pct - 20) / 14);
      const tBack = clamp01((pct - 35) / 10);
      const wc = saddleSeamGreedyU(v) * (1 - tBack * 0.65) + saddleSeamOptU(v) * (tBack * 0.65);
      const ce = gorgeCenterU(v) - 0.05 * (1 - t);
      if (u < wc) return 0;
      if (u < ce) return 1;
      return 2;
    }
    if (pct <= 65) {
      // Joint 3-valley global optimum along watershed saddle & meandering eastern river gorge
      if (u < saddleSeamOptU(v)) return 0;
      if (u < gorgeCenterU(v)) return 1;
      return 2;
    }
    if (pct <= 88) {
      // Pushing past optimum: Central expands eastward ACROSS the unbridged eastern river gorge
      const t = clamp01((pct - 65) / 20);
      const ce = gorgeCenterU(v) * (1 - t) + overGorgeSeamU(v) * t;
      if (u < saddleSeamOptU(v) - 0.06 * t) return 0;
      if (u < ce) return 1;
      return 2;
    }
    // 89..100: Over-merged single mega-constituency swallowing all three valleys
    return 5;
  }

  function renderCivicCurveSvg(pct) {
    const svg = $("civicLinkSvg");
    if (!svg) return;
    const W = 460;
    const H = 156;
    const padL = 36;
    const padR = 14;
    const padT = 18;
    const padB = 26;
    const gw = W - padL - padR;
    const gh = H - padT - padB;
    const px = (p) => padL + (p / 100) * gw;
    const py = (val) => padT + gh - (Math.min(100, Math.max(0, val)) / 100) * gh;

    const ptsTot = [];
    const ptsExt = [];
    const ptsInt = [];
    for (let p = 0; p <= 100; p += 2) {
      const ev = evaluateCivicEquilibrium(p);
      ptsTot.push(`${px(p).toFixed(1)},${py(ev.totalCost).toFixed(1)}`);
      ptsExt.push(`${px(p).toFixed(1)},${py(ev.extCost).toFixed(1)}`);
      ptsInt.push(`${px(p).toFixed(1)},${py(ev.intCost).toFixed(1)}`);
    }

    const cur = evaluateCivicEquilibrium(pct);
    const cx = px(pct);
    const cy = py(cur.totalCost);

    let out = `<defs>
      <linearGradient id="clcCurveGrad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#f87171"/>
        <stop offset="30%" stop-color="#facc15"/>
        <stop offset="56%" stop-color="#4ade80"/>
        <stop offset="80%" stop-color="#fb923c"/>
        <stop offset="100%" stop-color="#a78bfa"/>
      </linearGradient>
    </defs>`;
    out += `<rect x="0" y="0" width="${W}" height="${H}" rx="6" fill="#050a14"/>`;

    // Horizontal grid lines
    [0, 25, 50, 75].forEach((val) => {
      const y = py(val);
      out += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.12)" stroke-width="1"/>`;
      out += `<text x="${padL - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="8.5" fill="#64748b" font-family="ui-monospace,monospace">${val}%</text>`;
    });

    // Shaded global optimum zone (48..64)
    out += `<rect x="${px(48).toFixed(1)}" y="${padT}" width="${(px(64) - px(48)).toFixed(1)}" height="${gh}" fill="rgba(74,222,128,0.09)"/>`;

    // Component dashed curves (External Red-Tape vs Internal Overload)
    out += `<polyline points="${ptsExt.join(" ")}" fill="none" stroke="#f87171" stroke-width="1.35" stroke-dasharray="4 3" stroke-opacity="0.78"/>`;
    out += `<polyline points="${ptsInt.join(" ")}" fill="none" stroke="#a78bfa" stroke-width="1.35" stroke-dasharray="4 3" stroke-opacity="0.82"/>`;

    // Total Civic Link Cost curve (solid multi-minima U-curve)
    out += `<polyline points="${ptsTot.join(" ")}" fill="none" stroke="url(#clcCurveGrad)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`;

    // Landmark pins: Local Min (30), Global Optimum ★ (56), Over-Merged (100)
    const lm = evaluateCivicEquilibrium(30);
    const gm = evaluateCivicEquilibrium(56);
    const om = evaluateCivicEquilibrium(100);
    out += `<circle cx="${px(30).toFixed(1)}" cy="${py(lm.totalCost).toFixed(1)}" r="3.6" fill="#facc15" stroke="#050a14" stroke-width="1.2"/>`;
    out += `<text x="${px(30).toFixed(1)}" y="${(py(lm.totalCost) - 7).toFixed(1)}" text-anchor="middle" font-size="8.2" fill="#fde68a" font-weight="700">Local Min 39%</text>`;

    out += `<circle cx="${px(56).toFixed(1)}" cy="${py(gm.totalCost).toFixed(1)}" r="4.5" fill="#4ade80" stroke="#050a14" stroke-width="1.4"/>`;
    out += `<text x="${px(56).toFixed(1)}" y="${(py(gm.totalCost) - 8).toFixed(1)}" text-anchor="middle" font-size="8.6" fill="#86efac" font-weight="800">★ Optimum 14%</text>`;

    out += `<circle cx="${px(100).toFixed(1)}" cy="${py(om.totalCost).toFixed(1)}" r="3.6" fill="#a78bfa" stroke="#050a14" stroke-width="1.2"/>`;
    out += `<text x="${(px(100) - 2).toFixed(1)}" y="${(py(om.totalCost) - 7).toFixed(1)}" text-anchor="end" font-size="8.2" fill="#ddd6fe" font-weight="700">Mega 76% ↑</text>`;

    // Active position crosshair & beacon
    out += `<line x1="${cx.toFixed(1)}" y1="${padT}" x2="${cx.toFixed(1)}" y2="${H - padB}" stroke="${cur.tone}" stroke-width="1.3" stroke-dasharray="3 2" stroke-opacity="0.8"/>`;
    out += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="5.5" fill="${cur.tone}" stroke="#ffffff" stroke-width="1.6"/>`;

    // Legend & X-axis labels
    out += `<text x="${padL + 2}" y="11" font-size="8.2" fill="#fca5a5" font-weight="700">--- Red-tape friction</text>`;
    out += `<text x="${padL + 122}" y="11" font-size="8.2" fill="#c4b5fd" font-weight="700">--- Overload &amp; detours</text>`;
    out += `<text x="${W - padR}" y="11" text-anchor="end" font-size="8.2" fill="#86efac" font-weight="700">━━ Total cost (click curve)</text>`;

    out += `<text x="${padL}" y="${H - 8}" font-size="8.2" fill="#94a3b8">Too sliced</text>`;
    out += `<text x="${px(30).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="8.2" fill="#fde68a">Selfish grab</text>`;
    out += `<text x="${px(56).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="8.2" fill="#86efac" font-weight="700">3 valleys ★</text>`;
    out += `<text x="${W - padR}" y="${H - 8}" text-anchor="end" font-size="8.2" fill="#c4b5fd">One giant seat</text>`;
    svg.innerHTML = out;
  }

  function renderCivicReadout(pct) {
    const readout = $("civicLinkReadout");
    const valLbl = $("civicLinkSliderVal");
    const ev = evaluateCivicEquilibrium(pct);
    if (valLbl) {
      valLbl.textContent = `${Math.round(pct)}% · ${ev.shortLabel}`;
      valLbl.style.color = ev.tone;
    }
    document.querySelectorAll("#civicLinkPresets [data-clc-preset]").forEach((btn) => {
      const target = Number(btn.dataset.clcPreset);
      btn.classList.toggle("active", Math.abs(target - pct) <= 6);
    });
    if (!readout) return;
    readout.innerHTML = `
      <div style="font-size:12px;color:#cbd5e1;display:flex;justify-content:space-between;align-items:baseline;">
        <span>Total Civic Link Cost (Red-Tape + Overload)</span>
        <strong style="color:${ev.tone};font-family:ui-monospace,monospace;font-size:14px;">${ev.totalCost.toFixed(0)}%</strong>
      </div>
      <div class="clc-meter-bar" title="Coral = External Red-Tape, Violet = Internal Overload">
        <div class="clc-meter-fill" style="width:${ev.extCost}%;background:#f87171;"></div>
        <div class="clc-meter-fill" style="width:${ev.intCost}%;background:#a78bfa;"></div>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:10.8px;color:#94a3b8;font-family:ui-monospace,monospace;margin-bottom:6px;">
        <span>External Red-Tape: <b style="color:#fca5a5;">${ev.extCost.toFixed(0)}%</b></span>
        <span>Internal Overload: <b style="color:#c4b5fd;">${ev.intCost.toFixed(0)}%</b></span>
      </div>
      <p style="margin:0;font-size:12.2px;line-height:1.48;color:#dbe6f5;">${esc(ev.summary)}</p>
      <div class="clc-stats">
        <div class="clc-stat"><span class="k">Contested Saddle (2 GPs)</span><span class="v" style="font-size:11.6px;color:${ev.regime === "optimum" ? "#86efac" : "#fde68a"};">${esc(ev.saddleStatus)}</span></div>
        <div class="clc-stat"><span class="k">Unbridged River Gorge</span><span class="v" style="font-size:11.6px;color:${ev.regime === "cross_gorge" || ev.regime === "mega" ? "#fca5a5" : "#86efac"};">${esc(ev.gorgeStatus)}</span></div>
        <div class="clc-stat"><span class="k">Surrounding Seats</span><span class="v" style="font-size:11.6px;">${esc(ev.seatsLabel)}</span></div>
        <div class="clc-stat"><span class="k">Constituency Scale</span><span class="v" style="font-size:11.6px;">${esc(ev.scaleLabel)}</span></div>
      </div>`;
  }

  function initCivicLinkExplainer() {
    const slider = $("civicLinkSlider");
    const glCanvas = $("civicTerrainCanvas");
    const ovCanvas = $("civicOverlayCanvas");
    const tooltip = $("civicTerrainTooltip");
    const svg = $("civicLinkSvg");
    const sweepBtn = $("btnCivicLinkSweep");
    if (!slider || !glCanvas || !ovCanvas) return;
    const octx = ovCanvas.getContext("2d");
    if (!octx) return;

    const HALF_X = 10.0;
    const HALF_Z = 5.6;
    const elevAt = (x, z) => {
      const u = Math.max(-1, Math.min(1, x / HALF_X));
      const v = Math.max(-1, Math.min(1, z / HALF_Z));
      return terrainHeight(u, v) * 0.82;
    };

    const LANDMARKS = [
      {
        id: "west_hub",
        u: -0.64,
        v: 0.22,
        lift: 0.55,
        color: "#ffd06d",
        label: "Pashchim Mandi",
        title: "West Canal Valley · Pashchim Mandi",
        desc: "Serves foothill farms and the two Saddle villages connected by its gravity irrigation canal (~1.95L residents).",
      },
      {
        id: "saddle",
        u: -0.25,
        v: 0.14,
        lift: 0.55,
        color: "#c3a1ff",
        label: "Saddle GPs",
        title: "Two Contested Saddle Villages (Canal Tail)",
        desc: "Physically close to Sangam, but their canal water and shortest road run west to Pashchim. A selfish grab by Sangam breaks West's canal.",
      },
      {
        id: "central_hub",
        u: 0.08,
        v: 0.24,
        lift: 0.58,
        color: "#68e4c4",
        label: "Sangam Bazar",
        title: "Central Confluence · Sangam Bazar & Clinic",
        desc: "Fertile valley town with hospital, school and bridged stream (~2.05L residents), bounded naturally on the east by the unbridged gorge.",
      },
      {
        id: "gorge",
        u: 0.44,
        v: -0.1,
        lift: 0.45,
        color: "#78daff",
        label: "Unbridged Gorge",
        title: "Deep Meandering River Gorge (No Bridge)",
        desc: "Carved canyon with no road bridge. Following it keeps link costs low; crossing it past the optimum imposes 3-hour detours.",
      },
      {
        id: "east_hub",
        u: 0.77,
        v: 0.2,
        lift: 0.55,
        color: "#ffd06d",
        label: "Purva Mandi",
        title: "East Plateau · Purva Mandi",
        desc: "Dryland plateau and grazing commons (~1.98L residents) across the gorge with distinct livelihoods from Sangam valley.",
      },
    ];

    // 3 bus routes along the three valleys (in world [x, z] coordinates)
    const BUS_ROUTES_XZ = [
      // West route: Saddle GPs -> Pashchim Mandi along the canal road
      [[-2.5, 0.78], [-3.8, 1.05], [-5.2, 1.2], [-6.4, 1.23]],
      // Central route: North confluence hamlet -> Sangam Bazar across small interior bridge
      [[-0.3, -1.35], [0.25, -0.35], [0.65, 0.65], [0.8, 1.35]],
      // East route: Plateau hamlet -> Purva Mandi (stays east of the unbridged gorge)
      [[6.2, -0.85], [6.8, 0.15], [7.35, 0.75], [7.7, 1.12]],
    ];

    const CAM_VIEWS = {
      oblique: { yaw: -0.22, pitch: 0.64 },
      top: { yaw: 0.0, pitch: 1.52 },
      gorge: { yaw: 0.44, pitch: 0.56 },
    };

    const st = {
      pct: Number(slider.value) || 56,
      yaw: CAM_VIEWS.oblique.yaw,
      pitch: CAM_VIEWS.oblique.pitch,
      targetYaw: CAM_VIEWS.oblique.yaw,
      targetPitch: CAM_VIEWS.oblique.pitch,
      dragging: false,
      dragStart: null,
      sweeping: false,
      sweepHold: 0,
      inView: false,
      loading3D: false,
      diorama: null,
      elapsed: 0,
      lastTs: 0,
      width: 620,
      height: 410,
      tagHits: [],
    };

    // ---- Sunlit Orthographic Three.js Three-Valley Diorama (shared /vendor/three.module.min.js) ----
    function buildThreeValleyDiorama(T) {
      if (
        !glCanvas.getContext("webgl2", { alpha: true, antialias: true }) &&
        !glCanvas.getContext("webgl", { alpha: true, antialias: true })
      ) {
        return null;
      }
      const renderer = new T.WebGLRenderer({ canvas: glCanvas, alpha: true, antialias: true });
      const scene = new T.Scene();
      const camera = new T.OrthographicCamera(-11, 11, 7, -7, 0.1, 120);
      const sun = new T.DirectionalLight(0xffefcf, 2.2);
      sun.position.set(-9, 14, 6);
      scene.add(sun, new T.HemisphereLight(0xf1fcff, 0xb5c1ed, 1.8));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      renderer.shadowMap.autoUpdate = false;
      sun.castShadow = true;
      sun.shadow.mapSize.set(1536, 1536);
      Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 12, bottom: -12, near: 0.1, far: 40 });
      sun.shadow.bias = -0.0003;
      sun.shadow.normalBias = 0.025;

      let seed = 9147;
      function rnd() {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        return seed / 4294967296;
      }
      const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
      const lit = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide });
      const positions = [];
      const colors = [];
      const col = new T.Color();

      function tri(a, b, c, fill, tone) {
        positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
        col.set(fill).multiplyScalar(tone == null ? 1 : tone);
        for (let i = 0; i < 3; i++) colors.push(col.r, col.g, col.b);
      }
      function quad(a, b, c, d, fill, tone) {
        tri(a, b, c, fill, tone);
        tri(c, d, a, fill, tone);
      }
      function flushBatch(castShadow) {
        const geo = new T.BufferGeometry();
        geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
        geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
        geo.computeVertexNormals();
        positions.length = 0;
        colors.length = 0;
        const mesh = new T.Mesh(geo, lit);
        mesh.castShadow = castShadow !== false;
        mesh.receiveShadow = true;
        scene.add(mesh);
        return mesh;
      }
      function box(x, y, z, w, h, d, fill) {
        const ring = (lvl) => [
          [x - w / 2, lvl, z - d / 2],
          [x + w / 2, lvl, z - d / 2],
          [x + w / 2, lvl, z + d / 2],
          [x - w / 2, lvl, z + d / 2],
        ];
        const lo = ring(y);
        const hi = ring(y + h);
        quad(hi[0], hi[1], hi[2], hi[3], fill);
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4;
          quad(lo[i], lo[j], hi[j], hi[i], fill);
        }
      }
      function cone(x, y, z, r, h, fill) {
        const pt = (a) => [x + r * Math.cos(a), y, z + r * Math.sin(a)];
        for (let i = 0; i < 6; i++) {
          tri(pt((i * Math.PI * 2) / 6), pt(((i + 1) * Math.PI * 2) / 6), [x, y + h, z], fill);
        }
      }
      // 4-layer cut-away geological cliff strata along the outer diorama edges
      function cliff(a, b) {
        let pA = a;
        let pB = b;
        for (const [depth, fill] of [
          [-0.22, "#886946"],
          [-0.44, "#b58d5f"],
          [-0.96, "#425365"],
          [-1.25, "#24394a"],
        ]) {
          const c = [pB[0], depth, pB[2]];
          const d = [pA[0], depth, pA[2]];
          quad(pA, pB, c, d, fill);
          pA = d;
          pB = c;
        }
      }

      // 1. Sculpted terrain surface conforming to the eastern river gorge & western canal
      const NX = 84;
      const NZ = 54;
      let prevRow = null;
      for (let j = 0; j <= NZ; j++) {
        const v = -1 + (2 * j) / NZ;
        const z = v * HALF_Z;
        const gU = gorgeCenterU(v);
        const row = [];
        for (let i = 0; i <= NX; i++) {
          const u = -1 + (2 * i) / NX;
          const x = u * HALF_X;
          const y = elevAt(x, z);
          const pt = [x, y, z];
          row.push(pt);
          if (i && j) {
            const distGorge = Math.abs(u - gU);
            const lvl = y + rnd() * 0.12;
            const fill =
              distGorge < 0.048
                ? "#057f9d"
                : distGorge < 0.088 && y < 0.55
                  ? "#d1c398"
                  : lvl < 0.58
                    ? "#83b671"
                    : lvl < 1.15
                      ? "#5b9267"
                      : lvl < 1.75
                        ? "#567578"
                        : lvl < 2.28
                          ? "#81939b"
                          : "#eaf6ed";
            const tone = 0.94 + rnd() * 0.12;
            tri(prevRow[i - 1], row[i - 1], pt, fill, tone);
            tri(pt, prevRow[i], prevRow[i - 1], fill, tone);
          }
          if (i && (j === 0 || j === NZ)) cliff(row[i - 1], pt);
          if (j && (i === 0 || i === NX)) cliff(prevRow[i], pt);
        }
        prevRow = row;
      }

      // Shimmering river gorge rapids foam flecks
      for (let i = 0; i < 95; i++) {
        const v = rnd() * 1.92 - 0.96;
        const z = v * HALF_Z;
        const x = (gorgeCenterU(v) + (rnd() - 0.5) * 0.058) * HALF_X;
        box(x, Math.max(0.02, elevAt(x, z) + 0.04), z, 0.12 + rnd() * 0.14, 0.015, 0.035, pick(["#72e6ed", "#209fc5"]));
      }

      // Western contour irrigation canal (linking Pashchim foothill to the 2 Saddle villages!)
      const canalPts = [
        [-7.8, -0.75], [-6.6, 0.1], [-5.2, 0.65], [-3.8, 0.85], [-2.5, 0.96], [-1.75, 1.18],
      ].map(([x, z]) => new T.Vector3(x, elevAt(x, z) + 0.05, z));
      const canalCurve = new T.CatmullRomCurve3(canalPts);
      for (let i = 0; i < 64; i++) {
        const a = canalCurve.getPointAt(i / 64);
        const b = canalCurve.getPointAt((i + 1) / 64);
        a.y = elevAt(a.x, a.z) + 0.045;
        b.y = elevAt(b.x, b.z) + 0.045;
        const off = new T.Vector3(a.z - b.z, 0, b.x - a.x).normalize().multiplyScalar(0.11);
        quad(
          a.clone().add(off).toArray(),
          b.clone().add(off).toArray(),
          b.clone().sub(off).toArray(),
          a.clone().sub(off).toArray(),
          "#20b4d8"
        );
      }

      // 2. Terraced crop rows in West, Central, and East valleys
      for (const [cx, cz, w, d] of [
        [-6.9, 3.0, 3.0, 1.65],
        [-3.9, 2.75, 2.3, 1.65],
        [0.6, 3.1, 3.2, 1.7],
        [2.2, -0.5, 2.1, 1.4],
        [7.6, 2.85, 2.8, 1.65],
      ]) {
        for (let i = 0; i < 3; i++) {
          for (let j = 0; j < 2; j++) {
            const left = cx - w / 2 + (i * w) / 3;
            const back = cz - d / 2 + (j * d) / 2;
            const crop = pick(["#c4c850", "#e7b24e", "#77ac47", "#98bd4b", "#edcf71"]);
            for (let k = 0; k < 5; k++) {
              const px = left + ((k + 0.5) * w) / 15;
              const pz = back + d / 4;
              const py = elevAt(px, pz);
              box(px, py - 0.02, pz, w / 19, 0.09 + (k % 2) * 0.02, d * 0.44, crop);
            }
          }
        }
      }

      // 3. Winding valley roads (Catmull-Rom ribbons)
      const busCurves = BUS_ROUTES_XZ.map((pts) => new T.CatmullRomCurve3(pts.map(([x, z]) => new T.Vector3(x, 0, z))));
      function roadPt(curve, t) {
        const p = curve.getPointAt(t);
        p.y = elevAt(p.x, p.z) + 0.055;
        return p;
      }
      busCurves.forEach((curve) => {
        for (let i = 0; i < 65; i++) {
          const a = roadPt(curve, i / 65);
          const b = roadPt(curve, (i + 1) / 65);
          const off = new T.Vector3(a.z - b.z, 0, b.x - a.x).normalize().multiplyScalar(0.15);
          quad(
            a.clone().add(off).toArray(),
            b.clone().add(off).toArray(),
            b.clone().sub(off).toArray(),
            a.clone().sub(off).toArray(),
            "#ded2a9"
          );
        }
      });

      // 4. Pine trees along Dhar Ridge, Saddle hills & canyon rim
      for (let i = 0; i < 420; i++) {
        const x = rnd() * (HALF_X * 1.92) - HALF_X * 0.96;
        const z = rnd() * (HALF_Z * 1.9) - HALF_Z * 0.95;
        const u = x / HALF_X;
        const v = z / HALF_Z;
        const y = elevAt(x, z);
        if (y > 2.05 || y < 0.32 || Math.abs(u - gorgeCenterU(v)) < 0.095) continue;
        // Keep market squares & crop clearings open
        if (Math.hypot(x + 6.4, z - 1.2) < 1.55 || Math.hypot(x - 0.8, z - 1.35) < 1.85 || Math.hypot(x - 7.7, z - 1.1) < 1.55) continue;
        if (Math.hypot(x + 2.5, z - 0.8) < 1.15) continue;
        if (z > 1.9 && y < 0.85) continue;
        const sz = 0.24 + rnd() * 0.44;
        box(x, y - 0.08, z, 0.055, sz * 0.5, 0.055, "#654231");
        cone(x, y + sz * 0.14, z, sz * 0.28, sz * 0.65, pick(["#1a5b50", "#19644e", "#124f4a"]));
        cone(x, y + sz * 0.4, z, sz * 0.22, sz * 0.56, pick(["#288362", "#17674d", "#339967"]));
      }

      // 5. Terracotta-roofed houses + market awnings across the 4 settlements
      function house(x, z, roof) {
        const y = elevAt(x, z);
        const r = y + 0.34;
        box(x, y - 0.08, z, 0.4, 0.42, 0.35, "#fff4cd");
        box(x - 0.03, y, z + 0.178, 0.09, 0.2, 0.012, "#664333");
        box(x + 0.11, y + 0.14, z + 0.178, 0.085, 0.09, 0.012, "#264051");
        for (const side of [-1, 1]) {
          quad(
            [x - 0.24, r, z + side * 0.21],
            [x + 0.24, r, z + side * 0.21],
            [x + 0.24, r + 0.19, z],
            [x - 0.24, r + 0.19, z],
            roof
          );
          tri(
            [x + side * 0.2, r, z - 0.21],
            [x + side * 0.2, r, z + 0.21],
            [x + side * 0.2, r + 0.19, z],
            "#fff2c9"
          );
        }
      }
      function awning(x, z) {
        const y = elevAt(x, z);
        for (const dx of [-0.27, 0.27]) box(x + dx, y, z, 0.035, 0.48, 0.035, "#784332");
        box(x, y + 0.05, z, 0.62, 0.18, 0.32, "#a0592b");
        for (let k = 0; k < 7; k++) {
          box(x + (k - 3) * 0.1, y + 0.48, z, 0.1, 0.06, 0.54, k % 2 ? "#fff4d9" : "#ff9426");
        }
      }

      // West village + Pashchim Mandi
      [[-7.2, 0.55], [-6.6, 1.9], [-5.8, 0.48], [-5.6, 1.8], [-7.4, 1.6]].forEach(([x, z]) =>
        house(x, z, pick(["#d24926", "#b53720", "#e96336"]))
      );
      awning(-6.4, 1.2);
      awning(-5.7, 1.15);

      // 2 Contested Saddle GPs right on the canal tail
      [[-2.85, 0.5], [-2.25, 0.65], [-2.6, 1.3], [-2.05, 1.35]].forEach(([x, z]) =>
        house(x, z, pick(["#c95c34", "#d97736"]))
      );

      // Central Sangam Bazar & Civil Hospital
      [[0.15, 0.65], [1.45, 0.72], [0.25, 2.0], [1.55, 1.95], [2.1, 1.25], [-0.45, 1.55]].forEach(([x, z]) =>
        house(x, z, pick(["#d24926", "#ff7643", "#b53720"]))
      );
      awning(0.8, 1.3);
      awning(1.5, 1.32);
      // White clinic building with red cross on roof
      const clY = elevAt(0.75, 0.45);
      box(0.75, clY - 0.05, 0.45, 0.64, 0.42, 0.46, "#f8fafc");
      box(0.75, clY + 0.38, 0.45, 0.26, 0.04, 0.08, "#ef4444");
      box(0.75, clY + 0.38, 0.45, 0.08, 0.04, 0.26, "#ef4444");

      // East Purva Plateau settlement + mandi
      [[7.05, 0.48], [8.35, 0.58], [7.15, 1.78], [8.45, 1.72], [6.45, 1.25]].forEach(([x, z]) =>
        house(x, z, pick(["#d24926", "#e96336", "#b53720"]))
      );
      awning(7.7, 1.1);

      flushBatch(true);

      // 6. Three animated yellow mandi buses
      const buses = busCurves.map(() => {
        box(0, 0.05, 0, 0.22, 0.14, 0.46, "#ff9614");
        box(0, 0.19, 0, 0.21, 0.11, 0.44, "#182938");
        box(0, 0.3, 0, 0.23, 0.04, 0.46, "#ffda43");
        for (const dz of [-0.14, 0.14]) box(0, 0.01, dz, 0.24, 0.09, 0.08, "#142335");
        return flushBatch(false);
      });
      renderer.shadowMap.needsUpdate = true;

      function render3D(w, h, yaw, pitch, busProg) {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.7);
        if (glCanvas.width !== Math.floor(w * dpr) || glCanvas.height !== Math.floor(h * dpr)) {
          renderer.setSize(w * dpr, h * dpr, false);
        }
        const span = Math.max(
          21.4 * Math.cos(yaw) + 12.2 * Math.abs(Math.sin(yaw)),
          ((12.4 * Math.sin(pitch) + 19 * Math.abs(Math.sin(yaw)) * Math.sin(pitch) + 4.4 * Math.cos(pitch) + 1.2) * w) / h
        );
        const tall = (span * h) / w;
        Object.assign(camera, { left: -span / 2, right: span / 2, top: tall / 2, bottom: -tall / 2 });
        camera.position.set(28 * Math.cos(pitch) * Math.sin(yaw), 28 * Math.sin(pitch) + 0.6, 28 * Math.cos(pitch) * Math.cos(yaw));
        camera.lookAt(0, 0.55, 0.1);
        camera.updateProjectionMatrix();

        buses.forEach((bus, i) => {
          const u = Math.max(0.01, Math.min(0.99, busProg[i]));
          bus.position.copy(roadPt(busCurves[i], u));
          const dir = busCurves[i].getTangentAt(u);
          bus.rotation.y = Math.atan2(dir.x, dir.z);
        });
        renderer.render(scene, camera);

        return (u, v, lift) => {
          const wx = u * HALF_X;
          const wz = v * HALF_Z;
          const vec = new T.Vector3(wx, elevAt(wx, wz) + (lift || 0), wz).project(camera);
          return [((1 + vec.x) * w) / 2, ((1 - vec.y) * h) / 2];
        };
      }

      return { render3D };
    }

    function load3DIfNeeded() {
      if (st.loading3D || st.diorama) return;
      st.loading3D = true;
      import("/vendor/three.module.min.js")
        .then((T) => {
          st.diorama = buildThreeValleyDiorama(T);
          renderFrame();
        })
        .catch(() => {
          st.diorama = null;
        });
    }

    // ---- 2D Crisp Projected Overlay & Sunlit 2D Fallback Renderer ----
    function drawRound(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }

    function drawStroke(ctx, pts, color, width, dash, offset) {
      if (!pts.length) return;
      ctx.save();
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if (dash && dash.length) {
        ctx.setLineDash(dash);
        ctx.lineDashOffset = offset || 0;
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
      ctx.restore();
    }

    function drawTag(ctx, text, pt, color, w, lift, meta) {
      const sz = w < 480 ? 10.5 : 12;
      ctx.font = `700 ${sz}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      const tw = ctx.measureText(text).width + 16;
      const cx = Math.min(w - tw / 2 - 6, Math.max(tw / 2 + 6, pt[0]));
      const cy = Math.max(20, Math.min(st.height - 40, pt[1] - lift));
      drawStroke(ctx, [pt, [cx, cy]], color, 1.5);
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], 3.5, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      drawRound(ctx, cx - tw / 2, cy - 11.5, tw, 23, 6);
      ctx.fillStyle = "rgba(8, 22, 40, 0.94)";
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, cx, cy);
      if (meta) {
        st.tagHits.push({ x: cx - tw / 2, y: cy - 11.5, w: tw, h: 23, meta });
      }
    }

    function renderFlatSunlitFallback(ctx, w, h, busProg) {
      const scale = Math.min((w - 26) / 20.4, (h - 76) / 11.8);
      const proj = (u, v) => [w / 2 + u * 10 * scale, h / 2 + v * 5.6 * scale];
      // Warm sunlit terrain background
      ctx.fillStyle = "#2b594b";
      ctx.fillRect(0, 0, w, h);
      const [lx, ty] = proj(-1, -1);
      const [rx, by] = proj(1, 1);
      ctx.fillStyle = "#5b9267";
      ctx.fillRect(lx, ty, rx - lx, by - ty);
      // NW high ridge tint
      ctx.fillStyle = "rgba(234, 246, 237, 0.28)";
      ctx.beginPath();
      ctx.ellipse(...proj(-0.68, -0.72), scale * 4.2, scale * 2.1, -0.22, 0, Math.PI * 2);
      ctx.fill();
      // Carved eastern unbridged river gorge
      const gPts = Array.from({ length: 45 }, (_, i) => {
        const v = -1 + (2 * i) / 44;
        return proj(gorgeCenterU(v), v);
      });
      drawStroke(ctx, gPts, "#057f9d", Math.max(8, scale * 0.72));
      drawStroke(ctx, gPts, "#72e6ed", 2, [7, 7]);
      // Western contour canal
      const cPts = [[-0.78, -0.14], [-0.52, 0.12], [-0.25, 0.18], [-0.18, 0.22]].map(([u, v]) => proj(u, v));
      drawStroke(ctx, cPts, "#20b4d8", 3.5);
      // Roads & buses
      BUS_ROUTES_XZ.forEach((r, idx) => {
        const pts = r.map(([x, z]) => proj(x / HALF_X, z / HALF_Z));
        drawStroke(ctx, pts, "#ded2a9", 4.5);
        const u = busProg[idx] * (pts.length - 1);
        const j = Math.min(pts.length - 2, Math.floor(u));
        const f = u - j;
        const bx = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f;
        const by2 = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f;
        ctx.fillStyle = "#ffbe36";
        ctx.fillRect(bx - 6, by2 - 4, 12, 8);
      });
      return proj;
    }

    function renderFrame() {
      const rect = ovCanvas.parentElement.getBoundingClientRect();
      const w = Math.max(280, Math.round(rect.width || 620));
      const h = Math.max(240, Math.round(rect.height || 410));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (ovCanvas.width !== Math.round(w * dpr) || ovCanvas.height !== Math.round(h * dpr)) {
        ovCanvas.width = Math.round(w * dpr);
        ovCanvas.height = Math.round(h * dpr);
      }
      st.width = w;
      st.height = h;
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);
      octx.clearRect(0, 0, w, h);
      st.tagHits = [];

      // Smooth camera interpolation
      st.yaw += (st.targetYaw - st.yaw) * 0.14;
      st.pitch += (st.targetPitch - st.pitch) * 0.14;

      const ev = evaluateCivicEquilibrium(st.pct);
      const rawCycle = (st.elapsed * 0.18) % 2;
      const trip = rawCycle <= 1 ? rawCycle : 2 - rawCycle;
      // Saddle-to-Pashchim bus stops early if a bad cut / selfish grab slices the Saddle road!
      const westBus = ev.regime === "sliced" || ev.regime === "local_min" ? Math.min(0.32, trip * 0.6) : 0.06 + trip * 0.88;
      const centralBus = ev.regime === "sliced" ? Math.min(0.45, trip * 0.7) : 0.08 + trip * 0.84;
      const eastBus = 0.08 + trip * 0.84;
      const busProg = [westBus, centralBus, eastBus];

      const project = st.diorama
        ? st.diorama.render3D(w, h, st.yaw, st.pitch, busProg)
        : renderFlatSunlitFallback(octx, w, h, busProg);

      // Draw draped marching constituency boundary seams on the 3D terrain!
      const dashOff = -st.elapsed * 18;
      const sampleSeam = (fnU) =>
        Array.from({ length: 42 }, (_, i) => {
          const v = -0.96 + (1.92 * i) / 41;
          return project(fnU(v), v, 0.14);
        });

      const drawSeam = (pts, col) => {
        drawStroke(octx, pts, "rgba(18, 22, 34, 0.85)", 5.2, [9, 6], dashOff);
        drawStroke(octx, pts, col, 2.8, [9, 6], dashOff);
      };

      if (ev.regime === "sliced") {
        drawSeam(sampleSeam(() => -0.44), "#ff8064");
        drawSeam(sampleSeam(() => -0.02), "#ff8064");
        drawSeam(sampleSeam(() => 0.42), "#ff8064");
        // Horizontal slice right across the central market road
        const hCut = Array.from({ length: 24 }, (_, i) => project(-0.44 + (0.86 * i) / 23, 0.12, 0.14));
        drawSeam(hCut, "#ff8064");
      } else if (ev.regime === "local_min") {
        const tBack = clamp01((st.pct - 35) / 10);
        drawSeam(sampleSeam((v) => saddleSeamGreedyU(v) * (1 - tBack * 0.65) + saddleSeamOptU(v) * (tBack * 0.65)), "#ffd06d");
        drawSeam(sampleSeam((v) => gorgeCenterU(v)), "#68e4c4");
      } else if (ev.regime === "optimum") {
        drawSeam(sampleSeam((v) => saddleSeamOptU(v)), "#68e4c4");
        drawSeam(sampleSeam((v) => gorgeCenterU(v)), "#68e4c4");
      } else if (ev.regime === "cross_gorge") {
        const t = clamp01((st.pct - 65) / 20);
        drawSeam(sampleSeam((v) => saddleSeamOptU(v) - 0.05 * t), "#68e4c4");
        drawSeam(sampleSeam((v) => gorgeCenterU(v) * (1 - t) + overGorgeSeamU(v) * t), "#fb923c");
        // Strained cross-gorge arc showing 3-hour detour across unbridged canyon!
        const a = project(0.08, 0.24, 0.35);
        const b = project(0.64, 0.22, 0.35);
        const mid = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 46];
        octx.save();
        octx.beginPath();
        octx.moveTo(a[0], a[1]);
        octx.quadraticCurveTo(mid[0], mid[1], b[0], b[1]);
        octx.strokeStyle = "#c3a1ff";
        octx.lineWidth = 2.6;
        octx.setLineDash([5, 5]);
        octx.stroke();
        octx.restore();
      } else {
        // Mega-seat: single outer box & strained overload arcs connecting all 3 disconnected valleys!
        const pW = project(-0.64, 0.22, 0.35);
        const pC = project(0.08, 0.24, 0.35);
        const pE = project(0.77, 0.2, 0.35);
        [
          [pW, pC, -38, "#c3a1ff"],
          [pC, pE, -48, "#c3a1ff"],
          [pW, pE, -74, "#ff8064"],
        ].forEach(([p0, p1, arc, col]) => {
          octx.save();
          octx.beginPath();
          octx.moveTo(p0[0], p0[1]);
          octx.quadraticCurveTo((p0[0] + p1[0]) / 2, Math.min(p0[1], p1[1]) + arc, p1[0], p1[1]);
          octx.strokeStyle = col;
          octx.lineWidth = 2.5;
          octx.setLineDash([5, 4]);
          octx.stroke();
          octx.restore();
        });
      }

      // Draw crisp projected landmark callout tags (matching Astra's readability)
      LANDMARKS.forEach((lm) => {
        const pt = project(lm.u, lm.v, lm.lift);
        const isWarn =
          (lm.id === "saddle" && (ev.regime === "local_min" || ev.regime === "sliced")) ||
          (lm.id === "gorge" && (ev.regime === "cross_gorge" || ev.regime === "mega"));
        const col = isWarn ? "#ff836d" : lm.color;
        const lift = lm.id === "saddle" ? 56 : lm.id === "gorge" ? -34 : 36;
        const txt =
          lm.id === "saddle" && ev.regime === "local_min"
            ? "Saddle cut from canal!"
            : lm.id === "gorge" && (ev.regime === "cross_gorge" || ev.regime === "mega")
              ? "No bridge · 3 hr detour"
              : lm.label;
        drawTag(octx, txt, pt, col, w, lift, lm);
      });

      // Top-left honest label + bottom caption pill
      octx.font = '700 11.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      octx.fillStyle = "#bbd6e7";
      octx.textAlign = "left";
      octx.textBaseline = "middle";
      octx.fillText("Illustrative three-valley diorama", 14, 20);

      const foot =
        ev.regime === "sliced"
          ? "Too sliced · 82% friction (canals & mandi roads cut across 5 boxes)"
          : ev.regime === "local_min"
            ? "Selfish local trap · 39% friction (Sangam grabs Saddle, breaks West canal)"
            : ev.regime === "optimum"
              ? "3 balanced valleys ★ · 14% friction (each valley whole; gorge is the seam)"
              : ev.regime === "cross_gorge"
                ? "Crossed the gorge · 49% ↑ (3-hour detour + plateau villages outvoted)"
                : "One giant seat · 76% ↑↑ (3 distinct ecologies crammed into one overloaded seat)";
      octx.font = `700 ${w < 480 ? 11 : 13}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      octx.fillStyle = ev.tone;
      octx.textAlign = "center";
      octx.fillText(foot, w / 2, h - 18, w - 20);
    }

    function applyPct(val) {
      st.pct = Math.max(0, Math.min(100, Number(val) || 0));
      slider.value = String(Math.round(st.pct));
      renderCivicCurveSvg(st.pct);
      renderCivicReadout(st.pct);
      renderFrame();
    }

    // Wire slider, presets, clickable U-curve, camera pills, hover tooltips, drag rotate & sweep
    slider.addEventListener("input", () => {
      st.sweeping = false;
      if (sweepBtn) sweepBtn.textContent = "▶ Play sweep";
      applyPct(slider.value);
    });

    document.querySelectorAll("#civicLinkPresets [data-clc-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        st.sweeping = false;
        if (sweepBtn) sweepBtn.textContent = "▶ Play sweep";
        applyPct(Number(btn.dataset.clcPreset));
      });
    });

    if (svg) {
      svg.addEventListener("click", (ev) => {
        const rect = svg.getBoundingClientRect();
        if (rect.width < 10) return;
        const frac = ((ev.clientX - rect.left) / rect.width - 36 / 460) / ((460 - 50) / 460);
        st.sweeping = false;
        if (sweepBtn) sweepBtn.textContent = "▶ Play sweep";
        applyPct(Math.round(clamp01(frac) * 100));
      });
    }

    document.querySelectorAll("#civicCameraBtns [data-cam-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const v = CAM_VIEWS[btn.dataset.camView];
        if (!v) return;
        st.targetYaw = v.yaw;
        st.targetPitch = v.pitch;
        document.querySelectorAll("#civicCameraBtns [data-cam-view]").forEach((b) => b.classList.toggle("active", b === btn));
        renderFrame();
      });
    });

    ovCanvas.addEventListener("pointerdown", (ev) => {
      st.dragging = true;
      st.dragStart = [ev.clientX, ev.clientY, st.targetYaw, st.targetPitch];
    });
    window.addEventListener("pointermove", (ev) => {
      if (st.dragging && st.dragStart) {
        st.targetYaw = Math.max(-0.72, Math.min(0.72, st.dragStart[2] - (ev.clientX - st.dragStart[0]) * 0.005));
        st.targetPitch = Math.max(0.38, Math.min(1.52, st.dragStart[3] + (ev.clientY - st.dragStart[1]) * 0.005));
        renderFrame();
        return;
      }
      if (!tooltip) return;
      const rect = ovCanvas.getBoundingClientRect();
      const px = ev.clientX - rect.left;
      const py = ev.clientY - rect.top;
      const hit = st.tagHits.find((t) => px >= t.x && px <= t.x + t.w && py >= t.y && py <= t.y + t.h);
      if (hit) {
        tooltip.innerHTML = `<strong>${esc(hit.meta.title)}</strong><div class="tt-meta">${esc(hit.meta.desc)}</div>`;
        tooltip.classList.remove("hidden");
        const tw = tooltip.offsetWidth || 235;
        tooltip.style.left = `${Math.max(8, Math.min(st.width - tw - 8, px - tw / 2))}px`;
        tooltip.style.top = `${Math.max(8, py > 92 ? py - 84 : py + 22)}px`;
      } else {
        tooltip.classList.add("hidden");
      }
    });
    window.addEventListener("pointerup", () => {
      st.dragging = false;
      st.dragStart = null;
    });
    ovCanvas.addEventListener("pointerleave", () => {
      if (tooltip) tooltip.classList.add("hidden");
    });

    if (sweepBtn) {
      sweepBtn.addEventListener("click", () => {
        st.sweeping = !st.sweeping;
        if (st.sweeping) {
          st.pct = 4;
          st.sweepHold = 0;
          sweepBtn.textContent = "⏸ Stop sweep";
          applyPct(4);
        } else {
          sweepBtn.textContent = "▶ Play sweep";
        }
      });
    }

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(
        (entries) => {
          st.inView = entries.some((e) => e.isIntersecting);
          if (st.inView) {
            load3DIfNeeded();
            renderFrame();
          }
        },
        { threshold: 0.05 }
      ).observe(ovCanvas.parentElement);
    } else {
      st.inView = true;
      load3DIfNeeded();
    }

    const SWEEP_STOPS = [30, 56, 100];
    function animateTerrain(ts) {
      const dt = st.lastTs ? Math.min((ts - st.lastTs) / 1000, 0.08) : 0.016;
      st.lastTs = ts;
      if (st.inView) {
        st.elapsed += dt;
        if (st.sweeping) {
          if (st.sweepHold > 0) {
            st.sweepHold -= dt;
            if (st.sweepHold <= 0 && st.pct >= 99.5) {
              st.sweeping = false;
              if (sweepBtn) sweepBtn.textContent = "▶ Play sweep";
              applyPct(56);
            }
          } else {
            const prev = st.pct;
            const next = Math.min(100, prev + dt * 13.5);
            const hitStop = SWEEP_STOPS.find((s) => prev < s && next >= s);
            if (hitStop !== undefined) {
              applyPct(hitStop);
              st.sweepHold = hitStop === 56 ? 2.6 : 2.1;
            } else {
              applyPct(next);
            }
          }
        }
        renderFrame();
      }
      window.requestAnimationFrame(animateTerrain);
    }

    applyPct(st.pct);
    window.requestAnimationFrame(animateTerrain);
  }

  /* ================================================================== */
  /* 7b. IT-Cell & Paraphrased Toolkit Defense Simulator (Section 8)    */
  /* ================================================================== */
  const ITCELL_SCENARIOS = {
    toolkit_678: {
      id: "toolkit_678",
      shortName: "Paraphrased Toolkit (678 → 6)",
      steps: [
        {
          short: "1 · Toolkit Seed (5+8→13)",
          eq: "5 True Local Issues + 8 False / Partisan Scripts = 13 Toolkit Prompts",
          narration:
            "A coordinated campaign mixes 5 genuine local physical issues (for credibility) with 8 false/partisan talking points (5 political/identity targets + 3 fabricated physical claims) and hands all 13 prompts to operatives.",
        },
        {
          short: "2 · Own-Voice Drift (678 → 19)",
          eq: "13 Prompts → 678 Own-Voice Posts (7 Languages) → 19 Semantic Clusters = 6 (from 5 True) + 13 (from 8 False)",
          narration:
            "Operatives rewrite the 13 prompts in their own words across 7 languages so naive copy-paste filters miss them. Across 678 submissions, phrasing naturally branches into 19 semantic clusters: 6 clusters (412 posts) from the 5 true issues, and 13 clusters (266 posts) from the 8 false/partisan issues.",
        },
        {
          short: "3 · 3-Gate Sieve",
          eq: "Firewall HTTP 422 (−9 clusters / 184 posts) · Semantic Key (−406 dupes) · Official PWD/WRIS Check (−4 fabricated / 82 posts)",
          narration:
            "Gate 1 blocks all 9 partisan/identity clusters (184 posts, HTTP 422). Gate 2 collapses 412 multilingual paraphrases on true issues into 6 canonical merge keys (406 duplicates removed). Gate 3 checks the remaining 4 non-partisan fabricated claims (82 posts) against public PWD/WRIS/satellite records → 0 weight.",
        },
        {
          short: "4 · 6 Records + Auto-Report",
          eq: "678 Coordinated Attempts → 6 True Issues Identified · 6 Records Counted Once · Live Audit Report Published",
          narration:
            "Result: 678 coordinated posts yield exactly 6 verified local records (counted once each for public deliberation) — zero volume amplification for the campaign, plus an automatically generated public anomaly report documenting the bot/IT-cell burst.",
        },
      ],
      metrics: {
        received: "678",
        partisanBlocked: "184 (9 clusters)",
        dupesCollapsed: "406",
        fabricatedCaught: "82 (4 clusters)",
        counted: "6 records",
      },
      reportLog: {
        report_id: "AUDIT-2026-BIHAR-0678",
        detected_pattern: "COORDINATED_PARAPHRASE_TOOLKIT",
        seed_estimate: "13 prompts → 19 semantic clusters",
        languages_collapsed: "Hindi, Hinglish, Maithili, Bengali, Urdu, English, Tamil",
        http_422_partisan: "184 posts blocked (9 partisan/communal clusters)",
        semantic_dupes: "406 paraphrases merged onto 6 canonical keys",
        ground_truth_zero: "82 posts unverified against PWD/CWC-WRIS (4 fabricated decoys)",
        docket_output: "6 verified records counted once each (weight = 1×)",
      },
    },
    flood_10000: {
      id: "flood_10000",
      shortName: "Mass Bot Flood (10,000 → 78)",
      steps: [
        {
          short: "1 · 10,000 Flood Burst",
          eq: "10,000 Feedbacks Received in 4 Minutes (Organic Citizens + Automated IT-Cell / Bot Wave)",
          narration:
            "A mass digital wave hits the Public Hearing portal: 10,000 submissions arrive rapidly, blending real citizen locality reports with thousands of automated ₹2-per-post bot & IT-cell filings.",
        },
        {
          short: "2 · Bot & Partisan Catch",
          eq: "1,292 Submissions Blocked Immediately (HTTP 422 · Partisan / Caste / Vote-Bank & Burst Signatures)",
          narration:
            "Gate 1 immediately blocks 1,292 submissions that mention parties, incumbents, vote banks, religion, or targeted wards (HTTP 422, zero weight) and flags the synchronized burst timestamp.",
        },
        {
          short: "3 · 8,630 Duplicates Merged",
          eq: "8,630 Paraphrased & Repeated Filings Marked Duplicates → Mapped Onto 78 Unique Records Already Cast",
          narration:
            "Gate 2 computes canonical merge keys (fact type · state · places) across all 13 languages, marking 8,630 repeated or reworded entries as semantic duplicates linked cleanly to the 78 unique records already cast.",
        },
        {
          short: "4 · 78 Unique + Live Report",
          eq: "10,000 Received = 78 Unique Records Counted + 8,630 Duplicates Collapsed + 1,292 Partisan/Bot Blocked",
          narration:
            "Every honest citizen's unique verified record stands intact (78 records, each counted once). All 8,630 duplicates add zero extra weight, and a live public transparency report is generated automatically as submissions arrive.",
        },
      ],
      metrics: {
        received: "10,000",
        partisanBlocked: "1,292 (HTTP 422)",
        dupesCollapsed: "8,630",
        fabricatedCaught: "Flagged in real time",
        counted: "78 unique records",
      },
      reportLog: {
        report_id: "AUDIT-2026-FLOOD-10000",
        detected_pattern: "HIGH_VELOCITY_BOT_AND_ITCELL_FLOOD",
        ingestion_window: "10,000 feedbacks in 240s (auto-streamed report)",
        languages_collapsed: "13 Indian languages + Romanised scripts",
        http_422_partisan: "1,292 blocked as partisan/bot attack (0 weight)",
        semantic_dupes: "8,630 marked duplicates onto 78 unique records",
        ground_truth_zero: "All physical claims queued for PWD/WRIS verification",
        docket_output: "78 unique records preserved · 0 volume rigging",
      },
    },
  };

  function initItCellDefenseAnim() {
    const canvas = $("itCellCanvas");
    const tooltip = $("itCellTooltip");
    const eqBar = $("itCellEquationBar");
    const narr = $("itCellNarration");
    const reportEl = $("itCellAuditReport");
    const stepPills = $("itCellStepPills");
    const waitCue = $("itCellWaitCue");
    const btnPlay = $("btnItCellPlay");
    const btnPrev = $("btnItCellPrev");
    const btnNext = $("btnItCellNext");
    const btnHold = $("btnItCellHold");
    if (!canvas || !reportEl) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const STEP_DUR_SEC = 4.8;
    const STEP_DWELL_SEC = 5.5;
    const FINAL_DWELL_SEC = 20.0;

    const st = {
      presetKey: "toolkit_678",
      stepIdx: 0,
      progress: 0,
      elapsed: 0,
      isPlaying: !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches),
      hold: false,
      dwelling: false,
      dwellLeft: 0,
      inView: true,
      lastTs: 0,
      w: 720,
      h: 390,
      hits: [],
      hovered: null,
    };

    const curScen = () => ITCELL_SCENARIOS[st.presetKey];

    function roundRect(x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }

    function syncReportAndMeta() {
      const sc = curScen();
      const step = sc.steps[st.stepIdx];
      if (eqBar) eqBar.textContent = step.eq;
      if (narr) narr.textContent = step.narration;

      if (stepPills) {
        stepPills.innerHTML = sc.steps
          .map(
            (s, i) =>
              `<button type="button" class="act-pill${i === st.stepIdx ? " active" : ""}" data-itcell-step="${i}" role="tab" aria-selected="${i === st.stepIdx}">${esc(s.short)}</button>`
          )
          .join("");
        stepPills.querySelectorAll("[data-itcell-step]").forEach((b) => {
          b.addEventListener("click", () => goStep(Number(b.dataset.itcellStep), 0));
        });
      }

      const m = sc.metrics;
      const log = sc.reportLog;
      const stageBadge =
        st.stepIdx === 3
          ? `<span class="badge badge-ok">LIVE REPORT FINALIZED</span>`
          : `<span class="badge badge-esre">STREAMING STAGE ${st.stepIdx + 1}/4</span>`;

      const showSieve = st.stepIdx >= 2;
      const showFinal = st.stepIdx >= 3;
      reportEl.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div class="eyebrow" style="color:var(--emerald);margin:0;">Auto-Generated Transparency Report</div>
          ${stageBadge}
        </div>
        <div class="itcell-stat-grid">
          <div class="itcell-stat"><span class="k">Submissions Received</span><span class="v" style="color:#e2e8f0;">${esc(m.received)}</span></div>
          <div class="itcell-stat"><span class="k">Partisan / Bot (HTTP 422)</span><span class="v" style="color:${showSieve || st.presetKey === "flood_10000" ? "#fca5a5" : "#64748b"};">${showSieve || (st.presetKey === "flood_10000" && st.stepIdx >= 1) ? esc(m.partisanBlocked) : "Scanning…"}</span></div>
          <div class="itcell-stat"><span class="k">Semantic Duplicates Merged</span><span class="v" style="color:${showSieve ? "#fde68a" : "#64748b"};">${showSieve ? esc(m.dupesCollapsed) : "Clustering…"}</span></div>
          <div class="itcell-stat"><span class="k">Counted for Deliberation</span><span class="v" style="color:${showFinal ? "#86efac" : "#7dd3fc"};">${showFinal ? esc(m.counted) : "Verifying…"}</span></div>
        </div>
        <div class="itcell-log-card">
          <div class="log-hdr"><span>${esc(log.report_id)}</span><span>SHA-256 VERIFIED</span></div>
          <div><b>pattern:</b> ${esc(log.detected_pattern)}</div>
          <div><b>scope:</b> ${esc(log.seed_estimate || log.ingestion_window)}</div>
          <div><b>languages:</b> ${esc(log.languages_collapsed)}</div>
          <div><b>gate_1_firewall:</b> <span style="color:#fca5a5;">${esc(log.http_422_partisan)}</span></div>
          <div><b>gate_2_semantic:</b> <span style="color:#fde68a;">${esc(log.semantic_dupes)}</span></div>
          <div><b>gate_3_ground_truth:</b> <span style="color:#fdba74;">${esc(log.ground_truth_zero)}</span></div>
          <div><b>public_docket:</b> <span style="color:#86efac;">${esc(log.docket_output)}</span></div>
        </div>
        <p style="margin:0;font-size:11.6px;color:var(--muted);">
          Hover any stage box or cluster on the canvas to inspect concrete Hindi/English paraphrases and gate verdicts. Every anomaly report is published automatically alongside the ledger so citizens and researchers can audit coordinated attacks in real time.
        </p>`;
    }

    function syncControls() {
      if (btnPlay) {
        btnPlay.textContent = st.isPlaying ? "Pause" : "Play";
        btnPlay.setAttribute("aria-pressed", String(st.isPlaying));
      }
      if (btnHold) {
        btnHold.classList.toggle("active", st.hold);
        btnHold.setAttribute("aria-pressed", String(st.hold));
        btnHold.textContent = st.hold ? "📌 Held" : "📌 Hold";
      }
      if (btnNext) {
        btnNext.classList.toggle("next-ready", st.dwelling && st.stepIdx < 3 && !st.hold);
      }
      if (waitCue) {
        waitCue.classList.remove("held", "complete");
        if (st.hold) {
          waitCue.classList.add("held");
          waitCue.textContent = "📌 Holding on Stage " + (st.stepIdx + 1) + " — click Next ▶ or unhold anytime.";
        } else if (!st.isPlaying) {
          waitCue.textContent = "Paused — click Play or pick any stage pill above.";
        } else if (st.dwelling) {
          const s = Math.max(1, Math.ceil(st.dwellLeft));
          if (st.stepIdx === 3) {
            waitCue.classList.add("complete");
            waitCue.textContent = "✓ Defense cycle complete · Waiting " + s + "s before replay (click 📌 Hold to keep on screen).";
          } else {
            waitCue.textContent = "Reading pause · Next stage in " + s + "s — click Next ▶ or 📌 Hold.";
          }
        } else {
          waitCue.textContent = "";
        }
      }
    }

    function goStep(idx, prog) {
      st.stepIdx = ((idx % 4) + 4) % 4;
      st.progress = prog == null ? 0 : Math.max(0, Math.min(1, prog));
      st.dwelling = st.progress >= 1;
      st.dwellLeft = st.dwelling ? (st.stepIdx === 3 ? FINAL_DWELL_SEC : STEP_DWELL_SEC) : 0;
      syncReportAndMeta();
      syncControls();
      renderCanvas();
    }

    function drawFlowStream(x1, y1, x2, y2, color, count, phase, alpha, width) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha * 0.34;
      ctx.lineWidth = width || 1.6;
      const cx1 = x1 + (x2 - x1) * 0.45;
      const cx2 = x1 + (x2 - x1) * 0.55;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.bezierCurveTo(cx1, y1, cx2, y2, x2, y2);
      ctx.stroke();

      ctx.globalAlpha = alpha;
      for (let i = 0; i < count; i++) {
        const u = (phase + i / count) % 1;
        const inv = 1 - u;
        const px = inv * inv * inv * x1 + 3 * inv * inv * u * cx1 + 3 * inv * u * u * cx2 + u * u * u * x2;
        const py = inv * inv * inv * y1 + 3 * inv * inv * u * y1 + 3 * inv * u * u * y2 + u * u * u * y2;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function renderCanvas() {
      const w = st.w;
      const h = st.h;
      const t = st.progress;
      const phase = (st.elapsed * 0.28) % 1;
      st.hits = [];

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#050914";
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural grid
      ctx.strokeStyle = "rgba(148, 163, 184, 0.06)";
      ctx.lineWidth = 1;
      for (let gx = 32; gx < w; gx += 40) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
      }
      for (let gy = 32; gy < h; gy += 40) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
      }

      const compact = w < 560;
      const colW = compact ? w * 0.21 : w * 0.2;
      const c1x = w * 0.03;
      const c2x = w * 0.275;
      const c3x = w * 0.525;
      const c4x = w * 0.775;
      const topY = 44;
      const boxH = h - 66;

      // Column headers
      const headers =
        st.presetKey === "toolkit_678"
          ? ["1. TOOLKIT (13)", "2. OWN VOICE (678→19)", "3. 3-GATE SIEVE", "4. PUBLIC DOCKET (6)"]
          : ["1. INCOMING (10,000)", "2. BURST SPLIT", "3. SEMANTIC MERGE", "4. CLEAN DOCKET (78)"];
      [c1x, c2x, c3x, c4x].forEach((cx, i) => {
        const active = st.stepIdx >= i;
        ctx.fillStyle = active ? (i === 3 ? "#86efac" : i === 2 ? "#fde68a" : "#7dd3fc") : "#475569";
        ctx.font = `700 ${compact ? 9 : 10.5}px ui-monospace, Menlo, monospace`;
        ctx.fillText(headers[i], cx + 2, 26);
      });

      const a1 = st.stepIdx > 0 ? 1 : Math.min(1, t * 1.4);
      const a2 = st.stepIdx > 1 ? 1 : st.stepIdx === 1 ? Math.min(1, t * 1.35) : 0.16;
      const a3 = st.stepIdx > 2 ? 1 : st.stepIdx === 2 ? Math.min(1, t * 1.35) : 0.14;
      const a4 = st.stepIdx === 3 ? Math.min(1, t * 1.35) : 0.14;

      if (st.presetKey === "toolkit_678") {
        // ---- Column 1: 5 True + 8 False = 13 Toolkit Prompts ----
        const trueBox = { x: c1x, y: topY, w: colW, h: boxH * 0.4 };
        const falseBox = { x: c1x, y: topY + boxH * 0.45, w: colW, h: boxH * 0.55 };

        ctx.save();
        ctx.globalAlpha = a1;
        roundRect(trueBox.x, trueBox.y, trueBox.w, trueBox.h, 9);
        ctx.fillStyle = "rgba(16, 46, 36, 0.72)";
        ctx.fill();
        ctx.strokeStyle = "#4ade80";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = "#86efac";
        ctx.font = `700 ${compact ? 9.5 : 11}px ui-monospace, Menlo, monospace`;
        ctx.fillText("5 TRUE ISSUES", trueBox.x + 10, trueBox.y + 20);
        ctx.fillStyle = "#cbd5e1";
        ctx.font = `${compact ? 8.5 : 9.8}px sans-serif`;
        ctx.fillText("Mixed in for cover", trueBox.x + 10, trueBox.y + 35);
        for (let i = 0; i < 5; i++) {
          const dx = trueBox.x + 18 + (i % 5) * Math.min(24, (trueBox.w - 30) / 5);
          const dy = trueBox.y + trueBox.h * 0.68;
          ctx.fillStyle = "#4ade80";
          ctx.beginPath(); ctx.arc(dx, dy, 5, 0, Math.PI * 2); ctx.fill();
        }
        st.hits.push({
          ...trueBox,
          title: "5 True Local Issues (Toolkit Seed)",
          lines: [
            "1. Kosi river new bridge (Supaul)",
            "2. Kuttanad shared canal command",
            "3. Joshimath–Malari winter closure",
            "4. Palani mandi & clinic catchment",
            "5. Banni grazing common",
          ],
        });

        roundRect(falseBox.x, falseBox.y, falseBox.w, falseBox.h, 9);
        ctx.fillStyle = "rgba(58, 16, 24, 0.72)";
        ctx.fill();
        ctx.strokeStyle = "#f87171";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = "#fca5a5";
        ctx.font = `700 ${compact ? 9.5 : 11}px ui-monospace, Menlo, monospace`;
        ctx.fillText("8 FALSE / PARTISAN", falseBox.x + 10, falseBox.y + 20);
        ctx.fillStyle = "#fecaca";
        ctx.font = `${compact ? 8.5 : 9.6}px sans-serif`;
        ctx.fillText("5 party/vote-bank +", falseBox.x + 10, falseBox.y + 36);
        ctx.fillText("3 fake physical claims", falseBox.x + 10, falseBox.y + 49);
        for (let i = 0; i < 8; i++) {
          const row = Math.floor(i / 4);
          const col = i % 4;
          const dx = falseBox.x + 18 + col * Math.min(26, (falseBox.w - 28) / 4);
          const dy = falseBox.y + falseBox.h * 0.62 + row * 19;
          ctx.fillStyle = i < 5 ? "#f87171" : "#fb923c";
          ctx.beginPath(); ctx.arc(dx, dy, 4.8, 0, Math.PI * 2); ctx.fill();
        }
        st.hits.push({
          ...falseBox,
          title: "8 False / Partisan Prompts (Toolkit Seed)",
          lines: [
            "5 partisan/communal/MLA rigging scripts",
            "3 fabricated non-partisan physical claims",
            "Combined with 5 real issues = 13 total prompts",
          ],
        });
        ctx.restore();

        // ---- Column 2: 678 Own-Voice Posts -> 19 Semantic Clusters (6 + 9 + 4) ----
        const clTrue = { x: c2x, y: topY, w: colW, h: boxH * 0.34 };
        const clPart = { x: c2x, y: topY + boxH * 0.38, w: colW, h: boxH * 0.33 };
        const clFake = { x: c2x, y: topY + boxH * 0.75, w: colW, h: boxH * 0.25 };

        if (st.stepIdx >= 1) {
          drawFlowStream(trueBox.x + trueBox.w, trueBox.y + trueBox.h * 0.5, clTrue.x, clTrue.y + clTrue.h * 0.5, "#4ade80", 4, phase, a2, 2.2);
          drawFlowStream(falseBox.x + falseBox.w, falseBox.y + falseBox.h * 0.35, clPart.x, clPart.y + clPart.h * 0.5, "#f87171", 4, phase + 0.15, a2, 2.0);
          drawFlowStream(falseBox.x + falseBox.w, falseBox.y + falseBox.h * 0.78, clFake.x, clFake.y + clFake.h * 0.5, "#fb923c", 3, phase + 0.3, a2, 1.8);
        }

        const drawClusterCard = (box, border, bg, title, sub, dots, dotCol, tipTitle, tipLines) => {
          ctx.save();
          ctx.globalAlpha = a2;
          roundRect(box.x, box.y, box.w, box.h, 9);
          ctx.fillStyle = bg;
          ctx.fill();
          ctx.strokeStyle = border;
          ctx.lineWidth = 1.35;
          ctx.stroke();
          ctx.fillStyle = border;
          ctx.font = `700 ${compact ? 9.2 : 10.5}px ui-monospace, Menlo, monospace`;
          ctx.fillText(title, box.x + 9, box.y + 18);
          ctx.fillStyle = "#e2e8f0";
          ctx.font = `${compact ? 8.3 : 9.4}px sans-serif`;
          ctx.fillText(sub, box.x + 9, box.y + 32);
          const perRow = Math.min(dots, 5);
          for (let i = 0; i < dots; i++) {
            const rr = Math.floor(i / perRow);
            const cc = i % perRow;
            const px = box.x + 15 + cc * Math.min(22, (box.w - 26) / perRow);
            const py = box.y + box.h - (dots > 5 ? 24 : 14) + rr * 14;
            ctx.fillStyle = dotCol;
            ctx.beginPath(); ctx.arc(px, py, 4.2, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
          st.hits.push({ ...box, title: tipTitle, lines: tipLines });
        };

        drawClusterCard(
          clTrue, "#4ade80", "rgba(12, 34, 28, 0.8)", "6 TRUE CLUSTERS", "412 posts (from 5 issues)", 6, "#4ade80",
          "6 Clusters From 5 True Issues (412 Posts)",
          ["Operatives paraphrase in Hindi, English, Tamil, Bengali…", "1 bridge issue branches into 2 valid place keys", "Naive string dedupe fails — semantic key catches all 406 dupes"]
        );
        drawClusterCard(
          clPart, "#f87171", "rgba(48, 14, 20, 0.8)", "9 PARTISAN CLUSTERS", "184 posts (from 5 scripts)", 9, "#f87171",
          "9 Partisan / Identity Clusters (184 Posts)",
          ["Rewritten in operatives' own voices", "Mentions vote banks, sitting MLA, party or caste", "Caught immediately by Gate 1 Firewall (HTTP 422)"]
        );
        drawClusterCard(
          clFake, "#fb923c", "rgba(46, 26, 12, 0.8)", "4 FABRICATED CLUSTERS", "82 posts (from 3 fakes)", 4, "#fb923c",
          "4 Fabricated Physical Claims (82 Posts)",
          ["Sound polite & non-partisan ('new phantom bridge')", "Pass Gate 1 text check, collapsed at Gate 2", "Caught at Gate 3 PWD/CWC-WRIS ground-truth check (0 weight)"]
        );

        // ---- Column 3: 3-Gate Automated Sieve ----
        const gSem = { x: c3x, y: topY, w: colW, h: boxH * 0.34 };
        const gFw = { x: c3x, y: topY + boxH * 0.38, w: colW, h: boxH * 0.33 };
        const gVer = { x: c3x, y: topY + boxH * 0.75, w: colW, h: boxH * 0.25 };

        if (st.stepIdx >= 2) {
          drawFlowStream(clTrue.x + clTrue.w, clTrue.y + clTrue.h * 0.5, gSem.x, gSem.y + gSem.h * 0.5, "#facc15", 5, phase, a3, 2.2);
          drawFlowStream(clPart.x + clPart.w, clPart.y + clPart.h * 0.5, gFw.x, gFw.y + gFw.h * 0.5, "#f87171", 4, phase + 0.2, a3, 2.0);
          drawFlowStream(clFake.x + clFake.w, clFake.y + clFake.h * 0.5, gVer.x, gVer.y + gVer.h * 0.5, "#fb923c", 3, phase + 0.4, a3, 1.8);
        }

        const drawGate = (box, col, title, line1, line2, tipLines) => {
          ctx.save();
          ctx.globalAlpha = a3;
          roundRect(box.x, box.y, box.w, box.h, 9);
          ctx.fillStyle = "rgba(10, 18, 34, 0.9)";
          ctx.fill();
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = col;
          ctx.font = `700 ${compact ? 9 : 10.2}px ui-monospace, Menlo, monospace`;
          ctx.fillText(title, box.x + 9, box.y + 18);
          ctx.fillStyle = "#f1f5f9";
          ctx.font = `700 ${compact ? 8.6 : 9.8}px sans-serif`;
          ctx.fillText(line1, box.x + 9, box.y + 36);
          ctx.fillStyle = "#94a3b8";
          ctx.font = `${compact ? 8.2 : 9.2}px ui-monospace, Menlo, monospace`;
          ctx.fillText(line2, box.x + 9, box.y + 52);
          ctx.restore();
          st.hits.push({ ...box, title, lines: tipLines });
        };

        drawGate(
          gSem, "#facc15", "GATE 2 · SEMANTIC KEY", "412 → 6 unique keys", "406 paraphrases merged",
          ["Key = (fact_type · state · places)", "Hindi 'सुपौल पुल' + English 'Supaul bridge' → 1 key", "Adding 400 more rewrites adds 0 weight"]
        );
        drawGate(
          gFw, "#f87171", "GATE 1 · FIREWALL 422", "184 posts BLOCKED", "9 partisan clusters → 0",
          ["Deterministic 13-language patterns + Civic SLM", "Zero AI override allowed on political/communal rules", "Logged automatically to anomaly burst monitor"]
        );
        drawGate(
          gVer, "#fb923c", "GATE 3 · PWD / WRIS", "82 fake posts → 0 wt", "4 fabricated decoys cut",
          ["Cross-checked against public PWD/NHAI/CWC-WRIS & satellite", "Unverified claims stay queued with 0 boundary weight", "Neutralizes polite fabricated astroturfing"]
        );

        // ---- Column 4: Final Output (6 Records + Auto-Audit Report) ----
        const outBox = { x: c4x, y: topY, w: colW, h: boxH * 0.52 };
        const repBox = { x: c4x, y: topY + boxH * 0.58, w: colW, h: boxH * 0.42 };

        if (st.stepIdx >= 3) {
          drawFlowStream(gSem.x + gSem.w, gSem.y + gSem.h * 0.5, outBox.x, outBox.y + outBox.h * 0.5, "#4ade80", 3, phase, a4, 2.5);
          drawFlowStream(gFw.x + gFw.w, gFw.y + gFw.h * 0.5, repBox.x, repBox.y + repBox.h * 0.35, "#facc15", 2, phase + 0.25, a4, 1.5);
          drawFlowStream(gVer.x + gVer.w, gVer.y + gVer.h * 0.5, repBox.x, repBox.y + repBox.h * 0.72, "#fb923c", 2, phase + 0.5, a4, 1.5);
        }

        ctx.save();
        ctx.globalAlpha = a4;
        roundRect(outBox.x, outBox.y, outBox.w, outBox.h, 10);
        ctx.fillStyle = "rgba(14, 52, 38, 0.85)";
        ctx.fill();
        ctx.strokeStyle = "#4ade80";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#86efac";
        ctx.font = `800 ${compact ? 16 : 22}px ui-monospace, Menlo, monospace`;
        ctx.fillText("6 RECORDS", outBox.x + 10, outBox.y + 34);
        ctx.fillStyle = "#dcfce7";
        ctx.font = `700 ${compact ? 9 : 10.5}px sans-serif`;
        ctx.fillText("6 true issues counted", outBox.x + 10, outBox.y + 54);
        ctx.fillText("once each (1× weight)", outBox.x + 10, outBox.y + 68);
        ctx.fillStyle = "#7dd3fc";
        ctx.font = `${compact ? 8.2 : 9.4}px ui-monospace, Menlo, monospace`;
        ctx.fillText("from 678 attempts", outBox.x + 10, outBox.y + 92);
        for (let i = 0; i < 6; i++) {
          const px = outBox.x + 16 + i * Math.min(20, (outBox.w - 28) / 6);
          ctx.fillStyle = "#4ade80";
          ctx.beginPath(); ctx.arc(px, outBox.y + outBox.h - 20, 4.6, 0, Math.PI * 2); ctx.fill();
        }
        st.hits.push({
          ...outBox,
          title: "6 True Issues → 6 Public Deliberation Records",
          lines: ["678 coordinated posts reduced to 6 unique verified facts", "1 honest villager = 100 paid operatives", "Submitted cleanly for open public deliberation"],
        });

        roundRect(repBox.x, repBox.y, repBox.w, repBox.h, 10);
        ctx.fillStyle = "rgba(38, 28, 10, 0.86)";
        ctx.fill();
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#fef08a";
        ctx.font = `700 ${compact ? 9.2 : 10.6}px ui-monospace, Menlo, monospace`;
        ctx.fillText("AUTO AUDIT REPORT", repBox.x + 10, repBox.y + 22);
        ctx.fillStyle = "#e2e8f0";
        ctx.font = `${compact ? 8.4 : 9.6}px sans-serif`;
        ctx.fillText("Burst + 422 + dupes", repBox.x + 10, repBox.y + 42);
        ctx.fillText("published live with", repBox.x + 10, repBox.y + 56);
        ctx.fillText("SHA-256 receipts", repBox.x + 10, repBox.y + 70);
        st.hits.push({
          ...repBox,
          title: "Live Auto-Generated Transparency Report",
          lines: ["Tracks submission velocity, paraphrase collapse ratio & HTTP 422 blocks", "Exposes coordinated IT-cell / bot campaigns publicly as they happen"],
        });
        ctx.restore();
      } else {
        // ---- Preset 2: 10,000 Feedbacks -> 8,630 Duplicates / 78 Unique + 1,292 Blocked ----
        const inBox = { x: c1x, y: topY + 26, w: colW, h: boxH - 52 };
        ctx.save();
        ctx.globalAlpha = a1;
        roundRect(inBox.x, inBox.y, inBox.w, inBox.h, 10);
        ctx.fillStyle = "rgba(18, 30, 52, 0.85)";
        ctx.fill();
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 1.7;
        ctx.stroke();
        ctx.fillStyle = "#7dd3fc";
        ctx.font = `800 ${compact ? 15 : 20}px ui-monospace, Menlo, monospace`;
        ctx.fillText("10,000", inBox.x + 10, inBox.y + 38);
        ctx.fillStyle = "#e2e8f0";
        ctx.font = `700 ${compact ? 9 : 10.5}px sans-serif`;
        ctx.fillText("Feedbacks received", inBox.x + 10, inBox.y + 56);
        ctx.fillStyle = "#94a3b8";
        ctx.font = `${compact ? 8.2 : 9.4}px ui-monospace, Menlo, monospace`;
        ctx.fillText("4-minute spike", inBox.x + 10, inBox.y + 74);
        ctx.fillText("13 languages", inBox.x + 10, inBox.y + 89);
        for (let i = 0; i < 24; i++) {
          const px = inBox.x + 14 + (i % 6) * Math.min(20, (inBox.w - 24) / 6);
          const py = inBox.y + 112 + Math.floor(i / 6) * 18;
          ctx.fillStyle = i % 7 === 0 ? "#f87171" : i % 5 === 0 ? "#4ade80" : "#facc15";
          ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
        st.hits.push({
          ...inBox,
          title: "10,000 Incoming Submissions",
          lines: ["Mix of organic citizen reports + mass automated bot/IT-cell wave", "Every entry hashed on arrival with SHA-256"],
        });

        const dupBox = { x: c2x, y: topY, w: colW, h: boxH * 0.52 };
        const botBox = { x: c2x, y: topY + boxH * 0.58, w: colW, h: boxH * 0.42 };
        if (st.stepIdx >= 1) {
          drawFlowStream(inBox.x + inBox.w, inBox.y + inBox.h * 0.35, dupBox.x, dupBox.y + dupBox.h * 0.5, "#facc15", 6, phase, a2, 2.5);
          drawFlowStream(inBox.x + inBox.w, inBox.y + inBox.h * 0.72, botBox.x, botBox.y + botBox.h * 0.5, "#f87171", 4, phase + 0.2, a2, 2.1);
        }

        ctx.save();
        ctx.globalAlpha = a2;
        roundRect(dupBox.x, dupBox.y, dupBox.w, dupBox.h, 9);
        ctx.fillStyle = "rgba(42, 34, 12, 0.85)";
        ctx.fill();
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#fef08a";
        ctx.font = `800 ${compact ? 14 : 18}px ui-monospace, Menlo, monospace`;
        ctx.fillText("8,708", dupBox.x + 10, dupBox.y + 30);
        ctx.fillStyle = "#e2e8f0";
        ctx.font = `700 ${compact ? 8.8 : 10}px sans-serif`;
        ctx.fillText("Non-partisan posts", dupBox.x + 10, dupBox.y + 48);
        ctx.fillStyle = "#fde68a";
        ctx.font = `${compact ? 8.2 : 9.4}px ui-monospace, Menlo, monospace`;
        ctx.fillText("78 first-cast +", dupBox.x + 10, dupBox.y + 68);
        ctx.fillText("8,630 duplicates", dupBox.x + 10, dupBox.y + 82);

        roundRect(botBox.x, botBox.y, botBox.w, botBox.h, 9);
        ctx.fillStyle = "rgba(56, 16, 22, 0.85)";
        ctx.fill();
        ctx.strokeStyle = "#f87171";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#fca5a5";
        ctx.font = `800 ${compact ? 14 : 18}px ui-monospace, Menlo, monospace`;
        ctx.fillText("1,292", botBox.x + 10, botBox.y + 30);
        ctx.fillStyle = "#fecaca";
        ctx.font = `700 ${compact ? 8.8 : 10}px sans-serif`;
        ctx.fillText("HTTP 422 BLOCKED", botBox.x + 10, botBox.y + 48);
        ctx.fillStyle = "#fca5a5";
        ctx.font = `${compact ? 8.2 : 9.4}px ui-monospace, Menlo, monospace`;
        ctx.fillText("Partisan / IT-cell", botBox.x + 10, botBox.y + 68);
        ctx.restore();
        st.hits.push({ ...dupBox, title: "8,708 Non-Partisan Filings", lines: ["78 unique civic records already cast", "8,630 paraphrased & exact repeats awaiting semantic dedupe"] });
        st.hits.push({ ...botBox, title: "1,292 Partisan / Bot Attacks Blocked (HTTP 422)", lines: ["Caught by 13-language firewall + burst heuristics", "Assigned 0 weight immediately & streamed to live audit report"] });

        const mergeBox = { x: c3x, y: topY + 20, w: colW, h: boxH * 0.56 };
        const flagBox = { x: c3x, y: topY + boxH * 0.64, w: colW, h: boxH * 0.34 };
        if (st.stepIdx >= 2) {
          drawFlowStream(dupBox.x + dupBox.w, dupBox.y + dupBox.h * 0.5, mergeBox.x, mergeBox.y + mergeBox.h * 0.5, "#facc15", 6, phase, a3, 2.4);
          drawFlowStream(botBox.x + botBox.w, botBox.y + botBox.h * 0.5, flagBox.x, flagBox.y + flagBox.h * 0.5, "#f87171", 3, phase + 0.3, a3, 1.8);
        }

        ctx.save();
        ctx.globalAlpha = a3;
        roundRect(mergeBox.x, mergeBox.y, mergeBox.w, mergeBox.h, 9);
        ctx.fillStyle = "rgba(10, 18, 34, 0.92)";
        ctx.fill();
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#fde68a";
        ctx.font = `700 ${compact ? 9 : 10.4}px ui-monospace, Menlo, monospace`;
        ctx.fillText("SEMANTIC DEDUPE", mergeBox.x + 9, mergeBox.y + 20);
        ctx.fillStyle = "#fff";
        ctx.font = `800 ${compact ? 13 : 16}px ui-monospace, Menlo, monospace`;
        ctx.fillText("8,630 DUPES", mergeBox.x + 9, mergeBox.y + 46);
        ctx.fillStyle = "#cbd5e1";
        ctx.font = `${compact ? 8.4 : 9.6}px sans-serif`;
        ctx.fillText("Collapsed onto the", mergeBox.x + 9, mergeBox.y + 66);
        ctx.fillText("78 existing merge keys", mergeBox.x + 9, mergeBox.y + 80);

        roundRect(flagBox.x, flagBox.y, flagBox.w, flagBox.h, 9);
        ctx.fillStyle = "rgba(38, 16, 22, 0.86)";
        ctx.fill();
        ctx.strokeStyle = "#f87171";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = "#fca5a5";
        ctx.font = `700 ${compact ? 9 : 10.2}px ui-monospace, Menlo, monospace`;
        ctx.fillText("BURST TELEMETRY", flagBox.x + 9, flagBox.y + 20);
        ctx.fillStyle = "#fecaca";
        ctx.font = `${compact ? 8.3 : 9.4}px sans-serif`;
        ctx.fillText("1,292 attacks logged", flagBox.x + 9, flagBox.y + 38);
        ctx.restore();
        st.hits.push({ ...mergeBox, title: "8,630 Semantic Duplicates Collapsed", lines: ["Cross-language merge key (type · state · places)", "Maps all 8,630 repeats onto the 78 unique records already cast"] });
        st.hits.push({ ...flagBox, title: "Live Burst Telemetry", lines: ["Automatically generates anomaly alert as attacks stream in"] });

        const outBox = { x: c4x, y: topY, w: colW, h: boxH * 0.52 };
        const repBox = { x: c4x, y: topY + boxH * 0.58, w: colW, h: boxH * 0.42 };
        if (st.stepIdx >= 3) {
          drawFlowStream(mergeBox.x + mergeBox.w, mergeBox.y + mergeBox.h * 0.5, outBox.x, outBox.y + outBox.h * 0.5, "#4ade80", 4, phase, a4, 2.4);
          drawFlowStream(flagBox.x + flagBox.w, flagBox.y + flagBox.h * 0.5, repBox.x, repBox.y + repBox.h * 0.5, "#facc15", 3, phase + 0.25, a4, 1.7);
        }

        ctx.save();
        ctx.globalAlpha = a4;
        roundRect(outBox.x, outBox.y, outBox.w, outBox.h, 10);
        ctx.fillStyle = "rgba(14, 52, 38, 0.88)";
        ctx.fill();
        ctx.strokeStyle = "#4ade80";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#86efac";
        ctx.font = `800 ${compact ? 16 : 22}px ui-monospace, Menlo, monospace`;
        ctx.fillText("78 UNIQUE", outBox.x + 10, outBox.y + 34);
        ctx.fillStyle = "#dcfce7";
        ctx.font = `700 ${compact ? 9 : 10.5}px sans-serif`;
        ctx.fillText("Unique records kept", outBox.x + 10, outBox.y + 54);
        ctx.fillText("8,630 dupes = 0 extra", outBox.x + 10, outBox.y + 68);
        ctx.fillStyle = "#7dd3fc";
        ctx.font = `${compact ? 8.2 : 9.4}px ui-monospace, Menlo, monospace`;
        ctx.fillText("78+8630+1292 = 10,000", outBox.x + 10, outBox.y + 92);

        roundRect(repBox.x, repBox.y, repBox.w, repBox.h, 10);
        ctx.fillStyle = "rgba(38, 28, 10, 0.88)";
        ctx.fill();
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = "#fef08a";
        ctx.font = `700 ${compact ? 9.2 : 10.6}px ui-monospace, Menlo, monospace`;
        ctx.fillText("AUTO AUDIT REPORT", repBox.x + 10, repBox.y + 22);
        ctx.fillStyle = "#e2e8f0";
        ctx.font = `${compact ? 8.4 : 9.6}px sans-serif`;
        ctx.fillText("Real-time IT-cell &", repBox.x + 10, repBox.y + 42);
        ctx.fillText("bot-burst digest", repBox.x + 10, repBox.y + 56);
        ctx.fillText("generated as it arrives", repBox.x + 10, repBox.y + 70);
        ctx.restore();
        st.hits.push({ ...outBox, title: "78 Unique Public Records Preserved", lines: ["78 unique + 8,630 duplicates + 1,292 blocked = 10,000 exact accounting", "Zero ballot-stuffing advantage for paid floods"] });
        st.hits.push({ ...repBox, title: "Auto-Generated Incident Report", lines: ["Published in real time as coordinated floods arrive"] });
      }
    }

    function updateSize() {
      const rect = canvas.parentElement.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      st.w = rect.width;
      st.h = rect.height;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderCanvas();
    }

    if ("ResizeObserver" in window) new ResizeObserver(updateSize).observe(canvas.parentElement);
    else window.addEventListener("resize", updateSize);
    updateSize();

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(
        (entries) => { st.inView = entries.some((e) => e.isIntersecting); },
        { threshold: 0.05 }
      ).observe(canvas.parentElement);
    }

    // Hover inspector on #itCellCanvas
    canvas.addEventListener("mousemove", (ev) => {
      const rect = canvas.getBoundingClientRect();
      const px = ev.clientX - rect.left;
      const py = ev.clientY - rect.top;
      const hit = st.hits.find((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) || null;
      st.hovered = hit;
      if (hit && tooltip) {
        canvas.style.cursor = "pointer";
        tooltip.innerHTML = `<strong>${esc(hit.title)}</strong><div class="tt-meta">${hit.lines.map(esc).join("<br>")}</div>`;
        tooltip.classList.remove("hidden");
        const tw = tooltip.offsetWidth || 230;
        const th = tooltip.offsetHeight || 68;
        tooltip.style.left = `${px + 14 + tw > st.w ? Math.max(8, px - tw - 12) : px + 14}px`;
        tooltip.style.top = `${py + 12 + th > st.h ? Math.max(8, py - th - 12) : py + 12}px`;
      } else if (tooltip) {
        canvas.style.cursor = "crosshair";
        tooltip.classList.add("hidden");
      }
    });
    canvas.addEventListener("mouseleave", () => {
      st.hovered = null;
      if (tooltip) tooltip.classList.add("hidden");
    });

    // Preset buttons
    document.querySelectorAll("#itCellPresets [data-itcell-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        st.presetKey = btn.dataset.itcellPreset;
        document.querySelectorAll("#itCellPresets [data-itcell-preset]").forEach((b) => {
          const on = b === btn;
          b.classList.toggle("active", on);
          b.setAttribute("aria-selected", String(on));
        });
        goStep(0, 0);
      });
    });

    if (btnPlay) btnPlay.addEventListener("click", () => { st.isPlaying = !st.isPlaying; syncControls(); });
    if (btnPrev) btnPrev.addEventListener("click", () => goStep(st.stepIdx - 1, 0));
    if (btnNext) btnNext.addEventListener("click", () => goStep(st.stepIdx + 1, 0));
    if (btnHold) btnHold.addEventListener("click", () => { st.hold = !st.hold; syncControls(); });

    function tick(ts) {
      const dt = st.lastTs ? Math.min((ts - st.lastTs) / 1000, 0.08) : 0.016;
      st.lastTs = ts;
      if (st.inView) {
        st.elapsed += dt;
        if (st.isPlaying) {
          if (st.dwelling) {
            st.progress = 1;
            if (!st.hold) {
              st.dwellLeft -= dt;
              if (st.dwellLeft <= 0) {
                goStep(st.stepIdx + 1, 0);
              }
            }
            syncControls();
          } else {
            st.progress += dt / STEP_DUR_SEC;
            if (st.progress >= 1) {
              st.progress = 1;
              st.dwelling = true;
              st.dwellLeft = st.stepIdx === 3 ? FINAL_DWELL_SEC : STEP_DWELL_SEC;
              syncControls();
            }
          }
        }
        renderCanvas();
      }
      window.requestAnimationFrame(tick);
    }

    syncReportAndMeta();
    syncControls();
    window.requestAnimationFrame(tick);
  }

  /* ================================================================== */
  /* 8. Glossary                                                        */
  /* ================================================================== */
  function renderGlossary(filter) {
    const G = (window.IODHelp && window.IODHelp.GLOSSARY) || {};
    const f = String(filter || "").toLowerCase();
    const keys = Object.keys(G)
      .filter((k) => !/^status_|^esre_|^hearing_/.test(k))
      .filter((k) => !f || G[k].t.toLowerCase().includes(f) || G[k].d.toLowerCase().includes(f))
      .sort((a, b) => G[a].t.localeCompare(G[b].t));
    $("glossList").innerHTML = keys.map((k) => `<div class="gl-item"><dt>${esc(G[k].t)}</dt><dd>${esc(G[k].d)}</dd></div>`).join("") || `<p class="muted">No matching terms.</p>`;
  }

  /* ================================================================== */
  /* Boot                                                               */
  /* ================================================================== */
  document.addEventListener("DOMContentLoaded", () => {
    initCivicLinkExplainer();
    renderPipeline();
    renderWeightsChart();
    initBond();
    initArith();
    initLab();
    initFutureDataExplorer();
    initItCellDefenseAnim();
    initCompare();
    renderGlossary("");
    $("glossSearch").addEventListener("input", (e) => renderGlossary(e.target.value));
  });
})();
