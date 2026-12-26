// "Am I getting better?" in each of the four parts, from what the app already stores (Progress, 1.1.2).
// Two reads per part: then and now (the same length of time at each end), and five steps from the first log
// to today. Averages are over days with a log, so a day not logged is never counted as a zero.
import { getScheduledOn, fixedGap, cycleDay } from '../streak';
import { summarise } from '../liftStats';
import { LIFT_EXERCISES } from '../lifts';
import { roundWeight, splitBarbell, splitPerSide, type PlateUnit } from '../plates';
import { rememberedBar, routeFor, type MachineFamily } from '../liftLoaders';
import { daysBetween, localDateStr, parseLocalDate } from '../dates';
import type { Protocol, useGymSetup } from '../AppDataContext';
import type { useWater } from '../water';
import type { HistoryPart } from '../history';
import type { DayFuel, ScoreInput } from './score';

/** What a lift is drawn as: only a barbell lift is ever a loaded bar. */
export type LiftArt = { kind: 'bar' | 'pair' | 'stack' | 'pile' | 'reps' | 'cardio' } | { kind: 'machine'; family: MachineFamily };
/** One reading: `v` in the user's unit, `f` = how full its drawing is, `date` = the last day it covers. */
export type Read = { v: number; f: number; of?: number; plates: number[]; date: string };
export type Gain = { part: HistoryPart; name: string; unit: string; first: string; days: number; w: number; then: Read; now: Read | null; steps: (Read | null)[] };
export type LiftGain = Gain & { id: string; art: LiftArt; max: number };

const STEPS = 5;
const LB = 2.20462;
/** The LOCAL day of a stored date: a bare day as it is, an instant (a stack's startDate) in local time. */
const dayOf = (d: string | null | undefined): string => {
  if (!d) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d; // nearly every log: no Date built, so years of doses stay quick
  const x = parseLocalDate(d);
  return isNaN(x.getTime()) ? '' : localDateStr(x);
};
const dayOffset = (day: string, n: number): string => { const d = parseLocalDate(day); d.setDate(d.getDate() + n); return localDateStr(d); };
const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
/** How long "then" and "now" each last: 4 weeks, a week, or a day, whichever fits twice before today. */
const windowOf = (days: number) => (days > 56 ? 28 : days > 14 ? 7 : 1);
type Reader = (from: string, to: string) => Read | null;

/** `logged` = the days with a log, oldest first. `week` = counted by the week, so never a shorter stretch. */
function shape(part: HistoryPart, name: string, unit: string, logged: string[], today: string, read: Reader, week = false): Gain | null {
  const first = logged[0];
  const days = daysBetween(first, today) + 1;
  const w = week ? Math.max(7, windowOf(days)) : windowOf(days);
  const then = read(first, dayOffset(first, w - 1));
  if (!then) return null;
  // Now = the last window of full days. Today is never in it: its total is not finished. Nothing logged
  // lately = the last stretch that was, under its own date. Then and now never share a day.
  let now: Read | null = null;
  if (days > 2 * w) {
    now = read(dayOffset(today, -w), dayOffset(today, -1));
    const last = logged.filter((d) => d < today).pop();
    if (!now && last && daysBetween(first, last) + 1 >= 2 * w) now = read(dayOffset(last, 1 - w), last);
  }
  // Five steps: a week each until there are five weeks, then the whole record in five equal parts. A daily
  // average leaves today out once there is an earlier day; a count may include it, it only grows.
  const span = days >= STEPS * 7 ? days / STEPS : 7;
  const end = !week && part !== 'lift' && first < today ? dayOffset(today, -1) : today;
  const steps = Array.from({ length: STEPS }, (_, i) => {
    const a = dayOffset(first, Math.round(i * span)), b = dayOffset(first, Math.round((i + 1) * span) - 1);
    return a > end ? null : read(a, b > end && part !== 'dose' ? end : b); // a dose week counts all of its planned days, so its vial fills through the week
  });
  return { part, name, unit, first, days, w, then, now, steps };
}

