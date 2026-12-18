// Profile — the onboarding answers the rest of the app had nowhere to keep:
// what the user came for, their level per pillar, training days, foods they
// skip, whether they mix their own vials, and their goal extras. Name, body
// stats and the stack still go where they always did (AppDataContext); this
// holds only the new answers. Per account, like every other local key.
import { usePersistentState } from './storage';
import { scopedKey, useLocalUserId } from './localUserId';
import type { HomeGear } from './gymPlan';

export type Pillar = 'lift' | 'food' | 'cmpd';
export type GoalDirection = 'fat' | 'muscle' | 'both' | 'maintain';

export type Profile = {
  focus: Pillar[];
  /** 0 = newest, 2 = most experienced, per chosen pillar. */
  level: Partial<Record<Pillar, 0 | 1 | 2>>;
  /** Training days, 0 = Monday. */
  trainingDays: number[];
  trainsAt: 'gym' | 'home' | 'both' | null;
  /** What they have at home (asked only when they train at Home). Empty or missing = nothing. */
  homeGear?: HomeGear[];
  avoid: string[];
  mixesOwn: 'yes' | 'premixed' | 'notyet' | null;
  direction: GoalDirection | null;
  extras: string[];
  goalWeightKg: number | null;
  /** Maintain's "stay within" band, ± kg around their weight (onboarding v8, 12-06). Optional; missing = none set. */
  maintainBandKg?: number | null;
  /** Recomp's "how long", in weeks (onboarding v8, 12-06). Optional; missing = none set. */
  recompWeeks?: number | null;
  /** Onboarded on v2 (E6, 12-17): Food, Lifts and Learn ask the questions setup no longer does. Missing = older install, never asked. */
  firstOpenAsks?: boolean;
  /** ISO date the file was opened (onboarding finished). */
  openedAt: string | null;
};

export const EMPTY_PROFILE: Profile = {
  focus: [],
  level: {},
  trainingDays: [],
  trainsAt: null,
  avoid: [],
  mixesOwn: null,
  direction: null,
  extras: [],
  goalWeightKg: null,
  openedAt: null,
};

export function useProfile() {
  const { userId } = useLocalUserId();
  return usePersistentState<Profile>(scopedKey('profile', userId), EMPTY_PROFILE);
}
