// Nothing hidden (1.0.9 brief, part 4): a Quick log row says what it matched ("Toast · White Bread"),
// and a tap shows three other foods it could have been, one tap swaps. The three must be the SAME
// KIND of food (Fernando, 12-08): "eggs" → whole egg, egg whites, scrambled, fried; "toast" → white,
// wheat, sourdough bread. Never anything that only has the word in its name: Avocado Toast is not a
// bread, Egg Salad Sandwich is not eggs.
//
// How the kind is found, in order:
//   1. FAMILIES below: the common foods, written by hand. The matched food's own name picks the
//      family (White Bread → bread), not the words said, so "toast" lands on breads.
//   2. Otherwise the matched food's head noun: the last core word of its name ("Pita Bread" → bread,
//      "Broccoli, raw" → broccoli). Members are foods with the same head noun.
// Dishes are never alternates for a plain food (a name with "with", "and", "&" or "w/"): they're a meal,
// not a kind. A dish row gets only its own dish: the same dish with something else ("Pad Thai with
// Chicken" → Pad Thai with Shrimp), or, when the dish part ends on a dish word ("Bacon Cheeseburger",
// "Grilled Chicken Sandwich", "Caesar Salad with Chicken"), more of that dish; or another dish from the same
// restaurant or brand (Fernando 12-08: Chipotle Chicken Bowl ⇄ Carnitas Bowl). Otherwise none, just
// "Search every food ›" (queue #69: Pad Thai with Chicken offered Burrito Bowl and Caesar Salad
// because they share "chicken"). A "with" after the comma is a detail, not a dish: "Sweet potato,
// baked with skin" stays a plain food's row.
// Within the kind: more of the said words first, then the same category, then plain USDA rows, then
// the list's own order (most-used foods sit early). Same-name copies and the row's own food are out.
import { FOOD_DB, type Food } from './foods';

// lead: the everyday members, offered before the rest of the kind. alias: said words that only name
// the kind ("toast" is any bread), so they don't pull Texas Toast Bread ahead of wheat and sourdough.
// notCat: categories that never belong (a ready-to-drink whey shake is not a powder).
type Family = { id: string; has: RegExp; not?: RegExp; cat?: string[]; notCat?: string[]; lead?: RegExp; alias?: string[] };

