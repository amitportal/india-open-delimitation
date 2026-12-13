/* India Open Delimitation — What-If Engine (zero-build, browser + Node).
 *
 * A faithful, scaled-down teaching model of the real pipeline:
 *   1. edgeGovernance(): exact JavaScript port of compute_edge_governance_cost() in
 *      src/open_delimitation/lulc.py (barrier affinity + Seventh-Schedule AC/PC "bond").
 *   2. buildWorld(): an 80-village, 2-district toy state whose villages, schools, mandis,
 *      hospitals, river, hills, canal and roads can be changed by "what-if" scenarios.
 *   3. allocateSeats(): Stage-1 style seat entitlement per district (+ whole-village border
 *      transfers when a district falls outside the ±8.2% district band).
 *   4. solvePlan(): Stage-2 style AC partition inside every district minimising the same
 *      objective J_AC as solver_ac._evaluate_ac_partition (rulebook weights), under hard
 *      contiguity and ±10% parity, deterministic multi-start local search.
 *
 * Nothing here uses votes, parties, religion or caste — exactly like the real firewall.
 */
(function (root) {
  "use strict";

  /* ---------------- Rulebook constants (spec/rules-india-v1.yaml) ---------------- */
  const RULES = {
    acWeights: {
      population_variance: 40.0,
      gp_split_penalty: 18.0,
      subdistrict_split_penalty: 6.0,
      severed_cohesion_weight: 10.0,
      natural_barrier_cut_bonus: 8.0,
      hub_travel_time_weight: 5.0,
    },
    mult: {
      water_irrigation: { ac: 3, pc: 1 },
      grazing_commons: { ac: 3, pc: 1 },
      local_health_edu_market: { ac: 3, pc: 1 },
      road_transport: { ac: 2, pc: 1 },
      community_forest_belt: { ac: 2, pc: 2 },
      interdistrict_river_basin: { ac: 1, pc: 3 },
      rail_corridor: { ac: 0, pc: 3 },
      national_highway_port: { ac: 1, pc: 3 },
    },
    maxDeviation: 0.10,
    districtDeviation: 0.082,
    acTarget: 200000,
    pcTarget: 1000000,
  };

  const DOMINANT_LABELS = {
    population_parity_balance: "Population balance (no strong physical reason)",
    high_mountain_pass_barrier: "High mountain pass",
    unbridged_river_barrier: "Unbridged river",
    protected_forest_barrier: "Protected wildlife core",
    steep_terrain_escarpment: "Steep ridge / escarpment",
    gp_integrity: "Same Gram Panchayat",
    shared_market_health_catchment: "Shared market / hospital (hub & hinterland)",
    shared_water_irrigation: "Shared irrigation water",
    shared_grazing_commons: "Shared grazing commons",
    coastal_crz_livelihood: "Shared coastal livelihood",
    mining_extractive_belt: "Shared mining belt",
    subdistrict_integrity: "Same taluka / tehsil",
    road_travel_hub: "Fast road link",
  };

  /* ---------------- 1. Exact port of lulc.compute_edge_governance_cost ---------------- */
  function edgeGovernance(au, av, e, eco) {
    eco = eco || {};
    const mult = RULES.mult;
    const num = (x, d) => (x === undefined || x === null || Number.isNaN(Number(x)) ? d : Number(x));
    const unbridged = !!e.crosses_unbridged_river;
    const hasBridge = !!e.has_highway_bridge;
    const isFerry = !!e.is_verified_ferry;
    const crossesProtected = !!e.crosses_protected_core;
    const crossesPass = !!e.crosses_high_pass;
    const roadMinutes = num(e.road_travel_minutes, 15.0);
    const hasRail = !!e.shared_rail_corridor;
    const hasNh = !!e.shared_nh_corridor;
    const sameGp = !!e.same_gp;
    const sameSub = !!e.same_subdistrict;
    const wideRiver = !!e.crosses_wris_river_poly;
    const sameSubbasin = !!e.same_wris_subbasin;
    const crossesBasin = !!e.crosses_wris_basin;
    const elevDiff = num(e.elev_diff_m, 0);
    const midSlope = num(e.mid_slope_deg, 0);
    const bothSched = !!au.in_scheduled_area && !!av.in_scheduled_area;
    const crossesSched = !!au.in_scheduled_area !== !!av.in_scheduled_area;
    const reasons = [];

    // 1. Natural barrier affinity in [0, 1]
    let barrier = 0.0;
    let dominant = "population_parity_balance";
    if (crossesPass) {
      barrier = Math.max(barrier, 0.95);
      dominant = "high_mountain_pass_barrier";
      reasons.push(["High mountain pass", 0.95]);
    }
    if ((unbridged || wideRiver) && !hasBridge) {
      const baseR = wideRiver ? 0.86 : 0.72;
      const bRiver = Math.min(1.0, baseR * num(eco.unbridged_river_barrier_bonus, 1.0));
      reasons.push([wideRiver ? "Wide unbridged river" : "Unbridged river", bRiver]);
      if (bRiver > barrier) {
        barrier = bRiver;
        dominant = "unbridged_river_barrier";
      }
    }
    if (crossesProtected) {
      const bProt = Math.min(1.0, 0.70 * num(eco.protected_forest_barrier_bonus, 1.0));
      reasons.push(["Protected wildlife core", bProt]);
      if (bProt > barrier) {
        barrier = bProt;
        dominant = "protected_forest_barrier";
      }
    }
    if (isFerry) {
      barrier = Math.max(barrier, 0.45);
      reasons.push(["Ferry-only link", 0.45]);
    }
    if (elevDiff >= 350.0 || midSlope >= 18.0) {
      const bTerr = Math.min(0.82, Math.max(0.0, elevDiff / 950.0) + Math.max(0.0, midSlope - 15.0) / 42.0);
      reasons.push(["Steep ridge / height difference", bTerr]);
      if (bTerr > barrier) {
        barrier = bTerr;
        if (barrier >= 0.45) dominant = "steep_terrain_escarpment";
      }
    }
    if (crossesBasin && barrier < 0.85) {
      barrier = Math.min(1.0, barrier + 0.14);
      reasons.push(["Different river basin", 0.14]);
    }
    if (crossesSched && barrier < 0.70) {
      barrier = Math.min(1.0, barrier + 0.12);
      reasons.push(["Scheduled Area edge", 0.12]);
    }

    // 2. Functional cohesion weighted by Seventh Schedule multipliers
    let roadFactor = Math.exp(-roadMinutes / 35.0);
    if (hasBridge) roadFactor = Math.min(1.25, roadFactor + 0.35);

    const irrigSim = Math.min(num(au.irrigation_score, 0), num(av.irrigation_score, 0));
    let waterAc = irrigSim * mult.water_irrigation.ac * num(eco.canal_command_cohesion_boost, 1.0);
    const waterPc = irrigSim * mult.water_irrigation.pc;

    const pastSim = Math.sqrt(Math.max(0, num(au.lulc_l1_pastoral, 0)) * Math.max(0, num(av.lulc_l1_pastoral, 0)));
    let grazingAc = pastSim * mult.grazing_commons.ac * num(eco.pastoral_banni_cohesion_boost, 1.0);
    const grazingPc = pastSim * mult.grazing_commons.pc;

    const forestSim = crossesProtected ? 0.0 : Math.min(num(au.lulc_l1_forest, 0), num(av.lulc_l1_forest, 0));
    const forestAc = forestSim * mult.community_forest_belt.ac;
    const forestPc = forestSim * mult.community_forest_belt.pc;

    const sharedApmc = !!e.shared_apmc_catchment;
    const sharedHealth = !!e.shared_health_catchment;
    const sharedSchool = !!e.shared_school_catchment;
    const hubHinterland = !!e.hub_hinterland_link;
    const sharedEsz = !!e.shared_esz_buffer && !crossesProtected;
    const sharedCrz = !!e.shared_coastal_crz;
    const sharedMining = !!e.shared_mining_belt;

    const catchment = (sharedApmc ? 0.45 : 0) + (sharedHealth ? 0.30 : 0) + (sharedSchool ? 0.25 : 0);
    const baseFac = sameGp || sameSub ? 0.85 : 0.25;
    const facSim = Math.min(1.25, Math.max(baseFac, catchment + (hubHinterland ? 0.35 : 0) + (sameGp ? 0.25 : 0)));
    let serviceAc = facSim * roadFactor * mult.local_health_edu_market.ac * 0.48;
    const servicePc = facSim * roadFactor * mult.local_health_edu_market.pc * 0.30;

    const livelihoodAc = (sharedEsz ? 0.25 : 0) + (sharedCrz ? 0.28 : 0) + (sharedMining ? 0.25 : 0);
    const livelihoodPc = (sharedEsz ? 0.15 : 0) + (sharedCrz ? 0.20 : 0) + (sharedMining ? 0.35 : 0);

    let roadAc = roadFactor * mult.road_transport.ac;
    const roadPc = roadFactor * mult.road_transport.pc;
    const railPc = (hasRail ? 1 : 0) * mult.rail_corridor.pc;
    const portInd = au.has_industrial_port || av.has_industrial_port ? 1 : 0;
    const nhPortPc = ((hasNh ? 1 : 0) + 0.5 * portInd) * mult.national_highway_port.pc * num(eco.port_industrial_pc_boost, 1.0);
    const nhPortAc = (hasNh ? 0.5 : 0) * mult.national_highway_port.ac;

    // Level-3 verified Public Hearing facts (symmetric statewide formula)
    const facts = new Set(e.level3_fact_types || []);
    if (facts.has("shared_canal_command")) waterAc += mult.water_irrigation.ac * 0.8;
    if (facts.has("shared_grazing_common")) grazingAc += mult.grazing_commons.ac * 0.8;
    if (facts.has("shared_facility_catchment")) serviceAc += mult.local_health_edu_market.ac * 0.8;
    if (facts.has("bridge_crossing")) {
      barrier = Math.max(0.0, barrier - 0.55);
      roadAc += mult.road_transport.ac * 0.7;
      reasons.push(["Verified bridge (Public Hearing)", -0.55]);
    }
    if (facts.has("seasonal_closure")) {
      barrier = Math.min(1.0, barrier + 0.45);
      reasons.push(["Verified seasonal closure (Public Hearing)", 0.45]);
    }

    const wrisSubAc = sameSubbasin ? 0.30 : 0;
    const wrisSubPc = sameSubbasin ? 0.55 : 0;
    const schedAc = bothSched ? 0.35 : 0;
    const attenuation = Math.max(0.15, 1.0 - 0.80 * barrier);
    const partsRaw = {
      water: waterAc,
      grazing: grazingAc,
      forest: forestAc,
      service: serviceAc,
      road: roadAc,
      highway: nhPortAc,
      basin: wrisSubAc,
      scheduled: schedAc,
      livelihood: livelihoodAc,
    };
    const rawSum = Object.values(partsRaw).reduce((a, b) => a + b, 0);
    const acCohesion = rawSum * attenuation;
    const pcAttenuation = Math.max(0.25, 1.0 - 0.55 * barrier);
    const pcCohesion =
      (waterPc + grazingPc + forestPc + servicePc + roadPc + railPc + nhPortPc + wrisSubPc + livelihoodPc) * pcAttenuation;

    if (barrier < 0.40) {
      if (sameGp) dominant = "gp_integrity";
      else if (hubHinterland || (sharedApmc && sharedHealth && serviceAc >= Math.max(waterAc, grazingAc, forestAc)))
        dominant = "shared_market_health_catchment";
      else if (waterAc >= Math.max(grazingAc, forestAc, serviceAc) && waterAc > 1.2) dominant = "shared_water_irrigation";
      else if (grazingAc >= Math.max(waterAc, forestAc, serviceAc) && grazingAc > 1.0) dominant = "shared_grazing_commons";
      else if (sharedCrz && barrier < 0.30) dominant = "coastal_crz_livelihood";
      else if (sharedMining && barrier < 0.30) dominant = "mining_extractive_belt";
      else if (sameSub) dominant = "subdistrict_integrity";
      else if (hasBridge || roadAc > 1.4) dominant = "road_travel_hub";
    }

    const parts = {};
    Object.keys(partsRaw).forEach((k) => (parts[k] = partsRaw[k] * attenuation));
    return {
      barrier: round4(barrier),
      ac: round4(acCohesion),
      pc: round4(pcCohesion),
      dominant,
      dominantLabel: DOMINANT_LABELS[dominant] || dominant,
      parts,
      partsRaw,
      attenuation,
      pcAttenuation,
      roadFactor,
      reasons,
    };
  }

  function round4(x) {
    return Math.round(x * 10000) / 10000;
  }

  /* ---------------- 2. Toy state ---------------- */
  const COLS = 10;
  const ROWS = 8;
  const CELL_KM = 4.0;
  const RIVER_COL = 7; // river runs between column 7 and column 8
  const NAMES = [
    "Rampur", "Sonpur", "Bhimgarh", "Kesla", "Lohari", "Amla", "Pipli", "Barsana", "Kharkhoda", "Saunda",
    "Dhanpur", "Malkapur", "Gopalpur", "Hirapur", "Karanja", "Bilaspur", "Chandni", "Rajgarh", "Nandgaon", "Tilwara",
    "Jamuni", "Kasba", "Haldi", "Ratanpur", "Mohra", "Sarai", "Bhadoli", "Kothi", "Devgarh", "Pathri",
    "Ujjwal", "Kanhar", "Patan", "Belha", "Morena", "Gunjan", "Basti", "Chandpur", "Lalpur", "Dongri",
    "Ambli", "Bagh", "Chhapra", "Dhamtari", "Ekma", "Fatehpur", "Garhi", "Hasanpur", "Indri", "Jaitpur",
    "Kalyani", "Lakhna", "Manpur", "Naini", "Orchha", "Pali", "Qadirpur", "Rewa Khurd", "Siwan", "Tanda",
    "Udaipur Kalan", "Vasant", "Wazirpur", "Yamunapur", "Zira", "Aurangpur", "Bhojpur", "Chaubepur", "Dalmau", "Etawah Khurd",
    "Ghatampur", "Harda", "Itarsi", "Jhalawar", "Kotra", "Lonar", "Mandla", "Nimach", "Ozar", "Panna",
  ];

  function hash01(i, salt) {
    let h = (2166136261 ^ (i * 374761393 + salt * 668265263)) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  const idOf = (c, r) => r * COLS + c;
  const colOf = (id) => id % COLS;
  const rowOf = (id) => Math.floor(id / COLS);

  const HUBS_BASE = [
    { id: "M-W", kind: "mandi", c: 2, r: 2, label: "Pashchim Mandi" },
    { id: "M-E", kind: "mandi", c: 6, r: 3, label: "Purva Mandi" },
    { id: "H-W", kind: "health", c: 2, r: 2, label: "Pashchim District Hospital" },
    { id: "H-E", kind: "health", c: 6, r: 3, label: "Purva District Hospital" },
    { id: "H-SW", kind: "health", c: 1, r: 6, label: "Hills CHC" },
    { id: "S-W", kind: "school", c: 2, r: 2, label: "Pashchim Govt. Sr. Sec. School" },
    { id: "S-E", kind: "school", c: 6, r: 3, label: "Purva Govt. Sr. Sec. School" },
    { id: "S-NW", kind: "school", c: 0, r: 0, label: "Rampur Sr. Sec. School" },
    { id: "S-NE", kind: "school", c: 8, r: 1, label: "East-Bank Sr. Sec. School" },
    { id: "S-SE", kind: "school", c: 8, r: 6, label: "Kotra Sr. Sec. School" },
    { id: "S-SW", kind: "school", c: 1, r: 6, label: "Hills Sr. Sec. School" },
    { id: "S-S", kind: "school", c: 4, r: 5, label: "Lakhna Sr. Sec. School" },
  ];
  const HUB_RADIUS = { mandi: 7.5, health: 4.2, school: 2.6 };

  const SCENARIOS = {
    baseline: {
      title: "Today's map",
      icon: "🗺️",
      short: "The starting point: today's villages, people, roads, river, schools, mandis, hospitals and district lines.",
      touches: "Nothing changed yet.",
    },
    move_school: {
      title: "Move a secondary school",
      icon: "🏫",
      short: "A government senior-secondary school closes in one village and reopens in another.",
      touches:
        "Which villages count the school as their nearest one (the 'school catchment'). Two neighbours sharing a school get a small extra bond (+0.25 in the shared-services mix).",
      variants: [
        { id: "kotra", label: "Kotra school moves two villages north", schoolMove: { id: "S-SE", c: 8, r: 4 } },
        { id: "eastbank", label: "East-bank school moves across the river", schoolMove: { id: "S-NE", c: 6, r: 1 } },
      ],
    },
    build_canal: {
      title: "Build a new irrigation canal",
      icon: "🌊",
      short: "A canal is dug from the river westward across the Lakhna plain; 9 villages become canal-irrigated.",
      touches:
        "The irrigation score of 9 villages rises from 0.38–0.58 to 0.78. Neighbours that share canal water get a stronger 'water' bond (State List Entry 17, ×3 at Assembly level).",
    },
    build_bridge: {
      title: "Build a new road bridge",
      icon: "🌉",
      short: "A new all-weather road bridge links the two banks of the river.",
      touches:
        "The river stops being a barrier at that crossing (barrier 0.86 → 0) and travel time drops by ~45 minutes, so the road bond across it becomes much stronger.",
      variants: [
        { id: "boundary", label: "Where the river is an AC boundary today", bridgeRow: 4 },
        { id: "inside", label: "Where both banks are already in one AC", bridgeRow: 6 },
      ],
    },
    new_market: {
      title: "Open a new market (mandi)",
      icon: "🏪",
      short: "A new APMC mandi opens at Kotra on the east bank, so east-bank farmers no longer cross to Purva.",
      touches:
        "Which villages share a market catchment. Sharing a mandi is the single biggest shared-service signal (+0.45), and a town–village pair sharing it forms a hub–hinterland link (+0.35).",
    },
    seasonal_closure: {
      title: "Monsoon closes the hill road",
      icon: "⛰️",
      short: "A verified Public Hearing fact: the only gentle road into the hills is shut by landslides 4 months a year.",
      touches: "Adds +0.45 to the barrier on the three road links in the valley, so a boundary there becomes 'natural'.",
    },
    migrate_near: {
      title: "Families move to a nearby village",
      icon: "🚶",
      short: "Some people from one village move to the next village.",
      touches: "Only the population of two villages. Bonds, roads and services stay the same.",
      slider: { min: 0, max: 3000, step: 100, value: 1500, label: "People who move next door" },
      variants: [
        { id: "same", label: "Next door, inside the same AC", migrateFrom: 20, migrateTo: 21 },
        { id: "across", label: "Next door, across an AC line", migrateFrom: 43, migrateTo: 33 },
      ],
    },
    migrate_city: {
      title: "Families migrate to a distant city",
      icon: "🏙️",
      short: "Families from far-west villages of Pashchim district move to Purva town and its suburbs in the other district.",
      touches: "District populations. Seats per district are re-counted from population, so a seat can follow the people.",
      slider: { min: 0, max: 16000, step: 500, value: 12000, label: "People who migrate to the city" },
    },
    district_redraw: {
      title: "Government redraws a district line",
      icon: "📐",
      short: "An executive order moves the eastern strip of Pashchim district into Purva district.",
      touches: "District membership of 8 villages. Assembly seats must sit fully inside one district, so they must be re-fitted.",
    },
  };

  const MIGRATE_NEAR_FROM = idOf(0, 2);
  const MIGRATE_NEAR_TO = idOf(1, 2);
  const MIGRATE_CITY_FROM = [idOf(0, 4), idOf(0, 5), idOf(1, 4), idOf(1, 5), idOf(0, 6), idOf(0, 7), idOf(1, 7), idOf(0, 3)];
  const CITY_ID = idOf(6, 3);
  const CITY_GROWTH = [[idOf(6, 3), 0.4], [idOf(6, 2), 0.15], [idOf(5, 3), 0.15], [idOf(6, 4), 0.15], [idOf(7, 3), 0.15]];
  let SCHOOL_MOVE = { id: "S-SE", c: 8, r: 4 };
  let NEW_BRIDGE_ROW = 4;
  // Baseline AC index per village (row-major), produced by solveBaseline({noHint:true}) with rulebook defaults.
  const BASELINE_HINT = [5,5,6,6,6,0,0,0,0,0,5,5,6,6,6,0,0,0,1,1,5,5,7,6,6,2,2,1,1,1,5,5,7,7,7,2,2,1,1,1,8,8,9,9,9,3,3,3,4,4,8,8,8,9,9,3,3,4,4,4,8,8,8,9,9,3,3,4,4,4,8,8,8,9,9,3,3,4,4,4];
  const CLOSURE_EDGES = [[idOf(3, 5), idOf(3, 6)], [idOf(3, 6), idOf(4, 6)], [idOf(3, 7), idOf(4, 7)]];
  const CANAL_CELLS = [idOf(7, 5), idOf(6, 5), idOf(5, 5), idOf(4, 5), idOf(3, 5), idOf(6, 4), idOf(5, 4), idOf(5, 6), idOf(6, 6)];

  function baseVillages() {
    const vs = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const id = idOf(c, r);
        const district = c <= 4 ? "W" : "E";
        const lc = c <= 4 ? c : c - 5;
        const gpCol = lc < 2 ? 0 : 1;
        const gp = `${district}${gpCol}${Math.floor(r / 2)}`;
        const taluka = `${district}-${r < 4 ? "N" : "S"}`;
        const hills = r >= 6 && c <= 3;
        const valleyRoad = hills && c === 3;
        const sanctuary = c === 9 && r >= 6;
        let pop = Math.round((2500 + hash01(id, 7) * 1500) / 50) * 50;
        if (hills) pop = Math.round((1900 + hash01(id, 11) * 700) / 50) * 50;
        if (sanctuary) pop = Math.round((900 + hash01(id, 13) * 500) / 50) * 50;
        let level = "Village";
        if (id === idOf(2, 2)) {
          pop = 15000;
          level = "Town";
        }
        if (id === CITY_ID) {
          pop = 17500;
          level = "Town";
        }
        const elev = hills ? (valleyRoad ? 420 : 780 + hash01(id, 3) * 220) : 210 + r * 10 + hash01(id, 5) * 30;
        const slope = hills ? (valleyRoad ? 6 : 14) : 2 + hash01(id, 9) * 2;
        vs.push({
          id,
          c,
          r,
          name: level === "Town" ? (district === "W" ? "Pashchim Town" : "Purva Town") : NAMES[id],
          population: pop,
          district_code: district,
          gp_code: gp,
          subdistrict_code: taluka,
          level_2011: level,
          hills,
          sanctuary,
          in_protected_core: sanctuary,
          mean_elevation_m: Math.round(elev),
          slope_deg: slope,
          has_nh: r === 3,
          has_canal: false,
          touches_river: c === RIVER_COL || c === RIVER_COL + 1,
          lulc_l1_pastoral: hills ? 0.5 : 0.1,
          lulc_l1_forest: sanctuary ? 0.8 : hills ? 0.4 : 0.05,
          in_scheduled_area: false,
          has_industrial_port: false,
          wris_subbasin_id: c <= RIVER_COL ? "A" : "B",
        });
      }
    }
    return vs;
  }

  function irrigationScore(v) {
    if (v.level_2011 === "Town" || v.level_2011 === "Ward") return 0.05;
    if (v.has_canal) return 0.78;
    if (v.touches_river && v.slope_deg < 8 && v.mean_elevation_m < 1500) return 0.58;
    if (v.slope_deg >= 12 || v.mean_elevation_m >= 1800) return 0.15;
    return 0.38;
  }

  function nearestHub(v, hubs, kind) {
    let best = "";
    let bestD = Infinity;
    for (const h of hubs) {
      if (h.kind !== kind) continue;
      const d = Math.hypot(h.c - v.c, h.r - v.r);
      if (d < bestD - 1e-9) {
        bestD = d;
        best = h.id;
      }
    }
    return bestD <= HUB_RADIUS[kind] ? best : "";
  }

  /**
   * Build the toy world for a scenario.
   * opts: { scenario, amount }
   */
  function buildWorld(opts) {
    opts = opts || {};
    const scenario = opts.scenario || "baseline";
    const scDef = SCENARIOS[scenario] || {};
    if (scDef.variants) {
      const variant = scDef.variants.find((x) => x.id === opts.variant) || scDef.variants[0];
      opts = Object.assign({}, variant, opts, { variant: variant.id });
    }
    const amount = Number(opts.amount ?? (SCENARIOS[scenario]?.slider?.value || 0));
    const villages = baseVillages();
    let hubs = HUBS_BASE.map((h) => ({ ...h }));
    const bridgedRows = new Set([3]);
    const edgeFacts = new Map(); // "u:v" -> [fact types]
    const changedVillages = new Set();
    const changedEdges = new Set();
    let nearPair = [MIGRATE_NEAR_FROM, MIGRATE_NEAR_TO];

    if (scenario === "move_school") {
      const mv = opts.schoolMove || SCHOOL_MOVE;
      const s = hubs.find((h) => h.id === mv.id);
      s.c = mv.c;
      s.r = mv.r;
      s.label = `${s.label} (relocated)`;
    } else if (scenario === "build_canal") {
      CANAL_CELLS.forEach((id) => {
        villages[id].has_canal = true;
        changedVillages.add(id);
      });
    } else if (scenario === "build_bridge") {
      bridgedRows.add(opts.bridgeRow ?? NEW_BRIDGE_ROW);
    } else if (scenario === "new_market") {
      hubs.push({ id: "M-K", kind: "mandi", c: 8, r: 6, label: "Kotra Mandi (new)" });
    } else if (scenario === "seasonal_closure") {
      CLOSURE_EDGES.forEach(([a, b]) => {
        const k = a < b ? `${a}:${b}` : `${b}:${a}`;
        edgeFacts.set(k, ["seasonal_closure"]);
      });
    } else if (scenario === "migrate_near") {
      const nearFrom = opts.migrateFrom ?? MIGRATE_NEAR_FROM;
      const nearTo = opts.migrateTo ?? MIGRATE_NEAR_TO;
      const moved = Math.min(amount, villages[nearFrom].population - 200);
      villages[nearFrom].population -= moved;
      villages[nearTo].population += moved;
      changedVillages.add(nearFrom);
      changedVillages.add(nearTo);
      nearPair = [nearFrom, nearTo];
    } else if (scenario === "migrate_city") {
      // Cities grow into their peri-urban villages too (real towns > 60k are split into wards).
      const shares = CITY_GROWTH.map(([id, share]) => [id, share]);
      let moved = 0;
      const each = amount / MIGRATE_CITY_FROM.length;
      MIGRATE_CITY_FROM.forEach((id) => {
        const take = Math.min(Math.round(each), villages[id].population - 300);
        villages[id].population -= take;
        moved += take;
        changedVillages.add(id);
      });
      let given = 0;
      shares.forEach(([id, share], i) => {
        const add = i === shares.length - 1 ? moved - given : Math.round(moved * share);
        villages[id].population += add;
        given += add;
        changedVillages.add(id);
      });
    } else if (scenario === "district_redraw") {
      for (let r = 0; r < ROWS; r++) {
        const id = idOf(4, r);
        villages[id].district_code = "E";
        villages[id].subdistrict_code = r < 4 ? "E-N" : "E-S";
        changedVillages.add(id);
      }
    }

    villages.forEach((v) => {
      v.irrigation_score = irrigationScore(v);
      v.nearest_apmc_id = nearestHub(v, hubs, "mandi");
      v.nearest_health_id = nearestHub(v, hubs, "health");
      v.nearest_school_id = nearestHub(v, hubs, "school");
      v.x_m = v.c * CELL_KM * 1000;
      v.y_m = v.r * CELL_KM * 1000;
    });

    const edges = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const u = idOf(c, r);
        const nbrs = [];
        if (c + 1 < COLS) nbrs.push(idOf(c + 1, r));
        if (r + 1 < ROWS) nbrs.push(idOf(c, r + 1));
        nbrs.forEach((v) => edges.push(makeEdge(villages[u], villages[v], bridgedRows, edgeFacts)));
      }
    }
    const edgesFinal = edges;

    return {
      scenario,
      variant: opts.variant || null,
      amount,
      villages,
      hubs,
      edges: edgesFinal,
      bridgedRows: [...bridgedRows],
      changedVillages,
      changedEdges,
      cols: COLS,
      rows: ROWS,
      riverCol: RIVER_COL,
      canalCells: scenario === "build_canal" ? CANAL_CELLS.slice() : [],
      migrateFrom: scenario === "migrate_city" ? MIGRATE_CITY_FROM.slice() : scenario === "migrate_near" ? [nearPair[0]] : [],
      migrateTo: scenario === "migrate_city" ? CITY_GROWTH.map(([id]) => id) : scenario === "migrate_near" ? [nearPair[1]] : [],
      closureEdges: scenario === "seasonal_closure" ? CLOSURE_EDGES.map(([a, b]) => (a < b ? `${a}:${b}` : `${b}:${a}`)) : [],
    };
  }

  function makeEdge(au, av, bridgedRows, edgeFacts) {
    const u = au.id;
    const v = av.id;
    const crossesRiver = Math.min(au.c, av.c) === RIVER_COL && Math.max(au.c, av.c) === RIVER_COL + 1;
    const hasBridge = crossesRiver && au.r === av.r && bridgedRows.has(au.r);
    const elevDiff = Math.abs(au.mean_elevation_m - av.mean_elevation_m);
    const midSlope = (au.slope_deg + av.slope_deg) / 2;
    const distKm = Math.hypot(au.c - av.c, au.r - av.r) * CELL_KM;
    let speed = au.has_nh || av.has_nh ? 42 : 28;
    if (midSlope >= 18) speed = 16;
    else if (midSlope >= 10) speed = Math.min(speed, 22);
    let travel = (distKm / Math.max(5, speed)) * 60 + (elevDiff / 250) * 6;
    if (crossesRiver && !hasBridge) travel += 45;
    const uUrban = au.level_2011 === "Town";
    const vUrban = av.level_2011 === "Town";
    const sameSub = au.subdistrict_code === av.subdistrict_code;
    const sharedApmc = !!au.nearest_apmc_id && au.nearest_apmc_id === av.nearest_apmc_id;
    const sharedHealth = !!au.nearest_health_id && au.nearest_health_id === av.nearest_health_id;
    const sharedSchool = !!au.nearest_school_id && au.nearest_school_id === av.nearest_school_id;
    const key = `${u}:${v}`;
    const attrs = {
      crosses_unbridged_river: crossesRiver && !hasBridge,
      crosses_wris_river_poly: crossesRiver && !hasBridge,
      has_highway_bridge: hasBridge,
      is_verified_ferry: false,
      crosses_protected_core: !!(au.in_protected_core || av.in_protected_core),
      crosses_high_pass: false,
      same_wris_subbasin: au.wris_subbasin_id === av.wris_subbasin_id,
      crosses_wris_basin: false,
      elev_diff_m: elevDiff,
      mid_slope_deg: midSlope,
      road_travel_minutes: travel,
      shared_rail_corridor: false,
      shared_nh_corridor: !!(au.has_nh && av.has_nh),
      same_gp: au.gp_code === av.gp_code,
      same_subdistrict: sameSub,
      same_district: au.district_code === av.district_code,
      shared_apmc_catchment: sharedApmc,
      shared_health_catchment: sharedHealth,
      shared_school_catchment: sharedSchool,
      hub_hinterland_link: uUrban !== vUrban && (sharedApmc || sharedHealth || sameSub),
      shared_esz_buffer: false,
      shared_coastal_crz: false,
      shared_mining_belt: false,
      level3_fact_types: edgeFacts.get(key) || [],
    };
    const gov = edgeGovernance(au, av, attrs);
    return { u, v, key, crossesRiver, hasBridge, attrs, gov };
  }

  /* ---------------- 3. Seat allocation & district band (Stage 1) ---------------- */
  function statePopulation(world) {
    return world.villages.reduce((a, v) => a + v.population, 0);
  }

  function allocateSeats(world, params) {
    const target = params.acTarget;
    const tol = params.districtDeviation ?? RULES.districtDeviation;
    const total = statePopulation(world);
    const K = Math.max(2, Math.round(total / target));
    const quota = total / K;
    const districtOf = new Map(world.villages.map((v) => [v.id, v.district_code]));
    const districts = [...new Set(world.villages.map((v) => v.district_code))].sort();
    const popOf = (d) => world.villages.reduce((a, v) => a + (districtOf.get(v.id) === d ? v.population : 0), 0);
    const exact = {};
    districts.forEach((d) => (exact[d] = popOf(d) / quota));

    // Choose seat split (two districts) needing the smallest whole-village transfer to fit the band.
    const [dA, dB] = districts;
    let best = null;
    for (let kA = 1; kA < K; kA++) {
      const kB = K - kA;
      const pA = popOf(dA);
      // need pA - t in [lo*kA, hi*kA] where t = population moved A->B
      const tMin = pA - (1 + tol) * quota * kA;
      const tMax = pA - (1 - tol) * quota * kA;
      const pB = total - pA;
      const tMin2 = (1 - tol) * quota * kB - pB;
      const tMax2 = (1 + tol) * quota * kB - pB;
      const lo = Math.max(tMin, tMin2);
      const hi = Math.min(tMax, tMax2);
      if (lo > hi) continue;
      const need = lo <= 0 && hi >= 0 ? 0 : lo > 0 ? lo : hi;
      const roundingPenalty = Math.abs(kA - exact[dA]);
      const score = Math.abs(need) + roundingPenalty * 1e-3;
      if (!best || score < best.score) best = { kA, kB, need, lo, hi, score };
    }
    const seats = { [dA]: best.kA, [dB]: best.kB };
    const transfers = [];
    if (best.need !== 0) {
      const giver = best.need > 0 ? dA : dB;
      const receiver = best.need > 0 ? dB : dA;
      const kG = seats[giver];
      const kR = seats[receiver];
      const pG = popOf(giver);
      const pR = popOf(receiver);
      // Like the CP-SAT deviation penalty: once a transfer is unavoidable, aim for the middle of the band.
      const aim = tol / 2;
      let lo = Math.max(pG - kG * quota * (1 + aim), kR * quota * (1 - aim) - pR);
      let hi = Math.min(pG - kG * quota * (1 - aim), kR * quota * (1 + aim) - pR);
      if (lo > hi) {
        lo = Math.abs(best.need);
        hi = Math.max(Math.abs(best.lo), Math.abs(best.hi));
      }
      lo = Math.max(0, lo);
      let moved = 0;
      const adj = adjacency(world);
      const bondTo = (id, d) =>
        (adj.get(id) || []).reduce((a, { v, e }) => a + (districtOf.get(v) === d ? e.gov.ac - e.gov.barrier : 0), 0);
      let guard = 0;
      while (moved < lo && guard++ < 40) {
        const giverNodes = world.villages.filter((v) => districtOf.get(v.id) === giver).map((v) => v.id);
        const cands = giverNodes.filter((id) => (adj.get(id) || []).some(({ v }) => districtOf.get(v) === receiver));
        let pick = null;
        for (const id of cands) {
          if (world.villages[id].level_2011 === "Town") continue;
          const rest = new Set(giverNodes.filter((x) => x !== id));
          if (!connectedSet(rest, adj)) continue;
          const pop = world.villages[id].population;
          const overshoot = Math.max(0, moved + pop - hi);
          const score = overshoot * 10 - (bondTo(id, receiver) - bondTo(id, giver)) * 1000 + id * 1e-6;
          if (!pick || score < pick.score) pick = { id, score };
        }
        if (!pick) break;
        districtOf.set(pick.id, receiver);
        moved += world.villages[pick.id].population;
        transfers.push({ id: pick.id, from: giver, to: receiver, population: world.villages[pick.id].population });
      }
    }
    const finalPop = {};
    districts.forEach((d) => (finalPop[d] = popOf(d)));
    return { total, K, quota, exact, seats, districtOf, transfers, finalPop, tol };
  }

  function adjacency(world) {
    const adj = new Map(world.villages.map((v) => [v.id, []]));
    world.edges.forEach((e) => {
      adj.get(e.u).push({ v: e.v, e });
      adj.get(e.v).push({ v: e.u, e });
    });
    return adj;
  }

  function connectedSet(nodeSet, adj) {
    if (nodeSet.size <= 1) return true;
    const start = nodeSet.values().next().value;
    const seen = new Set([start]);
    const q = [start];
    while (q.length) {
      const u = q.pop();
      for (const { v } of adj.get(u) || []) {
        if (nodeSet.has(v) && !seen.has(v)) {
          seen.add(v);
          q.push(v);
        }
      }
    }
    return seen.size === nodeSet.size;
  }

  /* ---------------- 4. AC partition inside each district (Stage 2) ---------------- */
  function evaluate(seats, world, edgesIn, quota, weights, tol, anchor, lambda) {
    const w = weights;
    const owner = new Map();
    seats.forEach((s, i) => s.forEach((a) => owner.set(a, i)));
    let popVar = 0;
    let maxDev = 0;
    let hubTravel = 0;
    let parityViolation = 0;
    const seatPops = [];
    seats.forEach((s) => {
      let p = 0;
      let cx = 0;
      let cy = 0;
      s.forEach((a) => {
        const v = world.villages[a];
        p += v.population;
        cx += v.x_m * v.population;
        cy += v.y_m * v.population;
      });
      seatPops.push(p);
      const dev = Math.abs(p - quota) / quota;
      maxDev = Math.max(maxDev, dev);
      popVar += dev * dev;
      parityViolation += Math.max(0, dev - tol);
      if (p > 0) {
        cx /= p;
        cy /= p;
        let m = 0;
        s.forEach((a) => {
          const v = world.villages[a];
          m += Math.hypot(v.x_m - cx, v.y_m - cy) * v.population;
        });
        hubTravel += m / (p * 1000) / 25.0;
      }
    });
    const gpOwners = new Map();
    const subOwners = new Map();
    owner.forEach((idx, a) => {
      const v = world.villages[a];
      if (!gpOwners.has(v.gp_code)) gpOwners.set(v.gp_code, new Set());
      gpOwners.get(v.gp_code).add(idx);
      if (!subOwners.has(v.subdistrict_code)) subOwners.set(v.subdistrict_code, new Set());
      subOwners.get(v.subdistrict_code).add(idx);
    });
    let gpSplits = 0;
    gpOwners.forEach((s) => (gpSplits += s.size > 1 ? s.size - 1 : 0));
    let subSplits = 0;
    subOwners.forEach((s) => (subSplits += s.size > 1 ? s.size - 1 : 0));
    let severed = 0;
    let barrierCut = 0;
    let cutCount = 0;
    edgesIn.forEach((e) => {
      if (owner.has(e.u) && owner.has(e.v) && owner.get(e.u) !== owner.get(e.v)) {
        severed += e.gov.ac;
        barrierCut += e.gov.barrier;
        cutCount++;
      }
    });
    const k = Math.max(1, seats.length);
    const norm = Math.max(1, edgesIn.length * 0.15);
    const terms = {
      population: w.population_variance * popVar,
      panchayat: w.gp_split_penalty * (gpSplits / k),
      taluka: w.subdistrict_split_penalty * (subSplits / k),
      bonds: w.severed_cohesion_weight * (severed / norm),
      barriers: -w.natural_barrier_cut_bonus * (barrierCut / norm),
      travel: w.hub_travel_time_weight * (hubTravel / k),
    };
    const J = Object.values(terms).reduce((a, b) => a + b, 0);
    let changed = 0;
    if (anchor) owner.forEach((idx, a) => (changed += anchor.get(a) !== idx ? 1 : 0));
    return {
      J,
      Jpen: J + 100000 * parityViolation + (anchor ? (lambda || 0) * changed : 0),
      changed,
      terms,
      gpSplits,
      subSplits,
      severed,
      barrierCut,
      cutCount,
      maxDev,
      seatPops,
      parityViolation,
    };
  }

  function seedPartition(nodes, k, adj, world, startIdx) {
    // Deterministic farthest-point seeds + bond-greedy region growing balanced by population.
    const nodeSet = new Set(nodes);
    const bfsDist = (src) => {
      const d = new Map([[src, 0]]);
      const q = [src];
      let qi = 0;
      while (qi < q.length) {
        const u = q[qi++];
        for (const { v } of adj.get(u)) {
          if (nodeSet.has(v) && !d.has(v)) {
            d.set(v, d.get(u) + 1);
            q.push(v);
          }
        }
      }
      return d;
    };
    const seeds = [nodes[startIdx % nodes.length]];
    const dists = [bfsDist(seeds[0])];
    while (seeds.length < k) {
      let best = null;
      let bestScore = -1;
      for (const n of nodes) {
        if (seeds.includes(n)) continue;
        const m = Math.min(...dists.map((d) => d.get(n) ?? 99));
        if (m > bestScore) {
          bestScore = m;
          best = n;
        }
      }
      seeds.push(best);
      dists.push(bfsDist(best));
    }
    const owner = new Map();
    const pops = new Array(k).fill(0);
    seeds.forEach((s, i) => {
      owner.set(s, i);
      pops[i] += world.villages[s].population;
    });
    let remaining = nodes.length - k;
    while (remaining > 0) {
      // smallest-population seat that still has a frontier grows by its strongest-bond neighbour
      const order = pops.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      let grown = false;
      for (const [, i] of order) {
        let best = null;
        owner.forEach((idx, a) => {
          if (idx !== i) return;
          for (const { v, e } of adj.get(a)) {
            if (!nodeSet.has(v) || owner.has(v)) continue;
            const s = e.gov.ac - 1.5 * e.gov.barrier;
            if (!best || s > best.s || (s === best.s && v < best.v)) best = { v, s };
          }
        });
        if (best) {
          owner.set(best.v, i);
          pops[i] += world.villages[best.v].population;
          remaining--;
          grown = true;
          break;
        }
      }
      if (!grown) break;
    }
    // Any isolated leftovers join an adjacent seat
    nodes.forEach((n) => {
      if (!owner.has(n)) {
        const nb = adj.get(n).find(({ v }) => owner.has(v));
        owner.set(n, nb ? owner.get(nb.v) : 0);
      }
    });
    const seats = Array.from({ length: k }, () => new Set());
    owner.forEach((i, a) => seats[i].add(a));
    return seats;
  }

  function localSearch(seats, world, edgesIn, adj, quota, weights, tol, anchor, lambda) {
    let cur = evaluate(seats, world, edgesIn, quota, weights, tol, anchor, lambda);
    let improved = true;
    let sweeps = 0;
    const gpMembers = new Map();
    world.villages.forEach((v) => {
      if (!gpMembers.has(v.gp_code)) gpMembers.set(v.gp_code, []);
      gpMembers.get(v.gp_code).push(v.id);
    });
    while (improved && sweeps++ < 60) {
      improved = false;
      const owner = new Map();
      seats.forEach((s, i) => s.forEach((a) => owner.set(a, i)));
      const ids = [...owner.keys()].sort((a, b) => a - b);
      // (a) single-village boundary moves, (b) whole-panchayat block moves
      const moveSets = [];
      ids.forEach((a) => moveSets.push([a]));
      gpMembers.forEach((mem) => {
        const inPlay = mem.filter((m) => owner.has(m));
        const byOwner = new Map();
        inPlay.forEach((m) => {
          const o = owner.get(m);
          if (!byOwner.has(o)) byOwner.set(o, []);
          byOwner.get(o).push(m);
        });
        byOwner.forEach((grp) => {
          if (grp.length > 1) moveSets.push(grp.slice().sort((x, y) => x - y));
        });
      });
      for (const grp of moveSets) {
        const from = owner.get(grp[0]);
        if (grp.some((g) => owner.get(g) !== from)) continue;
        const targets = new Set();
        grp.forEach((a) =>
          adj.get(a).forEach(({ v }) => {
            if (owner.has(v) && owner.get(v) !== from) targets.add(owner.get(v));
          })
        );
        if (!targets.size) continue;
        if (seats[from].size <= grp.length) continue;
        const rest = new Set([...seats[from]].filter((x) => !grp.includes(x)));
        if (!connectedSet(rest, adj)) continue;
        let bestMove = null;
        [...targets].sort((x, y) => x - y).forEach((t) => {
          grp.forEach((a) => {
            seats[from].delete(a);
            seats[t].add(a);
          });
          if (connectedSet(seats[t], adj)) {
            const ev = evaluate(seats, world, edgesIn, quota, weights, tol, anchor, lambda);
            if (ev.Jpen < cur.Jpen - 1e-9 && (!bestMove || ev.Jpen < bestMove.ev.Jpen)) bestMove = { t, ev };
          }
          grp.forEach((a) => {
            seats[t].delete(a);
            seats[from].add(a);
          });
        });
        if (bestMove) {
          grp.forEach((a) => {
            seats[from].delete(a);
            seats[bestMove.t].add(a);
            owner.set(a, bestMove.t);
          });
          cur = bestMove.ev;
          improved = true;
        }
      }
      if (!improved) {
        // (c) pairwise swaps across a shared boundary
        outer: for (const a of ids) {
          const s = owner.get(a);
          for (const { v: b } of adj.get(a)) {
            if (!owner.has(b)) continue;
            const t = owner.get(b);
            if (t === s) continue;
            for (const c of [...seats[t]].sort((x, y) => x - y)) {
              const touchesS = adj.get(c).some(({ v }) => v !== a && owner.get(v) === s);
              if (!touchesS) continue;
              seats[s].delete(a);
              seats[t].add(a);
              seats[t].delete(c);
              seats[s].add(c);
              const ok = connectedSet(seats[s], adj) && connectedSet(seats[t], adj);
              let ev = null;
              if (ok) ev = evaluate(seats, world, edgesIn, quota, weights, tol, anchor, lambda);
              if (ok && ev.Jpen < cur.Jpen - 1e-9) {
                owner.set(a, t);
                owner.set(c, s);
                cur = ev;
                improved = true;
                break outer;
              }
              seats[s].delete(c);
              seats[t].add(c);
              seats[t].delete(a);
              seats[s].add(a);
            }
          }
        }
      }
    }
    return { seats, ev: cur };
  }

  function cloneSeats(seats) {
    return seats.map((s) => new Set(s));
  }

  /** Feasible plan reachable from `warm` by moving one village (else swapping two), with the lowest J. */
  function smallestRepair(warm, world, edgesIn, adj, quota, weights, tol, anchor) {
    const seats = cloneSeats(warm);
    const owner = new Map();
    seats.forEach((s, i) => s.forEach((a) => owner.set(a, i)));
    const ids = [...owner.keys()].sort((a, b) => a - b);
    let best = null;
    const consider = () => {
      if (!seats.every((s) => s.size > 0 && connectedSet(s, adj))) return;
      const ev = evaluate(seats, world, edgesIn, quota, weights, tol, anchor, 0);
      if (ev.parityViolation > 0) return;
      if (!best || ev.J < best.ev.J) best = { seats: cloneSeats(seats), ev };
    };
    for (const a of ids) {
      const s = owner.get(a);
      const targets = new Set();
      adj.get(a).forEach(({ v }) => owner.has(v) && owner.get(v) !== s && targets.add(owner.get(v)));
      targets.forEach((t) => {
        seats[s].delete(a);
        seats[t].add(a);
        consider();
        seats[t].delete(a);
        seats[s].add(a);
      });
    }
    if (best) return best;
    for (const a of ids) {
      const s = owner.get(a);
      for (const { v: nb } of adj.get(a)) {
        if (!owner.has(nb) || owner.get(nb) === s) continue;
        const t = owner.get(nb);
        for (const b of [...seats[t]]) {
          if (b === a) continue;
          seats[s].delete(a);
          seats[t].add(a);
          seats[t].delete(b);
          seats[s].add(b);
          consider();
          seats[s].delete(b);
          seats[t].add(b);
          seats[t].delete(a);
          seats[s].add(a);
        }
      }
    }
    return best;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Deterministic simulated annealing over contiguous partitions of one district using an
   * incremental version of the same J_AC objective (plus optional "keep today's map" term).
   */
  function anneal(initSeats, world, edgesIn, adj, quota, weights, tol, opts) {
    const w = weights;
    const k = initSeats.length;
    const N = world.villages.length;
    const owner = new Int16Array(N).fill(-1);
    const nodes = [];
    initSeats.forEach((s, i) =>
      s.forEach((a) => {
        owner[a] = i;
        nodes.push(a);
      })
    );
    nodes.sort((a, b) => a - b);
    const V = world.villages;
    const members = Array.from({ length: k }, () => new Set());
    nodes.forEach((a) => members[owner[a]].add(a));
    const seatPop = new Float64Array(k);
    nodes.forEach((a) => (seatPop[owner[a]] += V[a].population));
    const codeIndex = (field) => {
      const m = new Map();
      nodes.forEach((a) => {
        if (!m.has(V[a][field])) m.set(V[a][field], m.size);
      });
      return m;
    };
    const gpIdx = codeIndex("gp_code");
    const subIdx = codeIndex("subdistrict_code");
    const gpOf = new Int16Array(N).fill(-1);
    const subOf = new Int16Array(N).fill(-1);
    nodes.forEach((a) => {
      gpOf[a] = gpIdx.get(V[a].gp_code);
      subOf[a] = subIdx.get(V[a].subdistrict_code);
    });
    const G = gpIdx.size;
    const S = subIdx.size;
    const gpCount = new Int32Array(G * k);
    const subCount = new Int32Array(S * k);
    const gpDistinct = new Int32Array(G);
    const subDistinct = new Int32Array(S);
    let gpSplits = 0;
    let subSplits = 0;
    const addCount = (cnt, distinct, g, s, delta) => {
      const before = cnt[g * k + s];
      cnt[g * k + s] = before + delta;
      if (before === 0 && delta > 0) {
        distinct[g]++;
        return distinct[g] > 1 ? 1 : 0;
      }
      if (before + delta === 0 && delta < 0) {
        distinct[g]--;
        return distinct[g] >= 1 ? -1 : 0;
      }
      return 0;
    };
    nodes.forEach((a) => {
      gpSplits += addCount(gpCount, gpDistinct, gpOf[a], owner[a], 1);
      subSplits += addCount(subCount, subDistinct, subOf[a], owner[a], 1);
    });
    const inc = new Map(nodes.map((a) => [a, []]));
    edgesIn.forEach((e) => {
      inc.get(e.u).push([e.v, e.gov.ac, e.gov.barrier]);
      inc.get(e.v).push([e.u, e.gov.ac, e.gov.barrier]);
    });
    let severed = 0;
    let barrierCut = 0;
    edgesIn.forEach((e) => {
      if (owner[e.u] !== owner[e.v]) {
        severed += e.gov.ac;
        barrierCut += e.gov.barrier;
      }
    });
    const anchor = opts.anchor || null;
    const lambda = anchor ? opts.lambda || 0 : 0;
    let changed = 0;
    if (anchor) nodes.forEach((a) => (changed += owner[a] !== anchor.get(a) ? 1 : 0));
    const travel = new Float64Array(k);
    const computeTravel = (i) => {
      let p = 0;
      let cx = 0;
      let cy = 0;
      members[i].forEach((a) => {
        p += V[a].population;
        cx += V[a].x_m * V[a].population;
        cy += V[a].y_m * V[a].population;
      });
      if (p <= 0) return 0;
      cx /= p;
      cy /= p;
      let m = 0;
      members[i].forEach((a) => (m += Math.hypot(V[a].x_m - cx, V[a].y_m - cy) * V[a].population));
      return m / (p * 1000) / 25.0;
    };
    for (let i = 0; i < k; i++) travel[i] = computeTravel(i);
    const norm = Math.max(1, edgesIn.length * 0.15);
    const softParity = opts.softParity || 400;
    const score = (parityWeight) => {
      let popVar = 0;
      let viol = 0;
      let tr = 0;
      for (let i = 0; i < k; i++) {
        const dev = Math.abs(seatPop[i] - quota) / quota;
        popVar += dev * dev;
        viol += Math.max(0, dev - tol);
        tr += travel[i];
      }
      const J =
        w.population_variance * popVar +
        w.gp_split_penalty * (gpSplits / k) +
        w.subdistrict_split_penalty * (subSplits / k) +
        w.severed_cohesion_weight * (severed / norm) -
        w.natural_barrier_cut_bonus * (barrierCut / norm) +
        w.hub_travel_time_weight * (tr / k);
      return { obj: J + parityWeight * viol + lambda * changed, viol };
    };
    const moveNode = (a, t) => {
      const s = owner[a];
      members[s].delete(a);
      members[t].add(a);
      seatPop[s] -= V[a].population;
      seatPop[t] += V[a].population;
      gpSplits += addCount(gpCount, gpDistinct, gpOf[a], s, -1);
      gpSplits += addCount(gpCount, gpDistinct, gpOf[a], t, 1);
      subSplits += addCount(subCount, subDistinct, subOf[a], s, -1);
      subSplits += addCount(subCount, subDistinct, subOf[a], t, 1);
      for (const [v, ac, bar] of inc.get(a)) {
        const ov = owner[v];
        const wasCut = ov !== s;
        const isCut = ov !== t;
        if (wasCut && !isCut) {
          severed -= ac;
          barrierCut -= bar;
        } else if (!wasCut && isCut) {
          severed += ac;
          barrierCut += bar;
        }
      }
      if (anchor) changed += (t !== anchor.get(a) ? 1 : 0) - (s !== anchor.get(a) ? 1 : 0);
      owner[a] = t;
    };
    const connectedAfter = (setNodes, excluded, extra) => {
      const pool = new Set();
      setNodes.forEach((x) => {
        if (!excluded || !excluded.has(x)) pool.add(x);
      });
      if (extra) extra.forEach((x) => pool.add(x));
      return connectedSet(pool, adj);
    };
    const gpMembersInSeat = (a) => nodes.filter((x) => gpOf[x] === gpOf[a] && owner[x] === owner[a]);

    const rng = mulberry32(opts.seed || 1);
    const iters = opts.iters || 12000;
    const T0 = opts.T0 ?? 1.5;
    const T1 = opts.T1 ?? 0.004;
    let cur = score(softParity).obj;
    let bestFeasible = null;
    const snap = () => {
      const sc = score(100000);
      if (sc.viol === 0 && (!bestFeasible || sc.obj < bestFeasible.obj - 1e-12)) bestFeasible = { obj: sc.obj, owner: owner.slice() };
    };
    snap();
    for (let it = 0; it < iters; it++) {
      const T = T0 * Math.pow(T1 / T0, it / iters);
      const a = nodes[Math.floor(rng() * nodes.length)];
      const s = owner[a];
      const cands = [];
      for (const { v } of adj.get(a)) {
        const ov = owner[v];
        if (ov >= 0 && ov !== s && !cands.includes(ov)) cands.push(ov);
      }
      if (!cands.length) continue;
      const t = cands[Math.floor(rng() * cands.length)];
      const roll = rng();
      if (roll < 0.2) {
        // Swap move: a goes s->t while a neighbouring b comes t->s (keeps populations balanced)
        const bs = [];
        members[t].forEach((b) => {
          if (b === a) return;
          for (const { v } of adj.get(b)) {
            if (owner[v] === s && v !== a) {
              bs.push(b);
              break;
            }
          }
        });
        if (!bs.length) continue;
        bs.sort((x, y) => x - y);
        const b = bs[Math.floor(rng() * bs.length)];
        const sAfter = new Set(members[s]);
        sAfter.delete(a);
        sAfter.add(b);
        const tAfter = new Set(members[t]);
        tAfter.delete(b);
        tAfter.add(a);
        if (!connectedSet(sAfter, adj) || !connectedSet(tAfter, adj)) continue;
        moveNode(a, t);
        moveNode(b, s);
        travel[s] = computeTravel(s);
        travel[t] = computeTravel(t);
        const nxtS = score(softParity).obj;
        const dS = nxtS - cur;
        if (dS <= 0 || rng() < Math.exp(-dS / Math.max(1e-9, T))) {
          cur = nxtS;
          if (dS < 0) snap();
        } else {
          moveNode(b, t);
          moveNode(a, s);
          travel[s] = computeTravel(s);
          travel[t] = computeTravel(t);
        }
        continue;
      }
      const block = roll < 0.4 ? gpMembersInSeat(a) : [a];
      if (members[s].size <= block.length) continue;
      const blockSet = new Set(block);
      if (!connectedAfter(members[s], blockSet, null)) continue;
      if (block.length > 1 && !connectedAfter(members[t], null, block)) continue;
      block.forEach((x) => moveNode(x, t));
      travel[s] = computeTravel(s);
      travel[t] = computeTravel(t);
      const nxt = score(softParity).obj;
      const d = nxt - cur;
      if (d <= 0 || rng() < Math.exp(-d / Math.max(1e-9, T))) {
        cur = nxt;
        if (d < 0) snap();
      } else {
        block.forEach((x) => moveNode(x, s));
        travel[s] = computeTravel(s);
        travel[t] = computeTravel(t);
      }
    }
    snap();
    const finalOwner = bestFeasible ? bestFeasible.owner : owner;
    const seats = Array.from({ length: k }, () => new Set());
    nodes.forEach((a) => seats[finalOwner[a]].add(a));
    return seats;
  }

  /**
   * Solve a full plan for a world.
   * params: { acTarget, maxDeviation, districtDeviation, weights, mode: "minimal"|"scratch", warmStart (previous plan) }
   */
  function solvePlan(world, params) {
    params = Object.assign(
      { acTarget: 27500, maxDeviation: RULES.maxDeviation, districtDeviation: RULES.districtDeviation, weights: RULES.acWeights, mode: "minimal" },
      params || {}
    );
    const alloc = allocateSeats(world, params);
    const adj = adjacency(world);
    const districts = Object.keys(alloc.seats).sort();
    const allSeats = [];
    const perDistrict = {};
    districts.forEach((d) => {
      const nodes = world.villages.filter((v) => alloc.districtOf.get(v.id) === d).map((v) => v.id).sort((a, b) => a - b);
      const nodeSet = new Set(nodes);
      const k = alloc.seats[d];
      const edgesIn = world.edges.filter((e) => nodeSet.has(e.u) && nodeSet.has(e.v));
      const starts = [];
      let warmUsed = false;
      let anchor = null;
      if (params.warmStart && params.mode !== "scratch") {
        const warm = params.warmStart.seats
          .filter((s) => s.district === d)
          .map((s) => new Set(s.villages.filter((x) => nodeSet.has(x))))
          .filter((s) => s.size > 0);
        const covered = new Set();
        warm.forEach((s) => s.forEach((x) => covered.add(x)));
        // Villages that joined this district (Stage-1 transfer) attach to the neighbouring seat they bond with most.
        for (let pass = 0; pass < 6 && covered.size < nodes.length; pass++) {
          nodes.forEach((x) => {
            if (covered.has(x)) return;
            let bestSeat = -1;
            let bestBond = -Infinity;
            adj.get(x).forEach(({ v, e }) => {
              warm.forEach((s, i) => {
                if (s.has(v) && e.gov.ac - e.gov.barrier > bestBond) {
                  bestBond = e.gov.ac - e.gov.barrier;
                  bestSeat = i;
                }
              });
            });
            if (bestSeat >= 0) {
              warm[bestSeat].add(x);
              covered.add(x);
            }
          });
        }
        if (warm.length === k && covered.size === nodes.length && warm.every((s) => connectedSet(s, adj))) {
          starts.push(warm);
          warmUsed = true;
          anchor = new Map();
          warm.forEach((s, i) => s.forEach((a) => anchor.set(a, i)));
        }
      }
      const lambda = params.mode === "repair" ? 50 : params.mode === "minimal" ? params.lambda ?? 0.6 : 0;
      const dSeed = d.charCodeAt(0) * 131;
      const freshStarts = () => {
        const out = [];
        for (let s = 0; s < (params.starts || 6); s++)
          out.push(seedPartition(nodes, k, adj, world, Math.floor((s * nodes.length) / (params.starts || 6))));
        return out;
      };
      // "repair" keeps today's map unless a hard rule forces a change; "full" searches fresh layouts too.
      if (!warmUsed || params.mode === "full") freshStarts().forEach((st) => starts.push(st));
      let best = null;
      const runStarts = (list, anc) =>
        list.forEach((st, si) => {
          const annealed = anneal(cloneSeats(st), world, edgesIn, adj, alloc.quota, params.weights, params.maxDeviation, {
            anchor: lambda > 0 ? anc : null,
            lambda,
            seed: 1009 + si * 7919 + dSeed,
            iters: params.iters || 12000,
            T0: lambda >= 50 ? 0.6 : 1.5,
          });
          const res = localSearch(annealed, world, edgesIn, adj, alloc.quota, params.weights, params.maxDeviation, lambda > 0 ? anc : null, lambda);
          if (!best || res.ev.Jpen < best.ev.Jpen - 1e-9) best = res;
        });
      runStarts(starts, anchor);
      if (params.mode === "repair" && warmUsed && best && (best.ev.changed > 1 || best.ev.parityViolation > 0)) {
        // Exhaustive check of the smallest possible repairs (one village, then one swap) from today's map.
        const quick = smallestRepair(starts[0], world, edgesIn, adj, alloc.quota, params.weights, params.maxDeviation, anchor);
        if (
          quick &&
          (best.ev.parityViolation > 0 || quick.ev.changed < best.ev.changed || (quick.ev.changed === best.ev.changed && quick.ev.J < best.ev.J))
        )
          best = quick;
      }
      if (warmUsed && best.ev.parityViolation > 0) {
        // Today's map cannot be repaired by small moves: fall back to a fresh search for this district.
        warmUsed = false;
        best = null;
        runStarts(freshStarts(), null);
      }
      perDistrict[d] = { k, edgesIn, ev: best.ev, warmUsed, nodes };
      best.seats
        .map((s) => [...s].sort((a, b) => a - b))
        .sort((a, b) => a[0] - b[0])
        .forEach((vs) => allSeats.push({ district: d, villages: vs }));
    });
    const owner = new Map();
    allSeats.forEach((s, i) => {
      s.index = i;
      s.label = `AC ${i + 1}`;
      s.population = s.villages.reduce((a, id) => a + world.villages[id].population, 0);
      s.deviation = (s.population - alloc.quota) / alloc.quota;
      s.villages.forEach((id) => owner.set(id, i));
    });
    // Whole-state evaluation (all edges inside districts; district lines are hard walls)
    const insideEdges = world.edges.filter((e) => alloc.districtOf.get(e.u) === alloc.districtOf.get(e.v));
    const ev = evaluate(
      allSeats.map((s) => new Set(s.villages)),
      world,
      insideEdges,
      alloc.quota,
      params.weights,
      params.maxDeviation
    );
    const cutEdges = world.edges.filter((e) => owner.get(e.u) !== owner.get(e.v)).map((e) => e.key);
    const plan = { world, params, alloc, seats: allSeats, owner, ev, cutEdges, perDistrict };
    plan.closest = closestAlternative(plan, adj);
    return plan;
  }

  /** The cheapest single-village change still allowed by the hard rules: how "close" the map was to moving. */
  function closestAlternative(plan, adj) {
    const { world, alloc, params } = plan;
    let best = null;
    Object.keys(plan.perDistrict).forEach((d) => {
      const pd = plan.perDistrict[d];
      const seats = plan.seats.filter((s) => s.district === d).map((s) => new Set(s.villages));
      const idxs = plan.seats.filter((s) => s.district === d).map((s) => s.index);
      const base = evaluate(seats, world, pd.edgesIn, alloc.quota, params.weights, params.maxDeviation);
      seats.forEach((s, si) => {
        [...s].sort((a, b) => a - b).forEach((a) => {
          if (s.size <= 1) return;
          const targets = new Set();
          adj.get(a).forEach(({ v }) => {
            seats.forEach((t, ti) => {
              if (ti !== si && t.has(v)) targets.add(ti);
            });
          });
          if (!targets.size) return;
          const rest = new Set([...s].filter((x) => x !== a));
          if (!connectedSet(rest, adj)) return;
          targets.forEach((ti) => {
            s.delete(a);
            seats[ti].add(a);
            const ev = evaluate(seats, world, pd.edgesIn, alloc.quota, params.weights, params.maxDeviation);
            if (ev.parityViolation === 0) {
              const dJ = ev.J - base.J;
              if (!best || dJ < best.dJ) best = { village: a, from: idxs[si], to: idxs[ti], dJ };
            }
            seats[ti].delete(a);
            s.add(a);
          });
        });
      });
    });
    return best;
  }

  /** Baseline = fresh search, then re-solved against itself until stable (so later diffs are caused only by the scenario). */
  function solveBaseline(world, params) {
    params = params || {};
    const isDefault =
      (params.acTarget ?? 27500) === 27500 &&
      (params.maxDeviation ?? RULES.maxDeviation) === RULES.maxDeviation &&
      (!params.weights || Object.keys(RULES.acWeights).every((k) => params.weights[k] === RULES.acWeights[k]));
    if (isDefault && world.scenario === "baseline" && !params.noHint) {
      // Pre-computed (and re-verified below) baseline so the page opens instantly on slow phones.
      const groups = new Map();
      BASELINE_HINT.forEach((seat, id) => {
        if (!groups.has(seat)) groups.set(seat, []);
        groups.get(seat).push(id);
      });
      const hint = { seats: [...groups.values()].map((vs) => ({ district: world.villages[vs[0]].district_code, villages: vs })) };
      const plan = solvePlan(world, Object.assign({}, params, { mode: "repair", warmStart: hint }));
      const same = plan.seats.every((s) => {
        const g = groups.get(BASELINE_HINT[s.villages[0]]);
        return g.length === s.villages.length && s.villages.every((x) => BASELINE_HINT[x] === BASELINE_HINT[s.villages[0]]);
      });
      if (same) return plan;
    }
    let plan = solvePlan(world, Object.assign({}, params, { mode: "scratch", warmStart: null }));
    for (let round = 0; round < 3; round++) {
      const again = solvePlan(world, Object.assign({}, params, { mode: "full", warmStart: plan }));
      const d = diffPlans(plan, again);
      plan = again;
      if (!d.moved.length) break;
    }
    return plan;
  }

  /** Score an arbitrary seat assignment (array of village-id arrays) on a world under the rulebook objective. */
  function scorePlan(world, seatArrays, params) {
    params = Object.assign({ acTarget: 27500, maxDeviation: RULES.maxDeviation, weights: RULES.acWeights }, params || {});
    const alloc = allocateSeats(world, params);
    const insideEdges = world.edges.filter((e) => alloc.districtOf.get(e.u) === alloc.districtOf.get(e.v));
    const ev = evaluate(seatArrays.map((s) => new Set(s)), world, insideEdges, alloc.quota, params.weights, params.maxDeviation);
    return { quota: alloc.quota, alloc, ev };
  }

  /** Match scenario seats to baseline seats by maximum overlap so colours stay stable. */
  function matchSeats(basePlan, newPlan) {
    const map = new Map();
    const used = new Set();
    const pairs = [];
    newPlan.seats.forEach((ns, i) => {
      basePlan.seats.forEach((bs, j) => {
        const bset = new Set(bs.villages);
        const ov = ns.villages.filter((x) => bset.has(x)).length;
        if (ov > 0) pairs.push([ov, i, j]);
      });
    });
    pairs.sort((a, b) => b[0] - a[0] || a[1] - b[1] || a[2] - b[2]);
    const assignedNew = new Set();
    pairs.forEach(([, i, j]) => {
      if (assignedNew.has(i) || used.has(j)) return;
      map.set(i, j);
      assignedNew.add(i);
      used.add(j);
    });
    let next = basePlan.seats.length;
    newPlan.seats.forEach((_, i) => {
      if (!map.has(i)) map.set(i, next++);
    });
    return map;
  }

  function diffPlans(basePlan, newPlan) {
    const m = matchSeats(basePlan, newPlan);
    const moved = [];
    newPlan.world.villages.forEach((v) => {
      const newSeat = m.get(newPlan.owner.get(v.id));
      const oldSeat = basePlan.owner.get(v.id);
      if (newSeat !== oldSeat) moved.push(v.id);
    });
    const districtChanges = [];
    newPlan.world.villages.forEach((v) => {
      const a = basePlan.alloc.districtOf.get(v.id);
      const b = newPlan.alloc.districtOf.get(v.id);
      if (a !== b) districtChanges.push({ id: v.id, from: a, to: b });
    });
    return { seatMap: m, moved, districtChanges };
  }

  /* ---------------- 5. Organic Cadastral & Terrain Geometry (Pure Presentation) ---------------- */

  function buildGeometry(world) {
    const W = 600;
    const H = 480;
    const padX = 14;
    const padY = 14;
    const cw = (W - padX * 2) / COLS;
    const ch = (H - padY * 2) / ROWS;
    const riverSeam = (world && typeof world.riverCol === "number" ? world.riverCol : RIVER_COL) + 1;

    function riverOffset(ry) {
      return 18 * Math.sin(ry * 0.92 + 0.35) - 7 * Math.cos(ry * 1.7 + 0.2);
    }

    // Perturbed corner lattice (COLS+1) x (ROWS+1) with guaranteed non-crossing topology
    const corners = [];
    for (let ry = 0; ry <= ROWS; ry++) {
      const row = [];
      for (let cx = 0; cx <= COLS; cx++) {
        let x = padX + cx * cw;
        let y = padY + ry * ch;
        const onOuterX = cx === 0 || cx === COLS;
        const onOuterY = ry === 0 || ry === ROWS;

        // Sympathetic S-bend meander around river seam so river follows true village boundaries
        const dRiver = Math.abs(cx - riverSeam);
        if (!onOuterX) {
          if (dRiver === 0) x += riverOffset(ry);
          else if (dRiver === 1) x += riverOffset(ry) * 0.52;
          else if (dRiver === 2) x += riverOffset(ry) * 0.22;
        }

        // Smooth deterministic cadastral irregularity
        const h1 = hash01(cx * 37 + ry * 97, 41) - 0.5;
        const h2 = hash01(cx * 73 + ry * 53, 89) - 0.5;
        if (!onOuterX) {
          x += h1 * cw * 0.26 + Math.sin(ry * 1.15 + cx * 0.7) * 3.8;
        } else {
          // Gentle organic state perimeter curve
          x += (cx === 0 ? 1 : -1) * (4 + Math.sin(ry * 1.05 + (cx === 0 ? 0.3 : 1.7)) * 4.5);
        }
        if (!onOuterY) {
          y += h2 * ch * 0.28 + Math.cos(cx * 0.85 + ry * 0.9) * 3.8;
        } else {
          y += (ry === 0 ? 1 : -1) * (4 + Math.cos(cx * 0.8 + (ry === 0 ? 0.4 : 2.1)) * 4.2);
        }
        row.push([Number(x.toFixed(1)), Number(y.toFixed(1))]);
      }
      corners.push(row);
    }

    // Shared 4-segment organic edge polyline between adjacent lattice corners (zero gaps/overlaps)
    const segCache = new Map();
    function sharedEdge(c1, r1, c2, r2, isRiver) {
      const fwd = c1 < c2 || (c1 === c2 && r1 < r2);
      const aC = fwd ? c1 : c2;
      const aR = fwd ? r1 : r2;
      const bC = fwd ? c2 : c1;
      const bR = fwd ? r2 : r1;
      const key = `${aC},${aR}-${bC},${bR}`;
      let pts = segCache.get(key);
      if (!pts) {
        const p0 = corners[aR][aC];
        const p1 = corners[bR][bC];
        const dx = p1[0] - p0[0];
        const dy = p1[1] - p0[1];
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const seed = aC * 131 + aR * 313 + bC * 17 + bR * 59;
        const amp = isRiver ? 5.2 : 3.2;
        const w1 = (hash01(seed, 3) - 0.5) * 2 * amp;
        const w2 = (hash01(seed, 7) - 0.5) * 2 * amp;
        const w3 = (hash01(seed, 11) - 0.5) * 2 * amp;
        pts = [
          p0,
          [Number((p0[0] + dx * 0.25 + nx * w1).toFixed(1)), Number((p0[1] + dy * 0.25 + ny * w1).toFixed(1))],
          [Number((p0[0] + dx * 0.50 + nx * w2).toFixed(1)), Number((p0[1] + dy * 0.50 + ny * w2).toFixed(1))],
          [Number((p0[0] + dx * 0.75 + nx * w3).toFixed(1)), Number((p0[1] + dy * 0.75 + ny * w3).toFixed(1))],
          p1,
        ];
        segCache.set(key, pts);
      }
      return fwd ? pts : pts.slice().reverse();
    }

    const cells = new Array(COLS * ROWS);
    const sharedBorders = new Map(); // "u:v" -> polyline [[x,y], ...]

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const id = idOf(c, r);
        const top = sharedEdge(c, r, c + 1, r, false);
        const right = sharedEdge(c + 1, r, c + 1, r + 1, c + 1 === riverSeam);
        const bottom = sharedEdge(c + 1, r + 1, c, r + 1, false);
        const left = sharedEdge(c, r + 1, c, r, c === riverSeam);

        const ring = [
          ...top.slice(0, -1),
          ...right.slice(0, -1),
          ...bottom.slice(0, -1),
          ...left.slice(0, -1),
        ];

        // Area-weighted centroid for labels, hubs & desire lines
        let sx = 0;
        let sy = 0;
        for (let i = 0; i < ring.length; i++) {
          sx += ring[i][0];
          sy += ring[i][1];
        }
        const cx = Number((sx / ring.length).toFixed(1));
        const cy = Number((sy / ring.length).toFixed(1));
        const path = "M" + ring.map((p) => `${p[0]},${p[1]}`).join(" L") + " Z";
        cells[id] = { id, c, r, ring, path, cx, cy };

        if (c + 1 < COLS) {
          const v = idOf(c + 1, r);
          const k = id < v ? `${id}:${v}` : `${v}:${id}`;
          sharedBorders.set(k, right);
        }
        if (r + 1 < ROWS) {
          const v = idOf(c, r + 1);
          const k = id < v ? `${id}:${v}` : `${v}:${id}`;
          sharedBorders.set(k, bottom.slice().reverse());
        }
      }
    }

    // Continuous meandering river path along the exact village seam (col riverSeam-1 | riverSeam)
    const riverPts = [];
    for (let r = 0; r < ROWS; r++) {
      const seg = sharedEdge(riverSeam, r, riverSeam, r + 1, true);
      if (r === 0) riverPts.push(...seg);
      else riverPts.push(...seg.slice(1));
    }

    // Foothill tributary stream flowing NE from SW hills (r=7,c=1) down into the main river around row 5
    const tribStart = cells[idOf(1, 7)];
    const tribMid1 = cells[idOf(3, 6)];
    const tribMid2 = cells[idOf(5, 5)];
    const tribJoin = sharedEdge(riverSeam, 5, riverSeam, 6, true)[2];
    const tributaryPts = [
      [tribStart.cx - 8, tribStart.cy + 10],
      [tribMid1.cx - 4, tribMid1.cy + 6],
      [tribMid2.cx, tribMid2.cy + 4],
      tribJoin,
    ];

    // Smooth curved National Highway threading row 3 villages & crossing bridge at row 3
    const nhPts = [];
    for (let c = 0; c < COLS; c++) {
      const cell = cells[idOf(c, 3)];
      const dy = Math.sin(c * 0.72 + 0.3) * 6;
      nhPts.push([cell.cx, Number((cell.cy + dy).toFixed(1))]);
    }
    nhPts.unshift([padX, nhPts[0][1] - 4]);
    nhPts.push([W - padX, nhPts[nhPts.length - 1][1] + 5]);

    // Regional roads connecting Pashchim Town (2,2) & Purva Town (7,2) to NH and hinterlands
    const westTown = cells[idOf(2, 2)];
    const eastTown = cells[idOf(7, 2)];
    const localRoads = [
      [
        [cells[idOf(1, 0)].cx, cells[idOf(1, 0)].cy],
        [westTown.cx, westTown.cy],
        [cells[idOf(2, 3)].cx, cells[idOf(2, 3)].cy],
        [cells[idOf(3, 5)].cx, cells[idOf(3, 5)].cy],
        [cells[idOf(3, 7)].cx, cells[idOf(3, 7)].cy],
      ],
      [
        [cells[idOf(6, 0)].cx, cells[idOf(6, 0)].cy],
        [eastTown.cx, eastTown.cy],
        [cells[idOf(7, 3)].cx, cells[idOf(7, 3)].cy],
        [cells[idOf(6, 5)].cx, cells[idOf(6, 5)].cy],
        [cells[idOf(6, 7)].cx, cells[idOf(6, 7)].cy],
      ],
    ];

    // Topographic elevation contour rings over the SW hills (c <= 3, r >= 6)
    const hillPeak = cells[idOf(1, 7)];
    const hillContours = [
      { elev: 450, rx: 146, ry: 82, cx: hillPeak.cx + 38, cy: hillPeak.cy - 14, rot: -10 },
      { elev: 600, rx: 108, ry: 60, cx: hillPeak.cx + 22, cy: hillPeak.cy - 8, rot: -12 },
      { elev: 750, rx: 72, ry: 40, cx: hillPeak.cx + 8, cy: hillPeak.cy - 2, rot: -14 },
      { elev: 900, rx: 38, ry: 22, cx: hillPeak.cx - 4, cy: hillPeak.cy + 4, rot: -16 },
    ];

    // Helper: smooth SVG path through points via quadratic midpoint spline
    function smoothPath(pts) {
      if (!pts || pts.length < 2) return "";
      let d = `M${pts[0][0]},${pts[0][1]}`;
      if (pts.length === 2) return d + ` L${pts[1][0]},${pts[1][1]}`;
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = ((pts[i][0] + pts[i + 1][0]) / 2).toFixed(1);
        const my = ((pts[i][1] + pts[i + 1][1]) / 2).toFixed(1);
        d += ` Q${pts[i][0]},${pts[i][1]} ${mx},${my}`;
      }
      const last = pts[pts.length - 1];
      return d + ` L${last[0]},${last[1]}`;
    }

    function bridgeAtRow(r) {
      const seg = sharedEdge(riverSeam, r, riverSeam, r + 1, true);
      const mid = seg[2];
      const dx = seg[3][0] - seg[1][0];
      const dy = seg[3][1] - seg[1][1];
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI - 90;
      return { x: mid[0], y: mid[1], angle: Number(angle.toFixed(1)) };
    }

    return {
      width: W,
      height: H,
      cells,
      sharedBorders,
      riverPts,
      riverPath: smoothPath(riverPts),
      tributaryPath: smoothPath(tributaryPts),
      nhPath: smoothPath(nhPts),
      localRoadPaths: localRoads.map(smoothPath),
      hillContours,
      smoothPath,
      bridgeAtRow,
    };
  }

  const API = {
    RULES,
    SCENARIOS,
    DOMINANT_LABELS,
    COLS,
    ROWS,
    CELL_KM,
    edgeGovernance,
    buildWorld,
    buildGeometry,
    allocateSeats,
    solvePlan,
    solveBaseline,
    scorePlan,
    diffPlans,
    statePopulation,
    idOf,
    colOf,
    rowOf,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.WhatIfEngine = API;
})(typeof window !== "undefined" ? window : this);
