// Ranking rules for food search v2. Run: deno run supabase/functions/food-search/rank.check.ts
import { barcodeKey, rank, type Item } from './rank.ts';

const W = { usda: 0.5, off: 0 };
const usdaGeneric = (name: string): Item => ({ source: 'usda', generic: true, name, brand: '', row: {} });
const branded = (source: Item['source'], brand: string, name: string, code?: string): Item => ({ source, generic: false, name, brand, code, row: {} });
let fails = 0;
const check = (what: string, ok: boolean) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) fails++;
};

// A query naming a brand puts that brand first, above generic rows and other brands.
let r = rank([[usdaGeneric('Milk, reduced fat, fluid, 2% milkfat'), branded('usda', 'Great Value', '2% REDUCED FAT MILK')], [branded('off', 'fairlife', '2% Reduced Fat Ultra-filtered Milk')]], 'fairlife 2% milk', W);
check('brand named → that brand first', r[0].brand === 'fairlife');

// No brand named: the plain USDA reference row opens the list.
r = rank([[usdaGeneric('Chicken, broilers or fryers, breast, meat only, cooked, roasted')], [branded('off', 'Perdue', 'Breaded Chicken Breast Nuggets'), branded('off', 'Aldi', 'Chicken Breast Fillets')]], 'chicken breast', W);
check('no brand → generic first', r[0].generic);

// Same barcode from two sources (USDA pads to 14 digits) = one row.
r = rank([[branded('usda', 'QUEST', 'CHOCOLATE CHIP COOKIE DOUGH PROTEIN BAR', '00888849000470')], [branded('off', 'Quest', 'Chocolate Chip Cookie Dough Bar', '888849000470')]], 'quest bar cookie dough', W);
check('same barcode across sources → one row', r.length === 1);

// Apostrophes don't matter: "daves" finds Dave's.
r = rank([[], [branded('off', "Dave's Killer Bread", '21 Whole Grains and Seeds'), branded('off', 'Nature\'s Own', 'Whole Grain Bread')]], 'daves killer bread', W);
check("apostrophes ignored (daves = Dave's)", r[0].brand === "Dave's Killer Bread");

// The exact variant beats a longer one that also matches every word.
r = rank([[], [branded('off', 'fairlife', '2% Chocolate Milk'), branded('off', 'fairlife', '2% Milk')]], 'fairlife 2% milk', W);
check('exact variant above a longer name', r[0].name === '2% Milk');

// A brand that contains a food word doesn't win that food (verifier 12-07).
r = rank([[usdaGeneric('Chicken, broilers or fryers, breast, meat only, cooked, roasted')], [branded('off', 'Chicken of the Sea', 'Chunk Chicken Breast in Water'), branded('off', 'Perdue', 'Chicken Breast Tenderloins'), branded('off', 'Tyson', 'Boneless Skinless Chicken Breasts')]], 'chicken breast', W);
check('"chicken breast" → generic first, not Chicken of the Sea', r[0].generic);
r = rank([[usdaGeneric('Oats')], [branded('off', 'Quaker Oats', 'Oatmeal Cookies'), branded('off', 'Bobs Red Mill', 'Rolled Oats')]], 'oats', W);
check('"oats" → generic first, not Quaker cookies', r[0].generic);
r = rank([[usdaGeneric('Bread, whole-wheat, commercially prepared')], [branded('off', "Dave's Killer Bread", '21 Whole Grains and Seeds'), branded('off', 'Wonder', 'Classic White Bread'), branded('off', 'Sara Lee', 'Honey Wheat Bread')]], 'bread', W);
check('"bread" → generic first, not Daves', r[0].generic);
// With no USDA rows at all (USDA blocked), a food word still isn't a brand.
r = rank([[], [branded('off', 'Chicken of the Sea', 'Chunk Chicken Breast in Water'), branded('off', 'Perdue', 'Chicken Breast Tenderloins'), branded('off', 'Tyson', 'Chicken Breast Fillets')]], 'chicken breast', W);
check('"chicken breast", USDA down → Chicken of the Sea not boosted', r[0].brand !== 'Chicken of the Sea');

check('barcodeKey strips padding', barcodeKey('00811620021418') === barcodeKey('811620021418'));

if (fails) {
  console.log(`${fails} failed`);
  Deno.exit(1);
}
