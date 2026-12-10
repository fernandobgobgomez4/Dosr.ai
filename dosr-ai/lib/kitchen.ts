// Nutrition v2 Part 4 — Pantry, Recipes, Grocery (canvas "Pantry", "Recipes",
// "Recipe", "Grocery run"). No AI anywhere in here: it's lists and arithmetic.
//
//   Pantry   what you keep at home, one row per thing: have → low → out
//   Recipes  saved meals built from foods in the food list, so their macros are
//            exact. "Makeable" = every ingredient is in the pantry (have or low).
//            Logging one serving adds each ingredient to a meal, scaled.
//   Grocery  pantry restocks (anything low or out) + a recipe's missing
//            ingredients + your own items. "Done" moves the basket into the
//            pantry as "have".
//
// One jsonb doc per user (nutrition_prefs.kitchen_v2, migration 0027), synced in
// SessionContext like the plan and water docs.
import { useCallback, useEffect, useMemo } from 'react';
import { usePersistentState } from './storage';
import { scopedKey, useLocalUserId } from './localUserId';
import { useFoodSetup } from './AppDataContext';
import { FOOD_DB, type Food } from './foods';
import { ZERO, addTotals, dominantMacro, totalsOf, type Totals } from './nutritionPlan';
import { localDateStr } from './dates';

export type Shelf = 'protein' | 'carbs' | 'fats' | 'veg';
export const SHELVES: { id: Shelf; l: string }[] = [
  { id: 'protein', l: 'Protein' },
  { id: 'carbs', l: 'Carbs' },
  { id: 'fats', l: 'Fats' },
  { id: 'veg', l: 'Veg & extras' },
];

export type Stock = 'have' | 'low' | 'out';
export const NEXT_STOCK: Record<Stock, Stock> = { have: 'low', low: 'out', out: 'have' };

export type PantryItem = { id: string; name: string; foodId?: string; shelf: Shelf; status: Stock; note?: string; addedAt: number };

/** amount = servings of the food (its base `serv`) for the WHOLE recipe. */
export type Ingredient = { id: string; foodId: string; amount: number };
export type Recipe = {
  id: string;
  name: string;
  servings: number;
  minutes: number | null;
  tags: string[];
  ingredients: Ingredient[];
  steps: string[];
  made: number;
};
export const RECIPE_TAGS = ['Meal prep', 'Quick', 'High protein'];

export type Aisle = 'produce' | 'meat' | 'dry' | 'drinks' | 'other';
export const AISLES: { id: Aisle; l: string }[] = [
  { id: 'produce', l: 'Produce' },
  { id: 'meat', l: 'Meat & dairy' },
  { id: 'dry', l: 'Dry goods' },
  { id: 'drinks', l: 'Drinks' },
  { id: 'other', l: 'Other' },
];

/** A stored list item. Restocks aren't stored: they're read live off the pantry. */
export type GroceryItem = { id: string; name: string; foodId?: string; amount?: string; aisle: Aisle; recipeId?: string; addedAt: number };
/** What the list screen shows: stored items plus the live restocks. */
export type GroceryRow = GroceryItem & { source: 'restock' | 'recipe' | 'mine'; pantryId?: string };

/** One planned item: a food in base servings, or a recipe in servings. */
export type PlannedEntry = { foodId?: string; recipeId?: string; servings: number };
/** The approved week (Plan the week, Part 5): date → meal id → items. */
export type Planned = Record<string, Record<string, PlannedEntry[]>>;

export type Kitchen = { pantry: PantryItem[]; recipes: Recipe[]; grocery: GroceryItem[]; basket: string[]; planned?: Planned };
export const EMPTY_KITCHEN: Kitchen = { pantry: [], recipes: [], grocery: [], basket: [], planned: {} };
export const KITCHEN_KEY = 'kitchen_v2';

