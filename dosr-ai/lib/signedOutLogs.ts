// The first log made before an account exists (E3, C133, 12-18): Your plan's button logs the lead card
// while they may still be signed out, so the dose, meal, set or glass lands in the signed-out bucket
// (scopedKey(base, '') = `${base}:_none`, lib/localUserId.ts). When "Save your plan" lands an account
// (Apple, Google, email, or "Not now"'s anonymous one), onboarding's claim calls carrySignedOutLogs:
// every log in the signed-out bucket joins the account's own, merged by id, then the signed-out copy
// is forgotten. Nothing is lost (an account that already finished onboarding keeps its data AND gets
// the log) and nothing is doubled (an id already on the account is skipped, so a second run is a no-op).
//
// The one-time flags the first log spends travel with it, so the account doesn't replay them: the
// onboarding Pro sheet (shown, or still waiting for its moment), today's automatic-paywall budget,
// the first-dose sheet, and the milestone moments (no second "First workout in the books!").
//
// Sync needs nothing extra: the merged arrays are the account's own keys, and the push uploads ids it
// hasn't confirmed (lib/syncRows.ts).
import { scopedKey } from './localUserId';
import { flushPersistentWrites, forgetPersistentKeys, readPersistentValue, updatePersistentValue } from './storage';
import { localDateStr } from './dates';
import { mergeById, mergeWaterDay } from './logMerge';
import { DEFAULT_PLAN as WATER_DEFAULT_PLAN, EMPTY_WATER_DAY, OZ_PER_CUP, WATER_KEYS, sumOz, type WaterDay, type WaterHistory, type WaterPlan } from './water';

type WithId = { id: string | number };
// What a first log can write: Log Dose (plus its Sites entry), Quick log, the lift logger, and the
// foods / exercises those sheets save on the side (a meal from search, photo or voice lives in
// nutritionCustomFoods, and a log whose food is missing shows nothing). The side lists go first, so a
// log never lands on the account before the food or exercise it points at.
const LISTS = ['nutritionCustomFoods', 'customExercises', 'doses', 'siteLogs', 'nutritionLogs', 'liftSessions_v2'] as const;

type Seen = { done: Record<string, string> };

/** True when the signed-out bucket holds any log (so a claim knows there's something to carry). */
export async function hasSignedOutLogs(): Promise<boolean> {
  for (const k of LISTS) if ((await readPersistentValue<WithId[]>(scopedKey(k, ''), [])).length) return true;
  const day = await readPersistentValue<WaterDay>(scopedKey(WATER_KEYS.day, ''), EMPTY_WATER_DAY);
  return day.date === localDateStr() && day.entries.length > 0;
}

/**
 * Move the signed-out bucket's logs (and the first-log flags) onto account `toId`. Each account key is
 * read before it's written, so a key no screen has loaded yet is merged with what's on disk, never
 * overwritten. The signed-out copy is forgotten only once the account's copy is on disk. Safe to call
 * twice, and a no-op when the bucket is empty or `toId` is '' (no account).
 */
