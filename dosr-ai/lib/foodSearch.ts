// Open Food Facts: millions of openly-licensed (ODbL) products, free, no key.
// Name search and barcode lookup, shared by the Plate's food panel
// (components/nutrition/FoodSheet.tsx) and the old picker
// (components/nutrition/classic.tsx). A picked result isn't in FOOD_DB, so the
// caller persists it as a custom food on save (useNutrition → addFood does).
import { FOOD_DB, type Food } from './foods';

const OFF = 'https://world.openfoodfacts.org';
const r1 = (v: unknown) => Math.round((Number(v) || 0) * 10) / 10;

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
