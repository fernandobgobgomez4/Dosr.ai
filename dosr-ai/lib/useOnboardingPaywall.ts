// The onboarding paywall (Fernando 11-18, lab MpyvJWsaJoL6eQsUyrgNC2): the Pro
// sheet a new user sees once, right when their plan is ready.
//   · "Go to Home" on the last onboarding screen → offer() straight away.
//   · "Build my food plan" → defer(), and the food builder calls offer() after
//     "Looks right. Start" saves the plan (they're most invested there).
// Rules: once per account (same keying as the rest of the account's data), never
// for Pro, never while the entitlement is still unknown (a miss is a miss), and
// it does NOT spend the one-a-day automatic paywall budget (lib/autoPaywall.ts):
// his call, so a first dose the same day still gets its own sheet.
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

// The food-plan path's "offer it when the builder finishes" only holds for a day: someone who
// leaves the builder and redoes it weeks later from Goals isn't at the end of onboarding.
const PENDING_FOR_MS = 24 * 60 * 60 * 1000;

export function useOnboardingPaywall() {
  const { userId, hydrated: userHydrated } = useLocalUserId();
  const [shown, setShown, shownHydrated] = usePersistentState<boolean>(scopedKey('onboardingPaywallShown', userId), false);
  // When defer() was called (ms), 0 = nothing pending.
  const [pendingAt, setPendingAt, pendingHydrated] = usePersistentState<number>(scopedKey('onboardingPaywallPendingAt', userId), 0);
  const [afterVerify, setAfterVerify, verifyHydrated] = usePersistentState<boolean>(scopedKey('onboardingPaywallAfterVerify', userId), false);
  const { isPaid, entitlementsKnown, presentPaywall } = useRevenueCat();
  const ready = userHydrated && shownHydrated && pendingHydrated && verifyHydrated;

  /** Show the sheet now, or after `delayMs` (to let a toast finish). Returns whether it will show. */
  const offer = useCallback(
    (delayMs = 0) => {
      if (!ready || shown) return false;
      setPendingAt(0); // one chance: a miss (entitlement unknown, Pro, mid-workout) doesn't carry over
      // The email path waits for its moment instead: only Pro or an actual showing ends it,
      // so confirming mid-workout doesn't lose it (it opens on the next Home without one).
      if (isPaid) setAfterVerify(false);
      if (!entitlementsKnown || isPaid || gymState().workout) return false;
      setAfterVerify(false);
      setShown(true);
      // Re-check at open time: a workout started during the toast still wins (rule 12).
      if (delayMs > 0) setTimeout(() => !gymState().workout && presentPaywall('onboarding'), delayMs);
      else presentPaywall('onboarding');
      return true;
    },
    [ready, shown, entitlementsKnown, isPaid, setShown, setPendingAt, setAfterVerify, presentPaywall],
  );

  /** The food-plan path: remember to offer it when the builder finishes. */
  const defer = useCallback(() => {
    if (ready && !shown && !isPaid) setPendingAt(Date.now());
  }, [ready, shown, isPaid, setPendingAt]);

  /** The email path: remember to offer it on their first Home once they have a session. */
  const deferUntilVerified = useCallback(() => {
    if (ready && !shown) setAfterVerify(true);
  }, [ready, shown, setAfterVerify]);

  const pending = ready && !shown && pendingAt > 0 && Date.now() - pendingAt < PENDING_FOR_MS;
  return { offer, defer, deferUntilVerified, pending, verifyPending: ready && !shown && afterVerify };
}
