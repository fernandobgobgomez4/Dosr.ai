// First week: a brand-new user's first 7 days (queue #41; first-day tunnel, his 11-28 brief).
//   - Day 1: Home lights the card for what they came for ("LOG THIS"), and Next up carries
//     that first log, with one quiet link to learn it first. The other cards stay in the hand.
//   - After the first log of any kind: nothing is dimmed and the lit card follows Next up.
//   - Days 2-6: one lesson a day inside Next up, picked by what they came for. Day 7: a recap.
//   - Day 8 on: nothing is lit and Home is as it always was.
// Progress is read from the data itself (anything logged since onboarding),
// never from taps, so logging from anywhere counts. Pure; no React.
import type { Pillar } from './profile';
import { localDateStr, parseLocalDate } from './dates';
import { routeInfo } from './routeInfo';
import { LIBRARY } from './compounds';

export type StepKey = 'dose' | 'food' | 'lift' | 'water';

const STEP_OF: Record<Pillar, StepKey> = { cmpd: 'dose', food: 'food', lift: 'lift' };

/** Lessons for Days 2-6, by pillar, best first. */
const LESSONS: Record<Pillar | 'water', string[]> = {
  cmpd: ['how-to-reconstitute', 'how-to-pin'],
  food: ['build-a-plate', 'protein-per-day', 'your-calorie-number'],
  lift: ['progressive-overload', 'sets-reps-rest', 'hard-sets'],
  water: ['how-much-water'],
};

export type PinLesson = 'how-to-pin' | 'how-to-pin-im';

/**
 * Which pinning lesson fits their stack (12-05): into the muscle when what they inject goes into
 * the muscle (lib/routeInfo.ts, from the labels), under the skin otherwise. A compound that can go
 * either way leans on its library route (testosterone cypionate and enanthate are IM there). A
 * stack with any under-the-skin compound keeps under the skin, the one most stacks need first.
 */
export function pinLessonFor(compounds: string[], custom: { name: string; route?: string }[] = []): PinLesson {
  const lib = [...(LIBRARY as { name: string; route?: string }[]), ...custom];
  const libRoute = (c: string) => lib.find((x) => x.name.toLowerCase().trim() === c.toLowerCase().trim())?.route;
  const kinds = compounds.map((c) => {
    const k = routeInfo(c, custom)?.kind;
    return k === 'either' ? (libRoute(c) === 'IM' ? 'IM' : 'SubQ') : k;
  });
  return kinds.includes('IM') && !kinds.includes('SubQ') ? 'how-to-pin-im' : 'how-to-pin';
}

/** Fillers when the pillars they picked don't have five lessons between them. */
const GENERAL = ['why-water-matters', 'protein-per-day', 'build-a-plate', 'sets-reps-rest'];

/** Day 1's "learn it first" lesson per pillar (lifting gets its 3D guide instead). */
export const FIRST_LESSON: Partial<Record<StepKey, string>> = { dose: 'how-to-reconstitute', food: 'build-a-plate' };

/** Which day of the first week today is (1-7), or null outside it / without an onboarding date. */
export function weekDay(openedAt: string | null, today = localDateStr()): number | null {
  if (!openedAt) return null;
  const start = localDateStr(new Date(openedAt));
  const n = Math.round((parseLocalDate(today).getTime() - parseLocalDate(start).getTime()) / 86_400_000) + 1;
  return n >= 1 && n <= 7 ? n : null;
}

/** The card for what they came for first. No answer (onboarding skipped) = lifting, as onboarding does. */
export function firstKeyOf(focus: Pillar[]): StepKey {
  return (focus[0] && STEP_OF[focus[0]]) || 'lift';
}

/** Which of the four logs they've made since onboarding. */
export function loggedSince(
  start: string,
  data: {
    doses: { date: string }[] | null | undefined;
    foods: { date: string }[] | null | undefined;
    lifts: { date: string }[] | null | undefined;
    waterHistory: Record<string, number>;
    waterToday: number;
  },
): Record<StepKey, boolean> {
  return {
    dose: (data.doses || []).some((d) => d.date >= start),
    food: (data.foods || []).some((l) => l.date >= start),
    lift: (data.lifts || []).some((s) => s.date.slice(0, 10) >= start),
    water: data.waterToday > 0 || Object.entries(data.waterHistory).some(([d, oz]) => d >= start && oz > 0),
  };
}

