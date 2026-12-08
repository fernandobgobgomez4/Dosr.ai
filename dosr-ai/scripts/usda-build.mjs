// USDA FoodData Central → lib/usdaFoods.ts + lib/foods.ts
//
// Makes USDA the reference data for the generic whole foods in FOOD_DB. Every
// row in MAP below is pinned by hand to ONE FDC food (SR Legacy, April 2018
// release; Foundation Foods are read too so a Foundation fdcId also works).
//
// Run from the RN app root (dosr-ai/dosr-ai), pointing at a folder that holds
// the unzipped FDC JSON dumps from https://fdc.nal.usda.gov/download-datasets:
//
//   node scripts/usda-build.mjs <dump-dir> [--dry]
//
//   <dump-dir>/sr_legacy/FoodData_Central_sr_legacy_food_json_2018-04.json
//   <dump-dir>/foundation/FoodData_Central_foundation_food_json_*.json
//
// What it writes:
//   lib/usdaFoods.ts  — per-100 g macros + gram-weight portions for every mapped id, and
//                       nut100: the full nutrients per 100 g (lib/foodNutrients.ts keys/units)
//   lib/foods.ts      — in place: each mapped row gets fdcId + source 'usda' and its
//                       cal/p/c/f/fib recomputed as USDA per-100 g × the row's serving
//                       grams; PORTIONS gains a USDA portion for per-gram rows without one.
// Ids, names, brands and servs never change (logs reference ids).
//
// Serving grams, in order: an explicit number in MAP · a USDA portion label named
// in MAP (× multiplier) · grams parsed from `serv` ("100g", "1 oz (28g)") ·
// PORTIONS[id].grams. A row that resolves none of these keeps its old numbers and
// is listed under "unmapped (no gram weight)".
//
// The dump is data, not code: parsed with JSON.parse only.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const FOODS_TS = join(ROOT, 'lib', 'foods.ts');
const OUT_TS = join(ROOT, 'lib', 'usdaFoods.ts');

const dumpDir = process.argv[2];
const dry = process.argv.includes('--dry');
if (!dumpDir) {
  console.error('usage: node scripts/usda-build.mjs <dump-dir> [--dry]');
  process.exit(1);
}

