// The onboarding paywall (Fernando 11-18, lab MpyvJWsaJoL6eQsUyrgNC2): the Pro
// sheet a new user sees once.
//   · Leaving The Deal → deferUntilFirstLog() (Fernando 12-03, queue #49 option B, lab
//     HCCmPatUN8oHU8PriVNbeA): onboarding ends on The Deal, and the sheet opens right after
//     their first log (dose, meal, workout or water), whichever comes first, once. The dose
//     and meal/workout moments open it at their usual beat (lib/useFirstDosePaywall.ts,
//     components/MilestoneMoments.tsx) in place of their own sheet; anything else (water, or a
//     log made while another sheet or the tour was up) opens it on the next clear Home
//     (app/(tabs)/index.tsx), as does no log at all within 48 hours. Until 12-03 it opened
//     right as they left The Deal ('after_deal'), and spent the day's budget before any log.
//   · (Until 12-05) "Build my food plan" → defer(); onboarding no longer routes to the builder, but
//     a first step saved before then still can. The food builder calls offer() after
//     "Looks right. Start" saves the plan (they're most invested there).
// Rules: once per account (same keying as the rest of the account's data), never
// for Pro, never while the entitlement is still unknown (a miss is a miss), and
// it spends the one-a-day automatic paywall budget (lib/autoPaywall.ts, 11-29):
// one Pro sheet a day. The first-log offer IS that day's sheet, so it no longer
// cancels the first-log moments: it lands on one of them.
//
// Email sign-ups (Fernando 11-18): no account exists until they tap the link, so
// they get it the first time they're on Home WITH a session (deferUntilVerified +
// OnboardingVerifyOffer in app/_layout.tsx). The local user id is the same before
// and after confirming (lib/localUserId.ts), so the flag carries over. No expiry:
// verifying a week later still counts as their first real Home.
//
// The sheet is the root paywall (presentPaywall('onboarding')), so it survives
// the screen that asked for it navigating away. No unmount cleanup on purpose.
import { useCallback } from 'react';
import { scopedKey, useLocalUserId } from './localUserId';
import { usePersistentState } from './storage';
import { useRevenueCat } from './RevenueCatContext';
import { gymState } from './gymSession';
import { track, trackPaywallSkip } from './analytics';
import { setSheetComing } from './sheetComing';
import { afterLesson } from './lessonOpen';
import { useAutoPaywallBudget } from './autoPaywall';

export type OnboardingPaywallPlacement = 'after_first_log' | 'no_log_48h' | 'after_food_plan' | 'after_verify';

// The food-plan path's "offer it when the builder finishes" only holds for a day: someone who
// leaves the builder and redoes it weeks later from Goals isn't at the end of onboarding.
const PENDING_FOR_MS = 24 * 60 * 60 * 1000;
// No log this long after The Deal: the sheet opens on their next clear Home anyway, so nobody misses it.
export const FIRST_LOG_WAIT_MS = 48 * 60 * 60 * 1000;
// One showing per account per app run, across every copy of this hook: two of them can decide in
// the same commit (a first log seen by Home and by the milestone moments) before `shown` syncs.
const offeredThisRun = new Set<string>();

