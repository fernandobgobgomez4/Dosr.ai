// "Am I getting better?" in each of the four parts, from what the app already stores (Progress, 1.1.2).
// Two reads per part: then and now (the same length of time at each end), and five steps from the first log
// to today. Averages are over days with a log, so a day not logged is never counted as a zero.
import { useProgress, dayOffset } from './useProgress';
import { toUnit, useWater } from '../water';
import { summarise } from '../liftStats';
import { LIFT_EXERCISES } from '../lifts';
import { cycleDay, doseWindow } from '../streak';
import { plateUnit, roundWeight, splitBarbell, splitPerSide, type PlateUnit } from '../plates';
import { rememberedBar, routeFor, type MachineFamily } from '../liftLoaders';
import { useGymSetup, usePrefs } from '../AppDataContext';
import { daysBetween, localDateStr, parseLocalDate } from '../dates';
import type { HistoryPart } from '../history';
import type { DayFuel, ScoreInput } from './score';

/** What a lift is drawn as: only a barbell lift is ever a loaded bar. */
export type LiftArt = { kind: 'bar' | 'pair' | 'stack' | 'pile' | 'reps' } | { kind: 'machine'; family: MachineFamily };
/** One reading: `v` in the user's unit, `f` = how full its drawing is, `date` = the last day it covers. */
export type Read = { v: number; f: number; of?: number; plates: number[]; date: string };
export type Gain = { part: HistoryPart; name: string; unit: string; first: string; days: number; w: number; then: Read; now: Read | null; steps: (Read | null)[] };
export type LiftGain = Gain & { id: string; art: LiftArt; max: number };

const STEPS = 5;
const LB = 2.20462;
const d10 = (d: string) => (d || '').slice(0, 10);
const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
/** How long "then" and "now" each last: 4 weeks once there are 8, a week once there are 2, else a day. */
const windowOf = (days: number) => (days >= 56 ? 28 : days >= 14 ? 7 : 1);
type Reader = (from: string, to: string) => Read | null;

function shape(part: HistoryPart, name: string, unit: string, first: string, last: string, today: string, read: Reader): Gain | null {
  const days = daysBetween(first, today) + 1;
  const w = part === 'dose' ? Math.max(7, windowOf(days)) : windowOf(days); // a dose plan is counted by the week
  const then = read(first, dayOffset(first, w - 1));
  if (!then) return null;
  // Now = the last window; today only counts once there is nothing newer to show. Nothing logged lately = the
  // last stretch that was, under its own date. The two never share a day.
  let now: Read | null = null;
  if (days >= Math.max(2, 2 * w)) {
    now = (days > 2 ? read(dayOffset(today, -w), dayOffset(today, -1)) : null) ?? read(today, today);
    if (!now && daysBetween(first, last) + 1 >= 2 * w) now = read(dayOffset(last, 1 - w), last);
  }
  // Five steps: a week each until there are five weeks, then the whole record in five equal parts.
  const span = days >= STEPS * 7 ? days / STEPS : 7;
  const steps = Array.from({ length: STEPS }, (_, i) => {
    const a = dayOffset(first, Math.round(i * span)), b = dayOffset(first, Math.round((i + 1) * span) - 1);
    return a > today ? null : read(a, b > today && part !== 'dose' ? today : b); // a dose week counts all of its planned days, so its vial fills through the week
  });
  return { part, name, unit, first, days, w, then, now, steps };
}

