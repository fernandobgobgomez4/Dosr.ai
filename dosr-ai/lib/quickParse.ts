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
export type Parsed = {
  text: string;
  food: Food | null;
  servings: number;
  guessedSize: boolean;
  unsure?: boolean;
  /** The food words alone ("fairlife 2% milk" from "a glass of fairlife 2% milk"): what the database is asked. */
  phrase?: string;
  /** The amount said, kept so a database row can be sized the same way (sizeFor). */
  qty?: number | null;
  unit?: string | null;
  /** The phone's own match is sure (its name is the words said, or starts with them) and no brand was named:
   *  no need to ask the database. Otherwise Quick log asks it, like the Food page does (12-07). */
  strong?: boolean;
};

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, half: 0.5, '½': 0.5, couple: 2, few: 3,
  // Voice (11-10): speech often spells numbers out ("eight ounces of chicken").
  seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twenty: 20, thirty: 30, forty: 40, fifty: 50,
};
// Words a recognizer hears for a number ("too eggs", "for eggs"). They count only when no real
// number is in the chunk and the next word isn't a meal, so "for breakfast" is never 4 of anything.
const SOUND_ALIKE: Record<string, number> = { to: 2, too: 2, for: 4 };
const MEAL_WORDS = new Set(['breakfast', 'lunch', 'dinner', 'snack', 'snacks', 'dessert', 'later', 'now', 'today', 'tonight', 'me']);
// Foods whose name starts with a meal word (12-08): the meal word stays in these, drops elsewhere.
const MEAL_COMPOUNDS = new Set(['breakfast sandwich', 'breakfast sandwiches', 'breakfast sausage', 'breakfast bar', 'breakfast bars',
  'breakfast potatoes', 'snack bar', 'snack bars', 'snack mix', 'snack cake', 'snack cakes', 'lunch meat', 'lunchmeat', 'dessert wine']);
// Spoons and cups in teaspoons, so "1 tbsp" of a "2 tbsp" serving is half of it.
const TSP: Record<string, number> = {
  tsp: 1, tsps: 1, teaspoon: 1, teaspoons: 1,
  tbsp: 3, tbsps: 3, tbs: 3, tablespoon: 3, tablespoons: 3,
  cup: 48, cups: 48,
};
const UNITS = new Set([
  ...Object.keys(TSP),
  'scoop', 'scoops', 'slice', 'slices', 'piece', 'pieces', 'serving', 'servings',
  // Containers (12-07): "a glass of milk" is milk, one serving, not a food called glass.
  'glass', 'glasses', 'bottle', 'bottles', 'mug', 'mugs', 'plate', 'plates',
  'can', 'cans', 'bowl', 'bowls', 'handful', 'g', 'gram', 'grams', 'oz', 'ounce', 'ounces', 'medium', 'large', 'small', 'big',
]);
const FILLER = new Set(['of', 'some', 'the', 'my', 'like', 'about', 'around', 'with', 'had', 'ate', 'i',
  // spoken fillers (voice, 11-10)
  'um', 'uh', 'umm', 'uhh', 'so', 'then', 'also', 'just', 'and', 'to', 'too', 'for']);

