// Injection-site catalogue, status logic, and the body silhouette paths.
// Site catalogue/logic ported from the web build (App.jsx.txt:12051-12183);
// the body figure is a hand-drawn pair of SVG paths (front + back), redrawn
// for a clean, anatomically-proportioned look per user request.

export type InjectionSite = {
  id: string;
  name: string;
  side: string;
  route: string;
  view: 'front' | 'back';
  region: string;
  x: number;
  y: number;
  preferred: string[];
};

export type SiteLog = {
  id: string;
  siteId: string;
  compound: string;
  dose: string;
  date: string;
  route: string;
};

export type SiteState = 'today' | 'resting' | 'ready' | 'fresh' | 'overused';

// Coordinates are in viewBox 0 0 100 200, positioned against the body
// silhouettes below. Calibrated against device screenshots of the rendered
// figure (screen px ≈ 245 + 4.3·x, 561 + 4.3·y on the reference capture), so
// each dot sits ON its anatomical landmark:
//   - delts on the shoulder cap (y≈48), shoulder SubQ on the lateral arm below
//   - glute IM in the UPPER-outer cheek quadrant (y≈91) — the old y=110 sat on
//     the fold, and glute-fat y=117 landed on the hamstring
//   - ventrogluteal on the side hip above/lateral of the cheek (y≈85)
//   - glute fat mid-cheek, clearly above the fold (y≈101)
//   - vastus lateralis at OUTER MID-thigh (y≈120) and thigh SubQ center
//     mid-thigh (y≈125) — the old 138/141 rendered just above the knee
export const INJECTION_SITES: InjectionSite[] = [
  { id: 'abd-ul', name: 'Upper Left Abdomen', side: 'L', route: 'SubQ', view: 'front', region: 'abdomen', x: 42, y: 78, preferred: ['Semaglutide', 'Tirzepatide', 'BPC-157', 'HCG', 'Insulin'] },
  { id: 'abd-ur', name: 'Upper Right Abdomen', side: 'R', route: 'SubQ', view: 'front', region: 'abdomen', x: 58, y: 78, preferred: ['Semaglutide', 'Tirzepatide', 'BPC-157', 'HCG', 'Insulin'] },
  { id: 'abd-ll', name: 'Lower Left Abdomen', side: 'L', route: 'SubQ', view: 'front', region: 'abdomen', x: 43, y: 91, preferred: ['Semaglutide', 'Tirzepatide', 'BPC-157', 'HCG', 'Insulin'] },
  { id: 'abd-lr', name: 'Lower Right Abdomen', side: 'R', route: 'SubQ', view: 'front', region: 'abdomen', x: 57, y: 91, preferred: ['Semaglutide', 'Tirzepatide', 'BPC-157', 'HCG', 'Insulin'] },
  { id: 'thigh-l', name: 'Left Thigh (SubQ)', side: 'L', route: 'SubQ', view: 'front', region: 'thigh', x: 45, y: 125, preferred: ['BPC-157', 'TB-500', 'HCG', 'HGH'] },
  { id: 'thigh-r', name: 'Right Thigh (SubQ)', side: 'R', route: 'SubQ', view: 'front', region: 'thigh', x: 55, y: 125, preferred: ['BPC-157', 'TB-500', 'HCG', 'HGH'] },
  { id: 'shoulder-l', name: 'Left Shoulder (SubQ)', side: 'L', route: 'SubQ', view: 'front', region: 'shoulder', x: 23, y: 63, preferred: ['Ipamorelin', 'CJC-1295', 'Selank'] },
  { id: 'shoulder-r', name: 'Right Shoulder (SubQ)', side: 'R', route: 'SubQ', view: 'front', region: 'shoulder', x: 77, y: 63, preferred: ['Ipamorelin', 'CJC-1295', 'Selank'] },
  { id: 'glutefat-l', name: 'Left Glute Fat (SubQ)', side: 'L', route: 'SubQ', view: 'back', region: 'glute-fat', x: 42, y: 101, preferred: ['Semaglutide', 'Tirzepatide', 'HCG', 'HGH', 'BPC-157'] },
  { id: 'glutefat-r', name: 'Right Glute Fat (SubQ)', side: 'R', route: 'SubQ', view: 'back', region: 'glute-fat', x: 58, y: 101, preferred: ['Semaglutide', 'Tirzepatide', 'HCG', 'HGH', 'BPC-157'] },
  { id: 'delt-l', name: 'Left Deltoid (IM)', side: 'L', route: 'IM', view: 'front', region: 'delt', x: 23, y: 48, preferred: ['Testosterone', 'Test Cyp', 'Test Prop', 'Nandrolone'] },
  { id: 'delt-r', name: 'Right Deltoid (IM)', side: 'R', route: 'IM', view: 'front', region: 'delt', x: 77, y: 48, preferred: ['Testosterone', 'Test Cyp', 'Test Prop', 'Nandrolone'] },
  { id: 'vl-l', name: 'Left Vastus Lateralis', side: 'L', route: 'IM', view: 'front', region: 'thigh-im', x: 38, y: 120, preferred: ['Testosterone', 'Test Cyp', 'Nandrolone', 'Trenbolone'] },
  { id: 'vl-r', name: 'Right Vastus Lateralis', side: 'R', route: 'IM', view: 'front', region: 'thigh-im', x: 62, y: 120, preferred: ['Testosterone', 'Test Cyp', 'Nandrolone', 'Trenbolone'] },
  { id: 'glute-l', name: 'Left Glute (IM)', side: 'L', route: 'IM', view: 'back', region: 'glute', x: 37, y: 91, preferred: ['Testosterone', 'Test Cyp', 'Test E', 'Nandrolone', 'Trenbolone'] },
  { id: 'glute-r', name: 'Right Glute (IM)', side: 'R', route: 'IM', view: 'back', region: 'glute', x: 63, y: 91, preferred: ['Testosterone', 'Test Cyp', 'Test E', 'Nandrolone', 'Trenbolone'] },
  { id: 'vg-l', name: 'Left Ventrogluteal (IM)', side: 'L', route: 'IM', view: 'back', region: 'glute', x: 32, y: 85, preferred: ['Testosterone', 'Nandrolone'] },
  { id: 'vg-r', name: 'Right Ventrogluteal (IM)', side: 'R', route: 'IM', view: 'back', region: 'glute', x: 68, y: 85, preferred: ['Testosterone', 'Nandrolone'] },
];

