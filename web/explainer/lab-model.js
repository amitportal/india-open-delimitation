// Pure domain model for the 8-chapter citizen explainer (no DOM or WebGL dependencies).

export const TARGET = 200000;
export const TOLERANCE_PCT = 10;

export const CHAPTERS = [
  [
    "Neighbours",
    "Who speaks for both villages?",
    "A constituency is an area whose voters elect one representative. Rampur and Devpur share a mandi, or market. When the bridge needs repairs, will both villages take the problem to the same person?",
    "Drawing constituency boundaries is called delimitation. In this experiment, people agree on public rules first. The software then applies them to every village.",
  ],
  [
    "Boundary",
    "What does a line change?",
    "Follow the dashed line. Along the river, it separates Devpur from the market. Beyond Devpur, it keeps both villages together. The bus route stays exactly the same.",
    "The effort of coordinating across a boundary is one example of a civic link cost.",
  ],
  [
    "Bridge",
    "What if the bridge closes?",
    "On a flat map the villages still look close. Take away the only crossing and the bus from Devpur can no longer reach the market. The project checks which places are connected by usable routes.",
    "A verified crossing changes the evidence used in a future run. It doesn’t decide the boundary on its own.",
  ],
  [
    "Population",
    "How many people share a seat?",
    "Imagine two neighbouring Assembly seats with four lakh residents between them. Each elects one MLA. Can both come within 10% of two lakh people without splitting a village?",
    "Try assigning the border village to either side. Its 30,000 residents move together on the map.",
  ],
  [
    "Distance",
    "When can a smaller seat make sense?",
    "In the Himachal Pradesh experiment, Lahaul and Spiti has just 31,564 residents. In the worst season, the model puts travel at nearly ten hours. A small seat needs to pass all four tests.",
    "Try Kinnaur. The test asks how many residents would come from outside the district if the seat grew to 1,80,000 people. The threshold here is 65%.",
  ],
  [
    "Grouping",
    "How do local seats fit together?",
    "Voters choose a member of the state Assembly (MLA) and a member of Parliament (MP). Each colour groups whole neighbouring Assembly seats into one proposed Lok Sabha seat.",
    "In Himachal Pradesh, six groups have five seats each. Mandi North-East has six because it includes the smaller Lahaul and Spiti seat.",
  ],
  [
    "Hearing",
    "What can a resident change?",
    "Suppose the map misses a new bridge. Residents can report it for verification. A request to help a party win is excluded. Sending the same report many times gives it no extra weight.",
    "Checked by the project's live 13-language parser in preview mode — nothing is saved or published.",
  ],
  [
    "Results",
    "What would change in your state?",
    "Compare the project’s baseline with its proposal using 2011 Census counts, then see the estimate for 2026. These are research scenarios. They do not change anyone’s constituency.",
    "The project excludes vote totals and party preferences. It records a digital fingerprint of the boundaries before applying reservation rules, so anyone can check a rerun.",
  ],
].map(([label, title, narration, tip], i) => ({
  index: i,
  label,
  shortLabel: `${i + 1} ${label}`,
  title,
  narration,
  tip,
  durationSec: 17,
  formulaFallback: `Chapter 0${i + 1} / 08`,
}));

export const REPORT_EXAMPLES = [
  ["Bridge", "सुपौल जिले में कोसी नदी पर नया पक्का सड़क पुल बन चुका है।"],
  ["Hospital", "அருகிலுள்ள அரசு மருத்துவமனைக்கு எங்கள் ஊராட்சியிலிருந்து தினமும் செல்கிறோம்."],
  ["Party request", "Move this village so our party wins."],
  ["5,000 copies", "5,000 duplicate reports of the same bridge."],
];

export function populationSplit(share) {
  const moved = Math.round(30000 * share);
  return [170000 + moved, 230000 - moved];
}

export function withinTolerance(n, target = TARGET, tolerancePct = TOLERANCE_PCT) {
  return Math.abs(n - target) <= target * (tolerancePct / 100);
}

