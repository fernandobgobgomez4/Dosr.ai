// The first log made before an account exists (E3, C133, 12-18): Your plan's button logs the lead card
// while they may still be signed out, so the dose, meal, set or glass lands in the signed-out bucket
// (scopedKey(base, '') = `${base}:_none`, lib/localUserId.ts). When "Save your plan" lands an account
// (Apple, Google, email, or "Not now"'s anonymous one), onboarding's claim calls carrySignedOutLogs:
// the logs made during this run (C134: never older signed-out history) join the account's own, merged
// by id, then leave the signed-out bucket. Nothing is lost (an account that already finished onboarding keeps its data AND gets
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
// What a first log can write: Log Dose (plus its Sites entry), Quick log, the lift card (one lift, cardio, a whole
// Gym Mode workout; the plan it leaves is carried by onboarding's save), and the
// foods / exercises those sheets save on the side (a meal from search, photo or voice lives in
// nutritionCustomFoods, and a log whose food is missing shows nothing). The side lists go first, so a
// log never lands on the account before the food or exercise it points at.
const LISTS = ['nutritionCustomFoods', 'customExercises', 'doses', 'siteLogs', 'nutritionLogs', 'liftSessions_v2'] as const;

type Seen = { done: Record<string, string> };

// This run's mark (C134, 12-18): only logs made during THIS onboarding run are carried. On a phone with
// older signed-out history (the pre-anonymous "Not now", C92) that history stays where it is, so on a
// shared phone one person's logs never land in another's account. The mark is what the signed-out
// bucket already held when Your plan's log sheet first opened; anything not in it is this run's.
const RUN_KEY = 'signedOutRun';
type RunMark = { lists: Record<string, string[]>; water: number[]; at?: number };
// A run left without a claim (abandoned) doesn't hand its log to whoever onboards on this phone later:
// its mark lapses after a day, and a new run marks afresh.
const MARK_TTL_MS = 24 * 60 * 60 * 1000;
const live = (m: RunMark | null): m is RunMark => !!m && typeof m.at === 'number' && Date.now() - m.at < MARK_TTL_MS;

/** Note what the signed-out bucket holds before this run's first log (kept across a relaunch: the
 *  first mark wins until a claim carries it, for a day). Resolve before opening the sheet. */
export async function markSignedOutRun(): Promise<void> {
  const key = scopedKey(RUN_KEY, '');
  if (live(await readPersistentValue<RunMark | null>(key, null))) return;
  const lists: Record<string, string[]> = {};
  for (const k of LISTS) lists[k] = (await readPersistentValue<WithId[]>(scopedKey(k, ''), [])).map((r) => String(r.id));
  const day = await readPersistentValue<WaterDay>(scopedKey(WATER_KEYS.day, ''), EMPTY_WATER_DAY);
  const water = day.date === localDateStr() ? day.entries.map((e) => e.t) : [];
  updatePersistentValue<RunMark | null>(key, () => ({ lists, water, at: Date.now() }), null);
  await flushPersistentWrites();
}

/**
 * Move this run's signed-out logs (and the first-log flags) onto account `toId`. Each account key is
 * read before it's written, so a key no screen has loaded yet is merged with what's on disk, never
 * overwritten. The signed-out copy loses this run's rows only once the account's copy is on disk. Safe
 * to call twice, and a no-op with no run mark or when `toId` is '' (no account).
 */
export async function carrySignedOutLogs(toId: string): Promise<void> {
  if (!toId) return;
  const mark = await readPersistentValue<RunMark | null>(scopedKey(RUN_KEY, ''), null);
  if (!live(mark)) return;
  const from = (k: string) => scopedKey(k, '');
  const to = (k: string) => scopedKey(k, toId);
  const before = (k: string) => new Set(mark.lists[k] ?? []);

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
    const old = before(k);
    const theirs = (await readPersistentValue<WithId[]>(from(k), [])).filter((r) => !old.has(String(r.id)));
    if (!theirs.length) continue;
    await readPersistentValue<WithId[]>(to(k), []);
    updatePersistentValue<WithId[]>(to(k), (prev) => mergeById(prev ?? [], theirs), []);
  }
  // Water: today's entries, and the count the rest of the app reads (AppDataContext 'water'), worked out
  // again from the merged entries so it matches them.
  const today = localDateStr();
  const oldWater = new Set(mark.water);
  const bucketDay = await readPersistentValue<WaterDay>(from(WATER_KEYS.day), EMPTY_WATER_DAY);
  const outDay: WaterDay = { ...bucketDay, entries: bucketDay.entries.filter((e) => !oldWater.has(e.t)) };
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

  // Once the account's copy is on disk, the signed-out bucket goes back to what it held before this
  // run (older history untouched), and the mark and the run's flags go. A kill in between leaves the
  // mark and the rows, and the next claim merges again by id (nothing doubled). A failed write keeps
  // everything.
  if (!(await flushPersistentWrites())) return;
  const gone: string[] = [];
  for (const k of LISTS) {
    const old = before(k);
    const left = (await readPersistentValue<WithId[]>(from(k), [])).filter((r) => old.has(String(r.id)));
    if (left.length) updatePersistentValue<WithId[]>(from(k), () => left, []);
    else gone.push(from(k));
  }
  const dayLeft = bucketDay.entries.filter((e) => oldWater.has(e.t));
  if (dayLeft.length) updatePersistentValue<WaterDay>(from(WATER_KEYS.day), () => ({ ...bucketDay, entries: dayLeft }), EMPTY_WATER_DAY);
  else gone.push(from(WATER_KEYS.day), from('water'), from('waterDate'));
  forgetPersistentKeys([
    ...gone, from(RUN_KEY),
    from('onboardingPaywallShown'), from('firstDosePaywallShown'), from('onboardingPaywallAfterLogAt'),
    from('autoPaywallDay'), from('milestones'),
  ]);
  await flushPersistentWrites();
}
