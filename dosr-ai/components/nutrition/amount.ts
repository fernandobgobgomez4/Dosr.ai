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
