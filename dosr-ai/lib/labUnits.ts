// Lab units (E10, 12-09). A lab sheet prints each result in its own unit: US labs mostly in the
// "conventional" units the app's ranges use (ng/dL, mg/dL), most of the world in SI units
// (nmol/L, mmol/L, µmol/L). A number is only meaningful with its unit, so every value is
// converted INTO the marker's own unit (lib/bloodworkPanels.ts `unit`) before it is judged.
// A unit this table doesn't know returns null: the value is kept as printed and left unjudged,
// never guessed.
//
// Factors: standard conventional↔SI conversions (molar masses; the AMA Manual of Style SI table
// and the large labs' own conversion sheets). HbA1c mmol/mol → % is the IFCC→NGSP master
// equation (NGSP: % = 0.09148 × IFCC + 2.152). Insulin pmol/L → µIU/mL uses 6.00
// (Heinemann, Diabetes Care 2010 consensus).

type Conv = { units: string[]; to: (v: number) => number };
type MarkerUnits = { ours: string[]; alts: Conv[]; /** Shown in hand entry, ours first. */ pick: string[] };

const mul = (k: number) => (v: number) => v * k;
const div = (k: number) => (v: number) => v / k;

// Lipids share their factors (cholesterol 386.65 g/mol; triglyceride as triolein 885.7 g/mol).
const CHOL: MarkerUnits = { ours: ['mg/dl'], alts: [{ units: ['mmol/l'], to: mul(38.67) }], pick: ['mg/dL', 'mmol/L'] };
// Enzymes: U/L = IU/L; µkat/L × 60.
const ENZ: MarkerUnits = { ours: ['u/l', 'iu/l'], alts: [{ units: ['ukat/l'], to: mul(60) }], pick: ['U/L', 'µkat/L'] };
// Cell counts: K/µL = 10^3/µL = 10^9/L; M/µL = 10^6/µL = 10^12/L.
const K: MarkerUnits = { ours: ['k/ul', '10^3/ul', 'x10^3/ul', '10^9/l', 'x10^9/l', 'thou/ul', 'thousand/ul', '/nl'], alts: [], pick: ['K/µL'] };

