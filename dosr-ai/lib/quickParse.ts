// Quick log, without AI: turn "two scoops of rice, a banana and a scoop of whey"
// into foods from the food list with amounts. Plain word matching, on the phone,
// free. The photo scan feeds the same function: the model only names foods and
// grams ("180 g white rice, 170 g chicken breast"), and this picks the rows.
// USDA-backed rows (source 'usda', lib/usdaFoods.ts) win ties, and a small
// synonym table catches the plain words a photo or a person uses ("rice",
// "chicken", "eggs") when word matching alone lands nowhere.
import { FOOD_DB, OZ_G, portionMult, portionOf, servGrams, type Food } from './foods';

/** unsure: words were said that the picked food doesn't cover ("chicken breast rice" -> Chicken Breast,
 *  rice dropped), so the row asks to be checked instead of looking certain (voice, 11-10). */
export type Parsed = { text: string; food: Food | null; servings: number; guessedSize: boolean; unsure?: boolean };

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, half: 0.5, '½': 0.5, couple: 2, few: 3,
  // Voice (11-10): speech often spells numbers out ("eight ounces of chicken").
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twenty: 20, thirty: 30, forty: 40, fifty: 50,
};
// Words a recognizer hears for a number ("too eggs", "for eggs"). They count only when no real
// number is in the chunk and the next word isn't a meal, so "for breakfast" is never 4 of anything.
const SOUND_ALIKE: Record<string, number> = { to: 2, too: 2, for: 4 };
const MEAL_WORDS = new Set(['breakfast', 'lunch', 'dinner', 'snack', 'snacks', 'dessert', 'later', 'now', 'today', 'tonight', 'me']);
// Spoons and cups in teaspoons, so "1 tbsp" of a "2 tbsp" serving is half of it.
const TSP: Record<string, number> = {
  tsp: 1, tsps: 1, teaspoon: 1, teaspoons: 1,
  tbsp: 3, tbsps: 3, tbs: 3, tablespoon: 3, tablespoons: 3,
  cup: 48, cups: 48,
};
const UNITS = new Set([
  ...Object.keys(TSP),
  'scoop', 'scoops', 'slice', 'slices', 'piece', 'pieces', 'serving', 'servings',
  'can', 'cans', 'bowl', 'bowls', 'handful', 'g', 'gram', 'grams', 'oz', 'ounce', 'ounces', 'medium', 'large', 'small', 'big',
]);
const FILLER = new Set(['of', 'some', 'the', 'my', 'like', 'about', 'around', 'with', 'had', 'ate', 'i',
  // spoken fillers (voice, 11-10)
  'um', 'uh', 'umm', 'uhh', 'so', 'then', 'also', 'just', 'and', 'to', 'too', 'for']);

// A period only survives inside a number ("2.5"), so "2 eggs." still finds the eggs.
const words = (s: string) => s.toLowerCase().replace(/\.(?!\d)/g, ' ').replace(/[^a-z0-9½.\s]/g, ' ').split(/\s+/).filter(Boolean);

// "1/2", "1 1/2", "1½" and "¾" become decimals before the words are read.
const VULGAR: Record<string, number> = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
const fractions = (s: string) =>
  s
    .replace(/(\d*)\s*([¼½¾⅓⅔])/g, (_, w: string, v: string) => ` ${(parseInt(w || '0', 10) + VULGAR[v]).toFixed(3)} `)
    .replace(/(\d+)\s+(\d+)\s*\/\s*(\d+)/g, (_, w: string, a: string, b: string) => (+b ? (+w + +a / +b).toFixed(3) : w))
    .replace(/(\d+)\s*\/\s*(\d+)/g, (_, a: string, b: string) => (+b ? (+a / +b).toFixed(3) : a));

