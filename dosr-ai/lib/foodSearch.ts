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
//
// Food search v2 (12-07): searchFoods() and lookupBarcode() ask the food-search function's v2 first:
// USDA (whole foods AND Branded) + Open Food Facts, merged and ranked brand-first on the server,
// with each source's health, so the sheet can say which one is down instead of showing nothing.
// When v2 isn't there (signed out, not deployed yet, a blip) they fall back to the v1 routes below,
// which are what every build before did.
import { FOOD_DB, type Food, type Portion } from './foods';
import { nutFromFdcSearch, nutFromOff } from './foodNutrients';
import { supabase } from './supabase';

const OFF = 'https://world.openfoodfacts.org';
const FDC = 'https://api.nal.usda.gov/fdc/v1';
const r1 = (v: unknown) => Math.round((Number(v) || 0) * 10) / 10;

/** Where a food's numbers come from, for the UI's source line. */
export function foodSourceLabel(f: Food): string {
  if (f.source === 'usda') return f.branded ? `${f.brand} (USDA)` : 'generic (USDA)';
  if (f.source === 'off' || f.id.startsWith('off_')) return 'Open Food Facts';
  return f.brand;
}

// ── Open Food Facts ──────────────────────────────────────────────────────────
// Open Food Facts gives nutrients per 100 g, so `serv` is always 100g. The
// old search used the package's serving_size here ("30 g") with per-100 g
// numbers, which made one serving 30 g carrying 100 g of calories.
// The package's own serving ("1 bar (40 g)", serving_quantity 40) becomes the food's natural
// portion, so a scan defaults to one bar, not 100 g (C3 #10). The numbers stay per 100 g.
function servingLabel(size: unknown): string {
  const base = String(size || '').replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  if (!base || base.length > 24 || /^\d+(?:[.,]\d+)?\s*(g|gr|ml|oz|fl oz)?$/i.test(base)) return '1 serving';
  return /^\d/.test(base) ? base : `1 ${base}`;
}
function toPortion(p: any): Portion | undefined {
  const grams = Number(p.serving_quantity);
  return grams > 0 && grams <= 1000 ? { label: servingLabel(p.serving_size), grams } : undefined;
}

function toFood(p: any, code: string, cat: string): Food {
  const n = p.nutriments || {};
  const portion = toPortion(p);
  // Full nutrients per 100 g = per serving of this row (serv '100g'); absent keys stay absent.
  const nut = nutFromOff(n);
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
    ...(portion ? { portion } : {}),
    ...(nut ? { nut } : {}),
  };
}

/** Name search. Drops products with no name or calories, and ones the bundled list already has. */
export async function searchFoodDatabase(q: string): Promise<Food[]> {
  // Cached per query for the session: OFF allows about 10 name searches a minute per IP (C3 #12).
  const key = q.trim().toLowerCase();
  const hit = offCache.get(key);
  if (hit) return hit;
  const data = await offJson(
    `${OFF}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=25&fields=code,product_name,brands,nutriments,serving_quantity,serving_size`,
  );
  const out = (data.products || [])
    .map((p: any) => toFood(p, p.code, 'search'))
    .filter((f: Food) => f.name && f.cal > 0)
    .filter((f: Food) => !FOOD_DB.some((b) => b.name.toLowerCase() === f.name.toLowerCase()));
  if (offCache.size >= 50) offCache.delete(offCache.keys().next().value!);
  offCache.set(key, out);
  return out;
}
const offCache = new Map<string, Food[]>();

