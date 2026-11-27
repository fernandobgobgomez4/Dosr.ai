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
  range: MarkerRange;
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

export const BLOODWORK_PANELS: Panel[] = [
  {
    id: 'hormones', label: 'Hormones', color: '#a78bfa', icon: 'activity',
    markers: [
      { id: 'tt',   name: 'Total Testosterone', unit: 'ng/dL',  range: [300, 1000], priority: true },
      { id: 'ft',   name: 'Free Testosterone',  unit: 'pg/mL',  range: [47, 244],   priority: true },
      { id: 'e2',   name: 'Estradiol (E2)',     unit: 'pg/mL',  range: [8, 35],     priority: true, alert: 'Estradiol is above the typical reference range — high estradiol is commonly discussed in the context of aromatase inhibitors; worth reviewing with your provider.' },
      { id: 'lh',   name: 'LH',                 unit: 'mIU/mL', range: [1.7, 8.6] },
      { id: 'fsh',  name: 'FSH',                unit: 'mIU/mL', range: [1.5, 12.4] },
      { id: 'dht',  name: 'DHT',                unit: 'ng/dL',  range: [16, 79] },
      { id: 'prl',  name: 'Prolactin',          unit: 'ng/mL',  range: [2, 18] },
      { id: 'shbg', name: 'SHBG',               unit: 'nmol/L', range: [16, 56] },
      { id: 'prg',  name: 'Progesterone',       unit: 'ng/mL',  range: [0.1, 0.84] },
    ],
  },
  {
    id: 'metabolic', label: 'Metabolic', color: '#22d3ee', icon: 'trend',
    markers: [
      { id: 'glu',  name: 'Fasting Glucose', unit: 'mg/dL',  range: [70, 99] },
      { id: 'a1c',  name: 'HbA1c',           unit: '%',      range: [4.0, 5.6] },
      { id: 'ins',  name: 'Insulin',         unit: 'μIU/mL', range: [2.6, 24.9] },
      { id: 'homa', name: 'HOMA-IR',         unit: '',       range: [0.5, 1.4] },
    ],
  },
  {
    id: 'lipids', label: 'Lipids', color: '#f59e0b', icon: 'droplet',
    markers: [
      { id: 'ldl', name: 'LDL Cholesterol',   unit: 'mg/dL', range: [0, 100] },
      { id: 'hdl', name: 'HDL Cholesterol',   unit: 'mg/dL', range: [40, 100] },
      { id: 'tc',  name: 'Total Cholesterol', unit: 'mg/dL', range: [125, 200] },
      { id: 'tg',  name: 'Triglycerides',     unit: 'mg/dL', range: [0, 150] },
      { id: 'apb', name: 'ApoB',              unit: 'mg/dL', range: [40, 100] },
    ],
  },
  {
    id: 'liver', label: 'Liver', color: '#ef4444', icon: 'shield',
    markers: [
      { id: 'alt', name: 'ALT',       unit: 'U/L',   range: [7, 56],  alert: 'ALT is above the typical range — elevated liver enzymes on cycle are often discussed alongside liver-support supplements like TUDCA; worth following up with your provider.' },
      { id: 'ast', name: 'AST',       unit: 'U/L',   range: [10, 40] },
      { id: 'ggt', name: 'GGT',       unit: 'U/L',   range: [8, 61] },
      { id: 'bil', name: 'Bilirubin', unit: 'mg/dL', range: [0.1, 1.2] },
    ],
  },
  {
    id: 'kidney', label: 'Kidney', color: '#10b981', icon: 'flask',
    markers: [
      { id: 'crt',  name: 'Creatinine', unit: 'mg/dL',  range: [0.7, 1.3] },
      { id: 'bun',  name: 'BUN',        unit: 'mg/dL',  range: [7, 20] },
      { id: 'egfr', name: 'eGFR',       unit: 'mL/min', range: [60, 200] },
      { id: 'cyc',  name: 'Cystatin C', unit: 'mg/L',   range: [0.5, 1.0] },
    ],
  },
  {
    id: 'cbc', label: 'CBC', color: '#ef4444', icon: 'chart',
    markers: [
      { id: 'hct', name: 'Hematocrit', unit: '%',    range: [38.3, 48.6], priority: true, alert: 'Hematocrit is above the typical range — often associated with TRT, and blood donation is a commonly discussed way to manage it; worth raising with your provider.' },
      { id: 'hgb', name: 'Hemoglobin', unit: 'g/dL', range: [13.5, 17.5] },
      { id: 'rbc', name: 'RBC',        unit: 'M/μL', range: [4.5, 5.9] },
      { id: 'wbc', name: 'WBC',        unit: 'K/μL', range: [4.5, 11.0] },
      { id: 'plt', name: 'Platelets',  unit: 'K/μL', range: [150, 450] },
    ],
  },
  {
    id: 'inflame', label: 'Inflammation', color: '#fbbf24', icon: 'flame',
    markers: [
      { id: 'crp',  name: 'CRP',          unit: 'mg/L',   range: [0, 3.0] },
      { id: 'hcrp', name: 'hs-CRP',       unit: 'mg/L',   range: [0, 1.0] },
      { id: 'hcy',  name: 'Homocysteine', unit: 'μmol/L', range: [5, 15] },
    ],
  },
  {
    id: 'thyroid', label: 'Thyroid', color: '#22d3ee', icon: 'spark',
    markers: [
      { id: 'tsh', name: 'TSH',        unit: 'μIU/mL', range: [0.4, 4.0] },
      { id: 'ft3', name: 'Free T3',    unit: 'pg/mL',  range: [2.0, 4.4] },
      { id: 'ft4', name: 'Free T4',    unit: 'ng/dL',  range: [0.8, 1.8] },
      { id: 'rt3', name: 'Reverse T3', unit: 'ng/dL',  range: [8, 25] },
    ],
  },
  {
    id: 'vitamins', label: 'Vitamins', color: '#34d399', icon: 'pill',
    markers: [
      { id: 'vd',  name: 'Vitamin D',   unit: 'ng/mL', range: [30, 100] },
      { id: 'b12', name: 'Vitamin B12', unit: 'pg/mL', range: [200, 1100] },
      { id: 'fol', name: 'Folate',      unit: 'ng/mL', range: [5, 25] },
      { id: 'frt', name: 'Ferritin',    unit: 'ng/mL', range: [30, 400] },
      { id: 'irn', name: 'Iron',        unit: 'μg/dL', range: [60, 170] },
    ],
  },
];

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
