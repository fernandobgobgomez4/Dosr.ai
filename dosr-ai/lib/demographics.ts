// Demographics + nutrition-goal math — ported verbatim from the web build
// (App.jsx:14998-15064). Lives in lib/ so the Demographics modal, the Goals
// sheet, the AI Coach, and any future "About you" entry point can share the
// same types and computation.

export type Gender = 'male' | 'female' | null;
export type ActivityId = 'sedentary' | 'light' | 'moderate' | 'active' | 'athlete';
export type GoalId = 'cut' | 'maintain' | 'bulk';

export type Demographics = {
  age: number;
  gender: Gender;
  heightCm: number;
  weightKg: number;
  activity?: ActivityId;
  goal?: GoalId;
  /** Set when the number is the average, not theirs (onboarding skipped it). The calorie math still uses it; the underweight guard doesn't (D15). */
  heightGuessed?: true;
  weightGuessed?: true;
};

export type NutritionGoals = {
  cal: number;
  p: number;
  c: number;
  f: number;
  fib: number;
  water: number;
  bmr?: number;
  tdee?: number;
};

// BMR multipliers — Mifflin-St Jeor activity factors.
export const ACTIVITY_FACTORS: Record<
  ActivityId,
  { v: number; l: string; sub: string }
> = {
  sedentary: { v: 1.2, l: 'Sedentary', sub: 'Desk job, little exercise' },
  light: { v: 1.375, l: 'Lightly active', sub: '1–3 days/week light exercise' },
  moderate: { v: 1.55, l: 'Moderate', sub: '3–5 days/week exercise' },
  active: { v: 1.725, l: 'Active', sub: '6–7 days/week intense' },
  athlete: { v: 1.9, l: 'Athlete', sub: '2×/day or heavy physical job' },
};

/**
 * BMI under 18.5, the WHO line for underweight (D15): no fat-loss goal is offered and no deficit is set.
 * An unknown height or weight, or an average standing in for one, is false (nothing changes), and so is a half-typed one (under 25 kg or
 * 100 cm), so the goals don't jump on the way to "182".
 */
export function isUnderweight(d: { heightCm?: number | null; weightKg?: number | null; heightGuessed?: boolean; weightGuessed?: boolean } | null | undefined): boolean {
  if (!d?.heightCm || !d.weightKg || d.heightGuessed || d.weightGuessed || d.heightCm < 100 || d.weightKg < 25) return false;
  const m = d.heightCm / 100;
  return d.weightKg / (m * m) < 18.5 - 1e-6; // exactly 18.5 is not under
}
/** The one line every goal picker shows then. */
export const NO_CUT_LINE = 'Fat loss is off: your weight is already low.';

// Body-comp goal picked on the stats sheet. Labels only (E21, 12-10): the numbers come from ONE
// engine, lib/nutritionPlan.ts dayTargets (phase deltas, protein preset, the calorie floor). The old
// formula here (cut -20%, bulk +10%, 1 g/lb, water 35 mL/kg) was computed and thrown away by every
// caller, and its "20% deficit" label promised a number the app never set.
export const GOAL_FACTORS: Record<GoalId, { l: string; sub: string }> = {
  cut: { l: 'Cut', sub: 'Lose fat, keep muscle' },
  maintain: { l: 'Maintain', sub: 'Hold current weight' },
  bulk: { l: 'Lean bulk', sub: 'Build muscle, gain slowly' },
};
