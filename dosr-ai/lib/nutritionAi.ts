// Nutrition v2 Part 5 — the AI, client side. Talks to the `nutrition-ai` Edge
// Function (supabase/functions/nutrition-ai) and turns its answers into things
// the app already knows how to log.
//
//   photo  → a line of text for Quick log ("180 g white rice, 170 g chicken…"),
//            so the on-phone parser does the matching and the user can fix it
//   fill   → sized foods for the meals left today
//   week   → sized foods per day per meal, stored as the plan (Kitchen.planned)
//
// The model only picks; sizeMeal() below does every gram, against the targets.
import { supabase } from './supabase';
import { foodAiAllowed } from './foodAiConsent';
import { portionMult, type Food } from './foods';
import { MACROS, ZERO, addTotals, dominantMacro, totalsOf, type Macro, type MealKind, type MealState, type Totals } from './nutritionPlan';
import { recipeTotals, starterFoods, SHELVES, type Kitchen, type PlannedEntry, type Recipe } from './kitchen';
import { parseQuickLog } from './quickParse';

export type AiFail = 'pro_required' | 'free_limit' | 'daily_limit' | 'too_large' | 'unavailable' | 'no_recipe' | 'no_consent';
type AiResult<T> = { ok: true; data: T } | { ok: false; reason: AiFail };

export const AI_FAIL_TEXT: Record<AiFail, string> = {
  pro_required: 'This is a Pro feature.',
  free_limit: "You've used today's free photo log. Pro gets 10 a day.",
  daily_limit: "That's today's limit. It resets tomorrow.",
  too_large: 'That photo is too big. Try another.',
  unavailable: "Couldn't reach the AI right now. Try again in a bit.",
  no_recipe: "Couldn't find a recipe there. Paste the ingredients, or try a screenshot.",
  no_consent: 'Food AI is off. Turn it on in Settings, under Account.',
};

/**
 * What to say when the AI says no. The server keeps its own copy of who is Pro, and it can
 * lag the phone (a purchase minutes old, a missed RevenueCat webhook). A Pro user the server
 * still reads as free is told it's syncing, never shown an upsell (Alex 1.0.5).
 */
export function aiFail(reason: AiFail, isPaid: boolean): { text: string; paywall: boolean } {
  const upsell = reason === 'free_limit' || reason === 'pro_required';
  if (isPaid && upsell) return { text: 'Your Pro is still syncing. Try again in a few minutes.', paywall: false };
  return { text: AI_FAIL_TEXT[reason], paywall: upsell };
}

/** The only way to the food AI. `uid` = who said yes: without it nothing leaves the phone (lib/foodAi.check.ts). */
async function call<T>(uid: string, body: Record<string, unknown>): Promise<AiResult<T>> {
  try {
    if (!(await foodAiAllowed(uid))) return { ok: false, reason: 'no_consent' };
    const { data, error } = await supabase.functions.invoke('nutrition-ai', { body, timeout: 45_000 }); // no endless 'Looking…' on a dead connection
    if (error) {
      console.warn('[nutritionAi] function error:', error.message);
      return { ok: false, reason: 'unavailable' };
    }
    const d = data as Record<string, unknown> & { reason?: AiFail };
    if (d?.reason) return { ok: false, reason: d.reason };
    if (d?.error) return { ok: false, reason: 'unavailable' };
    return { ok: true, data: d as T };
  } catch (e) {
    console.warn('[nutritionAi] call failed:', e instanceof Error ? e.message : e);
    return { ok: false, reason: 'unavailable' };
  }
}

