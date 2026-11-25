// Live food search, two sources:
//   · Open Food Facts — millions of openly-licensed (ODbL) packaged products, free,
//     no key. Name search and barcode lookup.
//   · USDA FoodData Central — whole foods (SR Legacy + Foundation Foods), the same
//     reference the bundled FOOD_DB generics are pinned to (lib/usdaFoods.ts).
//     Searched through the food-search edge function, which holds the real key on
//     the server (a key in the bundle is public). Signed-out users, or a server
//     that isn't deployed yet, fall back to USDA's public DEMO_KEY (~30/hour per IP).
// Used by the Plate's food panel (components/nutrition/FoodSheet.tsx). A picked result isn't in FOOD_DB, so
// the caller persists it as a custom food on save (useNutrition → addFood does).
import { FOOD_DB, type Food } from './foods';
import { supabase } from './supabase';

const OFF = 'https://world.openfoodfacts.org';
const FDC = 'https://api.nal.usda.gov/fdc/v1';
const r1 = (v: unknown) => Math.round((Number(v) || 0) * 10) / 10;

/** Where a food's numbers come from, for the UI's source line. */
export function foodSourceLabel(f: Food): string {
  if (f.source === 'usda') return 'generic (USDA)';
  if (f.source === 'off' || f.id.startsWith('off_')) return 'Open Food Facts';
  return f.brand;
}

// ── Open Food Facts ──────────────────────────────────────────────────────────
// Open Food Facts gives nutrients per 100 g, so `serv` is always 100g. The
// old search used the package's serving_size here ("30 g") with per-100 g
// numbers, which made one serving 30 g carrying 100 g of calories.
function toFood(p: any, code: string, cat: string): Food {
  const n = p.nutriments || {};
  const cal = n['energy-kcal_100g'] ?? n['energy-kcal'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : 0);
  return {
    id: `off_${code}`,
    name: (p.product_name || p.generic_name || `Product ${code}`).trim(),
    brand: (p.brands || 'Generic').split(',')[0].trim(),
    serv: '100g',
    cal: Math.round(Number(cal) || 0),
    p: r1(n['proteins_100g']),
    c: r1(n['carbohydrates_100g']),
    f: r1(n['fat_100g']),
    fib: r1(n['fiber_100g']),
    cat,
    source: 'off',
  };
}

/** Name search. Drops products with no name or calories, and ones the bundled list already has. */
export async function searchFoodDatabase(q: string): Promise<Food[]> {
  const res = await fetch(
    `${OFF}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=25&fields=code,product_name,brands,nutriments`,
  );
  const data = await res.json();
  return (data.products || [])
    .map((p: any) => toFood(p, p.code, 'search'))
    .filter((f: Food) => f.name && f.cal > 0)
    .filter((f: Food) => !FOOD_DB.some((b) => b.name.toLowerCase() === f.name.toLowerCase()));
}

/** Barcode lookup. null = not in the database; throws when the network fails. */
export async function lookupBarcodeFood(code: string): Promise<Food | null> {
  const res = await fetch(`${OFF}/api/v0/product/${encodeURIComponent(code)}.json`);
  const data = await res.json();
  if (data.status !== 1 || !data.product) return null;
  return toFood(data.product, code, 'scanned');
}

/** 8–14 digits, as printed under a UPC/EAN. */
export const isBarcode = (code: string) => code.length >= 8 && code.length <= 14;

// ── USDA FoodData Central ────────────────────────────────────────────────────
// FDC nutrient numbers: 208 Energy kcal · 203 Protein · 205 Carbohydrate by
// difference · 204 Total lipid · 291 Fiber. Search results carry them per 100 g.
const NUTRIENT: Record<string, keyof Pick<Food, 'cal' | 'p' | 'c' | 'f' | 'fib'>> = {
  '208': 'cal', '203': 'p', '205': 'c', '204': 'f', '291': 'fib',
};

// FDC food categories → FOOD_DB cat. Anything unlisted lands on 'produce' for
// plant foods and 'protein' otherwise, by the words in the category name.
function guessCat(category: string): string {
  const c = category.toLowerCase();
  if (/poultry|beef|pork|lamb|sausage|luncheon|finfish|shellfish|egg/.test(c)) return 'protein';
  if (/legume/.test(c)) return 'carb';
  if (/dairy/.test(c)) return 'dairy';
  if (/fats|oils|nut|seed/.test(c)) return 'fat';
  if (/cereal|grain|pasta|baked/.test(c)) return 'carb';
  if (/fruit|vegetable/.test(c)) return 'produce';
  if (/beverage/.test(c)) return 'drink';
  if (/snack|sweet|spice/.test(c)) return 'snack';
  if (/fast|restaurant|meal|soup|sauce/.test(c)) return 'restaurant';
  return 'produce';
}

