// Full nutrient data (1.0.9, Fernando: "as specific as possible from the database"). Data only:
// the meal sheet that shows it is in the lab; any layout reads it through the helpers below.
// -----------------------------------------------------------------------------
// ONE key set, units fixed per key (NUTRIENTS). A `Nutrients` object holds amounts for ONE
// serving of the row it sits on (Food.serv, the same base the macros use: "100g" for every search
// and barcode row). A nutrient the source didn't report is ABSENT, never 0, so a screen can show
// "—" instead of a made-up zero. Nothing here is ever guessed or estimated.
//
// Where the numbers come from:
//   · USDA FoodData Central: search rows (food-search function / DEMO_KEY) carry foodNutrients by
//     nutrient NUMBER ("307"), per 100 g. The bulk dumps (scripts/usda-build.mjs) use nutrient
//     IDs (1093). Both are mapped below. A nutrient's unit is fixed per number in FDC.
//   · Open Food Facts: nutriments "<name>_100g", per 100 g, every mass in GRAMS (OFF normalises
//     mg / µg labels to g), so `off` carries the factor to this key's unit.
//   · Bundled FOOD_DB rows: from lib/usdaFoods.ts `nut100` when the USDA build script has filled
//     it (needs the FDC dumps; see that script). Until then a bundled row has no nutrients.
//   · Hand-made rows (typed labels, bundled rows with no fdcId): none, shown as "—".
//
// Macros are NOT here: cal / p / c / f / fib stay on Food exactly as before. `fib` is also a key
// here because Food.fib is 0 when unknown; NUTRIENTS.fib is the reported value only.
import { USDA } from './usdaFoods';
import { servGrams, type Food, type FoodLog } from './foods';

export type NutrientUnit = 'g' | 'mg' | 'mcg';

type Def = {
  unit: NutrientUnit;
  /** FDC nutrient numbers (search API foodNutrients[].nutrientNumber), first match wins. */
  num: string[];
  /** FDC nutrient ids (bulk dumps foodNutrients[].nutrient.id), first match wins. scripts/usda-build.mjs
   *  (plain JS, can't import this) carries a copy in its FULL map: change both together. */
  id: number[];
  /** Open Food Facts nutriment names (read as `${name}_100g`), first match wins. */
  off: string[];
};
const G = 1, MG = 1_000, MCG = 1_000_000; // OFF grams → this key's unit

// Order = the order a label lists them (fats, cholesterol, sodium, carbs), then minerals, vitamins.
export const NUTRIENTS = {
  sat: { unit: 'g', num: ['606'], id: [1258], off: ['saturated-fat'] },
  trans: { unit: 'g', num: ['605'], id: [1257], off: ['trans-fat'] },
  mono: { unit: 'g', num: ['645'], id: [1292], off: ['monounsaturated-fat'] },
  poly: { unit: 'g', num: ['646'], id: [1293], off: ['polyunsaturated-fat'] },
  chol: { unit: 'mg', num: ['601'], id: [1253], off: ['cholesterol'] },
  na: { unit: 'mg', num: ['307'], id: [1093], off: ['sodium'] },
  fib: { unit: 'g', num: ['291'], id: [1079], off: ['fiber'] },
  // Total sugars: 269 (SR Legacy / Branded), 269.3 "Sugars, Total NLEA" (Foundation).
  sug: { unit: 'g', num: ['269', '269.3'], id: [2000, 1063], off: ['sugars'] },
  add: { unit: 'g', num: ['539'], id: [1235], off: ['added-sugars'] },
  k: { unit: 'mg', num: ['306'], id: [1092], off: ['potassium'] },
  ca: { unit: 'mg', num: ['301'], id: [1087], off: ['calcium'] },
  fe: { unit: 'mg', num: ['303'], id: [1089], off: ['iron'] },
  mg: { unit: 'mg', num: ['304'], id: [1090], off: ['magnesium'] },
  phos: { unit: 'mg', num: ['305'], id: [1091], off: ['phosphorus'] },
  zn: { unit: 'mg', num: ['309'], id: [1095], off: ['zinc'] },
  cu: { unit: 'mg', num: ['312'], id: [1098], off: ['copper'] },
  mn: { unit: 'mg', num: ['315'], id: [1101], off: ['manganese'] },
  se: { unit: 'mcg', num: ['317'], id: [1103], off: ['selenium'] },
  // Vitamin A as µg RAE (320) and vitamin D as µg (328) only: the IU rows (318, 324) don't map cleanly.
  vA: { unit: 'mcg', num: ['320'], id: [1106], off: ['vitamin-a'] },
  vC: { unit: 'mg', num: ['401'], id: [1162], off: ['vitamin-c'] },
  vD: { unit: 'mcg', num: ['328'], id: [1114], off: ['vitamin-d'] },
  vE: { unit: 'mg', num: ['323'], id: [1109], off: ['vitamin-e'] },
  vK: { unit: 'mcg', num: ['430'], id: [1185], off: ['vitamin-k'] },
  b1: { unit: 'mg', num: ['404'], id: [1165], off: ['vitamin-b1'] },
  b2: { unit: 'mg', num: ['405'], id: [1166], off: ['vitamin-b2'] },
  b3: { unit: 'mg', num: ['406'], id: [1167], off: ['vitamin-pp'] },
  b5: { unit: 'mg', num: ['410'], id: [1170], off: ['pantothenic-acid'] },
  b6: { unit: 'mg', num: ['415'], id: [1175], off: ['vitamin-b6'] },
  // Folate, total (417), not DFE (435): OFF's vitamin B9 is the total too.
  fol: { unit: 'mcg', num: ['417'], id: [1177], off: ['vitamin-b9', 'folates'] },
  b12: { unit: 'mcg', num: ['418'], id: [1178], off: ['vitamin-b12'] },
  cho: { unit: 'mg', num: ['421'], id: [1180], off: ['choline'] },
  caf: { unit: 'mg', num: ['262'], id: [1057], off: ['caffeine'] },
  // Alcohol in grams from USDA only: OFF's "alcohol" is % by volume, not a mass.
  alc: { unit: 'g', num: ['221'], id: [1018], off: [] },
} as const satisfies Record<string, Def>;