// A period only survives inside a number ("2.5"), so "2 eggs." still finds the eggs.
// "I'm" (either apostrophe, phones type ’) is one word, so its "m" never reads as a food.
const words = (s: string) => s.toLowerCase().replace(/\bi['’]m\b/g, 'im').replace(/\.(?!\d)/g, ' ').replace(/[^a-z0-9½.\s]/g, ' ').split(/\s+/).filter(Boolean);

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
  // "salad" alone is a basic side salad, not raw spinach (his words 12-09: "when most people type in salad it's a basic salad").
  ['salad', 'Garden Salad with Vinaigrette'],
  ['egg salad', 'Egg Salad'],
  ['fruit salad', 'Fruit Salad'],
  ['potato salad', 'Potato Salad'],
  ['tuna salad', 'Tuna Salad'],
  ['tuna salad sandwich', 'Tuna Salad Sandwich'],
  ['tuna sandwich', 'Tuna Salad Sandwich'],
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
  // E7 (12-09): "coffee with cream" was Cream of Rice; "oj" and "cheese stick" found nothing or Cheese Puffs.
  ['cream', 'Half-and-Half'],
  ['oj', 'Orange Juice'],
  ['cheese stick', 'String Cheese (mozzarella)'],
  ['cheese sticks', 'String Cheese (mozzarella)'],
];

// Synonym words by the food they point at ("hummus" -> Chickpeas is a match on purpose, not a dropped
// word), and everyday words that never name a food. Used only for the "check this" flag.
const SYN_FOR = new Map<string, Set<string>>();
for (const [k, target] of SYNONYMS) for (const w of words(k).map(stem)) SYN_FOR.set(w, (SYN_FOR.get(w) ?? new Set()).add(target.toLowerCase()));
const NOT_FOOD = new Set(['eat', 'eating', 'have', 'having', 'got', 'drank', 'drink', 'drinking', 'always', 'usually', 'add', 'added', 'another', 'today', 'yesterday', 'also', 'then', 'it', 'was', 'were', 'is', 'a', 'an',
  // When, not what (12-07): "chicken after my workout" is chicken.
  'after', 'before', 'during', 'workout', 'gym', 'morning', 'afternoon', 'evening', 'night', 'this', 'last',
  // Why, not what (12-08): "salad since I'm on a diet" is salad.
  'since', 'because', 'cause', 'am', 'im']);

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

// ── Ranking the built-in list (12-07) ────────────────────────────────────────
// One order for every place the phone matches its own foods. Lower is better:
//   0    the name is exactly the words ("egg whites" = Egg Whites)
//   0.25 the name is the words once plain words (cooked, whole, raw…) and brackets drop
//        ("chicken breast" = Chicken Breast (cooked), "oats" = Rolled Oats (dry))
//   0.5  the plain-word synonym, when its words are all that was said ("toast" = White Bread)
//   1    the name starts with the words · 2 they're whole words in it (rankLocal sorts a tier-1 name that is the
//        words + one dish word at 2.2: "potato" → Potato Chips, Potato Salad after Red Potato)
//   2.5  still typing: a name word starts with the last word ("chi" = Chicken…), kept in the list's
//        own order (most-used foods first, recent ones first), as before
//   3    the text is somewhere in the name (or a real brand; "Generic" never counts)
// Ties: the synonym's row ("eggs" = Whole Eggs before Egg White), USDA plain rows, then the shorter
// name. "toast" used to open on Avocado Toast (12-07).
// D15: a name that is the words plus one dish word ("potato" → Potato Chips, Potato Salad) is a different food:
// in the list it sorts at 2.2, after the kinds of it (Red Potato, Sweet Potato, tier 2). Ordering only: localTier
// keeps tier 1 for it, so splitOn ("turkey on rye") and sureTier are unchanged. Never when the dish word was said too.
const DISH_HEAD = new Set(['chips', 'salad', 'soup', 'sticks', 'pie', 'cake', 'fries', 'skins', 'casserole', 'sandwich', 'sauce', 'dip', 'crisps', 'snacks'].map(stem));
const dishOf = (text: string, f: Food) => {
  const { q } = queryOf(text);
  const { name } = tokensOf(f);
  return name.length === q.length + 1 && DISH_HEAD.has(name[q.length]);
};
type Query = { text: string; want: string[]; q: string[]; last: string; head: string[]; syn: string | null };
let lastQuery: Query | null = null;
// Worked out once per search, not once per food (rankLocal runs over ~700 foods per keystroke).
function queryOf(text: string): Query {
  if (lastQuery && lastQuery.text === text) return lastQuery;
  const said = words(text).filter((w) => !FILLER.has(w));
  const want = said.map(stem);
  const core = want.filter((w) => !PLAIN.has(w));
  const q = core.length ? core : want;
  const same = (x: string[], y: string[]) => x.length === y.length && x.every((w, i) => w === y[i]);
  const syn = SYNONYMS.find(([k]) => same(SYN_WORDS.get(k)!, want))?.[1].toLowerCase() ?? null;
  lastQuery = { text, want, q, last: said[said.length - 1] ?? '', head: want.slice(0, -1), syn };
  return lastQuery;
}
export function localTier(text: string, f: Food): number {
  const { want, q, last, head, syn } = queryOf(text);
  if (!want.length) return -1;
  const { name, full } = tokensOf(f);
  const nm = name.length ? name : full;
  const same = (x: string[], y: string[]) => x.length === y.length && x.every((w, i) => w === y[i]);
  if (same(full, want)) return 0;
  if (same(nm, q)) return 0.25;
  if (syn && syn === f.name.toLowerCase()) return 0.5;
  if (q.every((w, i) => nm[i] === w)) return 1;
  if (q.every((w) => full.includes(w))) return 2;
  const raw = words(f.name.replace(/\(.*?\)/g, ' '));
  if (last && head.every((w) => full.includes(w)) && raw.some((w) => w.startsWith(last))) return 2.5;
  const t = text.trim().toLowerCase();
  const brand = (f.brand ?? '').toLowerCase();
  return f.name.toLowerCase().includes(t) || (brand !== 'generic' && brand.includes(t)) ? 3 : -1;
}
const SYN_WORDS = new Map(SYNONYMS.map(([k]) => [k, words(k).map(stem)]));
/** Sure enough to skip the database: exact, exact once plain words drop, or the synonym. */
export const sureTier = (t: number) => t >= 0 && t <= 0.5;
const plainness = (f: Food) => (f.source === 'usda' && !f.branded ? 0 : f.brand === 'Generic' ? 1 : 2);
/** The foods that match `text`, best first (localTier, then plain rows, then shorter names). Keeps the
 *  given order within a tie, so a caller can put recent foods first. */
export function rankLocal(text: string, foods: Food[]): Food[] {
  const { syn } = queryOf(text);
  const isSyn = (f: Food) => (syn && f.name.toLowerCase() === syn ? 0 : 1);
  return foods
    .map((f, i) => { const t = localTier(text, f); return { f, i, t: t === 1 && dishOf(text, f) ? 2.2 : t }; })
    .filter((x) => x.t >= 0)
    .sort((a, b) => a.t - b.t || (a.t >= 2.5 ? a.i - b.i : 0) || isSyn(a.f) - isSyn(b.f) || plainness(a.f) - plainness(b.f) || tokensOf(a.f).name.length - tokensOf(b.f).name.length || a.f.name.length - b.f.name.length || a.i - b.i)
    .map((x) => x.f);
}

// Words that name a brand: a search with one always goes to the database, which has the brand's own
// rows (the built-in list has a few branded rows at most). Lowercase, apostrophes dropped.
const BRANDS = new Set([
  'fairlife', 'quest', 'premier', 'chobani', 'oikos', 'kirkland', 'ghost', 'optimum', 'clif', 'rxbar', 'barebells', 'kodiak',
  'daves', 'siggis', 'yoplait', 'dannon', 'muscle', 'core', 'think', 'oreo', 'cheerios', 'larabar',
  'gatorade', 'celsius', 'starbucks', 'mcdonalds', 'chipotle', 'subway', 'wendys', 'chickfila', 'trader', 'costco', 'tyson',
]);
const namesBrand = (phrase: string[]) => phrase.some((w) => BRANDS.has(w.replace(/'/g, '')));

// Grams in one scoop, by what the powder is (the scoop in the tub, as labels list it). Only these
// powders: a scoop of ice cream or rice keeps the old sizing, and a protein bar is never a powder.
const SCOOP_G: [RegExp, number][] = [
  [/creatine/i, 5],
  [/pre.?workout|\bbcaa|electrolyte|collagen/i, 10],
  [/whey|casein|protein powder|isolate/i, 30],
];
const NOT_POWDER = /\bbars?\b|ice cream|cookie|chips?\b|shake|drink|yogurt|cereal/i;
// The powder and its grams, when the row is a per-100 g style serving (50 g or more), not one scoop.
const scoopOf = (food: Food, g1: number | null) =>
  g1 && g1 >= 50 && !portionOf(food) && /^\d+(?:\.\d+)?\s*g$/i.test(food.serv) && !NOT_POWDER.test(food.name)
    ? SCOOP_G.find(([re]) => re.test(food.name))?.[1] ?? null
    : null;

const GRAM_SERV = /^\d+(?:\.\d+)?\s*g$/i;
const MEASURE = /\b(?:cups?|tbsp|tsp|oz|fl|ml|g|lb|sliced|chopped|diced)\b/i;
/** Counted, not weighed: a serving like "1 lg", "1 med", "2 sli" (not grams, not a measure). */
const isPiece = (f: Food) => !GRAM_SERV.test(f.serv) && !MEASURE.test(f.serv);
/** The leading count in a label: "2 lg" → 2, "3 whites" → 3, "1/2 cup" → 0.5; none = 1. */
const countIn = (label: string) => {
  const m = label.trim().match(/^(\d+)\s*\/\s*(\d+)|^(\d+(?:\.\d+)?)/);
  return m ? (m[3] ? parseFloat(m[3]) : parseInt(m[1], 10) / parseInt(m[2], 10)) : 1;
};
/** The piece word of a counted serving: "2 large" / "1 lg" → "large", "6 cr" → "cr". */
const pieceWord = (serv: string) => {
  const w = serv.trim().replace(/^[\d./\s]+/, '').toLowerCase();
  if (/^(?:lg|large|eggs?|whites?|yolks?)$/.test(w)) return 'egg'; // one egg, one white, one yolk = one piece
  return w === 'med' ? 'medium' : w;
};
/** A scoop powder (whey, gainer, collagen): swapped scoop for scoop, never by weight. */
const scoopy = (f: Food) => /scoop/i.test(`${f.name} ${f.serv} ${portionOf(f)?.label ?? ''}`) || SCOOP_G.some(([re]) => re.test(f.name));
/** A grams row whose natural portion is a count of pieces ("3 whites", "1 breast"), not a weight or measure. */
const countPortion = (f: Food) => {
  const p = portionOf(f);
  return GRAM_SERV.test(f.serv) && !!p && !/\b(?:g|oz|lb|cups?|tbsp|tsp)\b/i.test(p.label);
};
/**
 * A logged food swapped for another (E11/E12, MealSheet + the Food page's search swap): the amount eaten stays.
 * - Both grams rows, neither a scoop powder: the same grams (150 g chicken breast → 150 g thigh).
 * - Pieces only between the same kind of piece (egg = egg, white or yolk); bacon slices → pork chop does not count.
 * - A counted piece against a grams row whose portion is a count: the same pieces (2 eggs → 66 g of whites, the
 *   "3 whites" portion being 99 g).
 * - Two counted servings with the same piece word: the same pieces (2 eggs "1 lg" → 1× scrambled "2 large").
 * - Everything else (measures, unknown grams, different pieces, dry vs cooked): portion for portion, as before
 *   (12 oz Coke → 1 can, 1 cup rice → 1 cup, 6 crackers → 1 serving of graham).
 * Rounded to 0.01 serving.
 */
export function swapServings(from: Food, servings: number, to: Food): number {
  const g0 = servGrams(from);
  const g1 = servGrams(to);
  const gramsRow = (f: Food) => GRAM_SERV.test(f.serv);
  let s: number;
  const same = (a: string, b: string) => pieceWord(a) === pieceWord(b); // 2 slices of bacon are not 2 pork chops
  if (g0 && g1 && gramsRow(from) && gramsRow(to) && !scoopy(from) && !scoopy(to)) s = sizeFor(to, servings * g0, 'g').servings;
  else if (isPiece(from) && countPortion(to) && same(from.serv, portionOf(to)!.label)) s = (servings * countIn(from.serv) * portionMult(to)) / countIn(portionOf(to)!.label);
  else if (countPortion(from) && isPiece(to) && same(portionOf(from)!.label, to.serv)) s = (servings * countIn(portionOf(from)!.label)) / portionMult(from) / countIn(to.serv);
  else if (isPiece(from) && isPiece(to) && same(from.serv, to.serv)) s = (servings * countIn(from.serv)) / countIn(to.serv);
  else s = (servings / portionMult(from)) * portionMult(to);
  return Math.round(s * 100) / 100;
}

/** How many servings `qty` `unit` of `food` is (the parser's own sizing, so a database row sizes the same way). */
export function sizeFor(food: Food, qty: number | null | undefined, unit: string | null | undefined): { servings: number; guessedSize: boolean } {
  const g1 = servGrams(food);
  const n = qty ?? 1;
  let servings: number;
  let guessedSize = qty == null;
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
  } else if ((unit === 'scoop' || unit === 'scoops') && g1 && scoopOf(food, g1)) {
    // A scoop of a per-100 g database powder (12-08, SF8): "a scoop of whey" was 100 g of powder.
    servings = (n * scoopOf(food, g1)!) / g1;
    guessedSize = qty == null;
  } else {
    servings = n * portionMult(food);
    if (unit && ['medium', 'large', 'small', 'big', 'handful', 'bowl', 'bowls', 'scoop', 'scoops', 'glass', 'glasses', 'bottle', 'bottles', 'mug', 'mugs', 'plate', 'plates'].includes(unit) && !/whey|protein/i.test(food.name)) guessedSize = true;
    // A count of a per-100 g row with no portion of its own ("2 eggs" of a database row): 2 x 100 g
    // is a guess, so it says so.
    if (!unit && qty != null && !portionOf(food) && /^\d+\s*g$/i.test(food.serv)) guessedSize = true;
  }
  return { servings, guessedSize };
}

function bestMatch(phrase: string[], foods: Food[]): Food | null {
  // A sure match (exact name, the plain synonym, exact once plain words drop) wins outright, in the
  // shared order: "toast" = White Bread, not Avocado Toast (12-07).
  const top = rankLocal(phrase.join(' '), foods)[0];
  if (top && sureTier(localTier(phrase.join(' '), top))) return top;
  const scored = scoreAll(phrase, foods);
  if (scored && scored.score >= THRESHOLD + USDA_BONUS) return scored.f;
  // Weak or no word match: a plain-word synonym decides before a weak USDA row does.
  const syn = synonymMatch(phrase, foods);
  if (syn) return syn;
  return scored && scored.score >= THRESHOLD ? scored.f : null;
}

// Dishes with a join in their name stay one item ("mac and cheese" isn't mac + cheese): the join
// becomes a made-up word the splitter skips ("zzand"), turned back into "and" for the row and the
// database search, and left out of the phone's own matching.
const DISH_JOIN = ' zzand ';
const DISHES = [
  'mac', 'macaroni and cheese', 'fish and chips', 'rice and beans', 'beans and rice', 'peanut butter and jelly', 'pb and j', 'half and half',
  'salt and vinegar', 'chips and salsa', 'biscuits and gravy', 'chicken and waffles', 'spaghetti and meatballs', 'sweet and sour',
  'surf and turf', 'cookies and cream', 'rum and coke', 'gin and tonic', 'beef and broccoli', 'shrimp and grits', 'pork and beans',
].map((d) => (d === 'mac' ? /\bmac (?:and|n|&) cheese\b/gi : new RegExp(`\\b${d.replace(' and ', ' (?:and|&) ')}\\b`, 'gi')));
const protectDishes = (t: string) => DISHES.reduce((s, re) => s.replace(re, (m) => m.replace(/ (?:and|n|&) /i, DISH_JOIN)), t);
// A dish the phone has no row for, whose other word alone names a different food: its match must
// carry the dish's own word, or the row is left to the database. "mac and cheese" matched Cottage
// Cheese on "cheese" (queue, 12-08). Only this dish: the others' partial matches are unchanged.
const DISH_NEEDS: [RegExp, RegExp][] = [[/\bmac(?:aroni)? zzand cheese\b/i, /\bmac(?:aroni)?\b/i]];
const dishMiss = (raw: string, food: Food | null) => DISH_NEEDS.some(([dish, need]) => dish.test(raw) && !(food && need.test(food.name)));

// "on" + only these is context, not food: "chicken on the side", "syrup on top", "on Monday".
// After "on" only (12-08): "salad since I'm on a diet" is one salad, never a Diet Soda. Kept out of
// ON_CONTEXT so "diet lemonade" and "keto bread" keep their word.
const ON_ONLY = new Set(['diet', 'keto', 'cut', 'bulk', 'sale', 'budget']);
const ON_CONTEXT = new Set(['side', 'top', 'go', 'grill', 'way', 'road', 'run', 'break', 'plane', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'weekend', 'weekends', 'weekday', 'weekdays']);
const onWords = (s: string) => words(s).filter((w) => !FILLER.has(w) && NUMBER_WORDS[w] === undefined && !UNITS.has(w) && !/^\d/.test(w));
const onContext = (s: string) => {
  const ws = onWords(s);
  return ws.length > 0 && ws.every((w) => ON_CONTEXT.has(w) || ON_ONLY.has(w) || MEAL_WORDS.has(w) || NOT_FOOD.has(w));
};
// "on" joins two foods when what follows matches the phone's list at all ("eggs on toast", "turkey
// on rye"): each is its own row, and a weak one asks the database. Context ("on the side", "on
// Monday") stays with its food and is dropped below. A leading or trailing "on" is just a word.
function splitOn(t: string, foods: Food[]): string {
  const parts = t.trim().replace(/^on\s+/i, '').replace(/\s+on$/i, '').split(/\s+on\s+/i);
  if (parts.length < 2) return parts[0];
  let out = parts[0];
  for (let i = 1; i < parts.length; i++) {
    const next = parts[i].split(/,|\band\b|\bwith\b|\+|\n|;/i)[0];
    const ws = onWords(next);
    const top = ws.length && !onContext(next) ? rankLocal(ws.join(' '), foods)[0] : undefined;
    const t2 = top ? localTier(ws.join(' '), top) : -1;
    out += t2 >= 0 && t2 <= 2 ? `, ${parts[i]}` : ` on ${parts[i]}`;
  }
  return out;
}

// Each chunk's answer, kept per food list (E7, 12-09): a keystroke changes one chunk, so a long line
// ("eggs, toast, rice, chicken, …") matches only that chunk again instead of every chunk against
// ~700 foods. A chunk's answer depends on its own words and the food list alone. Rows are never
// mutated by callers. Bounded, so a long session typing never grows it without end.
const NO_EXTRA: Food[] = [];
const CHUNK_MEMO = new WeakMap<Food[], Map<string, Parsed | null>>();
const CHUNK_MEMO_MAX = 300;

export function parseQuickLog(text: string, extra: Food[] = NO_EXTRA): Parsed[] {
  const foods = [...extra, ...FOOD_DB];
  let memo = CHUNK_MEMO.get(extra);
  if (!memo) CHUNK_MEMO.set(extra, (memo = new Map()));
  const known = memo;
  return splitOn(protectDishes(text), foods)
    .split(/,|\band\b|\bwith\b|\+|\n|;/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((raw): Parsed | null => {
      if (known.has(raw)) return known.get(raw)!;
      const out = parseChunk(raw, foods);
      if (known.size >= CHUNK_MEMO_MAX) known.clear();
      known.set(raw, out);
      return out;
    })
    .filter((p): p is Parsed => p !== null);
}

function parseChunk(raw: string, foods: Food[]): Parsed | null {
  // What the row shows: the join back as "and".
  const chunk = raw.split(DISH_JOIN).join(' and ');
  // "way protein" / "a scoop of way": what a recognizer writes for whey. "2% milk" is a kind of
  // milk, not 2 of them: the percent stays a word.
  // An "on" that didn't split: context ("chicken on the side", "on Monday") drops; anything else
  // stays in the words, so the row asks to be checked and the database sees all of it.
  const [before, ...after] = raw.split(/\s+on\s+/i);
  const food0 = after.length && after.every(onContext) ? before : raw;
  const heard = (/\b(protein|scoops?|shake)\b/i.test(food0) ? food0.replace(/\bway\b/gi, 'whey') : food0).replace(/(\d+(?:\.\d+)?)\s*%/g, '$1percent');
  const ws = words(fractions(heard));
  let qty: number | null = null;
  let unit: string | null = null;
  const rest: string[] = [];
  // Where each kept word sat in what was said, so a meal word can be judged by its neighbours.
  const at: number[] = [];
  ws.forEach((w, j) => {
    // A dish's own words are never an amount: "half and half" is one carton, not half of one.
    const inDish = ws[j + 1] === 'zzand' || ws[j - 1] === 'zzand';
    const num = inDish ? undefined : /^\d+(\.\d+)?$/.test(w) ? parseFloat(w) : /^(\d+)g$/.test(w) ? (unit = 'g', parseFloat(w)) : NUMBER_WORDS[w];
    if (num !== undefined && qty === null) qty = num;
    else if (!inDish && UNITS.has(w) && !unit) unit = w;
    else if (!FILLER.has(w)) {
      rest.push(w);
      at.push(j);
    }
  });
  if (qty === null) {
    const i = ws.findIndex((w, j) => SOUND_ALIKE[w] !== undefined && j + 1 < ws.length && !MEAL_WORDS.has(ws[j + 1]) && !FILLER.has(ws[j + 1]));
    if (i >= 0) qty = SOUND_ALIKE[ws[i]];
  }
  // The food words alone. Matched on everything said first; then a meal or time word ("after my
  // workout", "tonight", "on") drops only when the matched food's name doesn't have it, so
  // Breakfast Burrito, Dinner Roll and Energy Drink keep their words (verifier 12-07). The
  // database gets the words as said ("fairlife 2% milk", "mac and cheese"); the phone's matcher
  // gets them without the dish join, and "2percent" as the "2" that "2% Milk" reads as.
  const local = (ws2: string[]) => ws2.filter((w) => w !== 'zzand').map((w) => w.replace(/^(\d+(?:\.\d+)?)percent$/, '$1'));
  const first = bestMatch(local(rest), foods);
  const inName = first ? new Set(tokensOf(first).full) : new Set<string>();
  const isContext = (w: string) => MEAL_WORDS.has(w) || NOT_FOOD.has(w) || ON_CONTEXT.has(w) || w === 'on';
  // A said word right next to this one (fillers count, so "dinner I had" has no food neighbour)
  // that is in the matched name and is a food word itself: "dinner roll", "energy drink".
  const nameNeighbour = (i: number) =>
    [ws[at[i] - 1], ws[at[i] + 1]].some((n) => n !== undefined && inName.has(stem(n)) && !isContext(n));
  const foodWords = rest.filter((w, i) => {
    if (w === 'zzand') return true;
    // "pre workout" is a powder; "post workout" is when (12-08: the database was asked "pre").
    if (w === 'workout' && rest[i - 1] === 'pre') return true;
    if (w === 'post' && rest[i + 1] === 'workout') return false;
    if (!isContext(w)) return true;
    // A meal or time word stays only beside the rest of the food's name: "for dinner I had steak"
    // is steak, not a Dinner Roll; "I ate breakfast" names no food (12-08).
    if (inName.has(stem(w)) && nameNeighbour(i)) return true;
    // A few real foods start with a meal word ("breakfast sandwich", "snack bar"): those stay
    // for the database even when the phone's match doesn't have them. "lunch salad" is salad.
    return MEAL_COMPOUNDS.has(`${w} ${ws[at[i] + 1] ?? ''}`);
  });
  const phrase = foodWords.join(' ').replace(/\bzzand\b/g, 'and').replace(/(\d+(?:\.\d+)?)percent/g, '$1%');
  const own = local(foodWords);
  // Nothing but meal or time words ("for breakfast, eggs", "I ate breakfast"): no food was named,
  // so the chunk is no row at all, not a guess and not an empty "No match" (12-08).
  if (rest.length && !own.length) return null;
  const matched = own.length === local(rest).length ? first : bestMatch(own, foods);
  const food = dishMiss(raw, matched) ? null : matched;
  if (!food) return { text: chunk, food: null, servings: 0, guessedSize: false, phrase, qty, unit, strong: false };
  const { servings, guessedSize } = sizeFor(food, qty, unit);
  const strong = sureTier(localTier(own.join(' '), food)) && !namesBrand(own);
  return { text: chunk, food, servings, guessedSize, unsure: saidMore(own, food), phrase, qty, unit, strong };
}

/** Said words the food doesn't cover (plain synonyms aside): the row asks to be checked. Also used on
 *  a database row Quick log swaps in, so a doubtful swap never looks certain. */
export function saidMore(own: string[], food: Food): boolean {
  const named = new Set(words(food.name).map(stem));
  const target = food.name.toLowerCase();
  return own.some((w) => NUMBER_WORDS[w] === undefined && !/^\d/.test(w) && !named.has(stem(w)) && !SYN_FOR.get(stem(w))?.has(target));
}
