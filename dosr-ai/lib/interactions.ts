// Interaction / conflict database + the stack analyzer. Ported verbatim from
// the web build (App.jsx.txt:8557-8836, 4533-4678). Pure logic, no React.
import { LIBRARY, CATEGORIES } from './compounds';
import { COMPOUND_DETAILS } from './compoundDetails';
import type { Protocol } from './AppDataContext';

export type Severity = 'high' | 'medium' | 'low';

export type Interaction = {
  id: string;
  severity: Severity;
  match: (names: string[], ctx?: { labs?: Record<string, any> }) => boolean;
  title: string;
  detail: string;
  counter: string;
  related: string[];
  category?: 'supplement' | 'timing';
  timingHours?: number;
};

// severity: high (blocks/strong warning), medium (caution), low (info).
export const INTERACTIONS: Interaction[] = [
  {
    id: '19nor_prolactin',
    severity: 'medium',
    match: (names) => names.some((n) => /Trenbolone|Nandrolone|Deca|NPP/i.test(n)),
    title: '19-nor → prolactin elevation',
    detail:
      '19-nor compounds (tren, deca, NPP) raise prolactin. Bring cabergoline or P5P on hand and consider blood test ~4 weeks in.',
    counter: 'Cabergoline 0.25mg twice weekly if symptomatic.',
    related: ['Trenbolone', 'Nandrolone', 'Cabergoline'],
  },
  {
    id: 'pde5_nitrates',
    severity: 'high',
    match: (names) => names.some((n) => /Sildenafil|Tadalafil|Vardenafil|Avanafil/i.test(n)),
    title: 'PDE5 inhibitor + nitrates — ABSOLUTE contraindication',
    detail:
      'Combining a PDE5 inhibitor (sildenafil/tadalafil) with ANY nitrate or nitrite — prescription nitroglycerin, isosorbide mono-/dinitrate, OR recreational poppers/amyl nitrite — can cause life-threatening hypotension (FDA absolute contraindication). No nitrate is tracked in this app, so this is a standing warning whenever a PDE5 inhibitor is in your stack.',
    counter:
      'Wait ≥24 hours after sildenafil (≥48 hours after tadalafil) before any nitrate or popper exposure. If you have chest pain or take prescribed nitrates, do not use a PDE5 inhibitor.',
    related: ['Sildenafil', 'Tadalafil'],
  },
  {
    id: 'aas_lipids',
    severity: 'high',
    match: (names, ctx) => {
      const aas = names.some((n) =>
        /Trenbolone|Anavar|Winstrol|Anadrol|Dianabol|Superdrol|Halotestin|Test/i.test(n),
      );
      const hdlLow = ctx?.labs?.hdl != null && ctx.labs.hdl < 40;
      return aas && hdlLow;
    },
    title: 'AAS on already-low HDL',
    detail:
      'Your latest HDL is below the reference floor. AAS (especially orals + tren) further crash HDL. Address lipids first.',
    counter:
      'Add omega-3 (4g EPA+DHA), niacin (slow titrate), increase Zone 2 cardio. Recheck lipids in 6 weeks.',
    related: ['Trenbolone', 'Anavar', 'Winstrol'],
  },
  {
    id: 'oral_liver',
    severity: 'high',
    match: (names) =>
      names.filter((n) => /Anadrol|Dianabol|Winstrol|Halotestin|Superdrol|Turinabol|Anavar/i.test(n))
        .length >= 2,
    title: 'Multiple 17α-alkylated orals',
    detail: 'Stacking two or more orals magnifies hepatotoxicity. Liver enzymes will rise.',
    counter:
      'TUDCA 500mg daily + NAC 1200mg daily. Recheck ALT/AST/GGT mid-cycle. Avoid alcohol entirely.',
    related: ['TUDCA', 'NAC'],
  },
  {
    id: 'test_no_ai_awareness',
    severity: 'low',
    match: (names) => {
      const test = names.some((n) => /Testosterone|Sustanon/i.test(n));
      const hasAI = names.some((n) => /Anastrozole|Aromasin|Letrozole|Exemestane/i.test(n));
      return test && !hasAI;
    },
    title: 'Testosterone without AI on standby',
    detail:
      'Most TRT/cycle users tolerate test fine without an AI, but having one available is wise if E2 symptoms appear.',
    counter: "Have anastrozole 0.25mg or aromasin 12.5mg available. Don't dose blind — use bloods.",
    related: ['Anastrozole', 'Exemestane'],
  },
  {
    id: 'glp1_insulin',
    severity: 'high',
    match: (names) => {
      const glp = names.some((n) =>
        /Semaglutide|Tirzepatide|Liraglutide|Retatrutide|Dulaglutide/i.test(n),
      );
      const ins = names.some((n) => /Insulin|Humalog|Humulin/i.test(n));
      return glp && ins;
    },
    title: 'GLP-1 + insulin',
    detail: "GLP-1 agonists potentiate insulin's hypoglycemic effect. Severe hypoglycemia risk.",
    counter: 'Reduce insulin dose. Discuss with your prescriber. Carry rescue glucose.',
    related: [],
  },
  {
    id: 'tren_cardio',
    severity: 'medium',
    match: (names) => names.some((n) => /Trenbolone/i.test(n)),
    title: 'Trenbolone — cardiovascular strain',
    detail:
      'Tren tanks cardio capacity, raises BP, and impairs endothelial function. Track BP weekly.',
    counter: 'Telmisartan 40-80mg, citrulline malate, cardio. Stop tren if resting BP exceeds 140/90.',
    related: ['Telmisartan'],
  },
  {
    id: 'pt141_bp',
    severity: 'medium',
    match: (names) => names.some((n) => /PT-141|Bremelanotide/i.test(n)),
    title: 'PT-141 — transient BP rise',
    detail: 'PT-141 causes brief but real blood pressure spikes. Caution if hypertensive.',
    counter: 'Start at 0.5mg test dose. Avoid stacking with other vasoactive compounds same day.',
    related: [],
  },
  {
    id: 'modafinil_caffeine',
    severity: 'low',
    match: (names) => names.some((n) => /Modafinil/i.test(n)),
    title: 'Modafinil — stimulant stacking',
    detail:
      'Combining modafinil with caffeine can cause overstimulation, anxiety, and tachycardia. Pre-workout stims compound this.',
    counter: 'Halve caffeine intake on modafinil days.',
    related: [],
  },
  {
    id: 'caber_dopa',
    severity: 'medium',
    match: (names) => names.some((n) => /Cabergoline/i.test(n)),
    title: 'Cabergoline — orthostatic hypotension',
    detail:
      'Caber lowers BP and can cause dizziness/nausea on first doses. Take with food before bed.',
    counter: 'Start at 0.125mg. Hydrate. Take at night your first 2 doses.',
    related: [],
  },
  {
    id: 'finasteride_dhts',
    severity: 'low',
    match: (names) => {
      const fin = names.some((n) => /Finasteride|Dutasteride/i.test(n));
      const dht = names.some((n) => /Anavar|Masteron|Proviron|Winstrol|Primobolan/i.test(n));
      return fin && dht;
    },
    title: 'Finasteride + DHT-derived AAS',
    detail:
      'Finasteride only blocks 5-AR conversion of test → DHT. Direct DHT-derivatives bypass it entirely. Hair shedding may still occur.',
    counter:
      'Topical antiandrogens (RU58841, pyrilutamide) have stronger evidence for hair retention during DHT-derivative cycles.',
    related: [],
  },
  {
    id: 'insulin_aas',
    severity: 'medium',
    match: (names) => {
      const ins = names.some((n) => /Insulin|Humalog|Humulin/i.test(n));
      const aas = names.some((n) => /Trenbolone|Test|Nandrolone|Anadrol|Dianabol/i.test(n));
      return ins && aas;
    },
    title: 'Insulin + AAS — glucose volatility',
    detail:
      'AAS blunt insulin sensitivity differently per compound. Tren is the worst offender. Insulin dosing predictability suffers.',
    counter: 'Test glucose more frequently (CGM ideal). Lower insulin doses on tren cycles.',
    related: [],
  },
  {
    id: 'sarm_liver',
    severity: 'medium',
    match: (names) => names.filter((n) => /RAD-140|YK-11|S23|LGD-4033/i.test(n)).length >= 1,
    title: 'Hepatotoxic SARMs in stack',
    detail:
      'RAD-140, YK-11, and S23 have documented hepatotoxicity. LGD-4033 less so but still measurable.',
    counter: 'TUDCA 500mg daily during cycle. Liver panel mid- and post-cycle.',
    related: ['TUDCA'],
  },
  {
    id: 'stim_sleep',
    severity: 'low',
    match: (names) => {
      const stim = names.some((n) => /Modafinil/i.test(n));
      const sleep = names.some((n) => /DSIP|Apigenin/i.test(n));
      return stim && sleep;
    },
    title: 'Timing: stimulant + sleep peptides',
    detail:
      "Modafinil's half-life is ~13h. Taking it after noon will fight your sleep peptide protocol.",
    counter: 'Modafinil before 11am only. Sleep peptides 30-60 min pre-bed.',
    related: [],
  },
  {
    id: 't3_aas',
    severity: 'low',
    match: (names) => names.some((n) => /T3|Liothyronine/i.test(n)),
    title: 'T3 — protein turnover',
    detail:
      'T3 burns through muscle as readily as fat in a deficit. Always run with AAS or test base.',
    counter: "Higher protein intake. Don't run T3 in a clean PCT or natty phase.",
    related: [],
  },
  // ── Drug ↔ supplement ──
  {
    id: 'levo_calcium_iron',
    severity: 'medium',
    category: 'supplement',
    match: (names) => names.some((n) => /Levothyroxine|T4|Synthroid/i.test(n)),
    title: 'Levothyroxine ↔ calcium/iron',
    detail:
      'Calcium, iron, and magnesium supplements bind T4 in the gut and crash absorption.',
    counter:
      'Take T4 on an empty stomach. Separate any calcium/iron/Mg supplement by at least 4 hours.',
    timingHours: 4,
    related: [],
  },
  {
    id: 'sjw_ssri',
    severity: 'high',
    category: 'supplement',
    match: (names) => {
      const sjw = names.some((n) => /St\.?\s*John'?s\s*Wort|Hypericum/i.test(n));
      const ssri = names.some((n) =>
        /Sertraline|Fluoxetine|Escitalopram|Paroxetine|SSRI|MAOI/i.test(n),
      );
      return sjw && ssri;
    },
    title: "St. John's Wort + SSRI",
    detail:
      "St. John's Wort is serotonergic. Combined with an SSRI/MAOI you risk serotonin syndrome (high HR, agitation, hyperthermia).",
    counter: 'Do not combine. Discontinue one and wait 2 weeks before starting the other.',
    related: [],
  },
  {
    id: 'grapefruit_statin',
    severity: 'medium',
    category: 'supplement',
    match: (names) =>
      names.some((n) => /Statin|Atorvastatin|Simvastatin|Lovastatin|Tadalafil|Sildenafil/i.test(n)),
    title: 'Grapefruit ↔ CYP3A4 substrates',
    detail:
      'Grapefruit juice inhibits CYP3A4 and can dramatically increase plasma levels of statins, tadalafil, sildenafil, and many calcium-channel blockers.',
    counter:
      'Avoid grapefruit and grapefruit juice while on these compounds. Pomelo and Seville orange behave similarly.',
    related: [],
  },
  {
    id: 'omega_aas_lipids',
    severity: 'low',
    category: 'supplement',
    match: (names) =>
      names.some((n) => /Trenbolone|Anavar|Winstrol|Anadrol|Dianabol|Superdrol/i.test(n)),
    title: 'Omega-3 supports AAS lipid panels',
    detail:
      'AAS — particularly orals and tren — crash HDL and raise LDL. EPA/DHA blunts the damage modestly.',
    counter:
      "4 g combined EPA+DHA daily during cycle. Doesn't replace lifestyle/cardio, but measurable benefit on bloodwork.",
    related: ['Omega-3'],
  },
  {
    id: 'vitk_warfarin',
    severity: 'high',
    category: 'supplement',
    match: (names) => names.some((n) => /Warfarin|Coumadin/i.test(n)),
    title: 'Vitamin K ↔ warfarin',
    detail:
      "Vitamin K supplements (and large amounts of leafy greens) reverse warfarin's anticoagulant effect.",
    counter:
      'Keep dietary vitamin K consistent week-to-week. Discuss any K supplement with your prescriber before starting.',
    related: [],
  },
  {
    id: 'melatonin_bp',
    severity: 'low',
    category: 'supplement',
    match: (names) =>
      names.some((n) => /Melatonin/i.test(n)) &&
      names.some((n) => /Lisinopril|Telmisartan|Losartan|Amlodipine/i.test(n)),
    title: 'Melatonin + antihypertensive',
    detail:
      'Melatonin can potentiate BP medications, occasionally producing morning hypotension or dizziness on standing.',
    counter:
      'Start melatonin at 0.3-1 mg, not 5-10 mg. Hold rails when getting up at night for the first week.',
    related: [],
  },
  // ── Timing ──
  {
    id: 'timing_cjc_food',
    severity: 'low',
    category: 'timing',
    match: (names) =>
      names.some((n) => /CJC-1295|Ipamorelin|GHRP|Sermorelin|Tesamorelin/i.test(n)),
    title: 'Timing: GH secretagogues and food',
    detail:
      'Carbohydrates and fats blunt GH pulse from secretagogues. Insulin (post-meal) directly suppresses the pulse.',
    counter:
      'Inject 30 min before food, or 2+ hours after a meal. Avoid carbs in the hour after dosing.',
    timingHours: 2,
    related: [],
  },
  {
    id: 'timing_modafinil_sleep',
    severity: 'medium',
    category: 'timing',
    match: (names) => names.some((n) => /Modafinil|Armodafinil/i.test(n)),
    title: 'Timing: Modafinil cutoff',
    detail:
      "Modafinil's half-life is ~13 h. Dosing after noon will fight sleep onset and degrade quality.",
    counter: 'Dose before 11 AM. Never within 12 h of bedtime.',
    timingHours: 12,
    related: [],
  },
  {
    id: 'timing_thyroid_coffee',
    severity: 'medium',
    category: 'timing',
    match: (names) => names.some((n) => /Levothyroxine|T4|Synthroid|T3|Liothyronine/i.test(n)),
    title: 'Timing: thyroid hormone & coffee',
    detail: 'Coffee reduces T4 absorption by up to 30% if taken too close to dosing.',
    counter: 'Take thyroid hormone on waking. Wait 60 min before coffee or food.',
    timingHours: 1,
    related: [],
  },
  {
    id: 'timing_19nor_caber',
    severity: 'low',
    category: 'timing',
    match: (names) => {
      const nor = names.some((n) => /Trenbolone|Nandrolone|Deca|NPP/i.test(n));
      const cab = names.some((n) => /Cabergoline/i.test(n));
      return nor && cab;
    },
    title: 'Timing: cabergoline dosing',
    detail:
      'Caber is most tolerable at night with food because of its hypotensive and nausea profile.',
    counter: "Take cabergoline before bed, with a small snack. Don't dose pre-workout.",
    related: [],
  },
  {
    id: 'timing_dsip_evening',
    severity: 'low',
    category: 'timing',
    match: (names) => names.some((n) => /DSIP|Apigenin|Glycine/i.test(n)),
    title: 'Timing: sleep peptides',
    detail:
      'DSIP and similar sleep peptides act on the descending leg of cortisol — early evening dosing fights anxiety, late dosing fights insomnia.',
    counter: "DSIP 30-60 min pre-bed. Don't co-dose with daytime stimulants.",
    timingHours: 1,
    related: [],
  },
  {
    id: 'timing_pt141_sex',
    severity: 'low',
    category: 'timing',
    match: (names) => names.some((n) => /PT-141|Bremelanotide/i.test(n)),
    title: 'Timing: PT-141 onset',
    detail: 'PT-141 takes 2-4 hours to peak; nasal forms slightly faster.',
    counter: 'Dose 2-4 h ahead of expected need. Avoid stacking same-day with other vasoactive compounds.',
    timingHours: 4,
    related: [],
  },
];

export const checkInteractions = (
  names: string[],
  ctx?: { labs?: Record<string, any> },
): Interaction[] => INTERACTIONS.filter((i) => i.match(names, ctx));

export type Counter = { compound: string; reason: string };

export const recommendCounters = (names: string[]): Counter[] => {
  const recs: Counter[] = [];
  if (names.some((n) => /Trenbolone|Nandrolone|Deca|NPP/i.test(n))) {
    recs.push({ compound: 'Cabergoline', reason: 'Prolactin control on 19-nor cycles' });
  }
  if (names.some((n) => /Anadrol|Dianabol|Winstrol|Halotestin|Superdrol/i.test(n))) {
    recs.push({ compound: 'TUDCA', reason: 'Liver protection during oral 17aa use' });
    recs.push({ compound: 'NAC', reason: 'Glutathione precursor for liver/oxidative stress' });
  }
  if (names.some((n) => /Testosterone|Sustanon/i.test(n)) && !names.some((n) => /HCG/i.test(n))) {
    recs.push({ compound: 'HCG', reason: 'Maintain testicular size and fertility on TRT' });
  }
  if (names.some((n) => /Trenbolone/i.test(n))) {
    recs.push({ compound: 'Telmisartan', reason: 'BP and metabolic support during tren' });
  }
  if (names.some((n) => /HGH \(Somatropin\)|MK-677|Ipamorelin/i.test(n))) {
    recs.push({
      compound: 'Metformin',
      reason: 'Insulin sensitivity counter on GH-elevating compounds',
    });
  }
  return recs;
};

export const sevColor = (s: Severity) =>
  s === 'high' ? '#fb7185' : s === 'medium' ? '#fbbf24' : '#22d3ee';
export const sevLabel = (s: Severity) =>
  s === 'high' ? 'Caution' : s === 'medium' ? 'Watch' : 'Note';
export const sevDim = (s: Severity) =>
  s === 'high'
    ? 'rgba(251,113,133,0.12)'
    : s === 'medium'
      ? 'rgba(251,191,36,0.12)'
      : 'rgba(34,211,238,0.12)';
export const sevLine = (s: Severity) =>
  s === 'high'
    ? 'rgba(251,113,133,0.32)'
    : s === 'medium'
      ? 'rgba(251,191,36,0.32)'
      : 'rgba(34,211,238,0.32)';

// ── Pattern-matched stack analyzer (App.jsx.txt:4533) ────────────────────────
export type StackConcern = { title: string; detail: string };
export type StackAnalysis = {
  verdict: string;
  verdictDetail: string;
  verdictColor: 'green' | 'amber' | 'red';
  composition: Record<string, number>;
  compositionNote: string;
  benefits: string[];
  sideEffects: string[];
  cycleLength: { weeks: number | string; note: string };
  concerns: StackConcern[];
};

export function analyzeStack(stack: Protocol): StackAnalysis {
  const items = Array.isArray(stack.items) ? stack.items : [];
  const compoundData = items.map((it) => ({
    ...it,
    lib: LIBRARY.find((c) => c.name === it.compound),
    details: COMPOUND_DETAILS[it.compound],
  }));

  const composition: Record<string, number> = {};
  compoundData.forEach((c) => {
    if (c.lib) composition[c.lib.cat] = (composition[c.lib.cat] || 0) + 1;
  });

  let compositionNote = '';
  if (Object.keys(composition).length === 1) {
    const onlyCat = Object.keys(composition)[0];
    compositionNote = `Single-category stack. All ${items.length} compound${
      items.length !== 1 ? 's are' : ' is'
    } ${onlyCat}-class — relatively focused profile.`;
  } else if (composition.aas && composition.peptide) {
    compositionNote =
      'Mixed AAS + peptide protocol. The peptides will support recovery and joint health while the steroids drive composition changes. Make sure your support compounds (AI, SERM, blood pressure mgmt) match the AAS load.';
  } else if (composition.peptide && composition.peptide >= 2) {
    compositionNote =
      "Multi-peptide stack. Watch for synergistic stacking on the GH axis if you've combined GHRPs and GHRH analogues — concentrations multiply, not add.";
  } else {
    compositionNote = `Mixed-class stack with ${
      Object.keys(composition).length
    } compound categories. Compounds may interact in non-obvious ways; review the specific concerns section below.`;
  }

  const allBenefits = compoundData.flatMap((c) => (c.details?.benefits || []).slice(0, 2));
  const benefits = [...new Set(allBenefits)].slice(0, 6);
  if (benefits.length === 0) {
    benefits.push(
      'Compound-specific effects not in our deep database — refer to the Library entries for each compound.',
    );
  }

  const allSideEffects = compoundData.flatMap((c) => (c.details?.sideEffects || []).slice(0, 2));
  const sideEffects = [...new Set(allSideEffects)].slice(0, 6);
  if (sideEffects.length === 0) {
    sideEffects.push("Refer to the Library entries for each compound's individual safety profile.");
  }

  const hasAAS = compoundData.some((c) => c.lib?.cat === 'aas');
  const hasSARM = compoundData.some((c) => c.lib?.cat === 'sarm');
  const hasGLP1 = compoundData.some((c) => c.lib?.cat === 'glp1');
  const hasGH = compoundData.some(
    (c) => c.compound === 'HGH (Somatropin)' || c.compound === 'IGF-1 LR3',
  );
  let cycleWeeks = 16;
  let cycleNote =
    'Peptide-only stacks can typically run for extended periods, though cycling 8-12 weeks on / 4 weeks off prevents receptor desensitization.';
  if (hasAAS) {
    cycleWeeks = 12;
    cycleNote =
      'Bounded by the AAS in this stack. Standard cycle length is 8-12 weeks; longer creates HPTA suppression that takes proportionally longer to recover from. Plan PCT before starting.';
  } else if (hasSARM) {
    cycleWeeks = 8;
    cycleNote =
      'SARMs require 8-week limits to manage suppression and lipid profile changes. Mini-PCT recommended after.';
  } else if (hasGH) {
    cycleWeeks = 16;
    cycleNote =
      'GH/IGF-1 protocols can run 12-24 weeks. Longer is feasible but watch IGF-1 levels and joint discomfort. Cycle off 4-8 weeks before restarting.';
  } else if (hasGLP1) {
    cycleWeeks = 999;
    cycleNote =
      'GLP-1 agonists are typically run continuously for weight management. Taper off slowly to avoid rebound; muscle preservation requires high protein + resistance training.';
  }

  const concerns: StackConcern[] = [];
  const compoundNames = items.map((i) => i.compound.toLowerCase());
  const hasTest = compoundNames.some((n) => n.includes('test'));
  const hasTren = compoundNames.some((n) => n.includes('tren'));
  if (hasTest && hasTren) {
    concerns.push({
      title: 'Test + Tren cardiovascular load',
      detail:
        "This combination significantly elevates blood pressure, hematocrit, and LDL. Get a blood pressure cuff and check 2× weekly. Consider donating blood every 8-10 weeks. Cardio capacity will drop; don't ignore that signal.",
    });
  }
  const ghAxisCount = compoundData.filter(
    (c) =>
      c.compound === 'HGH (Somatropin)' ||
      c.compound === 'IGF-1 LR3' ||
      c.compound === 'MK-677' ||
      c.lib?.cls === 'GHRP' ||
      c.lib?.cls === 'GHRH analogue',
  ).length;
  if (ghAxisCount >= 3) {
    concerns.push({
      title: 'Multiple GH-axis compounds',
      detail: `You have ${ghAxisCount} compounds acting on the GH/IGF-1 pathway. Effects multiply, not add. Watch for insulin resistance, water retention, carpal tunnel symptoms, and elevated fasting glucose. Consider an oral glucose tolerance test before starting.`,
    });
  }
  const has19nor = compoundNames.some(
    (n) => n.includes('tren') || n.includes('deca') || n.includes('nandrolone'),
  );
  const hasCaber = compoundNames.some(
    (n) => n.includes('caber') || n.includes('pramipexole'),
  );
  if (has19nor && !hasCaber) {
    concerns.push({
      title: '19-nor compound without prolactin management',
      detail:
        'Trenbolone and Deca raise prolactin which can cause gyno, libido crash, and emotional volatility. Cabergoline 0.25-0.5mg twice weekly is the standard support. Have it on hand before you need it, not after symptoms appear.',
    });
  }
  if (compoundNames.includes('pt-141') && (hasTest || hasTren)) {
    concerns.push({
      title: 'PT-141 with AAS — BP stacking',
      detail:
        "PT-141 transiently raises blood pressure for 1-3 hours post-dose. Combined with AAS-elevated baseline BP, this can push you into hypertensive territory. Don't dose if your resting BP is already elevated.",
    });
  }
  if (
    (hasAAS || hasSARM) &&
    !compoundNames.some(
      (n) =>
        n.includes('aromasin') ||
        n.includes('anastrozole') ||
        n.includes('arimidex') ||
        n.includes('tamoxifen') ||
        n.includes('nolvadex') ||
        n.includes('clomid'),
    )
  ) {
    concerns.push({
      title: 'No AI/SERM in stack',
      detail:
        "If you experience high E2 symptoms (water retention, mood swings, gyno onset), have an aromatase inhibitor available. Don't run AI prophylactically — let bloodwork drive the decision.",
    });
  }

  let verdict: string;
  let verdictDetail: string;
  let verdictColor: 'green' | 'amber' | 'red';
  if (concerns.length === 0 && composition.peptide && !hasAAS && !hasSARM) {
    verdict = 'Low-risk stack';
    verdictDetail =
      'Peptide-only protocol with well-tolerated compounds. Standard precautions apply.';
    verdictColor = 'green';
  } else if (concerns.length === 0) {
    verdict = 'Reasonable stack';
    verdictDetail =
      'No major red flags from automated review. Standard bloodwork and cycle support recommended.';
    verdictColor = 'amber';
  } else if (concerns.length <= 2) {
    verdict = 'Stack has notable concerns';
    verdictDetail = `${concerns.length} concern${
      concerns.length !== 1 ? 's' : ''
    } flagged below — readable and manageable with proper support compounds.`;
    verdictColor = 'amber';
  } else {
    verdict = 'High-complexity stack';
    verdictDetail = `${concerns.length} concerns flagged. This is an advanced protocol that needs a coach or doctor in the loop, not just an app.`;
    verdictColor = 'red';
  }

  return {
    verdict,
    verdictDetail,
    verdictColor,
    composition,
    compositionNote,
    benefits,
    sideEffects,
    cycleLength: { weeks: cycleWeeks === 999 ? '∞' : cycleWeeks, note: cycleNote },
    concerns,
  };
}
