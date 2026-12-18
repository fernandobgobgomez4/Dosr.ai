// Interaction / conflict database + the stack analyzer. Ported verbatim from
// the web build (App.jsx.txt:8557-8836, 4533-4678). Pure logic, no React.
import { CATEGORIES, compoundByName, resolveCompound } from './compounds';
import { COMPOUND_DETAILS } from './compoundDetails';
import type { Protocol } from './AppDataContext';
import { livePalette } from './theme';

export type Severity = 'high' | 'medium' | 'low';

// Testosterone, by catalogue identity (C7 #3). THE one helper (sweep 11-29 #2): aasMode and
// compoundModes import it, so the warnings, Steroid mode and the TRT card always agree.
// A catalogue compound counts by class: every testosterone ester ('Androgen') and Sustanon 250
// ('Androgen blend', four esters, no "test" in its name). "RAD-140 (Testolone)" (a SARM),
// Halotestin and DHB (1-Test Cyp) are not testosterone. A name off the catalogue (a custom)
// needs "test"/"testosterone", "Sustanon" or "TRT" as a whole word: "Test E" yes, "Testolone" no.
export function isTestosterone(name: string): boolean {
  if (!name) return false;
  const lib = resolveCompound(name);
  if (lib) return lib.cat === 'steroid' && (lib.cls === 'Androgen' || lib.cls === 'Androgen blend');
  return /\btest(osterone)?\b|\bsustanon\b|\btrt\b/i.test(name);
}