const UNITS: Record<string, MarkerUnits> = {
  tt: { ours: ['ng/dl'], alts: [{ units: ['nmol/l'], to: mul(28.84) }, { units: ['ng/ml'], to: mul(100) }], pick: ['ng/dL', 'nmol/L'] },
  ft: {
    ours: ['pg/ml'],
    alts: [{ units: ['pmol/l'], to: div(3.467) }, { units: ['ng/dl'], to: mul(10) }, { units: ['nmol/l'], to: mul(288.4) }],
    pick: ['pg/mL', 'pmol/L', 'ng/dL'],
  },
  e2: { ours: ['pg/ml'], alts: [{ units: ['pmol/l'], to: div(3.671) }], pick: ['pg/mL', 'pmol/L'] },
  lh: { ours: ['miu/ml', 'iu/l', 'u/l'], alts: [], pick: ['mIU/mL'] },
  fsh: { ours: ['miu/ml', 'iu/l', 'u/l'], alts: [], pick: ['mIU/mL'] },
  dht: { ours: ['ng/dl'], alts: [{ units: ['nmol/l'], to: mul(29.04) }, { units: ['pg/ml'], to: div(10) }], pick: ['ng/dL', 'nmol/L', 'pg/mL'] },
  prl: { ours: ['ng/ml', 'ug/l'], alts: [{ units: ['miu/l', 'uiu/ml'], to: div(21.2) }], pick: ['ng/mL', 'mIU/L'] },
  shbg: { ours: ['nmol/l'], alts: [], pick: ['nmol/L'] },
  prg: { ours: ['ng/ml', 'ug/l'], alts: [{ units: ['nmol/l'], to: div(3.18) }], pick: ['ng/mL', 'nmol/L'] },
  glu: { ours: ['mg/dl'], alts: [{ units: ['mmol/l'], to: mul(18.016) }], pick: ['mg/dL', 'mmol/L'] },
  a1c: { ours: ['%'], alts: [{ units: ['mmol/mol'], to: (v) => 0.09148 * v + 2.152 }], pick: ['%', 'mmol/mol'] },
  ins: { ours: ['uiu/ml', 'miu/l', 'uu/ml', 'mu/l'], alts: [{ units: ['pmol/l'], to: div(6) }], pick: ['µIU/mL', 'pmol/L'] },
  homa: { ours: [''], alts: [], pick: [''] },
  ldl: CHOL,
  hdl: CHOL,
  tc: CHOL,
  tg: { ours: ['mg/dl'], alts: [{ units: ['mmol/l'], to: mul(88.57) }], pick: ['mg/dL', 'mmol/L'] },
  apb: { ours: ['mg/dl'], alts: [{ units: ['g/l'], to: mul(100) }], pick: ['mg/dL', 'g/L'] },
  alt: ENZ,
  ast: ENZ,
  ggt: ENZ,
  bil: { ours: ['mg/dl'], alts: [{ units: ['umol/l'], to: div(17.1) }], pick: ['mg/dL', 'µmol/L'] },
  crt: { ours: ['mg/dl'], alts: [{ units: ['umol/l'], to: div(88.42) }], pick: ['mg/dL', 'µmol/L'] },
  // UK/EU labs report urea in mmol/L; BUN (urea nitrogen) mg/dL = urea mmol/L × 2.801.
  bun: { ours: ['mg/dl'], alts: [{ units: ['mmol/l'], to: mul(2.801) }], pick: ['mg/dL', 'mmol/L'] },
  egfr: { ours: ['ml/min', 'ml/min/1.73m2', 'ml/min/1.73m^2', 'ml/min/1.73'], alts: [], pick: ['mL/min'] },
  cyc: { ours: ['mg/l'], alts: [], pick: ['mg/L'] },
  // Hematocrit: % or a fraction (L/L, "0.45").
  hct: { ours: ['%'], alts: [{ units: ['l/l', 'fraction'], to: mul(100) }], pick: ['%', 'L/L'] },
  hgb: { ours: ['g/dl'], alts: [{ units: ['g/l'], to: div(10) }, { units: ['mmol/l'], to: mul(1.611) }], pick: ['g/dL', 'g/L', 'mmol/L'] },
  rbc: { ours: ['m/ul', '10^6/ul', 'x10^6/ul', '10^12/l', 'x10^12/l', 'mill/ul', 'million/ul', '/pl'], alts: [], pick: ['M/µL'] },
  wbc: K,
  plt: K,
  crp: { ours: ['mg/l'], alts: [{ units: ['mg/dl'], to: mul(10) }, { units: ['nmol/l'], to: div(9.524) }], pick: ['mg/L', 'mg/dL'] },
  hcrp: { ours: ['mg/l'], alts: [{ units: ['mg/dl'], to: mul(10) }, { units: ['nmol/l'], to: div(9.524) }], pick: ['mg/L', 'mg/dL'] },
  hcy: { ours: ['umol/l'], alts: [], pick: ['µmol/L'] },
  tsh: { ours: ['uiu/ml', 'miu/l', 'mu/l', 'uu/ml'], alts: [], pick: ['µIU/mL'] },
  ft3: { ours: ['pg/ml'], alts: [{ units: ['pmol/l'], to: div(1.536) }], pick: ['pg/mL', 'pmol/L'] },
  ft4: { ours: ['ng/dl'], alts: [{ units: ['pmol/l'], to: div(12.87) }], pick: ['ng/dL', 'pmol/L'] },
  rt3: { ours: ['ng/dl'], alts: [{ units: ['pmol/l'], to: div(15.36) }], pick: ['ng/dL', 'pmol/L'] },
  vd: { ours: ['ng/ml', 'ug/l'], alts: [{ units: ['nmol/l'], to: div(2.496) }], pick: ['ng/mL', 'nmol/L'] },
  b12: { ours: ['pg/ml', 'ng/l'], alts: [{ units: ['pmol/l'], to: mul(1.355) }], pick: ['pg/mL', 'pmol/L'] },
  fol: { ours: ['ng/ml', 'ug/l'], alts: [{ units: ['nmol/l'], to: div(2.266) }], pick: ['ng/mL', 'nmol/L'] },
  frt: { ours: ['ng/ml', 'ug/l'], alts: [], pick: ['ng/mL'] },
  irn: { ours: ['ug/dl'], alts: [{ units: ['umol/l'], to: mul(5.585) }], pick: ['µg/dL', 'µmol/L'] },
};

/** "µmol/L", "umol / l", "x10E9/L", "mIU/mL" → one spelling to compare. */
export function normUnit(u: string): string {
  return u
    .trim()
    .toLowerCase()
    .replace(/[µμ]/g, 'u')
    .replace(/mcg/g, 'ug')
    .replace(/²/g, '2')
    // Quest prints "mg/dL (calc)" for calculated LDL, "% of total Hgb" for HbA1c.
    .replace(/\(calc(ulated)?\)/g, '')
    .replace(/of\s*total\s*h(gb|emoglobin)/g, '')
    .replace(/\s+/g, '')
    .replace(/10\*(\d+)/g, '10^$1')
    .replace(/[×*]/g, 'x')
    .replace(/10e(\d+)/g, '10^$1')
    .replace(/10\^?(\d+)/g, '10^$1')
    .replace(/litre|liter/g, 'l');
}

/**
 * The value in the marker's own unit, or null when the unit isn't one this marker knows.
 * No unit (undefined / '') = already in the marker's unit (hand entry's default, old saves).
 */
export function toOurUnit(markerId: string, value: number, unit: string | undefined): number | null {
  const u = UNITS[markerId];
  if (!u) return null;
  if (unit == null || unit.trim() === '') return value;
  const n = normUnit(unit);
  if (u.ours.includes(n)) return value;
  const alt = u.alts.find((a) => a.units.includes(n));
  return alt ? alt.to(value) : null;
}

/** The units hand entry offers for a marker, the app's own first. */
export function unitChoices(markerId: string): string[] {
  return UNITS[markerId]?.pick ?? [];
}

/** Rounded for the screen after a conversion: 3 significant figures, whole numbers past 100. */
export function roundLab(v: number): number {
  if (!isFinite(v)) return v;
  const a = Math.abs(v);
  if (a >= 100) return Math.round(v);
  if (a >= 10) return Math.round(v * 10) / 10;
  if (a >= 1) return Math.round(v * 100) / 100;
  return Math.round(v * 1000) / 1000;
}
