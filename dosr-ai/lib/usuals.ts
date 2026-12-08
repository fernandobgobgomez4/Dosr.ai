// Your usuals (1.0.9 brief, part 3): a meal you keep repeating, found from your own logs, so one tap
// logs all of it. Plain counting on the phone, no AI, nothing stored: it's worked out from the log.
//
// The rule: the same set of foods, in the same meal slot, on 3 or more different days of the last 14
// (the day being logged counts as one of the 14). One usual per meal slot: the set seen on the most
// days, a tie going to the one you had most recently.
//   - The key is the set of food ids, sorted. Amounts are NOT part of it: 2 eggs one day and 3 the
//     next is still your usual breakfast. Two logs of one food in a slot on one day add up.
//   - The amount "Log it" uses is the middle (median) of what you had on those days, snapped to half
//     a portion (the − / + step everywhere else), never below one step.
import { portionMult, type Food, type FoodLog } from './foods';
import { parseLocalDate, shiftDays } from './dates';

export const USUAL_MIN_DAYS = 3;
export const USUAL_WINDOW_DAYS = 14;

export type Usual = {
  /** One per food, in the order you first logged them that day. */
  items: { food: Food; servings: number }[];
  /** Days in the window you had exactly this set in this slot. */
  days: number;
  /** The latest of those days, YYYY-MM-DD. */
  last: string;
};

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * The usual for `meal` as of `date` (YYYY-MM-DD, the day being logged), or null.
 * `find` resolves a food id (FOOD_DB + custom foods); a food that's gone drops out of the usual.
 */
export function usualFor(meal: string | undefined, date: string, logs: FoodLog[], find: (id: string) => Food | undefined): Usual | null {
  if (!meal) return null;
  const from = shiftDays(-(USUAL_WINDOW_DAYS - 1), parseLocalDate(date));
  // Each day's plate in this slot: food id → servings that day, in the order first logged.
  const days = new Map<string, Map<string, number>>();
  for (const l of logs) {
    if (l.meal !== meal || l.date < from || l.date > date || !(l.servings > 0)) continue;
    const day = days.get(l.date) ?? new Map<string, number>();
    day.set(l.foodId, (day.get(l.foodId) ?? 0) + l.servings);
    days.set(l.date, day);
  }
  const groups = new Map<string, { dates: string[]; plates: Map<string, number>[] }>();
  for (const [d, plate] of days) {
    const key = [...plate.keys()].sort().join('|');
    const g = groups.get(key) ?? { dates: [], plates: [] };
    g.dates.push(d);
    g.plates.push(plate);
    groups.set(key, g);
  }
  const best = [...groups.values()]
    .filter((g) => g.dates.length >= USUAL_MIN_DAYS)
    .map((g) => ({ ...g, last: g.dates.reduce((a, b) => (b > a ? b : a)) }))
    .sort((a, b) => b.dates.length - a.dates.length || (a.last < b.last ? 1 : a.last > b.last ? -1 : 0))[0];
  if (!best) return null;
  const latest = best.plates[best.dates.indexOf(best.last)];
  const items: Usual['items'] = [];
  for (const id of latest.keys()) {
    const food = find(id);
    if (!food) continue;
    const step = portionMult(food) * 0.5;
    const mid = median(best.plates.map((p) => p.get(id) ?? 0));
    items.push({ food, servings: step > 0 ? Math.max(step, Math.round(mid / step) * step) : mid });
  }
  return items.length ? { items, days: best.dates.length, last: best.last } : null;
}

/** The usual's foods not yet in `date`'s slot: what "Log it" adds. None left = it's logged, the card steps away. */
export function usualMissing(u: Usual, meal: string, date: string, logs: FoodLog[]): Usual['items'] {
  const have = new Set(logs.filter((l) => l.date === date && l.meal === meal && l.servings > 0).map((l) => l.foodId));
  return u.items.filter((x) => !have.has(x.food.id));
}
