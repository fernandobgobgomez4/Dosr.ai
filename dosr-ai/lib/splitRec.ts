// D29 (12-10, his pick A from the L1 lab): DOSR's split pick from the onboarding answers, not the day count
// alone. Count sets the baseline (gymPlan BEST_FIT: Upper / Lower at 4, PPL at 6, the community defaults);
// which weekdays (back to back or spread), level and place refine it; the goal writes the reason. Principles:
//  - each muscle about 2x a week beats 1x when weekly sets match (Schoenfeld, Ogborn & Krieger 2016)
//  - about 48 h before the same muscle is trained hard again (ACSM resistance-training position stand 2009)
//  - novices: 2-3 days a week of total-body work (ACSM 2009). His calls: C8 (3 days, two back to back =
//    Upper / Lower) and C19 (beginners on 3 days stay Full body).
import { BEST_FIT, SPLITS, timesPerWeek, type SplitKey } from './gymPlan';

export type Key = Exclude<SplitKey, 'custom'>;
export type Goal = 'fat' | 'muscle' | 'both' | 'maintain';
export type SplitPick = { key: Key; days: number[]; perMuscle: number; restDays: number; why: string };
export type SplitRec = { pick: SplitPick; alt: SplitPick | null; altNote: string; backToBack: [number, number][] };

const SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const LEVEL_SAYS = ["You're new", 'You know the basics', 'You run your own program'];
const GOAL_SAYS: Record<Goal, string> = { muscle: 'want size', fat: 'want to keep muscle on a cut', both: 'want to recomp', maintain: 'want to hold and get stronger' };

/** Pairs of picked weekdays that sit back to back (Sun to Mon included). */
export function backToBack(days: number[]): [number, number][] {
  return days.filter((d) => days.includes((d + 1) % 7)).map((d) => [d, (d + 1) % 7]);
}

/** The session each picked day gets, the split's order over the picked days, from the week's first. */
export function strip(key: Key, days: number[]): string[] {
  const seq = SPLITS[key].seq;
  const sorted = [...days].sort((a, b) => a - b);
  return [0, 1, 2, 3, 4, 5, 6].map((d) => (sorted.includes(d) ? seq[sorted.indexOf(d) % seq.length] : 'rest'));
}

/** Fewest full days off before a day type comes round again (the week wraps). */
function minRest(key: Key, days: number[]): number {
  const s = strip(key, days);
  let best = 7;
  for (let d = 0; d < 7; d++) {
    if (s[d] === 'rest') continue;
    for (let k = 1; k <= 7; k++) if (s[(d + k) % 7] === s[d]) { best = Math.min(best, k - 1); break; }
  }
  return best;
}

/** Three of their days, spread as far apart as the week allows. */
function spreadThree(days: number[]): number[] {
  const sorted = [...days].sort((a, b) => a - b);
  let best = sorted.slice(0, 3);
  let score = -1;
  for (let i = 0; i < sorted.length; i++)
    for (let j = i + 1; j < sorted.length; j++)
      for (let k = j + 1; k < sorted.length; k++) {
        const t = [sorted[i], sorted[j], sorted[k]];
        const gaps = Math.min(t[1] - t[0], t[2] - t[1], 7 - t[2] + t[0]);
        if (gaps > score) { score = gaps; best = t; }
      }
  return best;
}

function make(key: Key, days: number[], level: number, goal: Goal | null, lead?: string): SplitPick {
  const n = days.length;
  const x = timesPerWeek(key, n);
  const rest = minRest(key, days);
  const often = x >= 2 ? (x === 2 ? 'twice a week' : `${x} times a week`) : x === 1.5 ? 'one and a half times a week' : 'once a week';
  const who = lead ?? `${LEVEL_SAYS[level] ?? 'You lift'}${goal ? ` and ${GOAL_SAYS[goal]}` : ''}`;
  const gap = rest >= 2 ? `with ${rest} days off before it's trained again` : rest === 1 ? 'with a day off before it comes round' : 'on back-to-back days';
  return { key, days, perMuscle: x, restDays: rest, why: `${who}, so each muscle gets hit ${often}, ${gap}.` };
}

export function recommend(days: number[], level: number | undefined, goal: Goal | null, at: 'gym' | 'home' | 'both' | null): SplitRec {
  const d = [...days].sort((a, b) => a - b);
  const n = d.length;
  const lv = level ?? 0;
  const pairs = backToBack(d);
  const base = BEST_FIT[Math.min(6, Math.max(2, n))];
  if (at === 'home') return { pick: make('home', d, lv, goal), alt: lv > 0 ? make('cal', d, lv, goal) : null, altNote: 'Bodyweight strength work', backToBack: pairs };
  const key: Key = base;
  // Spacing: Full body on back-to-back days trains the same muscles 24 h apart. Upper / Lower alternates
  // halves, so nothing is trained hard two days running (3 days only: at 2 days there are 5 days off after).
  // C19: a beginner on 3 days stays on Full body even with two days in a row (ACSM: novices 2-3 total-body
  // days); the back-to-back rule is for people past their first year.
  if (n === 3 && pairs.length && lv > 0) {
    const ul = make('ul', d, lv, goal);
    ul.why = `${SHORT[pairs[0][0]]} and ${SHORT[pairs[0][1]]} are back to back, so upper and lower take turns: no muscle is trained two days running.`;
    return { pick: ul, alt: make('fb', d, lv, goal), altNote: `Same muscles ${SHORT[pairs[0][0]]} and ${SHORT[pairs[0][1]]}`, backToBack: pairs };
  }
  const pick = make(key, d, lv, goal);
  let alt: SplitPick | null = null;
  let altNote = '';
  if (n <= 3) { alt = make('ul', d, lv, goal); altNote = 'Shorter sessions, half the body each'; }
  else if (n === 4) { alt = make('ap', d, lv, goal); altNote = 'Front of the body, then the back'; }
  else if (lv === 0) { alt = make('fb', spreadThree(d), lv, goal); altNote = `3 of your days: ${spreadThree(d).map((x) => SHORT[x]).join(' ')}`; }
  else if (n === 5) { alt = make('ppl', d, lv, goal); altNote = 'More sets per muscle, less often'; }
  else { alt = make('ul', d, lv, goal); altNote = 'Each muscle three times a week'; }
  return { pick, alt, altNote, backToBack: pairs };
}

export const SPLIT_NAME = (k: Key) => SPLITS[k].name;
export const LEVEL_NAME = ['New', '1–3 yrs', '3+ yrs'];
export const GOAL_NAME: Record<Goal, string> = { fat: 'Lose fat', muscle: 'Build muscle', both: 'Recomp', maintain: 'Maintain' };