// ── The four parts, each a pure read of its own data ─────────────────────────
type Gym = Pick<ReturnType<typeof useGymSetup>, 'customExercises' | 'machineSetups'>;
export function liftGains(lifts: ScoreInput['lifts'], gym: Gym, unit: PlateUnit, today: string): LiftGain[] {
  const show = (kg: number) => roundWeight(unit === 'lb' ? kg * LB : kg, unit);
  const known = new Map([...LIFT_EXERCISES, ...gym.customExercises].map((e) => [e.id, e]));
  // The five trained most, by the weight on them; body-weight lifts (counted in reps) come after.
  const all = [...summarise(lifts).values()].sort((a, b) => b.points.length - a.points.length || b.delta - a.delta);
  const out = all.slice(0, 5).map((s): LiftGain => {
    const setup = gym.machineSetups[s.exerciseId];
    const ex = known.get(s.exerciseId);
    const r = routeFor(ex, setup?.loader);
    const reps = s.metric === 'reps';
    const art: LiftArt = reps ? { kind: 'reps' }
      : r.loader === 'barbell' ? { kind: 'bar' }
      : r.loader === 'dumbbell' ? { kind: 'pair' }
      : r.loader === 'stack' ? { kind: 'stack' }
      : r.loader === 'assisted' && r.family ? { kind: 'machine', family: r.family }
      : { kind: 'pile' };
    const bar = rememberedBar(s.exerciseId, unit, setup);
    const at = (best: number, date: string): Read => {
      const v = reps ? best : show(best);
      const plates = art.kind === 'bar' ? splitBarbell(unit, v, bar).plates : art.kind === 'pile' ? splitPerSide(unit, r.loader === 'plates' ? v / 2 : v).plates : [];
      return { v, f: 0, plates, date };
    };
    const pts = s.points.map((p) => ({ d: dayOf(p.session.date), best: p.best }));
    const first = pts[0], last = pts[pts.length - 1];
    const read: Reader = (from, to) => { const x = pts.filter((p) => p.d >= from && p.d <= to).pop(); return x ? at(x.best, x.d) : null; };
    const g = shape('lift', ex?.l ?? s.exerciseId, reps ? 'reps' : unit, pts.map((p) => p.d), today, read)!;
    // A lift compares its first session with its latest, not a stretch with a stretch.
    return { ...g, id: s.exerciseId, art, max: reps ? s.best : show(s.best), w: 28, then: at(first.best, first.d), now: last.d > first.d ? at(last.best, last.d) : null };
  });
  const moved = (g: LiftGain) => (g.now ? g.now.v - g.then.v : 0);
  return out.sort((a, b) => Number(a.unit === 'reps') - Number(b.unit === 'reps') || moved(b) - moved(a));
}

/** Someone who only logs cardio: minutes a week, drawn on a stopwatch filled against their best stretch. */
export function cardioGain(lifts: ScoreInput['lifts'], today: string): LiftGain | null {
  const xs = lifts.flatMap((s) => (s.cardio && s.cardio.min > 0 ? [{ d: dayOf(s.date), min: s.cardio.min }] : [])).filter((x) => x.d && x.d <= today).sort((a, b) => (a.d < b.d ? -1 : 1));
  if (!xs.length) return null;
  const g = shape('lift', daysBetween(xs[0].d, today) < 7 ? 'Cardio this week' : 'Cardio a week', 'min', xs.map((x) => x.d), today, (from, to) => {
    const min = xs.reduce((t, x) => (x.d >= from && x.d <= to ? t + x.min : t), 0);
    // A stretch shorter than a week is that week so far, not a week scaled up from it.
    return min ? { v: Math.round((min * 7) / Math.max(7, daysBetween(from, to) + 1)), f: 0, plates: [], date: to } : null;
  }, true)!;
  return { ...g, id: 'cardio', art: { kind: 'cardio' }, max: Math.max(...[g.then, g.now, ...g.steps].map((r) => r?.v ?? 0)) };
}
/** The Training readings: the lifts, or the cardio when there are no lifts. */
export function trainingGains(lifts: ScoreInput['lifts'], gym: Gym, unit: PlateUnit, today: string): LiftGain[] {
  const out = liftGains(lifts, gym, unit, today);
  const cardio = out.length ? null : cardioGain(lifts, today);
  return cardio ? [cardio] : out;
}

// ── Doses: planned doses taken ───────────────────────────────────────────────
const NONE: ScoreInput['doses'] = [];
/** One stack item, while it was active (both ends included). `plan` = Home's schedule for it, begun on `day`. */
type Planned = { name: string; begins: string; ends: string; gap: number | null; stack: Protocol; plan: (day: string) => Protocol[] };
const nameOf = (s: string | undefined) => (s || '').toLowerCase().trim();

/** The stack items a dose can be planned by. The app doesn't store when a compound joined a stack, so one
 *  without its own start date counts from its first logged dose in that stack: earlier days are not misses. */
