// How an amount reads on the plate: "1½ breast · 258 g" rather than "2.58 × 100g".
// FoodLog.servings is in the food's base `serv`; a natural portion (lib/foods.ts
// PORTIONS) is shown when the food has one.
import { portionMult, portionOf, servGrams, type Food } from '../../lib/foods';

const FRACTIONS: Record<string, string> = { '0.25': '¼', '0.5': '½', '0.75': '¾' };

export function niceNumber(n: number) {
  const whole = Math.floor(n + 1e-6);
  const rest = Math.round((n - whole) * 4) / 4;
  if (rest === 1) return String(whole + 1);
  const frac = FRACTIONS[String(rest)];
  if (frac) return whole ? `${whole}${frac}` : frac;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** `short` drops the grams, for chips. */
export function amountLabel(food: Food, servings: number, short = false) {
  const portion = portionOf(food);
  const g1 = servGrams(food);
  const grams = g1 ? Math.round(servings * g1) : null;
  const head = portion
    ? `${niceNumber(servings / portionMult(food))} × ${portion.label}`
    : `${niceNumber(servings)} × ${food.serv}`;
  if (short) return portion ? `${niceNumber(servings / portionMult(food))}×` : grams ? `${grams} g` : `${niceNumber(servings)}×`;
  if (portion) return grams ? `${head} · ${grams} g` : head;
  if (grams) return `${grams} g`;
  return head;
}

/** One step of the plate's − / + buttons, in base servings: half a natural portion. */
export function stepOf(food: Food) {
  return portionMult(food) * 0.5;
}

/** Portions of `food` that cover `gap` grams of `macro`, to the nearest half. */
export function portionsFor(food: Food, macro: 'p' | 'c' | 'f', gap: number) {
  const per = food[macro] * portionMult(food);
  if (per <= 0) return 0;
  return Math.max(0.5, Math.round((gap / per) * 2) / 2);
}

export type Fill = { f: Food; portions: number; servings: number; got: number };

/**
 * The foods that best fill what's left of a macro, sized: close to the gap, light
 * on everything else, and the user's own recent foods first. `pool` is searched
 * in order; the first `recentCount` of it are recent foods.
 */
export function fillSuggestions(pool: Food[], macro: 'p' | 'c' | 'f', gap: number, recentCount: number, limit = 3, kcal = macro === 'f' ? 9 : 4): Fill[] {
  if (gap < 3) return [];
  const seen = new Set<string>();
  return pool
    .filter((f) => (seen.has(f.id) ? false : (seen.add(f.id), true)))
    .map((f, i) => {
      const portions = portionsFor(f, macro, gap);
      const servings = portions * portionMult(f);
      const got = f[macro] * servings;
      const otherCal = f.cal * servings - got * kcal;
      const bonus = i < recentCount ? 8 : 0; // foods you actually eat first
      return { f, portions, servings, got, score: Math.abs(got - gap) + otherCal / 25 - bonus };
    })
    .filter((x) => x.portions > 0 && x.portions <= 3)
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map(({ f, portions, servings, got }) => ({ f, portions, servings, got }));
}
