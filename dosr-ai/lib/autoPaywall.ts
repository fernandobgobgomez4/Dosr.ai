// One automatic paywall a day (walkthrough #03, 11-05). The first-dose sheet
// and the milestone moments each used to keep their own limit, so a new user
// could log a dose and then a meal and get two paywalls on day one. Both now
// spend from this one budget: whichever moment comes first that day shows it,
// the other stays quiet. A tap on a Pro lock is never limited.
import { useCallback } from 'react';
import { localDateStr } from './dates';
import { usePersistentState } from './storage';
import { scopedKey, useLocalUserId } from './localUserId';

export function useAutoPaywallBudget() {
  const { userId, hydrated: userHydrated } = useLocalUserId();
  const [day, setDay, hydrated] = usePersistentState<string | null>(scopedKey('autoPaywallDay', userId), null);
  const ready = userHydrated && hydrated;
  const available = ready && day !== localDateStr();
  const spend = useCallback(() => setDay(localDateStr()), [setDay]);
  return { ready, available, spend };
}
