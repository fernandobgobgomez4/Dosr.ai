// Injection-site catalogue, status logic, and the body silhouette paths.
// Site catalogue/logic ported from the web build (App.jsx.txt:12051-12183);
// the body figure is a hand-drawn pair of SVG paths (front + back), redrawn
// for a clean, anatomically-proportioned look per user request.

import { daysBetween, parseLocalDate } from './dates';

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
// silhouettes below. These defaults are USER-PLACED: the developer dragged the
// right-side dots into position on-device (Adjust mode), the coords were
// recovered from screenshots via the untouched left-side dots as calibration
// anchors (±2px fit), and the left side is the exact mirror (x' = 100 − x).
// Per-user overrides from Adjust mode are stored under `sitePosOverrides` and
// win over these.
export const INJECTION_SITES: InjectionSite[] = [
  { id: 'abd-ul', name: 'Upper Left Abdomen', side: 'L', route: 'SubQ', view: 'front', region: 'abdomen', x: 42.8, y: 78.3, preferred: ['Semaglutide', 'Tirzepatide', 'BPC-157', 'HCG', 'Insulin'] },
  { id: 'abd-ur', name: 'Upper Right Abdomen', side: 'R', route: 'SubQ', view: 'front', region: 'abdomen', x: 57.2, y: 78.3, preferred: ['Semaglutide', 'Tirzepatide', 'BPC-157', 'HCG', 'Insulin'] },
  { id: 'abd-ll', name: 'Lower Left Abdomen', side: 'L', route: 'SubQ', view: 'front', region: 'abdomen', x: 43.7, y: 91.3, preferred: ['Semaglutide', 'Tirzepatide', 'BPC-157', 'HCG', 'Insulin'] },
  { id: 'abd-lr', name: 'Lower Right Abdomen', side: 'R', route: 'SubQ', view: 'front', region: 'abdomen', x: 56.3, y: 91.3, preferred: ['Semaglutide', 'Tirzepatide', 'BPC-157', 'HCG', 'Insulin'] },
  { id: 'thigh-l', name: 'Left Thigh (SubQ)', side: 'L', route: 'SubQ', view: 'front', region: 'thigh', x: 37, y: 115.5, preferred: ['BPC-157', 'TB-500', 'HCG', 'HGH'] },
  { id: 'thigh-r', name: 'Right Thigh (SubQ)', side: 'R', route: 'SubQ', view: 'front', region: 'thigh', x: 63, y: 115.5, preferred: ['BPC-157', 'TB-500', 'HCG', 'HGH'] },
  { id: 'shoulder-l', name: 'Left Shoulder (SubQ)', side: 'L', route: 'SubQ', view: 'front', region: 'shoulder', x: 27, y: 49.7, preferred: ['Ipamorelin', 'CJC-1295', 'Selank'] },
  { id: 'shoulder-r', name: 'Right Shoulder (SubQ)', side: 'R', route: 'SubQ', view: 'front', region: 'shoulder', x: 73, y: 49.7, preferred: ['Ipamorelin', 'CJC-1295', 'Selank'] },
  { id: 'glutefat-l', name: 'Left Glute Fat (SubQ)', side: 'L', route: 'SubQ', view: 'back', region: 'glute-fat', x: 39.7, y: 92.3, preferred: ['Semaglutide', 'Tirzepatide', 'HCG', 'HGH', 'BPC-157'] },
  { id: 'glutefat-r', name: 'Right Glute Fat (SubQ)', side: 'R', route: 'SubQ', view: 'back', region: 'glute-fat', x: 60.3, y: 92.3, preferred: ['Semaglutide', 'Tirzepatide', 'HCG', 'HGH', 'BPC-157'] },
  { id: 'delt-l', name: 'Left Deltoid (IM)', side: 'L', route: 'IM', view: 'front', region: 'delt', x: 30.3, y: 42.2, preferred: ['Testosterone', 'Test Cyp', 'Test Prop', 'Nandrolone'] },
  { id: 'delt-r', name: 'Right Deltoid (IM)', side: 'R', route: 'IM', view: 'front', region: 'delt', x: 69.7, y: 42.2, preferred: ['Testosterone', 'Test Cyp', 'Test Prop', 'Nandrolone'] },
  { id: 'vl-l', name: 'Left Vastus Lateralis', side: 'L', route: 'IM', view: 'front', region: 'thigh-im', x: 37.8, y: 103.8, preferred: ['Testosterone', 'Test Cyp', 'Nandrolone', 'Trenbolone'] },
  { id: 'vl-r', name: 'Right Vastus Lateralis', side: 'R', route: 'IM', view: 'front', region: 'thigh-im', x: 62.2, y: 103.8, preferred: ['Testosterone', 'Test Cyp', 'Nandrolone', 'Trenbolone'] },
  { id: 'glute-l', name: 'Left Glute (IM)', side: 'L', route: 'IM', view: 'back', region: 'glute', x: 45.3, y: 96.7, preferred: ['Testosterone', 'Test Cyp', 'Test E', 'Nandrolone', 'Trenbolone'] },
  { id: 'glute-r', name: 'Right Glute (IM)', side: 'R', route: 'IM', view: 'back', region: 'glute', x: 54.7, y: 96.7, preferred: ['Testosterone', 'Test Cyp', 'Test E', 'Nandrolone', 'Trenbolone'] },
  { id: 'vg-l', name: 'Left Ventrogluteal (IM)', side: 'L', route: 'IM', view: 'back', region: 'glute', x: 38, y: 102.5, preferred: ['Testosterone', 'Nandrolone'] },
  { id: 'vg-r', name: 'Right Ventrogluteal (IM)', side: 'R', route: 'IM', view: 'back', region: 'glute', x: 62, y: 102.5, preferred: ['Testosterone', 'Nandrolone'] },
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
  overused: '#a78bfa',
};
export const SITE_STATE_LABEL: Record<SiteState, string> = {
  today: 'Used today',
  resting: 'Resting',
  ready: 'Ready',
  fresh: 'Never used',
  overused: 'Overused (30d)',
};

