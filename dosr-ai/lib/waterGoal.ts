// The automatic water goal. Plain module (no React Native) so lib/waterGoal.check.ts can run in node.
const LB_PER_KG = 2.20462;
export const TRAINING_BONUS_OZ = 24;
/** The most the automatic goal sets in a day, lift day included (D15): about 4 L, a little over the
 *  highest adult adequate intake (3.7 L a day, IOM Dietary Reference Intakes for Water, 2004).
 *  A goal they set themselves is never capped. */
export const AUTO_MAX_OZ = 135;

/** Half an ounce per pound of bodyweight, plus up to 24 oz on a day a lift is logged, never past AUTO_MAX_OZ.
 *  `bonus` = what a lift day adds here (24, less near the cap); `capped` = body weight alone went past it. */
export function autoGoal(weightKg: number | null | undefined, liftedToday: boolean) {
  const byWeight = weightKg && weightKg > 0 ? Math.round(weightKg * LB_PER_KG * 0.5) : 64;
  const base = Math.min(AUTO_MAX_OZ, byWeight);
  const bonus = Math.min(TRAINING_BONUS_OZ, AUTO_MAX_OZ - base);
  const training = liftedToday ? bonus : 0;
  return { base, bonus, capped: byWeight > AUTO_MAX_OZ, training, total: base + training, fromWeight: !!weightKg, weightLb: weightKg ? Math.round(weightKg * LB_PER_KG) : null };
}
