// Bloodwork — full panel catalogue + marker status helpers. Ported verbatim
// from the web build (App.jsx:7608 BLOODWORK_PANELS, 7700-7790 status helpers,
// 7733-... statusNote per-marker copy).
//
// Status taxonomy:
//   ok                  — value is comfortably inside the reference range
//   borderline-low/high — within 10% of either edge (amber)
//   low/high            — outside the range (rose)
//   low-far/high-far    — >10% past the edge (rose, harder warning)

export type MarkerRange = [number, number];

export type Marker = {
  id: string;
  name: string;
  unit: string;
  /** The typical adult range (men's, for a `sexed` marker). Every one carries its source in a comment. */
  range: MarkerRange;
  /** Only one edge is a real line (E10): 'low' = only below it counts (eGFR, HDL, folate), 'high' = only above it
   *  (CRP, total cholesterol). The other number is a display bound, never a flag. */
  only?: 'low' | 'high';
  /** `range` is the men's range. Women use `female`; null = no single women's range (it moves with the
   *  cycle, or no source was confirmed): judged only against the lab's own range, else left unjudged.
   *  Sex unknown: the lab's range, else unjudged (E10). */
  sexed?: true;
  female?: MarkerRange | null;
  /** No typical range is honest (the result depends on the lab's method, or there is no standard):
   *  judged only against the lab's own printed range. */
  labOnly?: true;
  priority?: boolean;
  alert?: string;
};

export type Panel = {
  id: string;
  label: string;
  color: string;
  icon: string;
  markers: Marker[];
};