/** A serving label's volume in teaspoons ("2 tbsp" → 6, "1/2 cup" → 24, "1 cup (8 fl oz)" → 48), or null. */
function volumeTsp(label: string): number | null {
  const m = label.trim().toLowerCase().match(/^(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+))?\s*(tsp|tbsp|cups?)\b/);
  if (!m) return null;
  const n = m[2] ? parseFloat(m[1]) / parseFloat(m[2]) : parseFloat(m[1]);
  return n > 0 ? n * TSP[m[3]] : null;
}
const stem = (w: string) => w.replace(/(es|s)$/, '');

// Words that describe the plain version of a food. "rice" should land on White
// Rice (cooked), not Rice Cakes; "eggs" on Whole Eggs, not Egg Whites.
const PLAIN = new Set(['white', 'cooked', 'raw', 'plain', 'whole', 'large', 'rolled', 'steel', 'cut', 'dry', 'fresh', 'lean', 'boneless', 'skinless', 'grilled', 'baked', 'generic', 'steamed', 'roasted']);

// Plain words → the FOOD_DB name they mean. Looked up after word matching fails
// or scores under the threshold; the phrase must contain the key's words (so
// "sweet potato" beats "potato"). Every target is a USDA-backed FOOD_DB row.
const SYNONYMS: [string, string][] = [
  ['sweet potato', 'Sweet Potato'],
  ['sweet potatoes', 'Sweet Potato'],
  ['potato', 'Russet Potato'],
  ['potatoes', 'Russet Potato'],
  ['mashed potatoes', 'Russet Potato'],
  ['brown rice', 'Brown Rice (cooked)'],
  ['rice', 'White Rice (cooked)'],
  ['chicken', 'Chicken Breast (cooked)'],
  ['chicken breast', 'Chicken Breast (cooked)'],
  ['grilled chicken', 'Chicken Breast (cooked)'],
  ['chicken thigh', 'Chicken Thigh (skinless)'],
  ['beef', 'Ground Beef 90/10'],
  ['ground beef', 'Ground Beef 90/10'],
  ['steak', 'Sirloin Steak'],
  ['turkey', 'Ground Turkey 93/7'],
  ['pork', 'Pork Tenderloin'],
  ['bacon', 'Bacon (cooked)'],
  ['egg', 'Whole Eggs'],
  ['eggs', 'Whole Eggs'],
  ['scrambled eggs', 'Scrambled Eggs'],
  ['oats', 'Oatmeal (cooked)'],
  ['oatmeal', 'Oatmeal (cooked)'],
  ['salmon', 'Salmon (Atlantic)'],
  ['tuna', 'Canned Tuna in Water'],
  ['shrimp', 'Shrimp (cooked)'],
  ['fish', 'Cod Fillet'],
  ['broccoli', 'Broccoli (cooked)'],
  ['yogurt', 'Greek Yogurt 2% (plain)'],
  ['greek yogurt', 'Greek Yogurt 2% (plain)'],
  ['bread', 'White Bread'],
  ['toast', 'White Bread'],
  ['wheat bread', 'Whole Wheat Bread'],
  ['pasta', 'Pasta (cooked)'],
  ['spaghetti', 'Spaghetti, cooked'],
  ['noodles', 'Pasta (cooked)'],
  ['avocado', 'Avocado'],
  ['banana', 'Banana'],
  ['apple', 'Apple'],
  ['orange', 'Orange'],
  ['berries', 'Blueberries'],
  ['salad', 'Spinach (raw)'],
  ['greens', 'Spinach (raw)'],
  ['lettuce', 'Romaine Lettuce'],
  ['spinach', 'Spinach (raw)'],
  ['beans', 'Black Beans (cooked)'],
  ['lentils', 'Lentils (cooked)'],
  ['cheese', 'Cheddar Cheese'],
  ['milk', 'Whole Milk'],
  ['butter', 'Butter'],
  ['peanut butter', 'Peanut Butter'],
  ['oil', 'Olive Oil'],
  ['olive oil', 'Olive Oil'],
  ['nuts', 'Almonds'],
  ['almonds', 'Almonds'],
  ['tofu', 'Tofu (firm)'],
  ['quinoa', 'Quinoa (cooked)'],
  ['corn', 'Corn (cooked)'],
  ['peas', 'Peas (frozen, cooked)'],
  ['carrots', 'Carrots (raw)'],
  ['tomato', 'Tomato'],
  ['tomatoes', 'Tomato'],
  ['cucumber', 'Cucumber'],
  ['mushrooms', 'Mushrooms (white)'],
  ['tortilla', 'Flour Tortilla'],
  ['bagel', 'Bagel (plain)'],
  ['hummus', 'Chickpeas (cooked)'],
];