export const COMPOUND_SITE_HINTS: Record<string, { sites: string[]; route: string; note: string }> = {
  'Test Cyp': { sites: ['Glute', 'Vastus Lateralis', 'Ventrogluteal', 'Deltoid'], route: 'IM', note: 'Large oil-based ester. Use IM into large muscle.' },
  Testosterone: { sites: ['Glute', 'Vastus Lateralis', 'Ventrogluteal', 'Deltoid'], route: 'IM', note: 'Standard IM injection sites.' },
  Nandrolone: { sites: ['Glute', 'Vastus Lateralis'], route: 'IM', note: 'Large-muscle IM only.' },
  Semaglutide: { sites: ['Abdomen'], route: 'SubQ', note: 'Always abdomen SubQ. 2 inches from navel.' },
  Tirzepatide: { sites: ['Abdomen', 'Thigh'], route: 'SubQ', note: 'SubQ — abdomen preferred.' },
  'BPC-157': { sites: ['Local to injury', 'Abdomen', 'Thigh'], route: 'SubQ', note: 'Inject as close to injury as possible for best results.' },
  'TB-500': { sites: ['Glute', 'Thigh', 'Abdomen'], route: 'IM/SubQ', note: 'Either IM or SubQ — IM preferred for systemic effect.' },
  Ipamorelin: { sites: ['Abdomen', 'Shoulder', 'Thigh'], route: 'SubQ', note: 'Empty stomach. Rotate to avoid scar tissue.' },
  'CJC-1295': { sites: ['Abdomen', 'Shoulder', 'Thigh'], route: 'SubQ', note: 'Pair with Ipamorelin in same syringe.' },
  HCG: { sites: ['Abdomen', 'Thigh'], route: 'SubQ', note: 'Small SubQ doses. Rotate sites every injection.' },
  HGH: { sites: ['Abdomen', 'Thigh'], route: 'SubQ', note: 'AM or PM consistent timing matters more than site.' },
  Insulin: { sites: ['Abdomen'], route: 'SubQ', note: 'Abdomen SubQ. Vary by inch each injection.' },
  Selank: { sites: ['Shoulder', 'Abdomen'], route: 'SubQ/Intranasal', note: 'Intranasal also viable.' },
  Anastrozole: { sites: [], route: 'Oral', note: 'Oral — no injection.' },
};

export const DEFAULT_REST: Record<string, number> = { IM: 7, SubQ: 3 };
export const LIPO_WARN_THRESHOLD = 6;

export const SITE_STATE_COLOR: Record<SiteState, string> = {
  today: '#ef4444',
  resting: '#f59e0b',
  ready: '#10b981',
  fresh: '#22d3ee',
  overused: '#a855f7',
};
export const SITE_STATE_LABEL: Record<SiteState, string> = {
  today: 'Used today',
  resting: 'Resting',
  ready: 'Ready',
  fresh: 'Never used',
  overused: 'Overused (30d)',
};

export function daysSince(iso: string): number {
  // Difference in LOCAL calendar days (0 = same day = "today", 1 = yesterday,
  // …). Computed from local midnights — not raw elapsed ms against a
  // UTC-parsed timestamp — so "Used today" / "Resting" colour-code by the
  // actual calendar day and don't drift by timezone or time-of-day.
  // Math.round absorbs the ≤1h skew a DST boundary can put between two local
  // midnights.
  const d = new Date(iso);
  if (isNaN(d.getTime())) return 0;
  const logDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((today - logDay) / 86400000);
}

export type SiteStatus = {
  state: SiteState;
  last: SiteLog | null;
  daysAgo: number | null;
  count30: number;
};

export function siteStatus(site: InjectionSite, logs: SiteLog[], restDays: number): SiteStatus {
  const sl = logs.filter((l) => l.siteId === site.id);
  if (sl.length === 0) return { state: 'fresh', last: null, daysAgo: null, count30: 0 };
  const sorted = [...sl].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const last = sorted[0];
  const daysAgo = daysSince(last.date);
  const count30 = sl.filter((l) => daysSince(l.date) <= 30).length;
  let state: SiteState;
  if (daysAgo === 0) state = 'today';
  else if (daysAgo < restDays) state = 'resting';
  else if (count30 >= LIPO_WARN_THRESHOLD) state = 'overused';
  else state = 'ready';
  return { state, last, daysAgo, count30 };
}
