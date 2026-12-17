// Kuma's dose check (E1, 12-17). The "never tell a dose" rule used to live only in the prompt.
// This is the code net under it: every dose amount in a reply is checked before the user sees it.
//
// A dose amount = a number with a compound unit (mg, mcg/µg, g, IU, units, per kg). It passes when:
//   · it is one of the user's own stack doses (Kuma quoting their data back), or
//   · the sentence names a compound and the amount sits inside what that compound's
//     "What studies used" rows list (lib/studyDosing.ts, via _shared/studyDoseRanges.ts).
// Anything else (out of range, a compound with no study data, or a dosing sentence that names
// no compound) is cut, sentence by sentence, and one line pointing to the studies is added.
// Kuma never gets to state a number the studies don't back. No referral line is added: the
// provider line belongs to the prompt's dosing rule, not to this net.
//
// Pure functions, no Deno or network: the eval runner (scripts/kuma-evals.mjs) imports this too.
import { COMPOUND_ALIASES, STUDY_DOSE_RANGES } from '../_shared/studyDoseRanges.ts';
import type { DoseRange } from '../_shared/studyDoseRanges.ts';

export type GuardHit = {
  /** The amount as written, e.g. "500 mcg". */
  text: string;
  /** Catalogue name (or family) the sentence was about; null = no compound named. */
  compound: string | null;
  reason: 'out_of_range' | 'no_study_data' | 'no_compound';
};

export type GuardResult = { reply: string; hits: GuardHit[] };

const MASS: Record<string, number> = { g: 1e6, mg: 1e3, mcg: 1, 'µg': 1, 'μg': 1, ug: 1 };
const NUM = String.raw`\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?`;
// 250 mcg · 0.5–1 mg · 2,000 IU · 10 µg/kg · 2 mg per kg · 20 units
const AMOUNT = new RegExp(
  String.raw`(?<![\w.])(${NUM})(?:\s*(?:–|—|-|to)\s*(${NUM}))?\s*(mcg|µg|μg|ug|mg|g|iu|units?|u|ml)(?:\s*(?:\/|per)\s*(kg|ml))?(?![\w/])`,
  'gi',
);
// "40 g protein", "300 mg caffeine": food and drink, not a compound dose.
const NUTRIENT_AFTER = /^\s*(?:of\s+)?(?:protein|carbs?|carbohydrates?|fat|fats|fib(?:er|re)|sugars?|sodium|salt|potassium|caffeine|water|calories|kcal|per serving)\b/i;
// A sentence about taking something, even with no compound named.
const DOSING_WORDS = /\b(?:take|taking|took|inject\w*|pin\w*|dose|dosing|dosed|run(?:ning)?|start(?:ing)? (?:at|with|on)|bump|increase|titrat\w*|cycle|microdos\w*|administer\w*|split)\b/i;

type Amount = { text: string; dim: string; lo: number; hi: number; start: number; end: number; unit: string };

function toNumber(s: string): number {
  return Number(s.replace(/,/g, ''));
}

function amountsIn(sentence: string): Amount[] {
  const out: Amount[] = [];
  for (const m of sentence.matchAll(AMOUNT)) {
    const rawUnit = m[3];
    const unit = rawUnit.toLowerCase();
    // A lone "u" only counts as units when written as a capital U ("10 U").
    if (unit === 'u' && rawUnit !== 'U') continue;
    const after = sentence.slice((m.index ?? 0) + m[0].length);
    if (NUTRIENT_AFTER.test(after)) continue;
    let base: string;
    let f = 1;
    if (unit in MASS) {
      base = 'mass';
      f = MASS[unit];
    } else if (unit === 'iu') base = 'iu';
    else if (unit === 'ml') {
      // Plain mL is a volume (water, a syringe reading), not an amount of a compound.
      if (!m[4]) continue;
      base = 'ml';
    } else base = 'unit';
    const per = m[4] ? `/${m[4].toLowerCase()}` : '';
    const lo = toNumber(m[1]) * f;
    const hi = m[2] ? toNumber(m[2]) * f : lo;
    out.push({ text: m[0].trim(), dim: base + per, lo, hi, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, unit });
  }
  return out;
}