function plannedItems(protocols: ScoreInput['protocols'], days: Map<string, string[]>): Planned[] {
  return (protocols || []).flatMap((stack) => (stack.items || []).flatMap((it): Planned[] => {
    const name = nameOf(it.compound);
    const born = dayOf(stack.startDate) || (typeof stack.id === 'number' && stack.id > 1e12 ? localDateStr(new Date(stack.id)) : '');
    const begins = dayOf(it.startDate) || days.get(name)?.find((d) => d >= born);
    if (!begins) return [];
    // As on Home: the item's own end date, else the stack's last week.
    const ends = dayOf(it.endDate) || (stack.weeks && stack.startDate ? dayOffset(dayOf(stack.startDate), stack.weeks * 7 - 1) : '9999-12-31');
    const plan = (day: string): Protocol[] => [{ id: stack.id, name: stack.name, startDate: day, items: [{ compound: it.compound, dose: '', freq: it.freq }] }];
    // As needed, or a frequency Home can't schedule: nothing is planned.
    const probe = plan(begins);
    if (!Array.from({ length: 7 }, (_, k) => dayOffset(begins, k)).some((d) => getScheduledOn(probe, parseLocalDate(d), NONE).length)) return [];
    return [{ name, begins, ends, gap: fixedGap(it.freq), stack, plan }];
  }));
}

/** Planned and taken from `from` to `to`, both included, by Home's own schedule (getScheduledOn). Taken is
 *  capped at planned for each compound: an extra dose never reads "13 of 12", nor hides another one's miss. */
function countPlan(items: Planned[], perDay: Map<string, Map<string, number>>, days: Map<string, string[]>, from: string, to: string): { taken: number; planned: number } {
  let taken = 0, planned = 0;
  const window = Array.from({ length: daysBetween(from, to) + 1 }, (_, k) => dayOffset(from, k));
  for (const name of new Set(items.map((x) => x.name))) {
    const mine = items.filter((x) => x.name === name && x.begins <= to && x.ends >= from).map((x) => {
      // Every other day, weekly and longer are due counting from the last dose, as on Home; overdue = due now.
      const last = x.gap ? days.get(name)?.filter((d) => d < from && d >= x.begins).pop() : undefined;
      const due = last ? dayOffset(last, x.gap!) : x.begins;
      const start = last && due < from ? from : due;
      // Home's answer for one round of the schedule (a week, or its gap), then repeated: years open quickly.
      const plan = x.plan(start);
      const round = Array.from({ length: x.gap ?? 7 }, (_, k) => { const s = getScheduledOn(plan, parseLocalDate(dayOffset(start, k)), NONE)[0]; return s ? s.perDay ?? 1 : 0; });
      return { ...x, round, offset: daysBetween(start, from) };
    });
    let got = 0, exp = 0;
    const had = perDay.get(name);
    for (let k = 0; mine.length && k < window.length; k++) {
      const d = window[k];
      // The same compound in two stacks is one plan, as on Home: the first that has it due.
      const on = mine.filter((x) => d >= x.begins && d <= x.ends && !cycleDay(x.stack, d)?.rest);
      if (!on.length) continue;
      const n = on.map((x) => (k + x.offset < 0 ? 0 : x.round[(k + x.offset) % x.round.length])).find(Boolean) ?? 0;
      exp += n;
      got += Math.min(had?.get(d) ?? 0, Math.max(1, n)); // a late dose still counts; two at once don't cover a missed day
    }
    planned += exp; taken += Math.min(got, exp);
  }
  return { taken, planned };
}

export function doseGain(doses: ScoreInput['doses'], protocols: ScoreInput['protocols'], today: string): Gain | null {
  const all = doses.map((d) => ({ n: nameOf(d.peptide), d: dayOf(d.date) })).filter((x) => x.d && x.d <= today).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  if (!all.length) return null;
  const first = all[0].d;
  const perDay = new Map<string, Map<string, number>>();
  all.forEach((x) => { const m = perDay.get(x.n) ?? new Map<string, number>(); perDay.set(x.n, m.set(x.d, (m.get(x.d) ?? 0) + 1)); });
  const days = new Map([...perDay].map(([n, m]) => [n, [...m.keys()]]));
  const items = plannedItems(protocols, days);
  const counted = all.filter((x) => items.some((i) => i.name === x.n && x.d >= i.begins && x.d <= i.ends)).map((x) => x.d);
  if (counted.length && daysBetween(first, counted[0]) <= 14) {
    const g = shape('dose', 'Doses taken', '', counted, today, (from, to) => {
      const { taken, planned } = countPlan(items, perDay, days, from, to);
      return taken ? { v: taken, of: planned, f: taken / planned, plates: [], date: to } : null; // none taken = nothing to show, never a zero
    }, true);
    if (g) return g;
  }
  // No plan to count against: how many were logged. The vial fills against their own best stretch.
  const read: Reader = (from, to) => {
    const c = all.filter((x) => x.d >= from && x.d <= to).length;
    return c ? { v: c, f: c / (daysBetween(from, to) + 1), plates: [], date: to } : null;
  };
  const g = shape('dose', 'Doses taken', '', all.map((x) => x.d), today, read, true)!;
  const best = Math.max(...[g.then, g.now, ...g.steps].map((r) => r?.f ?? 0));
  const fill = <T extends Read | null>(r: T): T => (r ? { ...r, f: r.f / best } : r);
  return { ...g, then: fill(g.then), now: fill(g.now), steps: g.steps.map(fill) };
}

