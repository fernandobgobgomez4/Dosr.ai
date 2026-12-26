// "Am I getting better?" in each of the four parts, from what the app already stores (Progress, 1.1.2).
// Two reads per part: then and now (the same length of time at each end), and five steps from the first log
// to today. Averages are over days with a log, so a day not logged is never counted as a zero.
import { dayOf, dayOffset, dosePlan } from './dosePlan';
import { summarise } from '../liftStats';
import { LIFT_EXERCISES } from '../lifts';
import { roundWeight, splitBarbell, splitPerSide, type PlateUnit } from '../plates';
import { rememberedBar, routeFor, type MachineFamily } from '../liftLoaders';
import { daysBetween, parseLocalDate } from '../dates';
import type { useGymSetup } from '../AppDataContext';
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
const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
/** How long "then" and "now" each last: 4 weeks, a week, or a day, whichever fits twice before today. */
const windowOf = (days: number) => (days > 56 ? 28 : days > 14 ? 7 : 1);
type Reader = (from: string, to: string) => Read | null;

/** How one lift is drawn at a weight (`v`, in the user's unit): the kit it's really done with, and the plates on it. */
export function liftDrawing(ex: Parameters<typeof routeFor>[0], id: string, setup: Gym['machineSetups'][string] | undefined, unit: PlateUnit, reps = false) {
  const r = routeFor(ex, setup?.loader);
  const art: LiftArt = reps ? { kind: 'reps' }
    : r.loader === 'barbell' ? { kind: 'bar' }
    : r.loader === 'dumbbell' ? { kind: 'pair' }
    : r.loader === 'stack' ? { kind: 'stack' }
    : r.loader === 'assisted' && r.family ? { kind: 'machine', family: r.family }
    : { kind: 'pile' };
  const bar = rememberedBar(id, unit, setup);
  const platesAt = (v: number) => (art.kind === 'bar' ? splitBarbell(unit, v, bar).plates : art.kind === 'pile' ? splitPerSide(unit, r.loader === 'plates' ? v / 2 : v).plates : []);
  return { art, platesAt };
}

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
export function liftGains(lifts: ScoreInput['lifts'], gym: Gym, unit: PlateUnit, today: string, /** This lift is always one of them. */ lead?: string): LiftGain[] {
  const show = (kg: number) => roundWeight(unit === 'lb' ? kg * LB : kg, unit);
  const known = new Map([...LIFT_EXERCISES, ...gym.customExercises].map((e) => [e.id, e]));
  // The five trained most, by the weight on them; body-weight lifts (counted in reps) come after.
  const all = [...summarise(lifts).values()].sort((a, b) => Number(b.exerciseId === lead) - Number(a.exerciseId === lead) || b.points.length - a.points.length || b.delta - a.delta);
  const out = all.slice(0, 5).map((s): LiftGain => {
    const setup = gym.machineSetups[s.exerciseId];
    const ex = known.get(s.exerciseId);
    const reps = s.metric === 'reps';
    const { art, platesAt } = liftDrawing(ex, s.exerciseId, setup, unit, reps);
    const at = (best: number, date: string): Read => {
      const v = reps ? best : show(best);
      return { v, f: 0, plates: platesAt(v), date };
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

/** Cardio: minutes a week, drawn on a stopwatch filled against their best stretch. */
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
/** Lifts lead while one was logged this recently; after that, whichever was logged last does. */
const LIFTS_LEAD_DAYS = 14;
/** The Training readings, the one the shelf leads with first: the lifts and the cardio, each when logged. */
export function trainingGains(lifts: ScoreInput['lifts'], gym: Gym, unit: PlateUnit, today: string): LiftGain[] {
  const out = liftGains(lifts, gym, unit, today);
  const cardio = cardioGain(lifts, today);
  if (!cardio) return out;
  const last = (is: (s: ScoreInput['lifts'][number]) => boolean) => lifts.reduce((m, s) => { const d = dayOf(s.date); return is(s) && d <= today && d > m ? d : m; }, '');
  const lift = last((s) => s.sets.length > 0), ran = last((s) => !!s.cardio && s.cardio.min > 0);
  return lift && (daysBetween(lift, today) < LIFTS_LEAD_DAYS || lift >= ran) ? [...out, cardio] : [cardio, ...out];
}

export function doseGain(doses: ScoreInput['doses'], protocols: ScoreInput['protocols'], today: string): Gain | null {
  const { all, counted, count } = dosePlan(doses, protocols, today);
  if (!all.length) return null;
  if (counted.length && daysBetween(all[0].d, counted[0]) <= 14) {
    const g = shape('dose', 'Doses taken', '', counted, today, (from, to) => {
      const { taken, planned } = count(from, to);
      // Planned and none taken is a real zero once the stretch is over: someone who stopped sees "0 of 28", not
      // their last good month. Nothing planned (off weeks, a finished cycle) has no reading.
      return taken || (planned && to < today) ? { v: taken, of: planned, f: taken / planned, plates: [], date: to } : null;
    }, true);
    if (g) return g;
  }
  // No plan to count against: how many were logged. The vial fills against their own best stretch.
  const read: Reader = (from, to) => {
    // A plan was due here and none of it was taken: that zero, not a count (as above, and as the score reads it).
    if (from > all[0].d && to < today) { const p = count(from, to); if (p.planned && !p.taken) return { v: 0, of: p.planned, f: 0, plates: [], date: to }; }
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