const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.round(Math.random() * 1e4).toString(36)}`;

// ── Pure helpers ─────────────────────────────────────────────────────────────

// Fruit is a carb, however light it is: blueberries sat in Veg while bananas sat in Carbs (Alex 1.0.5).
const FRUIT = /\b(apple|banana|berr|blueberr|strawberr|raspberr|blackberr|cranberr|grape|orange|clementine|mandarin|tangerine|lemon|lime|grapefruit|melon|watermelon|cantaloupe|honeydew|mango|pineapple|peach|nectarine|pear|plum|cherr|kiwi|apricot|papaya|pomegranate|fig|date|raisin|prune|fruit)/i;

/**
 * Which shelf a food sits on, the way people shop it: meat, fish and eggs are protein even when
 * fat brings most of the calories (80/20 ground beef went into Fats, Alex 1.0.5); fruit is carbs;
 * light vegetables are veg; everything else by its main macro.
 */
export function shelfOf(food: Food): Shelf {
  if (food.cat === 'protein') return 'protein';
  // (Orange bell pepper, grape tomatoes: named like fruit, shopped as veg.)
  if (food.cat === 'produce' && FRUIT.test(food.name) && !/pepper|tomato|squash|onion/i.test(food.name)) return dominantMacro(food) === 'f' ? 'fats' : 'carbs';
  if (food.cat === 'produce' && food.cal < 70 && dominantMacro(food) !== 'f') return 'veg';
  const m = dominantMacro(food);
  return m === 'p' ? 'protein' : m === 'c' ? 'carbs' : 'fats';
}

export function aisleOf(food: Food | undefined): Aisle {
  if (!food) return 'other';
  if (food.cat === 'produce') return 'produce';
  if (food.cat === 'protein' || food.cat === 'dairy') return 'meat';
  if (food.cat === 'drink' || food.cat === 'beverage') return 'drinks';
  if (food.cat === 'carb' || food.cat === 'fat' || food.cat === 'snack') return 'dry';
  return 'other';
}

/** "White Rice (cooked)" → "Rice". Pantry names drop the prep notes. */
export function shortName(name: string) {
  return name.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\b(cooked|raw|generic)\b/gi, '').replace(/\s+/g, ' ').trim();
}

// Words that don't tell two foods apart: "rice" in the pantry covers "White Rice (cooked)".
const NOISE = new Set(['white', 'cooked', 'raw', 'plain', 'whole', 'large', 'rolled', 'dry', 'fresh', 'lean', 'boneless', 'skinless', 'grilled', 'baked', 'generic', 'and', 'with', 'of']);
// Cached per name: sameThing runs for every pantry item against every food on each Pantry render
// and each have → low → out tap (C3 #15). Names are short and few, so the cache stays small.
const TOKEN_CACHE = new Map<string, string[]>();
const tokens = (s: string) => {
  let t = TOKEN_CACHE.get(s);
  if (!t) {
    t = tokenize(s);
    TOKEN_CACHE.set(s, t);
  }
  return t;
};
const tokenize = (s: string) =>
  s.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !NOISE.has(w)).map((w) => w.replace(/(es|s)$/, ''));

/** Is this pantry item the same thing as this food? Same food id, or one name's words contain the other's. */
export function sameThing(item: PantryItem, food: Food) {
  if (item.foodId && item.foodId === food.id) return true;
  const a = tokens(item.name), b = tokens(food.name);
  if (!a.length || !b.length) return false;
  return a.every((w) => b.includes(w)) || b.every((w) => a.includes(w));
}

export function recipeTotals(recipe: Recipe, find: (id: string) => Food | undefined): { whole: Totals; perServing: Totals } {
  const whole = recipe.ingredients.reduce((s, i) => {
    const f = find(i.foodId);
    return f ? addTotals(s, totalsOf(f, i.amount)) : s;
  }, { ...ZERO });
  const n = Math.max(1, recipe.servings);
  return { whole, perServing: { cal: whole.cal / n, p: whole.p / n, c: whole.c / n, f: whole.f / n } };
}

// Starter shelves, so an empty pantry is one tap per thing instead of a search each.
const STARTERS: Record<Shelf, RegExp[]> = {
  protein: [/^chicken breast/i, /^whole eggs?/i, /^greek yogurt/i, /^ground beef/i, /^whey/i, /^salmon/i, /^tuna/i, /^cottage cheese/i, /^turkey/i, /^shrimp/i, /^egg whites?/i, /^tofu/i],
  carbs: [/^white rice/i, /^rolled oats/i, /bread/i, /^banana/i, /^sweet potato/i, /pasta/i, /^potato(?! chip)/i, /^blueberr/i, /^strawberr/i, /^apple/i, /^tortilla/i, /^bagel/i, /^quinoa/i],
  fats: [/^olive oil/i, /^peanut butter/i, /^avocado/i, /^almonds?/i, /^cheddar/i, /^butter\b/i, /^walnuts?/i, /^cashews?/i, /^chia/i, /^almond butter/i],
  veg: [/^broccoli/i, /^spinach/i, /salsa/i, /^bell pepper/i, /^onion/i, /^carrots?/i, /^green beans/i, /^cucumber/i, /^asparagus/i, /^zucchini/i, /^mixed greens|^lettuce/i, /^tomato/i],
};
// FOOD_DB is static, so each shelf's starters are found once, not ~12 regex scans of it per render.
const STARTER_CACHE = new Map<Shelf, Food[]>();
export function starterFoods(shelf: Shelf): Food[] {
  let hit = STARTER_CACHE.get(shelf);
  if (!hit) {
    hit = findStarters(shelf);
    STARTER_CACHE.set(shelf, hit);
  }
  return [...hit];
}
function findStarters(shelf: Shelf): Food[] {
  const out: Food[] = [];
  for (const re of STARTERS[shelf]) {
    const f = FOOD_DB.find((x) => x.brand === 'Generic' && re.test(x.name)) ?? FOOD_DB.find((x) => re.test(x.name));
    if (f && !out.includes(f)) out.push(f);
  }
  return out;
}

// ── State ────────────────────────────────────────────────────────────────────

export function useKitchen() {
  const { userId } = useLocalUserId();
  const { nutritionCustomFoods, setNutritionCustomFoods } = useFoodSetup();
  const [k, setK, ready] = usePersistentState<Kitchen>(scopedKey(KITCHEN_KEY, userId), EMPTY_KITCHEN);

  const byId = useMemo(() => new Map([...FOOD_DB, ...nutritionCustomFoods].map((f) => [f.id, f])), [nutritionCustomFoods]);
  const find = useCallback((id: string) => byId.get(id), [byId]);

  // Pantry items saved under the old shelf rule move to the right shelf (ground beef out of Fats,
  // blueberries into Carbs). Only foods from the database: the shelf of one you typed is your call.
  useEffect(() => {
    if (!ready) return;
    const wrong = (i: PantryItem) => {
      const f = i.foodId ? byId.get(i.foodId) : undefined;
      return f ? shelfOf(f) !== i.shelf : false;
    };
    if (!k.pantry.some(wrong)) return;
    setK((s) => ({ ...s, pantry: s.pantry.map((i) => (wrong(i) ? { ...i, shelf: shelfOf(byId.get(i.foodId!)!) } : i)) }));
  }, [ready, k.pantry, byId, setK]);

  // A food from online search or a scan isn't in FOOD_DB; keep it so recipes and the pantry can find it again.
  const keepFood = useCallback(
    (food: Food) => {
      if (!FOOD_DB.some((f) => f.id === food.id)) {
        setNutritionCustomFoods((prev) => (prev.some((f) => f.id === food.id) ? prev : [...prev, food]));
      }
    },
    [setNutritionCustomFoods],
  );

  // ── Pantry ──
  const inPantry = useCallback((food: Food) => k.pantry.find((i) => sameThing(i, food)), [k.pantry]);

  const addToPantry = useCallback(
    (food: Food, status: Stock = 'have') => {
      keepFood(food);
      setK((s) => {
        const hit = s.pantry.find((i) => sameThing(i, food));
        if (hit) return { ...s, pantry: s.pantry.map((i) => (i.id === hit.id ? { ...i, status } : i)) };
        return { ...s, pantry: [...s.pantry, { id: uid('p'), name: shortName(food.name), foodId: food.id, shelf: shelfOf(food), status, addedAt: Date.now() }] };
      });
    },
    [setK, keepFood],
  );
  const addOwnToPantry = useCallback(
    (name: string, shelf: Shelf) =>
      setK((s) => ({ ...s, pantry: [...s.pantry, { id: uid('p'), name: name.trim(), shelf, status: 'have', addedAt: Date.now() }] })),
    [setK],
  );
  /** Undo for a removed pantry item: back as it was, in the basket again if it was (C3 #16). */
  const restorePantry = useCallback(
    (item: PantryItem, inBasket: boolean) =>
      setK((s) =>
        s.pantry.some((i) => i.id === item.id)
          ? s
          : { ...s, pantry: [...s.pantry, item], basket: inBasket && !s.basket.includes(`pantry:${item.id}`) ? [...s.basket, `pantry:${item.id}`] : s.basket },
      ),
    [setK],
  );
  const cycleStock = useCallback(
    (id: string) => setK((s) => ({ ...s, pantry: s.pantry.map((i) => (i.id === id ? { ...i, status: NEXT_STOCK[i.status] } : i)) })),
    [setK],
  );
  const updatePantry = useCallback(
    (id: string, patch: Partial<PantryItem>) => setK((s) => ({ ...s, pantry: s.pantry.map((i) => (i.id === id ? { ...i, ...patch } : i)) })),
    [setK],
  );
  const removeFromPantry = useCallback(
    (id: string) => setK((s) => ({ ...s, pantry: s.pantry.filter((i) => i.id !== id), basket: s.basket.filter((b) => b !== `pantry:${id}`) })),
    [setK],
  );

  // ── Recipes ──
  /** Ingredients not in the pantry (or marked out). */
  const missingFor = useCallback(
    (r: Recipe) =>
      r.ingredients.filter((ing) => {
        const f = byId.get(ing.foodId);
        if (!f) return false;
        const p = k.pantry.find((i) => sameThing(i, f));
        return !p || p.status === 'out';
      }),
    [byId, k.pantry],
  );
  const saveRecipe = useCallback(
    (r: Recipe) => setK((s) => ({ ...s, recipes: s.recipes.some((x) => x.id === r.id) ? s.recipes.map((x) => (x.id === r.id ? r : x)) : [...s.recipes, r] })),
    [setK],
  );
  const deleteRecipe = useCallback(
    (id: string) => setK((s) => ({ ...s, recipes: s.recipes.filter((r) => r.id !== id), grocery: s.grocery.filter((g) => g.recipeId !== id) })),
    [setK],
  );
  const markMade = useCallback(
    (id: string) => setK((s) => ({ ...s, recipes: s.recipes.map((r) => (r.id === id ? { ...r, made: r.made + 1 } : r)) })),
    [setK],
  );
  const newRecipe = (): Recipe => ({ id: uid('r'), name: '', servings: 1, minutes: null, tags: [], ingredients: [], steps: [], made: 0 });

  // ── Grocery ──
  const restocks: GroceryRow[] = useMemo(
    () =>
      k.pantry
        .filter((i) => i.status !== 'have')
        .filter((i) => !k.grocery.some((g) => (g.foodId && g.foodId === i.foodId) || g.name.toLowerCase() === i.name.toLowerCase()))
        .map((i) => ({ id: `pantry:${i.id}`, name: i.name, foodId: i.foodId, aisle: aisleOf(i.foodId ? byId.get(i.foodId) : undefined), addedAt: i.addedAt, source: 'restock', pantryId: i.id, amount: i.status === 'low' ? 'running low' : 'out' })),
    [k.pantry, k.grocery, byId],
  );
  const groceryRows: GroceryRow[] = useMemo(
    () => [...k.grocery.map((g) => ({ ...g, source: (g.recipeId ? 'recipe' : 'mine') as GroceryRow['source'] })), ...restocks],
    [k.grocery, restocks],
  );

  const addMissingToGrocery = useCallback(
    (r: Recipe) => {
      const missing = missingFor(r);
      setK((s) => {
        const add: GroceryItem[] = [];
        for (const ing of missing) {
          const f = byId.get(ing.foodId);
          if (!f || s.grocery.some((g) => g.foodId === f.id) || add.some((g) => g.foodId === f.id)) continue;
          add.push({ id: uid('g'), name: shortName(f.name), foodId: f.id, aisle: aisleOf(f), recipeId: r.id, addedAt: Date.now() });
        }
        return { ...s, grocery: [...s.grocery, ...add] };
      });
      return missing.length;
    },
    [missingFor, byId, setK],
  );
  const addOwnToGrocery = useCallback(
    (name: string, aisle: Aisle = 'other') =>
      setK((s) => ({ ...s, grocery: [...s.grocery, { id: uid('g'), name: name.trim(), aisle, addedAt: Date.now() }] })),
    [setK],
  );
  const addFoodToGrocery = useCallback(
    (food: Food) => {
      keepFood(food);
      setK((s) => (s.grocery.some((g) => g.foodId === food.id) ? s : { ...s, grocery: [...s.grocery, { id: uid('g'), name: shortName(food.name), foodId: food.id, aisle: aisleOf(food), addedAt: Date.now() }] }));
    },
    [setK, keepFood],
  );
  const toggleBasket = useCallback(
    (id: string) => setK((s) => ({ ...s, basket: s.basket.includes(id) ? s.basket.filter((b) => b !== id) : [...s.basket, id] })),
    [setK],
  );
  const removeFromGrocery = useCallback(
    (id: string) => setK((s) => ({ ...s, grocery: s.grocery.filter((g) => g.id !== id), basket: s.basket.filter((b) => b !== id) })),
    [setK],
  );
  /** Everything in the basket goes into the pantry as "have" and leaves the list. */
  const finishShop = useCallback(() => {
    let moved = 0;
    setK((s) => {
      let pantry = [...s.pantry];
      const grocery = s.grocery.filter((g) => !s.basket.includes(g.id));
      for (const id of s.basket) {
        if (id.startsWith('pantry:')) {
          const pid = id.slice(7);
          pantry = pantry.map((i) => (i.id === pid ? { ...i, status: 'have' } : i));
          moved++;
          continue;
        }
        const g = s.grocery.find((x) => x.id === id);
        if (!g) continue;
        moved++;
        const f = g.foodId ? byId.get(g.foodId) : undefined;
        const hit = pantry.find((i) => (f ? sameThing(i, f) : i.name.toLowerCase() === g.name.toLowerCase()));
        if (hit) pantry = pantry.map((i) => (i.id === hit.id ? { ...i, status: 'have' } : i));
        else
          pantry.push({ id: uid('p'), name: g.name, foodId: g.foodId, shelf: f ? shelfOf(f) : 'veg', status: 'have', addedAt: Date.now() });
      }
      return { ...s, pantry, grocery, basket: [] };
    });
    return moved;
  }, [setK, byId]);

  /** What Done changes, taken before it, so the shop can be undone (C3 #16). */
  const shopSnapshot = useCallback(() => ({ pantry: k.pantry, grocery: k.grocery, basket: k.basket }), [k.pantry, k.grocery, k.basket]);
  const restoreShop = useCallback((snap: Pick<Kitchen, 'pantry' | 'grocery' | 'basket'>) => setK((s) => ({ ...s, ...snap })), [setK]);

  // ── Planned days (Part 5) ──
  const planned: Planned = useMemo(() => k.planned ?? {}, [k.planned]);
  const savePlanned = useCallback(
    (days: Planned) =>
      setK((s) => {
        // Keep the last week and everything ahead; older days are history nobody reads.
        const cutoff = localDateStr(new Date(Date.now() - 7 * 86_400_000)); // local day, not UTC
        const merged: Planned = { ...(s.planned ?? {}), ...days };
        for (const d of Object.keys(merged)) if (d < cutoff) delete merged[d];
        return { ...s, planned: merged };
      }),
    [setK],
  );
  const clearPlannedMeal = useCallback(
    (date: string, mealId: string) =>
      setK((s) => {
        const day = { ...((s.planned ?? {})[date] ?? {}) };
        delete day[mealId];
        return { ...s, planned: { ...(s.planned ?? {}), [date]: day } };
      }),
    [setK],
  );
  /** Grocery list gets every planned food (and recipe ingredient) the pantry doesn't have. */
  const addPlannedToGrocery = useCallback(
    (days: Planned) => {
      const foods = new Map<string, Food>();
      for (const meals of Object.values(days))
        for (const entries of Object.values(meals))
          for (const e of entries) {
            if (e.foodId) {
              const f = byId.get(e.foodId);
              if (f) foods.set(f.id, f);
            } else if (e.recipeId) {
              const r = k.recipes.find((x) => x.id === e.recipeId);
              for (const ing of r?.ingredients ?? []) {
                const f = byId.get(ing.foodId);
                if (f) foods.set(f.id, f);
              }
            }
          }
      const add: GroceryItem[] = [];
      for (const f of foods.values()) {
        const p = k.pantry.find((i) => sameThing(i, f));
        if ((p && p.status !== 'out') || k.grocery.some((g) => g.foodId === f.id)) continue;
        add.push({ id: uid('g'), name: shortName(f.name), foodId: f.id, aisle: aisleOf(f), addedAt: Date.now() });
      }
      setK((s) => ({ ...s, grocery: [...s.grocery, ...add.filter((a) => !s.grocery.some((g) => g.foodId === a.foodId))] }));
      return add.length;
    },
    [byId, k.recipes, k.pantry, k.grocery, setK],
  );

  return {
    planned,
    savePlanned,
    clearPlannedMeal,
    addPlannedToGrocery,
    ready,
    pantry: k.pantry,
    recipes: k.recipes,
    grocery: groceryRows,
    basket: k.basket,
    find,
    keepFood,
    inPantry,
    addToPantry,
    addOwnToPantry,
    cycleStock,
    updatePantry,
    removeFromPantry,
    restorePantry,
    missingFor,
    saveRecipe,
    deleteRecipe,
    markMade,
    newRecipe,
    addMissingToGrocery,
    addOwnToGrocery,
    addFoodToGrocery,
    toggleBasket,
    removeFromGrocery,
    finishShop,
    shopSnapshot,
    restoreShop,
  };
}