// Tested on the food's core name: brackets out ("Latte (whole milk)" is a latte, not milk), lower case.
const FAMILIES: Family[] = [
  { id: 'cottage', has: /\bcottage cheese\b/ },
  { id: 'egg', lead: /^(whole eggs|egg whites|scrambled eggs|fried egg)$/, has: /\beggs?\b|\begg whites?\b|\bomelet/, not: /noodle|plant|salad|sandwich|powder|benedict|muffin|burrito|roll\b|drop soup|nog/ },
  { id: 'bagel', has: /\bbagels?\b/ },
  { id: 'bread', alias: ['toast'], lead: /^(white|whole wheat|sourdough) bread$/, has: /\bbread\b|\btoast\b|\bdinner rolls?\b/, not: /avocado|french toast|garlic|banana|corn ?bread|pudding|crumbs?|stick|sandwich|naan|pita/ },
  { id: 'flatbread', has: /\bnaan\b|\bpita\b|\btortilla\b/, not: /chicken|beef|turkey|veggie|chips?|burrito|caesar/ },
  { id: 'rice', has: /\brice\b/, not: /cakes?|noodle|protein|cream of|fried|krisp|pudding|bowl|roll|milk|vinegar|paper|beans/ },
  { id: 'chicken', has: /\bchicken\b/, not: /burrito|salad|wrap|sandwich|quesadilla|nugget|soup|tikka|bowl|pad thai|stir|tenders|plant|caesar|noodle|waffle|pie|sausage|broth|buffalo|strips/ },
  { id: 'turkey', has: /\bturkey\b/, not: /jerky|bacon|sandwich|club|burger|chili/ },
  { id: 'milk', lead: /^(whole|2%|skim) milk$/, has: /\bmilk\b/, not: /condensed|evaporated|chocolate bar|shake|buttermilk pancake|latte|cappuccino|whole-milk/ },
  { id: 'yogurt', has: /\byogurt\b|\bskyr\b/, not: /frozen|parfait|bowl|bar|raisin|covered|smoothie/ },
  { id: 'oats', has: /\boats?\b|\boatmeal\b/, not: /cookie|milk|bar|raisin|bowl|latte/ },
  { id: 'potato', has: /\bpotato(es)?\b/, not: /chips?|loaded|salad|skins|fries|tots|soup|mashed potato bowl/ },
  { id: 'pasta', has: /\bpasta\b|\bspaghetti\b|\bpenne\b|\bmacaroni\b|\bnoodles?\b|\blinguine\b|\bfettuccine\b|\brigatoni\b|\brotini\b|\blasagna\b/, not: /cheese|soup|ramen|pad thai|salad|bowl|meatball/ },
  { id: 'beef', lead: /\b(steak|sirloin|ribeye|filet mignon)\b/, has: /\bsteak\b|\bsirloin\b|\bribeye\b|\bfilet mignon\b|\bground beef\b|\bbrisket\b|\bbison\b|\bbeef\b/, not: /jerky|stick|taco|chili|burrito|broccoli|cheesesteak|hot dog|deli|patty|burger|plant|beyond|impossible|tuna|salmon|swordfish|broth/ },
  { id: 'pork', has: /\bpork\b|\bham\b|\bbacon\b/, not: /beans|sandwich|bun|turkey|burger|pizza|wrap|blt/ },
  // Sushi before fish: a Spicy Tuna Roll's kind is rolls, not tuna, and never a Dinner Roll.
  { id: 'sushi', has: /\bsushi\b|\bsashimi\b|\bnigiri\b|\b(california|tuna|salmon|spicy|dragon|rainbow|philadelphia|philly|crab|eel|shrimp tempura|avocado|cucumber) roll\b/ },
  { id: 'fish', has: /\bsalmon\b|\btuna\b|\bcod\b|\btilapia\b|\bhalibut\b|\bhaddock\b|\btrout\b|\bmackerel\b|\bmahi\b|\bsea bass\b|\bswordfish\b|\bsardines?\b|\bcatfish\b|\bherring\b|\bfish\b/, not: /roll|sandwich|filet-o|sticks|imitation|chips|sushi|sauce|oil$|burger|salad/ },
  { id: 'shellfish', has: /\bshrimp\b|\bprawns?\b|\bscallops?\b|\bcrab\b|\blobster\b|\bmussels\b|\bclams\b|\boysters\b|\bcrawfish\b/, not: /imitation|cake|roll|grits|bisque|fried rice/ },
  { id: 'powder', has: /\bwhey\b|\bcasein\b|\bprotein powder\b|\bisolate\b|\bplant protein\b|\bprotein blend\b|\bmass gainer\b|\bserious mass\b|\bcollagen\b/, not: /\bbars?\b|premier|cookie|chips/, notCat: ['drink', 'beverage'] },
  { id: 'bar', has: /\bprotein bar\b|\brxbar\b|\bquest\b|\bbarebells\b|\bbuilders\b/, not: /chips|cookie|powder|shake/ },
  { id: 'cheese', lead: /^(cheddar|american|mozzarella|swiss) cheese$|^mozzarella$/, has: /\bcheese\b|\bmozzarella\b|\bparmesan\b|\bcheddar\b|\bfeta\b|\bbrie\b|\bricotta\b|\bswiss\b|\bgouda\b|\bprovolone\b/, not: /burger|pizza|quesadilla|omelet|cheesesteak|puffs|mac|cake|sandwich|cottage|cream cheese|danish/ },
  { id: 'tofu', has: /\btofu\b|\btempeh\b|\bseitan\b|\bedamame\b/ },
  { id: 'beans', has: /\bbeans\b|\blentils\b|\bchickpeas\b/, not: /green beans|coffee|rice|pork|jelly|refried burrito/ },
  { id: 'nuts', has: /\balmonds?\b|\bwalnuts?\b|\bcashews?\b|\bpecans?\b|\bpistachios?\b|\bpeanuts?\b|\bmixed nuts\b|\bmacadamia\b/, not: /butter|milk|bar|flour|chocolate/ },
  { id: 'nut butter', has: /\b(peanut|almond|cashew|sunflower) butter\b/, not: /cookie|bar|cup|jelly|sandwich|toast/ },
  { id: 'greens', has: /\bspinach\b|\blettuce\b|\bromaine\b|\bkale\b|\bmixed greens\b|\barugula\b/, not: /dip|salad with|wrap/ },
  {
    id: 'fruit',
    // Fresh and dried fruit, produce rows only: "orange" never offers Orange Juice or an orange chicken.
    has: /\bapples?\b|\bbananas?\b|\boranges?\b|berr(y|ies)\b|\bgrapes?\b|\bmango\b|\bpineapple\b|\bpeach\b|\bpear\b|\bplum\b|\bcherries\b|\bkiwi\b|\bmelon\b|\bwatermelon\b|\bcantaloupe\b|\bhoneydew\b|\bclementine\b|\bapricots?\b|\bpomegranate\b|\bfigs?\b|\bdates\b|\braisins\b|\bgrapefruit\b/,
    not: /pie|juice|chips|sauce|crisp|cobbler|jam|jelly|bread|muffin|smoothie|yogurt|oatmeal|cereal|bar\b|tomato/,
    cat: ['produce'],
  },
];