// ── The four parts, each a pure read of its own data ─────────────────────────
type Gym = Pick<ReturnType<typeof useGymSetup>, 'customExercises' | 'machineSetups'>;
function liftGains(lifts: ScoreInput['lifts'], gym: Gym, unit: PlateUnit, today: string): LiftGain[] {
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
    const pts = s.points.map((p) => ({ d: d10(p.session.date), best: p.best }));
    const first = pts[0], last = pts[pts.length - 1];
    const read: Reader = (from, to) => { const x = pts.filter((p) => p.d >= from && p.d <= to).pop(); return x ? at(x.best, x.d) : null; };
    const g = shape('lift', ex?.l ?? s.exerciseId, reps ? 'reps' : unit, first.d, last.d, today, read)!;
    // A lift compares its first session with its latest, not a stretch with a stretch.
    return { ...g, id: s.exerciseId, art, max: reps ? s.best : show(s.best), w: 28, then: at(first.best, first.d), now: last.d > first.d ? at(last.best, last.d) : null };
  });
  const moved = (g: LiftGain) => (g.now ? g.now.v - g.then.v : 0);
  return out.sort((a, b) => Number(a.unit === 'reps') - Number(b.unit === 'reps') || moved(b) - moved(a));
}

function doseGain(doses: ScoreInput['doses'], protocols: ScoreInput['protocols'], today: string): Gain | null {
  const all = doses.map((d) => ({ n: (d.peptide || '').toLowerCase().trim(), d: d10(d.date) })).filter((x) => x.d && x.d <= today).sort((a, b) => (a.d < b.d ? -1 : 1));
  if (!all.length) return null;
  const first = all[0].d, last = all[all.length - 1].d;
  const byName = new Map<string, Set<string>>();
  all.forEach((x) => { if (!byName.has(x.n)) byName.set(x.n, new Set()); byName.get(x.n)!.add(x.d); });
  // With a plan: planned doses taken, counted the way Progress scores them (score.ts dosesOnSchedule).
  const items = (protocols || []).flatMap((p) => (p.items || []).map((it) => ({ p, w: doseWindow(it.freq as never), mine: byName.get((it.compound || '').toLowerCase().trim()) }))).filter((x) => x.w && x.mine);
  const start = items.map((x) => d10(x.p.startDate ?? '')).sort()[0] ?? '';
  const from0 = start > first ? all.find((x) => x.d >= start)?.d : first;
  if (items.length && from0 && daysBetween(first, from0) <= 14) {
    const read: Reader = (from, to) => {
      const n = daysBetween(from, to) + 1;
      let exp = 0, got = 0;
      items.forEach(({ p, w, mine }) => {
        const begins = d10(p.startDate ?? '');
        let on = 0, days = 0;
        for (let k = 0; k < n; k++) { const d = dayOffset(from, k); if (d >= begins && !cycleDay(p, d)?.rest) on++; if (mine!.has(d)) days++; }
        const e = Math.ceil(on / w!);
        exp += e; got += Math.min(e, days);
      });
      return exp && got ? { v: got, of: exp, f: got / exp, plates: [], date: to } : null; // none taken = nothing to show, never a zero
    };
    const g = shape('dose', 'Doses taken', '', from0, last, today, read);
    if (g) return g;
  }
  // No plan to count against: how many were logged. The vial fills against their own best stretch.
  const read: Reader = (from, to) => {
    const c = all.filter((x) => x.d >= from && x.d <= to).length;
    return c ? { v: c, f: c / (daysBetween(from, to) + 1), plates: [], date: to } : null;
  };
  const g = shape('dose', 'Doses taken', '', first, last, today, read)!;
  const best = Math.max(...[g.then, g.now, ...g.steps].map((r) => r?.f ?? 0));
  const fill = <T extends Read | null>(r: T): T => (r ? { ...r, f: r.f / best } : r);
  return { ...g, then: fill(g.then), now: fill(g.now), steps: g.steps.map(fill) };
}

function foodGain(fuel: DayFuel[], goal: number, today: string): Gain | null {
  const xs = fuel.filter((f) => f.protein > 0 && f.date <= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!xs.length) return null;
  return shape('food', xs[0].date === today ? 'Protein today' : 'Protein a day', 'g', xs[0].date, xs[xs.length - 1].date, today, (from, to) => {
    const x = xs.filter((f) => f.date >= from && f.date <= to); if (!x.length) return null;
    const v = avg(x.map((f) => f.protein)); return { v: Math.round(v), of: goal, f: v / goal, plates: [], date: to };
  });
}

