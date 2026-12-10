// D17 (What-DOSR-Lacks #5): a sanity check on numbers the app didn't write itself (a scanned package,
// a label typed in, an AI read). Cal AI's reviews cite a 27-million-calorie candy bar and 3,000 mg of
// sodium against 290 on the label: numbers like that go into a day without anyone noticing. This only
// flags them ("Check this"), never blocks a save: the user may know better.
//
// The caps are physics first, then plain sense:
//   - protein + carbs + fat can't weigh more than the food does (10 % + 1 g slack: labels round each one)
//   - nothing holds more than ~900 kcal per 100 g (pure fat is 884 kcal; USDA, FDC 171413 olive oil)
//   - salt is 39 % sodium, so no food has more than ~39,000 mg sodium per 100 g
//   - one entry over 3,000 kcal or over 5,000 mg sodium is almost always a unit or decimal slip
//   - the calories should roughly add up from the macros (4/4/9 kcal per g, the Atwater factors)
import { servGrams, type Food } from './foods';

/** Numbers someone or something outside the app's own list wrote: scans, label entries, branded rows. */
export const needsCheck = (f: Food) => f.source === 'off' || f.id.startsWith('bc_') || !!f.branded;

/** Why this entry looks wrong, in one short line, or null. `servings` = how many of the row's `serv`.
 *  The entry caps (3,000 kcal, 5,000 mg sodium) apply to every food, so an AI or typed amount slip shows. */
export function foodCheck(f: Food, servings: number): string | null {
  const s = servings > 0 ? servings : 1;
  const cal = f.cal * s;
  if (cal > 3000) return 'Over 3,000 cal in one entry. Check the amount and the label.';
  const na = f.nut?.na;
  if (na != null && na * s > 5000) return 'Over 5,000 mg sodium in one entry. Check the label.';
  // The per-food checks only on numbers from outside the app's list (the built-in rows are checked
  // by hand; a USDA serving weight estimated from calories can wobble past these caps).
  if (!needsCheck(f)) return null;
  const g = servGrams(f);
  if (g && g > 0) {
    if (f.p + f.c + f.f > g * 1.1 + 1) return 'More protein, carbs and fat than the food weighs. Check the label.';
    if ((f.cal / g) * 100 > 900) return 'More calories than pure fat could hold. Check the label.';
    if (na != null && (na / g) * 100 > 39000) return 'More sodium than pure salt holds. Check the label.';
  }
  // Calories vs the macros, only when both are real numbers and the gap is big in both size and share
  // (fibre, sugar alcohols and alcohol explain small gaps, never a doubled label).
  // Only labels with MORE calories than the macros explain: sugar alcohols, allulose and inulin make the
  // other direction normal (allulose syrup ≈ 30 kcal on 70 g carbs).
  const est = 4 * f.p + 4 * f.c + 9 * f.f;
  if (f.cal > 0 && est > 0) {
    const gap = f.cal - est;
    if (gap > 200 && gap / f.cal > 0.5) return "The calories don't match the protein, carbs and fat. Check the label.";
  }
  return null;
}
