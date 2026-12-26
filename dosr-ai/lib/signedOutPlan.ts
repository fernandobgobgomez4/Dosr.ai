// The plan someone builds before they have an account (12-06, lab 1GuXqoitMzYK85mf9fYtEh: sign-in
// moved from the first screen to "Save your plan" on the last one).
//
// Signed out, every per-account key resolves to the shared signed-out bucket (scopedKey(base, '')
// = `${base}:_none`, lib/localUserId.ts). Onboarding saves into it as it always did, so Your plan
// reads real saved numbers. When "Save your plan" lands an account, onboarding saves the same
// answers again under the account, with the gym plan as the lift card left it (app/onboarding.tsx), and this forgets the signed-out copy, so
// the next person to onboard signed out on this phone starts clean. Nothing here ever reaches the
// database: sync runs only with a session, and the signed-out bucket has none.
import { scopedKey } from './localUserId';
import { forgetPersistentKeys } from './storage';
import { NUTRITION_PLAN_KEY } from './nutritionPlan';
import { WATER_KEYS } from './water';

// Every key onboarding's save() writes, plus its draft. Keep in step with save() in app/onboarding.tsx.
const KEYS = [
  'userName',
  'nickname',
  'demographics',
  'unitSystem',
  'gymPlan',
  'nutritionGoals',
  NUTRITION_PLAN_KEY,
  WATER_KEYS.plan, // water units follow the body units (save(), d933dfd)
  'protocols',
  'customCompounds',
  'profile',
  'onboardingDraft',
  'onboardingRun',
  'foodAiConsent', // a yes on the first food log, before the account: the next person is asked themselves (D7)
];

export function forgetSignedOutPlan() {
  forgetPersistentKeys(KEYS.map((k) => scopedKey(k, '')));
}
