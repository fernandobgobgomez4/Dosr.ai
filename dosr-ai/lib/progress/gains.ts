// The Progress readings as one hook. The counting itself is in gainsMath.ts (no React, so
// gains.check.ts can run it).
import { useProgress } from './useProgress';
import { toUnit, useWater } from '../water';
import { plateUnit } from '../plates';
import { useGymSetup, usePrefs } from '../AppDataContext';
import { localDateStr } from '../dates';
import type { HistoryPart } from '../history';
import { doseGain, foodGain, trainingGains, waterGain, weightRead, type Gain, type LiftGain } from './gainsMath';
export * from './gainsMath';

// ── The hook ─────────────────────────────────────────────────────────────────
// One result per part per data change, shared by the shelves and the opened part (as useProgress does), so
// two years of logs are read once and opening a part reads nothing again.
type Slot<T> = { key?: unknown[]; value?: T };
function shared<T>(slot: Slot<T>, key: unknown[], make: () => T): T {
  if (!slot.key || slot.key.some((k, i) => !Object.is(k, key[i]))) { slot.value = make(); slot.key = key; }
  return slot.value as T;
}
const DOSE: Slot<Gain | null> = {}, LIFT: Slot<LiftGain[]> = {}, EAT: Slot<Gain | null> = {}, DRINK: Slot<Gain | null> = {}, WEIGHT: Slot<ReturnType<typeof weightRead>> = {};

export type Gains = ReturnType<typeof useGains>;
export function useGains() {
  const P = useProgress();
  const water = useWater();
  const gym = useGymSetup();
  const { unitSystem } = usePrefs();
  const unit = plateUnit(unitSystem);
  const i = P.input;
  const today = i.today || localDateStr();
  const units = water.plan.units;
  const dose = shared(DOSE, [i.doses, i.protocols, today], () => doseGain(i.doses, i.protocols, today));
  const lifts = shared(LIFT, [i.lifts, gym.customExercises, gym.machineSetups, unit, today], () => trainingGains(i.lifts, gym, unit, today));
  const food = shared(EAT, [i.fuel, i.targets.protein, today], () => foodGain(i.fuel, i.targets.protein, today));
  const drink = shared(DRINK, [water.history, water.totalOz, water.goalFor, units, today], () => waterGain(water.history, water.totalOz, water.goalFor, units, toUnit, today));
  const weight = shared(WEIGHT, [i.weights, unit], () => weightRead(i.weights, unit));
  const start = [dose, ...lifts, food, drink].flatMap((g) => (g ? [g.first] : [])).sort()[0] ?? null;
  return { P, today, unit, dose, lifts, food, water: drink, weight, start };
}
/** The one gain a part leads with. */
export const leadOf = (g: Gains, p: HistoryPart): Gain | null => (p === 'lift' ? g.lifts[0] ?? null : g[p]);
