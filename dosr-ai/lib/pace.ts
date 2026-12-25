// Plan pace from body weight (D5, 12-17). Plain module (no React Native) so lib/pace.check.ts can run in node.
import { isUnderweight, type Demographics } from './demographics';
import type { Phase } from './nutritionPlan';

const KCAL_PER_LB = 3500;

/** Weekly pace as a share of body weight (D5, 12-17), replacing a fixed −500/+250/+450 kcal (~1 lb a week
 *  whatever you weigh). Fat loss: 0.5–1.0% of body weight a week keeps lean mass (Helms, Aragon & Fitschen,
 *  J Int Soc Sports Nutr 2014, doi 10.1186/1550-2783-11-20); the default cut sits at the gentle end, 0.5%.
 *  Muscle gain: 0.25–0.5% a week for novice/intermediate lifters (Iraki, Fitschen, Espinar & Helms, Sports
 *  2019, doi 10.3390/sports7070154). Same zones as the Progress score (lib/progress/score.ts). */
export const PACE_PCT = {
  loss: { gentle: 0.005, fast: 0.01 },
  gain: { gentle: 0.0025, fast: 0.005 },
} as const;
/** The pace before D5 (12-17): a flat kcal per phase whatever you weigh. Kept only so D6 can tell
 *  who saw a different number before and say so once (useNutrition paceChanged). */
const LEGACY_DELTA: Record<Phase, number> = { cut: -500, maintain: 0, leanbulk: 250, bulk: 450, recomp: -200 };
export const legacyPhaseDelta = (phase: Phase): number => LEGACY_DELTA[phase];
/** Recomp stays a small fixed deficit: near maintenance by design, the scale barely moves. */
const RECOMP_DELTA = -200;
/** The phases that eat under maintenance. */
export const isDeficit = (phase: Phase) => phase === 'cut' || phase === 'recomp';
/** The phase the plan may run for this body (D15): underweight, a cut or recomp runs as maintain. */
export const safePhase = (phase: Phase, demo: Pick<Demographics, 'heightCm' | 'weightKg'> | null | undefined): Phase =>
  isDeficit(phase) && isUnderweight(demo) ? 'maintain' : phase;
/** The default daily kcal delta for a phase at this body weight (no goal date): cut 0.5%/wk,
 *  lean bulk 0.25%/wk, bulk 0.5%/wk, in the same bounds a dated plan gets. */
export function phaseDelta(phase: Phase, weightLb: number): number {
  if (phase === 'maintain') return 0;
  if (phase === 'recomp') return RECOMP_DELTA;
  const pct = phase === 'cut' ? PACE_PCT.loss.gentle : phase === 'leanbulk' ? PACE_PCT.gain.gentle : PACE_PCT.gain.fast;
  const kcal = Math.round((weightLb * pct * KCAL_PER_LB) / 7 / 10) * 10;
  return phase === 'cut' ? -Math.min(1000, Math.max(250, kcal)) : Math.min(500, Math.max(150, kcal));
}
