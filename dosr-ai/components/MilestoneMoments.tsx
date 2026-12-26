// Milestone moments (Fernando + Alex, 11-04): the big firsts get a full-screen
// celebration with confetti, and for a free account the paywall slides in right
// after, while the high is still there. Each first happens once per account.
//
//   first meal logged · first workout logged · first PR · first protein goal hit
//
// The first DOSE has its own paywall (lib/useFirstDosePaywall.ts). Rules so it
// never feels spammy: one automatic paywall a day (lib/autoPaywall.ts, shared
// with the first-dose sheet), never for Pro,
// never while another paywall or the Pro welcome is up, never during the tour.
import { useEffect, useRef, useState } from 'react';
import { useLiftSessions, useFoodLogs, useGymSetup, usePrefs } from '../lib/AppDataContext';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { useNutrition } from '../lib/nutritionPlan';
import { LIFT_EXERCISES, beatsPR, priorBest1RM, sessionBest1RM, topSetOf, type LiftSession } from '../lib/lifts';
import { localDateStr } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { isTourEventsActive } from '../lib/tourEvents';
import { useCelebrate, type MomentArt } from './Celebration';
import { useAutoPaywallBudget } from '../lib/autoPaywall';
import { useGymBusy } from '../lib/gymSession';
import { useLiteLiftOpen } from '../lib/liteLift';
import { trackPaywallSkip } from '../lib/analytics';
import { useOnboardingPaywall } from '../lib/useOnboardingPaywall';

type Kind = 'meal' | 'workout' | 'pr' | 'protein';
type Seen = { done: Partial<Record<Kind, string>> };

const MOMENTS: Record<Kind, { title: string; body: string; art: MomentArt; kicker: string }> = {
  meal: { title: 'First meal logged!', body: 'Every meal you log makes your targets smarter.', art: 'eat', kicker: 'First meal' },
  workout: { title: 'First workout in the books!', body: 'Day one is the hardest one. You did it.', art: 'jump', kicker: 'First workout' },
  pr: { title: 'New PR!', body: 'Stronger than you have ever been on this lift.', art: 'flex', kicker: 'Personal record' },
  protein: { title: 'Protein goal hit!', body: 'This is how muscle gets built. Do it again tomorrow.', art: 'belly-pat', kicker: 'Protein goal' },
};

// Wait out the launch (data hydrating and syncing is not the user doing something).
const SETTLE_MS = 4000;
// The modal celebration lives 4.5 s; the paywall slides up as it fades.
const PAYWALL_AFTER_MS = 3800;

// Every log id carries the moment it was made (`n1731...`, `ls_1731...`).
// A log only counts when it was made on this phone after launch settled:
// logs pulled down from the account at sign-in are history, not a first
// (11-09: signing back in fired "First meal logged!" for old meals).
const madeAt = (id: string) => Number(/\d{13}/.exec(id)?.[0] ?? 0);

