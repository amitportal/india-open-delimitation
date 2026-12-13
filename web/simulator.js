/* India Open Delimitation — Live In-Browser Deterministic 4-Stage Factor Simulator
 * Runs directly on web/data/<state>/sim_graph.json (< 600ms) on Vercel & offline browsers:
 *   Stage 0: Re-evaluates 4-metric physical ESRE thresholds (density, travel, barrier, domination)
 *   Stage 1: Re-allocates integer AC entitlements across districts under user's AC Target & PC Ratio
 *   Stage 2: Runs Morton-ordered weighted Kruskal spanning-tree recursive partitioning + multi-way
 *            boundary swap optimization driven directly by user's factor sliders (Parity, Admin, Barrier, 7th-Sched)
 *   Stage 3: Groups simulated ACs into contiguous nested Parliamentary Constituencies (PCs)
 *   Stage 4: Computes frozen assignment digest, then unlocks quarantined SC/ST totals for ST,
 *            dispersed SC, and cycle-rotated Women's reservations (Cycle 1/2/3).
 */
(function (global) {
  "use strict";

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

  function hashHex(str) {
    let h1 = 0xdeadbeef ^ str.length;
    let h2 = 0x41c6ce57 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    const p1 = (h1 >>> 0).toString(16).padStart(8, "0");
    const p2 = (h2 >>> 0).toString(16).padStart(8, "0");
    const p3 = ((h1 ^ h2) >>> 0).toString(16).padStart(8, "0");
    const p4 = (Math.imul(h1, 31) >>> 0).toString(16).padStart(8, "0");
    return `${p1}${p2}${p3}${p4}`;
  }

  function isConnected(nodeSet, adj) {
    if (nodeSet.size <= 1) return true;
    const iter = nodeSet.values();
    const start = iter.next().value;
    const seen = new Set([start]);
    const queue = [start];
    let qi = 0;
    while (qi < queue.length) {
      const u = queue[qi++];
      const nbrs = adj[u] || [];
      for (let i = 0; i < nbrs.length; i++) {
        const v = nbrs[i];
        if (nodeSet.has(v) && !seen.has(v)) {
          seen.add(v);
          queue.push(v);
        }
      }
    }
    return seen.size === nodeSet.size;
  }

  function splitWeightedTree(nodesArr, adjMap, edgeInfo, popArr, mortonArr, k, loPop, hiPop, params, rng, maxTrials) {
    const nodeSet = new Set(nodesArr);
    const n = nodesArr.length;
    if (k <= 1 || n < k) return [nodesArr];

    // Collect induced edges sorted canonically by Morton
    const subEdges = [];
    for (let i = 0; i < n; i++) {
      const u = nodesArr[i];
      const nbrs = adjMap[u] || [];
      for (let j = 0; j < nbrs.length; j++) {
        const v = nbrs[j];
        if (v > u && nodeSet.has(v)) {
          const key = `${u}:${v}`;
          subEdges.push([u, v, edgeInfo.get(key)]);
        }
      }
    }
    subEdges.sort((a, b) => {
      const ma = Math.min(mortonArr[a[0]], mortonArr[a[1]]);
      const mb = Math.min(mortonArr[b[0]], mortonArr[b[1]]);
      return ma - mb || a[0] - b[0] || a[1] - b[1];
    });

    const totalPop = nodesArr.reduce((acc, u) => acc + popArr[u], 0);
    const targetMean = totalPop / k;

    const wBar = params.wBarrier / 20.0;
    const wCoh = params.wCohesion / 15.0;
    const wAdm = params.wAdmin / 25.0;

    let bestFallback = null;

    for (let trial = 0; trial < maxTrials; trial++) {
      const noiseScale = trial < 10 ? 0.35 : trial < 28 ? 1.25 : 4.0;
      const weighted = subEdges.map(([u, v, ed]) => {
        const bar = ed ? ed.barrier : 0;
        const coh = ed ? (params.isPc ? ed.cohPc : ed.cohAc) : 1;
        const sameD = ed ? ed.sameDist : 0;
        const sameS = ed ? ed.sameSub : 0;
        // Smaller weight -> stays INSIDE spanning tree (less likely to be cut)
        const base = trial >= 35
          ? 0
          : (1.6 * wBar * bar) - (0.35 * wCoh * Math.min(coh, 6.0)) - (1.1 * wAdm * sameD) - (0.55 * wAdm * sameS);
        return [base + rng() * noiseScale, u, v];
      });
      weighted.sort((a, b) => a[0] - b[0]);

      // Kruskal MST
      const parentUf = new Map();
      for (let i = 0; i < n; i++) parentUf.set(nodesArr[i], nodesArr[i]);
      const find = (x) => {
        let r = x;
        while (parentUf.get(r) !== r) r = parentUf.get(r);
        let c = x;
        while (parentUf.get(c) !== r) {
          const nxt = parentUf.get(c);
          parentUf.set(c, r);
          c = nxt;
        }
        return r;
      };

      const treeAdj = new Map();
      for (let i = 0; i < n; i++) treeAdj.set(nodesArr[i], []);
      let added = 0;
      for (let i = 0; i < weighted.length && added < n - 1; i++) {
        const u = weighted[i][1];
        const v = weighted[i][2];
        const ru = find(u);
        const rv = find(v);
        if (ru !== rv) {
          parentUf.set(ru, rv);
          treeAdj.get(u).push(v);
          treeAdj.get(v).push(u);
          added++;
        }
      }
      if (added < n - 1) return null;

      // Iterative DFS post-order subtree sums & counts
      const root = nodesArr[trial % n];
      const parent = new Map([[root, -1]]);
      const order = [];
      const stack = [root];
      while (stack.length) {
        const u = stack.pop();
        order.push(u);
        const nbrs = treeAdj.get(u);
        for (let i = 0; i < nbrs.length; i++) {
          const v = nbrs[i];
          if (v !== parent.get(u)) {
            parent.set(v, u);
            stack.push(v);
          }
        }
      }
      const subPop = new Map();
      const subCnt = new Map();
      for (let i = order.length - 1; i >= 0; i--) {
        const u = order[i];
        const sp = (subPop.get(u) || 0) + popArr[u];
        const sc = (subCnt.get(u) || 0) + 1;
        subPop.set(u, sp);
        subCnt.set(u, sc);
        const p = parent.get(u);
        if (p !== -1) {
          subPop.set(p, (subPop.get(p) || 0) + sp);
          subCnt.set(p, (subCnt.get(p) || 0) + sc);
        }
      }

      let bestValid = null;
      for (let i = 1; i < order.length; i++) {
        const u = order[i];
        const sp = subPop.get(u);
        const sc = subCnt.get(u);
        const remPop = totalPop - sp;
        const remCnt = n - sc;
        const mEst = Math.max(1, Math.min(k - 1, Math.round(sp / targetMean)));
        for (let dm = -1; dm <= 1; dm++) {
          const m = mEst + dm;
          if (m < 1 || m >= k) continue;
          if (sc < m || remCnt < k - m) continue;
          const okA = sp >= m * loPop && sp <= m * hiPop;
          const okB = remPop >= (k - m) * loPop && remPop <= (k - m) * hiPop;
          const err = Math.abs(sp - m * targetMean) / (m * targetMean) + Math.abs(remPop - (k - m) * targetMean) / ((k - m) * targetMean);
          const score = err + Math.abs(m - k / 2) * 0.025;
          if (okA && okB) {
            if (!bestValid || score < bestValid[0]) bestValid = [score, u, m];
          } else {
            const viol =
              Math.max(0, m * loPop - sp) +
              Math.max(0, sp - m * hiPop) +
              Math.max(0, (k - m) * loPop - remPop) +
              Math.max(0, remPop - (k - m) * hiPop);
            if (!bestFallback || viol < bestFallback[0]) {
              bestFallback = [viol, u, m, treeAdj, parent];
            }
          }
        }
      }

      if (bestValid) {
        const [, uCut, mCut] = bestValid;
        const partA = collectSubtree(treeAdj, uCut, parent.get(uCut));
        const setA = new Set(partA);
        const partB = nodesArr.filter((x) => !setA.has(x));
        return [partA, mCut, partB, k - mCut];
      }
    }

    if (bestFallback) {
      const [, uCut, mCut, treeAdj, parent] = bestFallback;
      const partA = collectSubtree(treeAdj, uCut, parent.get(uCut));
      const setA = new Set(partA);
      const partB = nodesArr.filter((x) => !setA.has(x));
      return [partA, mCut, partB, k - mCut];
    }
    return null;
  }

  function collectSubtree(treeAdj, cutNode, parentNode) {
    const out = [cutNode];
    const seen = new Set([cutNode]);
    let qi = 0;
    while (qi < out.length) {
      const u = out[qi++];
      const nbrs = treeAdj.get(u) || [];
      for (let i = 0; i < nbrs.length; i++) {
        const v = nbrs[i];
        if (v !== parentNode && !seen.has(v)) {
          seen.add(v);
          out.push(v);
        }
      }
    }
    return out;
  }

  function recursivePartition(nodesArr, adjMap, edgeInfo, popArr, mortonArr, k, loPop, hiPop, params, rng) {
    if (k <= 1 || nodesArr.length <= 1) return [nodesArr];
    const res = splitWeightedTree(nodesArr, adjMap, edgeInfo, popArr, mortonArr, k, loPop, hiPop, params, rng, 42);
    if (!res) return [nodesArr];
    const [partA, mA, partB, mB] = res;
    const left = recursivePartition(partA, adjMap, edgeInfo, popArr, mortonArr, mA, loPop, hiPop, params, rng);
    const right = recursivePartition(partB, adjMap, edgeInfo, popArr, mortonArr, mB, loPop, hiPop, params, rng);
    return left.concat(right);
  }

  function refineSeats(seatArrays, adjMap, edgeInfo, popArr, mortonArr, targetPop, loPop, hiPop, params) {
    const k = seatArrays.length;
    if (k <= 1) return seatArrays;
    const seats = seatArrays.map((arr) => new Set(arr));
    const owner = new Map();
    const spop = new Array(k).fill(0);
    for (let i = 0; i < k; i++) {
      for (const u of seats[i]) {
        owner.set(u, i);
        spop[i] += popArr[u];
      }
    }

    const wPop = params.wPop / 40.0;
    const wAdm = params.wAdmin / 25.0;
    const wBar = params.wBarrier / 20.0;
    const wCoh = params.wCohesion / 15.0;

    const violOf = (p) => Math.max(0, loPop - p) + Math.max(0, p - hiPop);

    const allNodes = Array.from(owner.keys()).sort((a, b) => mortonArr[a] - mortonArr[b]);

    for (let round = 0; round < 10; round++) {
      let movedAny = false;
      for (let ni = 0; ni < allNodes.length; ni++) {
        const u = allNodes[ni];
        const src = owner.get(u);
        if (seats[src].size <= 1) continue;
        const nbrs = adjMap[u] || [];
        const nbrSeats = new Set();
        for (let j = 0; j < nbrs.length; j++) {
          const ov = owner.get(nbrs[j]);
          if (ov !== undefined && ov !== src) nbrSeats.add(ov);
        }
        if (nbrSeats.size === 0) continue;

        const pu = popArr[u];
        let bestDst = -1;
        let bestDelta = -1e-6;

        for (const dst of nbrSeats) {
          const oldV = violOf(spop[src]) + violOf(spop[dst]);
          const newSrcP = spop[src] - pu;
          const newDstP = spop[dst] + pu;
          const newV = violOf(newSrcP) + violOf(newDstP);
          if (oldV === 0 && newV > 0) continue; // Never break parity once feasible

          const dViol = (newV - oldV) / targetPop * 25.0;
          const oldDev = Math.pow((spop[src] - targetPop) / targetPop, 2) + Math.pow((spop[dst] - targetPop) / targetPop, 2);
          const newDev = Math.pow((newSrcP - targetPop) / targetPop, 2) + Math.pow((newDstP - targetPop) / targetPop, 2);
          const dPop = wPop * 6.0 * (newDev - oldDev);

          let dEdge = 0;
          for (let j = 0; j < nbrs.length; j++) {
            const v = nbrs[j];
            const ov = owner.get(v);
            if (ov !== src && ov !== dst) continue;
            const key = u < v ? `${u}:${v}` : `${v}:${u}`;
            const ed = edgeInfo.get(key);
            if (!ed) continue;
            const coh = params.isPc ? ed.cohPc : ed.cohAc;
            const cutCost = 0.28 * wCoh * coh + 0.65 * wAdm * (ed.sameDist + 0.5 * ed.sameSub) - 0.85 * wBar * ed.barrier;
            dEdge += ov === src ? cutCost : -cutCost;
          }

          const delta = dViol + dPop + dEdge;
          if (delta < bestDelta) {
            bestDelta = delta;
            bestDst = dst;
          }
        }

        if (bestDst !== -1) {
          seats[src].delete(u);
          if (isConnected(seats[src], adjMap)) {
            seats[bestDst].add(u);
            owner.set(u, bestDst);
            spop[src] -= pu;
            spop[bestDst] += pu;
            movedAny = true;
          } else {
            seats[src].add(u);
          }
        }
      }
      if (!movedAny) break;
    }

    return seats.map((s) => Array.from(s));
  }

  function mergeGeometriesToMultiPolygon(blockList) {
    const polys = [];
    for (const b of blockList) {
      if (!b.geom) continue;
      if (b.geom.type === "Polygon") {
        polys.push(b.geom.coordinates);
      } else if (b.geom.type === "MultiPolygon") {
        for (const p of b.geom.coordinates) polys.push(p);
      }
    }
    if (polys.length === 0) return null;
    if (polys.length === 1) return { type: "Polygon", coordinates: polys[0] };
    return { type: "MultiPolygon", coordinates: polys };
  }

  function designateReservations(seatObjs, tier, frozenHash, cycle) {
    const k = seatObjs.length;
    const totPop = seatObjs.reduce((a, s) => a + s.population, 0);
    const totSc = seatObjs.reduce((a, s) => a + s.sc_population, 0);
    const totSt = seatObjs.reduce((a, s) => a + s.st_population, 0);
    const stQuota = Math.round((totSt * k) / Math.max(1, totPop));
    const scQuota = Math.round((totSc * k) / Math.max(1, totPop));

    seatObjs.forEach((s) => {
      s.category = "General";
      s.women_reserved = false;
    });

    // 1. ST seats by highest ST share
    const bySt = [...seatObjs].sort((a, b) => b.st_population / Math.max(1, b.population) - a.st_population / Math.max(1, a.population) || a.morton - b.morton);
    for (let i = 0; i < Math.min(stQuota, bySt.length); i++) {
      bySt[i].category = "ST";
    }

    // 2. SC seats by highest SC share among remaining General seats (spreading across districts)
    const eligible = seatObjs.filter((s) => s.category === "General");
    eligible.sort((a, b) => b.sc_population / Math.max(1, b.population) - a.sc_population / Math.max(1, a.population) || a.morton - b.morton);
    for (let i = 0; i < Math.min(scQuota, eligible.length); i++) {
      eligible[i].category = "SC";
    }

    // 3. 1/3 Women's rotation per pool along Morton curve seeded by frozenHash + cycle
    for (const pool of ["ST", "SC", "General"]) {
      const members = seatObjs.filter((s) => s.category === pool).sort((a, b) => a.morton - b.morton);
      const targetW = Math.ceil(members.length / 3);
      if (targetW <= 0) continue;
      const phase = parseInt(hashHex(`${frozenHash}:${tier}:${pool}:c${cycle}`).slice(0, 6), 16) % 3;
      let picked = 0;
      for (let i = 0; i < members.length && picked < targetW; i++) {
        if ((i + phase) % 3 === 0) {
          members[i].women_reserved = true;
          picked++;
        }
      }
      for (let i = 0; i < members.length && picked < targetW; i++) {
        if (!members[i].women_reserved) {
          members[i].women_reserved = true;
          picked++;
        }
      }
    }

    seatObjs.forEach((s) => {
      s.designation_label = `${s.category}${s.women_reserved ? " (Women)" : ""}`;
    });
  }

  function runSimulation(simGraph, rawParams) {
    const t0 = performance.now();
    const params = {
      acTarget: Number(rawParams.acTarget || 200000),
      pcRatio: Number(rawParams.pcRatio || 5),
      maxDevPct: Number(rawParams.maxDevPct || 10),
      esreMode: rawParams.esreMode || "standard", // standard | strict | off
      esreMaxDensity: Number(rawParams.esreMaxDensity || 25),
      esreMinTravel: Number(rawParams.esreMinTravel || 180),
      esreMinBarrier: Number(rawParams.esreMinBarrier || 70) / 100.0,
      wPop: Number(rawParams.wPop ?? 40),
      wAdmin: Number(rawParams.wAdmin ?? 25),
      wBarrier: Number(rawParams.wBarrier ?? 20),
      wCohesion: Number(rawParams.wCohesion ?? 15),
      womenCycle: Number(rawParams.womenCycle || 1),
      lockSeatQuota: Boolean(rawParams.lockSeatQuota),
      fixedPcSeats: Number(rawParams.fixedPcSeats || 0),
      fixedTotalAcSeats: Number(rawParams.fixedTotalAcSeats || 0),
      isPc: false,
    };
    const baseAcSeats = Number(rawParams.baseAcSeats || simGraph.baseline_ac_seats);
    const basePcSeats = Number(rawParams.basePcSeats || simGraph.baseline_pc_seats);

    const blocks = simGraph.blocks;
    const n = blocks.length;
    const popArr = blocks.map((b) => b.pop);
    const mortonArr = blocks.map((b) => b.morton);
    const adjMap = Array.from({ length: n }, () => []);
    const edgeInfo = new Map();

    for (const [u, v, barrier, cohAc, cohPc, sameDist, sameSub] of simGraph.edges) {
      adjMap[u].push(v);
      adjMap[v].push(u);
      const key = u < v ? `${u}:${v}` : `${v}:${u}`;
      edgeInfo.set(key, { barrier, cohAc, cohPc, sameDist, sameSub });
    }

    // Ensure connected block graph
    const fullSet = new Set(blocks.map((_, i) => i));
    const visited = new Set();
    const comps = [];
    for (let i = 0; i < n; i++) {
      if (visited.has(i)) continue;
      const comp = [i];
      visited.add(i);
      let qi = 0;
      while (qi < comp.length) {
        const u = comp[qi++];
        for (const v of adjMap[u]) {
          if (!visited.has(v)) {
            visited.add(v);
            comp.push(v);
          }
        }
      }
      comps.push(comp);
    }
    if (comps.length > 1) {
      comps.sort((a, b) => b.length - a.length);
      const main0 = comps[0][0];
      for (let c = 1; c < comps.length; c++) {
        const u = comps[c][0];
        const v = main0;
        adjMap[u].push(v);
        adjMap[v].push(u);
        const key = u < v ? `${u}:${v}` : `${v}:${u}`;
        edgeInfo.set(key, { barrier: 0.5, cohAc: 0.2, cohPc: 0.2, sameDist: 0, sameSub: 0 });
      }
    }

    // Stage 0: Re-evaluate ESRE physical gate under user's thresholds
    const tol = params.maxDevPct / 100.0;
    const esreCertified = new Set();
    const esreAuditSim = [];
    const maxDens = params.esreMode === "strict" ? params.esreMaxDensity * 0.6 : params.esreMaxDensity;
    const minTrav = params.esreMode === "strict" ? params.esreMinTravel * 1.25 : params.esreMinTravel;
    const minBar = params.esreMode === "strict" ? Math.min(0.95, params.esreMinBarrier + 0.1) : params.esreMinBarrier;

    const totalPop = simGraph.population;
    const isLockedQuota = params.lockSeatQuota && params.fixedPcSeats > 0 && params.fixedTotalAcSeats > 0;
    const effectiveAcTarget = isLockedQuota ? totalPop / Math.max(1, params.fixedTotalAcSeats) : params.acTarget;

    for (const d of simGraph.esre_districts || []) {
      const lowQuota = (1.0 - tol) * effectiveAcTarget;
      const domRisk = Math.max(0, 1.0 - d.pop / Math.max(1, lowQuota));
      const pass =
        params.esreMode !== "off" &&
        d.pop < lowQuota &&
        d.density <= maxDens &&
        d.frontier >= 0.60 &&
        d.travel >= minTrav &&
        d.corridors <= 2 &&
        d.barrier >= minBar &&
        domRisk >= 0.65;
      if (pass) esreCertified.add(String(d.id));
      esreAuditSim.push({ ...d, certified: pass, domRisk: Number((domRisk * 100).toFixed(1)) });
    }

    // Separate ESRE blocks from parity blocks
    const esreGroups = new Map();
    const parityNodes = [];
    for (let i = 0; i < n; i++) {
      const dc = String(blocks[i].dc);
      if (esreCertified.has(dc)) {
        if (!esreGroups.has(dc)) esreGroups.set(dc, []);
        esreGroups.get(dc).push(i);
      } else {
        parityNodes.push(i);
      }
    }

    const parityPop = parityNodes.reduce((a, i) => a + popArr[i], 0);
    const pcTarget = params.acTarget * params.pcRatio;
    let kPc;
    let desiredParityAc;
    if (isLockedQuota) {
      kPc = Math.max(1, Math.round(params.fixedPcSeats));
      desiredParityAc = Math.max(1, Math.round(params.fixedTotalAcSeats) - esreGroups.size);
    } else {
      kPc = Math.max(1, Math.round(totalPop / pcTarget));
      const candAc = kPc * params.pcRatio;
      desiredParityAc =
        Math.abs(parityPop / candAc - params.acTarget) / params.acTarget <= 0.06
          ? candAc
          : Math.max(1, Math.round(parityPop / params.acTarget));
    }
    const coarseBlockCapped = desiredParityAc > Math.max(1, parityNodes.length);
    const kParityAc = Math.min(desiredParityAc, Math.max(1, parityNodes.length));
    const acQuota = parityPop / Math.max(1, kParityAc);
    const loAc = Math.floor(acQuota * (1.0 - tol));
    const hiAc = Math.ceil(acQuota * (1.0 + tol));

    // Deterministic seed derived strictly from frozen graph + user rule parameters
    const seedStr = JSON.stringify({ state: simGraph.state_key, params });
    const seedInt = parseInt(hashHex(seedStr).slice(0, 8), 16);
    const rng = mulberry32(seedInt);

    // Stage 2: Partition parity blocks into kParityAc seats driven by user's weights
    let acParts = recursivePartition(parityNodes, adjMap, edgeInfo, popArr, mortonArr, kParityAc, loAc, hiAc, params, rng);
    acParts = refineSeats(acParts, adjMap, edgeInfo, popArr, mortonArr, acQuota, loAc, hiAc, params);

    const allAcSeats = [];
    for (const [dc, mems] of esreGroups.entries()) {
      allAcSeats.push({ mems, is_esre: true, esre_dc: dc });
    }
    for (const mems of acParts) {
      if (mems.length > 0) allAcSeats.push({ mems, is_esre: false, esre_dc: null });
    }
    allAcSeats.sort((a, b) => Math.min(...a.mems.map((i) => mortonArr[i])) - Math.min(...b.mems.map((i) => mortonArr[i])));

    // Build AC quotient graph for Stage 3 PC nesting
    const blockToAc = new Array(n).fill(0);
    const acPopArr = [];
    const acMortonArr = [];
    const acDistrictArr = [];
    allAcSeats.forEach((seat, sIdx) => {
      let sp = 0;
      let mm = Infinity;
      const dCounts = new Map();
      for (const bi of seat.mems) {
        blockToAc[bi] = sIdx;
        sp += popArr[bi];
        if (mortonArr[bi] < mm) mm = mortonArr[bi];
        const dn = blocks[bi].dn;
        dCounts.set(dn, (dCounts.get(dn) || 0) + popArr[bi]);
      }
      acPopArr.push(sp);
      acMortonArr.push(mm);
      const topDist = Array.from(dCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
      acDistrictArr.push(topDist);
    });

    const nAc = allAcSeats.length;
    const acAdj = Array.from({ length: nAc }, () => new Set());
    const acEdgeInfo = new Map();
    for (const [u, v, barrier, cohAc, cohPc, sameDist, sameSub] of simGraph.edges) {
      const au = blockToAc[u];
      const av = blockToAc[v];
      if (au === av) continue;
      acAdj[au].add(av);
      acAdj[av].add(au);
      const key = au < av ? `${au}:${av}` : `${av}:${au}`;
      const prev = acEdgeInfo.get(key);
      if (!prev) {
        acEdgeInfo.set(key, { barrier, cohAc, cohPc, sameDist: acDistrictArr[au] === acDistrictArr[av] ? 1 : 0, sameSub: 0, cnt: 1 });
      } else {
        prev.barrier += barrier;
        prev.cohPc += cohPc;
        prev.cnt += 1;
      }
    }
    for (const val of acEdgeInfo.values()) {
      val.barrier /= val.cnt;
      val.cohPc /= val.cnt;
    }
    const acAdjArr = acAdj.map((s) => Array.from(s));
    const acIndices = Array.from({ length: nAc }, (_, i) => i);
    const effKPc = Math.min(kPc, nAc);
    const pcQuota = totalPop / Math.max(1, effKPc);
    const loPc = Math.floor(pcQuota * (1.0 - tol));
    const hiPc = Math.ceil(pcQuota * (1.0 + tol));

    let pcParts = recursivePartition(
      acIndices,
      acAdjArr,
      acEdgeInfo,
      acPopArr,
      acMortonArr,
      effKPc,
      loPc,
      hiPc,
      { ...params, isPc: true },
      rng
    );
    pcParts = refineSeats(pcParts, acAdjArr, acEdgeInfo, acPopArr, acMortonArr, pcQuota, loPc, hiPc, { ...params, isPc: true });
    pcParts.sort((a, b) => Math.min(...a.map((i) => acMortonArr[i])) - Math.min(...b.map((i) => acMortonArr[i])));

    const acToPc = new Array(nAc).fill(0);
    pcParts.forEach((acList, pIdx) => {
      for (const ai of acList) acToPc[ai] = pIdx;
    });

    // Stage 4: Freeze assignment SHA-256 BEFORE unlocking quarantined SC/ST totals!
    const assignmentSig = blocks.map((b, i) => `${b.id}:${blockToAc[i]}:${acToPc[blockToAc[i]]}`).join("|");
    const simSha = hashHex(assignmentSig);

    // Build AC and PC seat objects (now reading quarantined sc/st post-freeze!)
    const usedNames = new Map();
    const uniqueName = (raw) => {
      const c = (usedNames.get(raw) || 0) + 1;
      usedNames.set(raw, c);
      return c === 1 ? raw : `${raw} ${c}`;
    };

    const acObjs = allAcSeats.map((seat, sIdx) => {
      const memBlocks = seat.mems.map((bi) => blocks[bi]);
      const pop = memBlocks.reduce((a, b) => a + b.pop, 0);
      const sc = memBlocks.reduce((a, b) => a + b.sc, 0);
      const st = memBlocks.reduce((a, b) => a + b.st, 0);
      const area = Number(memBlocks.reduce((a, b) => a + b.area, 0).toFixed(1));
      const rep = [...memBlocks].sort((a, b) => b.pop - a.pop)[0];
      const baseName = seat.is_esre ? `${rep.dn} (ESRE)` : rep.name || rep.dn;
      const name = uniqueName(baseName);
      const dev = seat.is_esre ? 0.0 : Number((((pop - acQuota) / acQuota) * 100.0).toFixed(2));
      return {
        id: `SIM-AC-${String(sIdx + 1).padStart(3, "0")}`,
        name,
        display_name: `${sIdx + 1}. ${name}`,
        district_name: acDistrictArr[sIdx],
        pc_idx: acToPc[sIdx],
        population: pop,
        sc_population: sc,
        st_population: st,
        area_km2: area,
        morton: acMortonArr[sIdx],
        deviation_pct: dev,
        is_esre: seat.is_esre,
        geom: mergeGeometriesToMultiPolygon(memBlocks),
      };
    });

    designateReservations(acObjs, "ac", simSha, params.womenCycle);

    const usedPcNames = new Map();
    const pcObjs = pcParts.map((acList, pIdx) => {
      const memAcs = acList.map((ai) => acObjs[ai]);
      const memBlocks = [];
      for (const ai of acList) {
        for (const bi of allAcSeats[ai].mems) memBlocks.push(blocks[bi]);
      }
      const pop = memAcs.reduce((a, s) => a + s.population, 0);
      const sc = memAcs.reduce((a, s) => a + s.sc_population, 0);
      const st = memAcs.reduce((a, s) => a + s.st_population, 0);
      const area = Number(memAcs.reduce((a, s) => a + s.area_km2, 0).toFixed(1));
      const dists = Array.from(new Set(memAcs.map((s) => s.district_name)));
      const leadDist = dists[0] || "Region";
      const cnt = (usedPcNames.get(leadDist) || 0) + 1;
      usedPcNames.set(leadDist, cnt);
      const name = cnt === 1 ? leadDist : `${leadDist} ${cnt}`;
      const dev = Number((((pop - pcQuota) / pcQuota) * 100.0).toFixed(2));
      return {
        id: `SIM-PC-${String(pIdx + 1).padStart(3, "0")}`,
        name,
        display_name: `${pIdx + 1}. ${name}`,
        districts: dists,
        ac_count: memAcs.length,
        population: pop,
        sc_population: sc,
        st_population: st,
        area_km2: area,
        morton: Math.min(...memAcs.map((s) => s.morton)),
        deviation_pct: dev,
        is_esre: false,
        geom: mergeGeometriesToMultiPolygon(memBlocks),
      };
    });

    designateReservations(pcObjs, "pc", simSha, params.womenCycle);
    acObjs.forEach((ac) => {
      ac.pc_name = pcObjs[ac.pc_idx]?.name || "";
    });

    // Compute governance & diff metrics vs frozen baseline
    let cutBarrierSum = 0;
    let totalBarrierSum = 0;
    let cutEdges = 0;
    let cutAdminEdges = 0;
    for (const [u, v, barrier, , , sameDist, sameSub] of simGraph.edges) {
      totalBarrierSum += barrier;
      if (blockToAc[u] !== blockToAc[v]) {
        cutEdges++;
        cutBarrierSum += barrier;
        if (sameDist || sameSub) cutAdminEdges++;
      }
    }

    // Compare pairwise co-assignment vs baseline ACs to measure % boundary shift
    let changedPairs = 0;
    let totalPairs = 0;
    for (const [u, v] of simGraph.edges) {
      totalPairs++;
      const baseSame = blocks[u].base_ac === blocks[v].base_ac;
      const simSame = blockToAc[u] === blockToAc[v];
      if (baseSame !== simSame) changedPairs++;
    }

    const nonEsreAcs = acObjs.filter((s) => !s.is_esre);
    const maxAcDev = nonEsreAcs.length ? Math.max(...nonEsreAcs.map((s) => Math.abs(s.deviation_pct))) : 0;
    const maxPcDev = pcObjs.length ? Math.max(...pcObjs.map((s) => Math.abs(s.deviation_pct))) : 0;

    const acGeoJson = {
      type: "FeatureCollection",
      features: acObjs.map((s) => ({
        type: "Feature",
        geometry: s.geom,
        properties: {
          id: s.id,
          name: s.name,
          display_name: s.display_name,
          district_name: s.district_name,
          pc_name: s.pc_name,
          population: s.population,
          area_km2: s.area_km2,
          deviation_pct: s.deviation_pct,
          is_esre: s.is_esre,
          category: s.category,
          women_reserved: s.women_reserved,
          designation_label: s.designation_label,
          explanation: `Live simulated seat under AC target ${params.acTarget.toLocaleString("en-IN")}, parity ±${params.maxDevPct}%, weights [Parity=${params.wPop}, Admin=${params.wAdmin}, Barrier=${params.wBarrier}, 7th-Sched=${params.wCohesion}].`,
        },
      })),
    };

    const pcGeoJson = {
      type: "FeatureCollection",
      features: pcObjs.map((s) => ({
        type: "Feature",
        geometry: s.geom,
        properties: {
          id: s.id,
          name: s.name,
          display_name: s.display_name,
          districts: s.districts,
          ac_count: s.ac_count,
          population: s.population,
          area_km2: s.area_km2,
          deviation_pct: s.deviation_pct,
          is_esre: false,
          category: s.category,
          women_reserved: s.women_reserved,
          designation_label: s.designation_label,
          explanation: `Live simulated Parliamentary seat nesting ${s.ac_count} whole simulated ACs across ${s.districts.join(", ")}.`,
        },
      })),
    };

    return {
      acGeoJson,
      pcGeoJson,
      summary: {
        runtimeMs: Math.round(performance.now() - t0),
        simHash: simSha,
        acSeats: acObjs.length,
        pcSeats: pcObjs.length,
        baseAcSeats,
        basePcSeats,
        requestedAcSeats: desiredParityAc + esreGroups.size,
        coarseBlockCapped,
        lockSeatQuota: isLockedQuota,
        maxAcDev: Number(maxAcDev.toFixed(2)),
        maxPcDev: Number(maxPcDev.toFixed(2)),
        esreCount: esreCertified.size,
        esreNames: esreAuditSim.filter((d) => d.certified).map((d) => d.name),
        pctBordersChanged: Number(((changedPairs / Math.max(1, totalPairs)) * 100).toFixed(1)),
        barrierCapturePct: Number(((cutBarrierSum / Math.max(0.01, totalBarrierSum)) * 100).toFixed(1)),
        cutEdges,
        cutAdminEdges,
        acSt: acObjs.filter((s) => s.category === "ST").length,
        acSc: acObjs.filter((s) => s.category === "SC").length,
        acWomen: acObjs.filter((s) => s.women_reserved).length,
        pcSt: pcObjs.filter((s) => s.category === "ST").length,
        pcSc: pcObjs.filter((s) => s.category === "SC").length,
        pcWomen: pcObjs.filter((s) => s.women_reserved).length,
        params,
      },
    };
  }

  global.IODSimulator = { runSimulation };
})(typeof window !== "undefined" ? window : globalThis);