/** An Open Food Facts call that can't hang: 8 s timeout, and an error page throws as an error, not a JSON parse failure. */
async function offJson(url: string, notFoundOk = false): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8_000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (notFoundOk && res.status === 404) return {}; // an unknown barcode, not a failure
    if (!res.ok) throw new Error(`Open Food Facts failed (${res.status})`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** Barcode lookup. null = not in the database; throws when the network fails. */
export async function lookupBarcodeFood(code: string): Promise<Food | null> {
  const data = await offJson(`${OFF}/api/v0/product/${encodeURIComponent(code)}.json`, true);
  if (data.status !== 1 || !data.product) return null;
  return toFood(data.product, code, 'scanned');
}

/** 8–14 digits, as printed under a UPC/EAN. */
export const isBarcode = (code: string) => code.length >= 8 && code.length <= 14;

// ── USDA FoodData Central ────────────────────────────────────────────────────
// FDC nutrient numbers: 208 Energy kcal · 203 Protein · 205 Carbohydrate by
// difference · 204 Total lipid · 291 Fiber. Search results carry them per 100 g.
// Everything else (sodium, sugars, vitamins…) maps in lib/foodNutrients.ts.
const NUTRIENT: Record<string, keyof Pick<Food, 'cal' | 'p' | 'c' | 'f' | 'fib'>> = {
  '208': 'cal', '203': 'p', '205': 'c', '204': 'f', '291': 'fib',
};
const ENERGY_FALLBACK = ['957', '958', '268'];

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
  const energy: Record<string, number> = {};
  for (const fn of r.foodNutrients || []) {
    const num = String(fn.nutrientNumber);
    if (typeof fn.value !== 'number') continue;
    if (ENERGY_FALLBACK.includes(num) && energy[num] === undefined) energy[num] = fn.value;
    const k = NUTRIENT[num];
    if (k && n[k] === undefined) n[k] = fn.value;
  }
  // Foundation Foods mostly report energy as Atwater kcal (957 general, 958 specific), not 208,
  // so without these most Foundation rows were dropped (C3 #11). 268 is kJ.
  const cal = n.cal ?? energy['957'] ?? energy['958'] ?? (energy['268'] !== undefined ? energy['268'] / 4.184 : undefined);
  if (cal === undefined) return null;
  // Full nutrients, per 100 g = per serving of the row. An older food-search deploy only kept the
  // macro numbers, so its rows simply have none (absent, never 0) until it's redeployed.
  const nut = nutFromFdcSearch(r.foodNutrients);
  if (r.dataType === 'Branded') return brandedFood(r, fdcId, cal, n, nut);
  return {
    id: `usda_${fdcId}`,
    name: cleanUsdaName(String(r.description || '')),
    brand: 'Generic',
    serv: '100g',
    cal: Math.round(cal),
    p: r1(n.p),
    c: r1(n.c),
    f: r1(n.f),
    fib: r1(n.fib),
    cat: guessCat(String(r.foodCategory || '')),
    fdcId,
    source: 'usda',
    ...(nut ? { nut } : {}),
  };
}