export function MilestoneMoments() {
  const { customExercises } = useGymSetup();
  const { hydrated, unitSystem } = usePrefs();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const { eaten, targets, hasTargets, findFood } = useNutrition();
  const { isPro, entitlementsKnown, presentPaywall, paywallVisible, welcomeVisible } = useRevenueCat();
  const celebrate = useCelebrate();
  // One automatic paywall a day, shared with the first-dose sheet.
  const budget = useAutoPaywallBudget();
  // Queue #49 B (12-03): right after The Deal, the first log's sheet is the onboarding one.
  const { firstLogSince, offer: offerOnboarding } = useOnboardingPaywall();
  // Never mid-workout (11-17): Gym Mode writes each set to history as you go, so the first-workout /
  // PR moment (and its paywall) waits until the workout is over and you're back out.
  const gymBusy = useGymBusy(); // a boolean: wakes on start/open/end, not every edit (C2 #2)
  // The Home quick lift logger saves set by set too: wait for it to close, then judge the whole row.
  const liteLift = useLiteLiftOpen();
  const inGym = gymBusy || liteLift;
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
  const readyAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  // The number that earned it, on the card: it's about them, so it feels earned.
  const kg = (v: number) => (unitSystem === 'imperial' ? `${Math.round(v * 2.20462)} lb` : `${Math.round(v * 10) / 10} kg`);
  const liftName = (id: string) => [...LIFT_EXERCISES, ...(customExercises || [])].find((x) => x.id === id)?.l ?? 'Lift';
  const liftStat = (s: LiftSession, prior?: number) => {
    const top = topSetOf(s.sets);
    if (!top || !top.weight) return liftName(s.exerciseId);
    return prior ? `${liftName(s.exerciseId)} · ${kg(prior)} → ${kg(top.weight)}` : `${liftName(s.exerciseId)} · ${kg(top.weight)} × ${top.reps}`;
  };

  const fire = (kind: Kind, stat?: string) => {
    if (seen.done[kind]) return;
    const today = localDateStr();
    const m = MOMENTS[kind];
    haptic('success');
    celebrate({ level: 'modal', big: true, title: m.title, body: m.body, art: m.art, kicker: m.kicker, stat, confetti: true });
    // Their first log since The Deal (queue #49 B): the onboarding sheet slides up as the
    // celebration fades, in place of this moment's own. Over the tour or another sheet it waits,
    // and Home opens it once the screen is clear.
    if (firstLogSince > 0) {
      setSeen((s) => ({ done: { ...s.done, [kind]: today } }));
      if (!isTourEventsActive() && !paywallVisible && !welcomeVisible) offerOnboarding(PAYWALL_AFTER_MS, 'after_first_log');
      return;
    }
    // The first that earned a paywall, and why it didn't get one (PostHog paywall_skipped).
    const skip = !entitlementsKnown
      ? 'pro_unknown'
      : isPro
        ? 'already_pro'
        : !budget.available
          ? 'daily_budget'
          : isTourEventsActive()
            ? 'tour'
            : paywallVisible || welcomeVisible
              ? 'sheet_open'
              : null;
    setSeen((s) => ({ done: { ...s.done, [kind]: today } }));
    const placement = `milestone_${kind}` as const;
    if (skip) trackPaywallSkip(placement, skip);
    else {
      budget.spend();
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => presentPaywall('default', { placement }), PAYWALL_AFTER_MS);
    }
  };

  // Meals: the first one this account ever logs.
  useEffect(() => {
    if (!ready) return;
    if (!base.current) {
      base.current = { meals: nutritionLogs.length, lifts: new Set(liftSessions.map((s) => s.id)) };
      readyAt.current = Date.now();
      return;
    }
    // Rule 12: a meal logged mid-workout (Home quick food) waits; this re-runs when the workout ends.
    if (inGym) return;
    // First ever = every meal on the account was made here, after launch.
    const allNew = nutritionLogs.length > 0 && nutritionLogs.every((l) => madeAt(l.id) >= readyAt.current);
    if (base.current.meals === 0 && allNew && nutritionLogs.length <= 6) {
      // The whole meal, not just the last food on it: "Salmon + 1 more · 39 g protein".
      const eaten = nutritionLogs.flatMap((l) => { const food = findFood(l.foodId); return food ? [{ name: food.name.replace(/ \(.*\)$/, ''), p: food.p * (l.servings || 1) }] : []; }).sort((x, y) => y.p - x.p);
      const p = Math.round(eaten.reduce((n, x) => n + x.p, 0));
      fire('meal', eaten.length ? `${eaten[0].name}${eaten.length > 1 ? ` + ${eaten.length - 1} more` : ''}${p ? ` · ${p} g protein` : ''}` : undefined);
    }
    base.current.meals = nutritionLogs.length;
    // fire reads the latest state; only the count change matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, nutritionLogs.length, inGym]);

  // Lifts: the first workout ever, or the first PR ever.
  useEffect(() => {
    if (!ready || !base.current || inGym) return;
    const known = base.current.lifts;
    const added = liftSessions.filter((s) => !known.has(s.id));
    if (!added.length) return;
    added.forEach((s) => known.add(s.id));
    // Only sessions made on this phone after launch; the rest arrived by sync.
    const fresh = added.filter((s) => madeAt(s.id) >= readyAt.current);
    // A whole Gym Mode workout lands as several sessions at once; a sync dump is far more.
    if (!fresh.length || fresh.length > 12) return;
    const hadAny = liftSessions.some((s) => !fresh.includes(s));
    if (!hadAny) {
      fire('workout', liftStat(fresh[0]));
      return;
    }
    // The once-ever big moment needs a REAL beat (lib/lifts beatsPR, fresh rows left out of the bar).
    // A lift's first session gets only the logger's small "New PR · first session" (verifier 12-06).
    const freshIds = fresh.map((x) => x.id);
    const pr = fresh.find((s) => beatsPR(priorBest1RM(liftSessions, s.exerciseId, freshIds), sessionBest1RM(s.sets)));
    if (pr) {
      const priorTop = Math.max(
        0,
        ...liftSessions.filter((x) => x.exerciseId === pr.exerciseId && !fresh.includes(x)).map((x) => topSetOf(x.sets)?.weight ?? 0),
      );
      const now = topSetOf(pr.sets)?.weight ?? 0;
      // "185 → 195 lb" when the weight went up; otherwise (more reps) the new top set.
      fire('pr', liftStat(pr, now > priorTop && priorTop > 0 ? priorTop : undefined));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, liftSessions, inGym]);

  // Protein: the first day the goal is reached (not one already met at launch).
  const wasHit = useRef<boolean | null>(null);
  // Crossed mid-workout: held until the workout ends (rule 12, C9 #42).
  const heldProtein = useRef(false);
  useEffect(() => {
    if (!ready) return;
    const hit = hasTargets && targets.p > 0 && eaten.p >= targets.p;
    // Crossing the line has to come from a meal logged just now, not a sync.
    const last = nutritionLogs.reduce((m, l) => Math.max(m, madeAt(l.id)), 0);
    const byUser = last >= readyAt.current && Date.now() - last < 15_000;
    if (wasHit.current === false && hit && byUser) heldProtein.current = true;
    if (!hit) heldProtein.current = false;
    if (heldProtein.current && !inGym) {
      heldProtein.current = false;
      fire('protein', `Protein · ${Math.round(eaten.p)} / ${Math.round(targets.p)} g`);
    }
    wasHit.current = hit;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, eaten.p, targets.p, hasTargets, inGym]);

  return null;
}
