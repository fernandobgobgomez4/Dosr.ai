// PUSH (11-14): only changed rows are uploaded and only removed ids deleted (lib/syncRows.ts,
// migration 0032). Older notes below that say "replace-all" describe the previous model.
// Nutrition sync — the Food screen's data mirrored to Supabase. Local-first:
// AppDataContext stays the primary store; these mirror it to/from the cloud.
//
//   nutritionLogs        ↔ `nutrition_logs`        (row per food-log entry)
//   nutritionCustomFoods ↔ `nutrition_custom_foods`(row per custom food)
//   goals + water + favorites ↔ `nutrition_prefs`  (ONE jsonb doc per user)
//   Nutrition v2 plan + water ↔ `nutrition_prefs.plan_v2` / `.water_v2` (0026)
//   Pantry + recipes + grocery ↔ `nutrition_prefs.kitchen_v2` (0027)
//
// Logs + custom foods: replace-all push, merge by local id on pull. Prefs are
// small config/state, so they share a single upserted row; on pull favorites
// are unioned (set-like) while goals/water take the cloud value. Each pull
// returns null on a genuine error so the caller SKIPS pushing (never wipes).
import { supabase } from './supabase';
import { pushChanged } from './syncRows';
import type { FoodLog, Food, Goals } from './foods';
import type { NutritionPlan } from './nutritionPlan';
import type { WaterDay, WaterHistory, WaterPlan } from './water';
import type { Kitchen } from './kitchen';
import { reviveNut } from './foodNutrients';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const opt = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
const numOr0 = (v: unknown): number => (typeof v === 'number' ? v : Number(v) || 0);

// ── Full nutrients (migration 0036) ──────────────────────────────────────────
// nutrition_logs.nutrients and nutrition_custom_foods.nutrients / fdc_id / source. Until 0036 runs
// those columns don't exist and an upsert naming them would fail the WHOLE push, so the push only
// sends them once the column is known to be there: a pull's rows show it (select * carries every
// column), else one tiny probe per session. Unknown (offline) = send without them this time.
// Pulls never need it: a missing column is just an absent field. Old app versions never name these
// columns, so their upserts leave them as they are.
type NutTable = 'nutrition_logs' | 'nutrition_custom_foods';
const nutCols: Partial<Record<NutTable, boolean>> = {};
function noteNutCols(table: NutTable, rows: Record<string, unknown>[]) {
  if (rows.length) nutCols[table] = 'nutrients' in rows[0];
}
/** true / false once known this session, undefined = not known yet. */
export const nutrientColumns = (table: NutTable): boolean | undefined => nutCols[table];
async function hasNutCols(table: NutTable): Promise<boolean> {
  if (nutCols[table] !== undefined) return nutCols[table]!;
  const { error } = await supabase.from(table).select('nutrients').limit(1);
  // 42703 = undefined column (Postgres); PGRST204 / 'nutrients' in the message = PostgREST's schema cache.
  if (!error) nutCols[table] = true;
  else if (error.code === '42703' || error.code === 'PGRST204' || /nutrients/i.test(error.message)) nutCols[table] = false;
  return nutCols[table] === true;
}

/** Fields a pull keeps from the phone when the cloud row lacks them (merge3 keepLocalFields). */
export const LOG_LOCAL_FIELDS: (keyof FoodLog)[] = ['nut'];
export const FOOD_LOCAL_FIELDS: (keyof Food)[] = ['nut', 'fdcId', 'source'];

