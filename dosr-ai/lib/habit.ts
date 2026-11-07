// Habit layer for weeks 2-9 (research 04 R1-R3, lab Hg8VFaSe64f14qiWiPhtkQ,
// Fernando's go 11-06). The First Week guide ended on day 7, but habits take
// about 66 days to form (Lally et al. 2010), so the app went quiet right where
// most people drift off. Three pieces carry them through:
//   1. A reminder anchor: "after breakfast", "before bed". If-then plans have a
//      medium-large effect on follow-through (Gollwitzer & Sheeran 2006).
//   2. The guide card keeps going on Home for days 8-66 with one idea a week
//      (components/home/FirstWeekCard.tsx). Sundays belong to the week recap.
//   3. "Welcome back" after 4+ days away: a clean start, not a broken streak
//      (fresh-start effect, Dai et al. 2014). components/WelcomeBack.tsx.
// Pure: no React.
import { localDateStr, parseLocalDate } from './dates';

export type AnchorKey = 'wake' | 'breakfast' | 'training' | 'dinner' | 'bed';

export const ANCHORS: { key: AnchorKey; label: string; lead: string }[] = [
  { key: 'wake', label: 'Waking up', lead: 'after waking up' },
  { key: 'breakfast', label: 'Breakfast', lead: 'after breakfast' },
  { key: 'training', label: 'Training', lead: 'after training' },
  { key: 'dinner', label: 'Dinner', lead: 'after dinner' },
  { key: 'bed', label: 'Bed', lead: 'before bed' },
];

/** "after breakfast" / "before bed", or null for no anchor (or an unknown saved value). */
export const anchorLead = (key: string | null | undefined): string | null =>
  ANCHORS.find((a) => a.key === key)?.lead ?? null;

/** The guide's length: days 1-7 are the First Week, 8-66 the habit weeks. */
export const GUIDE_LAST_DAY = 66;

/** Day number since onboarding (1 = the onboarding day), or null without a date. */
export function guideDay(openedAt: string | null, today = localDateStr()): number | null {
  if (!openedAt) return null;
  const start = localDateStr(new Date(openedAt));
  return Math.round((parseLocalDate(today).getTime() - parseLocalDate(start).getTime()) / 86_400_000) + 1;
}

/** Week 2-9 for a day 8-66 (days 64-66 stay on week 9), else null. */
export function habitWeek(day: number | null): number | null {
  if (day == null || day < 8 || day > GUIDE_LAST_DAY) return null;
  return Math.min(9, Math.ceil(day / 7));
}

export type HabitIdea = { title: string; body: string; action?: 'anchor' | 'progress' };

/** One idea per week. Plain habit advice: nothing about what or how much to take. */
export const HABIT_WEEKS: Record<number, HabitIdea> = {
  2: { title: 'Same cue, every time.', body: 'Log right after the same thing each day: breakfast, training, bed. The cue does the remembering for you.', action: 'anchor' },
  3: { title: "Missed a day? Don't miss two.", body: 'One missed day barely dents a habit. Two in a row is where most people drift off.' },
  4: { title: "Keep it where you'll see it.", body: 'Put your vials, pills or shaker next to the thing you do right before. Out of sight is out of mind.' },
  5: { title: 'Log late, not never.', body: 'Forgot this morning? Log it now. A late log still counts for the day.' },
  6: { title: "Check what's changed.", body: 'Five weeks of logs is enough to start seeing a trend.', action: 'progress' },
  7: { title: 'Make the bad days easy.', body: 'On a rough day, do the smallest version: one log. Keeping the chain beats a perfect day.' },
  8: { title: "It's getting automatic.", body: 'This is around when logging starts to happen without thinking. That is the habit forming.' },
  9: { title: "It's yours now.", body: 'Habits take about 66 days, and you are there. This card retires after this week.' },
};

/** Days between two YYYY-MM-DD dates (b - a). */
export const daysBetween = (a: string, b: string) =>
  Math.round((parseLocalDate(b).getTime() - parseLocalDate(a).getTime()) / 86_400_000);

/** The longest run of consecutive logged days, with its first and last date. */
export function bestRun(dates: string[]): { len: number; start: string | null; end: string | null } {
  const days = [...new Set(dates)].sort();
  let best = { len: 0, start: null as string | null, end: null as string | null };
  let run = 0;
  let runStart = '';
  for (let i = 0; i < days.length; i++) {
    const cont = i > 0 && daysBetween(days[i - 1], days[i]) === 1;
    run = cont ? run + 1 : 1;
    if (!cont) runStart = days[i];
    if (run > best.len) best = { len: run, start: runStart, end: days[i] };
  }
  return best;
}

/** Habit-day milestones on the dial: a third, two-thirds, automatic. */
export const HABIT_MARKS = [22, 44, 66] as const;

/**
 * How hard the habit-days gauge revs when it appears (lab: DOSR-AI habit
 * builder lab v3). It grows with progress: day 1 is a gentle rev, the last
 * weeks slam up, fight at the top and bounce hard on the way down. The peak
 * never reaches 66, so the finish stays hidden until they get there.
 */
export function dialIntensity(days: number) {
  const p = Math.min(1, Math.max(0, days / GUIDE_LAST_DAY));
  return {
    p,
    peak: Math.min(63, Math.round(days + (63 - days) * (0.08 + 0.92 * p))), // tick index
    up: 1000 - 500 * p, // ms to climb
    hold: 150 + 250 * p, // ms fighting at the top
    amp: 1.5 + 10 * p, // sputter depth, degrees
    sputters: Math.round(3 + 7 * p),
    bounce: 0.8 + 2 * p, // overshoot on the drop
    fall: 1200 - 250 * p, // ms to fall back
    swell: 1.02 + 0.09 * p,
    shake: 3.5 * p, // px
  };
}

/** Away this many days (or more) with no log = "welcome back". */
export const WELCOME_BACK_DAYS = 4;