// ── Mapping: FOOD_DB id → FDC food ──────────────────────────────────────────
// Value forms:
//   fdcId                          serving grams come from serv / PORTIONS
//   [fdcId, 'portion label']       grams = that USDA portion (exact label first, then substring)
//   [fdcId, 'portion label', n]    grams = that portion × n
//   [fdcId, grams, 'note']         explicit grams (only where USDA has no usable portion)
const MAP = {
  // Proteins — poultry
  f1: 171477, f600: 171477, // Chicken, broilers or fryers, breast, meat only, cooked, roasted
  f15: 172388, f601: 172388, // thigh, meat only, cooked, roasted
  f409: [171126, '1 drumstick'], f602: [171126, '1 drumstick'], // rotisserie drumstick, meat and skin (71 g)
  f410: [172830, '1 wing'], f603: [172830, '1 wing'], // rotisserie wing, meat and skin (51 g)
  f604: 173635, // Chicken, roasting, meat and skin, cooked, roasted
  f14: 172851, f607: 172851, // Turkey, ground, 93% lean, 7% fat, pan-broiled crumbles
  f605: 174516, // Turkey, retail parts, breast, meat only, cooked, roasted
  f606: 172877, // Turkey, retail parts, thigh, meat only, cooked, roasted
  f622: [172941, '1 slice', 2], // Turkey breast, sliced, prepackaged
  f112: 172409, // Duck, domesticated, meat and skin, cooked, roasted
  // Proteins — beef / pork / lamb / game
  f2: 174031, f612: 174031, // Beef, ground, 90/10, patty, cooked, broiled
  f611: 174032, // 85/15 patty, broiled
  f412: 171797, // 80/20 patty, broiled
  f3: 173118, f608: 173118, // Beef, top sirloin, steak, lean only, 1/8" fat, choice, broiled
  f16: 172165, f609: 172165, // Beef, rib eye steak, boneless, lip off, lean and fat, choice, grilled
  f17: 170642, f610: 170642, // Beef, loin, tenderloin steak, lean only, choice, grilled
  f613: 170612, // Beef, brisket, whole, lean only, braised
  f614: [174570, '1 slice rectangle', 2], // Roast beef, deli style, prepackaged, sliced
  f12: 168250, f616: 168250, // Pork, fresh, loin, tenderloin, lean only, roasted
  f411: 168240, // Pork, center loin chops, bone-in, lean only, broiled
  f615: 167841, // Pork, top loin chops, boneless, lean and fat, broiled
  f617: 167846, // Pork, fresh, shoulder, whole, lean only, roasted
  f102: [168322, '1 slice', 2], // Pork, cured, bacon, pre-sliced, cooked, pan-fried
  f103: [168383, '1 slice', 2], // Canadian bacon, cooked, pan-fried
  f618: [173864, '1 slice', 2], // Ham, sliced, regular (approximately 11% fat)
  f107: [174586, '1 link'], f620: [174586, '1 link'], // Sausage, Italian, pork, mild, cooked, pan-fried
  f619: [174578, '1 link'], // Pork sausage, link/patty, cooked, pan-fried
  f621: [174614, '1 frankfurter'], // Frankfurter, beef, heated
  f623: [172936, '1 slice round', 3], // Salami, cooked, beef and pork
  f109: 174375, f624: 174375, // Lamb, loin, lean and fat, 1/8" fat, choice, broiled
  f110: 173852, // Game meat, bison, lean only, roasted
  f111: 175085, f625: 175085, // Game meat, deer, cooked, roasted
  f129: 167536, // Snacks, beef jerky, chopped and formed
  // Proteins — fish / seafood
  f4: 175168, f626: 175168, // Fish, salmon, Atlantic, farmed, cooked, dry heat
  f632: 173687, // Fish, salmon, chinook, smoked
  f18: 171956, f627: 171956, // Fish, cod, Atlantic, cooked, dry heat
  f19: 175177, f631: 175177, // Fish, tilapia, cooked, dry heat
  f114: 175120, f643: 175120, // Fish, mackerel, Atlantic, cooked, dry heat
  f115: 174201, f640: 174201, // Fish, halibut, Atlantic and Pacific, cooked, dry heat
  f116: 173694, f650: 173694, // Fish, sea bass, mixed species, cooked, dry heat
  f117: 171992, f641: 171992, // Fish, mahimahi, cooked, dry heat
  f628: [173709, '1 can'], // Fish, tuna, light, canned in water, drained solids
  f629: 173707, // Fish, tuna, fresh, bluefin, cooked, dry heat
  f633: [175139, '1 can (3.75 oz)'], // Fish, sardine, Atlantic, canned in oil, drained solids with bone
  f642: 173718, // Fish, trout, rainbow, farmed, cooked, dry heat
  f644: 174198, // Fish, haddock, cooked, dry heat
  f645: 174187, // Fish, catfish, channel, cooked, breaded and fried
  f646: 174195, // Fish, fish sticks, frozen, prepared
  f647: 173704, // Fish, swordfish, cooked, dry heat
  f652: 175118, // Fish, herring, Atlantic, pickled
  f653: 173702, // Fish, surimi
  f100: 175180, f630: 175180, // Crustaceans, shrimp, cooked
  f101: 174209, f635: 174209, // Crustaceans, lobster, northern, cooked, moist heat
  f119: 174205, f634: 174205, // Crustaceans, crab, blue, cooked, moist heat
  f651: 175170, // Crustaceans, crayfish, mixed species, farmed, cooked, moist heat
  f118: 167742, f639: 167742, // Mollusks, scallop, (bay and sea), cooked, steamed
  f636: 174217, // Mollusks, mussel, blue, cooked, moist heat
  f637: 171975, // Mollusks, clam, mixed species, cooked, moist heat
  f638: 171978, // Mollusks, oyster, eastern, wild, raw
  f648: 174249, // Mollusks, octopus, common, cooked, moist heat
  f649: 171982, // Mollusks, squid, mixed species, cooked, fried
  // Proteins — eggs
  f6: [171287, '1 large'], f654: [171287, '1 large'], // Egg, whole, raw, fresh
  f401: [171287, '1 large', 2], // "no oil" scrambled = two whole eggs
  f7: 172183, f655: [172183, '1 large'], // Egg, white, raw, fresh
  f657: [172183, 46, '3 tbsp = 3/16 of the USDA 1 cup (243 g)'],
  f656: [172184, '1 large'], // Egg, yolk, raw, fresh
  f400: [173424, '1 large'], // Egg, whole, cooked, hard-boiled
  f658: [172187, '1 large', 2], // Egg, whole, cooked, scrambled
  f659: [173423, '1 large'], // Egg, whole, cooked, fried
  f660: [173462, '0.25 cup'], // Egg substitute, liquid or frozen, fat free
  f661: [172189, '1 egg'], // Egg, duck, whole, fresh, raw
  f662: [172191, '1 egg'], // Egg, quail, whole, fresh, raw
  // Proteins — dairy / soy
  f9: 173417, // Cheese, cottage, lowfat, 1% milkfat
  f403: 172182, // Cheese, cottage, lowfat, 2% milkfat
  f404: 170847, f768: 170847, f775: 170847, // Cheese, mozzarella, part skim milk
  f405: 173414, f45: 173414, // Cheese, cheddar
  f406: 173420, f237: 173420, // Cheese, feta
  f407: [171247, '1 tbsp'], f236: [171247, '1 tbsp'], f771: [171247, '1 tbsp'], // Cheese, parmesan, grated
  f408: 170851, // Cheese, ricotta, whole milk
  f11: 172475, f663: 172475, // Tofu, raw, firm, prepared with calcium sulfate
  f664: 174290, // Tofu, extra firm, prepared with nigari
  f665: 172449, // Tofu, soft, prepared with calcium sulfate and nigari
  f125: 174272, // Tempeh
  f126: [168411, '1 cup'], f667: [168411, '1 cup'], f686: [168411, '1 cup'], // Edamame, frozen, prepared
  f671: [174287, '1 pattie'], // Veggie burgers or soyburgers, unprepared
  // Carbs — grains
  f20: [168878, '1 cup'], f140: [168878, '1 cup'], f141: [168878, '1 cup'], // Rice, white, long-grain, regular, enriched, cooked
  f21: [169704, '1 cup'], // Rice, brown, long-grain, cooked
  f142: [168897, '1 cup'], // Wild rice, cooked
  f25: [168917, '1 cup'], // Quinoa, cooked
  f143: [169700, '1 cup, cooked'], // Couscous, cooked
  f145: [170287, '1 cup'], f695: [170287, '1 cup'], // Bulgur, cooked
  f146: [170285, '1 cup'], f694: [170285, '1 cup'], // Barley, pearled, cooked
  f27: [169737, '1 cup spaghetti not packed'], f716: [169737, '1 cup spaghetti not packed'], // Pasta, cooked, enriched
  f717: [168910, '1 cup spaghetti not packed'], // Pasta, whole-wheat, cooked
  f718: [168919, '1 cup'], // Noodles, egg, cooked, enriched
  f719: [168914, '1 cup'], // Rice noodles, cooked
  f148: 173900, // Cereals, CREAM OF RICE, dry
  f149: 173901, // Cereals, CREAM OF WHEAT, regular, 10 minute cooking, dry
  f692: [173904, '1 cup', 0.5], // Cereals, oats, regular and quick, not fortified, dry
  f693: [173905, '1 cup'], // Cereals, oats, cooked with water, without salt
  // Carbs — potatoes
  f23: [168483, '1 medium'], f736: [168483, '1 medium'], // Sweet potato, cooked, baked in skin, flesh
  f24: [170030, 'medium'], f737: [170030, 'medium'], // Potatoes, Russet, flesh and skin, baked
  f157: [170434, 'medium'], // Potatoes, white, flesh and skin, baked
  f158: [170435, 'medium'], // Potatoes, red, flesh and skin, baked
  f159: [170072, '1 cup, cubes'], // Yam, cooked, boiled, drained, or baked
  // Carbs — legumes
  f160: [175238, '1 cup'], // Beans, black, canned, low sodium
  f679: [173735, '1 cup'], // Beans, black, cooked, boiled
  f161: [175200, '1 cup'], // Beans, pinto, cooked, boiled
  f162: [175243, '1 cup'], // Beans, kidney, red, canned, drained, rinsed
  f680: [173740, '1 cup'], // Beans, kidney, all types, cooked, boiled
  f163: [173801, '1 cup'], // Chickpeas, canned, drained, rinsed
  f685: [173757, '1 cup'], // Chickpeas, cooked, boiled
  f164: [172421, '1 cup'], f688: [172421, '1 cup'], f689: [172421, '1 cup'], // Lentils, cooked, boiled
  f681: [173746, '1 cup'], // Beans, navy, cooked, boiled
  f682: [175203, '1 cup'], // Beans, white, cooked, boiled (cannellini)
  f683: [175191, '1 cup'], // Beans, great northern, cooked, boiled
  f684: [174253, '1 cup'], // Lima beans, large, cooked, boiled
  f687: [173759, '1 cup'], // Cowpeas (blackeyes), cooked, boiled
  f690: [172438, '1 cup', 0.5], // Refried beans, canned, traditional style
  f691: [175182, '1 cup', 0.5], // Beans, baked, canned, plain or vegetarian
  // Carbs — breads
  f420: [174924, '1 slice'], // Bread, white, commercially prepared
  f696: [168013, '1 slice regular'], // Bread, multi-grain
  f697: [172684, '1 slice, regular'], // Bread, rye
  f704: [172675, '1 oz', 2], // Bread, french or vienna (includes sourdough)
  f701: [172796, '1 roll'], f702: [172796, '1 roll'], // Rolls, hamburger or hotdog, plain
  f703: [172793, '1 each'], // Rolls, dinner, plain, commercially prepared
  f151: [174899, '1 medium bagel'], f706: [174899, '1 medium bagel'], f707: [174899, '1 medium bagel'], // Bagels, plain, enriched
  f708: [167533, '1 bagel'], // Bagels, wheat
  f153: [174916, '1 pita, large'], f714: [174916, '1 pita, large'], // Bread, pita, whole-wheat
  f713: [172816, '1 pita, large'], // Bread, pita, white, unenriched
  f154: [171845, '1 piece'], f715: [171845, '1 piece'], // Bread, naan, plain, commercially prepared
  f710: [173242, '1 tortilla (approx 7-8" dia)'], // Tortillas, flour, without added calcium
  f711: [175036, '1 tortilla'], // Tortillas, corn
  f712: [174081, '1 tortilla'], // Tortillas, whole wheat
  // Produce — fruit
  f30: [173944, '1 medium'], // Bananas, raw
  f31: [171688, '1 medium'], f440: [171688, '1 medium'], // Apples, raw, with skin
  f32: [171711, '1 cup'], f444: 171711, // Blueberries, raw
  f33: [167762, '1 cup, halves'], f443: 167762, // Strawberries, raw
  f180: [167755, '1 cup'], f445: 167755, // Raspberries, raw
  f181: [173946, '1 cup'], // Blackberries, raw
  f34: [171705, '1 avocado', 0.5], f446: [171705, '1 avocado', 0.5], // Avocados, raw, all commercial varieties
  f182: [169124, '1 cup, chunks'], f461: [169124, '1 cup, chunks'], // Pineapple, raw, all varieties
  f183: [169910, '1 cup pieces'], f460: [169910, '1 cup pieces'], // Mangos, raw
  f184: [167765, '1 cup, diced'], f462: [167765, '1 cup, diced'], // Watermelon, raw
  f185: [169092, '1 cup, cubes'], f463: [169092, '1 cup, cubes'], // Melons, cantaloupe, raw
  f186: [169911, '1 cup, diced'], // Melons, honeydew, raw
  f187: [169097, '1 fruit'], f441: [169097, '1 fruit'], // Oranges, raw, all commercial varieties
  f188: [174673, '0.5 fruit'], // Grapefruit, raw, pink and red
  f189: [167746, '1 fruit (2-1/8" dia)'], // Lemons, raw, without peel
  f190: [168155, '1 fruit'], // Limes, raw
  f191: [169118, '1 medium'], // Pears, raw
  f192: [169928, '1 medium'], // Peaches, yellow, raw
  f193: [169949, '1 fruit'], // Plums, raw
  f194: [171719, '1 cup, without pits'], // Cherries, sweet, raw
  f195: [174683, '1 cup'], f720: [174683, '1 cup'], f442: 174683, // Grapes, red or green, raw
  f196: [168153, '1 fruit'], // Kiwifruit, green, raw
  f197: [169134, '0.5 cup arils'], f721: [169134, '0.5 cup arils'], // Pomegranates, raw
  f722: [169105, '1 small'], // Tangerines, (mandarin oranges), raw
  f723: [171722, '1 cup, whole'], // Cranberries, raw
  f724: [168165, '1 cup (not packed)', 0.25], // Raisins, dark, seedless
  f725: [168191, '1 date', 2], // Dates, medjool
  f726: [173941, '1 cup, halves', 0.25], // Apricots, dried, sulfured, uncooked
  f728: [174665, '1 fig', 2], // Figs, dried, uncooked
  // Produce — vegetables
  f35: [169967, '0.5 cup, chopped', 2], f730: [169967, '0.5 cup, chopped', 2], f453: 169967, // Broccoli, cooked, boiled, drained
  f729: [170379, '1 cup chopped'], // Broccoli, raw
  f36: [168462, '1 cup'], f733: [168462, '1 cup'], f451: 168462, // Spinach, raw
  f734: [168463, '1 cup'], // Spinach, cooked, boiled, drained
  f37: [168389, '1 cup'], // Asparagus, raw
  f455: 168390, f745: [168390, '0.5 cup', 2], // Asparagus, cooked, boiled, drained
  f198: [168409, '0.5 cup slices', 2], f739: [168409, '0.5 cup slices', 2], f447: 168409, // Cucumber, with peel, raw
  f199: [170457, '1 medium whole'], f449: [170457, '1 medium whole'], f740: [170457, '1 medium whole'], // Tomatoes, red, ripe, raw
  f200: [170457, '1 cup, chopped or sliced'], f741: [170457, '1 cup, chopped or sliced'],
  f201: [170108, '1 medium'], f448: [170108, '1 medium'], f738: [170108, '1 medium'], // Peppers, sweet, red, raw
  f202: [170427, '1 medium'], // Peppers, sweet, green, raw
  f203: [170000, '1 medium'], f750: [170000, '1 medium'], f458: 170000, // Onions, raw
  f204: [169230, '1 clove'], f459: [169230, '1 clove'], // Garlic, raw
  f205: [170393, '1 cup chopped'], f731: [170393, '1 medium'], f450: 170393, // Carrots, raw
  f732: [170394, '0.5 cup slices', 2], // Carrots, cooked, boiled, drained
  f206: [169988, '1 cup chopped'], f754: [169988, '1 cup chopped'], // Celery, raw
  f207: [169247, '1 cup shredded', 2], f748: [169247, '1 cup shredded'], // Lettuce, cos or romaine, raw
  f209: [168421, '1 cup'], f747: [168421, '1 cup'], f452: 168421, // Kale, raw
  f210: [170383, '1 cup'], // Brussels sprouts, raw
  f456: 169971, f746: [169971, '0.5 cup', 2], // Brussels sprouts, cooked, boiled, drained
  f211: [169986, '1 cup chopped'], f742: [169986, '1 cup chopped'], f454: 169986, // Cauliflower, raw
  f743: [170397, '0.5 cup', 2], // Cauliflower, cooked, boiled, drained
  f212: [169975, '1 cup, chopped'], f753: [169975, '1 cup, shredded'], // Cabbage, raw
  f213: [169251, '1 cup, whole'], f749: [169251, '1 cup, pieces or slices'], f457: 169251, // Mushrooms, white, raw
  f214: [169291, '1 cup, chopped'], // Squash, summer, zucchini, includes skin, raw
  f744: [169292, '1 cup, sliced'], // zucchini, cooked, boiled, drained
  f215: [169229, '1 cup'], f756: [169229, '1 cup'], // Eggplant, cooked, boiled, drained
  f216: [169961, '1 cup'], // Beans, snap, green, raw
  f735: [169141, '1 cup'], // Beans, snap, green, cooked, boiled, drained
  f217: [169999, '1 cup cut'], f751: [169999, '1 cup cut'], // Corn, sweet, yellow, cooked, boiled, drained
  f218: [170017, '0.5 cup', 2], // Peas, green, frozen, cooked, boiled, drained
  f752: [170420, '1 cup'], // Peas, green, cooked, boiled, drained
  f219: [169296, '1 cup, cubes'], // Squash, winter, butternut, cooked, baked
  f220: [169146, '0.5 cup slices', 2], f755: [169146, '0.5 cup slices', 2], // Beets, cooked, boiled, drained
  f943: [171192, '1 serving 1/2 cup'], // Sauce, pasta, spaghetti/marinara, ready-to-serve
  // Dairy
  f40: [171265, '1 cup'], f757: [171265, '1 cup'], // Milk, whole, 3.25% milkfat, with added vitamin D
  f230: [171267, '1 cup'], f758: [171267, '1 cup'], // Milk, reduced fat, 2%
  f759: [170872, '1 cup'], // Milk, lowfat, 1%
  f231: [171269, '1 cup'], f760: [171269, '1 cup'], // Milk, nonfat (skim)
  f780: [170881, '1 cup'], // Milk, chocolate, lowfat
  f777: [170874, '1 cup'], // Milk, buttermilk, fluid, cultured, lowfat
  f778: [171276, '1 fl oz'], // Milk, canned, evaporated (2 tbsp = 1 fl oz)
  f779: [171275, '1 fl oz'], // Milk, canned, condensed, sweetened (2 tbsp = 1 fl oz)
  f232: [170859, '1 tbsp'], f761: [170859, '1 tbsp', 2], // Cream, fluid, heavy whipping
  f233: [171255, '1 tbsp'], f762: [171255, '1 tbsp', 2], // Cream, fluid, half and half
  f234: [171257, '1 tbsp', 2], // Cream, sour, cultured
  f776: [170860, '1 tbsp', 2], // Cream, whipped, cream topping, pressurized
  f235: 170845, // Cheese, mozzarella, whole milk
  f238: 173435, // Cheese, goat, soft type
  f769: 171251, // Cheese, swiss
  f770: 171290, // Cheese, pasteurized process, American
  f772: [172182, '1 cup (not packed)', 0.5], // Cheese, cottage, lowfat, 2% milkfat
  f773: [170851, '0.5 cup', 0.5], // Cheese, ricotta, whole milk
  f774: 172177, // Cheese, brie
  f764: [171284, '1 cup (8 fl oz)'], // Yogurt, plain, whole milk
  f765: 170894, // Yogurt, Greek, plain, nonfat
  f766: 171304, // Yogurt, Greek, plain, whole milk
  f402: 170903, // Yogurt, Greek, plain, lowfat
  f767: [170888, '1 cup (8 fl oz)'], // Yogurt, vanilla, low fat
  f816: [167575, '1 serving 1/2 cup'], // Ice creams, vanilla
  f817: [168809, '0.5 cup (4 fl oz)'], // Ice creams, chocolate
  f842: [174832, '1 cup'], // Beverages, almond milk, unsweetened, shelf stable
  f843: [172446, '1 cup'], // Soymilk, original and vanilla, unfortified
  // Fats — oils, butter
  f42: [171413, '1 tablespoon'], f509: [171413, '1 tablespoon'], f798: 171413, // Oil, olive, salad or cooking
  f241: [171412, '1 tbsp'], f510: [171412, '1 tbsp'], // Oil, coconut
  f242: [173573, '1 tbsp'], // Oil, avocado
  f799: 172336, // Oil, canola
  f511: [173430, '1 tbsp'], f944: [173430, '1 tbsp'], // Butter, without salt
  f763: [173410, '1 tbsp'], f800: 173410, // Butter, salted
  f240: [171314, 14, 'ghee has no FDC portion; 1 tbsp = 14 g as the sibling row f801 states'], f801: 171314, // Butter, Clarified butter (ghee)
  // Fats — nuts, seeds, butters
  f43: 170567, f500: 170567, f781: 170567, // Nuts, almonds
  f244: 170187, f502: 170187, f782: 170187, // Nuts, walnuts, english
  f245: 170162, f501: 170162, f783: 170162, // Nuts, cashew nuts, raw
  f246: 170184, f504: 170184, f785: 170184, // Nuts, pistachio nuts, raw
  f247: 170178, // Nuts, macadamia nuts, raw
  f248: 170182, f784: 170182, // Nuts, pecans
  f249: 170569, // Nuts, brazilnuts, dried, unblanched
  f786: 170581, // Nuts, hazelnuts or filberts
  f787: 170591, // Nuts, pine nuts, dried
  f503: 173806, f788: 173806, // Peanuts, all types, dry-roasted, without salt
  f789: 168599, // Nuts, mixed nuts, dry roasted, with peanuts, with salt added
  f44: [174266, '2 tbsp'], f505: [174266, '2 tbsp'], f795: 174266, // Peanut butter, smooth style, with salt
  f250: [168603, '1 tbsp', 2], f506: [168603, '1 tbsp', 2], // Nuts, almond butter, plain, with salt added
  f251: [168597, '1 tbsp', 2], // Nuts, cashew butter, plain, with salt added
  f796: 168595, // Seeds, sunflower seed butter, with salt added
  f797: 170189, // Seeds, sesame butter, tahini, from roasted and toasted kernels
  f252: 170562, f792: 170562, // Seeds, sunflower seed kernels, dried
  f253: 170556, f791: 170556, // Seeds, pumpkin and squash seed kernels, dried
  f254: 170554, // Seeds, chia seeds, dried
  f255: [169414, '1 tbsp, ground', 2], f508: [169414, '1 tbsp, ground'], f790: 169414, // Seeds, flaxseed
  f256: [170148, '3 tbsp'], f793: 170148, // Seeds, hemp seed, hulled
  f794: 170150, // Seeds, sesame seeds, whole, dried
  // Fats — dressings, sauces
  f925: [171009, '1 tbsp'], // Salad dressing, mayonnaise, regular
  f927: [173592, '1 tablespoon', 2], // Salad dressing, ranch dressing, regular
  f928: [171019, '1 tbsp', 2], // Salad dressing, italian dressing, commercial, regular
  f930: [169055, '1 serving (2 tbsp)'], // Salad dressing, caesar dressing, regular
  f940: [171826, '2 tablespoons'], // Sauce, tartar, ready-to-serve
  f942: [171579, '0.25 cup', 0.5], // Sauce, pesto, ready-to-serve, refrigerated
};

