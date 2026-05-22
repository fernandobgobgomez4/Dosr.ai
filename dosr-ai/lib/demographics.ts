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

// Body-comp goals — TDEE multiplier + protein per lb body weight.
export const GOAL_FACTORS: Record<
  GoalId,
  { v: number; l: string; sub: string; proteinPerLb: number }
> = {
  cut: { v: 0.8, l: 'Cut', sub: 'Lose fat (20% deficit)', proteinPerLb: 1.0 },
  maintain: { v: 1.0, l: 'Maintain', sub: 'Hold current weight', proteinPerLb: 0.8 },
  bulk: { v: 1.1, l: 'Lean bulk', sub: 'Build muscle (10% surplus)', proteinPerLb: 1.0 },
};

// Personalized calorie + macro goals from a Demographics block.
//   BMR     — Mifflin-St Jeor (gender-specific)
//   TDEE    — BMR × activity factor
//   Target  — TDEE × goal factor
//   Protein — g per lb body weight (1.0 cut/bulk, 0.8 maintain)
//   Fat     — 25% of target calories (within 20–35% AMDR)
//   Carbs   — remaining calories after protein + fat
//   Fiber   — 14g per 1000 kcal (USDA)
//   Water   — 35 mL per kg, in 8oz cups, min 8 cups
export function computeNutritionGoalsFromDemographics(
  demo: Demographics | null | undefined,
): NutritionGoals | null {
  if (!demo || !demo.heightCm || !demo.weightKg || !demo.age || !demo.gender)
    return null;
  const { age, gender, heightCm, weightKg } = demo;
  const activity = ACTIVITY_FACTORS[demo.activity || 'moderate'];
  const goal = GOAL_FACTORS[demo.goal || 'maintain'];

  const bmr =
    gender === 'female'
      ? 10 * weightKg + 6.25 * heightCm - 5 * age - 161
      : 10 * weightKg + 6.25 * heightCm - 5 * age + 5;
  const tdee = bmr * activity.v;
  const target = Math.round(tdee * goal.v);

  const lb = weightKg * 2.20462;
  const proteinG = Math.round(lb * goal.proteinPerLb);
  const fatG = Math.round((target * 0.25) / 9);
  const remaining = Math.max(0, target - proteinG * 4 - fatG * 9);
  const carbG = Math.round(remaining / 4);
  const fiberG = Math.round((target / 1000) * 14);
  const cups = Math.max(8, Math.round((weightKg * 35) / 237));

  return {
    cal: target,
    p: proteinG,
    c: carbG,
    f: fatG,
    fib: fiberG,
    water: cups,
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
  };
}