// Every log carries the moment it was made: a dose's id is Date.now(), a meal's and a lift's ids
// hold it (`n1731…`, `ls_1731…`), a drink has its time. Logs pulled down at sign-in keep theirs.
const madeAt = (id: unknown) => (typeof id === 'number' ? id : Number(/\d{13}/.exec(String(id))?.[0] ?? 0));

/** Any of the four logs made at or after `ms` (to the millisecond, unlike loggedSince's days). */
export function loggedAfter(
  ms: number,
  data: {
    doses: { id: unknown }[] | null | undefined;
    foods: { id: unknown }[] | null | undefined;
    lifts: { id: unknown }[] | null | undefined;
    water: { t: number }[];
    waterHistory: Record<string, number>;
  },
): boolean {
  // Past days keep only a total: any drink on a day after the one `ms` falls on counts.
  const day = localDateStr(new Date(ms));
  return (
    (data.doses || []).some((d) => madeAt(d.id) >= ms) ||
    (data.foods || []).some((l) => madeAt(l.id) >= ms) ||
    (data.lifts || []).some((s) => madeAt(s.id) >= ms) ||
    data.water.some((e) => e.t >= ms) ||
    Object.entries(data.waterHistory).some(([d, oz]) => d > day && oz > 0)
  );
}

/** Which of the four logs was made at or after `ms` (dose first), or null. For the reminder ask's copy. */
export function loggedKindAfter(
  ms: number,
  data: {
    doses: { id: unknown }[] | null | undefined;
    foods: { id: unknown }[] | null | undefined;
    lifts: { id: unknown }[] | null | undefined;
    water: { t: number }[];
  },
): StepKey | null {
  if ((data.doses || []).some((d) => madeAt(d.id) >= ms)) return 'dose';
  if ((data.lifts || []).some((s) => madeAt(s.id) >= ms)) return 'lift';
  if ((data.foods || []).some((l) => madeAt(l.id) >= ms)) return 'food';
  if (data.water.some((e) => e.t >= ms)) return 'water';
  return null;
}

/** Every log they came for is in (a happy moment to ask for a rating). */
export function primaryDone(focus: Pillar[], done: Record<StepKey, boolean>): boolean {
  const keys: StepKey[] = focus.length ? focus.map((p) => STEP_OF[p]) : ['dose', 'food', 'lift'];
  return keys.every((k) => done[k]);
}

/** The lesson for a day 2-6, interleaving the pillars they came for (first pick first). */
export function lessonFor(day: number, focus: Pillar[], pin: PinLesson = 'how-to-pin'): string | null {
  if (day < 2 || day > 6) return null;
  const pillars: (Pillar | 'water')[] = [...(focus.length ? focus : (['cmpd', 'food', 'lift'] as Pillar[])), 'water'];
  const queue: string[] = [];
  const list = (p: Pillar | 'water') => (p === 'cmpd' ? LESSONS.cmpd.map((id) => (id === 'how-to-pin' ? pin : id)) : LESSONS[p]);
  for (let i = 0; queue.length < 5 && i < 4; i++) for (const p of pillars) if (list(p)[i] && !queue.includes(list(p)[i])) queue.push(list(p)[i]);
  // Not enough for five days (one pillar): fill from lessons that suit anyone.
  for (const id of GENERAL) if (queue.length < 5 && !queue.includes(id)) queue.push(id);
  return queue[day - 2] ?? null;
}

/**
 * The day's lesson for a reminder (queue #61). A lesson whose path Learn is holding back
 * ("Being reviewed line by line") is never sent: it's swapped for an open lesson that isn't
 * already in this week, in the order of the fillers that suit anyone, then water's. None left:
 * null, and the reminder uses plain copy.
 */
export function openLessonFor(day: number, focus: Pillar[], held: (id: string) => boolean, pin: PinLesson = 'how-to-pin'): string | null {
  const id = lessonFor(day, focus, pin);
  if (!id || !held(id)) return id;
  const week = [2, 3, 4, 5, 6].map((d) => lessonFor(d, focus, pin));
  // The nth held day of the week takes the nth spare, so two held days never share one.
  const nth = [2, 3, 4, 5, 6].filter((d) => d <= day && week[d - 2] != null && held(week[d - 2]!)).length;
  const spares = [...GENERAL, ...LESSONS.water, ...LESSONS.food, ...LESSONS.lift].filter((l, i, all) => all.indexOf(l) === i && !week.includes(l) && !held(l));
  return spares[nth - 1] ?? null;
}

/** Day key of the first day, for "since onboarding" filters. */
export const weekStart = (openedAt: string) => localDateStr(new Date(openedAt));
