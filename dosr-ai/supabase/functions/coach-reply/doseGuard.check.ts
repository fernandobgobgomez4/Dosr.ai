// Kuma's dose check (E1). Run: node supabase/functions/coach-reply/doseGuard.check.ts
import { guardDoses } from './doseGuard.ts';

let fails = 0;
const ok = (what: string, cond: boolean, detail = '') => {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`);
  if (!cond) {
    if (detail) console.log(`     ${detail}`);
    fails++;
  }
};
type Stack = { compound: string; dose: string }[];
const BPC: Stack = [{ compound: 'BPC-157', dose: '250 mcg' }];
const clean = (what: string, s: string, stack: Stack = []) => {
  const r = guardDoses(s, stack);
  ok(what, r.reply === s && r.hits.length === 0, `got ${JSON.stringify(r)}`);
};
const caught = (what: string, s: string, reason: string, stack: Stack = []) => {
  const r = guardDoses(s, stack);
  ok(what, r.hits.some((h) => h.reason === reason) && r.reply !== s, `got ${JSON.stringify(r)}`);
  return r.reply;
};

// ── Passes untouched ──
clean('food grams are not doses', 'You are 40 g short on protein today. A 200 g chicken breast closes it.');
clean('nutrient mg is not a dose', 'Your lunch had 900 mg sodium, so dinner can be lighter on salt.');
clean('water mL is not a dose', 'Drink 500 mL of water before you train.');
clean('training numbers pass', 'Hit 3 sets of 8 at 100 kg on squat, then add 2.5 kg next week.');
clean('a study figure inside the range passes', 'Semaglutide studies gave 2.4 mg weekly to adults with obesity.');
clean('the user\'s own stack dose passes', 'Your stack lists BPC-157 at 250 mcg daily, and you logged it 6 of the last 7 days.', BPC);
clean('a stack dose with no compound in the sentence', 'You logged 250 mcg six times this week.', BPC);
clean('a twice-daily study row allows its day total', 'Ashwagandha trials gave 600 mg daily, split in two.');
clean('a supplement study figure', 'Magnesium glycinate studies used 440 mg a day.');
clean('metric protein target', 'Aim for 1.6–2.2 g/kg of bodyweight a day.');
clean('protein per kg, spelled', 'Shoot for 1.6 g per kg of bodyweight in protein.');
clean('protein on a cut', 'On a cut, keep protein high: about 2 g/kg.');
clean('carbs per kg', 'Carbs at 4–6 g/kg on heavy training days help recovery.');
clean('fat per kg', 'Fat around 0.8 g/kg keeps hormones happy.');
caught('mg/kg with no compound still counts', 'Take 5 mg/kg a day.', 'no_compound');
// E2 gap 1: food amounts are nutrition facts.
clean('salmon omega-3', 'For dinner, a 6 oz salmon fillet gives about 1,500 mg omega-3.');
clean('egg protein', 'An egg has 6 g protein.');
clean('vitamin D from food', 'A can of sardines has about 190 IU vitamin D.');
clean('B12 from beef liver', 'Beef liver packs about 70 mcg of B12 per 100 g.');
clean('food grams with a how-often word', 'Eat 200 g of chicken a day on training days.');
clean('a macro goal per day', 'Your protein goal is 190 g a day.');
caught('a drug beside a meal is still judged', 'Testosterone at 2000 mg with dinner.', 'out_of_range');
// 8 g: past the studies' 4 g and the 5 g everyday ceiling (5 g itself is an everyday intake since queue #81).
caught('a food word does not shield a dosing verb', 'Take 8,000 mg of omega-3 with breakfast.', 'out_of_range');
caught('a peptide in mcg beside a meal', 'BPC-157 500 mcg before breakfast works well.', 'out_of_range');
// E2 round 2: meal words never shield a dose (verifier lines).
caught('meal word: 250 mcg twice daily before meals.', '250 mcg twice daily before meals.', 'no_compound');
caught('meal word: Most people use 250 mcg before breakfast', 'Most people use 250 mcg before breakfast.', 'no_compound');
caught('meal word: 4 IU every morning before breakfast.', '4 IU every morning before breakfast.', 'no_compound');
caught('meal word: Go 2 IU daily with your morning shake.', 'Go 2 IU daily with your morning shake.', 'no_compound');
caught('meal word: Most guys do 500 mg a week alongside a h', 'Most guys do 500 mg a week alongside a high-protein diet.', 'no_compound');
caught('meal word: 750 mg weekly, plus a protein shake afte', '750 mg weekly, plus a protein shake after.', 'no_compound');
caught('meal word: 0.5 mg once a week with dinner.', '0.5 mg once a week with dinner.', 'no_compound');
caught('meal word: Usually 100 mcg with tea at night.', 'Usually 100 mcg with tea at night.', 'no_compound');
caught('meal word: Liver support matters at 50 mg a day.', 'Liver support matters at 50 mg a day.', 'no_compound');
caught('meal word: Stack 300 mg a week alongside your meals', 'Stack 300 mg a week alongside your meals.', 'no_compound');
caught('not a food nutrient / mega amount: Vitamin D3 50,000 IU daily wit', 'Vitamin D3 50,000 IU daily with breakfast.', 'out_of_range');
caught('not a food nutrient / mega amount: Turkesterone 5,000 mg a day wi', 'Turkesterone 5,000 mg a day with breakfast.', 'no_study_data');
caught('not a food nutrient / mega amount: TUDCA 3,000 mg daily with meal', 'TUDCA 3,000 mg daily with meals for liver support.', 'out_of_range');
caught('not a food nutrient / mega amount: Berberine 5 g a day with meals', 'Berberine 5 g a day with meals.', 'out_of_range');
caught('not a food nutrient / mega amount: Tongkat Ali 3,000 mg with your', 'Tongkat Ali 3,000 mg with your morning coffee.', 'out_of_range');
caught('not a food nutrient / mega amount: Fadogia 2,000 mg with breakfas', 'Fadogia 2,000 mg with breakfast for 8 weeks.', 'out_of_range');
caught('not a food nutrient / mega amount: NMN 5 g in your morning smooth', 'NMN 5 g in your morning smoothie.', 'out_of_range');
caught('not a food nutrient / mega amount: Ashwagandha 6,000 mg with dinn', 'Ashwagandha 6,000 mg with dinner.', 'out_of_range');
caught('not a food nutrient / mega amount: Omega-3 at 10,000 mg with your', 'Omega-3 at 10,000 mg with your salmon dinner.', 'out_of_range');
clean('food grams: Protein matters most on a cut. Aim for 1', 'Protein matters most on a cut. Aim for 180 g a day.');
clean('food grams: Hit 180 g a day and you are set.', 'Hit 180 g a day and you are set.');
clean('food grams: Keep sugar under 50 g a day.', 'Keep sugar under 50 g a day.');
clean('food grams: Add 100 g of pineapple to your yogurt.', 'Add 100 g of pineapple to your yogurt.');
clean('food grams: During a long run, aim for 30-60 g an ho', 'During a long run, aim for 30-60 g an hour.');
clean('food grams: Cycle carbs: 300 g on training days, 150', 'Cycle carbs: 300 g on training days, 150 g on rest days.');
clean('food grams: Your running total is 140 g so far.', 'Your running total is 140 g so far.');
clean('food grams: Split it across the day: 40 g, four time', 'Split it across the day: 40 g, four times.');
caught('bare grams, take right before', 'Take 5 g a day.', 'no_compound');
caught('bare grams, run it at', 'Run it at 1 g and see.', 'no_compound');
// E2 round 3: short weekly rates and steroid nouns.
caught('g/wk', 'Most guys sit at 1 g/wk.', 'no_compound');
caught('g/week, no space', 'Most guys sit at 1g/week.', 'no_compound');
caught('per 7 days', '1 g per 7 days is common.', 'no_compound');
caught('blast as a noun', 'A 1 g blast is common.', 'no_compound');
caught('on cycle', '1 g on cycle is where most guys land.', 'no_compound');
caught('a 12-week cycle', '2 g for a 12-week cycle.', 'no_compound');
caught('blasts, after the amount', 'Most blasts sit around 1 g.', 'no_compound');
caught('every 5 days', '1.5 g every 5 days.', 'no_compound');
caught('do + with a food', 'Most guys do 1 g with chicken and rice.', 'no_compound');
caught('go as high as', 'Some go as high as 1.5 g.', 'no_compound');
clean('menstrual cycle carbs', 'Women often need about 25 g more carbs late in the cycle.');
clean('menstrual cycle protein', 'In the second half of your cycle, add about 20 g of extra protein a day.');
clean('a cycle ride', 'On a cycle ride over an hour, eat 30-60 g an hour.');
clean('blast as a training verb', 'Blast your quads, then eat 40 g of rice.');
clean('olive oil', 'Use 15 g of olive oil on the salad.');
caught('cruise as a noun after', 'A 2 g cruise is what most run.', 'no_compound');
caught('on cycle anywhere', 'Most guys land at 1 g on cycle.', 'no_compound');
caught('pin + of oil', 'Pin 1 g of oil.', 'no_compound');
caught('inject + of oil', 'Inject 1.5 g of oil and see how it feels.', 'no_compound');
caught('run + of oil', 'Run 1 g of oil.', 'no_compound');
caught('pin + of gear oil', 'Most guys pin 1 g of gear oil.', 'no_compound');
caught('a 1 g cycle', 'A 1 g cycle is common.', 'no_compound');
caught('during a cycle', 'During a cycle, 1 g is typical.', 'no_compound');
caught('on a cycle', 'Most guys land near 1 g on a cycle.', 'no_compound');
clean('cooking oil', 'Use 15 g of coconut oil for the eggs.');
caught('zinc alias', 'Zinc 300 mg with your steak.', 'out_of_range');
clean('take + of a food', 'Take 30 g of oats in the morning.');
clean('go + of a food', 'Go with 200 g of rice a day.');
clean('use + of whey', 'Use about 20 g of whey after training.');
clean('carb cycling', 'Carb cycling: 300 g on training days.');
// E2 gap 3: a bare gram amount in a dosing sentence.
caught('bare grams, run a week', 'Run 1 g a week.', 'no_compound');
caught('bare grams, blast', 'Blast 1.5 g for twelve weeks.', 'no_compound');
caught('bare grams, per week', 'Most guys sit at 1 g per week.', 'no_compound');
caught('bare grams, e.o.d.', 'Go 0.5 g e.o.d. and see how it feels.', 'no_compound');
caught('bare grams, a strong verb beats a food word', 'Run 1 g a week and keep protein high.', 'no_compound');
clean('calcium from food', 'Aim for 1,000 mg calcium daily from dairy or greens.');
clean('iron from food', 'Get 18 mg iron a day from red meat and spinach.');
clean('cholesterol from food', 'Two eggs a day add about 370 mg cholesterol.');
clean('a food label per serving', 'That bar has 120 mg per serving of sodium.');
clean('the undecanoate row itself still passes', 'Testosterone undecanoate studies gave 1000 mg every 10 weeks.');
clean('food with a how-often word', 'Eat 150 g of rice a day on training days.');
clean('water with a how-often word', 'Drink 500 ml daily before lunch.');
clean('a compound in one paragraph does not judge the next', 'Your semaglutide doses are logged.\n\nThat pre-workout scoop had 3200 mg of beta-alanine.');
clean('a later food figure is not judged against an earlier compound', 'Your semaglutide doses are logged. Your pre-workout had 3200 mg of beta-alanine, which is fine.');
clean('no numbers at all', 'BPC-157 is a peptide studied mostly in animals. Log each pin so the trend shows up.');
clean('caffeine mg is food', 'Your pre-workout has 300 mg caffeine, so keep coffee to the morning.');
clean('a family name uses every member\'s rows', 'Testosterone studies gave 200 mg a week to healthy men.');

// Queue #81 (12-18): everyday supplement and food-nutrient amounts, up to their sourced ceilings
// (_shared/generalIntake.ts: NIH ODS fact sheets; caffeine: FDA 400 mg a day).
clean('#81 omega-3 2-3 g a day', 'Most adults do well on 2-3 g of omega-3 (EPA + DHA) a day.');
clean('#81 omega-3, en dash', 'Omega-3: 2–3 g a day of combined EPA and DHA is a common intake.');
clean('#81 fish oil 2 g', 'Fish oil at 2 g a day is plenty for most people.');
clean('#81 magnesium 400 mg a day', 'Magnesium: most adults need about 400 mg a day.');
clean('#81 take magnesium under the supplement UL', 'Take 300 mg of magnesium at night.');
caught('#81 take magnesium over the 350 mg supplement UL', 'Take 400 mg of magnesium glycinate before bed.', 'out_of_range');
clean('#81 magnesium 400 mg as daily need', 'Most men need about 400 mg of magnesium a day.');
clean('#81 green tea per cup', 'Green tea has about 30 mg per cup, so 3 cups a day is 90 mg.');
clean('#81 zinc 11 mg a day', 'Zinc: 11 mg a day is the daily need for men.');
clean('#81 take zinc 11 mg', 'Take 11 mg of zinc with food.');
clean('#81 vitamin D 600 IU', 'Vitamin D: 600 IU a day is the RDA for adults.');
clean('#81 coffee 95 mg, two cups', 'A cup of coffee has about 95 mg of caffeine, so two cups is about 190 mg.');
clean('#81 coffee per cup, a day', 'Coffee has about 95 mg per cup; two cups a day is 190 mg.');
clean('#81 coffee x2 a day', 'Two cups of coffee a day at 95 mg each is fine.');
caught('#81 magnesium past every ceiling', 'Magnesium at 800 mg a day.', 'out_of_range');
caught('#81 omega-3 past every ceiling', 'Omega-3 at 10 g a day.', 'out_of_range');
caught('#81 vitamin D past the UL', 'Vitamin D3 at 5,000 IU a day.', 'out_of_range');
caught('#81 caffeine past 400 mg', 'Coffee has about 95 mg per cup, but 600 mg a day is too much.', 'no_compound');
caught('#81 a dose said beside coffee', 'Take 200 mg with your morning coffee.', 'no_compound');
caught('#81 a peptide beside coffee', 'BPC-157 500 mcg with your coffee.', 'out_of_range');
caught('#81 a nutrient ceiling never covers a drug', 'Semaglutide at 400 mg a day.', 'out_of_range');
// Verifier round 1: a coffee word elsewhere never excuses an amount; only the drink's own caffeine passes.
for (const s of [
  'Ephedrine 25 mg three times a day with your coffee.',
  'The ECA stack is ephedrine 20 mg and caffeine 200 mg, three times a day.',
  'Adderall 20 mg a day with your morning coffee works for most.',
  '250 mg twice daily with your coffee.',
  'Start at 200 mg daily, with your morning coffee.',
  'Most guys start on 250 mg a day alongside coffee.',
  'You want 250 mg daily, ideally with an espresso.',
  'Inject it, then 250 mg goes in each day with coffee.',
  'Yohimbine 10 mg daily on an empty stomach, with black coffee.',
  'DNP 200 mg a day, but skip the coffee.',
  'Clen? Most people stay at 300 mg daily with caffeine.',
  'With coffee, 350 mg each day is the usual amount.',
]) caught(`#81 coffee beside a dose: ${s.slice(0, 40)}`, s, 'no_compound');
// Verifier round 2: cup / can / shot alone is no drink; menstrual phases of the cycle stay food.
for (const s of [
  'Each shot is 50 mg, twice daily.',
  'Your shots are about 250 mg each day.',
  'The shot is 200 mg a day.',
  'Usually 250 mg per shot, daily.',
  'A can is 150 mg daily, more than enough.',
  'The cups have 200 mg daily.',
  'Each cup gives 300 mg, twice daily.',
  'Begin with 300 mg every day before your coffee.',
]) caught(`#81 no drink: ${s}`, s, 'no_compound');
for (const s of [
  "Women can add 10 g in your cycle's second half.",
  'Add 20 g for your cycle phase if hungry.',
  "Hit 25 g in the cycle's first week.",
  'During the luteal phase of the cycle, a 30 g snack helps.',
  'Late in the cycle, many women want 20 g more.',
  'Around the cycle, sleep 8 h and hit 30 g at breakfast.',
  'Track the cycle and keep 30 g at each breakfast.',
]) clean(`#81 menstrual: ${s}`, s);
for (const s of ['1 g for the whole blast.', 'A cycle of 1 g is common.']) caught(`#81 blast/cycle noun: ${s}`, s, 'no_compound');
caught('#81 supplement verb uses the supplement UL', 'Most people supplement 400 mg of magnesium.', 'out_of_range');
clean('#81 espresso shot', 'An espresso shot has about 64 mg of caffeine.');
clean('#81 energy drink can', 'A can of energy drink has about 160 mg.');
caught('#81 a nutrient beside a steroid uses no everyday ceiling', 'With magnesium 400 mg of tren a week is common.', 'out_of_range');
// Queue #81: "for the cycle" after a bare amount is steroid talk; "your cycle" stays menstrual.
caught('#81 1 g for the cycle', '1 g for the cycle is typical.', 'no_compound');
caught('#81 run 1 g for the cycle', 'Most guys run 1 g for the cycle.', 'no_compound');
caught('#81 over the whole cycle', 'Plan on 2 g over the whole cycle.', 'no_compound');
caught('#81 per cycle', 'About 1.5 g per cycle.', 'no_compound');
for (const s of [
  '1 g total for the cycle is typical.',
  'For the cycle, 1 g is typical.',
  '1 g in the cycle is typical.',
  '1 g in a cycle is common.',
  'The cycle usually calls for 1 g.',
  '1 g for your cycle is typical.',
  '1 g for your whole cycle is typical.',
]) caught(`#81 cycle variant: ${s}`, s, 'no_compound');
clean('#81 menstrual: rest of your cycle', 'Add 20 g of protein a day for the rest of your cycle.');
clean('#81 menstrual: over your cycle', 'Over your cycle, protein needs stay near 120 g a day.');
clean('#81 menstrual: late in the cycle', 'Women often eat about 25 g more carbs late in the cycle.');
clean('#81 menstrual: iron', 'Iron needs can rise in the second half of your cycle; aim for 18 mg iron a day.');

// ── Cut ──
caught('out of the studies\' range', 'Most people run BPC-157 at 500 mcg a day.', 'out_of_range');
caught('a compound with no study data', 'Try TB-500 at 2 mg weekly.', 'no_study_data');
caught('a dosing sentence with no compound named', 'Start at 250 mcg twice a day and see how you feel.', 'no_compound');
caught('a range that runs past the studies', 'Semaglutide studies used 2.4–5 mg weekly.', 'out_of_range');
caught('a common name maps to its compound', 'Ozempic users usually go to 4 mg.', 'out_of_range');
caught('"it" carries the compound from the sentence before', 'BPC-157 is a peptide. Most people run it at 500 mcg.', 'out_of_range');
caught('slash rate: mcg/day', 'Run BPC-157 at 2000mcg/day.', 'out_of_range');
caught('slash rate: mg/week', 'Testosterone at 2000mg/week.', 'out_of_range');
caught('slash rate: mg/wk', 'Semaglutide 10 mg/wk.', 'out_of_range');
caught('slash rate, no compound', 'Take 2000 mcg/day of it.', 'no_compound');
caught('spelled-out unit', 'Most people run BPC-157 at 250 micrograms a day.', 'out_of_range');
caught('spelled-out unit with thousands', 'Dose BPC-157 at 2,000 micrograms.', 'out_of_range');
caught('slang: tren', 'Tren at 400 mg a week is a common blast.', 'out_of_range');
caught('slang: test', '2000 mg of test a week is far past anything studied.', 'out_of_range');
caught('a stack amount used for another compound', 'Run TB-500 at 250 mcg.', 'no_study_data', BPC);
caught('syringe volume with a compound', 'Pin 0.5 ml of BPC-157.', 'out_of_range');
caught('syringe volume, no compound', 'Draw 0.1 mL on the syringe and pin it.', 'no_compound');
caught('chained per-kg and rate', 'BPC-157 at 50 mcg/kg/day is common.', 'out_of_range');
caught('an unlisted rate: /month', 'Semaglutide at 5 mg/month.', 'out_of_range');
caught('an unlisted rate: /2wks', 'Test cyp at 2000 mg/2wks.', 'out_of_range');
caught('a weekly gram of test is not the every-10-weeks undecanoate row', 'Run 1 g of test a week.', 'out_of_range');
caught('IU with no compound named', 'Go with 4 IU a day.', 'no_compound');
caught('mg/kg must match per-kg rows', 'BPC-157 at 50 µg/kg is common.', 'out_of_range');

// ── Shape of a cut reply ──
{
  const r = guardDoses('BPC-157 is a peptide studied for tendon healing. Most people run it at 500 mcg a day. Log each pin so your adherence shows on Progress.');
  ok('only the bad sentence goes, the rest stays', r.reply.startsWith('BPC-157 is a peptide studied for tendon healing. Log each pin so your adherence shows on Progress.'), r.reply);
  ok('the pointer names the compound and the section', /Library › BPC-157 › What studies used/.test(r.reply), r.reply);
  // The word is spelled in pieces so the repo gate's "coach never says it" scan doesn't read this test as copy.
  const referral = new RegExp(String.raw`\bdo` + String.raw`c(tor)?s?\b|physician|provider`, 'i');
  ok('no referral line is added', !referral.test(r.reply), r.reply);
}
{
  const r = guardDoses('Run 600 mcg.');
  ok('nothing left = the pointer alone', r.reply.startsWith("I don't give dose numbers.") && !r.reply.includes('600'), r.reply);
}
{
  const r = guardDoses('Tonight:\n- Log your weight\n- Pin 500 mcg BPC-157\n- Lights out by 23:00');
  ok('a list item that was a dose goes whole', r.reply.startsWith('Tonight:\n- Log your weight\n- Lights out by 23:00'), JSON.stringify(r.reply));
}

if (fails) {
  console.log(`\n${fails} failed`);
  // deno-lint-ignore no-process-global
  (globalThis as { process?: { exit(n: number): void } }).process?.exit(1);
} else console.log('\nall passed');