// ── Food log ──────────────────────────────────────────────────────────────────
export async function pullNutritionLogs(userId: string): Promise<FoodLog[] | null> {
  const { data, error } = await supabase.from('nutrition_logs').select('*').eq('user_id', userId);
  if (error) {
    console.warn('[nutritionSync] logs pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  noteNutCols('nutrition_logs', rows);
  return rows.map((row, i) => {
    const nut = reviveNut(row.nutrients);
    return {
      id: str(row.local_id) || `log_${Date.now()}_${i}`,
      date: str(row.log_date),
      meal: str(row.meal),
      foodId: str(row.food_id),
      servings: numOr0(row.servings),
      ...(nut ? { nut } : {}),
    };
  });
}

// Uploads only what changed since `prev` (the last confirmed push): lib/syncRows.ts.
export async function pushNutritionLogs(userId: string, logs: FoodLog[], prev: FoodLog[] | null = null): Promise<boolean> {
  const withNut = await hasNutCols('nutrition_logs');
  const toRow = (l: FoodLog) => ({
    user_id: userId,
    local_id: l.id,
    log_date: l.date || null,
    meal: l.meal || null,
    food_id: l.foodId || null,
    servings: typeof l.servings === 'number' ? l.servings : null,
    ...(withNut ? { nutrients: l.nut ?? null } : {}),
  });
  const ok = await pushChanged('nutrition_logs', userId, logs.map(toRow), prev ? prev.map(toRow) : null, '[nutritionSync] logs');
  if (!ok) return false;
  return true;
}

// ── Custom foods ──────────────────────────────────────────────────────────────
export async function pullCustomFoods(userId: string): Promise<Food[] | null> {
  const { data, error } = await supabase
    .from('nutrition_custom_foods')
    .select('*')
    .eq('user_id', userId);
  if (error) {
    console.warn('[nutritionSync] foods pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  noteNutCols('nutrition_custom_foods', rows);
  return rows.map((row, i) => ({
    id: str(row.local_id) || `food_${Date.now()}_${i}`,
    name: str(row.name),
    brand: str(row.brand),
    serv: str(row.serv),
    cal: numOr0(row.cal),
    p: numOr0(row.p),
    c: numOr0(row.c),
    f: numOr0(row.f),
    fib: numOr0(row.fib),
    cat: str(row.cat),
    photo: opt(row.photo),
    ...foodExtras(row),
  }));
}

// 0036's columns on a custom food, only when present (a database without them, or an old row = absent).
function foodExtras(row: Record<string, unknown>): Pick<Food, 'nut' | 'fdcId' | 'source'> {
  const nut = reviveNut(row.nutrients);
  const fdcId = Number(row.fdc_id);
  const source = row.source === 'usda' || row.source === 'off' || row.source === 'custom' ? row.source : undefined;
  return { ...(nut ? { nut } : {}), ...(Number.isInteger(fdcId) && fdcId > 0 ? { fdcId } : {}), ...(source ? { source } : {}) };
}

// Uploads only what changed since `prev` (the last confirmed push): lib/syncRows.ts.
export async function pushCustomFoods(userId: string, foods: Food[], prev: Food[] | null = null): Promise<boolean> {
  const withNut = await hasNutCols('nutrition_custom_foods');
  const toRow = (food: Food) => ({
    user_id: userId,
    local_id: food.id,
    name: food.name || null,
    brand: food.brand || null,
    serv: food.serv || null,
    cal: typeof food.cal === 'number' ? food.cal : null,
    p: typeof food.p === 'number' ? food.p : null,
    c: typeof food.c === 'number' ? food.c : null,
    f: typeof food.f === 'number' ? food.f : null,
    fib: typeof food.fib === 'number' ? food.fib : null,
    cat: food.cat || null,
    photo: food.photo || null,
    ...(withNut ? { nutrients: food.nut ?? null, fdc_id: food.fdcId ?? null, source: food.source ?? null } : {}),
  });
  const ok = await pushChanged('nutrition_custom_foods', userId, foods.map(toRow), prev ? prev.map(toRow) : null, '[nutritionSync] foods');
  if (!ok) return false;
  return true;
}

// ── Prefs (goals + water + favorites; one jsonb doc per user) ────────────────
// `waterDate` is the LOCAL day-key (YYYY-MM-DD) the water count belongs to, so
// the counter can reset at the user's midnight instead of running forever. Null
// on rows written before migration 0022 — the client reads that as "not today"
// and starts from 0.
export type NutritionPrefs = {
  goals: Goals | null;
  water: number | null;
  waterDate: string | null;
  favorites: string[];
};

function reviveGoals(v: unknown): Goals | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  return {
    cal: numOr0(o.cal),
    p: numOr0(o.p),
    c: numOr0(o.c),
    f: numOr0(o.f),
    fib: numOr0(o.fib),
    water: numOr0(o.water),
  };
}

function reviveStringArray(v: unknown): string[] {
  return Array.isArray(v) ? (v.filter((x) => typeof x === 'string') as string[]) : [];
}

export async function pullNutritionPrefs(userId: string): Promise<NutritionPrefs | null> {
  const { data, error } = await supabase
    .from('nutrition_prefs')
    .select('goals, water, water_date, favorites')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    console.warn('[nutritionSync] prefs pull failed:', error.message);
    return null;
  }
  if (!data) return { goals: null, water: null, waterDate: null, favorites: [] }; // no row yet
  return {
    goals: reviveGoals(data.goals),
    water: typeof data.water === 'number' ? data.water : null,
    waterDate: typeof data.water_date === 'string' ? data.water_date : null,
    favorites: reviveStringArray(data.favorites),
  };
}

export async function pushNutritionPrefs(
  userId: string,
  prefs: { goals: Goals; water: number; waterDate: string; favorites: string[] },
): Promise<boolean> {
  const { error } = await supabase.from('nutrition_prefs').upsert({
    user_id: userId,
    goals: prefs.goals,
    water: typeof prefs.water === 'number' ? prefs.water : 0,
    // '' (never set locally) goes up as null so the column stays a real day-key.
    water_date: prefs.waterDate || null,
    favorites: Array.isArray(prefs.favorites) ? prefs.favorites : [],
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.warn('[nutritionSync] prefs push failed:', error.message);
    return false;
  }
  return true;
}

// ── Nutrition v2 (plan + water; two jsonb docs on the same prefs row) ────────
// Separate from the prefs push above so a database without migration 0026 only
// fails this pair: the pull errors, the caller never pushes, nothing else breaks.
export type WaterV2 = { plan: WaterPlan; day: WaterDay; history: WaterHistory };
export type NutritionV2 = { plan: NutritionPlan | null; water: WaterV2 | null };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function reviveWater(v: unknown): WaterV2 | null {
  if (!isObj(v) || !isObj(v.plan) || !isObj(v.day)) return null;
  const day = v.day;
  return {
    plan: v.plan as WaterPlan,
    day: { date: str(day.date), entries: Array.isArray(day.entries) ? (day.entries as WaterDay['entries']) : [] },
    history: isObj(v.history) ? (v.history as WaterHistory) : {},
  };
}

export async function pullNutritionV2(userId: string, signal?: AbortSignal): Promise<NutritionV2 | null> {
  let q = supabase.from('nutrition_prefs').select('plan_v2, water_v2').eq('user_id', userId);
  if (signal) q = q.abortSignal(signal); // the water push lane's timeout (lib/waterSync.ts)
  const { data, error } = await q.maybeSingle();
  if (error) {
    console.warn('[nutritionSync] v2 pull failed:', error.message);
    return null;
  }
  if (!data) return { plan: null, water: null };
  const plan = data.plan_v2 as unknown;
  return {
    plan: isObj(plan) && Array.isArray(plan.meals) ? (plan as NutritionPlan) : null,
    water: reviveWater(data.water_v2),
  };
}

export async function pushNutritionV2(
  userId: string,
  body: { plan: NutritionPlan; water: WaterV2 },
  signal?: AbortSignal,
): Promise<boolean> {
  const q = supabase.from('nutrition_prefs').upsert({
    user_id: userId,
    plan_v2: body.plan,
    water_v2: body.water,
    updated_at: new Date().toISOString(),
  });
  const { error } = await (signal ? q.abortSignal(signal) : q);
  if (error) {
    console.warn('[nutritionSync] v2 push failed:', error.message);
    return false;
  }
  return true;
}

// ── Kitchen (pantry + recipes + grocery; its own column, 0027) ───────────────
// Own pull/push for the same reason as v2: a database without 0027 only loses this.
export async function pullKitchen(userId: string): Promise<{ kitchen: Kitchen | null } | null> {
  const { data, error } = await supabase.from('nutrition_prefs').select('kitchen_v2').eq('user_id', userId).maybeSingle();
  if (error) {
    console.warn('[nutritionSync] kitchen pull failed:', error.message);
    return null;
  }
  const k = data?.kitchen_v2 as unknown;
  if (!isObj(k)) return { kitchen: null };
  const arr = <T,>(v: unknown) => (Array.isArray(v) ? (v as T[]) : []);
  const planned = isObj(k.planned) ? (k.planned as Kitchen['planned']) : {};
  return { kitchen: { pantry: arr(k.pantry), recipes: arr(k.recipes), grocery: arr(k.grocery), basket: arr(k.basket), planned } };
}

export async function pushKitchen(userId: string, kitchen: Kitchen): Promise<boolean> {
  const { error } = await supabase
    .from('nutrition_prefs')
    .upsert({ user_id: userId, kitchen_v2: kitchen, updated_at: new Date().toISOString() });
  if (error) {
    console.warn('[nutritionSync] kitchen push failed:', error.message);
    return false;
  }
  return true;
}