export function useOnboardingPaywall() {
  const { userId, hydrated: userHydrated } = useLocalUserId();
  const [shown, setShown, shownHydrated] = usePersistentState<boolean>(scopedKey('onboardingPaywallShown', userId), false);
  // When defer() was called (ms), 0 = nothing pending.
  const [pendingAt, setPendingAt, pendingHydrated] = usePersistentState<number>(scopedKey('onboardingPaywallPendingAt', userId), 0);
  const [afterVerify, setAfterVerify, verifyHydrated] = usePersistentState<boolean>(scopedKey('onboardingPaywallAfterVerify', userId), false);
  // When they left The Deal (ms), 0 = not waiting on a first log.
  const [afterLogAt, setAfterLogAt, afterLogHydrated] = usePersistentState<number>(scopedKey('onboardingPaywallAfterLogAt', userId), 0);
  const { isPro, entitlementsKnown, presentPaywall } = useRevenueCat();
  const budget = useAutoPaywallBudget();
  const ready = userHydrated && shownHydrated && pendingHydrated && verifyHydrated && afterLogHydrated;

  /** Show the sheet now, or after `delayMs` (to let a toast finish). Returns whether it will show. */
  const offer = useCallback(
    (delayMs: number, placement: OnboardingPaywallPlacement) => {
      if (!ready || shown) return false;
      setPendingAt(0); // one chance: a miss (entitlement unknown, Pro, mid-workout) doesn't carry over
      // The email and first-log paths wait for their moment instead: only Pro or an actual showing
      // ends them, so a log mid-workout doesn't lose it (it opens on the next Home without one).
      if (isPro) {
        setAfterVerify(false);
        setAfterLogAt(0);
      }
      // Due but not shown: say why (PostHog paywall_skipped), once per decision.
      const skip = !entitlementsKnown ? 'pro_unknown' : isPro ? 'already_pro' : gymState().workout ? 'workout_live' : null;
      // The first-log offer waits through an unknown entitlement (Home opens it once it's known):
      // that's not a miss, so no skip event, or PostHog would count a skip and a showing.
      const waits = placement === 'after_first_log' || placement === 'no_log_48h';
      if (skip) {
        if (!(waits && skip === 'pro_unknown')) trackPaywallSkip(placement, skip);
        return false;
      }
      const runKey = scopedKey('onboardingPaywallShown', userId);
      if (offeredThisRun.has(runKey)) return false;
      offeredThisRun.add(runKey);
      const since = afterLogAt;
      setAfterVerify(false);
      setAfterLogAt(0);
      setShown(true);
      budget.spend(); // today's one automatic sheet
      // Re-check at open time: a workout started during the toast still wins (rule 12).
      const present = () => {
        presentPaywall('onboarding', { placement });
        track('onboarding_paywall', { placement });
      };
      if (delayMs > 0) {
        setSheetComing('onboarding', true);
        setTimeout(() => {
          setSheetComing('onboarding', false);
          // Not on a lesson opened from the log's moment card: it waits until that closes (D2), and the
          // workout check runs when it would open, so one started meanwhile still wins.
          afterLesson(() => {
            if (!gymState().workout) present();
            else if (waits) {
              // A workout started inside the beat (rule 12: wait, don't drop): un-spend it, and Home
              // opens it once the workout is over.
              offeredThisRun.delete(runKey);
              setShown(false);
              setAfterLogAt(since);
            } else trackPaywallSkip(placement, 'workout_live'); // the flag is spent: this one is gone
          });
        }, delayMs);
      } else present();
      return true;
    },
    [ready, shown, userId, afterLogAt, entitlementsKnown, isPro, setShown, setPendingAt, setAfterVerify, setAfterLogAt, presentPaywall, budget],
  );

  /** The food-plan path: remember to offer it when the builder finishes. */
  const defer = useCallback(() => {
    if (ready && !shown && !isPro) setPendingAt(Date.now());
  }, [ready, shown, isPro, setPendingAt]);

  /** The email path: remember to offer it on their first Home once they have a session. */
  const deferUntilVerified = useCallback(() => {
    if (ready && !shown) setAfterVerify(true);
  }, [ready, shown, setAfterVerify]);

  /** Leaving The Deal: remember to offer it right after their first log. */
  const deferUntilFirstLog = useCallback(() => {
    if (ready && !shown && !isPro) setAfterLogAt(Date.now());
  }, [ready, shown, isPro, setAfterLogAt]);

  /**
   * Your plan's "Pro adds to this plan" (Fernando 12-06, paywall-after-plan lab, option B): a tap
   * opens the sheet now. It counts as their onboarding sheet (one per account, the lab's
   * recommended call) and as today's automatic one, so their first log stays quiet afterwards.
   */
  const openFromPlan = useCallback(() => {
    if (ready && !shown) {
      offeredThisRun.add(scopedKey('onboardingPaywallShown', userId));
      setPendingAt(0);
      setAfterVerify(false);
      setAfterLogAt(0);
      setShown(true);
      budget.spend();
      track('onboarding_paywall', { placement: 'plan_rows' });
    }
    presentPaywall('onboarding', { placement: 'plan_rows' });
  }, [ready, shown, userId, setPendingAt, setAfterVerify, setAfterLogAt, setShown, budget, presentPaywall]);

  /**
   * Onboarding v2 (E6, C91): right after Your plan, the sheet opens once, soft ("Start on free" closes it).
   * It counts as their onboarding sheet and today's automatic one, so their first log stays quiet.
   * Returns false when it won't open (shown before, Pro, or not loaded yet): onboarding moves on.
   */
  const openAfterPlan = useCallback((): boolean => {
    if (!ready || shown || isPro) return false;
    const runKey = scopedKey('onboardingPaywallShown', userId);
    if (offeredThisRun.has(runKey)) return false;
    offeredThisRun.add(runKey);
    setPendingAt(0);
    setAfterVerify(false);
    setAfterLogAt(0);
    setShown(true);
    budget.spend();
    track('onboarding_paywall', { placement: 'after_plan' });
    presentPaywall('onboarding', { placement: 'after_plan' });
    return true;
  }, [ready, shown, isPro, userId, setPendingAt, setAfterVerify, setAfterLogAt, setShown, budget, presentPaywall]);

  const pending = ready && !shown && pendingAt > 0 && Date.now() - pendingAt < PENDING_FOR_MS;
  // firstLogSince = when they left The Deal (ms) while the first-log offer waits, else 0.
  const firstLogSince = ready && !shown ? afterLogAt : 0;
  return { ready, offer, openFromPlan, openAfterPlan, defer, deferUntilVerified, deferUntilFirstLog, pending, verifyPending: ready && !shown && afterVerify, firstLogSince };
}