const PLAIN = new Set(['white', 'cooked', 'raw', 'plain', 'whole', 'large', 'fresh', 'lean', 'boneless', 'skinless', 'grilled', 'baked', 'generic', 'steamed', 'roasted', 'boiled', 'medium', 'small']);
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9%\s]/g, ' ').split(/\s+/).filter(Boolean);
const stem = (w: string) => (w.length > 3 ? w.replace(/(ies)$/, 'y').replace(/(es|s)$/, '') : w);
/** "Broccoli, raw (steamed)" → "broccoli": brackets out, and a comma's tail ("raw") is a detail, not the food. */
const coreName = (name: string) => name.replace(/\(.*?\)/g, ' ').split(',')[0].toLowerCase().replace(/\s+/g, ' ').trim();
const SMALL = new Set(['in', 'of', 'the', 'a']);
/** The same food under another spelling: its words, stemmed, small words out, in any order. */
// Sizes and counts don't make a different food: "Corn Tortilla" and 'Tortilla (corn, 6")' are one.
// A fat percent or a lean ratio does: Greek Yogurt 0% is not 2%, Ground Beef 80/20 is not 90/10.
const ratios = (name: string) => name.replace(/(\d+)\s*\/\s*(\d+)/g, '$1r$2');
const keepNum = (w: string) => /%$/.test(w) || /^\d+r\d+$/.test(w);
const sameKey = (name: string) => [...new Set(words(ratios(name)).map(stem).filter((w) => !SMALL.has(w) && (!/^\d/.test(w) || keepNum(w))))].sort().join(' ');
// A dish is a meal, not a kind of food: never an alternate for a plain food, in any family ("bacon"
// never offers Bacon Cheeseburger, "eggs" never Egg Salad Sandwich).
const DISH = /\b(with|and|burgers?|cheeseburgers?|sandwich(es)?|subs?|pizzas?|wraps?|salads?|bowls?|roll-?ups?|blt|burritos?|tacos?|quesadillas?|nachos)\b|&|\bw\//i;
const isDish = (name: string) => DISH.test(name.replace(/\(.*?\)/g, ' '));
// Head nouns that name the dish itself, so a dish ending on one has a family (burgers, sandwiches).
// Bowls are left out: a Poke Bowl, a Ramen Bowl and a Greek Yogurt Bowl are not the same meal.
const DISH_HEAD = new Set(['burger', 'cheeseburger', 'patty', 'sandwich', 'sub', 'pizza', 'wrap', 'burrito', 'taco', 'quesadilla', 'nacho', 'blt', 'salad']);
/** "Pad Thai with Chicken" → "pad thai": the dish before what it comes with. */
const dishBase = (name: string) => coreName(name).split(/\s+(?:with|and|w\/)\s+|\s*&\s*/)[0];
// Head nouns too generic to name a kind: Dinner Roll is not a California Roll, Quest Chips not a bar.
const GENERIC_HEAD = new Set(['roll', 'bar', 'chip', 'bun', 'cup', 'mix', 'shake', 'bite', 'stick', 'ball', 'piece', 'slice', 'drink', 'snack']);
// Looser than sameKey, only for spreading the three picks: fat labels and cooking words drop, numbers stay
// ("2% Milk" = "2% Reduced-Fat Milk", "Broccoli (steamed)" = "Broccoli, cooked (steamed)").
const LOOSE_OUT = new Set(['reduced', 'fat', 'low', 'nonfat', 'lowfat', 'cooked', 'steamed', 'boiled', 'roasted', 'grilled', 'baked', 'raw', 'plain', 'generic', 'lean', 'no', 'oil', 'skinless', 'unsweetened', 'unswt', 'unflavored', 'carton', 'liquid', 'vanilla', 'chocolate', 'strawberry', 'beef', 'sushi']);
const looseKey = (name: string) =>
  // A bracket that's only a number ("Whole Milk (3.25%)") is the same food; flavours are one powder.
  [...new Set(ratios(name.replace(/\(\s*[\d.%\s/]+\)/g, ' ')).toLowerCase().replace(/-/g, ' ').replace(/[^a-z0-9%\s]/g, ' ').split(/\s+/).filter(Boolean).map(stem).filter((w) => !SMALL.has(w) && !LOOSE_OUT.has(w)))]
    .sort()
    .join(' ');
/** The head noun: the last core word that isn't a plain word ("White Bread" → bread, "Egg Whites" → white). */
function headOf(name: string): string | null {
  const ws = words(coreName(name)).filter((w) => !PLAIN.has(w) && !/^\d/.test(w));
  return ws.length ? stem(ws[ws.length - 1]) : null;
}

