// The first-dose paywall — shown ONCE, right after a user's first logged dose,
// once the log confirmation (the ring toast) has had its moment. It is the
// one place the app brings Pro up on its own; every other paywall is a tap on
// a lock. Design: docs/labs/pro-lab (the "Personal" sheet on phone A).
//
// Call the returned function right after recordDose(). It decides:
//   • first dose ever for this account (nothing in `doses` before this one)
//   • free tier, and the entitlement is actually known (never on the
//     cold-start window where isPaid is a placeholder false)
//   • not shown before for this account — a per-user flag, same keying as
//     the rest of the account's data (lib/localUserId.ts)
// and then opens the 'first-dose' paywall after the toast. A miss (say the
// entitlement wasn't known yet) is a miss: the sheet is about Entry #1 and is
// never shown for Entry #2.
import { useCallback, useEffect, useRef } from 'react';
import { useAppData } from './AppDataContext';
import { scopedKey, useLocalUserId } from './localUserId';
import { usePersistentState } from './storage';
import { useRevenueCat } from './RevenueCatContext';
import { SHUTTER_LIFETIME } from '../components/ShutterToast';
import { useAutoPaywallBudget } from './autoPaywall';

// The first dose of the day gets the ring toast; the sheet slides up a beat
// after it has left.
const AFTER_TOAST_MS = SHUTTER_LIFETIME.ring + 400;

export function useFirstDosePaywall() {
  const { doses, hydrated } = useAppData();
  const { userId, hydrated: userHydrated } = useLocalUserId();
  const [shown, setShown, shownHydrated] = usePersistentState<boolean>(
    scopedKey('firstDosePaywallShown', userId),
    false,
  );
  const { isPaid, entitlementsKnown, presentPaywall } = useRevenueCat();
  // Shared with the milestone moments: one automatic paywall a day.
  const budget = useAutoPaywallBudget();

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  // `doses` here is the array BEFORE the dose being saved lands (addDose is a
  // state update), so its length is "how many doses existed already".
  return useCallback(() => {
    if (!hydrated || !userHydrated || !shownHydrated || shown) return;
    if (doses.length > 0) return;
    if (!entitlementsKnown || isPaid) return;
    if (!budget.available) return; // a milestone paywall already showed today
    setShown(true);
    budget.spend();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => presentPaywall('first-dose'), AFTER_TOAST_MS);
  }, [
    hydrated,
    userHydrated,
    shownHydrated,
    shown,
    doses.length,
    entitlementsKnown,
    isPaid,
    setShown,
    presentPaywall,
    budget,
  ]);
}
