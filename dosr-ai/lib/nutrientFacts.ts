// What each full-nutrient term means, for the logged-meal sheet's tap-to-learn (C3, 12-08).
// Data only. Every line says what it is and where it's found, nothing else: no Daily Values,
// no "high/low", no targets (Fernando, food lab round 3). Wording follows the cited fact sheet.
//   ODS  = NIH Office of Dietary Supplements, health-professional fact sheets (ods.od.nih.gov)
//   DGA  = Dietary Guidelines for Americans (dietaryguidelines.gov)
//   FDA  = FDA, "Interactive Nutrition Facts Label" (fda.gov)
import type { NutrientKey } from './foodNutrients';
import type { Food } from './foods';

export type NutrientGroup = 'Fats' | 'Carbs' | 'Minerals' | 'Vitamins' | 'Other';

export type NutrientFact = { label: string; group: NutrientGroup; fact: string; source: string };

export const NUTRIENT_FACTS: Record<NutrientKey, NutrientFact> = {
  sat: { label: 'Saturated fat', group: 'Fats', fact: 'Fat that is solid at room temperature: meat, butter, cheese, coconut and palm oil.', source: 'DGA' },
  trans: { label: 'Trans fat', group: 'Fats', fact: 'Made when oils are partly hydrogenated; small amounts occur naturally in beef and dairy.', source: 'FDA' },
  mono: { label: 'Monounsaturated fat', group: 'Fats', fact: 'Fat that is liquid at room temperature: olive oil, avocados, most nuts.', source: 'DGA' },
  poly: { label: 'Polyunsaturated fat', group: 'Fats', fact: 'Includes the omega-3 and omega-6 fats: fish, walnuts, seeds and seed oils.', source: 'DGA' },
  chol: { label: 'Cholesterol', group: 'Fats', fact: 'A waxy compound found only in animal foods: eggs, meat, shellfish, dairy.', source: 'FDA' },
  fib: { label: 'Fiber', group: 'Carbs', fact: 'The part of plant foods the body does not digest: beans, whole grains, fruit, vegetables.', source: 'DGA' },
  sug: { label: 'Total sugars', group: 'Carbs', fact: 'Every sugar in the food, the ones in fruit and milk as well as any added.', source: 'FDA' },
  add: { label: 'Added sugars', group: 'Carbs', fact: 'Sugars and syrups put in during making or cooking, not the ones a food has on its own.', source: 'FDA' },
  na: { label: 'Sodium', group: 'Minerals', fact: 'Mostly from salt. Most of it comes from packaged and restaurant food, not the salt shaker.', source: 'FDA' },
  k: { label: 'Potassium', group: 'Minerals', fact: 'A mineral in many foods: potatoes, beans, bananas, coffee, dairy.', source: 'ODS' },
  ca: { label: 'Calcium', group: 'Minerals', fact: 'The main mineral in bones and teeth: dairy, fortified plant milks, tofu, leafy greens.', source: 'ODS' },
  fe: { label: 'Iron', group: 'Minerals', fact: 'Carries oxygen in the blood. Meat and seafood carry the kind the body absorbs best; beans and greens the other kind.', source: 'ODS' },
  mg: { label: 'Magnesium', group: 'Minerals', fact: 'Used in muscle and nerve work: nuts, seeds, beans, whole grains, leafy greens.', source: 'ODS' },
  phos: { label: 'Phosphorus', group: 'Minerals', fact: 'Part of bones and of how cells store energy: dairy, meat, fish, beans, nuts.', source: 'ODS' },
  zn: { label: 'Zinc', group: 'Minerals', fact: 'Used by the immune system and in healing: oysters, red meat, poultry, beans.', source: 'ODS' },
  cu: { label: 'Copper', group: 'Minerals', fact: 'Helps make energy and connective tissue: shellfish, nuts, seeds, organ meats.', source: 'ODS' },
  mn: { label: 'Manganese', group: 'Minerals', fact: 'A trace mineral used by many enzymes: whole grains, nuts, tea, leafy greens.', source: 'ODS' },
  se: { label: 'Selenium', group: 'Minerals', fact: 'A trace mineral: Brazil nuts, seafood, meat, eggs.', source: 'ODS' },
  vA: { label: 'Vitamin A', group: 'Vitamins', fact: 'Used for vision and the immune system: liver, eggs, dairy, and orange and green vegetables.', source: 'ODS' },
  vC: { label: 'Vitamin C', group: 'Vitamins', fact: 'Used to make collagen and absorb plant iron: citrus, peppers, berries, broccoli.', source: 'ODS' },
  vD: { label: 'Vitamin D', group: 'Vitamins', fact: 'Helps the body absorb calcium. Few foods have it naturally: fatty fish, egg yolks, fortified milk.', source: 'ODS' },
  vE: { label: 'Vitamin E', group: 'Vitamins', fact: 'An antioxidant in fats: nuts, seeds, vegetable oils.', source: 'ODS' },
  vK: { label: 'Vitamin K', group: 'Vitamins', fact: 'Needed for blood clotting: leafy greens, broccoli, soybean oil.', source: 'ODS' },
  b1: { label: 'Thiamin (B1)', group: 'Vitamins', fact: 'Helps turn food into energy: whole and enriched grains, pork, beans.', source: 'ODS' },
  b2: { label: 'Riboflavin (B2)', group: 'Vitamins', fact: 'Helps turn food into energy: eggs, dairy, meat, enriched grains.', source: 'ODS' },
  b3: { label: 'Niacin (B3)', group: 'Vitamins', fact: 'Helps turn food into energy: poultry, fish, meat, enriched grains.', source: 'ODS' },
  b5: { label: 'Pantothenic acid (B5)', group: 'Vitamins', fact: 'Helps turn food into energy; found in almost every food, most in meat, eggs and mushrooms.', source: 'ODS' },
  b6: { label: 'Vitamin B6', group: 'Vitamins', fact: 'Used in protein metabolism: fish, poultry, potatoes, chickpeas, bananas.', source: 'ODS' },
  fol: { label: 'Folate', group: 'Vitamins', fact: 'Used to make DNA and new cells: leafy greens, beans, enriched grains.', source: 'ODS' },
  b12: { label: 'Vitamin B12', group: 'Vitamins', fact: 'Used by nerves and red blood cells. Found naturally only in animal foods, and in fortified foods.', source: 'ODS' },
  cho: { label: 'Choline', group: 'Other', fact: 'A nutrient the body uses for cell membranes and nerve signals: eggs, meat, fish, soybeans.', source: 'ODS' },
  caf: { label: 'Caffeine', group: 'Other', fact: 'A stimulant in coffee, tea, energy drinks and chocolate.', source: 'FDA' },
  alc: { label: 'Alcohol', group: 'Other', fact: 'Grams of alcohol itself, from beer, wine and spirits. It has calories of its own.', source: 'DGA' },
};