// ── Photo ────────────────────────────────────────────────────────────────────
/** What's on the plate, as a Quick log line. Empty string = no food seen. */
export async function photoToText(uid: string, base64: string, mime = 'image/jpeg'): Promise<AiResult<string>> {
  const r = await call<{ items: { name: string; grams: number }[] }>(uid, { task: 'photo', image: base64, mime });
  if (!r.ok) return r;
  // USDA-style names carry their own commas ("chicken breast, cooked"); Quick log splits items on
  // commas, so fold each name into one phrase before joining. "and" / "with" are left to split on
  // purpose: the food list has no mixed dishes, so "macaroni and cheese" is closer as pasta plus
  // cheese than as one wrong match (and the prompt asks for the parts anyway).
  const clean = (name: string) => name.replace(/\s*[,;]\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const line = (r.data.items ?? []).map((i) => (i.grams > 0 ? `${i.grams} g ${clean(i.name)}` : clean(i.name))).join(', ');
  return { ok: true, data: line };
}

// ── Recipe drop-in (Alex 1.0.5) ──────────────────────────────────────────────
export type RecipeLine = { name: string; grams: number; food: Food | null; servings: number };
export type DroppedRecipe = { name: string; servings: number; steps: string[]; lines: RecipeLine[] };
export type RecipeSource = { url: string } | { text: string } | { image: string; mime?: string };

/**
 * A recipe from a link, pasted text or a screenshot. The AI reads it and names each ingredient
 * with grams; the matching to foods happens here, one ingredient at a time, with the same parser
 * Quick log uses. Ingredients it can't match come back with food: null so the user can pick one.
 */
export async function recipeFrom(uid: string, src: RecipeSource, extra: Food[] = []): Promise<AiResult<DroppedRecipe>> {
  const r = await call<{ name: string; servings: number; ingredients: { name: string; grams: number }[]; steps: string[] }>(uid, { task: 'recipe', ...src });
  if (!r.ok) return r;
  const clean = (name: string) => name.replace(/\s*[,;]\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const lines = (r.data.ingredients ?? []).map((i) => {
    const hit = parseQuickLog(i.grams > 0 ? `${i.grams} g ${clean(i.name)}` : clean(i.name), extra)[0];
    return { name: clean(i.name), grams: i.grams, food: hit?.food ?? null, servings: hit?.food ? Math.max(0.1, hit.servings) : 0 };
  });
  return { ok: true, data: { name: r.data.name || 'Imported recipe', servings: r.data.servings || 1, steps: r.data.steps ?? [], lines } };
}

// ── Sizing (no AI) ───────────────────────────────────────────────────────────
type AiPick = { foodId?: string; recipeId?: string };
type KitchenLike = Pick<Kitchen, 'pantry' | 'recipes'>;
export type Sized = PlannedEntry & { food?: Food; recipe?: Recipe; t: Totals };

const ORDER: Macro[] = ['p', 'c', 'f'];
const MAX_PORTIONS = 4;

/**
 * Turn picks into amounts for one meal's target. Recipes go in at one serving.
 * Then foods are sized macro by macro (protein first, since it moves the most),
 * each covering its share of what's still missing after everything before it.
 * Light extras (veg, a sauce) stay at one portion.
 */
export function sizeMeal(target: Totals, picks: AiPick[], find: (id: string) => Food | undefined, recipes: Recipe[]): Sized[] {
  const out: Sized[] = [];
  let have: Totals = { ...ZERO };
  for (const p of picks) {
    if (!p.recipeId) continue;
    const r = recipes.find((x) => x.id === p.recipeId);
    if (!r) continue;
    const t = recipeTotals(r, find).perServing;
    out.push({ recipeId: r.id, servings: 1, recipe: r, t });
    have = addTotals(have, t);
  }
  const foods = picks.flatMap((p) => (p.foodId ? [find(p.foodId)] : [])).filter((f): f is Food => !!f);
  const light = foods.filter((f) => f.cal * portionMult(f) < 60);
  for (const f of light) {
    const s = portionMult(f);
    out.push({ foodId: f.id, servings: s, food: f, t: totalsOf(f, s) });
    have = addTotals(have, totalsOf(f, s));
  }
  for (const m of ORDER) {
    const group = foods.filter((f) => !light.includes(f) && dominantMacro(f) === m);
    if (!group.length) continue;
    const need = Math.max(0, target[m] - have[m]) / group.length;
    for (const f of group) {
      const per = f[m] * portionMult(f);
      if (per <= 0) continue;
      const portions = Math.min(MAX_PORTIONS, Math.max(0.5, Math.round((need / per) * 2) / 2));
      const s = portions * portionMult(f);
      out.push({ foodId: f.id, servings: s, food: f, t: totalsOf(f, s) });
      have = addTotals(have, totalsOf(f, s));
    }
  }
  return fitCalories(out, target.cal);
}

/** Over the meal's calories by more than this, the meal is scaled back (E21). */
const CAL_SLACK = 1.15;

/**
 * The calorie check sizeMeal never had (E21, 12-10): each macro pass counts only its own macro, so
 * a protein food's fat and a recipe at a full serving could push a meal far past its share of the
 * day (a 900 kcal recipe in a 250 kcal snack). If the meal is more than 15% over its calories,
 * recipes drop to half a serving first, then the sized foods scale down together, never under
 * half a portion. Light extras (veg, a sauce) are left alone. What is left over is shown honestly:
 * the meal's own totals are what the screens print.
 */
function fitCalories(items: Sized[], cal: number): Sized[] {
  if (cal <= 0) return items;
  const total = () => items.reduce((s, x) => s + x.t.cal, 0);
  if (total() <= cal * CAL_SLACK) return items;
  items = items.map((x) => (x.recipe && x.servings > 0.5 ? { ...x, servings: 0.5, t: scaleTotals(x.t, 0.5 / x.servings) } : x));
  const over = total() - cal;
  if (over <= cal * (CAL_SLACK - 1)) return items;
  const sized = items.filter((x) => x.food && x.t.cal >= 60);
  const sizedCal = sized.reduce((s, x) => s + x.t.cal, 0);
  if (sizedCal <= 0) return items;
  const k = Math.max(0, (sizedCal - over) / sizedCal);
  return items.map((x) => {
    if (!x.food || !sized.includes(x)) return x;
    const unit = portionMult(x.food);
    const portions = Math.max(0.5, Math.round(((x.servings / unit) * k) * 2) / 2);
    const s = portions * unit;
    return { ...x, servings: s, t: totalsOf(x.food, s) };
  });
}

const scaleTotals = (t: Totals, k: number): Totals => ({ cal: t.cal * k, p: t.p * k, c: t.c * k, f: t.f * k });

export const sumSized = (xs: Sized[]) => xs.reduce((s, x) => addTotals(s, x.t), { ...ZERO });

// ── Menu sent to the model ───────────────────────────────────────────────────
// Foods the user actually eats first, then what's in the pantry, then a few
// staples per shelf so a new account still gets a real plan. Ids only.
function menuFoods(recent: Food[], favorites: string[], kitchen: KitchenLike, find: (id: string) => Food | undefined) {
  const seen = new Set<string>();
  const out: Food[] = [];
  const push = (f: Food | undefined) => {
    if (!f || seen.has(f.id) || f.cal <= 0) return;
    seen.add(f.id);
    out.push(f);
  };
  recent.slice(0, 30).forEach(push);
  favorites.forEach((id) => push(find(id)));
  kitchen.pantry.filter((i) => i.status !== 'out' && i.foodId).forEach((i) => push(find(i.foodId!)));
  SHELVES.forEach((s) => starterFoods(s.id).forEach(push));
  return out.slice(0, 80).map((f) => ({ id: f.id, name: f.name, serv: f.serv, cal: Math.round(f.cal), p: f.p, c: f.c, f: f.f }));
}
const menuRecipes = (kitchen: KitchenLike, find: (id: string) => Food | undefined) =>
  kitchen.recipes.filter((r) => r.ingredients.length).map((r) => ({ id: r.id, name: r.name, perServing: recipeTotals(r, find).perServing }));
const pantryNames = (kitchen: KitchenLike) => kitchen.pantry.filter((i) => i.status !== 'out').map((i) => i.name);

const left = (m: MealState): Totals => {
  const r = { ...ZERO };
  for (const k of ['cal', ...MACROS.map((x) => x.k)] as (keyof Totals)[]) r[k] = Math.max(0, Math.round(m.target[k] - m.eaten[k]));
  return r;
};

type Ctx = { recent: Food[]; favorites: string[]; kitchen: KitchenLike; find: (id: string) => Food | undefined };

// ── Fill the rest of today ───────────────────────────────────────────────────
/** The Fill screen's choices. Every field is optional and the function may ignore the new ones. */
export type FillOptions = {
  /** Where the picks come from. 'pantry' sends only pantry foods (when there are enough), 'pantry+recipes' adds the recipes, 'anything' the full menu. */
  from?: 'pantry' | 'pantry+recipes' | 'anything';
  /** "Keep in mind" chips: 'quick' | 'low' | 'repeat' | 'big' | 'nocook'. */
  keep?: string[];
  notes?: string;
  /** Only these meal ids (the included toggles, or one meal for a swap). Default: every open meal. */
  only?: string[];
};

/** Foods for the menu when the user asked for the pantry only: what's in stock, if that's enough to build from. */
function pantryFoods(ctx: Ctx): Food[] {
  const out: Food[] = [];
  for (const i of ctx.kitchen.pantry) {
    if (i.status === 'out' || !i.foodId) continue;
    const f = ctx.find(i.foodId);
    if (f && f.cal > 0 && !out.includes(f)) out.push(f);
  }
  return out;
}

export async function fillToday(uid: string, meals: MealState[], ctx: Ctx, opts: FillOptions = {}): Promise<AiResult<Record<string, Sized[]>>> {
  let open = meals.filter((m) => m.status !== 'done' && m.target.cal - m.eaten.cal > 80);
  if (opts.only) open = open.filter((m) => opts.only!.includes(m.id));
  if (!open.length) return { ok: true, data: {} };
  const from = opts.from ?? 'anything';
  const stock = from === 'anything' ? [] : pantryFoods(ctx);
  // Pantry-only with a thin pantry falls back to the full menu rather than an empty plate.
  const foods = stock.length >= 4
    ? stock.map((f) => ({ id: f.id, name: f.name, serv: f.serv, cal: Math.round(f.cal), p: f.p, c: f.c, f: f.f }))
    : menuFoods(ctx.recent, ctx.favorites, ctx.kitchen, ctx.find);
  const r = await call<{ meals: { mealId: string; picks: AiPick[] }[] }>(uid, {
    task: 'fill',
    meals: open.map((m) => ({ id: m.id, label: m.label, time: m.time, kind: m.kind, target: left(m) })),
    foods,
    recipes: from === 'pantry' ? [] : menuRecipes(ctx.kitchen, ctx.find),
    pantry: pantryNames(ctx.kitchen),
    low: ctx.kitchen.pantry.filter((i) => i.status === 'low').map((i) => i.name),
    from,
    keep: opts.keep ?? [],
    notes: opts.notes ?? '',
  });
  if (!r.ok) return r;
  const out: Record<string, Sized[]> = {};
  for (const m of r.data.meals ?? []) {
    const meal = open.find((x) => x.id === m.mealId);
    if (meal) out[meal.id] = sizeMeal(left(meal), m.picks, ctx.find, ctx.kitchen.recipes);
  }
  return { ok: true, data: out };
}

// ── Plan the week ────────────────────────────────────────────────────────────
export type WeekDay = {
  date: string;
  meals: { id: string; label: string; time: string; target: Totals; kind?: MealKind }[];
  /** "Saturday: training at 11:00a, bigger day" — what makes this day different, for the model. */
  note?: string;
};
/** The Plan-week screen's choices. Optional; the function may ignore the new ones. */
export type WeekOptions = {
  /** Cooking style: 'prep' (prep one day, eat all week), 'daily' (cook each day), 'mix'. */
  cooking?: 'prep' | 'daily' | 'mix';
  /** 'same' (same meals, less thinking), 'mix' (mix it up), 'new' (a new recipe once). */
  variety?: 'same' | 'mix' | 'new';
};
export async function planDays(
  uid: string,
  days: WeekDay[],
  style: 'meal prep' | 'quick' | 'variety',
  notes: string,
  ctx: Ctx,
  opts: WeekOptions = {},
): Promise<AiResult<Record<string, Record<string, Sized[]>>>> {
  const dayNotes: Record<string, string> = {};
  for (const d of days) if (d.note) dayNotes[d.date] = d.note;
  const r = await call<{ days: { date: string; meals: { mealId: string; picks: AiPick[] }[] }[] }>(uid, {
    task: 'week',
    days: days.map((d) => ({ date: d.date, meals: d.meals.map((m) => ({ ...m, target: { cal: Math.round(m.target.cal), p: Math.round(m.target.p), c: Math.round(m.target.c), f: Math.round(m.target.f) } })) })),
    style,
    notes,
    cooking: opts.cooking ?? (style === 'meal prep' ? 'prep' : style === 'quick' ? 'daily' : 'mix'),
    variety: opts.variety ?? (style === 'variety' ? 'mix' : 'same'),
    dayNotes,
    foods: menuFoods(ctx.recent, ctx.favorites, ctx.kitchen, ctx.find),
    recipes: menuRecipes(ctx.kitchen, ctx.find),
    pantry: pantryNames(ctx.kitchen),
  });
  if (!r.ok) return r;
  const out: Record<string, Record<string, Sized[]>> = {};
  for (const d of r.data.days ?? []) {
    const day = days.find((x) => x.date === d.date);
    if (!day) continue;
    out[day.date] = {};
    for (const m of d.meals) {
      const meal = day.meals.find((x) => x.id === m.mealId);
      if (meal) out[day.date][meal.id] = sizeMeal(meal.target, m.picks, ctx.find, ctx.kitchen.recipes);
    }
  }
  return { ok: true, data: out };
}

/** Strip the looked-up objects for storage. */
export const toPlanned = (xs: Sized[]): PlannedEntry[] =>
  xs.map((x) => (x.recipeId ? { recipeId: x.recipeId, servings: x.servings } : { foodId: x.foodId!, servings: x.servings }));

/** Back from storage: look things up again (a deleted recipe or food drops out). */
export function fromPlanned(xs: PlannedEntry[], find: (id: string) => Food | undefined, recipes: Recipe[]): Sized[] {
  return xs.flatMap((x): Sized[] => {
    if (x.recipeId) {
      const r = recipes.find((y) => y.id === x.recipeId);
      if (!r) return [];
      const t = recipeTotals(r, find).perServing;
      return [{ ...x, recipe: r, t: { cal: t.cal * x.servings, p: t.p * x.servings, c: t.c * x.servings, f: t.f * x.servings } }];
    }
    const f = x.foodId ? find(x.foodId) : undefined;
    return f ? [{ ...x, food: f, t: totalsOf(f, x.servings) }] : [];
  });
}

/** Log sized entries into a meal: foods as-is, recipes as their ingredients, scaled. */
export function logSized(xs: Sized[], mealId: string, addFood: (f: Food, meal: string, servings: number) => void, find: (id: string) => Food | undefined) {
  for (const x of xs) {
    if (x.food) addFood(x.food, mealId, x.servings);
    else if (x.recipe) {
      for (const ing of x.recipe.ingredients) {
        const f = find(ing.foodId);
        if (f) addFood(f, mealId, (ing.amount / Math.max(1, x.recipe.servings)) * x.servings);
      }
    }
  }
}

export const sizedLabel = (x: Sized) => x.recipe?.name ?? x.food?.name.replace(/\s*\(.*?\)/g, '') ?? '';