// Sources (E9 audit, vault WIKI/Dosr-AI/Bloodwork-Validity-Audit.md). ⚠️ = plausible, kept, but no
// published source confirmed for these exact numbers: a lab's own range on the sheet always wins.
export const BLOODWORK_PANELS: Panel[] = [
  {
    id: 'hormones', label: 'Hormones', color: '#a78bfa', icon: 'activity',
    markers: [
      // Men: AUA 2018 Testosterone Deficiency guideline (low < 300 ng/dL). ⚠️ the 1000 upper edge is kept: no
      // guideline sets one (Labcorp prints 264–916).
      // Women: Mayo Clinic Labs (TTST) females ≥ 19 y, 8–60 ng/dL.
      { id: 'tt',   name: 'Total Testosterone', unit: 'ng/dL',  range: [300, 1000], sexed: true, female: [8, 60], priority: true },
      // Method-dependent: Quest dialysis/calculated men ≈ 46–224 pg/mL, Labcorp direct (analog) ≈ 8.7–25.
      // One fixed range flags normal results as far low, so only the lab's own range judges it.
      { id: 'ft',   name: 'Free Testosterone',  unit: 'pg/mL',  range: [47, 244],   labOnly: true, priority: true },
      // Men: Quest sensitive (LC/MS-MS) ≈ 8–35 pg/mL; Labcorp 7.6–42.6. Women: moves with the cycle (no single range).
      { id: 'e2',   name: 'Estradiol (E2)',     unit: 'pg/mL',  range: [8, 35],     sexed: true, female: null, priority: true, alert: 'Estradiol is above the typical reference range — high estradiol is commonly discussed in the context of aromatase inhibitors; worth reviewing with your provider.' },
      // Men: Labcorp adult male 1.7–8.6. Women: moves with the cycle.
      { id: 'lh',   name: 'LH',                 unit: 'mIU/mL', range: [1.7, 8.6],  sexed: true, female: null },
      // Men: Labcorp adult male 1.5–12.4. Women: moves with the cycle.
      { id: 'fsh',  name: 'FSH',                unit: 'mIU/mL', range: [1.5, 12.4], sexed: true, female: null },
      // Men: Quest adult male 16–79 ng/dL. Women: no source confirmed (E10) → the lab's range.
      { id: 'dht',  name: 'DHT',                unit: 'ng/dL',  range: [16, 79],    sexed: true, female: null },
      // ⚠️ Men ≈ 4–15.2 ng/mL (Labcorp, Mayo); women run higher. 2–18 kept from the web build.
      { id: 'prl',  name: 'Prolactin',          unit: 'ng/mL',  range: [2, 18] },
      // Men: Labcorp adult male 16.5–55.9 nmol/L. Women: Labcorp adult female (non-pregnant) 24.6–122.0.
      { id: 'shbg', name: 'SHBG',               unit: 'nmol/L', range: [16, 56],    sexed: true, female: [24.6, 122] },
      // ⚠️ Men: under ~1 ng/mL (0.1–0.84 kept from the web build). Women: moves with the cycle (luteal 5–20).
      { id: 'prg',  name: 'Progesterone',       unit: 'ng/mL',  range: [0.1, 0.84], sexed: true, female: null },
    ],
  },
  {
    id: 'metabolic', label: 'Metabolic', color: '#22d3ee', icon: 'trend',
    markers: [
      // ADA Standards of Care: normal fasting glucose < 100 mg/dL; 70 = ADA level-1 low.
      { id: 'glu',  name: 'Fasting Glucose', unit: 'mg/dL',  range: [70, 99] },
      // ADA Standards of Care: normal HbA1c < 5.7 %. ⚠️ the 4.0 floor is kept, not from ADA.
      { id: 'a1c',  name: 'HbA1c',           unit: '%',      range: [4.0, 5.6] },
      // Labcorp (Roche) fasting insulin 2.6–24.9 µIU/mL.
      { id: 'ins',  name: 'Insulin',         unit: 'μIU/mL', range: [2.6, 24.9] },
      // No guideline range for HOMA-IR (cut-offs in studies run ≈ 1.9–2.5): only a lab's printed range judges it.
      { id: 'homa', name: 'HOMA-IR',         unit: '',       range: [0.5, 1.4], labOnly: true },
    ],
  },
  {
    id: 'lipids', label: 'Lipids', color: '#f59e0b', icon: 'droplet',
    markers: [
      // NCEP ATP III: LDL < 100 mg/dL optimal.
      { id: 'ldl', name: 'LDL Cholesterol',   unit: 'mg/dL', range: [0, 100], only: 'high' },
      // NCEP ATP III: HDL < 40 mg/dL low (men); AHA: < 50 for women. No upper line: high HDL isn't flagged.
      { id: 'hdl', name: 'HDL Cholesterol',   unit: 'mg/dL', range: [40, 100], only: 'low', sexed: true, female: [50, 100] },
      // NCEP ATP III: total cholesterol < 200 mg/dL desirable (the old 125 floor had no source).
      { id: 'tc',  name: 'Total Cholesterol', unit: 'mg/dL', range: [125, 200], only: 'high' },
      // NCEP ATP III: triglycerides < 150 mg/dL normal.
      { id: 'tg',  name: 'Triglycerides',     unit: 'mg/dL', range: [0, 150], only: 'high' },
      // ⚠️ Labcorp/Quest print ≈ < 90–100 mg/dL, risk-dependent.
      { id: 'apb', name: 'ApoB',              unit: 'mg/dL', range: [40, 100] },
    ],
  },
  {
    id: 'liver', label: 'Liver', color: '#ef4444', icon: 'shield',
    markers: [
      // MedlinePlus (ALT test) 7–56 U/L. ⚠️ generous: ACG 2017 puts healthy ULN at 29–33 men, 19–25 women.
      { id: 'alt', name: 'ALT',       unit: 'U/L',   range: [7, 56],  alert: 'ALT is above the typical range — elevated liver enzymes on cycle are often discussed alongside liver-support supplements like TUDCA; worth following up with your provider.' },
      // ⚠️ 10–40 kept: published ranges differ (MedlinePlus 8–33, Mayo Clinic Labs 8–48).
      { id: 'ast', name: 'AST',       unit: 'U/L',   range: [10, 40] },
      // Mayo Clinic Labs GGT, men 8–61 U/L.
      { id: 'ggt', name: 'GGT',       unit: 'U/L',   range: [8, 61] },
      // MedlinePlus (bilirubin) total 0.1–1.2 mg/dL.
      { id: 'bil', name: 'Bilirubin', unit: 'mg/dL', range: [0.1, 1.2] },
    ],
  },
  {
    id: 'kidney', label: 'Kidney', color: '#10b981', icon: 'flask',
    markers: [
      // MedlinePlus (creatinine): men 0.7–1.3 mg/dL, women 0.6–1.1. Muscle mass and creatine raise it.
      { id: 'crt',  name: 'Creatinine', unit: 'mg/dL',  range: [0.7, 1.3], sexed: true, female: [0.6, 1.1] },
      // MedlinePlus (BUN) 6–20 mg/dL.
      { id: 'bun',  name: 'BUN',        unit: 'mg/dL',  range: [6, 20] },
      // KDIGO 2012: eGFR ≥ 60 mL/min/1.73 m² is G1–G2. Only the low side is a line.
      { id: 'egfr', name: 'eGFR',       unit: 'mL/min', range: [60, 200], only: 'low' },
      // ⚠️ Lab-standard cystatin C ≈ 0.6–1.0 mg/L; 0.5–1.0 kept.
      { id: 'cyc',  name: 'Cystatin C', unit: 'mg/L',   range: [0.5, 1.0] },
    ],
  },
  {
    id: 'cbc', label: 'CBC', color: '#ef4444', icon: 'chart',
    markers: [
      // Mayo Clinic Labs (CBC): men 38.3–48.6 %, women 35.5–44.9 %.
      { id: 'hct', name: 'Hematocrit', unit: '%',    range: [38.3, 48.6], sexed: true, female: [35.5, 44.9], priority: true, alert: 'Hematocrit is above the typical range — often associated with TRT, and blood donation is a commonly discussed way to manage it; worth raising with your provider.' },
      // ⚠️ Men 13.5–17.5 g/dL (common textbook range; Mayo 13.2–16.6). Women: Mayo Clinic Labs 11.6–15.0.
      { id: 'hgb', name: 'Hemoglobin', unit: 'g/dL', range: [13.5, 17.5], sexed: true, female: [11.6, 15] },
      // ⚠️ Men 4.5–5.9 M/µL (common textbook range; Mayo 4.35–5.65). Women: Mayo Clinic Labs 3.92–5.13.
      { id: 'rbc', name: 'RBC',        unit: 'M/μL', range: [4.5, 5.9], sexed: true, female: [3.92, 5.13] },
      // MedlinePlus (WBC) 4.5–11.0 K/µL.
      { id: 'wbc', name: 'WBC',        unit: 'K/μL', range: [4.5, 11.0] },
      // MedlinePlus (platelets) 150–450 K/µL.
      { id: 'plt', name: 'Platelets',  unit: 'K/μL', range: [150, 450] },
    ],
  },
  {
    id: 'inflame', label: 'Inflammation', color: '#fbbf24', icon: 'flame',
    markers: [
      // Standard CRP: Labcorp 0–10 mg/L (was 0–3, the hs-CRP heart-risk band, which flagged normal CRP).
      { id: 'crp',  name: 'CRP',          unit: 'mg/L',   range: [0, 10], only: 'high' },
      // hs-CRP: CDC/AHA 2003 (Pearson, Circulation): < 1 low, 1–3 average, > 3 high cardiovascular risk.
      { id: 'hcrp', name: 'hs-CRP',       unit: 'mg/L',   range: [0, 3.0], only: 'high' },
      // ⚠️ 5–15 µmol/L kept: Mayo Clinic Labs prints ≤ 15; the 5 floor is common lab practice, not a cited number.
      { id: 'hcy',  name: 'Homocysteine', unit: 'μmol/L', range: [5, 15] },
    ],
  },
  {
    id: 'thyroid', label: 'Thyroid', color: '#22d3ee', icon: 'spark',
    markers: [
      // Labcorp TSH 0.450–4.500 µIU/mL (was 0.4–4.0, which flagged 4.2 that the cited lab calls normal).
      { id: 'tsh', name: 'TSH',        unit: 'μIU/mL', range: [0.45, 4.5] },
      // Labcorp free T3 2.0–4.4 pg/mL.
      { id: 'ft3', name: 'Free T3',    unit: 'pg/mL',  range: [2.0, 4.4] },
      // Labcorp free T4 0.82–1.77 ng/dL.
      { id: 'ft4', name: 'Free T4',    unit: 'ng/dL',  range: [0.82, 1.77] },
      // Labcorp reverse T3 9.2–24.1 ng/dL.
      { id: 'rt3', name: 'Reverse T3', unit: 'ng/dL',  range: [9.2, 24.1] },
    ],
  },
  {
    id: 'vitamins', label: 'Vitamins', color: '#34d399', icon: 'pill',
    markers: [
      // ⚠️ Endocrine Society 2011: ≥ 30 ng/mL sufficient. Contested: IOM 2011 says ≥ 20 is adequate, and the
      // Endocrine Society's 2024 guideline dropped routine thresholds.
      { id: 'vd',  name: 'Vitamin D',   unit: 'ng/mL', range: [30, 100] },
      // Mayo Clinic Labs B12 180–914 pg/mL.
      { id: 'b12', name: 'Vitamin B12', unit: 'pg/mL', range: [180, 914] },
      // Labcorp serum folate > 3.0 ng/mL. No upper line (the old 25 flagged supplement users).
      { id: 'fol', name: 'Folate',      unit: 'ng/mL', range: [3, 25], only: 'low' },
      // ⚠️ Mayo Clinic Labs: men 24–336, women 11–307 ng/mL; 30 is an iron-deficiency cut-off. 30–400 kept.
      { id: 'frt', name: 'Ferritin',    unit: 'ng/mL', range: [30, 400] },
      // MedlinePlus (serum iron) 60–170 µg/dL.
      { id: 'irn', name: 'Iron',        unit: 'μg/dL', range: [60, 170] },
    ],
  },
];