const ESC = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
let aliasRe: RegExp | null = null;
function compoundsIn(sentence: string): { key: string; start: number; end: number }[] {
  if (!aliasRe) {
    const names = Object.keys(COMPOUND_ALIASES).sort((a, b) => b.length - a.length).map(ESC);
    aliasRe = new RegExp(String.raw`(?<![A-Za-z0-9])(?:${names.join('|')})(?![A-Za-z0-9])`, 'gi');
  }
  const out: { key: string; start: number; end: number }[] = [];
  for (const m of sentence.matchAll(aliasRe)) {
    const key = COMPOUND_ALIASES[m[0].toLowerCase()];
    if (key) out.push({ key, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  }
  return out;
}

const fits = (a: Amount, r: DoseRange) => r.dim === a.dim && a.lo >= r.min * 0.99 && a.hi <= r.max * 1.01;

/** The user's own stack doses ("250 mcg", "100mg"), parsed the same way, so Kuma may quote them. */
export function stackAmounts(doses: string[]): Own {
  return doses.flatMap((d) => amountsIn(` ${d} `).map(({ dim, lo, hi }) => ({ dim, lo, hi })));
}

type Own = { dim: string; lo: number; hi: number }[];

/** @param earlier the compound named last in an earlier sentence ("BPC-157 is… Most people run it at…"). */
function judge(sentence: string, own: Own, earlier: string | null): { hits: GuardHit[]; last: string | null } {
  const hits: GuardHit[] = [];
  const named = compoundsIn(sentence);
  const last = named.length ? named[named.length - 1].key : earlier;
  const amounts = amountsIn(sentence);
  if (!amounts.length) return { hits, last };
  if (!named.length && earlier) named.push({ key: earlier, start: -1e9, end: -1e9 });
  for (const a of amounts) {
    if (own.some((o) => o.dim === a.dim && Math.abs(o.lo - a.lo) < 1e-9 && Math.abs(o.hi - a.hi) < 1e-9)) continue;
    if (!named.length) {
      // No compound in the sentence: grams are food, a bare mg is often a nutrient. Only an
      // amount in a compound-only unit, or any amount in a sentence about taking something, counts.
      const compoundUnit = a.dim !== 'mass' || ['mcg', 'µg', 'μg', 'ug'].includes(a.unit);
      if (a.unit === 'g' && a.dim === 'mass') continue;
      if (compoundUnit || DOSING_WORDS.test(sentence)) hits.push({ text: a.text, compound: null, reason: 'no_compound' });
      continue;
    }
    // The compound named nearest to the amount is the one it's about.
    const near = [...named].sort(
      (x, y) => Math.min(Math.abs(x.end - a.start), Math.abs(x.start - a.end)) - Math.min(Math.abs(y.end - a.start), Math.abs(y.start - a.end)),
    )[0];
    const ranges = STUDY_DOSE_RANGES[near.key] ?? [];
    if (!ranges.length) hits.push({ text: a.text, compound: near.key, reason: 'no_study_data' });
    else if (!ranges.some((r) => fits(a, r))) hits.push({ text: a.text, compound: near.key, reason: 'out_of_range' });
  }
  return { hits, last };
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
 * @param stackDoses the dose strings from the user's own stacks (protocol items), e.g. ["250 mcg"]
 */
export function guardDoses(reply: string, stackDoses: string[] = []): GuardResult {
  const own = stackAmounts(stackDoses);
  const hits: GuardHit[] = [];
  let earlier: string | null = null;
  const lines = reply.split('\n').map((line) => {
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
    .filter((l, i) => !(LIST_MARK.test(l) || (l.trim() === '' && reply.split('\n')[i].trim() !== '')))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const pointer = pointerLine(hits);
  // Too little left to stand on its own: the pointer is the reply.
  return { reply: body.replace(/\s+/g, ' ').length < 40 ? pointer : `${body}\n\n${pointer}`, hits };
}
