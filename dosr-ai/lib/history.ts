// History's one read (E27, 12-10): every log type folded into days. Fernando: "History = free, raw data,
// easy to scan: main points on screen, tap into a part for detail", covering doses, lifts, cardio, food
// and water (until now the History wedge only read doses). Pure: the screen passes AppData in, so the
// same read serves both layouts and can be checked without a phone (lib/history.check.ts).
//
// The four parts are the Hand's four cards (A dose · K lift · Q food · J water). Cardio rides with K,
// as it does on the Home card and the streak. Water keeps a total per past day (lib/water.ts history)
// and today's sips; a day with neither has no J entry, never a 0.
import type { Dose } from './streak';
import type { LiftSession } from './lifts';
import type { Food, FoodLog } from './foods';
import type { WaterEntry, WaterHistory } from './water';
import type { Cardio } from './cardio';

export type HistoryPart = 'dose' | 'lift' | 'food' | 'water';
export const HISTORY_PARTS: HistoryPart[] = ['dose', 'lift', 'food', 'water'];
export const PART_RANK: Record<HistoryPart, string> = { dose: 'A', lift: 'K', food: 'Q', water: 'J' };

export type DoseItem = { id: number; compound: string; time: string; route: string; site?: string; amount?: string; unit?: string };
export type LiftItem = { id: string; exerciseId: string; sets: LiftSession['sets']; cardio?: Cardio };
export type FoodItem = { id: string; meal: string; foodId: string; name: string; servings: number; kcal: number; p: number };
export type WaterItem = { oz: number; entries: WaterEntry[] };

export type HistoryDay = {
  date: string;
  dose: DoseItem[];
  lift: LiftItem[];
  food: FoodItem[];
  water: WaterItem | null;
  /** Which parts have anything on this day, in Hand order. */
  parts: HistoryPart[];
};

export type HistoryInput = {
  doses: Dose[];
  liftSessions: LiftSession[];
  nutritionLogs: FoodLog[];
  findFood: (id: string) => Food | undefined;
  /** Past days' water totals, oz. */
  waterHistory: WaterHistory;
  /** Today's water: its local day-key and sips (lib/water.ts useWater). */
  waterToday?: { date: string; entries: WaterEntry[]; totalOz: number };
};

const day = (d: string | undefined) => (d || '').slice(0, 10);

/** Every logged day, newest first. */
export function historyDays(x: HistoryInput): HistoryDay[] {
  const map = new Map<string, HistoryDay>();
  const at = (date: string) => {
    let d = map.get(date);
    if (!d) {
      d = { date, dose: [], lift: [], food: [], water: null, parts: [] };
      map.set(date, d);
    }
    return d;
  };

  for (const d of x.doses) {
    const k = day(d.date);
    if (!k) continue;
    at(k).dose.push({ id: d.id, compound: d.peptide, time: d.time || '', route: d.route || 'SubQ', site: d.site, amount: d.amount, unit: d.unit });
  }
  for (const s of x.liftSessions) {
    const k = day(s.date);
    if (!k || (!s.cardio && !s.sets?.length)) continue;
    at(k).lift.push({ id: s.id, exerciseId: s.exerciseId, sets: s.sets || [], cardio: s.cardio });
  }
  for (const l of x.nutritionLogs) {
    const k = day(l.date);
    if (!k) continue;
    const f = x.findFood(l.foodId);
    const n = l.servings || 1;
    at(k).food.push({
      id: l.id,
      meal: l.meal,
      foodId: l.foodId,
      name: f?.name ?? 'Food',
      servings: n,
      // Raw, like Nutrition's totals (lib/nutritionPlan.ts): rounded only for display, so a day adds up the same.
      kcal: (f?.cal || 0) * n,
      p: (f?.p || 0) * n,
    });
  }
  for (const [k, oz] of Object.entries(x.waterHistory || {})) {
    if (oz > 0) at(k).water = { oz: Math.round(oz), entries: [] };
  }
  const t = x.waterToday;
  if (t?.date && t.totalOz > 0) at(t.date).water = { oz: Math.round(t.totalOz), entries: t.entries };

  const out = [...map.values()].sort((a, b) => (a.date < b.date ? 1 : -1));
  for (const d of out) {
    d.dose.sort((a, b) => mins(a.time) - mins(b.time)); // "8:00" (a CSV import) before "20:00"
    d.parts = HISTORY_PARTS.filter((p) => (p === 'water' ? !!d.water : d[p].length > 0));
  }
  return out;
}

const mins = (t: string) => { const [h, m] = t.split(':').map(Number); return (h || 0) * 60 + (m || 0); };

/** Today's water folded onto days built without it: only today's day is copied, so a sip doesn't rebuild
 *  the whole history (E27 verifier). Same result as passing `waterToday` to historyDays. */
export function withTodayWater(days: HistoryDay[], t: HistoryInput['waterToday']): HistoryDay[] {
  if (!t?.date || !(t.totalOz > 0)) return days;
  const water = { oz: Math.round(t.totalOz), entries: t.entries };
  const i = days.findIndex((d) => d.date === t.date);
  const base: HistoryDay = i >= 0 ? days[i] : { date: t.date, dose: [], lift: [], food: [], water: null, parts: [] };
  const next: HistoryDay = { ...base, water };
  next.parts = HISTORY_PARTS.filter((p) => (p === 'water' ? true : next[p].length > 0));
  if (i >= 0) return [...days.slice(0, i), next, ...days.slice(i + 1)];
  const at = days.findIndex((d) => d.date < t.date);
  return at < 0 ? [...days, next] : [...days.slice(0, at), next, ...days.slice(at)];
}

/** A day's food totals, summed raw and rounded once (kcal whole, protein to 0.1 g). */
export function foodTotals(items: FoodItem[]) {
  const t = items.reduce((a, f) => ({ kcal: a.kcal + f.kcal, p: a.p + f.p }), { kcal: 0, p: 0 });
  return { kcal: Math.round(t.kcal), p: Math.round(t.p * 10) / 10 };
}

/** Distinct meal ids in a day's food, in the order they were logged (the screen orders and labels them from the plan). */
export function mealsOf(items: FoodItem[]) {
  return [...new Set(items.map((f) => f.meal))];
}

/** Distinct compounds of a day's doses. */
export function compoundsOf(items: DoseItem[]) {
  return [...new Set(items.map((d) => d.compound))];
}

/** Sets and volume (kg) of a day's strength sessions; cardio minutes apart. */
export function liftTotals(items: LiftItem[]) {
  let sets = 0, kg = 0, cardioMin = 0, lifts = 0;
  for (const s of items) {
    if (s.cardio) { cardioMin += s.cardio.min; continue; }
    lifts++;
    for (const x of s.sets) { sets++; kg += Math.max(0, x.weight) * x.reps; }
  }
  return { lifts, sets, kg, cardioMin };
}

/** Days with a part logged on or after `from` (YYYY-MM-DD), for the strips. */
export function daysWith(days: HistoryDay[], part: HistoryPart, from: string) {
  return days.filter((d) => d.date >= from && d.parts.includes(part)).length;
}
