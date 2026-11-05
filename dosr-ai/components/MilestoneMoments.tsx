// Milestone moments (Fernando + Alex, 11-04): the big firsts get a full-screen
// celebration with confetti, and for a free account the paywall slides in right
// after, while the high is still there. Each first happens once per account.
//
//   first meal logged · first workout logged · first PR · first protein goal hit
//
// The first DOSE has its own paywall (lib/useFirstDosePaywall.ts). Rules so it
// never feels spammy: one milestone paywall per day at most, never for Pro,
// never while another paywall or the Pro welcome is up, never during the tour.
import { useEffect, useRef, useState } from 'react';
import { useAppData } from '../lib/AppDataContext';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { useNutrition } from '../lib/nutritionPlan';
import { sessionBest1RM } from '../lib/lifts';
import { localDateStr } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { isTourEventsActive } from '../lib/tourEvents';
import { useCelebrate } from './Celebration';
import type { IconName } from './Icon';

type Kind = 'meal' | 'workout' | 'pr' | 'protein';
type Seen = { done: Partial<Record<Kind, string>>; paywallDay?: string };

const MOMENTS: Record<Kind, { title: string; body: string; icon: IconName }> = {
  meal: { title: 'First meal logged!', body: 'Every meal you log makes your targets smarter.', icon: 'flame' },
  workout: { title: 'First workout in the books!', body: 'Day one is the hardest one. You did it.', icon: 'activity' },
  pr: { title: 'New PR!', body: 'Stronger than you have ever been on this lift.', icon: 'star' },
  protein: { title: 'Protein goal hit!', body: 'This is how muscle gets built. Do it again tomorrow.', icon: 'badge' },
};

// Wait out the launch (data hydrating and syncing is not the user doing something).
const SETTLE_MS = 4000;
// The modal celebration lives 4.5 s; the paywall slides up as it fades.
const PAYWALL_AFTER_MS = 3800;

export function MilestoneMoments() {
  const { nutritionLogs, liftSessions, hydrated } = useAppData();
  const { eaten, targets } = useNutrition();
  const { isPaid, entitlementsKnown, presentPaywall, paywallVisible, welcomeVisible } = useRevenueCat();
  const celebrate = useCelebrate();
  const { userId, hydrated: userHydrated } = useLocalUserId();
  const [seen, setSeen, seenHydrated] = usePersistentState<Seen>(scopedKey('milestones', userId), { done: {} });

  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(t);
  }, []);
  const ready = settled && hydrated && userHydrated && seenHydrated;

  // Counts at the moment we became ready: anything after that is the user's own doing.
  const base = useRef<{ meals: number; lifts: Set<string> } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const fire = (kind: Kind) => {
    if (seen.done[kind]) return;
    const today = localDateStr();
    const m = MOMENTS[kind];
    haptic('success');
    celebrate({ level: 'modal', title: m.title, body: m.body, icon: m.icon, confetti: true });
    const paywall =
      entitlementsKnown && !isPaid && seen.paywallDay !== today && !isTourEventsActive() && !paywallVisible && !welcomeVisible;
    setSeen((s) => ({ done: { ...s.done, [kind]: today }, paywallDay: paywall ? today : s.paywallDay }));
    if (paywall) {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => presentPaywall(), PAYWALL_AFTER_MS);
    }
  };

  // Meals: the first one this account ever logs.
  useEffect(() => {
    if (!ready) return;
    if (!base.current) {
      base.current = { meals: nutritionLogs.length, lifts: new Set(liftSessions.map((s) => s.id)) };
      return;
    }
    if (base.current.meals === 0 && nutritionLogs.length > 0 && nutritionLogs.length <= 6) fire('meal');
    base.current.meals = nutritionLogs.length;
    // fire reads the latest state; only the count change matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, nutritionLogs.length]);

  // Lifts: the first workout ever, or the first PR ever.
  useEffect(() => {
    if (!ready || !base.current) return;
    const known = base.current.lifts;
    const fresh = liftSessions.filter((s) => !known.has(s.id));
    if (!fresh.length) return;
    const hadAny = known.size > 0;
    fresh.forEach((s) => known.add(s.id));
    if (fresh.length > 3) return; // a sync, not a log
    if (!hadAny) {
      fire('workout');
      return;
    }
    const isPr = fresh.some((s) => {
      const prior = liftSessions.filter((x) => x.exerciseId === s.exerciseId && !fresh.includes(x));
      const best = Math.max(0, ...prior.map((x) => sessionBest1RM(x.sets)));
      return best > 0 && sessionBest1RM(s.sets) > best;
    });
    if (isPr) fire('pr');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, liftSessions]);

  // Protein: the first day the goal is reached (not one already met at launch).
  const wasHit = useRef<boolean | null>(null);
  useEffect(() => {
    if (!ready) return;
    const hit = targets.p > 0 && eaten.p >= targets.p;
    if (wasHit.current === false && hit) fire('protein');
    wasHit.current = hit;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, eaten.p, targets.p]);

  return null;
}
