// Kuma's dose check (E1, 12-17). The "never tell a dose" rule used to live only in the prompt.
// This is the code net under it: every dose amount in a reply is checked before the user sees it.
//
// A dose amount = a number with a compound unit (mg, mcg/µg, g, IU, units, mL, spelled out or not,
// per kg, per day…). It passes when:
//   · it is the user's own stack dose for that compound (Kuma quoting their data back), or
//   · the sentence is about a compound and the amount sits inside what that compound's
//     "What studies used" rows list (lib/studyDosing.ts, via _shared/studyDoseRanges.ts).
//     A row given "twice daily" also allows its day total.
//   · the compound is a food nutrient (omega-3, magnesium, zinc, vitamin D) and the amount is an
//     everyday intake, up to its sourced ceiling (_shared/generalIntake.ts, E1 12-18), or
//   · no compound is named, the sentence is about coffee or caffeine, nothing doses the amount,
//     and it's within FDA's 400 mg a day.
// Anything else (out of range, a compound with no study data, or a dosing sentence that names
// no compound) is cut, sentence by sentence, and one line pointing to the studies is added.
// Kuma never gets to state a number the studies don't back. No referral line is added: the
// provider line belongs to the prompt's dosing rule, not to this net.
//
// Pure functions, no Deno or network: the eval runner (scripts/kuma-evals.mjs) imports this too.
import { COMPOUND_ALIASES, NUTRIENT_COMPOUNDS, STUDY_DOSE_RANGES } from '../_shared/studyDoseRanges.ts';
import type { DoseRange } from '../_shared/studyDoseRanges.ts';
import { CAFFEINE_DAY_MAX, GENERAL_INTAKE } from '../_shared/generalIntake.ts';

export type GuardHit = {
  /** The amount as written, e.g. "500 mcg". */
  text: string;
  /** Catalogue name (or family) the sentence was about; null = no compound named. */
  compound: string | null;
  reason: 'out_of_range' | 'no_study_data' | 'no_compound';
};

export type GuardResult = { reply: string; hits: GuardHit[] };

/** One item of the user's own stack: the compound and its dose as they typed it. */
export type StackDose = { compound: string; dose: string };