/** What was printed for one result (E10). Saved on the draw beside `values`. `low` / `high` are the lab's own
 *  range, already in the marker's unit. `unjudged` = the unit wasn't recognised: the number is kept as printed
 *  (`raw` + `unit`), is NOT in `values`, and is never flagged. */
export type MarkerMeta = { unit?: string; raw?: number; low?: number; high?: number; unjudged?: true };

export type RangeKind = 'lab' | 'typical';
export type Judgement = {
  status: MarkerStatus | null;
  low?: number;
  high?: number;
  kind: RangeKind | null;
  /** Typical range for a sexed marker: whose. */
  sex?: 'men' | 'women';
};

/** The range a value is judged against: the lab's printed one, else the typical one for the user's sex,
 *  else none (labOnly, a sexed marker with no range for this sex, sex unknown). `sex` = demographics.gender. */
export function rangeFor(m: Marker, sex?: string, meta?: MarkerMeta): Omit<Judgement, 'status'> | null {
  if (meta && (meta.low != null || meta.high != null)) return { low: meta.low, high: meta.high, kind: 'lab' };
  if (m.labOnly) return null;
  const one = (r: MarkerRange) => ({ low: m.only === 'high' ? undefined : r[0], high: m.only === 'low' ? undefined : r[1] });
  if (!m.sexed) return { ...one(m.range), kind: 'typical' };
  if (sex === 'male') return { ...one(m.range), kind: 'typical', sex: 'men' };
  if (sex === 'female') return m.female ? { ...one(m.female), kind: 'typical', sex: 'women' } : null;
  return null;
}