type Water = ReturnType<typeof useWater>;
function waterGain(history: Water['history'], totalOz: number, goalFor: Water['goalFor'], units: Water['plan']['units'], today: string): Gain | null {
  const xs = Object.entries({ ...history, ...(totalOz > 0 ? { [today]: totalOz } : {}) }).filter(([d, oz]) => oz > 0 && d <= today).sort();
  if (!xs.length) return null;
  return shape('water', xs[0][0] === today ? 'Water today' : 'Water a day', units, xs[0][0], xs[xs.length - 1][0], today, (from, to) => {
    const x = xs.filter(([d]) => d >= from && d <= to); if (!x.length) return null;
    const goal = avg(x.map(([d]) => goalFor(d) || 1)); const v = avg(x.map(([, oz]) => oz));
    return { v: toUnit(v, units), of: toUnit(goal, units), f: v / goal, plates: [], date: to };
  });
}

function weightRead(weights: ScoreInput['weights'], unit: PlateUnit) {
  if (!weights.length) return null;
  const w = [...weights].sort((a, b) => (a.date < b.date ? -1 : 1));
  const show = (kg: number) => (unit === 'lb' ? Math.round(kg * LB) : Math.round(kg * 10) / 10);
  return { then: show(w[0].kg), now: w.length > 1 ? show(w[w.length - 1].kg) : null, unit };
}

// ── The hook ─────────────────────────────────────────────────────────────────
// One result per part per data change, shared by the shelves and the opened part (as useProgress does), so
// two years of logs are read once and opening a part reads nothing again.
type Slot<T> = { key?: unknown[]; value?: T };
function shared<T>(slot: Slot<T>, key: unknown[], make: () => T): T {
  if (!slot.key || slot.key.some((k, i) => !Object.is(k, key[i]))) { slot.value = make(); slot.key = key; }
  return slot.value as T;
}
const DOSE: Slot<Gain | null> = {}, LIFT: Slot<LiftGain[]> = {}, EAT: Slot<Gain | null> = {}, DRINK: Slot<Gain | null> = {}, WEIGHT: Slot<ReturnType<typeof weightRead>> = {};

export type Gains = ReturnType<typeof useGains>;
export function useGains() {
  const P = useProgress();
  const water = useWater();
  const gym = useGymSetup();
  const { unitSystem } = usePrefs();
  const unit = plateUnit(unitSystem);
  const i = P.input;
  const today = i.today || localDateStr();
  const units = water.plan.units;
  const dose = shared(DOSE, [i.doses, i.protocols, today], () => doseGain(i.doses, i.protocols, today));
  const lifts = shared(LIFT, [i.lifts, gym.customExercises, gym.machineSetups, unit, today], () => liftGains(i.lifts, gym, unit, today));
  const food = shared(EAT, [i.fuel, i.targets.protein, today], () => foodGain(i.fuel, i.targets.protein, today));
  const drink = shared(DRINK, [water.history, water.totalOz, water.goalFor, units, today], () => waterGain(water.history, water.totalOz, water.goalFor, units, today));
  const weight = shared(WEIGHT, [i.weights, unit], () => weightRead(i.weights, unit));
  const start = [dose, ...lifts, food, drink].flatMap((g) => (g ? [g.first] : [])).sort()[0] ?? null;
  return { P, today, unit, dose, lifts, food, water: drink, weight, start };
}
/** The one gain a part leads with. */
export const leadOf = (g: Gains, p: HistoryPart): Gain | null => (p === 'lift' ? g.lifts[0] ?? null : g[p]);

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
  if (!g.now) return [g.first === today ? 'Today' : dateLabel(g.first, today), g.part === 'lift' ? 'Next workout' : g.part === 'dose' ? 'Next week' : 'Tomorrow'];
  const then = dateLabel(g.first, today);
  if (daysBetween(g.now.date, today) <= (g.part === 'lift' ? 28 : 7)) return [then, 'Now'];
  const now = dateLabel(g.now.date, today);
  const day = (d: string) => parseLocalDate(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return now === then ? [day(g.first), day(g.now.date)] : [then, now];
}