// Halotestin and DHB left isTestosterone in sweep 11-29 #2 (they're AAS, not testosterone). The
// lipid and insulin rules name them, by catalogue name so an alias counts too ("Halo",
// "Dihydroboldenone", "1-Testosterone").
const isHaloOrDhb = (n: string) => /Halotestin|DHB/i.test(resolveCompound(n)?.name ?? n);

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
      '19-nor compounds (tren, deca, NPP) raise prolactin. Users commonly keep cabergoline or P5P on hand and get bloodwork around 4 weeks in.',
    counter: "Cabergoline is the usual option for 19-nor prolactin symptoms — a clinician can confirm whether it's appropriate for you and at what dose.",
    related: ['Trenbolone', 'Nandrolone', 'Cabergoline'],
  },
  {
    id: 'pde5_nitrates',
    severity: 'high',
    match: (names) => names.some((n) => /Sildenafil|Tadalafil|Vardenafil|Avanafil/i.test(n)),
    title: 'PDE5 inhibitor + nitrates — absolute contraindication',
    detail:
      'Combining a PDE5 inhibitor (sildenafil/tadalafil) with ANY nitrate or nitrite — prescription nitroglycerin, isosorbide mono-/dinitrate, OR recreational poppers/amyl nitrite — can cause life-threatening hypotension (FDA absolute contraindication). No nitrate is tracked in this app, so this is a standing warning whenever a PDE5 inhibitor is in your stack.',
    counter:
      'PDE5 inhibitors and nitrates — prescription nitroglycerin/isosorbide or recreational poppers/amyl nitrite — must never be combined; the drop in blood pressure can be life-threatening (a recognized contraindication). The recognized safety window is ≥24 hours after sildenafil and ≥48 hours after tadalafil before any nitrate, and anyone using nitrates or with heart disease should get medical guidance before a PDE5 inhibitor.',
    related: ['Sildenafil', 'Tadalafil'],
  },
  {
    id: 'aas_lipids',
    severity: 'high',
    match: (names, ctx) => {
      const aas = names.some((n) =>
        /Trenbolone|Anavar|Winstrol|Anadrol|Dianabol|Superdrol/i.test(n) || isHaloOrDhb(n) || isTestosterone(n),
      );
      const hdlLow = ctx?.labs?.hdl != null && ctx.labs.hdl < 40;
      return aas && hdlLow;
    },
    title: 'AAS on already-low HDL',
    detail:
      'Your latest HDL is below the reference floor. AAS (especially orals + tren) further crash HDL, so lipids are commonly addressed first.',
    counter:
      'Omega-3, niacin, and Zone 2 cardio are commonly used to support lipids on AAS — a clinician can advise on supplements and amounts. Lipids are commonly rechecked after ~6 weeks.',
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
      'TUDCA and NAC are often used for liver support during oral cycles — discuss appropriateness and dosing with a clinician. ALT/AST/GGT are commonly rechecked mid-cycle. Avoid alcohol entirely.',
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
      'Most TRT/cycle users tolerate test fine without an AI, but many keep one available in case E2 symptoms appear.',
    counter: "An aromatase inhibitor like anastrozole or aromasin is what's typically kept on hand for E2 symptoms — let bloodwork and a clinician decide whether and how much to use, rather than dosing blind.",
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
    counter: "Because GLP-1s amplify insulin's effect, insulin needs often change — only your prescriber should adjust insulin dosing. Having fast-acting glucose on hand for hypoglycemia is the standard safety advice.",
    related: [],
  },
  {
    id: 'tren_cardio',
    severity: 'medium',
    match: (names) => names.some((n) => /Trenbolone/i.test(n)),
    title: 'Trenbolone — cardiovascular strain',
    detail:
      'Tren tanks cardio capacity, raises BP, and impairs endothelial function. Weekly BP tracking is commonly described.',
    counter: "Telmisartan and citrulline (plus cardio) are commonly used for blood-pressure support on tren — a clinician can advise whether an antihypertensive suits you. Regular BP checks are commonly described, and many users reconsider tren if resting BP reaches hypertensive range (around 140/90).",
    related: ['Telmisartan'],
  },
  {
    id: 'pt141_bp',
    severity: 'medium',
    match: (names) => names.some((n) => /PT-141|Bremelanotide/i.test(n)),
    title: 'PT-141 — transient BP rise',
    detail: 'PT-141 causes brief but real blood pressure spikes. Caution if hypertensive.',
    counter: "PT-141 can spike blood pressure, so a conservative initial amount is usually advised — a clinician can guide dosing. Avoid combining it with other vasoactive compounds the same day.",
    related: [],
  },
  {
    id: 'modafinil_caffeine',
    severity: 'low',
    match: (names) => names.some((n) => /Modafinil/i.test(n)),
    title: 'Modafinil — stimulant stacking',
    detail:
      'Combining modafinil with caffeine can cause overstimulation, anxiety, and tachycardia. Pre-workout stims compound this.',
    counter: 'Users often describe easing back on caffeine on modafinil days to avoid overstimulation, anxiety, and a racing heart.',
    related: [],
  },
  {
    id: 'caber_dopa',
    severity: 'medium',
    match: (names) => names.some((n) => /Cabergoline/i.test(n)),
    title: 'Cabergoline — orthostatic hypotension',
    detail:
      'Caber lowers BP and can cause dizziness/nausea on first doses. It is usually described as better tolerated with food before bed.',
    counter: "Cabergoline can cause first-dose dizziness, nausea, and lower blood pressure, so a low initial amount taken at night (and staying hydrated) is the usual approach — a clinician can confirm the right dose.",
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
      'Topical antiandrogens such as RU58841 or pyrilutamide have more evidence for hair retention during DHT-derivative cycles — note these are unapproved research chemicals, so research and consult a professional before use.',
    related: [],
  },
  {
    id: 'insulin_aas',
    severity: 'medium',
    match: (names) => {
      const ins = names.some((n) => /Insulin|Humalog|Humulin/i.test(n));
      const aas = names.some((n) => /Trenbolone|Nandrolone|Anadrol|Dianabol/i.test(n) || isHaloOrDhb(n) || isTestosterone(n));
      return ins && aas;
    },
    title: 'Insulin + AAS — glucose volatility',
    detail:
      'AAS blunt insulin sensitivity differently per compound. Tren is the worst offender. Insulin dosing predictability suffers.',
    counter: "More frequent glucose checks (often with a CGM) are commonly described — AAS, tren especially, blunt insulin sensitivity unpredictably; any insulin dose changes should come from your prescriber.",
    related: [],
  },
  {
    id: 'sarm_liver',
    severity: 'medium',
    match: (names) => names.filter((n) => /RAD-140|YK-11|S23|LGD-4033/i.test(n)).length >= 1,
    title: 'Hepatotoxic SARMs in stack',
    detail:
      'RAD-140, YK-11, and S23 have documented hepatotoxicity. LGD-4033 less so but still measurable.',
    counter: "TUDCA is commonly used for liver support during hepatotoxic SARM cycles — a clinician can advise on appropriateness and dosing. Liver panels mid- and post-cycle are commonly described.",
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
      "Modafinil's half-life is ~13h. Use after noon is described as working against sleep-peptide protocols.",
    counter: "Modafinil's long (~13h) half-life means later-day use fights sleep-peptide protocols, which are typically used shortly before bed — morning-only modafinil is what is commonly described to avoid the clash.",
    related: [],
  },
  {
    id: 't3_aas',
    severity: 'low',
    match: (names) => names.some((n) => /T3|Liothyronine/i.test(n)),
    title: 'T3 — protein turnover',
    detail:
      'T3 burns through muscle as readily as fat in a deficit. It is commonly described as used alongside an AAS or test base.',
    counter: "T3 can burn muscle as readily as fat in a deficit, so it's generally used with an anabolic base and higher protein — using it during a clean PCT or natural phase is riskier; a clinician can advise.",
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
      'Calcium, iron, and magnesium bind levothyroxine in the gut and cut absorption — T4 is commonly taken on an empty stomach, with those supplements spaced several hours apart.',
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
    counter: "Don't combine St. John's Wort with an SSRI/MAOI — the serotonin-syndrome risk is serious. If switching between them, the recognized safety gap is about 2 weeks between stopping one and starting the other; manage this with your prescriber.",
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
      "Omega-3 (EPA/DHA) can modestly blunt the HDL/LDL hit from AAS — your bloodwork or a clinician can guide an appropriate amount. It supports, but doesn't replace, lifestyle and cardio.",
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
      'Consistent dietary vitamin K week-to-week is the standard guidance. Discuss any K supplement with your prescriber before starting.',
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
      'Melatonin can add to blood-pressure medication and cause morning hypotension or dizziness — lower amounts are generally better tolerated than high ones, and a clinician can suggest an appropriate dose. Be careful standing up at night early on.',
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
      "Carbs, fats, and post-meal insulin blunt the GH pulse from secretagogues, so they're typically used away from meals — well before or a couple hours after eating, with carbs limited shortly after.",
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
      "Modafinil's half-life is ~13 h. Use after noon is described as working against sleep onset and quality.",
    counter: 'With a ~13h half-life, modafinil taken later in the day degrades sleep — morning-only use, well clear of bedtime, is what is commonly described.',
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
    counter: 'Coffee can cut thyroid-hormone absorption by up to ~30% — it is commonly taken on waking, with coffee or food about an hour later.',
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
      'Caber is commonly described as most tolerable at night with food because of its hypotensive and nausea profile.',
    counter: 'Cabergoline is usually better tolerated in the evening with a small snack, given its hypotensive and nausea profile — pre-workout timing tends to backfire.',
    related: [],
  },
  {
    id: 'timing_dsip_evening',
    severity: 'low',
    category: 'timing',
    match: (names) => names.some((n) => /DSIP|Apigenin|Glycine/i.test(n)),
    title: 'Timing: sleep peptides',
    detail:
      'DSIP and similar sleep peptides act on the descending leg of cortisol — early-evening use is described for anxiety, late use for insomnia.',
    counter: 'Sleep peptides like DSIP act on the cortisol wind-down, so they are typically used shortly before bed and kept away from daytime stimulants.',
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
    counter: "PT-141 takes a few hours to peak, so it's used ahead of time rather than on demand — and not combined the same day with other vasoactive compounds.",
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
    recs.push({ compound: 'Cabergoline', reason: "Often used to manage prolactin elevation from 19-nor compounds — appropriateness and dosing are a clinician's call" });
  }
  if (names.some((n) => /Anadrol|Dianabol|Winstrol|Halotestin|Superdrol/i.test(n))) {
    recs.push({ compound: 'TUDCA', reason: 'Commonly used for liver support during oral 17-aa cycles; worth discussing with a clinician' });
    recs.push({ compound: 'NAC', reason: 'A glutathione precursor often used for liver and oxidative-stress support' });
  }
  if (names.some((n) => /Testosterone|Sustanon/i.test(n)) && !names.some((n) => /HCG/i.test(n))) {
    recs.push({ compound: 'HCG', reason: 'Used on TRT to help maintain testicular size and fertility — guided by a prescriber' });
  }
  if (names.some((n) => /Trenbolone/i.test(n))) {
    recs.push({ compound: 'Telmisartan', reason: 'An antihypertensive sometimes used for BP and metabolic support on tren — a clinician decides if it fits' });
  }
  if (names.some((n) => /HGH \(Somatropin\)|MK-677|Ipamorelin/i.test(n))) {
    recs.push({
      compound: 'Metformin',
      reason: 'Sometimes used to support insulin sensitivity with GH-elevating compounds; guided by a clinician',
    });
  }
  return recs;
};