export const NUTRIENT_GROUPS: NutrientGroup[] = ['Fats', 'Carbs', 'Minerals', 'Vitamins', 'Other'];

/** The source tag's full name, for the line under a fact. */
export const FACT_SOURCE: Record<string, string> = {
  ODS: 'NIH Office of Dietary Supplements',
  DGA: 'Dietary Guidelines for Americans',
  FDA: 'FDA Nutrition Facts label guide',
};

// ── The source line (C3) ─────────────────────────────────────────────────────
// Names only a source we can back: a food's nutrients are "USDA" when its row is USDA
// (source 'usda') or borrows a USDA entry's nutrients (nutFrom 'usda'), "label" when it is an
// Open Food Facts barcode row. Anything else (a hand-made food, a row with no nutrients) counts
// as missing, and then the line says "partial · N of M foods".
type SourceItem = { food: Pick<Food, 'source' | 'nutFrom'>; has: boolean };

/** `gaps`: some shown amounts are sums of only the foods that reported them (sumNut lacking), so say partial. */
export function nutSourceLine(items: SourceItem[], gaps = false): string | null {
  if (!items.length) return null;
  let usda = 0;
  let label = 0;
  for (const i of items) {
    if (!i.has) continue;
    if (i.food.source === 'off') label++;
    else if (i.food.source === 'usda' || i.food.nutFrom === 'usda') usda++;
  }
  const backed = usda + label;
  const names = [usda ? 'USDA' : null, label ? 'label (Open Food Facts)' : null].filter(Boolean).join(' and ');
  const foods = items.length === 1 ? 'food' : 'foods';
  if (backed === items.length) return gaps ? `Nutrients from ${names} · partial: not every food reports every nutrient` : `Nutrients from ${names}`;
  const partial = `partial · ${backed} of ${items.length} ${foods}`;
  return names ? `Nutrients from ${names} · ${partial}` : `Nutrients: ${partial}`;
}