// Nutrients-only rows (D3, 12-08): generic drinks, snacks and condiments matched to their closest
// SR Legacy row. They get fdcId + source 'usda' and nut100, but KEEP their own cal/p/c/f/fib: logs
// carry no macro snapshot, so rewriting macros here would change the totals of days already logged.
// Their serving grams (servG) come from the USDA portion named here, like the rows above.
// Match notes: f809 gummy bears = gumdrops (starch jelly; SR Legacy has no gelatin gummy row);
// f826 lemon-lime = SPRITE row (the generic one has no can portion); f848 rose = "wine, table, all".
const NUT_ONLY = {
  // Drinks: generic beverages, SR Legacy beverage rows
  f470: [171890, '1 cup (8 fl oz)'], f60: [171890, '1 cup (8 fl oz)'], // Beverages, coffee, brewed, prepared with tap water
  f473: [171890, '1 fl oz', 16], // same, 16 fl oz
  f300: [171891, '1 fl oz'], // Beverages, coffee, brewed, espresso, restaurant-prepared (1 shot = 1 fl oz)
  f474: [171917, '1 cup'], f306: [171917, '1 cup'], // Beverages, tea, green, brewed, regular
  f307: [173227, '1 cup (8 fl oz)'], f835: [173227, '1 cup (8 fl oz)'], // Beverages, tea, black, brewed, prepared with tap water
  f475: [171265, '1 cup'], // Milk, whole, 3.25% milkfat, with added vitamin D
  f476: [171269, '1 cup'], // Milk, nonfat, fluid, with added vitamin A and vitamin D (fat free or skim)
  f477: [174832, '1 cup'], // Beverages, almond milk, unsweetened, shelf stable
  f479: [175215, '1 cup'], // Soymilk (all flavors), unsweetened, with added calcium, vitamins A and D
  f480: [169098, '1 cup'], // Orange juice, raw
  f481: [167771, '1 cup'], f314: [167771, '1 cup'], // Apple juice, canned or bottled, unsweetened, with added ascorbic acid
  f482: [175099, 355, '12 fl oz can = the USDA "1 can can 12 fl oz" portion (355 g)'], // low calorie cola, aspartame, caffeine
  f483: [174852, '1 fl oz', 12], f825: [174852, '1 fl oz', 12], // Beverages, carbonated, cola, regular
  f826: [173206, '1 fl oz', 12], // Beverages, carbonated, SPRITE, lemon-lime (the generic lemon-lime row has no can or fl oz portion)
  f827: [174846, '1 can or bottle (12 fl oz)'], // Beverages, carbonated, ginger ale
  f828: [171871, '1 can or bottle (12 fl oz)'], // Beverages, carbonated, root beer
  f829: [171869, '1 can or bottle (12 fl oz)'], // Beverages, carbonated, tonic water
  f491: [174842, '1 can or bottle (12 fl oz)'], // Beverages, carbonated, club soda
  f830: [171903, '1 cup (8 fl oz)'], // Cranberry juice cocktail, bottled
  f831: [173042, '1 cup'], // Grape juice, canned or bottled, unsweetened, without added ascorbic acid
  f832: [173217, '1 cup 8 fl oz'], // Lemonade, frozen concentrate, white, prepared with water
  f833: [170458, '1 cup'], // Tomato juice, canned, with salt added
  f484: [168749, '1 can or bottle (12 fl oz)'], f845: [168749, '1 can or bottle (12 fl oz)'], // Alcoholic beverage, beer, light
  f485: [168746, '1 can'], f316: [168746, '1 can'], f844: [168746, '1 can'], // Alcoholic beverage, beer, regular, all
  f486: [173190, '1 serving (5 fl oz)'], f318: [173190, '1 serving (5 fl oz)'], // Alcoholic beverage, wine, table, red
  f487: [174837, '1 serving (5 fl oz)'], f319: [174837, '1 serving (5 fl oz)'], // Alcoholic beverage, wine, table, white
  f848: [173185, '1 serving (5 fl oz)'], // Alcoholic beverage, wine, table, all (SR Legacy has no rose row)
  // Spirits: one SR row for 80-proof gin, rum, vodka, whiskey; tequila at 80 proof is the same ethanol load
  f488: [174815, '1 jigger (1.5 fl oz)'], f489: [174815, '1 jigger (1.5 fl oz)'], f490: [174815, '1 jigger (1.5 fl oz)'],
  f320: [174815, '1 jigger (1.5 fl oz)'], f850: [174815, '1 jigger (1.5 fl oz)'], f851: [174815, '1 jigger (1.5 fl oz)'],
  f852: [174815, '1 jigger (1.5 fl oz)'], f853: [174815, '1 jigger (1.5 fl oz)'], f854: [174815, '1 jigger (1.5 fl oz)'],
  f857: [168752, '1 fl oz', 8], // Alcoholic beverage, pina colada, prepared-from-recipe
  f868: [173662, '1 fl oz', 4], // Alcoholic beverage, whiskey sour
  // Snacks, sweets, condiments
  f278: 167961, // Snacks, pork skins, plain (14 g)
  f279: [167959, '1 cup', 3], f423: [167959, '1 cup'], // Snacks, popcorn, air-popped
  f804: [173141, '1 cup', 3], // Popcorn, microwave, regular (butter) flavor
  f280: 167555, f422: 167555, // Snacks, pretzels, hard, plain, salted (30 g / 28 g)
  f424: 167558, // Snacks, tortilla chips, plain, white corn, salted (28 g)
  f421: [172749, '6 crackers'], // Crackers, whole-wheat (6 crackers = 28 g)
  f425: [167954, '1 bar (1 oz)'], // Snacks, granola bars, soft, uncoated, plain
  f819: 167954, // same, 35 g
  f820: 167542, // Snacks, granola bars, hard, plain (42 g)
  f282: [174524, '2 tbsp'], // Sauce, salsa, ready-to-serve
  f289: [167575, '1 serving 1/2 cup'], // Ice creams, vanilla
  f290: [168105, '1 cup', 0.5], // Frozen yogurts, flavors other than chocolate
  f727: [171723, '0.25 cup'], // Cranberries, dried, sweetened
  f802: 169677, // Snacks, potato chips, plain, salted (28 g)
  f803: 167949, // Snacks, corn-based, extruded, puffs or twists, cheese-flavor (28 g)
  f805: [172746, '5 crackers'], // Crackers, saltines
  f806: [174985, '16 crackers'], // Crackers, wheat, regular
  f807: [174957, '1 cracker', 2], // Cookies, graham crackers, plain or honey (1 full sheet = 15 g)
  f808: 170274, // Candies, chocolate, dark, NFS (28 g)
  f809: 167989, // Candies, gumdrops, starch jelly pieces (gummies; 28 g)
  f810: 167990, // Candies, hard (18 g)
  f811: 167991, // Candies, jellybeans (28 g)
  f812: 167974, // Candies, caramels (30 g)
  f814: [172725, '1 large', 2], // Cookies, oatmeal, commercially prepared, regular
  f815: [172718, '3 cookie'], // Cookies, chocolate sandwich, with creme filling, regular
  f818: [172226, '1 serving'], // Ice cream sandwich
  f821: [170250, '2 cakes'], // Snacks, rice cakes, brown rice, plain, unsalted
  f822: 167540, // Snacks, fruit leather, pieces (26 g)
  f823: 172713, // Cookies, brownies, commercially prepared (56 g)
  f824: [172758, '1 doughnut, medium'], // Doughnuts, yeast-leavened, glazed, enriched
  f923: [168556, '1 tbsp'], // Catsup
  f924: [172234, '1 tsp or 1 packet'], // Mustard, prepared, yellow
  f926: [174523, '1 tbsp', 2], // Sauce, barbecue
  f931: [174277, '1 tbsp'], // Soy sauce made from soy and wheat (shoyu)
  f932: [171186, '1 tsp'], // Sauce, hot chile, sriracha
  f933: [174527, '1 tsp'], // Sauce, ready-to-serve, pepper or hot
  f934: [169640, '1 tbsp'], // Honey
  f935: [169661, '1 tbsp'], // Syrups, maple
  f936: [169578, '1 cup', 0.25], // Syrups, table blends, pancake
  f937: [169641, '1 tbsp'], // Jams and preserves
  f938: [169642, '1 serving 1 tbsp'], // Jellies
  f941: [171043, '2 tbsp'], // Salad dressing, honey mustard, regular
};

