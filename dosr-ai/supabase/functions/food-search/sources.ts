// Food search v2: the food sources, one plug-in each.
// -----------------------------------------------------------------------------
// A source = an id, a ranking weight (rank.ts tie-breaker), a timeout, a name search and an
// optional barcode lookup. index.ts runs every source in parallel and never lets one source's
// failure sink the others. Adding FatSecret later = one more object in SOURCES (its key in a
// secret), nothing else changes.
//
// Every call reports how it went: 'ok', 'busy' (down / slow / an error page) or 'blocked'
// (USDA's 1,000-an-hour key limit; index.ts stops asking until the hour is over).
import { barcodeKey, type Item, type SourceId } from './rank.ts';

export type Health = 'ok' | 'busy' | 'blocked';
export type SearchResult = { items: Item[]; health: Health };
export type BarcodeResult = { item: Item | null; health: Health };

export type Source = {
  id: SourceId;
  weight: number;
  timeoutMs: number;
  search(query: string): Promise<SearchResult>;
  barcode?(code: string): Promise<BarcodeResult>;
};

/** Hooks index.ts gives the sources (rate-limit watch). */
export type SourceEnv = {
  usdaKey: string;
  onUsdaHeaders(remaining: number | null): void;
};

const s200 = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');

// ── USDA FoodData Central ────────────────────────────────────────────────────
// Only what the app reads: kcal 208, protein 203, carbs 205, fat 204, fiber 291, the energy
// fallbacks 957/958 (Atwater kcal) and 268 (kJ), and (1.0.9) the full nutrients: every number in
// lib/foodNutrients.ts NUTRIENTS[k].num (lib/foodNutrients.check.ts fails when the two drift).
// Search results are per 100 g. Extra numbers are harmless to older apps: they map by number and
// skip the ones they don't know. Each entry stays { nutrientNumber, value } (the unit is fixed per
// number in FDC, so it isn't sent).
const MACROS = ['208', '957', '958', '268', '203', '205', '204', '291'];
const FULL = [
  '606', '605', '645', '646', '601', '307', '269', '269.3', '539', '306', '301', '303', '304', '305', '309', '312',
  '315', '317', '320', '401', '328', '323', '430', '404', '405', '406', '410', '415', '417', '418', '421', '262', '221',
];
const KEEP = new Set([...MACROS, ...FULL]);
export function slimUsda(r: any) {
  return {
    fdcId: r?.fdcId,
    description: s200(r?.description, 200),
    foodCategory: s200(r?.foodCategory ?? r?.brandedFoodCategory, 80),
    foodNutrients: Array.isArray(r?.foodNutrients)
      ? r.foodNutrients
          .filter((n: any) => KEEP.has(String(n?.nutrientNumber)))
          .map((n: any) => ({ nutrientNumber: String(n.nutrientNumber), value: n?.value }))
      : [],
  };
}
/** Branded rows also carry the brand, barcode and the package's serving (v2 only). */
function slimBranded(r: any) {
  return {
    ...slimUsda(r),
    dataType: 'Branded',
    brandName: s200(r?.brandName, 80),
    brandOwner: s200(r?.brandOwner, 80),
    gtinUpc: s200(r?.gtinUpc, 20),
    servingSize: typeof r?.servingSize === 'number' ? r.servingSize : null,
    servingSizeUnit: s200(r?.servingSizeUnit, 10),
    householdServingFullText: s200(r?.householdServingFullText, 40),
  };
}
const brandOf = (r: any) => String(r?.brandName || r?.brandOwner || '').trim();

