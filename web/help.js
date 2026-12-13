/* India Open Delimitation — Shared help layer (zero-build, no dependencies).
 *
 *  • Tooltips:   add data-help="glossaryKey" to any element → a small (i) button is appended;
 *                hover / focus / tap shows a short plain-language explanation.
 *  • Help drawer: any element with [data-open-help] opens a side panel with how-to guides for
 *                the current screen, a searchable glossary and a guided tour.
 *  • Tour:       IODHelp.startTour(steps) spotlights real controls one by one.
 *
 * Pages can provide context with window.IOD_HELP_CONTEXT = () => ({ key, guides, tour }).
 */
(function () {
  "use strict";

  const HIW = "/how-it-works";

  /* ------------------------------------------------------------------ */
  /* Glossary — one source of truth for tooltips and the glossary panel  */
  /* ------------------------------------------------------------------ */
  const G = {
    ac: {
      t: "Assembly Constituency (AC)",
      d: "The area that elects one MLA to the State Assembly. Here every AC is built from whole villages and town wards, has about the same number of residents (target 2 lakh, within ±10%), and sits fully inside one district.",
      more: `${HIW}#start`,
    },
    pc: {
      t: "Parliamentary Constituency (PC)",
      d: "The area that elects one MP to the Lok Sabha. Each PC is exactly 5 whole, neighbouring ACs (about 10 lakh people).",
      more: `${HIW}#start`,
    },
    district_tier: {
      t: "Districts",
      d: "Today's official (LGD) districts are the starting point. A district line is a hard wall: no AC may cross it. A district changes only if it cannot hold a whole number of seats within ±8.2%.",
      more: `${HIW}#districts`,
    },
    ac_target: {
      t: "Assembly target population",
      d: "How many residents one MLA should represent. The number of seats in a state = state population ÷ target, rounded. A smaller target means more, smaller seats.",
      more: `${HIW}#districts`,
    },
    pc_ratio: {
      t: "ACs per PC",
      d: "How many whole Assembly seats are grouped into one Parliament seat. The default is 5, so every MP's area equals exactly five MLAs' areas.",
    },
    deviation: {
      t: "Population deviation (±10%)",
      d: "How far a seat's population is from the state average. Every seat must stay within ±10%, so one person's vote weighs about the same everywhere in the state.",
      more: `${HIW}#who`,
    },
    district_band: {
      t: "District band (±8.2%)",
      d: "Before ACs are drawn, each district's population must fit a whole number of seats within ±8.2%. This tighter band leaves room so the ACs inside can still meet ±10%.",
      more: `${HIW}#districts`,
    },
    quota: {
      t: "Quota (state average per seat)",
      d: "The state population divided by the number of seats. It is the exact 'fair share' every seat is measured against.",
    },
    atom: {
      t: "Building blocks (villages & wards)",
      d: "The map is assembled from 6.7 lakh revenue villages and urban wards. They are never split, so no household is cut off from its own village.",
      more: `${HIW}#start`,
    },
    gp: {
      t: "Gram Panchayat (GP)",
      d: "The elected village council, often covering several villages. Splitting a GP between two ACs costs a large penalty (18 points), so panchayats almost always stay whole.",
    },
    taluka: {
      t: "Taluka / Tehsil / Block",
      d: "The sub-district administrative unit. Keeping it whole is preferred (6-point penalty per split) so residents deal with fewer offices.",
    },
    contiguity: {
      t: "Contiguity",
      d: "Every constituency must be one connected piece — you can walk from any village to any other without leaving it. Islands join only through a verified bridge or year-round ferry.",
    },
    bond: {
      t: "Bond between neighbouring villages",
      d: "A score for how much two neighbouring villages share daily life: same panchayat, same mandi, hospital or school, shared canal water, grazing land, forest, fast roads. Cutting a strong bond is expensive, so strongly bonded villages usually stay together.",
      more: `${HIW}#who`,
    },
    barrier: {
      t: "Natural barrier",
      d: "A score (0–1) for how much a physical feature separates two villages: an unbridged river, a mountain pass, a steep ridge, a protected forest core. A boundary along a barrier earns a small bonus because people there are already separated.",
      more: `${HIW}#who`,
    },
    hub_hinterland: {
      t: "Hub & hinterland",
      d: "Villages are linked to the town where they go for the mandi, hospital or school. This 'no market-town donut' rule stops a town being cut off from the villages that depend on it.",
      more: `${HIW}#who`,
    },
    seventh_schedule: {
      t: "Seventh Schedule weights",
      d: "Shared things are weighted by which legislature handles them. Canals, local markets, hospitals and grazing land are State subjects, so they count 3× for Assembly seats; railways, national highways and river basins are Union subjects, so they count more for Parliament seats.",
    },
    objective_j: {
      t: "Score J (lower is better)",
      d: "The solver adds up six published costs — population imbalance, split panchayats, split talukas, bonds cut, minus barriers followed, plus travel distance — and keeps the map with the lowest total that obeys all hard rules.",
      more: `${HIW}#who`,
    },
    delta_j: {
      t: "Counterfactual ΔJ",
      d: "How much worse the score would get if the villages on either side of this line were swapped. A larger ΔJ means the line is more firmly justified by the rules.",
    },
    firewall: {
      t: "Data firewall",
      d: "The software refuses to read election results, booth data, party vote shares, voter rolls, incumbents' addresses, religion or caste while drawing lines. SC/ST counts are opened only after lines are frozen, to allocate reserved seats.",
      more: `${HIW}#inputs`,
    },
    freeze: {
      t: "Boundary freeze (SHA-256)",
      d: "Once boundaries are drawn they are fingerprinted with a SHA-256 hash and published. Reservations are assigned only after this, so nobody can shape lines around who will get a reserved seat.",
    },
    reservation: {
      t: "Reserved seats (SC / ST / Women)",
      d: "Assigned by formula after the freeze: ST and SC seats go where those communities are most concentrated (with no two SC Parliament seats side by side), and one-third Women's seats rotate each election cycle.",
    },
    women_rotation: {
      t: "Women's one-third rotation",
      d: "One-third of seats are reserved for women and the set rotates every election cycle (1, 2, 3) so that over three elections every seat takes a turn.",
    },
    esre: {
      t: "Sparse-region exception",
      d: "A very remote, sparsely populated area may keep its own under-sized seat only if it passes all four physical tests together: low density, ≥180 min worst-season travel, ≥70% natural barrier border, ≥65% risk of being outvoted by outsiders. Politicians cannot simply declare one.",
      more: `${HIW}#inputs`,
    },
    esre_density: { t: "Density test", d: "People per km². The area must be sparse (≤25 per km² by default) to qualify." },
    esre_travel: { t: "Worst-season travel test", d: "Minutes to reach the nearest larger centre in the worst season (snow, monsoon). Must be at least 180 minutes." },
    esre_barrier: { t: "Natural-barrier test", d: "Share of the area's border formed by mountains, wide rivers or sea. Must be at least 70%." },
    esre_outvoted: { t: "Outvoted-risk test", d: "If merged into a normal-sized seat, the share of voters who would live outside the remote area. Must be at least 65%." },
    recom: {
      t: "Neutral ensemble audit (ReCom)",
      d: "The software draws thousands of other valid maps at random under the same rules and checks that the published map is not unusually good or bad for any group — a test for hidden packing or cracking.",
    },
    z_score: {
      t: "z-score",
      d: "How unusual the published map is compared with the random ensemble. Values between −2 and +2 mean 'ordinary' — no sign of manipulation.",
    },
    iou: {
      t: "District overlap (IoU)",
      d: "How much of a district's area stays the same: overlap ÷ combined area. 100% = unchanged. The rules require at least 55%.",
    },
    border_retained: { t: "Border retained", d: "Share of the district's original outer boundary that is still a district boundary in the proposal." },
    tier: { t: "Map layer", d: "Switch between Assembly seats, Parliament seats and districts." },
    compare_mode: {
      t: "Compare with today",
      d: "Overlay today's official boundaries in red, swipe between today and the proposal, or show either one alone.",
    },
    color_by: {
      t: "Colour by",
      d: "Population equality: green = close to average, yellow/blue = near the ±10% limit. Reservations: purple = ST, blue = SC. District continuity: how much each district kept its old shape.",
    },
    why_lines: {
      t: "\"Why this boundary?\" lines",
      d: "Orange lines are borders between seats. Click one to read which rule placed it there and how much worse the score would be if the villages beside it were swapped.",
    },
    rivers_layer: { t: "Rivers & watersheds", d: "Shows the river and basin layers the solver treats as barriers (unbridged) or as shared water (same sub-basin)." },
    forests_layer: { t: "Protected wildlife areas", d: "Protected cores are treated as barriers; community forests around them count as a shared livelihood bond." },
    vintage: {
      t: "Census 2011 vs 2026 projected",
      d: "2011 is the latest published census. 2026 is a projection to show how seat counts would shift as populations grow at different rates.",
    },
    seat_shift: {
      t: "Parliamentary seat shift",
      d: "How many Lok Sabha seats each state would gain or lose if seats followed today's population instead of the frozen 1971 figures.",
    },
    w_pop: {
      t: "Population equality weight",
      d: "How strongly the solver prefers seats close to the exact average, beyond the hard ±10% limit. Higher = more equal seats, but more panchayat splits and odd shapes.",
    },
    w_gp: {
      t: "Keep panchayats & talukas whole",
      d: "How strongly the solver avoids splitting Gram Panchayats and talukas. Higher = administrative units stay intact, populations a little less equal.",
    },
    w_bar: {
      t: "Follow rivers, ridges & forests",
      d: "How much credit a boundary gets for running along a natural barrier. Higher = lines hug rivers and ridges more closely.",
    },
    w_coh: {
      t: "Shared canals, roads & civic life",
      d: "How expensive it is to cut a bond between villages that share mandis, hospitals, schools, canals and roads. Higher = communities of daily life stay together.",
    },
    fact_key: {
      t: "Merge key (how duplicates are counted)",
      d: "Every accepted submission gets a key: type of fact + state + up to two places it names. Submissions with the same key are merged into ONE record, whatever language they are in and however many times they are sent.",
      more: `${HIW}#hearing`,
    },
    hearing_message: {
      t: "What to write",
      d: "Describe a physical fact (bridge, ferry, road closure, shared canal, hospital or school catchment), a question, or a universal rule idea. Name the village/district. Never ask for a specific party, candidate, caste or religion — that is blocked.",
      more: `${HIW}#hearing`,
    },
    hearing_state: { t: "State / UT", d: "Optional. If left blank, the state is detected from the place names you mention." },
    hearing_locality: {
      t: "Place name",
      d: "Use the official village, town, district or constituency name, in English letters (place names are matched in English spelling today). This decides which record your fact joins — without it, your fact may merge with other unnamed facts from the same state.",
    },
    hearing_link: {
      t: "Public reference link",
      d: "A news report, PWD/NHAI notice or government page. With a link your fact is marked 'verified'; without one it waits in the public verification queue.",
    },
    status_verified: { t: "Verified fact", d: "Accepted with a public reference link; ready to be checked against official records." },
    status_queued: { t: "Queued for verification", d: "Accepted, but needs a public source before it can affect any calculation." },
    status_dedup: { t: "Merged duplicate", d: "Same merge key as an earlier submission, so it adds no extra weight — one fact counts once." },
    bill2026_law: {
      t: "2026 Law (1971 Seat Base × 1.5)",
      d: "Locks each state's total Parliament and Assembly seat count to 1.5× its current (1971-based) allocation until 2051. Even inside that fixed seat count, open public rules prevent backroom gerrymandering inside every state.",
      more: "/bill-2026",
    },
    tessera: {
      t: "TESSERA 10m open earth observation",
      d: "Public CC0 satellite embeddings capturing how land is actually lived on and worked at 10-metre resolution — 500m living-condition rings and 2km work/crop/water rings — making future boundaries even richer without ever seeing votes or party data.",
      more: `${HIW}#future-data`,
    },
    civic_link_cost: {
      t: "Civic link costs (Coase)",
      d: "The everyday friction of coordinating public life across an administrative wall — like needing two separate MLAs or district offices to fix one shared canal, hospital road, or mandi route. Good boundaries keep daily-life catchments together so civic link costs stay low.",
      more: `${HIW}#what-is-constituency`,
    },
    personbytes: {
      t: "Tacit knowhow & personbytes (Polanyi / Hidalgo)",
      d: "Practical local knowledge carried by real neighbours — which culvert floods in August, which families share a pasture or clinic. Keeping primary villages and panchayats whole lets this face-to-face knowhow work instead of getting sliced apart.",
      more: `${HIW}#what-is-constituency`,
    },
    live_state_morph: {
      t: "Live 36-State boundary morph",
      d: "The walkthrough canvas is not a fixed video. Pick any of India's 36 States & Union Territories in the selector on the right and Chapters 1 and 5–8 redraw live using that state's real verified boundary geometry and SHA-256 hash.",
      more: `${HIW}#constituencyTheatre`,
    },
    chapter_hold: {
      t: "Hold on this chapter",
      d: "Pins the walkthrough on the current chapter once it finishes drawing so it will never flip ahead while you read, inspect hover tooltips, or test controls in the right-hand sandbox.",
    },
    repair_vs_full: {
      t: "What must change vs. Full re-run",
      d: "“What must change” moves the fewest border villages needed to obey hard rules (±10% parity, district walls, contiguity). “Full re-run” finds the lowest-cost overall map under the same public rulebook.",
      more: `${HIW}#lab`,
    },
    it_cell_defense: {
      t: "Anti-astroturfing & IT-cell defense",
      d: "Coordinated bot or paid-operative campaigns try to flood hearings with paraphrased scripts mixing real and fabricated claims. Our 3-gate sieve blocks partisan language (HTTP 422), collapses paraphrased duplicates by semantic merge key, and verifies remaining physical facts against open official records.",
      more: `${HIW}#hearing`,
    },
    semantic_dedup: {
      t: "Semantic deduplication (paraphrase collapse)",
      d: "Even when 100 people rewrite the same toolkit prompt in their own words or across different Indian languages, the Civic SLM extracts the same structured key (fact type + state + places) and counts it once instead of 100 times.",
      more: `${HIW}#hearing`,
    },
    ground_truth_check: {
      t: "Physical ground-truth verification",
      d: "Accepted physical facts (new bridges, canals, closures) still cannot alter a single boundary weight until corroborated against public PWD/NHAI/CWC-WRIS notices or satellite imagery. Fabricated non-partisan claims get 0 weight.",
      more: `${HIW}#hearing`,
    },
  };

  /* ------------------------------------------------------------------ */
  /* How-to guides per screen                                            */
  /* ------------------------------------------------------------------ */
  const GUIDES = {
    india: [
      {
        t: "Find your constituency",
        s: [
          "Pick your state from the State / UT menu at the top (or click it on the map).",
          "Type your town, village or district in “Find Your Constituency”.",
          "Click a row or a seat on the map to see its population, its overlap with today's seats, and download it.",
        ],
      },
      {
        t: "Understand how seats are counted",
        s: [
          "Move the Assembly Target slider: seats per state = population ÷ target.",
          "Change ACs / PC to see how many MPs each state would have.",
          "Switch Census 2011 / 2026 to see the effect of population growth.",
        ],
        link: [`${HIW}#districts`, "Seat arithmetic explained"],
      },
      {
        t: "See what changes when something on the ground changes",
        s: ["Open the What-If Lab: move a school, build a canal or bridge, or let families migrate, and watch which villages change seat — and why."],
        link: [`${HIW}#lab`, "Open the What-If Lab"],
      },
      {
        t: "Have your say",
        s: [
          "Scroll to Public Hearing at the bottom.",
          "Write in any of 13 Indian languages or English; name the place; add a public link if you have one.",
          "Press Preview to see how it will be understood and whether it would merge with an existing record.",
        ],
        link: [`${HIW}#hearing`, "What you can say & how it is counted"],
      },
    ],
    state: [
      {
        t: "Find your village's seat",
        s: [
          "Type a town, village, constituency or district in the search box on the right.",
          "Click a result (or click the map) to open the inspector card.",
          "Use Compare → Swipe to slide between today's seats and the proposal.",
        ],
      },
      {
        t: "Ask “why is the line here?”",
        s: [
          "Keep “Why This Boundary?” lines switched on.",
          "Click any orange line on the map.",
          "Read the governing rule and ΔJ: how much worse the score would be if the villages beside the line were swapped.",
        ],
        link: [`${HIW}#who`, "How bonds and barriers decide"],
      },
      {
        t: "Test a different rule for the whole state",
        s: [
          "Open “Test Rules Live”.",
          "Change a target, the ±% limit, or a priority slider — each applies to every village equally.",
          "Press “Recompute Boundaries Live”, then compare. “Return to Verified Plan” undoes it.",
        ],
      },
      {
        t: "Download maps",
        s: ["Open “Download Maps” for Shapefiles/GeoJSON of proposed and current seats, or a single district pack."],
      },
      {
        t: "Report a local fact",
        s: [
          "Go to Public Hearing.",
          "Describe a bridge, ferry, seasonal closure, shared canal or shared hospital/school/market, and name the place.",
          "Preview first: you will see the merge key that decides whether it joins an existing record.",
        ],
        link: [`${HIW}#hearing`, "Public Hearing guide"],
      },
    ],
    hiw: [
      {
        t: "1 · Start with What Is a Constituency & Civic Link Costs",
        s: [
          "Drag the Civic Link Cost slider at the top to see how slicing a living valley inflates everyday coordination friction vs. following natural ridges and rivers.",
        ],
      },
      {
        t: "2 · Watch any of India's 36 States build live",
        s: [
          "In the 8-chapter visual walkthrough, pick your own State or UT from Panel 1 on the right — Chapters 1 and 5–8 live-redraw that state's real verified boundaries.",
          "Each chapter pauses at the end so you can read; click 📌 Hold anytime to keep a chapter on screen while exploring.",
        ],
      },
      {
        t: "3 · Test inputs, bonds & the What-If Geography Lab",
        s: [
          "Tick what two villages share in the Bond Calculator, then move a school, build a canal, or migrate families in the What-If Lab to compare “What must change” vs. “Full re-run”.",
        ],
      },
      {
        t: "4 · Explore the IT-Cell Defense & Public Hearing checker",
        s: [
          "Scroll to Section 8 to watch how 678 paraphrased toolkit posts or 10,000 bot floods collapse into unique verified facts with an auto-generated transparency report.",
        ],
      },
    ],
    bill_india: [
      {
        t: "Inspect your state's fair intra-state map",
        s: [
          "Click any state on the Part I map (or pick it from the State menu at the top).",
          "Even inside the 2026 law's fixed Current × 1.5 seat count, every boundary is drawn strictly by open public rules — zero manual line-drawing.",
          "Inside a state you can click any orange “Why This Boundary?” line, swipe against today's borders, test rules live, or download Shapefiles.",
        ],
      },
      {
        t: "Understand the 1971–2051 representation shift (Part II)",
        s: [
          "Scroll to Part II and press Play on the 1971 → 2051 timeline to see how keeping 1971 state ratios shifts vote weights over 80 years.",
          "Compare India's representation per MP against 16 peer democracies directly below.",
        ],
      },
      {
        t: "Compare with Equal-Vote Maps or submit local facts",
        s: [
          "Use the top tab bar to switch cleanly between Equal-Vote Maps and 2026 Law: Fair Intra-State Maps.",
          "Scroll to Public Hearing at the bottom to report a local bridge, ferry, canal, or rule suggestion in any Indian language.",
        ],
        link: [`${HIW}#hearing`, "Public Hearing guide"],
      },
    ],
    bill_state: [
      {
        t: "Ask “why is this boundary here?”",
        s: [
          "Keep “Why This Boundary?” lines switched on and click any orange line on the map.",
          "Read which geographic or administrative rule placed the line there and how much worse the score (ΔJ) gets if neighbouring villages are swapped.",
        ],
        link: [`${HIW}#who`, "How bonds and barriers decide"],
      },
      {
        t: "Compare with today's seats & with the Equal-Vote ideal",
        s: [
          "Use Compare → Swipe Split to drag between today's official ECI boundaries and the rule-based 2026 Law map.",
          "Click “Compare with Equal-Vote Map” in the top bar to see the same state without the 1971 seat freeze.",
        ],
      },
      {
        t: "Test rules live under the 2026 Law seat count",
        s: [
          "Scroll to Live Democratic Rule Simulator.",
          "Leave “Lock 2026 Law Seat Count” checked to test tighter parity (±5%) or stronger river/panchayat weights inside the enacted seat count — or uncheck it to compare Equal-Vote quotas.",
        ],
      },
      {
        t: "Submit a local fact in your language",
        s: [
          "Scroll to Public Hearing at the bottom, write in any of 13 Indian languages or English, and press Preview before submitting.",
        ],
        link: [`${HIW}#hearing`, "What you can say & how duplicates merge"],
      },
    ],
  };

  const TOURS = {
    india: [
      { sel: "#stateSelect", t: "Choose a state", b: "Open any of the 36 states and UTs to see village-level boundaries." },
      { sel: "#indiaMap", t: "All-India map", b: "Click a state on the map to open it. Colours show how seat counts would shift." },
      { sel: "#indAcTarget", t: "Seat arithmetic", b: "Change the Assembly target to see how many seats each state gets." },
      { sel: "#indiaMethodology", t: "How it works", b: "A one-screen summary of the rules. The full explainer and What-If Lab are linked from the Help panel." },
      { sel: "#docket", t: "Public Hearing", b: "Report local facts or propose rule changes in your language. Preview shows how your words are understood." },
    ],
    state: [
      { sel: "#tierButtons", t: "Pick a layer", b: "Assembly seats, Parliament seats or districts." },
      { sel: "#compareMode", t: "Compare with today", b: "Overlay or swipe between today's official seats and the proposal." },
      { sel: "#map", t: "Click anything", b: "Click a seat to inspect it, or an orange line to see why the border is there." },
      { sel: "#inspectorCard", t: "Inspector", b: "Population equality, overlapping current seats, downloads and land-use for whatever you clicked." },
      { sel: "#seatSearch", t: "Search", b: "Find your village, town, constituency or district." },
      { sel: "#simulate", t: "Test rules live", b: "Change universal rules and recompute the whole state in your browser." },
      { sel: "#docket", t: "Public Hearing", b: "Report a bridge, ferry, closure or shared facility; ask a question; propose a rule." },
    ],
    bill_india: [
      { sel: "#billStateSelect", t: "Choose your state", b: "Open any of the 36 states and UTs to inspect rule-based intra-state maps under the 2026 law." },
      { sel: "#govMap", t: "Fair intra-state governance maps", b: "Click any state to inspect its boundaries, click orange “Why This Boundary?” lines, and download Shapefiles." },
      { sel: "#timelineStudio", t: "1971–2051 timeline", b: "Watch how holding 1971 state seat shares constant changes vote weights over 80 years." },
      { sel: "#docket", t: "Public Hearing", b: "Submit local bridges, ferries, canals, or rule proposals in any Indian language." },
    ],
    bill_state: [
      { sel: "#tierButtons", t: "Pick a layer", b: "Switch between 2026 Law Assembly (+50%), Parliament (+50%), and District maps." },
      { sel: "#compareMode", t: "Overlay or swipe", b: "Compare today's official ECI borders side by side with the rule-based proposal." },
      { sel: "#map", t: "Inspect seats & orange lines", b: "Click any constituency to see overlaps & land use, or click an orange line to ask why the boundary sits there." },
      { sel: "#inspectorCard", t: "Inspector & downloads", b: "See population equality, current seat overlaps, land-use bars, and Shapefile downloads." },
      { sel: "#simulate", t: "Test rules live", b: "Test tighter parity or stronger barrier/panchayat weights locked to the 2026 Law seat count." },
      { sel: "#docket", t: "Public Hearing", b: "Report verified local facts or rule ideas in any of 13 Indian languages or English." },
    ],
    hiw: [
      { sel: "#what-is-constituency", t: "1 · What Is a Constituency?", b: "Drag the Civic Link Cost slider to see why keeping living valleys whole lowers everyday governance friction." },
      { sel: "#expStateSelect", t: "2 · Pick any of 36 States & UTs", b: "Switch to your own state here — the walkthrough canvas rebuilds its real verified boundaries live." },
      { sel: "#stageCanvas", t: "3 · 8-Chapter Visual Walkthrough", b: "Hover over canvas regions for details, use 📌 Hold to pause on any chapter, or step with ◀ Prev / Next ▶." },
      { sel: "#bondCalc", t: "4 · Bond Calculator", b: "Tick what two neighbouring villages share to run the exact Python rulebook formula live." },
      { sel: "#lab", t: "5 · What-If Geography Lab", b: "Move a school, build a canal, or migrate families and compare “What must change” against a “Full re-run”." },
      { sel: "#future-data", t: "6 · Open Data & TESSERA 10m", b: "Compare blind polygons, today's open data, and future 10m TESSERA earth observation behind the Data Firewall." },
      { sel: "#hearing", t: "7 · Public Hearing & IT-Cell Defense", b: "See how paraphrased bot floods collapse into unique verified facts and test the live merge-key checker." },
    ],
  };

  /* ------------------------------------------------------------------ */
  /* Tooltip popover                                                     */
  /* ------------------------------------------------------------------ */
  let pop = null;
  let popAnchor = null;
  let pinned = false;
  let hideTimer = null;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }

  function ensurePop() {
    if (pop) return pop;
    pop = document.createElement("div");
    pop.id = "iodHelpPopover";
    pop.className = "help-pop hidden";
    pop.setAttribute("role", "tooltip");
    pop.addEventListener("mouseenter", () => clearTimeout(hideTimer));
    pop.addEventListener("mouseleave", () => {
      if (!pinned) scheduleHide();
    });
    document.body.appendChild(pop);
    return pop;
  }

  function entryFor(key, fallback) {
    if (G[key]) return G[key];
    return { t: fallback || "", d: key };
  }

  function showTip(anchor, key, opts) {
    opts = opts || {};
    const p = ensurePop();
    const e = entryFor(key, anchor.getAttribute("aria-label"));
    p.innerHTML =
      `${e.t ? `<div class="help-pop-title">${esc(e.t)}</div>` : ""}<div class="help-pop-body">${esc(e.d)}</div>` +
      (e.more ? `<a class="help-pop-more" href="${esc(e.more)}">Learn more →</a>` : "");
    p.classList.remove("hidden");
    popAnchor = anchor;
    anchor.setAttribute("aria-describedby", "iodHelpPopover");
    anchor.setAttribute("aria-expanded", "true");
    pinned = !!opts.pin;
    position(anchor, p);
  }

  function position(anchor, p) {
    const r = anchor.getBoundingClientRect();
    p.style.left = "0px";
    p.style.top = "0px";
    const pw = p.offsetWidth;
    const ph = p.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = r.left + r.width / 2 - pw / 2;
    left = Math.max(8, Math.min(vw - pw - 8, left));
    let top = r.bottom + 8;
    let below = true;
    if (top + ph > vh - 8 && r.top - ph - 8 > 8) {
      top = r.top - ph - 8;
      below = false;
    }
    p.style.left = `${left + window.scrollX}px`;
    p.style.top = `${top + window.scrollY}px`;
    p.dataset.side = below ? "below" : "above";
    const arrowX = Math.max(12, Math.min(pw - 12, r.left + r.width / 2 - left));
    p.style.setProperty("--arrow-x", `${arrowX}px`);
  }

  function hideTip() {
    if (!pop) return;
    pop.classList.add("hidden");
    if (popAnchor) {
      popAnchor.removeAttribute("aria-describedby");
      popAnchor.setAttribute("aria-expanded", "false");
    }
    popAnchor = null;
    pinned = false;
  }

  function scheduleHide() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hideTip, 160);
  }

  function decorate(root) {
    (root || document).querySelectorAll("[data-help]:not([data-help-ready])").forEach((el) => {
      el.setAttribute("data-help-ready", "1");
      const key = el.getAttribute("data-help");
      const e = entryFor(key);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "help-dot";
      btn.setAttribute("data-help-key", key);
      btn.setAttribute("aria-label", `What is “${e.t || key}”?`);
      btn.setAttribute("aria-expanded", "false");
      btn.textContent = "i";
      el.appendChild(btn);
    });
  }

  function wireTooltipEvents() {
    document.addEventListener("mouseover", (ev) => {
      const b = ev.target.closest && ev.target.closest(".help-dot");
      if (!b || pinned) return;
      clearTimeout(hideTimer);
      showTip(b, b.getAttribute("data-help-key"));
    });
    document.addEventListener("mouseout", (ev) => {
      const b = ev.target.closest && ev.target.closest(".help-dot");
      if (b && !pinned) scheduleHide();
    });
    document.addEventListener("focusin", (ev) => {
      const b = ev.target.closest && ev.target.closest(".help-dot");
      if (b) showTip(b, b.getAttribute("data-help-key"));
    });
    document.addEventListener("focusout", (ev) => {
      const b = ev.target.closest && ev.target.closest(".help-dot");
      if (b && !pinned) scheduleHide();
    });
    document.addEventListener(
      "click",
      (ev) => {
        const b = ev.target.closest && ev.target.closest(".help-dot");
        if (b) {
          ev.preventDefault();
          ev.stopPropagation();
          if (popAnchor === b && pinned) hideTip();
          else showTip(b, b.getAttribute("data-help-key"), { pin: true });
          return;
        }
        if (pop && !pop.contains(ev.target)) hideTip();
      },
      true
    );
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        hideTip();
        closeDrawer();
        endTour();
      }
    });
    window.addEventListener("resize", () => {
      if (popAnchor && pop && !pop.classList.contains("hidden")) position(popAnchor, pop);
    });
    window.addEventListener(
      "scroll",
      () => {
        if (popAnchor && pop && !pop.classList.contains("hidden")) {
          if (pinned) position(popAnchor, pop);
          else hideTip();
        }
      },
      { passive: true }
    );
  }

  /* ------------------------------------------------------------------ */
  /* Help drawer                                                         */
  /* ------------------------------------------------------------------ */
  let drawer = null;
  let lastFocus = null;

  function context() {
    if (typeof window.IOD_HELP_CONTEXT === "function") {
      try {
        const c = window.IOD_HELP_CONTEXT();
        if (c) return c;
      } catch (e) {
        /* fall through */
      }
    }
    if (document.body.classList.contains("hiw-page")) {
      return { key: "hiw" };
    }
    const billStateView = document.getElementById("billStateView");
    if (billStateView) {
      return { key: !billStateView.classList.contains("hidden") ? "bill_state" : "bill_india" };
    }
    const stateView = document.getElementById("stateView");
    const key = stateView && !stateView.classList.contains("hidden") ? "state" : "india";
    return { key };
  }

  function buildDrawer() {
    if (drawer) return drawer;
    drawer = document.createElement("aside");
    drawer.id = "iodHelpDrawer";
    drawer.className = "help-drawer";
    drawer.setAttribute("role", "dialog");
    drawer.setAttribute("aria-modal", "false");
    drawer.setAttribute("aria-labelledby", "iodHelpTitle");
    drawer.setAttribute("aria-hidden", "true");
    drawer.innerHTML = `
      <div class="help-drawer-head">
        <div>
          <div class="eyebrow">Help &amp; Guides</div>
          <h2 id="iodHelpTitle">How can we help?</h2>
        </div>
        <button type="button" class="help-close" id="iodHelpClose" aria-label="Close help">✕</button>
      </div>
      <div class="help-tabs" role="tablist">
        <button type="button" role="tab" class="active" data-help-tab="guides">How-to</button>
        <button type="button" role="tab" data-help-tab="glossary">Glossary</button>
        <button type="button" role="tab" data-help-tab="learn">Learn</button>
      </div>
      <div class="help-drawer-body">
        <div data-help-pane="guides"></div>
        <div data-help-pane="glossary" class="hidden">
          <input type="search" class="help-search" id="iodHelpSearch" placeholder="Search terms (e.g. bond, quota, panchayat)…" aria-label="Search glossary">
          <dl class="help-gloss" id="iodHelpGloss"></dl>
        </div>
        <div data-help-pane="learn" class="hidden">
          <a class="help-learn-card" href="${HIW}#what-is-constituency"><strong>1 · What Is a Constituency &amp; Civic Link Costs?</strong><span>Human ecology, tacit knowhow, and why keeping living valleys whole matters.</span></a>
          <a class="help-learn-card" href="${HIW}#constituencyTheatre"><strong>1b · Live 36-State Visual Walkthrough (8 Chapters)</strong><span>Pick any of 36 states &amp; UTs and watch its real boundaries build live.</span></a>
          <a class="help-learn-card" href="${HIW}#start"><strong>2 · The starting point</strong><span>8 steps from villages to seats, in plain language.</span></a>
          <a class="help-learn-card" href="${HIW}#inputs"><strong>3 · What goes in — and what never does</strong><span>Every input, what it decides, and the data firewall.</span></a>
          <a class="help-learn-card" href="${HIW}#who"><strong>4 · Who ends up in the same constituency?</strong><span>Bonds, barriers and the Bond Calculator.</span></a>
          <a class="help-learn-card" href="${HIW}#districts"><strong>4b · Seats, districts &amp; markets</strong><span>How district lines and seat counts shape ACs.</span></a>
          <a class="help-learn-card" href="${HIW}#lab"><strong>5 · What-If Geography Lab</strong><span>Move a school, build a canal, let families migrate — and see what changes.</span></a>
          <a class="help-learn-card" href="${HIW}#future-data"><strong>7 · Why rules aren't random &amp; TESSERA 10m</strong><span>How open satellite &amp; civic data makes constituencies even richer.</span></a>
          <a class="help-learn-card" href="${HIW}#hearing"><strong>8 · Public Hearing &amp; IT-Cell Defense</strong><span>How coordinated bot floods collapse and how duplicates are merged.</span></a>
        </div>
      </div>
      <div class="help-drawer-foot" id="iodHelpFoot"></div>`;
    document.body.appendChild(drawer);
    drawer.querySelector("#iodHelpClose").addEventListener("click", closeDrawer);
    drawer.querySelectorAll("[data-help-tab]").forEach((b) =>
      b.addEventListener("click", () => {
        drawer.querySelectorAll("[data-help-tab]").forEach((x) => x.classList.toggle("active", x === b));
        drawer.querySelectorAll("[data-help-pane]").forEach((p) => p.classList.toggle("hidden", p.dataset.helpPane !== b.dataset.helpTab));
        if (b.dataset.helpTab === "glossary") drawer.querySelector("#iodHelpSearch").focus();
      })
    );
    drawer.querySelector("#iodHelpSearch").addEventListener("input", (e) => renderGlossary(e.target.value));
    renderGlossary("");
    return drawer;
  }

  function renderGlossary(filter) {
    const f = String(filter || "").toLowerCase().trim();
    const el = drawer.querySelector("#iodHelpGloss");
    const keys = Object.keys(G)
      .filter((k) => !/^status_|^hearing_|^esre_/.test(k) || f)
      .filter((k) => !f || G[k].t.toLowerCase().includes(f) || G[k].d.toLowerCase().includes(f))
      .sort((a, b) => G[a].t.localeCompare(G[b].t));
    el.innerHTML = keys.length
      ? keys
          .map(
            (k) =>
              `<dt>${esc(G[k].t)}</dt><dd>${esc(G[k].d)}${G[k].more ? ` <a href="${esc(G[k].more)}">More →</a>` : ""}</dd>`
          )
          .join("")
      : `<p class="muted">No matching terms.</p>`;
  }

  function renderGuides() {
    const c = context();
    const guides = c.guides || GUIDES[c.key] || GUIDES.india;
    const pane = drawer.querySelector('[data-help-pane="guides"]');
    pane.innerHTML = guides
      .map(
        (g, i) => `
        <details class="help-guide" ${i === 0 ? "open" : ""}>
          <summary>${esc(g.t)}</summary>
          <ol>${g.s.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
          ${g.link ? `<a class="help-guide-link" href="${esc(g.link[0])}">${esc(g.link[1])} →</a>` : ""}
        </details>`
      )
      .join("");
    const tour = c.tour || TOURS[c.key];
    const foot = drawer.querySelector("#iodHelpFoot");
    foot.innerHTML = tour
      ? `<button type="button" class="btn-dl primary" id="iodHelpTourBtn">▶ Take a 1-minute tour of this screen</button>`
      : `<a class="btn-dl primary" href="${HIW}">Open the full How It Works page →</a>`;
    const tb = foot.querySelector("#iodHelpTourBtn");
    if (tb)
      tb.addEventListener("click", () => {
        closeDrawer();
        startTour(tour);
      });
  }

  function openDrawer(tab) {
    buildDrawer();
    renderGuides();
    lastFocus = document.activeElement;
    drawer.classList.add("open");
    drawer.setAttribute("aria-hidden", "false");
    if (tab) {
      const b = drawer.querySelector(`[data-help-tab="${tab}"]`);
      if (b) b.click();
    }
    setTimeout(() => drawer.querySelector("#iodHelpClose").focus(), 30);
  }

  function closeDrawer() {
    if (!drawer || !drawer.classList.contains("open")) return;
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* ------------------------------------------------------------------ */
  /* Guided tour                                                         */
  /* ------------------------------------------------------------------ */
  let tourLayer = null;
  let tourSteps = [];
  let tourIdx = 0;

  function startTour(steps) {
    tourSteps = (steps || []).filter((s) => {
      const el = document.querySelector(s.sel);
      return el && el.offsetParent !== null;
    });
    if (!tourSteps.length) return;
    tourIdx = 0;
    if (!tourLayer) {
      tourLayer = document.createElement("div");
      tourLayer.className = "tour-layer";
      tourLayer.innerHTML = `<div class="tour-hole"></div>
        <div class="tour-card" role="dialog" aria-live="polite">
          <div class="tour-count"></div>
          <div class="tour-title"></div>
          <div class="tour-body"></div>
          <div class="tour-actions">
            <button type="button" class="btn-dl ghost" data-tour="end">Skip</button>
            <span style="flex:1"></span>
            <button type="button" class="btn-dl" data-tour="prev">← Back</button>
            <button type="button" class="btn-dl primary" data-tour="next">Next →</button>
          </div>
        </div>`;
      document.body.appendChild(tourLayer);
      tourLayer.addEventListener("click", (ev) => {
        const a = ev.target.getAttribute && ev.target.getAttribute("data-tour");
        if (a === "end") endTour();
        if (a === "prev") showStep(tourIdx - 1);
        if (a === "next") showStep(tourIdx + 1);
      });
      window.addEventListener("resize", () => tourLayer && !tourLayer.classList.contains("hidden") && showStep(tourIdx));
    }
    tourLayer.classList.remove("hidden");
    showStep(0);
  }

  function showStep(i) {
    if (i < 0) return;
    if (i >= tourSteps.length) return endTour();
    tourIdx = i;
    const s = tourSteps[i];
    const el = document.querySelector(s.sel);
    if (!el) return showStep(i + 1);
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => {
      const r = el.getBoundingClientRect();
      const hole = tourLayer.querySelector(".tour-hole");
      const pad = 6;
      hole.style.left = `${r.left - pad}px`;
      hole.style.top = `${r.top - pad}px`;
      hole.style.width = `${r.width + pad * 2}px`;
      hole.style.height = `${Math.min(r.height + pad * 2, window.innerHeight - 20)}px`;
      const card = tourLayer.querySelector(".tour-card");
      card.querySelector(".tour-count").textContent = `Step ${i + 1} of ${tourSteps.length}`;
      card.querySelector(".tour-title").textContent = s.t;
      card.querySelector(".tour-body").textContent = s.b;
      card.querySelector('[data-tour="prev"]').disabled = i === 0;
      card.querySelector('[data-tour="next"]').textContent = i === tourSteps.length - 1 ? "Finish ✓" : "Next →";
      const cw = Math.min(340, window.innerWidth - 24);
      card.style.width = `${cw}px`;
      let top = r.bottom + 14;
      if (top + 190 > window.innerHeight) top = Math.max(12, r.top - 200);
      let left = Math.max(12, Math.min(window.innerWidth - cw - 12, r.left));
      card.style.top = `${top}px`;
      card.style.left = `${left}px`;
      card.querySelector('[data-tour="next"]').focus();
    }, 380);
  }

  function endTour() {
    if (tourLayer) tourLayer.classList.add("hidden");
  }

  /* ------------------------------------------------------------------ */
  /* Boot                                                                */
  /* ------------------------------------------------------------------ */
  function boot() {
    decorate(document);
    wireTooltipEvents();
    document.addEventListener("click", (ev) => {
      const o = ev.target.closest && ev.target.closest("[data-open-help]");
      if (o) {
        ev.preventDefault();
        openDrawer(o.getAttribute("data-open-help") || undefined);
      }
      const t = ev.target.closest && ev.target.closest("[data-start-tour]");
      if (t) {
        ev.preventDefault();
        startTour(TOURS[t.getAttribute("data-start-tour")] || context().tour || TOURS[context().key]);
      }
    });
    let pending = null;
    const mo = new MutationObserver(() => {
      if (pending) return;
      pending = setTimeout(() => {
        pending = null;
        decorate(document);
      }, 120);
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  window.IODHelp = { GLOSSARY: G, GUIDES, TOURS, decorate, showTip, hideTip, openDrawer, closeDrawer, startTour };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
