// The first-dose paywall — shown ONCE, right after a user's first logged dose,
// once the log confirmation (the ring toast) has had its moment. It is the
// one place the app brings Pro up on its own; every other paywall is a tap on
// a lock. Design: docs/labs/pro-lab (the "Personal" sheet on phone A).
//
// Call the returned function right after recordDose(). It decides:
//   • first dose ever for this account (nothing in `doses` before this one)
//   • free tier, and the entitlement is actually known (never on the
//     cold-start window where isPro is a placeholder false)
//   • not shown before for this account — a per-user flag, same keying as
//     the rest of the account's data (lib/localUserId.ts)
// and then opens the 'first-dose' paywall after the toast. A miss (say the
// entitlement wasn't known yet) is a miss: the sheet is about Entry #1 and is
// never shown for Entry #2.
import { useCallback, useEffect } from 'react';
import { useDoses, usePrefs } from './AppDataContext';
import { scopedKey, useLocalUserId } from './localUserId';
import { usePersistentState } from './storage';
import { useRevenueCat } from './RevenueCatContext';
import { SHUTTER_LIFETIME } from '../components/ShutterToast';
import { useAutoPaywallBudget } from './autoPaywall';
import { gymState, useGymBusy } from './gymSession';
import { setSheetComing } from './sheetComing';
import { afterLesson } from './lessonOpen';
import { trackPaywallSkip } from './analytics';
import { useOnboardingPaywall } from './useOnboardingPaywall';

// The first dose of the day gets the ring toast; the sheet slides up a beat
// after it has left.
const AFTER_TOAST_MS = SHUTTER_LIFETIME.ring + 400;

// Module-level, not per screen: a first dose logged from Sites mid-workout is still shown by Home.
const heldFirstDose = { current: false };
// Also module-level, and never cleared on unmount (audit 11-18): the flag is spent the moment
// the timer starts, so a screen closing inside the delay (log from Sites, back out) used to
// cancel the one first-dose sheet for good. The sheet is the root paywall, so it opens fine
// after the screen that asked for it is gone. A workout started meanwhile still wins.
const timer = { current: null as ReturnType<typeof setTimeout> | null };
// Already spent (flag set) but a workout started inside the delay: opens when it ends.
const heldOpen = { current: null as null | (() => void) };
// Armed, waiting or held: the sheet is on its way (lib/sheetComing.ts, read by the tour).
function syncComing() {
  setSheetComing('first-dose', !!timer.current || !!heldOpen.current || heldFirstDose.current);
}
function openAfterToast(open: () => void) {
  if (timer.current) clearTimeout(timer.current);
  timer.current = setTimeout(() => {
    timer.current = null;
    // A lesson opened from the log's moment card is on screen: the sheet waits until it closes (D2).
    afterLesson(() => {
      if (gymState().workout || gymState().open) heldOpen.current = open;
      else open();
      syncComing();
    });
    syncComing();
  }, AFTER_TOAST_MS);
  syncComing();
}

// Why a first dose that earned the sheet doesn't get it (PostHog paywall_skipped), or null.
function firstDoseSkip(known: boolean, paid: boolean, budgetLeft: boolean) {
  if (!known) return 'pro_unknown' as const;
  if (paid) return 'already_pro' as const;
  if (!budgetLeft) return 'daily_budget' as const;
  return null;
}

export function useFirstDosePaywall() {
  const { doses } = useDoses();
  const { hydrated } = usePrefs();
  const { userId, hydrated: userHydrated } = useLocalUserId();
  const [shown, setShown, shownHydrated] = usePersistentState<boolean>(
    scopedKey('firstDosePaywallShown', userId),
    false,
  );
  const { isPro, entitlementsKnown, presentPaywall } = useRevenueCat();
  // Shared with the milestone moments: one automatic paywall a day.
  const budget = useAutoPaywallBudget();
  // Queue #49 B (12-03): right after The Deal, the first log's sheet is the onboarding one.
  const { firstLogSince, offer: offerOnboarding } = useOnboardingPaywall();

  // First dose logged during a live workout: hold the sheet until the workout ends (rule 12: wait, don't drop).
  // "Ended" = no workout AND the summary closed (gym.open stays true while it's on screen).
  const inGym = useGymBusy(); // a boolean: not woken by every Gym Mode edit (C2 #2)
  useEffect(() => {
    if (!inGym && heldOpen.current) {
      const open = heldOpen.current;
      heldOpen.current = null;
      syncComing();
      // Went Pro during the workout: nothing to offer.
      if (!isPro) openAfterToast(open);
      else trackPaywallSkip('first_dose', 'already_pro');
      return;
    }
    if (inGym || !heldFirstDose.current) return;
    heldFirstDose.current = false;
    syncComing();
    // Same checks as the immediate path: they may have gone Pro, or spent today's paywall, meanwhile.
    if (shown) return;
    const skip = firstDoseSkip(entitlementsKnown, isPro, budget.available);
    if (skip) {
      trackPaywallSkip('first_dose', skip);
      return;
    }
    setShown(true);
    budget.spend();
    openAfterToast(() => presentPaywall('first-dose', { placement: 'first_dose' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inGym]);

  // `doses` here is the array BEFORE the dose being saved lands (addDose is a
  // state update), so its length is "how many doses existed already".
  // Returns true when the sheet is on its way, so the caller doesn't stack another sheet on it (audit 11-18).
  return useCallback((): boolean => {
    // Their first log since The Deal (queue #49 B): the onboarding sheet opens at this sheet's
    // beat, in its place. Mid-workout it waits, and Home opens it once the workout is over.
    if (firstLogSince > 0) {
      if (gymState().workout) return true;
      return offerOnboarding(AFTER_TOAST_MS, 'after_first_log');
    }
    if (!hydrated || !userHydrated || !shownHydrated || shown) return false;
    if (doses.length > 0) return false;
    // Due but not shown (cold start, Pro, or a milestone paywall already showed today): say why.
    const skip = firstDoseSkip(entitlementsKnown, isPro, budget.available);
    if (skip) {
      trackPaywallSkip('first_dose', skip);
      return false;
    }
    if (gymState().workout) {
      heldFirstDose.current = true; // shows once the workout ends
      syncComing();
      return true;
    }
    setShown(true);
    budget.spend();
    openAfterToast(() => presentPaywall('first-dose', { placement: 'first_dose' }));
    return true;
  }, [
    hydrated,
    userHydrated,
    shownHydrated,
    shown,
    doses.length,
    entitlementsKnown,
    isPro,
    setShown,
    presentPaywall,
    budget,
    firstLogSince,
    offerOnboarding,
  ]);
}
