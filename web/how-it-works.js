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
  }

  function initFutureDataExplorer() {
    const btns = document.querySelectorAll("#futureStageBtns [data-future-stage]");
    if (!btns.length) return;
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
    out += `<text x="${padL + 2}" y="11" font-size="8.2" fill="#fca5a5" font-weight="700">--- External Red-Tape</text>`;
    out += `<text x="${padL + 122}" y="11" font-size="8.2" fill="#c4b5fd" font-weight="700">--- Internal Overload</text>`;
    out += `<text x="${W - padR}" y="11" text-anchor="end" font-size="8.2" fill="#86efac" font-weight="700">━━ Total Cost (Click curve)</text>`;

    out += `<text x="${padL}" y="${H - 8}" font-size="8.2" fill="#94a3b8">Too Sliced</text>`;
    out += `<text x="${px(30).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="8.2" fill="#fde68a">Greedy Grab</text>`;
    out += `<text x="${px(56).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="8.2" fill="#86efac" font-weight="700">Joint Optimum</text>`;
    out += `<text x="${W - padR}" y="${H - 8}" text-anchor="end" font-size="8.2" fill="#c4b5fd">Over-Merged</text>`;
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
    const canvas = $("civicTerrainCanvas");
    const labelsEl = $("civicTerrainLabels");
    const tooltip = $("civicTerrainTooltip");
    const svg = $("civicLinkSvg");
    const sweepBtn = $("btnCivicLinkSweep");
    if (!slider || !canvas) return;

    const WORLD_W = 24;
    const WORLD_D = 16;
    const toWorld = (u, v, yLift) => [u * (WORLD_W / 2), terrainHeight(u, v) + (yLift || 0), v * (WORLD_D / 2)];

    // Key geographic hubs, villages, canals, roads, and landmarks across 3 neighbouring valleys
    const LANDMARKS = [
      {
        id: "ridge",
        u: -0.64,
        v: -0.72,
        lift: 0.35,
        cls: "barrier",
        label: "▲ Dhar Ridge (1,420m)",
        title: "Dhar Forested Ridge Crest (Natural Barrier)",
        desc: "Steep sub-alpine watershed divide separating the river valleys from upper pastures — a natural zero-friction outer boundary.",
      },
      {
        id: "west_hub",
        u: -0.62,
        v: 0.22,
        lift: 0.42,
        cls: "hub",
        label: "🏪 Pashchim Mandi",
        title: "West Foothill Hub (Pashchim Mandi & CHC)",
        desc: "Serves 12 foothill & contour-canal villages (~1.95L residents) including the 2 transitional Saddle GPs downstream on its gravity canal.",
      },
      {
        id: "saddle",
        u: -0.24,
        v: 0.14,
        lift: 0.42,
        cls: "saddle",
        label: "⚖️ Contested Saddle (2 GPs)",
        title: "Contested Saddle Zone (Saddle Canal Tail & Crossroads GPs)",
        desc: "Sits between West and Central valleys. Its gravity canal and shortest all-weather road run west to Pashchim Mandi — if Central grabs it greedily (30%), West's canal command is broken.",
      },
      {
        id: "central_hub",
        u: 0.08,
        v: 0.26,
        lift: 0.44,
        cls: "hub",
        label: "🏥 Sangam Bazar & CHC",
        title: "Central Confluence Hub (Sangam Bazar, Civil Hospital & School)",
        desc: "Heart of the fertile alluvial confluence valley (~2.05L residents). Naturally bounded on the east by the unbridged river gorge.",
      },
      {
        id: "gorge",
        u: 0.44,
        v: -0.06,
        lift: 0.42,
        cls: "barrier",
        label: "🌊 Unbridged River Gorge",
        title: "Deep Meandering Unbridged River Gorge",
        desc: "Carved canyon with no road bridge for 28 km. Following it yields near-zero barrier cost; crossing it past the optimum imposes 3-hour detours and voice dilution.",
      },
      {
        id: "east_hub",
        u: 0.76,
        v: 0.2,
        lift: 0.42,
        cls: "hub",
        label: "🌾 Purva Plateau Mandi",
        title: "East Plateau Hub (Purva Mandi & Grazing Commons)",
        desc: "Dryland & tank-irrigation plateau (~1.98L residents) with distinct livelihoods from the alluvial valley across the river gorge.",
      },
    ];

    // Realistic terrain-following network polylines (contour canal + valley feeder roads + bridged tributary)
    const CANAL_UV = [
      [-0.78, -0.14], [-0.66, 0.02], [-0.52, 0.12], [-0.38, 0.16], [-0.25, 0.18], [-0.18, 0.22],
    ];
    const ROADS_UV = [
      // West valley feeder roads to Pashchim Mandi
      [[-0.84, 0.48], [-0.74, 0.36], [-0.62, 0.22]],
      [[-0.76, -0.04], [-0.68, 0.1], [-0.62, 0.22]],
      [[-0.44, 0.56], [-0.54, 0.38], [-0.62, 0.22]],
      [[-0.24, 0.14], [-0.39, 0.19], [-0.52, 0.21], [-0.62, 0.22]], // Saddle GP -> West hub!
      // Central confluence roads to Sangam Bazar
      [[-0.08, -0.18], [-0.01, 0.04], [0.08, 0.26]],
      [[0.26, -0.12], [0.19, 0.08], [0.08, 0.26]],
      [[0.29, 0.56], [0.2, 0.42], [0.08, 0.26]],
      [[-0.08, 0.62], [0.0, 0.44], [0.08, 0.26]],
      // East plateau roads to Purva Mandi
      [[0.62, -0.18], [0.69, 0.02], [0.76, 0.2]],
      [[0.89, -0.02], [0.83, 0.1], [0.76, 0.2]],
      [[0.64, 0.58], [0.7, 0.39], [0.76, 0.2]],
      [[0.88, 0.52], [0.82, 0.36], [0.76, 0.2]],
    ];

    const CAM_VIEWS = {
      oblique: { theta: -0.3, phi: 0.9, radius: 24.5, target: [0.0, 0.35, 0.3] },
      top: { theta: 0.0, phi: 0.15, radius: 26.0, target: [0.0, 0.0, 0.1] },
      gorge: { theta: 0.58, phi: 1.04, radius: 20.8, target: [2.4, 0.35, 0.1] },
    };

    const st = {
      pct: Number(slider.value) || 56,
      cam: { ...CAM_VIEWS.oblique },
      targetCam: { ...CAM_VIEWS.oblique },
      dragging: false,
      lastX: 0,
      lastY: 0,
      sweeping: false,
      sweepPhase: 0,
      sweepHold: 0,
      inView: true,
      elapsed: 0,
      lastTs: 0,
      use3D: false,
    };

    // Build pin DOM nodes inside #civicTerrainLabels
    const pinEls = new Map();
    if (labelsEl) {
      labelsEl.innerHTML = "";
      LANDMARKS.forEach((lm) => {
        const div = document.createElement("button");
        div.type = "button";
        div.className = `civic-pin-lbl ${lm.cls}`;
        div.textContent = lm.label;
        div.addEventListener("mouseenter", () => showLmTip(lm, div));
        div.addEventListener("focus", () => showLmTip(lm, div));
        div.addEventListener("click", () => showLmTip(lm, div));
        div.addEventListener("mouseleave", hideLmTip);
        div.addEventListener("blur", hideLmTip);
        labelsEl.appendChild(div);
        pinEls.set(lm.id, div);
      });
    }

    function showLmTip(lm, el) {
      if (!tooltip) return;
      const stageRect = canvas.parentElement.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      tooltip.innerHTML = `<strong>${esc(lm.title)}</strong><div class="tt-meta">${esc(lm.desc)}</div>`;
      tooltip.classList.remove("hidden");
      const px = elRect.left - stageRect.left + elRect.width / 2;
      const py = elRect.top - stageRect.top;
      const tw = tooltip.offsetWidth || 240;
      tooltip.style.left = `${Math.max(8, Math.min(stageRect.width - tw - 8, px - tw / 2))}px`;
      tooltip.style.top = `${Math.max(8, py > 92 ? py - 84 : py + 24)}px`;
    }
    function hideLmTip() {
      if (tooltip) tooltip.classList.add("hidden");
    }

    // ---- Three.js WebGL 3D Scene (with automatic 2.5D isometric fallback if WebGL unavailable) ----
    let threeCtx = null;
    function initThreeScene() {
      if (!window.THREE) return null;
      const THREE = window.THREE;
      let renderer;
      try {
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "default" });
      } catch (_e) {
        return null;
      }
      if (!renderer || !renderer.getContext()) return null;

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setClearColor(0x050a14, 1);

      const scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x050a14, 0.0155);

      const camera = new THREE.PerspectiveCamera(40, 1.6, 0.5, 120);

      // Soft physical relief lighting
      const hemi = new THREE.HemisphereLight(0xbbe1ff, 0x162238, 0.85);
      scene.add(hemi);
      const sun = new THREE.DirectionalLight(0xfff4d8, 1.32);
      sun.position.set(-14, 20, 11);
      scene.add(sun);
      const rim = new THREE.DirectionalLight(0x38bdf8, 0.45);
      rim.position.set(16, 8, -14);
      scene.add(rim);

      // 1. High-resolution displaced 3D terrain mesh (128 x 88 vertices)
      const segX = 128;
      const segZ = 88;
      const geo = new THREE.PlaneGeometry(WORLD_W, WORLD_D, segX, segZ);
      geo.rotateX(-Math.PI / 2);
      const posAttr = geo.attributes.position;
      const vCount = posAttr.count;
      const baseColors = new Float32Array(vCount * 3);
      const colorArr = new Float32Array(vCount * 3);
      const uvCoords = new Float32Array(vCount * 2);

      for (let i = 0; i < vCount; i++) {
        const x = posAttr.getX(i);
        const z = posAttr.getZ(i);
        const u = x / (WORLD_W / 2);
        const v = z / (WORLD_D / 2);
        uvCoords[i * 2] = u;
        uvCoords[i * 2 + 1] = v;
        const h = terrainHeight(u, v);
        posAttr.setY(i, h);

        // Hypsometric natural terrain shading + subtle elevation contour bands
        let r, g, b;
        if (h < 0.08) {
          r = 0.07; g = 0.24; b = 0.45; // Deep canyon riverbed
        } else if (h < 0.65) {
          r = 0.12; g = 0.32; b = 0.24; // Lush alluvial confluence floor
        } else if (h < 1.35) {
          r = 0.2; g = 0.36; b = 0.22;  // Cultivated foothill & plateau
        } else if (h < 2.25) {
          r = 0.34; g = 0.31; b = 0.22; // Sub-alpine pine & ridge slope
        } else {
          r = 0.56; g = 0.53; b = 0.49; // High rocky alpine ridge crest
        }
        // Subtle contour interval lines every 0.36 height units
        const contourMod = Math.abs(((h * 2.8) % 1) - 0.5);
        const contourBoost = contourMod < 0.045 && h > 0.14 ? 0.07 : 0;
        baseColors[i * 3] = Math.min(1, r + contourBoost);
        baseColors[i * 3 + 1] = Math.min(1, g + contourBoost);
        baseColors[i * 3 + 2] = Math.min(1, b + contourBoost * 0.8);
      }
      geo.computeVertexNormals();
      geo.setAttribute("color", new THREE.BufferAttribute(colorArr, 3));

      const terrainMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.86,
        metalness: 0.06,
        flatShading: false,
      });
      const terrainMesh = new THREE.Mesh(geo, terrainMat);
      scene.add(terrainMesh);

      // 2. Shimmering water ribbon along the deep meandering eastern river gorge
      const waterSegs = 60;
      const waterVerts = [];
      const waterIndices = [];
      for (let i = 0; i <= waterSegs; i++) {
        const v = -1 + (2 * i) / waterSegs;
        const gu = gorgeCenterU(v);
        const halfW = 0.048;
        const xL = (gu - halfW) * (WORLD_W / 2);
        const xR = (gu + halfW) * (WORLD_W / 2);
        const z = v * (WORLD_D / 2);
        waterVerts.push(xL, 0.05, z, xR, 0.05, z);
        if (i < waterSegs) {
          const base = i * 2;
          waterIndices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        }
      }
      const waterGeo = new THREE.BufferGeometry();
      waterGeo.setAttribute("position", new THREE.Float32BufferAttribute(waterVerts, 3));
      waterGeo.setIndex(waterIndices);
      waterGeo.computeVertexNormals();
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x1d8cf8,
        emissive: 0x0a3466,
        roughness: 0.22,
        metalness: 0.35,
        transparent: true,
        opacity: 0.88,
      });
      scene.add(new THREE.Mesh(waterGeo, waterMat));

      // Helper to drape any (u,v) polyline smoothly onto 3D terrain
      function makeDrapedLine(uvList, colorHex, yLift, opacity) {
        const pts = [];
        for (let i = 0; i < uvList.length - 1; i++) {
          const [u0, v0] = uvList[i];
          const [u1, v1] = uvList[i + 1];
          const steps = 8;
          for (let s = 0; s <= (i === uvList.length - 2 ? steps : steps - 1); s++) {
            const f = s / steps;
            const u = u0 + (u1 - u0) * f;
            const v = v0 + (v1 - v0) * f;
            const [wx, wy, wz] = toWorld(u, v, yLift);
            pts.push(new THREE.Vector3(wx, wy, wz));
          }
        }
        const g = new THREE.BufferGeometry().setFromPoints(pts);
        const m = new THREE.LineBasicMaterial({ color: colorHex, transparent: opacity < 1, opacity: opacity ?? 1 });
        return new THREE.Line(g, m);
      }

      // 3. Static physical networks: contour canal + interior tributary + valley roads
      scene.add(makeDrapedLine(CANAL_UV, 0x22d3ee, 0.08, 0.95));
      ROADS_UV.forEach((rUv) => scene.add(makeDrapedLine(rUv, 0x94a3b8, 0.06, 0.72)));

      // 4. Three glowing Market-Town / Hospital / School Hub beacons + 2 Saddle GP markers
      const hubSpec = [
        [-0.62, 0.22, 0xfacc15, 0.34],
        [0.08, 0.26, 0xfacc15, 0.38],
        [0.76, 0.2, 0xfacc15, 0.34],
        [-0.26, 0.1, 0xa78bfa, 0.22],
        [-0.22, 0.26, 0xa78bfa, 0.22],
      ];
      hubSpec.forEach(([u, v, col, rad]) => {
        const [wx, wy, wz] = toWorld(u, v, 0.14);
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(rad, 16, 12),
          new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45, roughness: 0.3 })
        );
        mesh.position.set(wx, wy, wz);
        scene.add(mesh);
      });

      // 5. Dynamic group rebuilt when pct changes: 3D boundary ribbons, severed-link coral pillars, cross-gorge strain arcs
      const dynGroup = new THREE.Group();
      scene.add(dynGroup);

      // Tint map per basin owner ID
      const BASIN_RGB = {
        0: [0.22, 0.74, 0.97], // West Canal Basin (cyan)
        1: [0.29, 0.87, 0.5],  // Central Confluence (emerald)
        2: [0.96, 0.62, 0.05], // East Gorge Plateau (amber)
        3: [0.97, 0.44, 0.44], // Sliced fragment A (coral)
        4: [0.98, 0.57, 0.24], // Sliced fragment B (orange)
        5: [0.65, 0.55, 0.98], // Over-merged mega-seat (violet)
      };

      function updateTerrainRegime(pct) {
        // Recolor terrain vertices cleanly with basin tint + crisp boundary seam highlights
        const cols = geo.attributes.color;
        for (let i = 0; i < vCount; i++) {
          const u = uvCoords[i * 2];
          const v = uvCoords[i * 2 + 1];
          const h = posAttr.getY(i);
          const br = baseColors[i * 3];
          const bg = baseColors[i * 3 + 1];
          const bb = baseColors[i * 3 + 2];

          // Leave high ridge peak & riverbed natural; tint inhabited basins cleanly
          const inhabitMask = h > 0.1 && h < 2.35 ? 0.3 : 0.08;
          const own = basinOwnerAt(u, v, pct);
          const tint = BASIN_RGB[own] || BASIN_RGB[1];

          // Detect if vertex sits right on a constituency border seam for glowing draped edges
          const du = 0.022;
          const dv = 0.028;
          const onSeam =
            basinOwnerAt(Math.min(1, u + du), v, pct) !== own ||
            basinOwnerAt(u, Math.min(1, v + dv), pct) !== own;

          if (onSeam && h > 0.02) {
            const seamCol =
              pct < 20 ? [0.98, 0.42, 0.42] : pct < 45 ? [0.98, 0.8, 0.18] : pct <= 65 ? [0.45, 0.98, 0.65] : [0.98, 0.58, 0.25];
            cols.setXYZ(i, seamCol[0], seamCol[1], seamCol[2]);
          } else {
            cols.setXYZ(
              i,
              br * (1 - inhabitMask) + tint[0] * inhabitMask,
              bg * (1 - inhabitMask) + tint[1] * inhabitMask,
              bb * (1 - inhabitMask) + tint[2] * inhabitMask
            );
          }
        }
        cols.needsUpdate = true;

        // Clear previous dynamic markers/arcs
        while (dynGroup.children.length) {
          const ch = dynGroup.children.pop();
          if (ch.geometry) ch.geometry.dispose();
          if (ch.material) ch.material.dispose();
        }

        const ev = evaluateCivicEquilibrium(pct);

        // Add raised coral severed-link beacons when cuts slice active canals or mandi roads
        const addCutBeacon = (u, v) => {
          const [wx, wy, wz] = toWorld(u, v, 0.45);
          const cone = new THREE.Mesh(
            new THREE.ConeGeometry(0.24, 0.72, 6),
            new THREE.MeshStandardMaterial({ color: 0xf87171, emissive: 0xdc2626, emissiveIntensity: 0.7 })
          );
          cone.position.set(wx, wy, wz);
          cone.rotation.x = Math.PI;
          dynGroup.add(cone);
        };

        if (ev.regime === "sliced") {
          [[-0.44, 0.14], [-0.44, 0.34], [-0.02, 0.04], [-0.02, 0.34], [0.42, 0.14], [0.42, 0.42]].forEach(([u, v]) =>
            addCutBeacon(u, v)
          );
        } else if (ev.regime === "local_min") {
          [[-0.36, 0.15], [-0.35, 0.24]].forEach(([u, v]) => addCutBeacon(u, v));
        }

        // Add high violet/amber strain arcs across the unbridged river gorge & valleys when over-merged past optimum!
        const addStrainArc = (u0, v0, u1, v1, peakH, colorHex) => {
          const p0 = new THREE.Vector3(...toWorld(u0, v0, 0.25));
          const p2 = new THREE.Vector3(...toWorld(u1, v1, 0.25));
          const mid = new THREE.Vector3((p0.x + p2.x) / 2, Math.max(p0.y, p2.y) + peakH, (p0.z + p2.z) / 2);
          const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2);
          const g = new THREE.BufferGeometry().setFromPoints(curve.getPoints(24));
          const m = new THREE.LineBasicMaterial({ color: colorHex });
          dynGroup.add(new THREE.Line(g, m));
        };

        if (ev.regime === "cross_gorge") {
          addStrainArc(0.08, 0.26, 0.62, 0.12, 2.2, 0xfb923c);
          addStrainArc(0.08, 0.26, 0.64, 0.44, 2.0, 0xa78bfa);
        } else if (ev.regime === "mega") {
          addStrainArc(-0.62, 0.22, 0.08, 0.26, 2.1, 0xa78bfa);
          addStrainArc(0.08, 0.26, 0.76, 0.2, 2.7, 0xc084fc);
          addStrainArc(-0.62, 0.22, 0.76, 0.2, 3.8, 0xf87171);
        }
      }

      function renderThree() {
        const rect = canvas.parentElement.getBoundingClientRect();
        const w = Math.max(120, Math.round(rect.width));
        const h = Math.max(120, Math.round(rect.height));
        if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        }
        // Smooth camera interpolation toward target orbit angle
        st.cam.theta += (st.targetCam.theta - st.cam.theta) * 0.14;
        st.cam.phi += (st.targetCam.phi - st.cam.phi) * 0.14;
        st.cam.radius += (st.targetCam.radius - st.cam.radius) * 0.14;
        const [tx, ty, tz] = st.targetCam.target;
        st.cam.target[0] += (tx - st.cam.target[0]) * 0.14;
        st.cam.target[1] += (ty - st.cam.target[1]) * 0.14;
        st.cam.target[2] += (tz - st.cam.target[2]) * 0.14;

        const r = st.cam.radius;
        const sinP = Math.sin(st.cam.phi);
        camera.position.set(
          st.cam.target[0] + r * sinP * Math.sin(st.cam.theta),
          st.cam.target[1] + r * Math.cos(st.cam.phi),
          st.cam.target[2] + r * sinP * Math.cos(st.cam.theta)
        );
        camera.lookAt(st.cam.target[0], st.cam.target[1], st.cam.target[2]);
        waterMat.emissiveIntensity = 0.35 + 0.12 * Math.sin(st.elapsed * 2.2);
        renderer.render(scene, camera);

        // Project 3D landmarks onto crisp HTML label overlay
        const ev = evaluateCivicEquilibrium(st.pct);
        LANDMARKS.forEach((lm) => {
          const el = pinEls.get(lm.id);
          if (!el) return;
          const [wx, wy, wz] = toWorld(lm.u, lm.v, lm.lift);
          const vec = new THREE.Vector3(wx, wy, wz).project(camera);
          const visible = vec.z >= -1 && vec.z <= 1;
          el.style.display = visible ? "block" : "none";
          el.style.left = `${((vec.x * 0.5 + 0.5) * w).toFixed(1)}px`;
          el.style.top = `${((-vec.y * 0.5 + 0.5) * h).toFixed(1)}px`;
          const isWarn =
            (lm.id === "saddle" && (ev.regime === "local_min" || ev.regime === "sliced")) ||
            (lm.id === "gorge" && (ev.regime === "cross_gorge" || ev.regime === "mega"));
          el.classList.toggle("warn", isWarn);
        });
      }

      return { updateTerrainRegime, renderThree };
    }

    // ---- Graceful 2.5D Isometric Topographic Fallback when WebGL is unavailable ----
    let fallbackCtx = null;
    function renderFallback2D() {
      if (!fallbackCtx) fallbackCtx = canvas.getContext("2d");
      if (!fallbackCtx) return;
      const rect = canvas.parentElement.getBoundingClientRect();
      const w = Math.max(320, Math.round(rect.width || 620));
      const h = Math.max(240, Math.round(rect.height || 380));
      canvas.width = w;
      canvas.height = h;
      const c = fallbackCtx;
      c.fillStyle = "#050a14";
      c.fillRect(0, 0, w, h);

      const proj = (u, v, yLift) => {
        const elev = terrainHeight(u, v) + (yLift || 0);
        const tilt = st.targetCam.phi < 0.3 ? 0.08 : 0.42;
        const sx = w * 0.5 + (u * 0.44 + v * 0.06 * st.targetCam.theta) * w;
        const sy = h * 0.56 + v * 0.36 * h - elev * h * 0.085 * tilt * 2.2;
        return [sx, sy];
      };

      const COLS = { 0: "#38bdf8", 1: "#4ade80", 2: "#f59e0b", 3: "#f87171", 4: "#fb923c", 5: "#a78bfa" };
      const stepU = 0.08;
      const stepV = 0.1;
      for (let v = -0.95; v <= 0.9; v += stepV) {
        for (let u = -0.95; u <= 0.9; u += stepU) {
          const own = basinOwnerAt(u, v, st.pct);
          const p0 = proj(u, v, 0);
          const p1 = proj(u + stepU, v, 0);
          const p2 = proj(u + stepU, v + stepV, 0);
          const p3 = proj(u, v + stepV, 0);
          c.fillStyle = COLS[own] || "#4ade80";
          c.globalAlpha = 0.28;
          c.beginPath();
          c.moveTo(p0[0], p0[1]);
          c.lineTo(p1[0], p1[1]);
          c.lineTo(p2[0], p2[1]);
          c.lineTo(p3[0], p3[1]);
          c.closePath();
          c.fill();
        }
      }
      c.globalAlpha = 1;
      // Draw river gorge line
      c.strokeStyle = "#38bdf8";
      c.lineWidth = 4;
      c.beginPath();
      for (let i = 0; i <= 24; i++) {
        const v = -0.95 + (1.9 * i) / 24;
        const [sx, sy] = proj(gorgeCenterU(v), v, 0.05);
        if (i === 0) c.moveTo(sx, sy);
        else c.lineTo(sx, sy);
      }
      c.stroke();

      // Position HTML landmark pins identically
      const ev = evaluateCivicEquilibrium(st.pct);
      LANDMARKS.forEach((lm) => {
        const el = pinEls.get(lm.id);
        if (!el) return;
        const [sx, sy] = proj(lm.u, lm.v, lm.lift);
        el.style.display = "block";
        el.style.left = `${sx.toFixed(1)}px`;
        el.style.top = `${sy.toFixed(1)}px`;
        const isWarn =
          (lm.id === "saddle" && (ev.regime === "local_min" || ev.regime === "sliced")) ||
          (lm.id === "gorge" && (ev.regime === "cross_gorge" || ev.regime === "mega"));
        el.classList.toggle("warn", isWarn);
      });
    }

    threeCtx = initThreeScene();
    st.use3D = Boolean(threeCtx);

    function applyPct(val) {
      st.pct = Math.max(0, Math.min(100, Number(val) || 0));
      slider.value = String(Math.round(st.pct));
      renderCivicCurveSvg(st.pct);
      renderCivicReadout(st.pct);
      if (threeCtx) {
        threeCtx.updateTerrainRegime(st.pct);
        threeCtx.renderThree();
      } else {
        renderFallback2D();
      }
    }

    // Wire slider, presets, clickable curve, camera pills, drag orbit, and Sweep playback
    slider.addEventListener("input", () => {
      st.sweeping = false;
      if (sweepBtn) sweepBtn.textContent = "▶ Sweep Full Curve";
      applyPct(slider.value);
    });

    document.querySelectorAll("#civicLinkPresets [data-clc-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        st.sweeping = false;
        if (sweepBtn) sweepBtn.textContent = "▶ Sweep Full Curve";
        applyPct(Number(btn.dataset.clcPreset));
      });
    });

    if (svg) {
      svg.addEventListener("click", (ev) => {
        const rect = svg.getBoundingClientRect();
        if (rect.width < 10) return;
        const frac = ((ev.clientX - rect.left) / rect.width - 36 / 460) / ((460 - 50) / 460);
        st.sweeping = false;
        if (sweepBtn) sweepBtn.textContent = "▶ Sweep Full Curve";
        applyPct(Math.round(clamp01(frac) * 100));
      });
    }

    document.querySelectorAll("#civicCameraBtns [data-cam-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const v = CAM_VIEWS[btn.dataset.camView];
        if (!v) return;
        st.targetCam = { theta: v.theta, phi: v.phi, radius: v.radius, target: v.target.slice() };
        document.querySelectorAll("#civicCameraBtns [data-cam-view]").forEach((b) => b.classList.toggle("active", b === btn));
        if (!threeCtx) renderFallback2D();
      });
    });

    // Pointer drag orbit/tilt on 3D canvas
    canvas.addEventListener("pointerdown", (ev) => {
      st.dragging = true;
      st.lastX = ev.clientX;
      st.lastY = ev.clientY;
    });
    window.addEventListener("pointermove", (ev) => {
      if (!st.dragging) return;
      const dx = ev.clientX - st.lastX;
      const dy = ev.clientY - st.lastY;
      st.lastX = ev.clientX;
      st.lastY = ev.clientY;
      st.targetCam.theta = Math.max(-1.15, Math.min(1.15, st.targetCam.theta - dx * 0.0075));
      st.targetCam.phi = Math.max(0.14, Math.min(1.16, st.targetCam.phi - dy * 0.0065));
    });
    window.addEventListener("pointerup", () => {
      st.dragging = false;
    });

    if (sweepBtn) {
      sweepBtn.addEventListener("click", () => {
        st.sweeping = !st.sweeping;
        if (st.sweeping) {
          st.pct = 4;
          st.sweepHold = 0;
          sweepBtn.textContent = "⏸ Stop Sweep";
          applyPct(4);
        } else {
          sweepBtn.textContent = "▶ Sweep Full Curve";
        }
      });
    }

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(
        (entries) => {
          st.inView = entries.some((e) => e.isIntersecting);
        },
        { threshold: 0.05 }
      ).observe(canvas.parentElement);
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
              // Return cleanly to the Global Optimum ★ after demonstrating the Over-Merged rise!
              st.sweeping = false;
              if (sweepBtn) sweepBtn.textContent = "▶ Sweep Full Curve";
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
        if (threeCtx) threeCtx.renderThree();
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