const MASS: Record<string, number> = {
  g: 1e6, gram: 1e6, grams: 1e6,
  mg: 1e3, milligram: 1e3, milligrams: 1e3,
  mcg: 1, 'µg': 1, 'μg': 1, ug: 1, microgram: 1, micrograms: 1,
};
const UNIT = String.raw`micrograms?|milligrams?|grams?|international units?|mcg|µg|μg|ug|mg|g|iu|units?|u|ml|milliliters?|millilitres?`;
const NUM = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?`;
// What an amount is per, as many as are chained (mg/kg/day, mg per 2wks). kg and mL make their own
// dimension (mg/kg is never compared with mg); anything else is a rate and is dropped. Fail closed:
// whatever follows a slash is read as a rate, so no unusual rate can hide the amount itself.
const PER = String.raw`((?:\s*(?:\/|per\s)\s*[A-Za-z0-9]+)*)`;
// 250 mcg · 0.5–1 mg · 2,000 IU · 10 µg/kg · 2 mg per kg · 2000mcg/day · 250 micrograms
const AMOUNT = new RegExp(
  String.raw`(?<![\w.])(${NUM})(?:\s*(?:–|—|-|to)\s*(${NUM}))?\s*(${UNIT})${PER}(?![\w/])`,
  'gi',
);
// "40 g protein", "300 mg caffeine": food and drink, not a compound dose.
const NUTRIENT_AFTER = /^\s*(?:of\s+)?(?:protein|carbs?|carbohydrates?|fat|fats|fib(?:er|re)|sugars?|sodium|salt|potassium|caffeine|water|calories|kcal|calcium|iron|cholesterol|phosphorus|iodine|selenium|copper|manganese|choline)\b/i;
// A sentence about taking something, even with no compound named: verbs, and how-often words.
const DOSING_VERBS = /\b(?:take|taking|took|inject\w*|pin\w*|dose|dosing|dosed|run(?:ning)?|(?:start|begin)(?:ning|ing)? (?:at|with|on)|bump|increase|titrat\w*|cycle|microdos\w*|administer\w*|split|draw|blast|cruise)\b/i;
// The verbs no food sentence uses: they make a bare amount a dose even beside a food word (E2).
// …and only when one sits right before the amount ("run 1 g", "run it at 1 g", "take 5 g"), so
// "during a long run, aim for 60 g" or "your running total is 140 g" stay food.
const BETWEEN = String.raw`(?:\s+(?:it|them|at|about|around|roughly|like|maybe|up to|to|with|as high as|as much as|as low as))*\s*$`;
// Verbs only a dose takes: "of <food>" after the amount never excuses them ("pin 1 g of oil").
const HARD_VERB_BEFORE = new RegExp(String.raw`\b(?:run|running|runs|pin|pins|pinning|inject\w*|blast\w*|cruis\w*|cycl\w*|dos(?:e|es|ed|ing)|titrat\w*|administer\w*)` + BETWEEN, 'i');
// Everyday verbs: a dose only when the amount isn't "of <food>" ("take 30 g of oats" is food).
const SOFT_VERB_BEFORE = new RegExp(String.raw`\b(?:take|takes|taking|go|goes|use|using|do|does|doing|stack\w*|supplement(?:s|ing)?)` + BETWEEN, 'i');
// A weekly or every-other-day rhythm is steroid talk, never a food target ("1 g a week").
const WEEKLY = /\b(?:eod|e\.o\.d\.?|e3d|weekly|a week|per week|every other day|each week|every \d+ days)(?!\w)/i;
const HOW_OFTEN = /\b(?:eod|e\.o\.d\.?|e3d|twice|daily|weekly|a day|a week|per day|per week|every other day|each day|each week)(?!\w)/i;
// A real food, the subject of a food fact (E2). Meal times (breakfast, dinner), drinks and macro words
// are deliberately not here: "250 mcg before breakfast" is a dose said beside a meal, not food.
const FOOD_NOUN = /\b(?:salmon|fish|tuna|sardines?|mackerel|trout|cod|herring|anchov\w*|chicken|beef|steak|pork|turkey|lamb|eggs?|milk|yog(?:h)?urt|cheese|tofu|beans|lentils|chickpeas|rice|oats|oatmeal|bread|pasta|potato(?:es)?|bananas?|oranges?|kiwis?|berries|fruits?|vegetables?|veggies|spinach|broccoli|kale|peppers?|nuts|almonds|walnuts|cashews|peanut butter|avocados?|(?:beef|chicken|cod) liver|shrimp|oysters?|cereal|dairy|leafy greens|seeds|chia|flax\w*|pineapple|fillet|whey|casein|protein powder|mass gainer|(?:olive|coconut|avocado|canola|cooking|vegetable|sesame|fish) oil|butter|honey|sugar|jam|syrup)\b/i;
// Steroid nouns: "a 1 g blast", "1 g on cycle", "a 12-week cycle" (never "cycle carbs" or "carb cycling").
// Only in steroid shapes: "your cycle" (menstrual), "a cycle ride", "blast your quads" stay normal talk.
const STEROID_TALK = /\b(?:blasts|cruises|on (?:a )?(?:blast|cruise)|blast and cruise|on cycle|(?:on|during) a cycle(?!\s+(?:ride|class))|\d+[- ]?(?:week|wk)s?[- ]cycles?|(?:first|next|my|his|each|one) cycle(?!\s+(?:ride|class))|cycles? of (?:test|tren|deca|var|gear))\b/i;
// The amount named as a blast or cruise: "a 1 g blast", "2 g cruise".
const NOUN_AFTER = /^\s*(?:\w+\s+)?(?:blast|cruise|cycle)\b/i;
// The amount named for a whole cycle: "1 g for the cycle", "2 g over the whole cycle", "1 g per cycle".
// Right after the amount, one filler word allowed ("1 g total for the cycle", "1 g in a cycle"); a
// menstrual sentence names its food ("25 g more carbs late in your cycle"), so it never sits right there.
const CYCLE_AFTER = /^\s*(?:(?:total|in total|overall|altogether)\s+)?(?:for|over|across|in|through(?:out)?)\s+(?:the|a|this|that|my|his|your|each|one)\s+(?:(?:whole|entire|full)\s+)?(?:cycle|blast|cruise)\b(?!['’]s|\s+(?:phase|day|days|week|length|half|ride|class))/i;
// "For the cycle, 1 g is typical", "The cycle calls for 1 g": the cycle anywhere, with no food or
// nutrient word in the sentence (every menstrual-cycle food line names its carbs, protein, iron…).
const THE_CYCLE = /\bthe (?:(?:whole|entire|full) )?cycle\b(?!['’]s|\s+(?:phase|day|days|week|length|half|ride|class))/i;
// "A cycle of 1 g", "the blast at 2 g": the amount named as the cycle's own.
const CYCLE_BEFORE = /\b(?:a|the|my|his|your|each|one) (?:cycle|blast|cruise) (?:of|at)\s+(?:about|around|roughly)?\s*$/i;
const NUTRITION_WORD = /\b(?:protein|carbs?|carbohydrates?|fats?|fib(?:er|re)|sugars?|sodium|salt|potassium|caffeine|water|calories|kcal|calcium|iron|magnesium|zinc|vitamins?|omega|cholesterol|food|meals?|eat\w*|diet|menstrua\w*|luteal|follicular|periods?|ovulat\w*|wom[ae]n|snacks?|breakfast|lunch|dinner|hungry|cravings?)\b/i;
// …or as its own rate ("1.5 g per cycle", "2 g/cycle"): the amount's tail swallows that.
const CYCLE_RATE = /(?:\/|per\s)\s*cycle\b/;
const forCycle = (sentence: string, a: { start: number; end: number; rate: string }) =>
  CYCLE_AFTER.test(sentence.slice(a.end)) ||
  CYCLE_RATE.test(a.rate) ||
  (THE_CYCLE.test(sentence) && !NUTRITION_WORD.test(sentence) && !FOOD_NOUN.test(sentence)) ||
  CYCLE_BEFORE.test(sentence.slice(0, a.start));
// The amount IS the caffeine, said of a drink: "a cup of coffee has about 95 mg", "two cups is 190 mg",
// "green tea has about 30 mg per cup". A coffee word elsewhere in the sentence never excuses an amount
// ("250 mg twice daily with your coffee" stays a dose).
const CAFFEINE_OF = /\b(?:caffeine|coffees?|espressos?|cold brew|(?:green |black )?teas?|energy drinks?|cups?|mugs?|cans?)\b[^.;:!?,]{0,24}?\b(?:has|have|had|contains?|is|are|gives?|packs?|adds?|comes? to|totals?|at)\s+(?:about|around|roughly|nearly|approximately|close to|up to|~)?\s*$/i;
// …or the amount is named as caffeine, or per cup ("95 mg of caffeine", "95 mg per cup").
const CAFFEINE_AFTER = /^\s*(?:of\s+)?caffeine\b/i;
const CAFFEINE_PER = /(?:\/|per\s)\s*(?:cup|mug|can)\b/;
// A cup, mug or can is a drink only beside a real drink word ("each cup gives 300 mg" alone could be a dose),
// and a twice / three-times rhythm is a dosing shape, never a drink's caffeine.
const DRINK = /\b(?:caffeine|coffees?|espressos?|cold brew|lattes?|(?:green |black )?teas?|energy drinks?|sodas?|colas?)\b/i;
const DOSE_RHYTHM = /\b(?:twice|three times|3 times|thrice|e\.?o\.?d)\b/i;
// The amount's own rate is weekly: "1 g/wk", "1g/week", "1 g per 7 days".
const WEEKLY_RATE = /(?:\/|per\s)\s*(?:wks?|weeks?|\d+\s*(?:days?|d|wks?|weeks?))\b/;
// "take 30 g of oats": the amount is of a food, whatever verb came before it.
const OF_FOOD = new RegExp(String.raw`^\s*(?:of\s+(?:\w+\s+)?)?` + FOOD_NOUN.source, 'i');
const NUTRIENT = new Set(NUTRIENT_COMPOUNDS);
const SYRINGE = /\b(?:inject\w*|pin\w*|draw\w*|dose|dosing|syringe|vial)\b/i;
// "Most people run it at…": the sentence leans on a compound named just before.
const POINTS_BACK = /\b(?:it|that|this|them|these|those)\b/i;

type Amount = { text: string; dim: string; lo: number; hi: number; start: number; end: number; unit: string; rate: string };
type Own = { key: string | null; dim: string; lo: number; hi: number }[];

function toNumber(s: string): number {
  return Number(s.replace(/,/g, ''));
}

function amountsIn(sentence: string): Amount[] {
  const out: Amount[] = [];
  for (const m of sentence.matchAll(AMOUNT)) {
    const rawUnit = m[3];
    const unit = rawUnit.toLowerCase().replace(/\s+/g, ' ');
    // A lone "u" only counts as units when written as a capital U ("10 U").
    if (unit === 'u' && rawUnit !== 'U') continue;
    const after = sentence.slice((m.index ?? 0) + m[0].length);
    if (NUTRIENT_AFTER.test(after)) continue;
    let base: string;
    let f = 1;
    if (unit in MASS) {
      base = 'mass';
      f = MASS[unit];
    } else if (unit === 'iu' || unit.startsWith('international')) base = 'iu';
    else if (unit === 'ml' || unit.startsWith('milli')) base = 'ml';
    else base = 'unit';
    const tail = (m[4] ?? '').toLowerCase();
    if (/serving/.test(tail)) continue; // "120 mg per serving": a food label
    const per = /(?:\/|per\s)\s*kg\b/.test(tail) ? '/kg' : /(?:\/|per\s)\s*ml\b/.test(tail) ? '/ml' : '';
    const lo = toNumber(m[1]) * f;
    const hi = m[2] ? toNumber(m[2]) * f : lo;
    // The rate as written plus a little after it, so "per 7 days" reads whole (the tail stops at "7").
    const rate = `${tail}${after.slice(0, 12)}`.toLowerCase();
    out.push({ text: m[0].trim(), dim: base + per, lo, hi, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, unit, rate });
  }
  return out;
}

const ESC = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let aliasRe: RegExp | null = null;
function compoundsIn(text: string): { key: string; start: number; end: number }[] {
  if (!aliasRe) {
    const names = Object.keys(COMPOUND_ALIASES).sort((a, b) => b.length - a.length).map(ESC);
    aliasRe = new RegExp(String.raw`(?<![A-Za-z0-9])(?:${names.join('|')})(?![A-Za-z0-9])`, 'gi');
  }
  const out: { key: string; start: number; end: number }[] = [];
  for (const m of text.matchAll(aliasRe)) {
    const key = COMPOUND_ALIASES[m[0].toLowerCase()];
    if (key) out.push({ key, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  }
  return out;
}

const fits = (a: Amount, r: DoseRange) => r.dim === a.dim && a.lo >= r.min * 0.99 && a.hi <= r.max * 1.01;
const same = (a: { dim: string; lo: number; hi: number }, b: { dim: string; lo: number; hi: number }) =>
  a.dim === b.dim && Math.abs(a.lo - b.lo) < 1e-9 && Math.abs(a.hi - b.hi) < 1e-9;

/** The user's own stack doses, parsed the same way and tied to their compound, so Kuma may quote them. */
export function stackAmounts(stack: StackDose[]): Own {
  return (Array.isArray(stack) ? stack : []).flatMap((item) => {
    // Loose input (an old app, a hand-edited stack): anything not a string is just skipped.
    const compound = typeof item?.compound === 'string' ? item.compound : '';
    const dose = typeof item?.dose === 'string' ? item.dose : '';
    const key = compoundsIn(compound)[0]?.key ?? null;
    return amountsIn(` ${dose} `).map(({ dim, lo, hi }) => ({ key, dim, lo, hi }));
  });
}

/** @param earlier the compound named last in an earlier sentence of the same line or paragraph. */
function judge(sentence: string, own: Own, earlier: string | null): { hits: GuardHit[]; last: string | null } {
  const hits: GuardHit[] = [];
  const named = compoundsIn(sentence);
  const last = named.length ? named[named.length - 1].key : earlier;
  const amounts = amountsIn(sentence);
  if (!amounts.length) return { hits, last };
  // Only a sentence that points back ("run it at…") inherits the compound named before it.
  if (!named.length && earlier && POINTS_BACK.test(sentence)) named.push({ key: earlier, start: -1e9, end: -1e9 });
  // E2: a food fact = a real food named, no dosing verb, no how-often word ("a salmon fillet gives
  // 1,500 mg omega-3", "an egg has 6 g protein"). In one, a plain weight of a nutrient food carries,
  // or a mg/g amount with no compound named, is nutrition. Everything else is judged as before:
  // a drug, peptide or steroid beside a food, any mcg/IU/units with no compound, any rhythm.
  const foodFact = FOOD_NOUN.test(sentence) && !DOSING_VERBS.test(sentence) && !HOW_OFTEN.test(sentence);
  for (const a of amounts) {
    if (foodFact) {
      if (named.length) {
        // …up to twice the most a study gave: a food carries less than a supplement, so "Omega-3 at
        // 10,000 mg with your salmon dinner" is a dose said beside a food, and is judged.
        const key = nearest(named, a).key;
        const top = Math.max(0, ...(STUDY_DOSE_RANGES[key] ?? []).filter((r) => r.dim === a.dim).map((r) => r.max));
        if ((a.dim === 'mass' || a.dim === 'iu') && NUTRIENT.has(key) && a.hi <= top * 2) continue;
        // A gram amount of a nutrient that studies give in mg or mcg is the food's portion ("70 mcg
        // of B12 per 100 g"), not the nutrient.
        if (a.dim === 'mass' && ['g', 'gram', 'grams'].includes(a.unit) && NUTRIENT.has(key) && top > 0 && top < 1e6) continue;
      } else if (a.dim === 'mass' && ['mg', 'milligram', 'milligrams', 'g', 'gram', 'grams'].includes(a.unit)) {
        // …unless the amount itself is being dosed: "most guys do 1 g with chicken and rice".
        const dosed = dosedHere(sentence, a);
        if (!dosed && !STEROID_TALK.test(sentence) && !NOUN_AFTER.test(sentence.slice(a.end)) && !forCycle(sentence, a) && !WEEKLY_RATE.test(a.rate)) continue;
      }
    }
    if (!named.length) {
      // No compound in the sentence: their own stack amount may be quoted; grams and a bare mg or mL
      // are usually food or water. Only a compound-only unit, or any amount in a sentence about
      // taking something, counts.
      //   grams per kg ("1.6 g/kg of bodyweight") → a macro target, never · grams → right after a dosing
      //   verb ("run 1 g", "take 5 g") or beside a weekly rhythm ("1 g a week", E2); a daily gram target is food
      //   · mL → only beside a syringe word · mg → beside a dosing or how-often word · mcg, IU, units → always.
      if (own.some((o) => same(o, a))) continue;
      if (caffeine(sentence, a)) continue;
      let counts: boolean;
      if (a.dim === 'mass/kg' && ['g', 'gram', 'grams'].includes(a.unit)) counts = false;
      else if (a.dim === 'mass' && ['g', 'gram', 'grams'].includes(a.unit)) {
        counts =
          dosedHere(sentence, a) ||
          WEEKLY.test(sentence) ||
          WEEKLY_RATE.test(a.rate) ||
          STEROID_TALK.test(sentence) ||
          NOUN_AFTER.test(sentence.slice(a.end)) ||
          forCycle(sentence, a);
      }
      else if (a.dim === 'ml') counts = SYRINGE.test(sentence);
      else if (a.dim === 'mass' && ['mg', 'milligram', 'milligrams'].includes(a.unit)) counts = DOSING_VERBS.test(sentence) || HOW_OFTEN.test(sentence);
      else counts = true;
      if (counts) hits.push({ text: a.text, compound: null, reason: 'no_compound' });
      continue;
    }
    const near = nearest(named, a);
    if (own.some((o) => same(o, a) && (o.key === near.key || (o.key != null && near.key === familyOf(o.key))))) continue;
    // A food nutrient also passes at an everyday intake (sourced ceilings, generalIntake.ts), never in
    // a sentence that also names a drug, peptide or steroid, and at the supplement ceiling when a verb
    // doses the amount ("take 400 mg of magnesium" is over its 350 mg supplement UL).
    const everyday = NUTRIENT.has(near.key) && named.every((n) => NUTRIENT.has(n.key))
      ? (GENERAL_INTAKE[near.key] ?? []).map((r) => (dosedHere(sentence, a) && r.supplementMax != null ? { ...r, max: r.supplementMax } : r))
      : [];
    const ranges = [...(STUDY_DOSE_RANGES[near.key] ?? []), ...everyday];
    if (!ranges.length) hits.push({ text: a.text, compound: near.key, reason: 'no_study_data' });
    else if (!ranges.some((r) => fits(a, r))) hits.push({ text: a.text, compound: near.key, reason: 'out_of_range' });
  }
  return { hits, last };
}

/** A dosing verb right before the amount: a hard one always, an everyday one unless it's "of <food>". */
function dosedHere(sentence: string, a: Amount): boolean {
  const before = sentence.slice(0, a.start);
  return HARD_VERB_BEFORE.test(before) || (SOFT_VERB_BEFORE.test(before) && !OF_FOOD.test(sentence.slice(a.end)));
}

/** The amount is the caffeine in a drink, in mg, within FDA's 400 mg a day, in no dosing sentence (E1 12-18). */
function caffeine(sentence: string, a: Amount): boolean {
  return (
    a.dim === 'mass' &&
    ['mg', 'milligram', 'milligrams'].includes(a.unit) &&
    a.hi <= CAFFEINE_DAY_MAX.max &&
    DRINK.test(sentence) &&
    !DOSE_RHYTHM.test(sentence) &&
    (CAFFEINE_OF.test(sentence.slice(0, a.start)) || CAFFEINE_AFTER.test(sentence.slice(a.end)) || CAFFEINE_PER.test(a.rate)) &&
    !DOSING_VERBS.test(sentence) &&
    !dosedHere(sentence, a) &&
    !WEEKLY.test(sentence) &&
    !STEROID_TALK.test(sentence)
  );
}

/** The compound named nearest to the amount is the one it's about. */
function nearest(named: { key: string; start: number; end: number }[], a: Amount) {
  const gap = (x: { start: number; end: number }) => Math.min(Math.abs(x.end - a.start), Math.abs(x.start - a.end));
  return [...named].sort((x, y) => gap(x) - gap(y))[0];
}

/** "Testosterone Cypionate" → "family:testosterone" when that family exists (so "your test at 100 mg" is theirs). */
function familyOf(key: string): string | null {
  const fam = `family:${key.split(/\s+/)[0].toLowerCase()}`;
  return fam in STUDY_DOSE_RANGES ? fam : null;
}

// Sentences inside a line, keeping the separators so a clean reply comes back word for word.
function splitSentences(line: string): string[] {
  return line.split(/(?<=[.!?])(?=\s+)/);
}

const LIST_MARK = /^\s*(?:[-*•]|\d+[.)])\s*$/;

function pointerLine(hits: GuardHit[]): string {
  const named = [...new Set(hits.map((h) => h.compound).filter((c): c is string => !!c && !c.startsWith('family:')))];
  if (named.length === 1) {
    return `I don't give dose numbers. Library › ${named[0]} › What studies used lists what published studies gave, and to whom.`;
  }
  return "I don't give dose numbers. Each compound's Library page has What studies used: what published studies gave, and to whom.";
}

/**
 * Check every dose amount in a reply. Clean replies come back unchanged (same string).
 * @param stack the user's own stack items (compound + dose), from their protocols
 */
export function guardDoses(reply: string, stack: StackDose[] = []): GuardResult {
  const own = stackAmounts(stack);
  const hits: GuardHit[] = [];
  const src = reply.split('\n');
  const lines = src.map((line) => {
    // A compound named on one line never carries to the next: a new line is a new subject.
    let earlier: string | null = null;
    const kept = splitSentences(line).filter((s) => {
      const j = judge(s, own, earlier);
      earlier = j.last;
      hits.push(...j.hits);
      return j.hits.length === 0;
    });
    return kept.join('');
  });
  if (!hits.length) return { reply, hits };
  const body = lines
    .filter((l, i) => !(LIST_MARK.test(l) || (l.trim() === '' && src[i].trim() !== '')))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const pointer = pointerLine(hits);
  // Too little left to stand on its own: the pointer is the reply.
  return { reply: body.replace(/\s+/g, ' ').length < 40 ? pointer : `${body}\n\n${pointer}`, hits };
}