// Generic whole-food rows deliberately left alone, with the reason (reported, not mapped).
const SKIP = {
  f121: 'supplement', f122: 'supplement', f945: 'supplement', f946: 'supplement', f947: 'supplement', f948: 'supplement',
  f949: 'supplement', f950: 'supplement', f951: 'supplement', f952: 'supplement', f953: 'supplement', f954: 'supplement',
  f955: 'supplement', f956: 'supplement', f957: 'supplement (bar)', f958: 'supplement (bar)', f959: 'supplement (bar)',
  f960: 'supplement (bar)', f961: 'supplement (bar)', f965: 'supplement', f966: 'supplement', f968: 'supplement',
  f896: 'dish, not a whole food', f897: 'dish', f898: 'dish', f900: 'dish', f901: 'dish', f902: 'dish', f913: 'dish',
  f127: 'seitan: not in SR Legacy', f128: 'chicken tenderloins: SR Legacy only has breaded tenders',
  f130: 'turkey jerky: not in SR Legacy', f144: 'farro: not in SR Legacy (spelt is a different grain)',
  f150: 'sourdough: SR Legacy french/sourdough entry has no per-slice weight', f208: 'mixed greens: not in SR Legacy',
  f243: 'MCT oil: not in SR Legacy', f507: 'chia 1 tbsp: SR Legacy lists only a 1 oz weight',
  f666: 'smoked tofu: not in SR Legacy', f668: 'edamame in pods: no in-pod weight in SR Legacy',
  f669: 'soy curls: not in SR Legacy', f670: 'TVP: not in SR Legacy', f674: 'plant-based: not in SR Legacy',
  f675: 'plant-based: not in SR Legacy', f676: 'plant-based: not in SR Legacy', f677: 'plant-based: not in SR Legacy',
  f678: 'yuba: not in SR Legacy', f699: 'Texas toast: not in SR Legacy', f700: 'brioche: not in SR Legacy',
  f705: 'ciabatta: not in SR Legacy', f709: 'whole-wheat English muffin: not in SR Legacy 2018',
  f929: 'balsamic vinaigrette: not in SR Legacy',
};