// "Chicken, broilers or fryers, breast, meat only, cooked, roasted" →
// "Chicken breast, cooked, roasted": the food noun joins its cut, then the
// preparation words; grades, trims and "mature seeds" style qualifiers drop.
const NOISE = /^(broilers or fryers|all classes|retail parts|domesticated|domestic|mixed species|mature seeds|raw, fresh|fresh|regular|enriched|unenriched|commercially prepared|ready-to-serve|all commercial varieties|year round average|includes .*|separable .*|trimmed to .*|boneless|bone-in|choice|select|all grades|prepared .*|with added .*|without salt|with salt|drained solids.*|solids and liquids|\(.*\)|.*lean meat.*|.*% fat.*|.*nlea.*|usda.*)$/i;
export function cleanUsdaName(desc: string): string {
  const parts = desc
    .split(',')
    .map((s) => s.replace(/\(.*?\)/g, '').trim())
    .filter((s) => s && !NOISE.test(s));
  const head = parts[0] ?? desc;
  const cut = parts[1] && !/cooked|raw|canned|frozen|dried|smoked|roasted|boiled|grilled|baked|fried|steamed/i.test(parts[1]) ? parts[1] : '';
  const prep = parts.slice(cut ? 2 : 1).slice(0, 2);
  const name = [cut ? `${head} ${cut}` : head, ...prep].join(', ').toLowerCase();
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function toUsdaFood(r: any): Food | null {
  const fdcId = Number(r.fdcId);
  if (!fdcId) return null;
  const n: Record<string, number> = {};
  for (const fn of r.foodNutrients || []) {
    const k = NUTRIENT[String(fn.nutrientNumber)];
    if (k && n[k] === undefined && typeof fn.value === 'number') n[k] = fn.value;
  }
  if (n.cal === undefined) return null;
  return {
    id: `usda_${fdcId}`,
    name: cleanUsdaName(String(r.description || '')),
    brand: 'Generic',
    serv: '100g',
    cal: Math.round(n.cal),
    p: r1(n.p),
    c: r1(n.c),
    f: r1(n.f),
    fib: r1(n.fib),
    cat: guessCat(String(r.foodCategory || '')),
    fdcId,
    source: 'usda',
  };
}

/**
 * Whole-food search against USDA FoodData Central (SR Legacy + Foundation Foods).
 * Per-100 g rows, `id` usda_<fdcId>. Results already pinned in FOOD_DB are dropped so
 * the bundled row wins. Throws when no route answers (the caller shows the error state).
 *
 * Route: the food-search edge function first (server-held key, shared cache). When it
 * can't serve this user (signed out, not deployed yet, switched off, USDA down) the
 * phone asks USDA directly with the public DEMO_KEY, which is what every build did
 * before. A per-user 'limit' does NOT fall back: that's the server saying slow down.
 */
export async function searchUsda(q: string): Promise<Food[]> {
  const rows = (await viaServer(q)) ?? (await viaDemoKey(q));
  const pinned = new Set(FOOD_DB.map((f) => f.fdcId).filter(Boolean));
  return rows
    .map(toUsdaFood)
    .filter((f: Food | null): f is Food => !!f && f.cal > 0 && !pinned.has(f.fdcId));
}

class SearchLimit extends Error {}

/** Raw USDA rows from the edge function, or null = use the DEMO_KEY fallback. */
async function viaServer(q: string): Promise<any[] | null> {
  try {
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) return null; // the function only serves signed-in users
    const { data, error } = await supabase.functions.invoke('food-search', { body: { query: q }, timeout: 12_000 });
    if (error) return null; // not deployed yet (404) or a network blip
    if (data?.reason === 'limit') throw new SearchLimit('USDA search: too many searches');
    if (!Array.isArray(data?.foods)) return null; // 'off' / 'upstream' / 'auth'
    return data.foods;
  } catch (e) {
    if (e instanceof SearchLimit) throw e;
    return null;
  }
}

async function viaDemoKey(q: string): Promise<any[]> {
  const res = await fetch(`${FDC}/foods/search?api_key=DEMO_KEY`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: q, dataType: ['SR Legacy', 'Foundation'], pageSize: 15 }),
  });
  if (!res.ok) throw new Error(`USDA search failed (${res.status})`);
  const data = await res.json();
  return data.foods || [];
}
