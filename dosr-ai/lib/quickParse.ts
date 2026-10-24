// Quick log, without AI: turn "two scoops of rice, a banana and a scoop of whey"
// into foods from the food list with amounts. Plain word matching, on the phone,
// free. Part 5 can put a model in front of this for messier sentences; the
// matched foods and their macros still come from the food list either way.
import { FOOD_DB, OZ_G, portionMult, servGrams, type Food } from './foods';

export type Parsed = { text: string; food: Food | null; servings: number; guessedSize: boolean };

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, half: 0.5, '½': 0.5, couple: 2, few: 3,
};
const UNITS = new Set([
  'scoop', 'scoops', 'cup', 'cups', 'slice', 'slices', 'piece', 'pieces', 'serving', 'servings', 'tbsp', 'tsp',
  'can', 'cans', 'bowl', 'bowls', 'handful', 'g', 'gram', 'grams', 'oz', 'ounce', 'ounces', 'medium', 'large', 'small', 'big',
]);
const FILLER = new Set(['of', 'some', 'the', 'my', 'like', 'about', 'around', 'with', 'had', 'ate', 'i']);

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9½.\s]/g, ' ').split(/\s+/).filter(Boolean);
const stem = (w: string) => w.replace(/(es|s)$/, '');

// Words that describe the plain version of a food. "rice" should land on White
// Rice (cooked), not Rice Cakes; "eggs" on Whole Eggs, not Egg Whites.
const PLAIN = new Set(['white', 'cooked', 'raw', 'plain', 'whole', 'large', 'rolled', 'steel', 'cut', 'dry', 'fresh', 'lean', 'boneless', 'skinless', 'grilled', 'baked', 'generic']);

function bestMatch(phrase: string[], foods: Food[]): Food | null {
  if (!phrase.length) return null;
  const want = phrase.map(stem);
  let best: { f: Food; score: number } | null = null;
  for (const f of foods) {
    const name = words(f.name.replace(/\(.*?\)/g, ' ')).filter((w) => !PLAIN.has(w)).map(stem);
    const full = words(f.name).map(stem);
    const hits = want.filter((w) => full.includes(w)).length;
    if (!hits) continue;
    // Most of what was said is in the name, and the name adds little that wasn't said.
    const score = hits / want.length + hits / Math.max(name.length, 1) + (name[0] === want[0] ? 0.3 : 0) - (f.brand !== 'Generic' ? 0.05 : 0);
    if (!best || score > best.score) best = { f, score };
  }
  return best && best.score >= 0.9 ? best.f : null;
}

export function parseQuickLog(text: string, extra: Food[] = []): Parsed[] {
  const foods = [...extra, ...FOOD_DB];
  return text
    .split(/,|\band\b|\bwith\b|\+|\n|;/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((chunk) => {
      const ws = words(chunk);
      let qty: number | null = null;
      let unit: string | null = null;
      const rest: string[] = [];
      for (const w of ws) {
        const num = /^\d+(\.\d+)?$/.test(w) ? parseFloat(w) : /^(\d+)g$/.test(w) ? (unit = 'g', parseFloat(w)) : NUMBER_WORDS[w];
        if (num !== undefined && qty === null) qty = num;
        else if (UNITS.has(w) && !unit) unit = w;
        else if (!FILLER.has(w)) rest.push(w);
      }
      const food = bestMatch(rest, foods);
      if (!food) return { text: chunk, food: null, servings: 0, guessedSize: false };
      const g1 = servGrams(food);
      const n = qty ?? 1;
      let servings: number;
      let guessedSize = qty === null;
      if ((unit === 'g' || unit === 'gram' || unit === 'grams') && g1) servings = n / g1;
      else if ((unit === 'oz' || unit === 'ounce' || unit === 'ounces') && g1) servings = (n * OZ_G) / g1;
      else {
        servings = n * portionMult(food);
        if (unit && ['medium', 'large', 'small', 'big', 'handful', 'bowl', 'bowls', 'scoop', 'scoops'].includes(unit) && !/whey|protein/i.test(food.name)) guessedSize = true;
      }
      return { text: chunk, food, servings, guessedSize };
    });
}
