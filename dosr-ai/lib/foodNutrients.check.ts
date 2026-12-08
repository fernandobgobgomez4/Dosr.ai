// Sanity checks for lib/foodNutrients.ts. Run: npx sucrase-node lib/foodNutrients.check.ts
// Not shipped (no screen imports it). Offline: sample rows shaped like FDC / Open Food Facts answers.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FDC_NUMBERS, NUTRIENTS, NUTRIENT_KEYS, foodNut, logNut, nutFromFdcSearch, nutFromOff, reviveNut, scaleNut, sumNut, itemsNut } from './foodNutrients';
import { FOOD_DB, servGrams, type Food, type FoodLog } from './foods';
import { USDA } from './usdaFoods';
import { keepLocalFields } from './merge3';

let fails = 0;
const ok = (cond: boolean, msg: string) => { if (!cond) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// FDC search row: numbers as strings, per 100 g; IU rows and unknown numbers ignored; first match wins.
{
  const n = nutFromFdcSearch([
    { nutrientNumber: '307', value: 142 }, // sodium mg
    { nutrientNumber: '269', value: 0.37 }, // total sugars g
    { nutrientNumber: '269.3', value: 9 }, // NLEA sugars: 269 came first, ignored
    { nutrientNumber: '324', value: 82 }, // vitamin D IU: not mapped
    { nutrientNumber: '328', value: 2 }, // vitamin D mcg
    { nutrientNumber: '601', value: 372 },
    { nutrientNumber: '208', value: 143 }, // energy: a macro, not here
    { nutrientNumber: '418', value: 'x' }, // junk value
  ]);
  ok(eq(n, { chol: 372, na: 142, sug: 0.37, vD: 2 }), `FDC search maps by number, skips IU / junk / macros: ${JSON.stringify(n)}`);
  ok(nutFromFdcSearch([]) === undefined && nutFromFdcSearch(undefined) === undefined, 'FDC with nothing mapped = undefined (absent), not {}');
  ok(nutFromFdcSearch([{ nutrientNumber: '307', value: 0 }])?.na === 0, 'a reported 0 stays 0 (known zero)');
}

// Open Food Facts: grams per 100 g → each key's unit.
{
  const n = nutFromOff({ sodium_100g: 0.4, 'saturated-fat_100g': '1.5', 'vitamin-d_100g': 0.0000025, sugars_100g: '', 'vitamin-b9_100g': 0.0001, alcohol_100g: 5, calcium_100g: 0.12 });
  ok(eq(n, { sat: 1.5, na: 400, ca: 120, vD: 2.5, fol: 100 }), `OFF g → mg / mcg, '' and alcohol % skipped: ${JSON.stringify(n)}`);
  ok(nutFromOff({ 'energy-kcal_100g': 200 }) === undefined, 'OFF with only macros = undefined');
}

// Scaling, reviving, totals.
{
  ok(eq(scaleNut({ na: 100, sug: 2 }, 1.5), { na: 150, sug: 3 }), 'scaleNut multiplies present keys only');
  ok(eq(reviveNut({ na: '12', bogus: 3, sug: -1, fe: null }), { na: 12 }), 'reviveNut keeps known keys with real non-negative numbers');
  ok(reviveNut(null) === undefined && reviveNut([1]) === undefined && reviveNut({}) === undefined, 'reviveNut junk = undefined');
  const t = sumNut([{ na: 100, sug: 2 }, { na: 50 }, undefined]);
  ok(t.total.na === 150 && t.total.sug === 2 && t.total.fe === undefined, 'sumNut sums present keys only, absent stays absent');
  ok(t.lacking.na === 1 && t.lacking.sug === 2 && t.lacking.fe === 3 && t.entries === 3, 'sumNut counts entries lacking each key');
}

// Foods and logs.
{
  const search: Food = { id: 'usda_1', name: 'x', brand: 'Generic', serv: '100g', cal: 100, p: 1, c: 1, f: 1, fib: 0, cat: 'search', nut: { na: 10 } };
  ok(eq(foodNut(search), { na: 10 }), 'a search row reads its own nutrients');
  const egg = FOOD_DB.find((f) => f.id === 'f6')!;
  // D3: usdaFoods.ts now carries nut100, so a bundled USDA row = its nut100 × the row's serving grams.
  const eggG = servGrams(egg)!;
  const egg100 = USDA.f6.nut100!;
  ok(eggG > 0 && egg100.na !== undefined && foodNut(egg)?.na === Math.round(egg100.na * (eggG / 100) * 1000) / 1000, 'a bundled USDA row = nut100 scaled to its serving grams');
  ok(foodNut({ ...egg, fdcId: 1 }) === undefined, 'a bundled row whose fdcId does not match usdaFoods.ts is MISSING (no guess)');
  // Serving grams come from the USDA portion the script mapped (servG), never from rounded calories:
  // 1 tsp of hot sauce is 4.7 g (cal-derived gave 9 g and doubled the sodium); 0-cal rows still get grams.
  const mapped = FOOD_DB.filter((f) => f.fdcId && USDA[f.id]?.fdcId === f.fdcId);
  ok(mapped.length > 0 && mapped.every((f) => USDA[f.id].servG !== undefined && servGrams(f) === USDA[f.id].servG), 'every mapped row: servGrams = servG from the script');
  const hot = FOOD_DB.find((f) => f.id === 'f933')!;
  ok(servGrams(hot) === 4.7 && foodNut(hot)?.na === Math.round(USDA.f933.nut100!.na! * 0.047 * 1000) / 1000, 'hot sauce: 1 tsp = 4.7 g, sodium from that weight');
  const fizz = FOOD_DB.find((f) => f.id === 'f491')!;
  ok(fizz.cal === 0 && servGrams(fizz) === 355 && foodNut(fizz) !== undefined, 'a 0-cal mapped row (sparkling water) still gets its nutrients');
  const handMade = FOOD_DB.find((f) => f.id === 'f5')!;
  ok(!handMade.fdcId && foodNut(handMade) === undefined, 'a hand-made bundled row (no fdcId) is MISSING');
  // E3: hand-entered calories never say USDA; nutrients-only rows still get their nutrients.
  const borrowed = FOOD_DB.filter((f) => f.nutFrom === 'usda');
  ok(borrowed.length > 0 && borrowed.every((f) => f.source !== 'usda' && !!f.fdcId), 'nutFrom rows are never source usda and keep their fdcId');
  ok(borrowed.every((f) => foodNut(f) !== undefined), 'every nutFrom row carries its USDA nutrients');
  const log: FoodLog = { id: 'l1', date: '2026-12-08', meal: 'm', foodId: 'usda_1', servings: 2, nut: { na: 7 } };
  ok(eq(logNut(log, search), { na: 14 }), 'logNut prefers the log snapshot, × servings');
  ok(eq(logNut({ ...log, nut: undefined }, search), { na: 20 }), 'an older log without a snapshot falls back to its food');
  const day = itemsNut([{ log, food: search }, { log: { ...log, id: 'l2', foodId: 'f5', nut: undefined, servings: 1 }, food: handMade }]);
  ok(day.total.na === 14 && day.lacking.na === 1, 'day totals: a row with no nutrients is counted as lacking sodium, not as 0');
  // Macros untouched: the egg's macros are what FOOD_DB says.
  ok(egg.cal === 72 && egg.p === 6.3 && egg.fib === 0, 'bundled macros unchanged');
}

// Pull merge: a cloud copy without nutrients never wipes the phone's.
{
  type L = { id: string; servings: number; nut?: { na: number } };
  const local: L[] = [{ id: 'a', servings: 1, nut: { na: 5 } }, { id: 'b', servings: 1 }];
  const merged: L[] = [{ id: 'a', servings: 2 }, { id: 'b', servings: 1 }, { id: 'c', servings: 1 }];
  const r = keepLocalFields(local, merged, ['nut']);
  ok(eq(r.list, [{ id: 'a', servings: 2, nut: { na: 5 } }, { id: 'b', servings: 1 }, { id: 'c', servings: 1 }]) && r.filled, 'keepLocalFields keeps local nut, takes the cloud servings');
  const same = keepLocalFields(local, local, ['nut']);
  ok(!same.filled && same.list[0] === local[0], 'nothing kept = nothing marked behind');
}

// "Behind" push (verifier 12-08 MUST 1): SessionContext saves the cloud's view (before keeping local
// fields) as the push snapshot, never ''. syncRows then upserts only rows that differ and deletes
// only ids in the snapshot but gone locally: there must be none, and only the kept rows differ.
{
  type L = { id: string; servings: number; nut?: { na: number } };
  const local: L[] = [{ id: 'a', servings: 1, nut: { na: 5 } }, { id: 'b', servings: 1 }];
  const cloud: L[] = [{ id: 'a', servings: 1 }, { id: 'b', servings: 1 }, { id: 'c', servings: 3 }]; // c: added on another phone
  // SessionContext's mergeById: cloud copy wins per id, cloud-only rows appended.
  const cloudView = [...local.map((x) => cloud.find((c) => c.id === x.id) ?? x), ...cloud.filter((c) => !local.some((x) => x.id === c.id))];
  const next = keepLocalFields(local, cloudView, ['nut']).list;
  const prevIds = new Set(cloudView.map((x) => x.id));
  const deletes = [...prevIds].filter((id) => !next.some((x) => x.id === id));
  const upserts = next.filter((x) => JSON.stringify(x) !== JSON.stringify(cloudView.find((p) => p.id === x.id)));
  ok(deletes.length === 0, 'behind push deletes nothing (log c from the other phone survives)');
  ok(eq(upserts.map((x) => x.id), ['a']), 'behind push upserts only the row whose nutrients the cloud lacks');
}

// Drift: the food-search function and the USDA build script carry copies of the maps.
{
  const root = join(__dirname, '..');
  const src = readFileSync(join(root, 'supabase/functions/food-search/sources.ts'), 'utf8');
  const list = (name: string) => {
    const m = src.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`));
    return m ? [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]) : [];
  };
  ok(eq([...list('FULL')].sort(), FDC_NUMBERS.filter((x) => x !== '291').sort()), 'food-search FULL = every FDC number in NUTRIENTS (fiber 291 is in its MACROS)');
  const offNames = NUTRIENT_KEYS.flatMap((k) => NUTRIENTS[k].off as readonly string[]);
  ok(eq([...list('OFF_FULL')].sort(), [...offNames].filter((x) => x !== 'fiber').sort()), 'food-search OFF_FULL = every OFF name in NUTRIENTS (fiber is a macro there)');
  const script = readFileSync(join(root, 'scripts/usda-build.mjs'), 'utf8');
  const block = script.match(/const FULL = \{([\s\S]*?)\};/)?.[1] ?? '';
  const ids = Object.fromEntries([...block.matchAll(/(\w+): \[([\d, ]+)\]/g)].map((m) => [m[1], m[2].split(',').map((x) => Number(x.trim()))]));
  ok(eq(ids, Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, [...NUTRIENTS[k].id]]))), 'usda-build FULL = NUTRIENTS ids, same keys and order');
}

console.log(fails ? `\n${fails} FAILED` : '\nall ok');
process.exit(fails ? 1 : 0);