export async function carrySignedOutLogs(toId: string): Promise<void> {
  if (!toId || !(await hasSignedOutLogs())) return;
  const from = (k: string) => scopedKey(k, '');
  const to = (k: string) => scopedKey(k, toId);

  // The flags first: the moment a carried meal or set appears on the account, the milestone moments
  // and the Pro sheet already know it was spent, so neither plays twice. A "spent" one stays spent
  // (OR); a later day wins for the budget.
  const flag = async (k: string) => {
    if (!(await readPersistentValue<boolean>(from(k), false))) return;
    await readPersistentValue<boolean>(to(k), false);
    updatePersistentValue<boolean>(to(k), () => true, false);
  };
  await flag('onboardingPaywallShown');
  await flag('firstDosePaywallShown');
  // The onboarding sheet still waiting on its moment (say the entitlement wasn't known yet): it keeps
  // waiting on the account, unless the account already had its sheet.
  const waitingSince = await readPersistentValue<number>(from('onboardingPaywallAfterLogAt'), 0);
  if (waitingSince > 0) {
    const shownThere = await readPersistentValue<boolean>(to('onboardingPaywallShown'), false);
    await readPersistentValue<number>(to('onboardingPaywallAfterLogAt'), 0);
    if (!shownThere) updatePersistentValue<number>(to('onboardingPaywallAfterLogAt'), (p) => Math.max(p ?? 0, waitingSince), 0);
  }
  const budgetDay = await readPersistentValue<string | null>(from('autoPaywallDay'), null);
  if (budgetDay) {
    await readPersistentValue<string | null>(to('autoPaywallDay'), null);
    updatePersistentValue<string | null>(to('autoPaywallDay'), (p) => (p && p > budgetDay ? p : budgetDay), null);
  }
  const seen = await readPersistentValue<Seen>(from('milestones'), { done: {} });
  if (Object.keys(seen.done ?? {}).length) {
    await readPersistentValue<Seen>(to('milestones'), { done: {} });
    updatePersistentValue<Seen>(to('milestones'), (p) => ({ done: { ...seen.done, ...(p?.done ?? {}) } }), { done: {} });
  }

  for (const k of LISTS) {
    const theirs = await readPersistentValue<WithId[]>(from(k), []);
    if (!theirs.length) continue;
    await readPersistentValue<WithId[]>(to(k), []);
    updatePersistentValue<WithId[]>(to(k), (prev) => mergeById(prev ?? [], theirs), []);
  }
  // Water: today's entries, and the count the rest of the app reads (AppDataContext 'water'), worked out
  // again from the merged entries so it matches them.
  const today = localDateStr();
  const outDay = await readPersistentValue<WaterDay>(from(WATER_KEYS.day), EMPTY_WATER_DAY);
  if (outDay.date === today && outDay.entries.length) {
    const acctDay = await readPersistentValue<WaterDay>(to(WATER_KEYS.day), EMPTY_WATER_DAY);
    const plan = await readPersistentValue<WaterPlan>(to(WATER_KEYS.plan), WATER_DEFAULT_PLAN);
    // The account's last day on this phone is an older one: its total goes to history first, as the
    // water page's new-day fold does, so replacing the day never drops it.
    if (acctDay.date && acctDay.date !== today && acctDay.entries.length) {
      const done = sumOz(acctDay.entries, { ...WATER_DEFAULT_PLAN, ...plan });
      await readPersistentValue<WaterHistory>(to(WATER_KEYS.history), {});
      updatePersistentValue<WaterHistory>(to(WATER_KEYS.history), (h) => ((h ?? {})[acctDay.date] != null ? h : { ...(h ?? {}), [acctDay.date]: done }), {});
    }
    let cups = 0;
    updatePersistentValue<WaterDay>(to(WATER_KEYS.day), (prev) => {
      const next = mergeWaterDay(prev ?? EMPTY_WATER_DAY, outDay, today);
      cups = Math.round(sumOz(next.entries, { ...WATER_DEFAULT_PLAN, ...plan }) / OZ_PER_CUP);
      return next;
    }, EMPTY_WATER_DAY);
    await readPersistentValue<number>(to('water'), 0);
    await readPersistentValue<string>(to('waterDate'), '');
    updatePersistentValue<string>(to('waterDate'), () => today, '');
    updatePersistentValue<number>(to('water'), () => cups, 0);
  }

  // The signed-out copy is forgotten, so the next person to onboard signed out on this phone starts
  // clean, but only once the account's copy is on disk: a kill in between leaves both, and the next
  // claim merges again by id (nothing doubled). A failed write keeps the signed-out copy too.
  if (!(await flushPersistentWrites())) return;
  forgetPersistentKeys([
    ...LISTS.map(from), from(WATER_KEYS.day), from('water'), from('waterDate'),
    from('onboardingPaywallShown'), from('firstDosePaywallShown'), from('onboardingPaywallAfterLogAt'),
    from('autoPaywallDay'), from('milestones'),
  ]);
}
