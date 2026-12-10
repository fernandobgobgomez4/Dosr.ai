// Where a lift with NO history starts (E21, 12-10). Pure: no React, no storage.
//
// The rule, and where it comes from:
//   - A new lifter starts with a trial load they can move for the target reps with clean form, then
//     adjusts set to set (NSCA, Essentials of Strength Training and Conditioning, 4th ed., ch. 17,
//     "Load and repetitions": trial-load method for untrained lifters). Novices train at roughly
//     60-70% of 1RM for 8-12 reps (ACSM Position Stand, "Progression models in resistance training
//     for healthy adults", Med Sci Sports Exerc 2009). The app doesn't know a 1RM, so these are
//     deliberately LIGHT trial loads, never a %1RM guess: going up a step is one tap, a load that's
//     too heavy on set 1 is how a beginner gets hurt or quits.
//   - Isolation and small-muscle work (raises, curls, extensions, flyes, kickbacks) uses a fraction
//     of the load of a multi-joint lift: the same NSCA chapter orders exercise selection as core
//     (multi-joint) vs assistance (single-joint), with assistance loads well below core loads.
//   - Level comes from onboarding (0 New, 1 Some, 2 Experienced). Unknown = the old behaviour for
//     compounds (10 kg / 20 lb dumbbells, 5 stack plates), light for isolation.
//
// Barbell lifts always start at the empty bar (the plate loader's first step): a safe warm-up for
// everyone, and the bar is the smallest real load a barbell lift has.

export type Level = 0 | 1 | 2 | undefined;

/** Multi-joint lifts that start heavier. Everything else on dumbbells or a stack counts as isolation. */
const COMPOUND = new Set([
  // dumbbell
  'dbpress', 'incdbpress', 'dbdeclb', 'dbohp', 'arnold', 'dbrow', 'krocrow', 'shrug', 'lunge', 'bulgsq', 'sumosq',
  'gobletsq', 'reverselunge', 'steplunge', 'slrdl', 'dbrdl', 'kbswing', 'farmcarry', 'suitcase',
  // cable / machine stack
  'latpull', 'vbarpull', 'neutralpull', 'widepulldown', 'cabrow', 'singarmcabrow', 'machchest', 'machincline',
  'machohp', 'machrow', 'chestrow', 'tbar', 'legpress', 'narrowlegpr', 'hacksq', 'beltsquat', 'pendulum', 'machhipth',
]);

export const isCompound = (id: string) => COMPOUND.has(id);

/** Dumbbell start, per hand, in the display unit (kg or lb). */
export function dumbbellStart(id: string, unit: 'kg' | 'lb', level: Level): number {
  const kg = unit === 'kg';
  if (isCompound(id)) {
    if (level === 0) return kg ? 5 : 10;
    if (level === 2) return kg ? 15 : 30;
    return kg ? 10 : 20; // Some, or unknown (unchanged from before E21)
  }
  if (level === 0) return kg ? 2.5 : 5;
  if (level === 2) return kg ? 7.5 : 15;
  return kg ? 5 : 10;
}

/** Stack start as a number of the stack's own steps (a pin plate each). */
export function stackSteps(id: string, level: Level): number {
  if (isCompound(id)) return level === 0 ? 4 : level === 2 ? 8 : 5;
  return level === 0 ? 2 : level === 2 ? 4 : 3;
}