// ── Load the dumps ──────────────────────────────────────────────────────────
function findJson(dir) {
  if (!existsSync(dir)) return null;
  const f = readdirSync(dir).find((n) => n.endsWith('.json'));
  return f ? join(dir, f) : null;
}
const NUT = { 1008: 'cal', 2048: 'cal2', 1003: 'p', 1005: 'c', 1004: 'f', 1079: 'fib' };
// Full nutrients: key -> FDC nutrient ids, first match wins. KEEP IN STEP with NUTRIENTS[k].id in
// lib/foodNutrients.ts (same keys, same order; that file says the unit of each key). Per 100 g,
// rounded to 3 decimals; a nutrient the dump doesn't list stays absent (never 0).
const FULL = {
  sat: [1258], trans: [1257], mono: [1292], poly: [1293], chol: [1253], na: [1093], fib: [1079],
  sug: [2000, 1063], add: [1235], k: [1092], ca: [1087], fe: [1089], mg: [1090], phos: [1091],
  zn: [1095], cu: [1098], mn: [1101], se: [1103], vA: [1106], vC: [1162], vD: [1114], vE: [1109],
  vK: [1185], b1: [1165], b2: [1166], b3: [1167], b5: [1170], b6: [1175], fol: [1177], b12: [1178],
  cho: [1180], caf: [1057], alc: [1018],
};
function fullNutrients(foodNutrients) {
  const byId = new Map();
  for (const fn of foodNutrients || []) {
    const id = fn.nutrient?.id;
    if (typeof id === 'number' && typeof fn.amount === 'number' && fn.amount >= 0 && !byId.has(id)) byId.set(id, fn.amount);
  }
  const out = {};
  for (const [k, ids] of Object.entries(FULL)) {
    const hit = ids.find((i) => byId.has(i));
    if (hit !== undefined) out[k] = Math.round(byId.get(hit) * 1000) / 1000;
  }
  return Object.keys(out).length ? out : undefined;
}
const byId = new Map();
const releases = [];
for (const [sub, key] of [['sr_legacy', 'SRLegacyFoods'], ['foundation', 'FoundationFoods']]) {
  const file = findJson(join(dumpDir, sub));
  if (!file) {
    console.error(`missing ${sub}/*.json under ${dumpDir}`);
    process.exit(1);
  }
  releases.push(file.replace(/^.*[\\/]/, ''));
  const foods = JSON.parse(readFileSync(file, 'utf8'))[key] || [];
  for (const food of foods) {
    if (!food || typeof food.fdcId !== 'number') continue;
    const n = {};
    for (const fn of food.foodNutrients || []) {
      const k = NUT[fn.nutrient?.id];
      if (k && n[k] === undefined && typeof fn.amount === 'number') n[k] = fn.amount;
    }
    const cal = n.cal ?? n.cal2; // Foundation rows sometimes carry only Energy (Atwater specific) 2048
    if (cal === undefined) continue;
    const portions = (food.foodPortions || [])
      .filter((p) => typeof p.gramWeight === 'number' && p.gramWeight > 0)
      .map((p) => {
        const unit = p.measureUnit?.name && p.measureUnit.name !== 'undetermined' ? p.measureUnit.name : '';
        const label = `${p.amount ?? ''} ${unit} ${p.modifier ?? p.portionDescription ?? ''}`.replace(/\s+/g, ' ').trim();
        return { label, grams: p.gramWeight };
      });
    const nut100 = fullNutrients(food.foodNutrients);
    byId.set(food.fdcId, {
      fdcId: food.fdcId,
      desc: String(food.description || '').trim(),
      per100: { cal: r1(cal), p: r1(n.p), c: r1(n.c), f: r1(n.f), fib: r1(n.fib) },
      portions,
      ...(nut100 ? { nut100 } : {}),
    });
  }
}
function r1(v) {
  return Math.round((Number(v) || 0) * 10) / 10;
}

