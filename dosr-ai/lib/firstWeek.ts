// First week — the guide a brand-new user sees on Home for 7 days (queue #41,
// lab EwH6Rwn5BZDPMnqAztypoe, his calls 11-03):
//   - Day 1: the step for what they came for is live; the other pillars' steps
//     show crossed out, still tappable, to make them curious ("incite the user
//     to mess with it"). Doing any of them ticks it.
//   - The panda stays in his corner and speaks through his bubble.
//   - Days 2-6: one lesson a day, picked by what they came for. Day 7: a recap.
// Progress is read from the data itself (anything logged since onboarding),
// never from taps, so logging from anywhere counts. Pure; no React.
import type { Pillar } from './profile';
import { localDateStr, parseLocalDate } from './dates';

export type StepKey = 'dose' | 'food' | 'lift' | 'water';
export type FirstWeekStep = { key: StepKey; title: string; sub: string; say: string; primary: boolean; done: boolean };

const STEP_OF: Record<Pillar, StepKey> = { cmpd: 'dose', food: 'food', lift: 'lift' };
const ORDER: StepKey[] = ['dose', 'food', 'lift', 'water'];
const COPY: Record<StepKey, { title: string; sub: string; say: string }> = {
  dose: { title: 'Log your first dose', sub: 'Next up card', say: 'Your dose is filled in from your stack. Tap Log a dose.' },
  food: { title: 'Log something you ate', sub: 'Plate card · Quick log', say: "Type it like a text, or snap a photo. I'll do the math." },
  lift: { title: 'Log a lift', sub: 'Lift card', say: "Pick any lift you did today. Next time it's filled in for you." },
  water: { title: 'Drink some water', sub: 'Water card · one tap', say: 'One tap per glass. That counts.' },
};

/** Lessons for Days 2-6, by pillar, best first. */
const LESSONS: Record<Pillar | 'water', string[]> = {
  cmpd: ['how-to-reconstitute', 'how-to-pin'],
  food: ['build-a-plate', 'protein-per-day', 'your-calorie-number'],
  lift: ['progressive-overload', 'sets-reps-rest', 'hard-sets'],
  water: ['how-much-water'],
};

/** Fillers when the pillars they picked don't have five lessons between them. */
const GENERAL = ['why-water-matters', 'protein-per-day', 'build-a-plate', 'sets-reps-rest'];

/** Which day of the first week today is (1-7), or null outside it / without an onboarding date. */
export function weekDay(openedAt: string | null, today = localDateStr()): number | null {
  if (!openedAt) return null;
  const start = localDateStr(new Date(openedAt));
  const n = Math.round((parseLocalDate(today).getTime() - parseLocalDate(start).getTime()) / 86_400_000) + 1;
  return n >= 1 && n <= 7 ? n : null;
}

export function firstWeekSteps(focus: Pillar[], done: Record<StepKey, boolean>, hasStack: boolean): FirstWeekStep[] {
  const primary = new Set<StepKey>(focus.length ? focus.map((p) => STEP_OF[p]) : ['dose', 'food', 'lift']);
  return ORDER.map((key) => {
    const c = COPY[key];
    // Came for compounds but no stack yet: the first step is adding one.
    const title = key === 'dose' && !hasStack ? 'Add your stack' : c.title;
    const say = key === 'dose' && !hasStack ? "Add what you're running and when. Then I'll remind you." : c.say;
    return { key, title, sub: key === 'dose' && !hasStack ? 'Next up card · Add a stack' : c.sub, say, primary: primary.has(key), done: done[key] };
  });
}

/** The lesson for a day 2-6, interleaving the pillars they came for (first pick first). */
export function lessonFor(day: number, focus: Pillar[]): string | null {
  if (day < 2 || day > 6) return null;
  const pillars: (Pillar | 'water')[] = [...(focus.length ? focus : (['cmpd', 'food', 'lift'] as Pillar[])), 'water'];
  const queue: string[] = [];
  for (let i = 0; queue.length < 5 && i < 4; i++) for (const p of pillars) if (LESSONS[p][i] && !queue.includes(LESSONS[p][i])) queue.push(LESSONS[p][i]);
  // Not enough for five days (one pillar): fill from lessons that suit anyone.
  for (const id of GENERAL) if (queue.length < 5 && !queue.includes(id)) queue.push(id);
  return queue[day - 2] ?? null;
}

/** Day key of the first day, for "since onboarding" filters. */
export const weekStart = (openedAt: string) => localDateStr(new Date(openedAt));