export function foodGain(fuel: DayFuel[], goal: number, today: string): Gain | null {
  const xs = fuel.filter((f) => f.protein > 0 && f.date <= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!xs.length) return null;
  return shape('food', xs[0].date === today ? 'Protein today' : 'Protein a day', 'g', xs.map((f) => f.date), today, (from, to) => {
    const x = xs.filter((f) => f.date >= from && f.date <= to); if (!x.length) return null;
    const v = avg(x.map((f) => f.protein)); return { v: Math.round(v), of: goal, f: v / goal, plates: [], date: to };
  });
}

type Water = ReturnType<typeof useWater>;
type Units = Water['plan']['units'];
export function waterGain(history: Water['history'], totalOz: number, goalFor: Water['goalFor'], units: Units, toUnit: (oz: number, units: Units) => number, today: string): Gain | null {
  const xs = Object.entries({ ...history, ...(totalOz > 0 ? { [today]: totalOz } : {}) }).filter(([d, oz]) => oz > 0 && d <= today).sort();
  if (!xs.length) return null;
  return shape('water', xs[0][0] === today ? 'Water today' : 'Water a day', units, xs.map(([d]) => d), today, (from, to) => {
    const x = xs.filter(([d]) => d >= from && d <= to); if (!x.length) return null;
    const goal = avg(x.map(([d]) => goalFor(d) || 1)); const v = avg(x.map(([, oz]) => oz));
    return { v: toUnit(v, units), of: toUnit(goal, units), f: v / goal, plates: [], date: to };
  });
}

export function weightRead(weights: ScoreInput['weights'], unit: PlateUnit) {
  if (!weights.length) return null;
  const w = [...weights].sort((a, b) => (a.date < b.date ? -1 : 1));
  const show = (kg: number) => (unit === 'lb' ? Math.round(kg * LB) : Math.round(kg * 10) / 10);
  return { then: show(w[0].kg), now: w.length > 1 ? show(w[w.length - 1].kg) : null, unit };
}

// ── Words ────────────────────────────────────────────────────────────────────
const num = (v: number) => (Math.round(v * 100) / 100).toLocaleString('en-US');
/** A reading as a line: "24 of 28" for a dose plan, "185" for the rest. */
export const readText = (g: Gain, r: Read) => (g.part === 'dose' && r.of ? `${r.v} of ${r.of}` : num(r.v));

/** The part's one line. A real step up reads as a gain; a small change, none, or a drop is just today's
 *  number, plainly. */
export function headline(g: Gain): { n: string; u: string; up: boolean } {
  const r = g.now ?? g.then;
  const d = g.now && g.part !== 'dose' ? g.now.v - g.then.v : 0;
  if (d > 0 && d >= g.then.v * 0.05) return { n: `+${num(d)}`, u: g.unit, up: true };
  return { n: readText(g, r), u: g.unit, up: false };
}

/** "Dec 6" while it is recent, "Dec 2024" once a month says enough. */
export function dateLabel(date: string, today: string): string {
  const near = daysBetween(date, today) < 60 || date.slice(0, 7) === today.slice(0, 7);
  return parseLocalDate(date).toLocaleDateString('en-US', near ? { month: 'short', day: 'numeric' } : { month: 'short', year: 'numeric' });
}
/** The two cards' labels. "Now" only while the last log is recent; an old one says its own date. */
export function pairLabels(g: Gain, today: string): [string, string] {
  if (!g.now) return [g.first === today ? 'Today' : dateLabel(g.first, today), g.part === 'dose' || g.unit === 'min' ? 'Next week' : g.part === 'lift' ? 'Next workout' : 'Tomorrow'];
  const then = dateLabel(g.first, today);
  if (daysBetween(g.now.date, today) <= (g.part === 'lift' ? 28 : 7)) return [then, 'Now'];
  const now = dateLabel(g.now.date, today);
  const day = (d: string) => parseLocalDate(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return now === then ? [day(g.first), day(g.now.date)] : [then, now];
}