// Synonym words by the food they point at ("hummus" -> Chickpeas is a match on purpose, not a dropped
// word), and everyday words that never name a food. Used only for the "check this" flag.
const SYN_FOR = new Map<string, Set<string>>();
for (const [k, target] of SYNONYMS) for (const w of words(k).map(stem)) SYN_FOR.set(w, (SYN_FOR.get(w) ?? new Set()).add(target.toLowerCase()));
const NOT_FOOD = new Set(['eat', 'eating', 'have', 'having', 'got', 'drank', 'drink', 'drinking', 'always', 'usually', 'add', 'added', 'another', 'today', 'yesterday', 'also', 'then', 'it', 'was', 'were', 'is', 'a', 'an']);

const USDA_BONUS = 0.15;
const THRESHOLD = 0.9;

// A food's name tokens, split once per food object instead of twice per food for every chunk of
// every keystroke (C3 #14). Food rows are never mutated, so the object is a safe key.
const TOKENS = new WeakMap<Food, { name: string[]; full: string[] }>();
function tokensOf(f: Food) {
  let t = TOKENS.get(f);
  if (!t) {
    t = { name: words(f.name.replace(/\(.*?\)/g, ' ')).filter((w) => !PLAIN.has(w)).map(stem), full: words(f.name).map(stem) };
    TOKENS.set(f, t);
  }
  return t;
}

function scoreAll(phrase: string[], foods: Food[]): { f: Food; score: number } | null {
  if (!phrase.length) return null;
  const want = phrase.map(stem);
  let best: { f: Food; score: number } | null = null;
  for (const f of foods) {
    const { name, full } = tokensOf(f);
    const hits = want.filter((w) => full.includes(w)).length;
    if (!hits) continue;
    // How much of the food's core name (no brackets, no "plain" words) was actually said:
    // "whole wheat bread" fully covers Whole Wheat Bread but only half of Pita Bread.
    const coreHits = name.filter((w) => want.includes(w)).length;
    // Most of what was said is in the name, and the name adds little that wasn't said.
    // USDA-backed rows win ties over branded or hand-entered ones.
    const score =
      hits / want.length +
      (name.length ? coreHits / name.length : 0.5) +
      (name[0] === want[0] ? 0.3 : 0) -
      (f.brand !== 'Generic' ? 0.05 : 0) +
      (f.source === 'usda' && !f.branded ? USDA_BONUS : 0);
    if (!best || score > best.score) best = { f, score };
  }
  return best;
}

// Longest synonym whose every word appears in the phrase, resolved against the
// food list by exact name (USDA-backed row first if the name repeats).
function synonymMatch(phrase: string[], foods: Food[]): Food | null {
  const have = new Set(phrase.map(stem));
  let pick: string | null = null;
  let pickLen = 0;
  for (const [key, target] of SYNONYMS) {
    const ks = words(key).map(stem);
    // Compare key lengths, not the picked food's name: "scrambled eggs" beats "eggs".
    if (ks.every((k) => have.has(k)) && ks.length > pickLen) {
      pick = target;
      pickLen = ks.length;
    }
  }
  if (!pick) return null;
  const want = pick.toLowerCase();
  const rows = foods.filter((f) => f.name.toLowerCase() === want);
  return rows.find((f) => f.source === 'usda' && !f.branded) ?? rows[0] ?? null;
}