export const sevColor = (s: Severity) =>
  s === 'high' ? livePalette().red : s === 'medium' ? livePalette().amber : livePalette().cyan; // E9: the look's (Dark: the same three)
export const sevLabel = (s: Severity) =>
  s === 'high' ? 'Danger' : s === 'medium' ? 'Watch' : 'Note';
export const sevDim = (s: Severity) =>
  s === 'high'
    ? 'rgba(239,68,68,0.12)'
    : s === 'medium'
      ? livePalette().amberDim
      : 'rgba(34,211,238,0.12)';
export const sevLine = (s: Severity) =>
  s === 'high'
    ? 'rgba(239,68,68,0.32)'
    : s === 'medium'
      ? livePalette().amberLine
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
  /** At least one item is a Library compound (C7 #35): otherwise there is nothing to scan. */
  known: number;
};

export function analyzeStack(stack: Protocol): StackAnalysis {
  const items = Array.isArray(stack.items) ? stack.items : [];
  const compoundData = items.map((it) => ({
    ...it,
    lib: resolveCompound(it.compound),
    details: COMPOUND_DETAILS[it.compound],
  }));

  const composition: Record<string, number> = {};
  compoundData.forEach((c) => {
    if (c.lib) composition[c.lib.cat] = (composition[c.lib.cat] || 0) + 1;
  });

  // C7 #35: no Library compound at all (empty, or customs only) says so instead of
  // "0 compound categories"; one category reads its label, not the raw id.
  const known = compoundData.filter((c) => c.lib).length;
  let compositionNote = '';
  if (known === 0) {
    compositionNote =
      items.length === 0
        ? 'This stack has no compounds yet.'
        : "None of these compounds are in the Library, so the scan can't place them in a category.";
  } else if (Object.keys(composition).length === 1) {
    const onlyCat = Object.keys(composition)[0];
    const label = CATEGORIES.find((c) => c.id === onlyCat)?.l ?? onlyCat;
    compositionNote = `Single-category stack. ${known === 1 ? 'Its one Library compound is' : `All ${known} Library compounds are`} in ${label} — relatively focused profile.`;
  } else if (composition.steroid && composition.peptide) {
    compositionNote =
      'Mixed AAS + peptide protocol. The peptides will support recovery and joint health while the steroids drive composition changes. Support compounds (AI, SERM, blood-pressure management) are commonly discussed alongside the AAS load.';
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

  const hasAAS = compoundData.some((c) => c.lib?.cat === 'steroid');
  const hasSARM = compoundData.some((c) => c.lib?.cat === 'sarm');
  const hasGH = compoundData.some(
    (c) => c.compound === 'HGH (Somatropin)' || c.compound === 'IGF-1 LR3',
  );
  // The cycle block (C7 #4, Fernando's call) reads exact catalogue names only, as
  // before resolveCompound, so its directives don't reach more stacks.
  const cycleCat = (cat: string) => items.some((it) => compoundByName(it.compound)?.cat === cat);
  let cycleWeeks = 16;
  let cycleNote =
    'Peptide-only stacks are often run for extended periods; cycling 8-12 weeks on / 4 weeks off is commonly discussed to limit receptor desensitization.';
  if (cycleCat('steroid')) {
    cycleWeeks = 12;
    cycleNote =
      'Bounded by the AAS in this stack. Cycles in studies and user reports commonly run 8-12 weeks; longer is associated with HPTA suppression that takes proportionally longer to recover from. Studies and users commonly describe planning PCT before starting.';
  } else if (cycleCat('sarm')) {
    cycleWeeks = 8;
    cycleNote =
      'SARM cycles are commonly described as capped around 8 weeks because of suppression and lipid changes. Often discussed: a mini-PCT afterwards.';
  } else if (hasGH) {
    cycleWeeks = 16;
    cycleNote =
      'GH/IGF-1 protocols are commonly described at 12-24 weeks; longer runs are discussed, with IGF-1 levels and joint discomfort monitored. Often discussed: 4-8 weeks off before restarting.';
  } else if (cycleCat('glp1')) {
    cycleWeeks = 999;
    cycleNote =
      'GLP-1 agonists are typically used continuously for weight management. A slow taper is commonly described to limit rebound, and studies tie muscle preservation to high protein + resistance training.';
  }

  const concerns: StackConcern[] = [];
  const compoundNames = items.map((i) => i.compound.toLowerCase());
  const hasTest = items.some((i) => isTestosterone(i.compound));
  const hasTren = compoundNames.some((n) => n.includes('tren'));
  if (hasTest && hasTren) {
    concerns.push({
      title: 'Test + Tren cardiovascular load',
      detail:
        "This combination significantly elevates blood pressure, hematocrit, and LDL. Users commonly describe a home BP cuff with checks twice a week, and some donate blood every 8-10 weeks for hematocrit. Cardio capacity is described to drop; that signal matters.",
    });
  }
  const ghAxisCount = compoundData.filter(
    (c) =>
      c.compound === 'HGH (Somatropin)' ||
      c.compound === 'IGF-1 LR3' ||
      c.lib?.name === 'MK-677 (Ibutamoren)' ||
      c.lib?.cls === 'GHRP' ||
      c.lib?.cls === 'GHRH analogue',
  ).length;
  if (ghAxisCount >= 3) {
    concerns.push({
      title: 'Multiple GH-axis compounds',
      detail: `You have ${ghAxisCount} compounds acting on the GH/IGF-1 pathway. Effects multiply, not add. Watch for insulin resistance, water retention, carpal tunnel symptoms, and elevated fasting glucose. An oral glucose tolerance test beforehand is often discussed.`,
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
        "Trenbolone and Deca raise prolactin, which can cause gyno, libido crash, and emotional volatility. Cabergoline is the compound commonly used to manage this — a clinician can advise whether it's appropriate and at what dose. Users commonly discuss this before symptoms appear rather than after.",
    });
  }
  if (compoundNames.includes('pt-141') && (hasTest || hasTren)) {
    concerns.push({
      title: 'PT-141 with AAS — BP stacking',
      detail:
        "PT-141 transiently raises blood pressure for 1-3 hours post-dose. Combined with AAS-elevated baseline BP, this can push you into hypertensive territory. Don't use it when your resting BP is already elevated.",
    });
  }
  // Any catalogue AI or SERM (Anastrozole, Exemestane, Letrozole, Tamoxifen,
  // Clomiphene, Enclomiphene, Raloxifene), by name or brand alias (C7 #3).
  const hasAISERM = compoundData.some((c) => c.lib?.cat === 'ai');
  if ((hasAAS || hasSARM) && !hasAISERM) {
    concerns.push({
      title: 'No AI/SERM in stack',
      detail:
        "If you experience high E2 symptoms (water retention, mood swings, gyno onset), an aromatase inhibitor is what is commonly kept available. Preventive AI use is generally discouraged; bloodwork usually drives the decision.",
    });
  }

  let verdict: string;
  let verdictDetail: string;
  let verdictColor: 'green' | 'amber' | 'red';
  if (concerns.length === 0 && known === 0) {
    verdict = 'Nothing to scan yet';
    verdictDetail =
      items.length === 0
        ? 'Add compounds to this stack to scan it.'
        : "The scan only knows Library compounds. Check each custom compound's own notes.";
    verdictColor = 'amber';
  } else if (concerns.length === 0 && composition.peptide && !hasAAS && !hasSARM) {
    verdict = 'Low-risk stack';
    verdictDetail =
      'Peptide-only protocol with well-tolerated compounds. Standard precautions apply.';
    verdictColor = 'green';
  } else if (concerns.length === 0) {
    verdict = 'Reasonable stack';
    verdictDetail =
      'No major red flags from automated review. Standard bloodwork and cycle support are commonly described.';
    verdictColor = 'amber';
  } else if (concerns.length <= 2) {
    verdict = 'Stack has notable concerns';
    verdictDetail = `${concerns.length} concern${
      concerns.length !== 1 ? 's' : ''
    } flagged below — each with what is commonly described to manage it.`;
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
    known,
  };
}