// ── Parse lib/foods.ts ──────────────────────────────────────────────────────
const src = readFileSync(FOODS_TS, 'utf8');
const ROW =
  /^(\s*\{ id: '(f\d+)', name: '((?:[^'\\]|\\.)*)', brand: '([^']*)', serv: '([^']*)', )cal: ([\d.]+), p: ([\d.]+), c: ([\d.]+), f: ([\d.]+), fib: ([\d.]+), cat: '([^']*)'(?:, fdcId: \d+, source: 'usda')?( \},?)\s*$/;
const PORT = /^\s*(f\d+): \{ label: '[^']*', grams: ([\d.]+) \},\s*$/;
const EOL = src.includes('\r\n') ? '\r\n' : '\n'; // keep the file's line endings
const lines = src.split(/\r?\n/);
const rows = new Map();
const portions = new Map();
for (const [i, line] of lines.entries()) {
  const m = ROW.exec(line);
  if (m) rows.set(m[2], { i, pre: m[1], id: m[2], name: m[3], brand: m[4], serv: m[5], cal: +m[6], p: +m[7], c: +m[8], f: +m[9], fib: +m[10], cat: m[11], post: m[12] });
  const pm = PORT.exec(line);
  if (pm) portions.set(pm[1], +pm[2]);
}

function servGramsOf(serv) {
  const m = serv.match(/^(\d+(?:\.\d+)?)\s*g\b/i) || serv.match(/\((\d+(?:\.\d+)?)\s*g\)/i);
  return m ? parseFloat(m[1]) : null;
}
function findPortion(ref, label) {
  const want = label.toLowerCase();
  return ref.portions.find((p) => p.label.toLowerCase() === want) || ref.portions.find((p) => p.label.toLowerCase().includes(want)) || null;
}

// ── Resolve every mapped row ────────────────────────────────────────────────
const usda = {};
const changes = [];
const problems = [];
const noGrams = [];
const newPortions = [];
const PREFER = ['breast', 'thigh', 'drumstick', 'wing', 'fillet', 'steak', 'chop', 'medium', 'large', 'piece', 'container', 'can', 'link', 'egg', '3 oz', 'cup'];
const JUNK = /lb|package|quart|nlea|yield|unit|cubic|tsp|teaspoon|pat |stick=|bunch|head|gallon|fl oz|melted|shredded|crumbled|ground|pureed|mashed|chopped|diced|sliced|whole/i;

const nutOnly = new Set(Object.keys(NUT_ONLY));
for (const [id, spec] of [...Object.entries(MAP), ...Object.entries(NUT_ONLY)]) {
  const row = rows.get(id);
  if (!row) {
    problems.push(`${id}: not found in FOOD_DB`);
    continue;
  }
  const [fdcId, portionOrGrams, mult] = Array.isArray(spec) ? spec : [spec];
  const ref = byId.get(fdcId);
  if (!ref) {
    problems.push(`${id} (${row.name}): fdcId ${fdcId} not in the dumps`);
    continue;
  }
  let grams = null;
  let how = '';
  if (typeof portionOrGrams === 'number') {
    grams = portionOrGrams;
    how = `explicit ${grams} g (${mult})`;
  } else if (typeof portionOrGrams === 'string') {
    const p = findPortion(ref, portionOrGrams);
    if (!p) {
      problems.push(`${id} (${row.name}): portion "${portionOrGrams}" not on FDC ${fdcId} [${ref.portions.map((x) => x.label).join(' | ')}]`);
      continue;
    }
    grams = p.grams * (mult ?? 1);
    how = `${mult && mult !== 1 ? mult + ' × ' : ''}${p.label} (${p.grams} g)`;
  } else {
    const sg = servGramsOf(row.serv);
    if (sg) {
      grams = sg;
      how = `serv "${row.serv}"`;
    } else if (portions.has(id)) {
      grams = portions.get(id);
      how = `PORTIONS[${id}]`;
    }
  }
  if (!grams) {
    noGrams.push(`${id} (${row.name}, serv "${row.serv}") → FDC ${fdcId} ${ref.desc}: no gram weight; old numbers kept`);
    continue;
  }
  const k = grams / 100;
  const next = { cal: Math.round(ref.per100.cal * k), p: r1(ref.per100.p * k), c: r1(ref.per100.c * k), f: r1(ref.per100.f * k), fib: r1(ref.per100.fib * k) };
  changes.push({ id, name: row.name, serv: row.serv, grams, how, fdcId, desc: ref.desc, old: { cal: row.cal, p: row.p, c: row.c, f: row.f, fib: row.fib }, next });
  // servG = the exact grams of one `serv`; servGrams() in lib/foods.ts reads it (deriving grams from
  // rounded calories breaks on near-zero rows: coffee, tea, hot sauce, sparkling water).
  usda[id] = { ...ref, servG: Math.round(grams * 10) / 10 };
  const m = nutOnly.has(id) ? { cal: row.cal, p: row.p, c: row.c, f: row.f, fib: row.fib } : next;
  if (nutOnly.has(id)) changes[changes.length - 1].next = m;
  lines[row.i] = `${row.pre}cal: ${m.cal}, p: ${m.p}, c: ${m.c}, f: ${m.f}, fib: ${m.fib}, cat: '${row.cat}', fdcId: ${fdcId}, source: 'usda'${row.post}`;

  // A natural portion for per-100 g rows that have none (PORTIONS is the curated
  // override for lab-convention rows; "28g" or "1 oz (28g)" already read naturally):
  // the serving used above when it came from a named USDA portion, else the most
  // natural-looking USDA portion.
  if (/^100\s*g$/i.test(row.serv) && !portions.has(id)) {
    let pick = typeof portionOrGrams === 'string' ? findPortion(ref, portionOrGrams) : null;
    if (!pick) {
      const cands = ref.portions.filter((p) => !JUNK.test(p.label));
      pick = PREFER.map((w) => cands.find((p) => p.label.toLowerCase().includes(w))).find(Boolean) || null;
    }
    if (pick) newPortions.push({ id, name: row.name, label: pick.label.replace(/'/g, "\\'"), grams: pick.grams });
  }
}

// ── Emit lib/usdaFoods.ts ───────────────────────────────────────────────────
const header = `// USDA FoodData Central reference data for the generic whole foods in FOOD_DB.
// GENERATED by scripts/usda-build.mjs from ${releases.join(' and ')}
// (SR Legacy, April 2018 release — the only SR Legacy release — plus the latest
// Foundation Foods). Do not edit by hand; re-run the script.
//
// Keyed by FOOD_DB id. per100 = FDC nutrients per 100 g (Energy 1008, Protein 1003,
// Carbohydrate by difference 1005, Total lipid 1004, Fiber 1079), rounded to 1
// decimal. portions = FDC foodPortions gram weights for that food.
// nut100 = the full nutrients per 100 g (keys and units: lib/foodNutrients.ts), absent until
// the script is re-run against the dumps; a nutrient the dump lacks is absent, never 0.
import type { Nutrients } from './foodNutrients';

export type UsdaRef = {
  fdcId: number;
  desc: string;
  per100: { cal: number; p: number; c: number; f: number; fib: number };
  portions: { label: string; grams: number }[];
  nut100?: Nutrients;
  /** Grams in ONE serv of the FOOD_DB row (from the USDA portion the script mapped it to). */
  servG?: number;
};

export const USDA: Record<string, UsdaRef> = {
`;
const body = Object.keys(usda)
  .sort((a, b) => +a.slice(1) - +b.slice(1))
  .map((id) => `  ${id}: ${JSON.stringify(usda[id])},`)
  .join('\n');
const outTs = header + body + '\n};\n';

// ── Add portions to PORTIONS ────────────────────────────────────────────────
const MARK = '  // From USDA FoodData Central portions (scripts/usda-build.mjs)';
{
  // Idempotent: drop the block a previous run inserted, then insert this run's.
  const start = lines.indexOf(MARK);
  if (start >= 0) {
    let n = 1;
    while (PORT.test(lines[start + n])) n++;
    lines.splice(start, n);
  }
  if (newPortions.length) {
    const open = lines.findIndex((x) => x.startsWith('export const PORTIONS'));
    const end = lines.findIndex((l, i) => i > open && /^\};\s*$/.test(l));
    lines.splice(end, 0, MARK, ...newPortions.map((p) => `  ${p.id}: { label: '${p.label}', grams: ${p.grams} },`));
  }
}

if (!dry) {
  writeFileSync(OUT_TS, outTs);
  writeFileSync(FOODS_TS, lines.join(EOL));
}

// ── Report ──────────────────────────────────────────────────────────────────
const genericWhole = [...rows.values()].filter((r) => r.brand === 'Generic' && ['protein', 'carb', 'produce', 'fat', 'dairy'].includes(r.cat));
const unmapped = genericWhole.filter((r) => !usda[r.id]).map((r) => `${r.id} ${r.name} — ${SKIP[r.id] ?? 'NOT IN MAP'}`);
const biggest = [...changes].sort((a, b) => Math.abs(b.next.cal - b.old.cal) - Math.abs(a.next.cal - a.old.cal)).slice(0, 15);
console.log(JSON.stringify({
  releases,
  mapped: changes.length,
  genericWholeRows: genericWhole.length,
  unmapped,
  noGrams,
  problems,
  newPortions: newPortions.length,
  per100gWithoutPortion: changes.filter((c) => /^100\s*g$/i.test(c.serv) && !portions.has(c.id) && !newPortions.some((p) => p.id === c.id)).map((c) => `${c.id} ${c.name}: [${(usda[c.id].portions.map((p) => p.label)).join(' | ')}]`),
  outSizeKB: Math.round(outTs.length / 1024),
  biggest,
  changes,
}, null, 1));
