// Week recap — the numbers behind Home's Sunday "Your week" card and its share
// text (competitor research #4, 11-03: accountability from a real person in
// their life, without hiring coaches). Pure; no React.
import type { Dose } from './streak';
import { estimate1RM, LIFT_EXERCISES, type LiftExercise, type LiftSession } from './lifts';
import { localDateStr, parseLocalDate } from './dates';

export type WeekRecap = {
  from: string;
  to: string;
  doses: number;
  /** Compounds by doses this week, most first. */
  byCompound: { name: string; n: number }[];
  daysEaten: number;
  lifts: number;
  /** The heaviest set by estimated 1RM this week. */
  bestLift: { name: string; weight: number; reps: number } | null;
  waterDays: number;
  streak: number;
};

export function weekRecap(input: {
  doses: Dose[];
  foodDates: string[];
  liftSessions: LiftSession[];
  customExercises?: LiftExercise[];
  /** Day key -> oz drunk (history plus today). */
  waterByDay: Record<string, number>;
  waterGoalOz: number;
  streak: number;
  today?: string;
}): WeekRecap {
  const to = input.today ?? localDateStr();
  const d = parseLocalDate(to);
  d.setDate(d.getDate() - 6);
  const from = localDateStr(d);
  const inWeek = (k: string) => k >= from && k <= to;

  const doses = (input.doses || []).filter((x) => inWeek(x.date));
  const counts = new Map<string, number>();
  for (const x of doses) counts.set(x.peptide, (counts.get(x.peptide) ?? 0) + 1);
  const all = [...LIFT_EXERCISES, ...(input.customExercises || [])];
  const lifts = (input.liftSessions || []).filter((s) => inWeek(s.date) && !s.cardio); // cardio (D19) isn't a lift
  let best: WeekRecap['bestLift'] = null;
  let bestScore = 0;
  for (const s of lifts)
    for (const set of s.sets) {
      const score = estimate1RM(set.weight, set.reps);
      if (set.weight > 0 && score > bestScore) {
        bestScore = score;
        best = { name: all.find((e) => e.id === s.exerciseId)?.l ?? 'Lift', weight: set.weight, reps: set.reps };
      }
    }
  return {
    from,
    to,
    doses: doses.length,
    byCompound: [...counts].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n),
    daysEaten: new Set((input.foodDates || []).filter(inWeek)).size,
    lifts: lifts.length,
    bestLift: best,
    waterDays: Object.entries(input.waterByDay).filter(([k, oz]) => inWeek(k) && oz >= input.waterGoalOz && input.waterGoalOz > 0).length,
    streak: input.streak,
  };
}

const short = (k: string) => parseLocalDate(k).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** Plain text for the share sheet: no markdown, reads fine in iMessage or WhatsApp. */
export function recapText(r: WeekRecap, imperial: boolean): string {
  const w = (kg: number) => `${Math.round(imperial ? kg * 2.20462 : kg)} ${imperial ? 'lb' : 'kg'}`;
  const lines = [`My week on DOSR-AI (${short(r.from)} – ${short(r.to)})`];
  if (r.doses) lines.push(`Doses: ${r.doses}${r.byCompound.length ? ` (${r.byCompound.slice(0, 3).map((c) => `${c.name} ${c.n}`).join(', ')})` : ''}`);
  lines.push(`Food logged: ${r.daysEaten} of 7 days`);
  if (r.lifts) lines.push(`Lifts: ${r.lifts}${r.bestLift ? ` · best ${r.bestLift.name} ${w(r.bestLift.weight)} × ${r.bestLift.reps}` : ''}`);
  lines.push(`Water goal: ${r.waterDays} of 7 days`);
  if (r.streak) lines.push(`Streak: ${r.streak} days`);
  lines.push('dosrai.com');
  return lines.join('\n');
}