/** One value judged (E10): every screen that colours, counts or explains a marker goes through this. */
export function judgeMarker(m: Marker, value: number, sex?: string, meta?: MarkerMeta): Judgement {
  if (meta?.unjudged) return { status: null, kind: null };
  const r = rangeFor(m, sex, meta);
  if (!r) return { status: null, kind: null };
  const { low, high } = r;
  if (low != null && high != null && high > low) return { ...r, status: markerStatus(value, [low, high]) };
  // One edge only (a one-sided line, or a lab range printed "< 200" / "> 40"): the same 10 % bands, measured
  // from the line itself.
  if (high != null) {
    if (value > high) return { ...r, status: value > high * 1.1 ? 'high-far' : 'high' };
    return { ...r, status: value > high * 0.9 ? 'borderline-high' : 'ok' };
  }
  if (low != null) {
    if (value < low) return { ...r, status: value < low * 0.9 ? 'low-far' : 'low' };
    return { ...r, status: value < low * 1.1 ? 'borderline-low' : 'ok' };
  }
  return { ...r, status: 'ok' };
}

/** The one small line under a value: which range judged it. */
export function rangeText(j: Judgement, unit: string): string {
  if (!j.kind) return 'No range to judge against';
  const u = unit ? ` ${unit}` : '';
  const span = j.low != null && j.high != null ? `${j.low}–${j.high}` : j.low != null ? `≥ ${j.low}` : `≤ ${j.high}`;
  return `${j.kind === 'lab' ? 'Lab range' : `Typical range${j.sex ? `, ${j.sex}` : ''}`} ${span}${u}`;
}

