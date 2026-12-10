// Found-you triggers — an event in the user's own logs picks the lesson
// ("You logged your first lift"). Pure functions, no React.
//
// Clutter budget (lab section 08 + decision 04): Home shows at most ONE of
// these a day, and none during the guided first week. Learn lists the rest.
// That cap lives with the Home card; this file only answers "which lessons are
// earned right now".
import { daysAgo, prsWithin, summarise } from '../liftStats';
import type { LiftSession } from '../lifts';
import type { Condition, Lesson } from './types';

/** Workouts = distinct days with at least one lift logged. */
export function workoutDays(sessions: LiftSession[]): number {
  return new Set(sessions.map((s) => s.date.slice(0, 10))).size;
}

export function checkCondition(c: Condition, sessions: LiftSession[]): boolean {
  switch (c.kind) {
    case 'sessions':
      return workoutDays(sessions) >= c.atLeast;
    case 'pr':
      return prsWithin(summarise(sessions), c.withinDays) > 0;
    case 'noPr': {
      // Only fires for someone still training (a lift in the last 10 days) with
      // enough history for "no record in N weeks" to mean something.
      // Strength sessions only: a walk (D19 cardio, no sets) isn't "still lifting".
      const lifted = sessions.filter((s) => s.sets.length > 0);
      if (!lifted.length) return false;
      const recent = lifted.some((s) => daysAgo(s.date) <= 10);
      const oldest = Math.max(...lifted.map((s) => daysAgo(s.date)));
      return recent && oldest >= c.weeks * 7 + 7 && prsWithin(summarise(sessions), c.weeks * 7) === 0;
    }
    default:
      return false;
  }
}

/** Lessons whose trigger has fired and that the user hasn't read yet, path order. */
export function foundYou(lessons: Lesson[], sessions: LiftSession[], read: Record<string, string>): Lesson[] {
  return lessons.filter((l) => l.trigger && !read[l.id] && checkCondition(l.trigger, sessions));
}