// A USDA Branded row (v2 only): the label's own numbers, per 100 g like every search row, plus the
// package's serving as the natural portion. Names come in capitals ("HIGH PROTEIN SHAKE, CHOCOLATE").
function sentence(s: string) {
  const t = s.trim().toLowerCase().replace(/\s+/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}
function titleBrand(s: string) {
  const t = s.trim();
  // "PREMIER PROTEIN" → "Premier Protein"; a brand already in mixed case stays as written.
  return t === t.toUpperCase() ? t.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : t;
}
function brandedFood(r: any, fdcId: number, cal: number, n: Record<string, number>, nut: Food['nut']): Food {
  const unit = String(r.servingSizeUnit || '').toLowerCase();
  const grams = Number(r.servingSize);
  const inGrams = unit === 'g' || unit === 'grm' || unit === 'ml' || unit === 'mlt';
  const label = String(r.householdServingFullText || '').trim();
  const portion = inGrams && grams > 0 && grams <= 1000 ? { label: label && label.length <= 24 ? (/^\d/.test(label) ? label : `1 ${label}`) : '1 serving', grams } : undefined;
  return {
    id: `usda_${fdcId}`,
    name: sentence(String(r.description || '')),
    brand: titleBrand(String(r.brandName || r.brandOwner || 'Packaged')),
    serv: '100g',
    cal: Math.round(cal),
    p: r1(n.p),
    c: r1(n.c),
    f: r1(n.f),
    fib: r1(n.fib),
    cat: 'search',
    fdcId,
    source: 'usda',
    branded: true,
    ...(portion ? { portion } : {}),
    ...(nut ? { nut } : {}),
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
 * before. That includes the server's per-user 'limit': a heavy searcher spends their
 * own IP's DEMO_KEY budget instead of the shared key, and never sees a dead search.
 */
export async function searchUsda(q: string): Promise<Food[]> {
  const rows = (await viaServer(q)) ?? (await viaDemoKey(q));
  // Only rows whose calories ARE USDA's stand in for the search result; a hand-entered row that
  // just borrows USDA nutrients (nutFrom) doesn't hide USDA's own numbers.
  const pinned = new Set(FOOD_DB.filter((f) => f.source === 'usda').map((f) => f.fdcId).filter(Boolean));
  return rows
    .map(toUsdaFood)
    .filter((f: Food | null): f is Food => !!f && f.cal > 0 && !pinned.has(f.fdcId));
}

/** Raw USDA rows from the edge function, or null = use the DEMO_KEY fallback. */
async function viaServer(q: string): Promise<any[] | null> {
  try {
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) return null; // the function only serves signed-in users
    const { data, error } = await supabase.functions.invoke('food-search', { body: { query: q }, timeout: 8_000 });
    if (error) return null; // not deployed yet (404) or a network blip
    if (!Array.isArray(data?.foods)) return null; // 'limit' / 'off' / 'upstream' / 'auth'
    return data.foods;
  } catch {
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

// ── Food search v2 ───────────────────────────────────────────────────────────
export type FoodSourceId = 'usda' | 'off';
/** down = sources that didn't answer; blocked = USDA is over its hourly key limit (retrying won't help yet). */
export type FoodSearchResult = { foods: Food[]; down: FoodSourceId[]; blocked: boolean };

type V2 = { v: 2; results?: any[]; result?: any; sources?: Record<string, string> };

/** The function's v2 answer, the v1 rows an older deploy sends back, or null (use the phone's own routes). */
async function askServer(body: Record<string, unknown>): Promise<V2 | { v1: any[] } | null> {
  try {
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) return null;
    const { data, error } = await supabase.functions.invoke('food-search', { body: { v: 2, ...body }, timeout: 12_000 });
    if (error) return null;
    if (data?.v === 2) return data as V2;
    if (Array.isArray(data?.foods)) return { v1: data.foods }; // v2 not deployed yet: still a USDA answer
    return null; // 'limit' / 'off' / 'auth' / 'bad_query'
  } catch {
    return null;
  }
}

function fromItem(i: any): Food | null {
  if (!i?.row) return null;
  if (i.source === 'usda') return toUsdaFood(i.row);
  if (i.source === 'off') return toFood(i.row, String(i.row.code || i.code || ''), 'search');
  return null;
}

const down = (sources: Record<string, string> | undefined): FoodSourceId[] =>
  (['usda', 'off'] as const).filter((k) => sources?.[k] && sources[k] !== 'ok');

/**
 * Name search for the food sheet: one ranked list across USDA and Open Food Facts, plus which
 * sources didn't answer. Throws only when nothing answered at all (the sheet shows "offline").
 *
 * A plate typed as one line ("two eggs on toast") asks for each food too, so the toast row shows
 * up next to the eggs instead of a list of eggs only (run-through 12-07): each food's best rows
 * take turns at the top. A dish ("mac and cheese", "fish and chips"), whose whole line already
 * finds rows naming every food, keeps that list as it was.
 */
export async function searchFoods(q: string, fresh = false): Promise<FoodSearchResult> {
  const parts = searchParts(q);
  if (!parts.length) return searchOne(q, fresh);
  const runs = await Promise.allSettled([q, ...parts].map((x) => searchOne(x, fresh)));
  const ok = runs.map((r) => (r.status === 'fulfilled' ? r.value : null));
  if (ok.every((r) => !r)) throw new Error('Food search failed');
  const [whole, ...each] = ok;
  const partWords = parts.map((x) => clean(x).split(' ').filter((w) => w.length > 2 && !BRAND_STOP.has(w)));
  const hay = (f: Food) => ` ${clean(`${f.name} ${f.brand}`)}`;
  const dish = (f: Food) => partWords.every((ws) => ws.every((w) => hay(f).includes(` ${w.replace(/s$/, '')}`)));
  if (whole && whole.foods.filter(dish).length >= 3) return whole;
  // A plate: rows naming every food first, then each food's best rows take turns, then the rest.
  const turns: Food[] = [];
  for (let i = 0; i < 25; i++) for (const r of each) if (r?.foods[i]) turns.push(r.foods[i]);
  const seen = new Set<string>();
  const once = (f: Food) => {
    const keys = [f.id, `${clean(f.brand)}|${clean(f.name)}`];
    if (keys.some((k) => seen.has(k))) return false;
    keys.forEach((k) => seen.add(k));
    return true;
  };
  const foods = [...(whole?.foods ?? []).filter(dish), ...turns, ...(whole?.foods ?? [])].filter(once);
  // The rows on screen are the parts': a part that didn't answer at all means that food may be
  // missing, so both sources count as down for it (never a silent gap).
  const gone = new Set<FoodSourceId>(each.flatMap((r) => (r ? r.down : (['usda', 'off'] as const))));
  return { foods, down: [...gone], blocked: each.some((r) => !!r?.blocked) };
}

/** Lowercase, apostrophes dropped (jerry's = jerrys), punctuation to spaces. */
const clean = (s: string) =>
  s
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9% ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// "two eggs on toast" → ["eggs", "toast"]; "fairlife 2% milk" → [] (one food). Joins are
// and / on / with / & / + / commas; the counts and measures in front of each food drop, since a
// search row is per 100 g or per serving either way (the size card sets the amount).
const JOINS = /\s*(?:,|\+|&|\band\b|\bon\b|\bwith\b|\bw\/)\s*/i;
const COUNT = /^(?:(?:a|an|one|two|three|four|five|six|half|some|a couple of|couple of|\d+(?:[.,]\d+)?)\s+)?(?:(?:slices?|pieces?|cups?|scoops?|tbsp|tsp|oz|g|grams?|large|medium|small)\s+)?(?:of\s+)?/i;
export function searchParts(q: string): string[] {
  const parts = q
    .split(JOINS)
    .map((x) => x.trim().replace(COUNT, '').trim())
    // 3+ letters: "two eggs on to", mid-typing, is still one food.
    .filter((x) => x.replace(/[^a-z]/gi, '').length >= 3);
  const uniq = [...new Set(parts.map((x) => x.toLowerCase()))];
  return uniq.length >= 2 ? uniq.slice(0, 3) : [];
}

const BRAND_STOP = new Set(['the', 'and', 'with', 'for']);
/**
 * Whole foods (USDA generic rows) and everything else, in one list: whole foods first, unless the
 * query names a brand. A brand word is in the top packaged row's brand and in no whole food's
 * name: "fairlife" (Fairlife on top) but not "chicken" in "Chicken of the Sea" for "chicken breast".
 * The old check also wanted the word missing from the product's own name, and Open Food Facts names
 * carry the brand ("Fairlife 2% Chocolate Milk"), so Fairlife sank under 8 plain milks (12-07).
 */
function wholeFirst(packaged: Food[], whole: Food[], q: string): Food[] {
  const top = packaged[0];
  const names = whole.map((f) => f.name.toLowerCase()).join(' ');
  const words = q.toLowerCase().split(/\s+/).filter((w) => w.length > 2 && !BRAND_STOP.has(w));
  const brandNamed = !!top && words.some((w) => top.brand.toLowerCase().includes(w) && !names.includes(w));
  return brandNamed ? [...packaged, ...whole] : [...whole, ...packaged];
}

/**
 * Meat and fish people log cooked: a plain cooked row moves above the raw ones (they swap places
 * among the whole-food rows only), unless the search says raw. "chicken breast" opened on raw
 * breast at 120 cal per 100 g (12-07).
 */
const MEAT = /^(chicken|beef|pork|turkey|lamb|veal|steak|ground|salmon|tuna|cod|tilapia|shrimp|fish|duck|bison|ham|sirloin)/i;
function cookedFirst(foods: Food[], q: string): Food[] {
  if (/\braw\b/i.test(q)) return foods;
  const slots = foods.map((f, i) => (f.source === 'usda' && !f.branded && MEAT.test(f.name) ? i : -1)).filter((i) => i >= 0);
  const meat = slots.map((i) => foods[i]);
  const sorted = [...meat.filter((f) => !/\braw\b/i.test(f.name)), ...meat.filter((f) => /\braw\b/i.test(f.name))];
  const out = [...foods];
  slots.forEach((slot, n) => (out[slot] = sorted[n]));
  return out;
}

async function searchOne(q: string, fresh: boolean): Promise<FoodSearchResult> {
  const pinnedIds = new Set(FOOD_DB.filter((f) => f.source === 'usda').map((f) => f.fdcId).filter(Boolean));
  const pinnedNames = new Set(FOOD_DB.map((f) => f.name.toLowerCase()));
  // A bundled row with the same name wins over a generic one; a brand's product always shows.
  const keep = (f: Food | null): f is Food =>
    !!f && f.cal > 0 && !(f.fdcId && pinnedIds.has(f.fdcId)) && (f.branded || !pinnedNames.has(f.name.toLowerCase()));
  const demoWhole = async () => (await viaDemoKey(q)).map(toUsdaFood);
  const srv = await askServer({ query: q, ...(fresh ? { fresh: true } : {}) });
  if (srv && 'v' in srv) {
    const foods = (srv.results ?? []).map(fromItem).filter(keep);
    let gone = down(srv.sources);
    const blocked = srv.sources?.usda === 'blocked';
    // USDA didn't answer the server: the phone's own DEMO_KEY route still has the whole foods,
    // as every build before v2 did. A query that names a brand keeps its brand rows on top.
    // Only when no whole food came back: a USDA 'busy' can mean just the Branded call failed.
    if (gone.includes('usda') && !foods.some((f) => f.source === 'usda' && !f.branded)) {
      try {
        const have = new Set(foods.map((f) => f.id));
        const whole = (await demoWhole()).filter(keep).filter((f) => !have.has(f.id)).slice(0, 8);
        if (whole.length) {
          gone = gone.filter((s) => s !== 'usda');
          return { foods: cookedFirst(wholeFirst(foods, whole, q), q), down: gone, blocked: false };
        }
      } catch {
        // DEMO_KEY is limited too: say so below.
      }
    }
    return { foods: cookedFirst(foods, q), down: gone, blocked: blocked && gone.includes('usda') };
  }
  // The phone's own routes: USDA whole foods (v1 rows already in hand, or DEMO_KEY straight away:
  // the function just said no, so asking it again would only cost another call) + Open Food Facts.
  const usda = srv && 'v1' in srv ? Promise.resolve(srv.v1.map(toUsdaFood)) : demoWhole();
  const [u, o] = await Promise.allSettled([usda, searchFoodDatabase(q)]);
  if (u.status === 'rejected' && o.status === 'rejected') throw new Error('Food search failed');
  const whole = (u.status === 'fulfilled' ? u.value : []).filter(keep);
  const packaged = (o.status === 'fulfilled' ? o.value : []).filter(keep);
  return {
    foods: cookedFirst(wholeFirst(packaged, whole, q), q),
    down: [...(u.status === 'rejected' ? ['usda' as const] : []), ...(o.status === 'rejected' ? ['off' as const] : [])],
    blocked: false,
  };
}

/** Barcodes compare without leading zeros: USDA pads to 14 digits, scanners read 12 or 13. */
export const barcodeKey = (code: string) => code.replace(/\D/g, '').replace(/^0+/, '');

/** A food the user already has for this barcode: one they added from the label, or an earlier scan. */
export function ownFoodForBarcode(foods: Food[], code: string): Food | null {
  const key = barcodeKey(code);
  if (!key) return null;
  return foods.find((f) => f.id === `bc_${key}` || (f.id.startsWith('off_') && barcodeKey(f.id.slice(4)) === key)) ?? null;
}

/**
 * Barcode lookup: the server asks Open Food Facts, then USDA by UPC. `down` = a source didn't
 * answer, so "not found" may only mean "not found yet". Throws when nothing could be asked.
 */
export async function lookupBarcode(code: string): Promise<{ food: Food | null; down: boolean }> {
  const srv = await askServer({ barcode: code });
  if (srv && 'v' in srv) {
    const food = srv.result ? fromItem(srv.result) : null;
    if (food && srv.result?.source === 'off') food.cat = 'scanned';
    return { food, down: !food && down(srv.sources).length > 0 };
  }
  return { food: await lookupBarcodeFood(code), down: false };
}