export type MarkerStatus =
  | 'ok'
  | 'borderline-low'
  | 'borderline-high'
  | 'low'
  | 'low-far'
  | 'high'
  | 'high-far';

export function markerStatus(value: number, range: MarkerRange): MarkerStatus {
  const [min, max] = range;
  const span = max - min;
  if (value < min) return value < min - span * 0.1 ? 'low-far' : 'low';
  if (value > max) return value > max + span * 0.1 ? 'high-far' : 'high';
  // No borderline-low on a range that starts at 0 (C8 #33): LDL 8 or CRP 0.2 is in range, not "low".
  if (min > 0 && value < min + span * 0.1) return 'borderline-low';
  if (value > max - span * 0.1) return 'borderline-high';
  return 'ok';
}

export function statusColor(s: MarkerStatus): string {
  if (s === 'ok') return '#10b981';
  if (s === 'borderline-low' || s === 'borderline-high') return '#fbbf24';
  return '#ef4444';
}

export function statusLabel(s: MarkerStatus): string {
  if (s === 'ok') return 'In range';
  if (s === 'borderline-high') return 'Borderline high';
  if (s === 'borderline-low') return 'Borderline low';
  if (s === 'high' || s === 'high-far') return 'Heads up';
  if (s === 'low' || s === 'low-far') return 'Below range';
  return s;
}

export function isFlaggedStatus(s: MarkerStatus): boolean {
  return s !== 'ok';
}

/** A marker's `alert` copy is written for the high side only ("… is above the typical range"),
 *  so it shows only on a high value (audit C8 #6). Low and in-range values get statusNote. */
export function markerAlert(marker: { alert?: string }, s: MarkerStatus): string {
  return marker.alert && (s === 'high' || s === 'high-far') ? marker.alert : '';
}