export function familyOf(food: Food): Family | null {
  const core = coreName(food.name);
  return FAMILIES.find((fam) => fits(fam, food, core)) ?? null;
}
function fits(fam: Family, f: Food, core = coreName(f.name)) {
  return fam.has.test(core) && !fam.not?.test(core) && (!fam.cat || fam.cat.includes(f.cat)) && !fam.notCat?.includes(f.cat);
}
const inFamily = (fam: Family, f: Food) => fits(fam, f) && !isDish(f.name);

/**
 * Up to `n` foods of the same kind as `food`, for the words `said` ("toast"), best first.
 * `foods` is the phone's list (custom foods first, then FOOD_DB); the database isn't asked: this is
 * instant, and "Search every food ›" is there for the rest.
 */
export function alternatesFor(food: Food, said: string, foods: Food[] = FOOD_DB, n = 3): Food[] {
  // A dish on the row gets its own dish only (see the top: same base, or more of a dish-named head);
  // a plain food gets its family, else foods of its head noun, never a generic one ("roll", "bar", "chips").
  const dish = isDish(food.name);
  const fam = dish ? null : familyOf(food);
  const head = headOf(food.name);
  const byHead = head !== null && !GENERIC_HEAD.has(head);
  const strict = dish && isDish(coreName(food.name));
  const base = sameKey(dishBase(food.name));
  const baseHead = headOf(dishBase(food.name));
  const dishFamily = baseHead !== null && DISH_HEAD.has(baseHead);
  // Same kind of dish AND the same aisle: an Ice Cream Sandwich (snack) is not a Fish Sandwich.
  const sameDish = (f: Food) =>
    isDish(f.name) &&
    ((!!base && sameKey(dishBase(f.name)) === base) ||
      (dishFamily && f.cat === food.cat && headOf(dishBase(f.name)) === baseHead) ||
      // Same restaurant or brand: a named one only (not Generic, not the app's Custom rows, not blank).
      (!!food.brand && food.brand !== 'Generic' && food.brand !== 'Custom' && f.brand === food.brand));
  const member = fam ? (f: Food) => inFamily(fam, f) : strict ? sameDish : (f: Food) => byHead && isDish(f.name) === dish && headOf(f.name) === head;
  const alias = new Set((fam?.alias ?? []).map(stem));
  const want = words(said).map(stem).filter((w) => !PLAIN.has(w) && !alias.has(w));
  const seen = new Set([sameKey(food.name), food.id]);
  const scored: { f: Food; hits: number; lead: number; i: number }[] = [];
  foods.forEach((f, i) => {
    if (seen.has(f.id) || !member(f)) return;
    // One row per name ("Whole Milk" twice, "Egg White" and "Egg Whites", "Tuna (canned, water)" and
    // "Canned Tuna in Water"), the row's own spelling out here, the rest after ranking. Brackets
    // count: Broccoli raw and cooked both stay.
    if (seen.has(sameKey(f.name))) return;
    // "Whole Milk (3.25%)" under Whole Milk: the same food with only a number added.
    if (coreName(f.name) === coreName(food.name) && !/[a-z]/i.test(f.name.toLowerCase().replace(coreName(food.name), ''))) return;
    const full = new Set(words(f.name).map(stem));
    const lead = fam?.lead?.test(coreName(f.name)) ? 0 : 1;
    scored.push({ f, hits: want.filter((w) => full.has(w)).length, lead, i });
  });
  const plain = (f: Food) => (f.source === 'usda' && !f.branded ? 0 : f.brand === 'Generic' ? 1 : 2);
  const ranked = scored
    .sort((a, b) => b.hits - a.hits || a.lead - b.lead || (a.f.cat === food.cat ? 0 : 1) - (b.f.cat === food.cat ? 0 : 1) || plain(a.f) - plain(b.f) || a.i - b.i)
    .map((x) => x.f)
    // One row per name, after ranking: the plain USDA spelling wins over a brand's bracketed one.
    .filter((f) => {
      const key = sameKey(f.name);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  // Three different foods before two takes on one: "Scrambled Eggs" and "Scrambled Eggs (no oil)" both
  // only when nothing else of the kind is left.
  const picked: Food[] = [];
  const taken = new Set([looseKey(food.name)]);
  for (const f of ranked) {
    if (picked.length >= n || taken.has(looseKey(f.name))) continue;
    picked.push(f);
    taken.add(looseKey(f.name));
  }
  for (const f of ranked) if (picked.length < n && !picked.includes(f)) picked.push(f);
  return picked;
}

/** "Toast · White Bread": the words said, then the food. Just the name when they're the same words. */
export function matchLabel(said: string | undefined, name: string): { said: string | null; name: string } {
  const s = (said ?? '').trim();
  const same = (a: string) => words(a).map(stem).join(' ');
  if (!s || same(s) === same(name) || same(s) === same(coreName(name))) return { said: null, name };
  return { said: s.charAt(0).toUpperCase() + s.slice(1), name };
}
