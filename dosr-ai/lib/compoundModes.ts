// Compound modes (queue #45, his calls 11-03: GLP-1 and TRT first). What's in
// the user's stacks decides what Home puts first; nothing new to set up.
// Research + sources: vault WIKI/Dosr-AI/Compound-Modes-Research.md. Pure; no React.
import type { Protocol } from './AppDataContext';
import type { Dose } from './streak';
import { LIBRARY } from './compounds';
import { localDateStr, parseLocalDate } from './dates';

export type Mode = 'glp1' | 'trt';

const isTestosterone = (name: string) => /testosterone|^test\b|\btrt\b/i.test(name);
const isGlp1 = (name: string, custom: { name: string; cat?: string }[]) => {
  const c = [...LIBRARY, ...custom].find((x) => x.name.toLowerCase() === name.toLowerCase().trim()) as { cat?: string } | undefined;
  return c?.cat === 'glp1' || /semaglutide|tirzepatide|retatrutide|liraglutide|dulaglutide|ozempic|wegovy|mounjaro|zepbound/i.test(name);
};

/**
 * What the user is running: their stacks when they have one, else what they've
 * dosed in the last 30 days. A stray log (a test tap, a one-off) never outvotes
 * the stack: Alex 1.0.5 saw Trenbolone on the focus card with a Test-only stack.
 */
export function runningCompounds(protocols: Protocol[], doses: Dose[], today = localDateStr()): string[] {
  const stacked = (protocols || []).flatMap((p) => (p.items || []).map((i) => i.compound)).filter(Boolean);
  if (stacked.length) return stacked;
  const from = addDays(today, -30);
  return (doses || []).filter((d) => d.peptide && (d.date || '').slice(0, 10) >= from).map((d) => d.peptide);
}

/** The modes on for this user: from their stacks, else what they've dosed recently. */
export function modesOf(protocols: Protocol[], doses: Dose[], custom: { name: string; cat?: string }[] = []): { glp1?: string; trt?: string } {
  const names = runningCompounds(protocols, doses);
  return { glp1: names.find((n) => isGlp1(n, custom)), trt: names.find(isTestosterone) };
}

const addDays = (day: string, n: number) => {
  const d = parseLocalDate(day);
  d.setDate(d.getDate() + n);
  return localDateStr(d);
};
const daysBetween = (a: string, b: string) => Math.round((parseLocalDate(b).getTime() - parseLocalDate(a).getTime()) / 86_400_000);

/** First day they dosed a compound matching `test`. */
export function firstDoseOf(doses: Dose[], test: (name: string) => boolean): string | null {
  const days = (doses || []).filter((d) => test(d.peptide)).map((d) => d.date).sort();
  return days[0] ?? null;
}

/** GLP-1 check-in ("How's today?") runs for the first 4 weeks after their first GLP-1 dose. */
export function inGlp1CheckinWindow(doses: Dose[], custom: { name: string; cat?: string }[] = [], today = localDateStr()): boolean {
  const first = firstDoseOf(doses, (n) => isGlp1(n, custom));
  return first ? daysBetween(first, today) < 28 : true;
}
export const isGlp1Name = isGlp1;

/**
 * When TRT labs are next due, following the Endocrine Society's typical
 * monitoring: 3 months after starting, then yearly. Counted from their first
 * testosterone dose (or stack start) and their latest bloodwork draw.
 * The app reminds; the provider sets the real schedule.
 */
export function trtLabsDue(opts: { doses: Dose[]; protocols: Protocol[]; drawDates: string[]; today?: string }): { due: string; days: number; first: boolean } | null {
  const today = opts.today ?? localDateStr();
  const stackStart = (opts.protocols || [])
    .filter((p) => (p.items || []).some((i) => isTestosterone(i.compound)))
    .map((p) => p.startDate)
    .filter(Boolean)
    .sort()[0] as string | undefined;
  const start = firstDoseOf(opts.doses, isTestosterone) ?? stackStart ?? null;
  if (!start) return null;
  const draws = (opts.drawDates || []).filter((d) => d >= start).sort();
  const last = draws[draws.length - 1];
  const due = last ? addDays(last, 365) : addDays(start, 90);
  return { due, days: daysBetween(today, due), first: !last };
}

export const TRT_MARKERS = ['Hematocrit', 'Testosterone', 'Estradiol', 'Lipids'];