export type NutrientKey = keyof typeof NUTRIENTS;
/** Amounts for ONE serving of the row (or, on a FoodLog, one base serving of its food). Absent = unknown. */
export type Nutrients = Partial<Record<NutrientKey, number>>;

export const NUTRIENT_KEYS = Object.keys(NUTRIENTS) as NutrientKey[];
const KEY_SET = new Set<string>(NUTRIENT_KEYS);
const OFF_FACTOR: Record<NutrientUnit, number> = { g: G, mg: MG, mcg: MCG };

/** Every FDC nutrient number mapped above (the food-search function keeps these on its rows). */
export const FDC_NUMBERS = NUTRIENT_KEYS.flatMap((k) => NUTRIENTS[k].num as readonly string[]);

// 3 decimals: enough for 0.45 µg of B12 per egg, small enough for jsonb.
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const num = (v: unknown): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};
const orNone = (n: Nutrients): Nutrients | undefined => (Object.keys(n).length ? n : undefined);

/** FDC search-API rows (foodNutrients[].nutrientNumber + value), per 100 g. */
export function nutFromFdcSearch(foodNutrients: unknown): Nutrients | undefined {
  if (!Array.isArray(foodNutrients)) return undefined;
  const byNum = new Map<string, number>();
  for (const fn of foodNutrients) {
    const v = num(fn?.value);
    const n = String(fn?.nutrientNumber ?? '');
    if (v !== undefined && n && !byNum.has(n)) byNum.set(n, v);
  }
  const out: Nutrients = {};
  for (const k of NUTRIENT_KEYS) {
    const hit = NUTRIENTS[k].num.find((n) => byNum.has(n));
    if (hit) out[k] = r3(byNum.get(hit)!);
  }
  return orNone(out);
}

/** Open Food Facts nutriments, per 100 g (grams converted to each key's unit). */
export function nutFromOff(nutriments: unknown): Nutrients | undefined {
  if (!nutriments || typeof nutriments !== 'object') return undefined;
  const n = nutriments as Record<string, unknown>;
  const out: Nutrients = {};
  for (const k of NUTRIENT_KEYS) {
    const name = (NUTRIENTS[k].off as readonly string[]).find((x) => num(n[`${x}_100g`]) !== undefined);
    if (name) out[k] = r3(num(n[`${name}_100g`])! * OFF_FACTOR[NUTRIENTS[k].unit]);
  }
  return orNone(out);
}

/** Every present key × k. */
export function scaleNut(n: Nutrients | undefined, k: number): Nutrients | undefined {
  if (!n || !(k >= 0)) return undefined;
  const out: Nutrients = {};
  for (const key of NUTRIENT_KEYS) if (n[key] !== undefined) out[key] = r3(n[key]! * k);
  return orNone(out);
}

/** A stored / synced value back as Nutrients: known keys with real numbers only; anything else = undefined. */
export function reviveNut(v: unknown): Nutrients | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out: Nutrients = {};
  for (const [k, raw] of Object.entries(v as Record<string, unknown>)) {
    const n = num(raw);
    if (KEY_SET.has(k) && n !== undefined) out[k as NutrientKey] = n;
  }
  return orNone(out);
}

/**
 * A food's nutrients for ONE serving of its row: its own (search, barcode, synced custom food), else
 * a bundled USDA row's from lib/usdaFoods.ts nut100 scaled to the row's serving grams. Undefined = none known.
 */
export function foodNut(food: Food | undefined): Nutrients | undefined {
  if (!food) return undefined;
  if (food.nut) return food.nut;
  const ref = food.fdcId ? USDA[food.id] : undefined;
  if (!ref?.nut100 || ref.fdcId !== food.fdcId) return undefined;
  const grams = servGrams(food);
  return grams ? scaleNut(ref.nut100, grams / 100) : undefined;
}

/**
 * What one logged entry carried: the log's own snapshot (taken when it was logged, per base
 * serving) or, for older logs, its food's, × the entry's servings. Undefined = none known.
 */
export function logNut(log: Pick<FoodLog, 'servings' | 'nut'>, food?: Food): Nutrients | undefined {
  return scaleNut(log.nut ?? foodNut(food), log.servings);
}

export type NutTotals = {
  /** Sum of every entry that reported the key. A key no entry reported is absent. */
  total: Nutrients;
  /** Entries that did NOT report the key (0 = complete; = entries means show "—"). */
  lacking: Record<NutrientKey, number>;
  /** Entries summed. */
  entries: number;
};

/** Day / meal totals: sums only present keys, and counts how many entries lacked each (UI: "—" or "partial"). */
export function sumNut(list: (Nutrients | undefined)[]): NutTotals {
  const total: Nutrients = {};
  const lacking = Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, 0])) as Record<NutrientKey, number>;
  for (const n of list) {
    for (const k of NUTRIENT_KEYS) {
      const v = n?.[k];
      if (v === undefined) lacking[k] += 1;
      else total[k] = r3((total[k] ?? 0) + v);
    }
  }
  return { total, lacking, entries: list.length };
}

/** Totals for logged items (useNutrition's `items`, or a meal's). */
export const itemsNut = (items: { log: FoodLog; food: Food }[]) => sumNut(items.map((i) => logNut(i.log, i.food)));