export function classifyOffline(text, palette = { mint: "#68e4c4", gold: "#ffd06d", red: "#ff836d" }) {
  const value = String(text || "");
  if (
    /\b(mla|mp|party|votes?|incumbent|bjp|congress|muslim|hindu|caste|religion|win|wins|opposition)\b/i.test(value)
  ) {
    return {
      verdict: "Exclude",
      reason: "Political preferences and identity do not determine boundaries.",
      tone: "red",
      color: palette.red,
    };
  }
  if (/duplicate|copies/i.test(value)) {
    return {
      verdict: "Merge reports",
      reason: "Repeated reports of the same crossing count as one claim.",
      tone: "gold",
      color: palette.gold,
    };
  }
  if (/bridge|hospital|school|clinic|market|canal|ferry|पुल|மருத்துவமனை/i.test(value)) {
    return {
      verdict: "Check the evidence",
      reason: "A public service or crossing can be checked against local records.",
      tone: "mint",
      color: palette.mint,
    };
  }
  return {
    verdict: "Needs review",
    reason: "This offline keyword fallback cannot classify the report.",
    tone: "gold",
    color: palette.gold,
  };
}

function fmtNum(n) {
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(1)));
}

function fmtPct(share) {
  return `${Math.round(Number(share) * 100)}%`;
}

export function esreRows(district, thresholds) {
  const t = thresholds || {};
  return [
    {
      label: "People per km² / frontier land",
      value: `${district.density} / ${district.frontier_pct}%`,
      pass: Boolean(district.gates[0]),
      rule:
        t.max_density_per_km2 !== undefined && t.min_frontier_lulc_share !== undefined
          ? `≤ ${fmtNum(t.max_density_per_km2)} / ≥ ${fmtPct(t.min_frontier_lulc_share)}`
          : "",
    },
    {
      label: "Travel / year-round routes",
      value: `${district.travel_min} min / ${district.corridors}`,
      pass: Boolean(district.gates[1]),
      rule:
        t.min_worst_season_travel_minutes !== undefined && t.max_all_weather_corridors !== undefined
          ? `≥ ${fmtNum(t.min_worst_season_travel_minutes)} min / ≤ ${t.max_all_weather_corridors}`
          : "",
    },
    {
      label: "Natural barriers",
      value: `${district.barrier_pct}%`,
      pass: Boolean(district.gates[2]),
      rule: t.min_boundary_barrier_share !== undefined ? `≥ ${fmtPct(t.min_boundary_barrier_share)}` : "",
    },
    {
      label: "Outside share if merged",
      value: `${district.domination_pct}%`,
      pass: Boolean(district.gates[3]),
      rule: t.min_external_domination_share !== undefined ? `≥ ${fmtPct(t.min_external_domination_share)}` : "",
    },
  ];
}

export function esreRuleText(thresholds) {
  const t = thresholds || {
    max_density_per_km2: 25,
    min_frontier_lulc_share: 0.6,
    min_worst_season_travel_minutes: 180,
    max_all_weather_corridors: 2,
    min_boundary_barrier_share: 0.7,
    min_external_domination_share: 0.65,
  };
  const mins = Number(t.min_worst_season_travel_minutes);
  const hours = mins / 60;
  const hoursLabel = Number.isInteger(hours) ? `${hours} hours` : `${hours.toFixed(1)} hours`;
  return [
    `In this model, a small district must have at most ${fmtNum(t.max_density_per_km2)} people per km² and at least ${fmtPct(t.min_frontier_lulc_share)} frontier terrain. Worst-season travel must take at least ${fmtNum(mins)} minutes (${hoursLabel}), with at most ${t.max_all_weather_corridors} year-round routes.`,
    `Natural barriers must cover at least ${fmtPct(t.min_boundary_barrier_share)} of the border. At least ${fmtPct(t.min_external_domination_share)} of the people in a combined seat would have to live outside the district.`,
  ];
}