function usda(env: SourceEnv): Source {
  const call = async (body: Record<string, unknown>, timeoutMs: number): Promise<{ foods: any[]; health: Health }> => {
    if (!env.usdaKey) return { foods: [], health: 'busy' };
    try {
      const res = await fetch(`https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(env.usdaKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const left = res.headers.get('x-ratelimit-remaining');
      env.onUsdaHeaders(left == null || left.trim() === '' || !Number.isFinite(Number(left)) ? null : Number(left));
      if (res.status === 429) return { foods: [], health: 'blocked' };
      if (!res.ok) {
        console.error(`food-search: USDA ${res.status}`);
        return { foods: [], health: 'busy' };
      }
      const data = await res.json();
      return { foods: Array.isArray(data?.foods) ? data.foods : [], health: 'ok' };
    } catch (e) {
      console.error('food-search: USDA fetch failed', String(e));
      return { foods: [], health: 'busy' };
    }
  };
  const worst = (a: Health, b: Health): Health => (a === 'blocked' || b === 'blocked' ? 'blocked' : a === 'busy' || b === 'busy' ? 'busy' : 'ok');
  const src: Source = {
    id: 'usda',
    weight: 0.5,
    timeoutMs: 5_000,
    async search(query) {
      // Whole foods and packaged products are two calls: one mixed call lets 400k branded rows
      // bury "chicken breast". Both land in the 24 h cache.
      const [whole, branded] = await Promise.all([
        call({ query, dataType: ['SR Legacy', 'Foundation'], pageSize: 15 }, src.timeoutMs),
        call({ query, dataType: ['Branded'], pageSize: 40 }, src.timeoutMs),
      ]);
      const items: Item[] = [
        ...whole.foods.map((r) => ({ source: 'usda' as const, generic: true, name: String(r?.description ?? ''), brand: '', row: slimUsda(r) })),
        ...branded.foods.map((r) => ({
          source: 'usda' as const,
          generic: false,
          name: String(r?.description ?? ''),
          brand: brandOf(r),
          code: r?.gtinUpc ? String(r.gtinUpc) : undefined,
          row: slimBranded(r),
        })),
      ];
      // The worse of the two: a block on either call has to reach index.ts so it stops asking.
      return { items, health: worst(whole.health, branded.health) };
    },
    async barcode(code) {
      // FDC search matches a product's UPC as a word; FDC stores it as printed (12 digits for a
      // UPC-A, some 13-14 padded), so try the 12-digit form, then the 14. Only an exact match counts.
      const want = barcodeKey(code);
      let health: Health = 'ok';
      for (const query of [...new Set([want.padStart(12, '0'), want.padStart(14, '0')])]) {
        const r = await call({ query, dataType: ['Branded'], pageSize: 10 }, src.timeoutMs);
        health = r.health;
        const hit = r.foods.find((f) => f?.gtinUpc && barcodeKey(String(f.gtinUpc)) === want);
        if (hit) return { item: { source: 'usda', generic: false, name: String(hit.description ?? ''), brand: brandOf(hit), code: String(hit.gtinUpc), row: slimBranded(hit) }, health };
        if (health !== 'ok') break;
      }
      return { item: null, health };
    },
  };
  return src;
}

// ── Open Food Facts ──────────────────────────────────────────────────────────
// Free, ODbL (the app shows "Open Food Facts" on these rows). Rules: a User-Agent naming the
// app, about 10 name searches a minute and 15 product reads a minute per IP. This function is
// one IP for every user, which is why results are cached 24 h in index.ts.
const OFF_UA = { 'User-Agent': 'DOSR-AI food-search/2.0 (https://dosrai.com)' };
const OFF_FIELDS = 'code,product_name,generic_name,brands,nutriments,serving_quantity,serving_size';
// The new search sends brands as taxonomy tags ("xx:dave-s-killer-bread"), the old one as text
// ("Dave's Killer Bread, Daves"). Tags lose their prefix and hyphens; text stays as typed.
function offBrands(b: unknown): string {
  const list = (Array.isArray(b) ? b : typeof b === 'string' ? b.split(',') : []).map((x) => String(x).trim()).filter(Boolean);
  return list
    .map((x) => (/^[a-z]{2}:/.test(x) ? x.slice(3).replace(/-s-/g, 's ').replace(/-/g, ' ') : x))
    .join(', ')
    .slice(0, 80);
}
function slimOff(p: any) {
  const n = p?.nutriments ?? {};
  const pick = (k: string) => (typeof n[k] === 'number' ? n[k] : typeof n[k] === 'string' && n[k] !== '' ? Number(n[k]) : undefined);
  return {
    code: s200(String(p?.code ?? ''), 20),
    product_name: s200(p?.product_name || p?.generic_name, 200),
    brands: offBrands(p?.brands),
    serving_quantity: p?.serving_quantity ?? null,
    serving_size: s200(p?.serving_size, 40),
    nutriments: {
      'energy-kcal_100g': pick('energy-kcal_100g'),
      energy_100g: pick('energy_100g'),
      proteins_100g: pick('proteins_100g'),
      carbohydrates_100g: pick('carbohydrates_100g'),
      fat_100g: pick('fat_100g'),
      fiber_100g: pick('fiber_100g'),
      // 1.0.9 full nutrients (lib/foodNutrients.ts NUTRIENTS[k].off), only the ones the product has.
      ...Object.fromEntries(OFF_FULL.map((k) => [`${k}_100g`, pick(`${k}_100g`)]).filter(([, v]) => v !== undefined)),
    },
  };
}
// Per 100 g, in grams (OFF's unit for every mass); the app converts to mg / mcg.
const OFF_FULL = [
  'saturated-fat', 'trans-fat', 'monounsaturated-fat', 'polyunsaturated-fat', 'cholesterol', 'sodium', 'sugars', 'added-sugars',
  'potassium', 'calcium', 'iron', 'magnesium', 'phosphorus', 'zinc', 'copper', 'manganese', 'selenium', 'vitamin-a', 'vitamin-c',
  'vitamin-d', 'vitamin-e', 'vitamin-k', 'vitamin-b1', 'vitamin-b2', 'vitamin-pp', 'pantothenic-acid', 'vitamin-b6', 'vitamin-b9',
  'folates', 'vitamin-b12', 'choline', 'caffeine',
];
function offItem(p: any): Item | null {
  const row = slimOff(p);
  const kcal = row.nutriments['energy-kcal_100g'] ?? (row.nutriments.energy_100g ? row.nutriments.energy_100g / 4.184 : 0);
  if (!row.product_name || !(Number(kcal) > 0)) return null;
  return { source: 'off', generic: false, name: row.product_name, brand: row.brands.split(',')[0]?.trim() ?? '', code: row.code || undefined, row };
}

function off(): Source {
  const get = async (url: string, timeoutMs: number): Promise<{ data: any; health: Health }> => {
    try {
      const res = await fetch(url, { headers: OFF_UA, signal: AbortSignal.timeout(timeoutMs) });
      if (res.status === 404) return { data: null, health: 'ok' }; // an unknown barcode
      if (!res.ok) return { data: null, health: 'busy' }; // 503 = overloaded, 429 = our IP's limit
      return { data: await res.json(), health: 'ok' };
    } catch {
      return { data: null, health: 'busy' };
    }
  };
  const src: Source = {
    id: 'off',
    weight: 0,
    timeoutMs: 6_000,
    async search(query) {
      // The new search (search.openfoodfacts.org) first; the old one when it fails or finds nothing.
      const q = encodeURIComponent(query);
      const fresh = await get(`https://search.openfoodfacts.org/search?q=${q}&page_size=25&fields=${OFF_FIELDS}`, src.timeoutMs);
      // A 200 without the list it should carry is an error page, not "nothing found".
      const freshOk = fresh.health === 'ok' && Array.isArray(fresh.data?.hits);
      let items = freshOk ? (fresh.data.hits as any[]).map(offItem).filter((i): i is Item => !!i) : [];
      let health: Health = freshOk ? 'ok' : 'busy';
      if (!items.length) {
        const old = await get(
          `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${q}&search_simple=1&action=process&json=1&page_size=25&fields=${OFF_FIELDS}`,
          src.timeoutMs,
        );
        const oldOk = old.health === 'ok' && Array.isArray(old.data?.products);
        items = oldOk ? (old.data.products as any[]).map(offItem).filter((i): i is Item => !!i) : [];
        health = freshOk || oldOk ? 'ok' : 'busy';
      }
      return { items, health };
    },
    async barcode(code) {
      const r = await get(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`, src.timeoutMs);
      const p = r.data?.status === 1 ? r.data.product : null;
      return { item: p ? offItem({ ...p, code: p.code ?? code }) : null, health: r.health };
    },
  };
  return src;
}

/** In order: barcode lookups ask these one after another (first hit wins); searches ask all at once. */
export const makeSources = (env: SourceEnv): Source[] => [off(), usda(env)];