// ── Site entry ↔ dose link ───────────────────────────────────────────────────
// A dose logged with a site writes two records: the dose (synced, `doses`) and
// a site entry (synced, `site_logs`). Editing one entry has to update both.
// site_logs has no dose column, so the link rides in the entry's own id, which
// already round-trips through sync as `local_id` — no migration needed.
export const siteLogIdForDose = (doseId: number) => `sl-d${doseId}`;

export function doseIdOfSiteLog(id: string): number | null {
  const m = /^sl-d(\d+)$/.exec(id);
  return m ? Number(m[1]) : null;
}

/** The local calendar day (YYYY-MM-DD) of an instant, the format doses use. */
export function localDayOf(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Routes that take a spot on the body; the others (oral, nasal, topical...) never have one. */
export const takesSpot = (route?: string) => !route || route === 'SubQ' || route === 'IM';

/**
 * The dose behind a site entry: by the id link for entries made since the link
 * existed; for older ones, the single dose with the same site, day and
 * compound. Ambiguous or missing → undefined, and only the entry is edited.
 */
export function linkedDose<D extends { id: number; peptide: string; date: string; site?: string }>(
  log: SiteLog,
  doses: D[],
): D | undefined {
  const id = doseIdOfSiteLog(log.id);
  if (id !== null) return doses.find((d) => d.id === id);
  const day = localDayOf(log.date);
  const hits = doses.filter((d) => d.site === log.siteId && d.date === day && d.peptide === log.compound);
  return hits.length === 1 ? hits[0] : undefined;
}

/**
 * The site entry a dose logged with a site writes. Dated at the dose's own day
 * and time, so logging yesterday's dose doesn't mark the spot "Used today".
 */
export function siteLogForDose(dose: {
  id: number;
  peptide: string;
  amount?: string;
  unit?: string;
  date: string;
  time?: string;
  route?: string;
  site: string;
}): SiteLog {
  // `YYYY-MM-DDTHH:MM` with no zone parses as local time.
  const when = new Date(`${dose.date}T${dose.time || '12:00'}`);
  return {
    id: siteLogIdForDose(dose.id),
    siteId: dose.site,
    compound: dose.peptide,
    dose: `${dose.amount ?? ''}${dose.unit ?? ''}`.trim() || '—',
    // SiteLog.date is an INSTANT — what daysSince() rotation math expects.
    date: isNaN(when.getTime()) ? new Date().toISOString() : when.toISOString(),
    route: dose.route ?? 'SubQ',
  };
}

// Order in which Log Dose offers sites: ready first, then never used, then
// overused, resting, used today. Within a group, a site the compound is
// usually injected at comes first, then the one rested longest.
const RANK_ORDER: Record<SiteState, number> = { ready: 0, fresh: 1, overused: 2, resting: 3, today: 4 };

export function rankSites(
  sites: InjectionSite[],
  statuses: Record<string, SiteStatus>,
  compound?: string,
): InjectionSite[] {
  const preferred = (s: InjectionSite) => (compound && s.preferred.includes(compound) ? 0 : 1);
  return [...sites].sort((a, b) => {
    const sa = statuses[a.id];
    const sb = statuses[b.id];
    return (
      RANK_ORDER[sa.state] - RANK_ORDER[sb.state] ||
      preferred(a) - preferred(b) ||
      (sb.daysAgo ?? 0) - (sa.daysAgo ?? 0)
    );
  });
}

/** The site to suggest next: the top-ranked one, if it's ready or never used. */
export function nextSite(
  sites: InjectionSite[],
  statuses: Record<string, SiteStatus>,
  compound?: string,
): InjectionSite | null {
  const top = rankSites(sites, statuses, compound)[0];
  return top && (statuses[top.id].state === 'ready' || statuses[top.id].state === 'fresh') ? top : null;
}

/** Statuses for every site in the catalogue, under each site's rest rule. */
export function allSiteStatuses(
  logs: SiteLog[],
  restPeriods: Record<string, number>,
): Record<string, SiteStatus> {
  const out: Record<string, SiteStatus> = {};
  INJECTION_SITES.forEach((site) => {
    out[site.id] = siteStatus(site, logs, restPeriods[site.id] ?? DEFAULT_REST[site.route]);
  });
  return out;
}

export function daysSince(iso: string): number {
  // Difference in LOCAL calendar days (0 = same day = "today", 1 = yesterday,
  // …) so "Used today" / "Resting" colour-code by the actual calendar day and
  // don't drift by timezone or time-of-day.
  //
  // parseLocalDate (not `new Date(iso)`) matters because SiteLog.date is written
  // as a full ISO instant in some paths and historically as a bare 'YYYY-MM-DD'
  // in others — the bare form would parse as UTC midnight and read a day older.
  const d = parseLocalDate(iso);
  if (isNaN(d.getTime())) return 0;
  return daysBetween(d, new Date());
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