function bestMatch(phrase: string[], foods: Food[]): Food | null {
  const scored = scoreAll(phrase, foods);
  if (scored && scored.score >= THRESHOLD + USDA_BONUS) return scored.f;
  // Weak or no word match: a plain-word synonym decides before a weak USDA row does.
  const syn = synonymMatch(phrase, foods);
  if (syn) return syn;
  return scored && scored.score >= THRESHOLD ? scored.f : null;
}

export function parseQuickLog(text: string, extra: Food[] = []): Parsed[] {
  const foods = [...extra, ...FOOD_DB];
  return text
    .split(/,|\band\b|\bwith\b|\+|\n|;/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((chunk) => {
      // "way protein" / "a scoop of way": what a recognizer writes for whey.
      const heard = /\b(protein|scoops?|shake)\b/i.test(chunk) ? chunk.replace(/\bway\b/gi, 'whey') : chunk;
      const ws = words(fractions(heard));
      let qty: number | null = null;
      let unit: string | null = null;
      const rest: string[] = [];
      for (const w of ws) {
        const num = /^\d+(\.\d+)?$/.test(w) ? parseFloat(w) : /^(\d+)g$/.test(w) ? (unit = 'g', parseFloat(w)) : NUMBER_WORDS[w];
        if (num !== undefined && qty === null) qty = num;
        else if (UNITS.has(w) && !unit) unit = w;
        else if (!FILLER.has(w)) rest.push(w);
      }
      if (qty === null) {
        const i = ws.findIndex((w, j) => SOUND_ALIKE[w] !== undefined && j + 1 < ws.length && !MEAL_WORDS.has(ws[j + 1]) && !FILLER.has(ws[j + 1]));
        if (i >= 0) qty = SOUND_ALIKE[ws[i]];
      }
      const food = bestMatch(rest, foods);
      if (!food) return { text: chunk, food: null, servings: 0, guessedSize: false };
      const g1 = servGrams(food);
      const n = qty ?? 1;
      let servings: number;
      let guessedSize = qty === null;
      if ((unit === 'g' || unit === 'gram' || unit === 'grams') && g1) servings = n / g1;
      else if ((unit === 'oz' || unit === 'ounce' || unit === 'ounces') && g1) servings = (n * OZ_G) / g1;
      else if (unit && ['g', 'gram', 'grams', 'oz', 'ounce', 'ounces'].includes(unit)) {
        // A weight for a food with no known gram weight ("1 slice"): one serving, flagged, never
        // 60 slices for "60 g".
        servings = portionMult(food);
        guessedSize = true;
      } else if (unit && TSP[unit]) {
        // A spoon or cup amount, measured against whichever of the food's servings is a volume:
        // the base serving ("2 tbsp") or its natural portion ("1/2 cup" of a 100 g row).
        const want = n * TSP[unit];
        const base = volumeTsp(food.serv);
        const p = portionOf(food);
        const portion = p ? volumeTsp(p.label) : null;
        if (base) servings = want / base;
        else if (portion) servings = (want / portion) * portionMult(food);
        else {
          // No volume to measure against ("1 tbsp" of chicken): one portion each, flagged.
          servings = n * portionMult(food);
          guessedSize = true;
        }
      } else {
        servings = n * portionMult(food);
        if (unit && ['medium', 'large', 'small', 'big', 'handful', 'bowl', 'bowls', 'scoop', 'scoops'].includes(unit) && !/whey|protein/i.test(food.name)) guessedSize = true;
      }
      // Said words the food doesn't cover (meal words and plain synonyms aside) make the row "check this".
      const named = new Set(words(food.name).map(stem));
      const target = food.name.toLowerCase();
      const unsure = rest.some(
        (w) =>
          !MEAL_WORDS.has(w) && !NOT_FOOD.has(w) && NUMBER_WORDS[w] === undefined && !/^\d/.test(w) &&
          !named.has(stem(w)) && !SYN_FOR.get(stem(w))?.has(target),
      );
      return { text: chunk, food, servings, guessedSize, unsure };
    });
}