// Plain-language per-marker copy for out-of-range values. One-sentence,
// friendly tone — designed to sit under the value. Verbatim from web
// (App.jsx:7733-...). When a marker has no specific note we fall back to a
// gentler generic line.
const NOTES: Record<string, { high?: string; low?: string }> = {
  ldl: {
    high: "Your LDL is above the typical reference range — LDL is a marker of cardiovascular risk; worth discussing with your provider.",
    low:  'LDL is quite low — usually fine, but worth flagging if it dropped suddenly.',
  },
  hdl: {
    high: 'HDL is on the higher side — generally a good thing.',
    low:  'HDL is below the typical range — HDL is the protective ("good") cholesterol fraction; worth raising with your provider.',
  },
  alt: {
    high: 'Liver enzymes are above the typical range — common during oral cycles and often discussed alongside liver-support supplements like TUDCA; worth following up with your provider if it persists.',
    low:  'ALT below range is rarely an issue on its own.',
  },
  ast: {
    high: 'AST is above the typical range — it often tracks with ALT during cycles and is discussed alongside liver-support supplements like TUDCA; worth following up with your provider.',
    low:  'AST below range is rarely an issue on its own.',
  },
  hct: {
    high: 'Hematocrit is above the typical range — blood donation is a commonly discussed way to manage it; worth raising with your provider.',
    low:  'Hematocrit is below the typical range — low levels are sometimes associated with iron or B12 status; worth discussing with your provider if it persists.',
  },
  hgb: {
    high: 'Hemoglobin is above the typical range, often alongside hematocrit — blood donation is a commonly discussed way to manage it; worth raising with your provider.',
    low:  'Hemoglobin is below the typical range — low levels are sometimes associated with iron stores or blood loss; worth discussing with your provider if it persists.',
  },
  e2: {
    high: 'Estradiol is above the typical reference range — high estradiol is commonly discussed in the context of aromatase inhibitors; worth discussing with your provider.',
    low:  'Estradiol is below the typical range — low E2 can feel rough (joint aches, low libido) and is sometimes associated with aromatase-inhibitor use; worth discussing with your provider.',
  },
  tt: {
    high: 'Total testosterone is above the typical range — if you’re on a protocol, worth reviewing with your provider.',
    low:  'Total T is below range. If you’re not yet on protocol, this is the conversation to have with a provider.',
  },
  ft: {
    high: 'Free T elevated — usually tracks with total T. SHBG is worth checking.',
    low:  'Free T low. SHBG affects this number a lot — worth pairing the two.',
  },
  shbg: {
    high: 'SHBG is above the typical range — it binds testosterone and skews free-T; worth discussing with your provider.',
    low:  'SHBG is low. Usually fine, but it skews free-T calculations upward.',
  },
  prl: {
    high: 'Prolactin is above the typical range — elevated prolactin is commonly associated with 19-nor compounds (tren, deca) and is often discussed in the context of cabergoline; worth following up with your provider.',
    low:  'Prolactin low — rarely an issue.',
  },
  vd: {
    high: 'Vitamin D is above the typical range — high levels are usually associated with supplementation; worth discussing with your provider.',
    low:  'Vitamin D is below the typical range — worth discussing with your provider.',
  },
};

export function statusNote(markerId: string, status: MarkerStatus): string {
  if (!isFlaggedStatus(status)) return '';
  // Borderline is still inside the range (C8 #33): never the "below / above range" copy.
  if (status === 'borderline-low' || status === 'borderline-high')
    return "Heads up — this one's in range, near the edge. Worth a conversation with your provider if it sticks.";
  const isHigh = status === 'high' || status === 'high-far';
  const isLow = status === 'low' || status === 'low-far';
  const n = NOTES[markerId];
  if (n) {
    if (isHigh && n.high) return n.high;
    if (isLow && n.low) return n.low;
  }
  if (isHigh) return "Heads up — this one's running high. Worth a conversation with your provider if it sticks.";
  if (isLow) return "Heads up — this one's below range. Worth a conversation with your provider if it sticks.";
  return '';
}

// Flat list of every marker enriched with its parent panel — used by the
// Compare and Insights tabs which need to iterate across panels.
export type EnrichedMarker = Marker & {
  panelId: string;
  panelLabel: string;
  panelColor: string;
};

export const ALL_MARKERS: EnrichedMarker[] = BLOODWORK_PANELS.flatMap((p) =>
  p.markers.map((m) => ({
    ...m,
    panelId: p.id,
    panelLabel: p.label,
    panelColor: p.color,
  })),
);
