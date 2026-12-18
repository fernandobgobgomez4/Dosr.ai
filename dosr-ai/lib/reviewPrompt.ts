// The App Store / Play rating prompt (research AS2, Fernando's call 11-06: "any
// happy moment"). Three moments can ask: a new lift PR, finishing the First
// Week guide, and a good Sunday "Your week" card. Whichever comes first wins.
//
// Apple shows the system prompt at most ~3 times a year per person and may
// silently skip it (and never shows it in TestFlight), so every ask is spent
// carefully. Gates, all required:
//   - the account is at least 3 days old (they've seen enough to judge)
//   - no automatic paywall today (never a rating ask on a paywall day)
//   - not asked on this app version, and not in the last 90 days
// No "Do you like DOSR-AI?" pre-question: Apple 5.6.1 restricts review gating.
import { useCallback, useRef } from 'react';
import * as StoreReview from 'expo-store-review';
import { localDateStr } from './dates';
import { usePersistentState } from './storage';
import { scopedKey, useLocalUserId } from './localUserId';
import { useAutoPaywallBudget } from './autoPaywall';
import { useProfile } from './profile';
import { useDoses } from './AppDataContext';
import { currentAppVersion } from './appRelease';
import { track } from './analytics';

export type ReviewMoment = 'pr' | 'first-week' | 'good-week';

const MIN_ACCOUNT_DAYS = 3;
const MIN_GAP_DAYS = 90;
const DAY_MS = 86_400_000;

type Asked = { version: string | null; on: string } | null;

// Someone just came back after days away (components/WelcomeBack.tsx): not the
// moment to ask for a rating. Module-level, so it lasts until the app restarts.
let quietThisSession = false;
export const quietReviewThisSession = () => {
  quietThisSession = true;
};

export function useReviewPrompt() {
  const { userId } = useLocalUserId();
  const [asked, setAsked, hydrated] = usePersistentState<Asked>(scopedKey('reviewAsked', userId), null);
  const paywall = useAutoPaywallBudget();
  const [profile] = useProfile();
  const { doses } = useDoses();
  const busy = useRef(false);

  return useCallback(
    async (moment: ReviewMoment, delayMs = 1800) => {
      if (busy.current || quietThisSession || !hydrated || !paywall.ready) return;
      // A paywall already went up today: stay quiet.
      if (!paywall.available) return;

      const version = currentAppVersion();
      if (asked && (asked.version === version || Date.now() - new Date(asked.on).getTime() < MIN_GAP_DAYS * DAY_MS)) return;

      // Account age: onboarding's open date, or the oldest dose for accounts made before it existed.
      const firstDose = (doses || []).reduce<string | null>((min, d) => (!min || d.date < min ? d.date : min), null);
      const started = [profile.openedAt?.slice(0, 10), firstDose].filter(Boolean).sort()[0];
      if (!started || Date.now() - new Date(started).getTime() < MIN_ACCOUNT_DAYS * DAY_MS) return;

      busy.current = true;
      try {
        if (!(await StoreReview.isAvailableAsync()) || !(await StoreReview.hasAction())) return;
        // Let the celebration land first; the system sheet would cut it off.
        await new Promise((r) => setTimeout(r, delayMs));
        setAsked({ version, on: localDateStr() });
        track('review_prompt_shown', { moment });
        await StoreReview.requestReview();
      } catch {
        // The store said no or isn't there (web, simulator): nothing to do.
      } finally {
        busy.current = false;
      }
    },
    [hydrated, paywall.ready, paywall.available, asked, setAsked, profile.openedAt, doses],
  );
}
