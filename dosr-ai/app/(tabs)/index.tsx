// Home tab — Home v2 (home lab, 10-28): one fixed page instead of reorderable
// sections. Top bar with the streak chip; a line on what's next; the next dose
// with its site; today's plate; the water tide; this week's pill organizer.
// The dose-logging flow, its celebrations and the tour targets (streak, Log
// Dose, Stacks) are unchanged.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MOTION } from '../../lib/motion';
import { Platform, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import type { CoachContext } from '../../lib/coachReply';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { usePathname, useRouter, useLocalSearchParams } from 'expo-router';
import { goTab } from '../../lib/navigation';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { QuadFade, QuadGhost, quadClose, quadFlush, quadTap } from '../../components/home/QuadCard';
import { useTheme } from '../../lib/ThemeContext';
import { useBodyLogs, useLiftSessions, useFoodLogs, useDoses, useStack, useGymSetup, usePrefs } from '../../lib/AppDataContext';
import { getScheduledOn, getScheduledToday, STREAK_MILESTONES, type Dose } from '../../lib/streak';
import { useRecordDose } from '../../lib/useRecordDose';
import { useFirstDosePaywall } from '../../lib/useFirstDosePaywall';
import { useStreak } from '../../lib/useStreak';
import { daysBetween, localDateStr, parseLocalDate } from '../../lib/dates';
import type { FoodLog } from '../../lib/foods';
import { useToday } from '../../lib/useToday';
import { bestRun } from '../../lib/habit';
import { haptic, hapticRhythm } from '../../lib/haptics';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { KUMA_LANE, reactionSteps, usePanda } from '../../components/Panda';
import { kumaScrolled } from '../../lib/kumaTuck';
import { isTourEventsActive } from '../../lib/tourEvents';
import {
  getTourTarget,
  registerTourRemeasureHandler,
  registerTourScrollHandler,
} from '../../lib/tourTargets';
import { useTourFlags } from '../../lib/tourFlags';
import { useTour } from '../../components/TourOverlay';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { setSheetComing, useSheetComing } from '../../lib/sheetComing';
import { FIRST_LOG_WAIT_MS, useOnboardingPaywall } from '../../lib/useOnboardingPaywall';
import { useUpdateCardUp } from '../../components/UpdateNudge';
import { DosrLogo, DosrWordmark } from '../../components/Brand';
import { VerifyEmailBanner } from '../../components/VerifyEmailBanner';
import { SaveProgressNudge } from '../../components/SaveProgressNudge';
import { StreakDetailModal } from '../../components/StreakFlame';
import { StreakChip } from '../../components/home/StreakChip';
import { SyncChip } from '../../components/home/SyncChip';
import { useNextSite } from '../../components/home/useNextSite';
import { FirstWeekCard } from '../../components/home/FirstWeekCard';
import { GoalReachedCard } from '../../components/home/GoalReachedCard';
import { WeekRecapCard } from '../../components/home/WeekRecapCard';
import { FocusCard } from '../../components/home/FocusCard';
import { BPSheet } from '../../components/BPSheet';
import { FeelSheet } from '../../components/FeelSheet';
import { inGlp1CheckinWindow, isGlp1Name } from '../../lib/compoundModes';
import { FIRST_LESSON, firstKeyOf, lessonFor, loggedAfter, loggedSince, pinLessonFor, primaryDone, weekDay, weekStart, type StepKey } from '../../lib/firstWeek';
import { GuideLesson, GuideRecap } from '../../components/home/FirstWeekGuide';
import { BUNDLED_LESSONS } from '../../lib/learn/content';
import { useReviewPrompt } from '../../lib/reviewPrompt';
import { LogModal, type LogModalPrefill } from '../../components/LogModal';
import { useCelebrate } from '../../components/Celebration';
import { useProfile } from '../../lib/profile';
import * as Notifications from 'expo-notifications';
import { VIAL_ID_PREFIX, useVials } from '../../lib/useVials';
import { ACTION_LOG, ACTION_SNOOZE, snoozeReminder } from '../../lib/notifications';
import { PREFIX } from '../../lib/notifyBudget';
import Purchases from 'react-native-purchases';
import { doseKey, drawOrder, nextVial } from '../../lib/vials';
import { lowVials } from '../../lib/stackStats';
import { LIBRARY } from '../../lib/compounds';
import { nowHHMM } from '../../components/TimePickerField';
import { PlayedCard, TodayHand, fromCard, handColors, type CardRect, type HandKey, type HandLit, type HandPart } from '../../components/home/TodayHand';
import { HandNudges } from '../../components/home/HandNudges';
import { HandTeach } from '../../components/home/HandTeach';
import { plateOf } from '../../components/home/HandFaces';
import { KumaCard, type KumaAsk } from '../../components/home/KumaCard';
import { kumaRoom, useKumaCard } from '../../components/home/KumaLean';
import { setKumaLeans, useKumaGift, useMascot } from '../../components/Mascot';
import { NextUpCard, type NextUp } from '../../components/home/NextUpCard';
import { TodayPlan } from '../../components/home/TodayPlan';
import { LiftLogSheet, currentMeal } from '../../components/home/HandSheets';
import { GymStartSheet } from '../../components/gym/GymStartSheet';
import { cardioMinutesOn } from '../../lib/cardio';
import { useGymToday } from '../../components/gym/GymMode';
import { closeSummary, gymState, minimizeGym, openGym, useGymBusy } from '../../lib/gymSession';
import { dayName as planDayName, lastTop, noLiftPlan as noPlanYet, repeatSession } from '../../lib/gymPlan';
import { firstPlanLift } from '../../lib/liftAnim';
import { WaterLite } from '../../components/home/lite/WaterLite';
import { usePour } from '../../components/water/pour';
import { QuickLogSheet } from '../../components/nutrition/QuickLogSheet';
import { flushPersistentWrites, usePersistentState } from '../../lib/storage';
import { scopedKey, useLocalUserId } from '../../lib/localUserId';
import { fmt as fmtWater, toUnit as waterUnit, useWater } from '../../lib/water';
import { timeLabel, useNutrition, mealLogged } from '../../lib/nutritionPlan';
import { planNext } from '../../lib/nextLift';
import { LIFT_EXERCISES } from '../../lib/lifts';
import { HowOftenSheet, firstUnscheduled, freqId, withFreq } from '../../components/stacks/HowOften';
import { track } from '../../lib/analytics';
import { Btn, inkOn } from '../../components/nutrition/kit';
import { usualFor, usualMissing } from '../../lib/usuals';
import { undoable } from '../../lib/dialogs';
import { roundWeight } from '../../lib/plates';
import { siteLogIdForDose } from '../../lib/sites';

// ── Screen ───────────────────────────────────────────────────────────────────
// Notification taps already acted on (one launch can replay the same response).
const HANDLED_TAPS = new Set<string>();
// The web build has no notifications module: useLastNotificationResponse throws there and took Home
// down to the error screen (store captures run on web). Picked once per platform, so hook order holds.
const useLastTap: () => Notifications.NotificationResponse | null | undefined =
  Platform.OS === 'web' ? () => null : Notifications.useLastNotificationResponse;
// iOS won't present a modal while another is still dismissing; a lite sheet that hands off to a full one waits this long.
const MODAL_HANDOFF_MS = 450;
// A notification tap first brings Home to the front (it may be under another tab or page), then opens its sheet.
const NOTIF_OPEN_MS = 350;
// The Pro sheet after a first log Home picks up (queue #49 B): long enough for a logger's sheet to slide away.
const PRO_AFTER_LOG_MS = 1500;

/** A compound name as dose counting compares it (same as lib/reminderPlan). */
const normName = (n: string | undefined) => (n || '').toLowerCase().trim();

const NEXT_ORDER: HandKey[] = ['lift', 'food', 'water'];

export default function HomeScreen() {
  const { colors, accentKey } = useTheme();
  const router = useRouter();
  const { doses, removeDose, setSiteLogs } = useDoses();
  const { protocols, customCompounds, updateProtocol } = useStack();
  const { customExercises, gymPlan } = useGymSetup();
  const { unitSystem, hydrated: dataReady } = usePrefs();
  const { liftSessions, setLiftSessions } = useLiftSessions();
  const recordDose = useRecordDose();
  // Next up's one-tap logs (D2): a double tap logs once (GymStartSheet's Repeat row waits the same 1.5 s).
  const oneTapAt = useRef(0);
  // For a held dose's follow-ups (D3), which run up to 5 s after the tap: the stack and Home's sheets as they are then.
  const protocolsRef = useRef(protocols);
  const homeSheetOpen = useRef(false);
  const kumaOpen = useRef(false);
  const showFirstDosePaywall = useFirstDosePaywall();
  const celebrate = useCelebrate();
  const { active: tutorialActive } = useTourFlags();

  const [showStreakDetail, setShowStreakDetail] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [logPrefill, setLogPrefill] = useState<LogModalPrefill>(null);

  // ── Tour target wiring ─────────────────────────────────────────────────────
  // Home's one tour target is the Hand ('home:lit'), which measures itself in TodayHand; Home
  // only asks it to (on layout, on scroll while the tour runs, per step).
  const scrollRef = useRef<ScrollView>(null);
  const scrollYRef = useRef(0);
  const litMeasureRef = useRef<(() => void) | null>(null);

  const measureTargets = useCallback(() => {
    litMeasureRef.current?.();
  }, []);

  // Auto-scroll: the tour asks Home to bring a target into view; the scroll
  // fires onScroll, which re-measures, which updates the halo.
  useEffect(() => {
    registerTourScrollHandler('home', (id) => {
      const rect = getTourTarget(id);
      if (!rect || !scrollRef.current) return;
      scrollRef.current.scrollTo({
        y: Math.max(0, scrollYRef.current + rect.y - 140),
        animated: true,
      });
    });
    return () => registerTourScrollHandler('home', null);
  }, []);

  // Layout shifts (banner collapse, async sections) stale window rects
  // without any onLayout — the overlay asks for a fresh measure per step.
  useEffect(() => {
    registerTourRemeasureHandler('home', measureTargets);
    return () => registerTourRemeasureHandler('home', null);
  }, [measureTargets]);

  const { streak, detail: streakDetail, streakWith } = useStreak();
  // The streak sheet's LONGEST is the best run ever (same rule as Welcome back), never less than now (Home audit 11-21 #2).
  const { nutritionLogs: allFood } = useFoodLogs();
  const longestRun = useMemo(
    () => Math.max(streak, bestRun([...(doses || []).map((d) => d.date), ...(allFood || []).map((l) => l.date), ...(liftSessions || []).map((l) => l.date.slice(0, 10))].filter(Boolean)).len),
    [streak, doses, allFood, liftSessions],
  );

  const hour = new Date().getHours();
  const greeting =
    hour < 5 ? 'Late night'
    : hour < 12 ? 'Good morning'
    : hour < 17 ? 'Good afternoon'
    : hour < 22 ? 'Good evening'
    : 'Late night';

  // Changes at midnight and on resume, so nothing below stays on yesterday (Home audit 11-21 #1).
  const todayStr = useToday();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- todayStr re-runs it on a new day
  const scheduled = useMemo(() => getScheduledToday(protocols, doses), [protocols, doses, todayStr]);

  // Logged today, per compound: a 2x / 3x daily dose stays pending until all of them are in (audit 11-18 #9).
  const loggedTodayCount = useMemo(() => {
    const m = new Map<string, number>();
    // Names matched the way reminders match them (lowercase, trimmed), so the two always agree.
    for (const d of doses || []) if (d.date === todayStr) m.set(normName(d.peptide), (m.get(normName(d.peptide)) ?? 0) + 1);
    return m;
  }, [doses, todayStr]);
  const pendingScheduled = scheduled.filter((s) => (loggedTodayCount.get(normName(s.compound)) ?? 0) < (s.perDay ?? 1));

  const openLog = (prefill: LogModalPrefill = null, tapped = false) => {
    // Tour non-goal: the tour never creates data, so nothing opens Log Dose while it runs.
    if (isTourEventsActive()) return;
    const open = () => {
      setKumaRect(null);
      setLogPrefill(prefill);
      setPlaying('dose');
      setShowLog(true);
    };
    // Tapped on the card itself: its place is known already. From anywhere else it takes the card's place first.
    if (tapped) return open();
    quadFlush();
    fromCard('dose', open);
  };

  // The Mascot's Quick-Action FAB ("Log Dose") routes to / with ?openLog=1 so
  // the LogModal opens from anywhere. Clear the param after firing so it doesn't
  // re-open on re-mount (e.g. tab switch + back). Onboarding's last step adds
  // &compound=<name> so the form opens on the first compound of their stack.
  const params = useLocalSearchParams<{ openLog?: string; compound?: string }>();
  const linkOpened = useRef(false);
  useEffect(() => {
    if (params.openLog !== '1') {
      linkOpened.current = false;
      return;
    }
    if (!showLog) {
      // Once per link: on a cold start the param can outlive the clear below, and closing the card would reopen it.
      if (!linkOpened.current) openLog(params.compound ? { compound: params.compound } : null);
      linkOpened.current = true;
      router.setParams({ openLog: undefined, compound: undefined });
    }
  }, [params.openLog, params.compound, showLog, router]);

  // Persist a logged dose, then fire the mascot reaction + celebration tiers
  // the web build ran inside addDose (App.jsx.txt:18559) — kept here since the
  // RN addDose stays pure. Tiers escalate: inline "+1" → toast → milestone modal.
  // `hold` (D3, Next up's one-tap): the follow-ups (first-dose paywall, GLP-1 check-in, streak card) wait
  // for the Undo window to close, so an undone dose triggers none of them. Returns `later` (run the
  // follow-ups; already run without hold) and `unfill` (put back the stack's blank dose this log filled).
  const handleDoseSaved = (dose: Dose & { siteId?: string }, hold = false) => {
    const tStr = localDateStr();
    const dosesToday = (doses || []).filter((x) => x.date === tStr).length;
    const scheduledToday = scheduled.length;
    const willBeFirstToday = dosesToday === 0 && dose.date === tStr;
    // Complete only when this dose clears the LAST open item (a 2x daily needs both; audit 11-18).
    const willCompleteDay =
      scheduledToday > 0 &&
      dose.date === tStr &&
      pendingScheduled.length === 1 &&
      pendingScheduled[0].compound === dose.peptide &&
      (loggedTodayCount.get(normName(dose.peptide)) ?? 0) + 1 >= (pendingScheduled[0].perDay ?? 1);
    const newStreak = streakWith(dose);
    // A milestone is the dose that carries the streak onto a new tier. (A meal
    // or lift logged earlier today may already have kept today alive.)
    const isMilestone = newStreak > streak && STREAK_MILESTONES.includes(newStreak);

    // The dose, plus its entry on the Sites map when a site was chosen.
    recordDose(dose);
    // Onboarding saves the stack with blank doses (we never invent one). The first
    // log of a compound fills its blank, so Home's next-dose card knows the amount.
    const logged = `${dose.amount ?? ''}${dose.unit ?? ''}`.trim();
    const filled: { id: number }[] = [];
    if (logged && dose.amount) {
      (protocols || []).forEach((p) => {
        if (!p.items.some((it) => it.compound === dose.peptide && !it.dose)) return;
        filled.push({ id: p.id });
        updateProtocol(p.id, {
          items: p.items.map((it) => (it.compound === dose.peptide && !it.dose ? { ...it, dose: logged } : it)),
        });
      });
    }
    // Only the filled dose goes back to blank, on the stack as it is at Undo (any other edit stays).
    const unfill = () =>
      filled.forEach((f) => {
        const p = (protocolsRef.current || []).find((x) => x.id === f.id);
        if (p) updateProtocol(p.id, { items: p.items.map((it) => (it.compound === dose.peptide && it.dose === logged ? { ...it, dose: '' } : it)) });
      });
    // Decided now, from the doses as they were before this one (the GLP-1 window counts them).
    const custom = (customCompounds || []) as { name: string; cat?: string }[];
    const glp1Ask = isGlp1Name(dose.peptide, custom) && inGlp1CheckinWindow(doses || [], custom);
    const later = () => {
      // Held (Next up's one-tap): the Undo toast was the log's notice, so Day complete waits for the
      // window to close and an undone dose never leaves it showing (D2, 1.1.2).
      // Never over a live workout (rule 12): it can come up to 5 s after the tap.
      const ringNow = hold && willCompleteDay && !gymState().workout;
      if (ringNow) celebrate({ level: 'ring', title: 'Day complete', body: 'All scheduled doses logged' });
      // Their first dose ever: the Pro sheet, once, after the toast has run.
      const paywallComing = showFirstDosePaywall();
      // GLP-1 mode: a one-tap check-in for the first 4 weeks, after Log Dose has closed. Never stacked on
      // the first-dose paywall (the next dose asks) and never over a live workout (audit 11-18).
      // Held (one-tap), it runs when Undo's window closes: not over a sheet opened meanwhile ("Other").
      if (!paywallComing && glp1Ask) {
        setTimeout(() => !gymState().workout && !(hold && homeSheetOpen.current) && !kumaOpen.current && setFeelFor({ compound: dose.peptide, doseId: dose.id }), hold && !ringNow ? 0 : 2400);
      }
      // Modal — streak milestones only, with the Pro unlock's 5-tick rhythm. Never over a workout.
      if (isMilestone && !(hold && gymState().workout)) {
        hapticRhythm();
        celebrate({
          level: 'modal',
          title: `${newStreak}-day streak!`,
          body: 'You earned this. Keep showing up.',
          icon: 'flame',
          confetti: true,
          dismissLabel: 'Onward',
        });
      }
    };

    // No mascot here: the panda is never attached to dose logging (mascot spec).

    // Log confirmation. Milestones (day complete, then first dose of the day)
    // get Ring → Shutter; every other dose gets the Shutter. Either fires the
    // success haptic as the logo completes. Held (one-tap): none at the tap, one notice per tap (D2).
    const doseLine = [`${dose.amount ?? ''}${dose.unit ?? ''}`.trim(), dose.peptide]
      .filter(Boolean)
      .join(' · ');
    if (hold) {
      // The Undo toast says it and the haptic marks the tap (the shutter used to); Day complete runs from later().
      haptic('success');
    } else if (willCompleteDay) {
      celebrate({ level: 'ring', title: 'Day complete', body: 'All scheduled doses logged' });
    } else if (willBeFirstToday) {
      celebrate({ level: 'ring', title: 'First dose logged', body: doseLine || 'Streak alive for today' });
    } else {
      celebrate({ level: 'shutter', title: 'Dose logged', body: doseLine });
    }
    if (!hold) later();
    return { later, unfill };
  };

  // When nothing is left today: the next scheduled dose (up to two weeks out), for the countdown card.
  const upcoming = useMemo(() => {
    if (!protocols || protocols.length === 0) return null;
    const now = new Date();
    for (let i = 1; i <= 14; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      const items = getScheduledOn(protocols, d, doses);
      if (items.length > 0)
        return {
          item: items[0],
          daysAway: i,
          label: i === 1 ? 'Tomorrow' : d.toLocaleDateString(undefined, { weekday: 'long' }),
        };
    }
    return null;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- todayStr re-runs it on a new day
  }, [protocols, doses, todayStr]);

  const noStack = !protocols || protocols.length === 0;
  // A compound added without a schedule (Library, onboarding) is never due, so the day isn't a rest day.
  const unscheduled = (protocols || []).some((p) => (p.items || []).some((it: { freq?: unknown }) => it.freq === ''));
  // The first compound with no schedule yet: Home's "Set how often" button asks for it right here.
  const unschedFirst = useMemo(() => firstUnscheduled(protocols), [protocols]);
  const [howOftenOpen, setHowOftenOpen] = useState(false);
  // Onboarding asked what they came for. Someone who didn't pick Compounds and has no stack
  // isn't greeted with "Add your first stack"; Home leads with their plate and water instead.
  const [profile, , profileHydrated] = useProfile();
  // Week 1 or regular Home is the profile's call, so neither renders until it has loaded (and the
  // account it's keyed by is known): a week-1 user never sees the regular Home flash first.
  const { userId: guideUserId, hydrated: userIdHydrated } = useLocalUserId();
  const profileReady = profileHydrated && userIdHydrated;
  // The first week (his 11-28 brief): every card stays in the hand, one of them lit, and Next up
  // carries the guide. Day 8 on, Home is as it always was.
  const firstDay = weekDay(profile.openedAt);
  const inFirstWeek = firstDay != null;
  const fwStart = profile.openedAt ? weekStart(profile.openedAt) : '';
  const cameWithoutCompounds = noStack && profile.focus.length > 0 && !profile.focus.includes('cmpd');
  const skipsCompounds = !inFirstWeek && cameWithoutCompounds;
  const next = pendingScheduled[0] ?? null;
  // Home's "Set how often" ask (a compound on the stack with no schedule, nothing due).
  const howOftenAsk = !next && scheduled.length === 0 && !noStack && !cameWithoutCompounds && !!unschedFirst;
  // Day-1 Home, option B (first-run inspection #3): in week 1 the question never sits in the headline.
  // Before the first log it waits; after it, Next up asks it as step 2. Past the guide (or hidden),
  // Next up carries a "Set how often" link (E8), so the question is never lost.
  // The week-1 guide's Hide (his 11-29 call): gentle, never stuck on screen. Hide = gone until
  // tomorrow; it comes back at most once a day; the second Hide keeps it off for the rest of
  // week 1. Per account. Hidden, Next up is its plain self (the Hand's lit card stays).
  const [guideHide, setGuideHide, guideHideHydrated] = usePersistentState<{ day: string | null; count: number }>(
    scopedKey('weekGuideHide', guideUserId),
    { day: null, count: 0 },
  );
  const guideHidden = guideHide.count >= 2 || guideHide.day === todayStr;
  const showGuide = inFirstWeek && !guideHidden;
  // Held until the profile and the Hide state have loaded too, so a week-1 user never sees
  // the question and its button flash before they go.
  const holdHowOften = howOftenAsk && (!(profileReady && guideHideHydrated) || showGuide);
  // First week "Show": scroll to the real card and pulse it (queue #41).
  const [pulse, setPulse] = useState<{ key: StepKey; n: number } | null>(null);
  // Compound modes: the BP sheet and the GLP-1 "How's today?" check-in.
  const [bpOpen, setBpOpen] = useState(false);
  const [feelFor, setFeelFor] = useState<{ compound: string; doseId: number } | null>(null);
  // First week "Show": the matching card in the Hand hops.
  const showCard = (key: StepKey) => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    setPulse((p) => ({ key, n: (p?.n ?? 0) + 1 }));
  };
  // What a one-tap "Log it" would save: the vial's dose (else the stack's), at the next site.
  const { vials, take, giveBackDose } = useVials();
  // Restock in Next up (tunneling C, 12-08): the next dose's own vial, when it runs low, shows as a
  // quiet row under it (vial at its real fill, run-out day, Vials ›) instead of only on Stacks.
  const restock = useMemo(() => {
    if (!next) return null;
    const name = next.compound.toLowerCase().trim();
    const hit = lowVials(protocols, vials, (doses || []) as Dose[]).find((l) => l.compound.toLowerCase().trim() === name);
    const vial = hit ? drawOrder(vials, hit.compound)[0] : undefined;
    return hit && vial ? { vial, left: hit.left, out: hit.out } : null;
  }, [next, protocols, vials, doses]);
  const nextRoute =
    ((next && [...LIBRARY, ...(customCompounds || [])].find((c) => c.name === next.compound)) as { route?: string } | undefined)?.route || 'SubQ';
  const { site: nextSiteForLog } = useNextSite(next?.compound, nextRoute);
  const dayName = new Date().toLocaleDateString(undefined, { weekday: 'long' });
  const kicker = { ...TYPE.kicker, color: colors.mutedHi };

  const goStacks = () => {
    haptic('light');
    router.push('/more/stacks' as never);
  };

  // The next dose as one tap would save it, or null when there's no amount to save (nothing due, or a
  // stack item with no dose yet and no vial). Shared by the reminder's "Log it" and Next up (D2).
  const quickDose = () => {
    if (!next) return null;
    const v = nextVial(vials, next.compound);
    const m = v ? null : (next.dose || '').match(/(\d+(?:\.\d+)?)\s*(mcg|mg|g|IU|mL)/i);
    if (!v && !m) return null;
    const takesSite = nextRoute === 'SubQ' || nextRoute === 'IM';
    return {
      id: Date.now(),
      peptide: next.compound,
      amount: v ? v.dose : m![1],
      unit: v ? v.doseUnit : m![2],
      date: localDateStr(),
      time: nowHHMM(),
      route: nextRoute,
      notes: '',
      siteId: takesSite ? nextSiteForLog?.id : undefined,
      fromVial: !!v && takesSite,
    };
  };
  // "Log it" on the reminder: save the next dose without the sheet. The saved dose, or false when
  // quickDose has nothing to save, and the caller opens Log Dose instead.
  const quickLog = (hold = false) => {
    // The tour never creates data (same rule as openLog).
    if (isTourEventsActive()) return false;
    const q = quickDose();
    if (!q) return false;
    const { fromVial, ...dose } = q;
    const after = handleDoseSaved(dose, hold);
    if (fromVial) take(dose.peptide, doseKey(dose));
    return { dose, after };
  };

  // Tapping a notification lands on the thing it named (11-10, "it takes you to the Ace to log"):
  // a dose reminder plays the Ace and opens Log Dose on the dose it named (from its vial, locked,
  // when there is one) so it's tap + Save; water opens the water logger; restock opens My vials;
  // the streak saver lands on Home, where the Hand shows what's left.
  // Waits for the app's data on a cold start: tapped from a killed app, the first render has no
  // doses or stacks yet, and acting then would open nothing (and mark the tap handled).
  const goHomeTop = () => {
    goTab('/');
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };
  const lastResponse = useLastTap();
  useEffect(() => {
    if (!lastResponse || !dataReady) return;
    const act = lastResponse.actionIdentifier;
    const n = lastResponse.notification;
    const key = `${n.request.identifier}@${n.date}`;
    if (HANDLED_TAPS.has(key)) return;
    HANDLED_TAPS.add(key);
    const id = n.request.identifier;
    // A remote push (the hand-sent "new build" nudge, lib/pushToken.ts) isn't a reminder: opening
    // the app is the whole job. Without this it fell through to the dose fallback below.
    const fromPush = (n.request.trigger as { type?: string } | null)?.type === 'push';
    if (fromPush || (n.request.content.data as { kind?: string } | null | undefined)?.kind === 'update_nudge') return;
    if (act === ACTION_SNOOZE) {
      snoozeReminder().then((at) => {
        if (at) celebrate({ level: 'shutter', title: 'Snoozed', body: `Back at ${at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` });
      });
      return;
    }
    // C8 (12-12): a reminder never ends a workout (nothing below touches it; it's saved in
    // lib/gymSession). But Gym Mode is a full-screen Modal, so whatever a tap opens (Home, Log Dose,
    // My vials, a lesson) would land UNDER it and the tap would look dead. Tuck Gym Mode down first:
    // the workout keeps running and the GymPill / "Back to Gym Mode" bring it back. Rest's "Rest is up"
    // and a lift-card reminder mid-workout belong to Gym Mode, so they leave it up.
    const liftCard = (n.request.content.data as { card?: string } | null | undefined)?.card === 'lift';
    const g = gymState();
    // The workout summary (workout already saved, `ended` set) is tucked away the same way.
    let tucked = false;
    if (g.open && !id.startsWith(PREFIX.rest) && !liftCard) {
      if (g.workout) minimizeGym();
      else if (g.ended) closeSummary();
      tucked = !!(g.workout || g.ended);
    }
    // iOS won't present a sheet while Gym Mode's is still sliding away: wait it out, then act.
    const run = () => {
    if (act === ACTION_LOG) {
      // "Log it" logs the dose the reminder NAMED (audit 11-18 #2). The one-tap path is built for
      // `next` (its vial, route and site), so another named dose opens Log Dose on that compound.
      const namedLog = (n.request.content.data as { compound?: string } | null | undefined)?.compound;
      if (namedLog) {
        // One tap only when the named dose IS the next one; otherwise Log Dose opens on the named
        // compound (even if it was logged since), never a different one.
        const open = pendingScheduled.find((s) => s.compound === namedLog);
        if (open && open === next && quickLog()) return;
        const known = open ?? scheduled.find((s) => s.compound === namedLog);
        openLog({ compound: namedLog, dose: known?.dose ?? '', siteId: open && open === next ? nextSiteForLog?.id : undefined });
        return;
      }
      if (quickLog()) return;
      openLog(next ? { compound: next.compound, dose: next.dose } : null);
      return;
    }
    if (act !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    if (id.startsWith(PREFIX.water)) {
      goHomeTop();
      setTimeout(() => playFrom('water'), NOTIF_OPEN_MS);
      return;
    }
    // The rest timer's "Rest is up": the app opening is the whole job (the pill is already on screen).
    if (id.startsWith(PREFIX.rest)) return;
    if (id.startsWith(PREFIX.streak)) {
      goHomeTop();
      return;
    }
    if (id.startsWith(PREFIX.trial)) {
      // The trial reminder: straight to the store's manage-subscription page.
      Purchases.showManageSubscriptions().catch(() => {});
      return;
    }
    if (id.startsWith(PREFIX.bp)) {
      setBpOpen(true);
      return;
    }
    if (id.startsWith(VIAL_ID_PREFIX)) {
      router.push('/more/calc?tab=vials' as never);
      return;
    }
    // A card reminder (queue #61): it named the King, Queen or Jack, so that card plays (the K card
    // reopens a live workout, as on Home); a week-1 lesson day opens the lesson.
    const cardData = n.request.content.data as { card?: string; lesson?: string } | null | undefined;
    if (cardData?.card === 'lesson' && cardData.lesson) {
      router.push({ pathname: '/learn/[id]', params: { id: cardData.lesson } });
      return;
    }
    if (cardData?.card === 'lift' || cardData?.card === 'food' || cardData?.card === 'water') {
      const card = cardData.card;
      goHomeTop();
      setTimeout(() => (card === 'lift' && gymState().workout ? openGym() : playFrom(card)), NOTIF_OPEN_MS);
      return;
    }
    // A dose reminder: the dose it named if that's still open today, else whatever's next.
    const named = (n.request.content.data as { compound?: string } | null | undefined)?.compound;
    const target = (named && pendingScheduled.find((s) => s.compound === named)) || next;
    if (!target) {
      goHomeTop();
      return;
    }
    goHomeTop();
    setTimeout(() => {
      openLog({ compound: target.compound, dose: target.dose, siteId: target === next ? nextSiteForLog?.id : undefined });
    }, NOTIF_OPEN_MS);
    };
    if (tucked) setTimeout(run, MODAL_HANDOFF_MS);
    else run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastResponse, dataReady]);

  // ── The Hand (Home centerpiece, lab N4F9F5oc9f4Yz2bsEJPJ7o) ─────────────────
  // One card per part this user has today. Tapping a card plays it: the card
  // rises, the rest dim, and that part's real log opens as a sheet, filled with
  // the likely answer (never a blind log: every log keeps its data). Holding a
  // card opens its page. Next up below says the one thing to do now.
  const water = useWater();
  // The Water sheet's pour (M2, 12-03): the sheet's bar and the played J card above it share it.
  const waterPour = usePour(water.totalOz);
  const { meals, eaten, targets, hasTargets, findFood, addFood, removeLog } = useNutrition();
  const liftPlan = useMemo(
    () => planNext(liftSessions, [...LIFT_EXERCISES, ...customExercises], todayStr),
    [liftSessions, customExercises, todayStr],
  );
  const showsLift = liftSessions.length > 0 || profile.focus.includes('lift') || inFirstWeek;
  const firstLift = liftPlan?.lifts.find((l) => !l.doneToday);
  const [playing, setPlaying] = useState<HandKey | null>(null);
  // Kuma's own card (12-26): it grows from his spot beside the card he's holding.
  const { weights } = useBodyLogs();
  const [kumaRect, setKumaRect] = useState<CardRect | null>(null);
  // Where the played card sits, so its sheet can draw it lifted above the shade.
  const [playRect, setPlayRect] = useState<{ key: HandKey; rect: CardRect } | null>(null);
  // Gym Mode (components/gym): the K card plays today's planned day; "Log one lift" opens the lift logger compact.
  const [liftOne, setLiftOne] = useState(false);
  // Frozen when the quick logger opens: its first set writes today's row, which moves the plan's
  // "next lift" on; the open sheet must keep logging the lift it opened with.
  const [liftOneId, setLiftOneId] = useState<string | null>(null);
  useEffect(() => {
    protocolsRef.current = protocols;
    homeSheetOpen.current = showLog || !!playing || liftOne || bpOpen || !!feelFor || !!kumaRect;
    kumaOpen.current = !!kumaRect;
  }, [protocols, showLog, playing, liftOne, bpOpen, feelFor, kumaRect]);
  const gymDay = useGymToday();
  // They never picked lift days: no plan is pinned on them. The K card is a plain
  // "Log lift" with nothing to finish, as Your plan said, until they set up a split.
  const noLiftPlan = noPlanYet(gymPlan, gymDay.live);
  const gymToday = noLiftPlan ? { ...gymDay, day: null, rest: false, lifts: [], doneIds: [] } : gymDay;
  const endNow = () => {
    setPlaying(null);
    setPlayRect(null);
  };
  const endPlay = () => quadClose(endNow);
  /** Any other way in (Next up, a reminder, Fuel's card): the same card opens, from its own place in the Hand. */
  const playFrom = (key: HandKey) => {
    if (isTourEventsActive()) return;
    quadFlush();
    fromCard(key, () => play(key));
  };
  const play = (key: HandKey) => {
    setKumaRect(null); // one card at a time
    if (key === 'dose') {
      // openLog handles the tour's tap gate (and opens nothing while it runs).
      // Nothing due and nothing logged yet (onboarding's stack may have no schedule): open on the
      // stack's first compound, never with an amount we didn't get from them.
      const stackFirst = (protocols || []).flatMap((pr) => pr.items || [])[0];
      // Nothing due (his C160, 12-19): it opens on your last dose, the compound and amount you logged.
      const last = next ? undefined : [...((doses || []) as Dose[])].sort((a, b) => `${b.date}T${b.time || '00:00'}`.localeCompare(`${a.date}T${a.time || '00:00'}`) || b.id - a.id)[0];
      openLog(
        next ? { compound: next.compound, dose: next.dose, siteId: nextSiteForLog?.id }
          : last ? { compound: last.peptide, dose: `${last.amount ?? ''}${last.unit ?? ''}`.trim() }
            : stackFirst ? { compound: stackFirst.compound, dose: stackFirst.dose } : null,
        true,
      );
      return;
    }
    if (isTourEventsActive()) return;
    // No plan: straight to one lift, the same card and the same first lift as on Your plan.
    if (key === 'lift' && noLiftPlan) {
      setLiftOneId((liftSessions.length ? liftPick?.id : null) ?? firstPlanLift(gymPlan));
      setLiftOne(true);
    }
    setPlaying(key);
  };
  const doneN = scheduled.length - pendingScheduled.length;
  // Logged anything since onboarding (any of the four): the first-log moment has passed.
  const fwLogged = useMemo(
    () => loggedSince(fwStart, { doses, foods: allFood, lifts: liftSessions, waterHistory: water.history, waterToday: water.totalOz }),
    [fwStart, doses, allFood, liftSessions, water.history, water.totalOz],
  );
  const firstLogDone = fwLogged.dose || fwLogged.food || fwLogged.lift || fwLogged.water;
  const firstKey = firstKeyOf(profile.focus);
  // Every log they came for is in: a happy moment to ask for a rating (the prompt holds it until day 3).
  const askReview = useReviewPrompt();
  const cameForAllDone = inFirstWeek && primaryDone(profile.focus, fwLogged);
  useEffect(() => {
    if (cameForAllDone) void askReview('first-week');
  }, [cameForAllDone, askReview]);
  const hasLogs = firstLogDone || !!((doses || []).length || (allFood || []).length || liftSessions.length);
  // Day 1 before the first log: just the hand and the first step (no streak at 0, no email nudge yet).
  const firstLogMoment = firstDay === 1 && !firstLogDone;
  const handParts: HandPart[] = [];
  // Today is an off weekday in their gym plan (one rule in useGymToday, shared by the K card and
  // the Today line). Not while the first-week guide is asking a lifter for their first lift.
  const liftRest = gymToday.rest && !(showGuide && !firstLogDone && firstKey === 'lift');
  // The headline, by the K card's own rule (E1): a lift is asked for when the card or the first-week guide
  // asks for one, not on a rest day nor with no lift days picked; food only if they came for food.
  const liftedToday = liftSessions.some((x) => x.date === todayStr && !x.cardio);
  const liftDue = (showGuide && !firstLogDone && firstKey === 'lift') || !(liftRest || noLiftPlan);
  const liftLine = profile.focus.includes('lift') || liftSessions.length > 0 ? (liftedToday ? 'Lift logged. Nice.' : liftDue ? "Let's get a lift in." : null) : null;
  const line = cameWithoutCompounds
    ? profile.focus[0] !== 'lift' ? "Let's eat on pace today."
      : liftLine ? liftLine
      : profile.focus.includes('food') ? "Let's eat on pace today."
      : liftRest ? 'Rest day.' : 'Log a lift any time.'
    : noStack
    ? "Let's set up your first stack."
    : next
      ? `${next.compound} is next.`
      : scheduled.length > 0
        ? 'All doses done. Nice.'
        : unscheduled
          ? unschedFirst ? `${unschedFirst.compound} is in your stack.` : 'Set how often in Compounds.'
          : liftLine ? liftLine // no dose due, but it's a lift day
          : !inFirstWeek && profile.focus.length > 0 && !profile.focus.includes('food')
            ? 'Rest day.'
            : 'Rest day. Eat and drink to plan.';
  // The Ace stays in the hand whenever there's a stack (Alex 1.0.5: it vanished the day after a
  // shot, so a weekly user lost the one-tap way in). Nothing due today = a "Rest" card, goal 0,
  // that still opens Log Dose and never blocks the Royal hand.
  // In week 1 the Ace is there even with no stack yet: all four cards always show.
  // A dose with no schedule yet still counts: logged today, the card is done, as it was on Your plan.
  const looseDose = scheduled.length === 0 && ((doses || []) as Dose[]).some((d) => d.date === todayStr);
  if (inFirstWeek || (!skipsCompounds && (scheduled.length > 0 || !noStack))) {
    handParts.push({
      // Week 1: no stack yet, or a compound with no schedule yet, isn't a rest day, so it reads Dose.
      // Day 8 on it reads as it always did.
      key: 'dose', label: scheduled.length > 0 || (inFirstWeek && (noStack || unscheduled)) || looseDose ? 'Dose' : 'Rest', n: looseDose ? 1 : doneN, goal: looseDose ? 1 : scheduled.length,
      pips: Math.max(1, Math.min(scheduled.length, 8)), filled: looseDose ? 1 : Math.min(doneN, 8),
      onTap: () => play('dose'),
      onHold: goStacks,
    });
  }
  // oz as is; ml as litres to one decimal, so the number fits a card (1.9/3.0, not 1893/2957).
  const cardWater = (oz: number) => (water.plan.units === 'ml' ? Math.round(waterUnit(oz, 'ml') / 100) / 10 : Math.round(oz));
  const waterStep = water.plan.buttons?.length ? Math.min(...water.plan.buttons.map((b) => b.oz).filter((x) => x > 0)) || 8 : 8;
  // Day 8 on, the food and water cards follow "here for" the way the dose and lift cards do
  // (Fernando 12-03): someone who didn't pick Nutrition and doesn't use it (no targets, no food
  // or water history) isn't dealt Q and J.
  const usesNutrition = profile.focus.includes('food') || hasTargets || (allFood?.length ?? 0) > 0 || (water.history?.length ?? 0) > 0;
  const skipsNutrition = !inFirstWeek && profile.focus.length > 0 && !usesNutrition
    && water.totalOz === 0 && !(allFood || []).some((l) => l.date === todayStr);
  if (water.goalOz > 0 && !skipsNutrition) {
    const pips = Math.max(1, Math.min(12, Math.ceil(water.goalOz / waterStep)));
    const wDone = water.totalOz >= water.goalOz;
    handParts.push({
      // Shown in the user's unit (oz or ml); done-ness is the same either way.
      key: 'water', label: 'Water', n: cardWater(water.totalOz), goal: cardWater(water.goalOz),
      // Done on the real ounces, not the rounded card number (audit 11-18 #10: 63.5 of 64 oz flipped it).
      done: wDone,
      pips, filled: wDone ? pips : Math.min(pips - 1, Math.floor((water.totalOz / water.goalOz) * pips)),
      // One drop filling instead of glasses (lab "Rising"); pips still drive the flip.
      drop: water.goalOz > 0 ? water.totalOz / water.goalOz : undefined,
      onTap: () => play('water'),
      onHold: () => router.push('/more/water' as never),
    });
  }
  // A meal counts once anything is logged to it (Fernando 11-18: a whole meal that missed its
  // macros still counts). Logging is the habit; how close the macros got is shown on Food.
  const ate = meals.filter(mealLogged).length;
  if (meals.length > 0 && !skipsNutrition) {
    handParts.push({
      key: 'food', label: 'Food', n: ate, goal: meals.length, pips: Math.min(meals.length, 8), filled: Math.min(ate, 8),
      // One plate filling by macros (lab "Arcs"); the number stays meals logged, and the flip
      // stays "every meal logged" (his 11-18 rule) until he says otherwise.
      // Only on THEIR targets (useNutrition hasTargets); a fresh account keeps the meal pips.
      plate: hasTargets ? plateOf(eaten, targets) ?? undefined : undefined,
      onTap: () => play('food'),
      onHold: () => router.push('/more/food' as never),
    });
  } else if (inFirstWeek) {
    // No meals switched on: the Q card still shows in week 1, with nothing to finish.
    handParts.push({ key: 'food', label: 'Food', n: 0, goal: 0, pips: 1, filled: 0, onTap: () => play('food'), onHold: () => router.push('/more/food' as never) });
  }
  // The K card shows for people who lift (history or the lift focus), as before; Gym Mode feeds it the plan.
  // In week 1 every card is on Home (the First week card points at each one), as :294 promises.
  if ((liftSessions.length > 0 || profile.focus.includes('lift') || gymToday.live || inFirstWeek) && gymToday.lifts.length > 0) {
    const lifted = gymToday.doneIds.length;
    // A rest day (an off weekday in their plan) reads "Rest", goal 0, like the Ace on a dose rest day:
    // it neither blocks a royal hand nor takes over Next up, and a tap still opens Gym Mode.
    // Shown only because it's week 1 (they didn't pick lifting): the card is there to find, but it
    // doesn't block a royal hand or take over Next up (goal 0, like the Ace on a rest day).
    const onlyForWeekOne = !(liftSessions.length > 0 || profile.focus.includes('lift') || gymToday.live);
    const goal = liftRest || (onlyForWeekOne && lifted === 0) ? 0 : gymToday.lifts.length;
    // D19: cardio on a rest day fills the card ("Cardio", 1 of 1); on a lift day the plan's lifts still decide it.
    const restCardio = liftRest && cardioMinutesOn(liftSessions, localDateStr()) > 0;
    // A lift logged on a rest day fills it the same way, so no log leaves the card empty.
    const restLift = liftRest && liftSessions.some((x) => x.date === localDateStr() && !x.cardio);
    const restDone = restCardio || restLift;
    handParts.push({
      key: 'lift', label: restLift ? 'Lift' : restCardio ? 'Cardio' : liftRest ? 'Rest' : 'Lift', n: restDone ? 1 : lifted, goal: restDone ? 1 : goal, pips: restDone ? 1 : Math.max(1, Math.min(goal, 8)), filled: restDone ? 1 : Math.min(lifted, 8), live: gymToday.live,
      // Mid-workout the card goes straight back into Gym Mode.
      onTap: () => (gymToday.live ? openGym() : play('lift')),
      onHold: () => router.push('/more/training' as never),
    });
  } else if (inFirstWeek || (noLiftPlan && showsLift)) {
    // No plan day to serve: the K card still shows, with nothing to finish. A lift logged today fills it.
    const did = liftedToday ? 1 : 0;
    handParts.push({ key: 'lift', label: 'Lift', n: did, goal: did, pips: 1, filled: did, onTap: () => play('lift'), onHold: () => router.push('/more/training' as never) });
  }

  // Royal hands, remembered per day for the week row under the Hand.
  const { userId, hydrated: idReady } = useLocalUserId();
  const [sealed, setSealed, sealedReady] = usePersistentState<string[]>(scopedKey('dosr_royal_days', userId), []);
  // Same rule as the Hand's banner (TodayHand): a goal-0 card (the Ace on a rest day) neither counts nor blocks.
  const liveParts = handParts.filter((p) => p.goal > 0);
  const royalToday = liveParts.length > 1 && liveParts.every((p) => p.done ?? p.n >= p.goal);
  useEffect(() => {
    // Wait for the account and the stored list, so a day never lands in the signed-out bucket.
    if (!idReady || !sealedReady) return;
    if (royalToday && !sealed.includes(todayStr)) setSealed((d) => [...d, todayStr].slice(-60));
  }, [royalToday, sealed, todayStr, setSealed, idReady, sealedReady]);

  const playedPart = playRect ? handParts.find((p) => p.key === playRect.key) : undefined;
  const playedCard =
    playRect && playedPart ? (
      <PlayedCard
        part={playedPart}
        rect={playRect.rect}
        pour={playedPart.key === 'water' ? { level: waterPour.level, amp: waterPour.amp, goalOz: water.goalOz, units: water.plan.units } : undefined}
      />
    ) : undefined;
  const planFirstId = gymToday.lifts.find((id) => !gymToday.doneIds.includes(id));
  const planFirst = planFirstId ? [...LIFT_EXERCISES, ...customExercises].find((e) => e.id === planFirstId) : undefined;
  // The lift the K card's sheet shows (today's plan) is the one "Log one lift" opens, so it counts
  // on the card (audit 11-18 #5); the history guess only without a plan.
  const liftPick = planFirst ?? firstLift?.ex ?? liftPlan?.lifts[0]?.ex;
  const planFirstLast = planFirstId
    ? liftSessions.filter((x) => x.exerciseId === planFirstId && x.sets.length).sort((a, b) => b.date.localeCompare(a.date))[0]?.sets.reduce((b, x) => (x.weight > b.weight ? x : b))
    : undefined;

  // Next up: a due dose always wins; otherwise the part you're furthest behind on.
  const handColor = handColors(accentKey);
  // The pinning lesson that fits their stack (12-05): into the muscle for an IM-only stack (lib/routeInfo.ts).
  const stackPin = pinLessonFor((protocols || []).flatMap((p) => (p.items || []).map((it) => it.compound)), customCompounds || []);
  const isImperial = unitSystem === 'imperial';
  const behind = handParts
    // A workout already ended today doesn't ask for more lifting.
    .filter((p) => p.key !== 'dose' && !(p.done ?? p.n >= p.goal) && !(p.key === 'lift' && gymToday.endedToday))
    // A tie (two cards at zero) goes in the order Your plan named them, so its NEXT UP is Home's too.
    .sort((a, b) => a.n / a.goal - b.n / b.goal || NEXT_ORDER.indexOf(a.key) - NEXT_ORDER.indexOf(b.key));
  let nextUp: NextUp;
  // The next meal that has nothing in it yet (the one just logged is already counted below).
  const nextMeal = meals.find((m) => !mealLogged(m) && m.status !== 'missed') ?? meals.find((m) => !mealLogged(m)) ?? currentMeal(meals);
  const liveLift = gymToday.live ? [...LIFT_EXERCISES, ...customExercises].find((e) => e.id === gymToday.currentLift) : undefined;
  if (gymToday.live && liveLift) {
    nextUp = {
      kicker: 'Gym Mode · live', color: handColor.lift, key: 'lift',
      title: `${liveLift.l} · set ${gymToday.currentSet + 1} of ${gymToday.setsOf}`,
      sub: `${gymToday.doneSets} of ${gymToday.totalSets} sets done · every set saved`,
      count: `${gymToday.doneIds.length}/${gymToday.lifts.length}`, cta: 'Back to Gym Mode', onPress: openGym,
    };
  } else if (next && handParts.some((p) => p.key === 'dose')) {
    nextUp = {
      kicker: 'Next up · Dose', color: handColor.dose, key: 'dose', title: next.compound,
      // The site's name already says its side ("Lower Left Abdomen"): no "L " before it (#91).
      sub: [next.dose, nextSiteForLog?.name].filter(Boolean).join(' · ') || undefined,
      count: `${doneN}/${scheduled.length}`, cta: 'Log dose', onPress: () => playFrom('dose'),
    };
  } else if (behind[0]?.key === 'water') {
    const u = water.plan.units;
    nextUp = {
      kicker: 'Next up · Water', color: handColor.water, key: 'water', title: `${fmtWater(Math.max(0, water.goalOz - water.totalOz), u)} to go`,
      sub: `${fmtWater(water.totalOz, u)} of ${fmtWater(water.goalOz, u)} today`, cta: 'Log water', onPress: () => playFrom('water'),
    };
  } else if (behind[0]?.key === 'food') {
    const meal = nextMeal;
    nextUp = {
      kicker: 'Next up · Food', color: handColor.food, key: 'food',
      title: meal ? (hasTargets ? `${meal.label} · ${Math.round(meal.target.cal).toLocaleString()} kcal` : meal.label) : 'Log a meal',
      sub: `${meal ? `${timeLabel(meal.time)} · ` : ''}${ate} of ${meals.length} meals in`, cta: 'Log food', onPress: () => playFrom('food'),
    };
  } else if (behind[0]?.key === 'lift' && gymToday.day && planFirst && !gymToday.endedToday) {
    const last = planFirstLast;
    nextUp = {
      kicker: 'Next up · Lift', color: handColor.lift, key: 'lift',
      title: `${planDayName(gymPlan, gymToday.day)} day · ${planFirst.l}`,
      sub: last ? `Last time ${last.weight > 0 ? `${Math.round(isImperial ? last.weight * 2.20462 : last.weight)} ${isImperial ? 'lb' : 'kg'}` : 'body'} × ${last.reps}` : 'First time on this one',
      count: `${gymToday.doneIds.length}/${gymToday.lifts.length}`, cta: 'Log lift', onPress: () => playFrom('lift'),
    };
  } else if (showsLift && !gymToday.lifts.length && !liftSessions.length) {
    nextUp = { kicker: 'Next up · Lift', color: handColor.lift, key: 'lift', title: 'Log your first lift', sub: 'Your split builds itself from what you log', cta: 'Log a lift', onPress: () => playFrom('lift') };
  } else {
    nextUp = {
      kicker: 'All in', color: colors.em,
      title: royalToday ? 'Every card is face-up' : 'Nothing left for today',
      sub: upcoming ? `Next dose ${upcoming.label.toLowerCase()}: ${upcoming.item.compound}` : 'Tomorrow starts with a fresh deal.',
    };
  }

  // ── The first week inside Next up (his 11-28 brief) ─────────────────────────
  // Before the first log, Next up is that first log, for the pillar they came for first, with one
  // quiet link to learn it first. After it, Next up is itself, under "Day N of 7".
  let guideAlt: { label: string; onPress: () => void } | null = null;
  const hideGuide = () => {
    haptic('light');
    setGuideHide((h) => ({ day: todayStr, count: h.count + 1 }));
  };
  if (showGuide && !firstLogDone && !gymToday.live) {
    const kicker = `Day ${firstDay} of 7 · your first step`;
    if (firstKey === 'lift') {
      const guideId = firstPlanLift(gymPlan);
      const guideLift = LIFT_EXERCISES.find((e) => e.id === guideId);
      nextUp = { kicker, color: handColor.lift, key: 'lift', title: 'Log your first lift', sub: "Pick any lift you did today. Next time it's filled in for you.", cta: 'Log a lift', onPress: () => playFrom('lift') };
      if (guideLift) guideAlt = { label: `Watch ${guideLift.l} in 3D first`, onPress: () => router.push({ pathname: '/more/lift-guide', params: { id: guideId } }) };
    } else if (firstKey === 'dose') {
      const stackFirst = protocols?.[0]?.items?.[0]?.compound;
      nextUp = {
        kicker, color: handColor.dose, key: 'dose',
        title: stackFirst ? `Log your last ${stackFirst} dose` : 'Log your first dose',
        sub: profile.mixesOwn === 'yes' ? 'Today or earlier. Vial math turns it into units on the syringe.' : 'Today or earlier. Your streak and site rotation start here.',
        cta: 'Log a dose', onPress: () => playFrom('dose'),
      };
    } else {
      nextUp = { kicker, color: handColor.food, key: 'food', title: 'Log something you ate', sub: "Type it like a text, or snap a photo. I'll do the math.", cta: 'Log food', onPress: () => playFrom('food') };
    }
    // An into-the-muscle stack (oils come ready to use) learns to pin first, not to mix a vial.
    const lessonId = firstKey === 'dose' && stackPin === 'how-to-pin-im' ? stackPin : FIRST_LESSON[firstKey];
    const lesson = lessonId ? BUNDLED_LESSONS.find((l) => l.id === lessonId) : undefined;
    if (lesson) guideAlt = { label: `${lesson.title} · ${lesson.minutes} min`, onPress: () => router.push({ pathname: '/learn/[id]', params: { id: lesson.id } }) };
  } else if (showGuide && !gymToday.live && holdHowOften && unschedFirst && firstDay !== 1) {
    // Step 2 after the first log: how often, with the Ace lit as NEXT UP. Once it's picked, Next up
    // goes back to its usual job.
    nextUp = {
      kicker: `Day ${firstDay} of 7 · next up`, color: handColor.dose, key: 'dose',
      title: `How often for ${unschedFirst.compound}?`, sub: 'Pick it once and the Ace starts counting your doses.',
      cta: 'Set how often', onPress: () => setHowOftenOpen(true),
    };
  } else if (showGuide && !gymToday.live) {
    nextUp = { ...nextUp, kicker: `Day ${firstDay} of 7 · ${nextUp.key ? 'next up' : 'all in'}` };
  }
  // E8: outside the guide, the how-often ask rides on Next up as its quiet link (it used to be a
  // footnote under Today's plan). holdHowOften covers the guide, so the two never both ask.
  if (!guideAlt && !gymToday.live && howOftenAsk && (!holdHowOften || (firstDay === 1 && firstLogDone)) && unschedFirst) {
    const c = unschedFirst.compound;
    // A long name keeps the link to one line.
    guideAlt = { label: c.length <= 16 ? `Set how often for ${c}` : 'Set how often', onPress: () => setHowOftenOpen(true) };
  }
  // ── Due words on the cards (D2, his C158 = L, 12-19) ──────────────────────────
  // What's due right now takes the card's label line and stands out there (TodayHand DueWord). Two words
  // fit a card ("Lunch now", "Push day"); a long name goes alone ("Breakfast").
  const fit2 = (a: string, b: string) => (`${a} ${b}`.length <= 10 ? `${a} ${b}` : a);
  const dueMeal = currentMeal(meals);
  const due: Partial<Record<HandKey, string>> = {};
  if (next) due.dose = 'Due today';
  if (gymToday.day && planFirst && !gymToday.endedToday && !liftRest && !gymToday.live) due.lift = fit2(planDayName(gymPlan, gymToday.day), 'day');
  // The meal it's time for, and the one Next up offers: the card and Next up never name different meals.
  if (dueMeal && dueMeal === nextMeal && !mealLogged(dueMeal) && dueMeal.kind !== 'snack') due.food = fit2(dueMeal.label, 'now');
  // A glass behind, not a sip: otherwise the J is "Behind" most of the day and nothing stands out.
  // Nobody is behind before their first log.
  if (water.behindOz >= waterStep && (water.totalOz > 0 || Object.keys(water.history).length > 0)) due.water = 'Behind';
  for (const p of handParts) if (due[p.key] && !(p.done ?? p.n >= p.goal)) p.due = due[p.key];

  // ── One-tap repeat in Next up (D2, his C159, 12-19) ───────────────────────────
  // The button logs what you'd log again (the due dose, last time's sets, your usual meal, your last
  // drink) in one tap, with Undo for 5 s; "Other" beside it opens the card's sheet as before. Not while
  // the first-week guide owns Next up, or Gym Mode runs.
  const guideOwns = showGuide && !gymToday.live && (!firstLogDone || (holdHowOften && !!unschedFirst && firstDay !== 1));
  const once = () => {
    if (Date.now() - oneTapAt.current < 1500) return false;
    oneTapAt.current = Date.now();
    return !isTourEventsActive();
  };
  const ago = (d: string) => {
    const days = Math.round((parseLocalDate(todayStr).getTime() - parseLocalDate(d).getTime()) / 86400000);
    const wd = parseLocalDate(d).toLocaleDateString(undefined, { weekday: 'long' });
    return days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 7 ? wd : `last ${wd}`;
  };
  let ghost: { label: string; onPress: () => void } | null = null;
  if (nextUp.key && !guideOwns && !gymToday.live) {
    const k = nextUp.key;
    const plain = nextUp;
    const q = k === 'dose' ? quickDose() : null;
    const liftLast = k === 'lift' && planFirstId && nextUp.cta !== 'Log a lift' ? lastTop(liftSessions, planFirstId, todayStr) : undefined;
    const usual = k === 'food' && nextMeal ? usualFor(nextMeal.id, todayStr, (allFood || []) as FoodLog[], findFood) : null;
    const usualRest = usual && nextMeal ? usualMissing(usual, nextMeal.id, todayStr, (allFood || []) as FoodLog[]) : [];
    const drink = k === 'water' ? [...water.entries].reverse().find((e) => !e.kind || e.kind === 'water') : undefined;
    if (q) {
      // "Same as yesterday" when the last dose of it was this amount; otherwise the amount itself.
      const prev = ((doses || []) as Dose[])
        .filter((x) => x.peptide === q.peptide && x.date < todayStr)
        .sort((a, b) => `${b.date}T${b.time || '00:00'}`.localeCompare(`${a.date}T${a.time || '00:00'}`))[0];
      const same = prev && `${prev.amount}${prev.unit}` === `${q.amount}${q.unit}`;
      nextUp = {
        ...nextUp,
        sub: [same ? `Same as ${ago(prev.date)}` : `${q.amount}${q.unit}`, nextSiteForLog?.name].filter(Boolean).join(' · '),
        cta: 'Log it',
        onPress: () => {
          if (!once()) return;
          // Held (D3): Undo takes back everything this log did; its follow-ups run only once the Undo
          // window closes (commit), so an undone dose never opens a paywall, check-in or streak card.
          const r = quickLog(true);
          if (!r) return playFrom('dose');
          const { dose: d, after } = r;
          undoable({
            label: `${d.peptide} logged`,
            restore: () => {
              setSheetComing('dose-undo', false);
              removeDose(d.id);
              giveBackDose(d);
              setSiteLogs((prev) => prev.filter((l) => l.id !== siteLogIdForDose(d.id)));
              after.unfill();
            },
            commit: () => {
              setSheetComing('dose-undo', false);
              after.later();
            },
          });
          // Other prompts (Home's Pro offer, the reminder ask, the tour) wait out the Undo window, as they
          // waited for the first-dose sheet when it was armed at once. Set after undoable(): a dose one-tapped
          // inside the last one's window commits that one first, and its commit clears the same hold.
          setSheetComing('dose-undo', true);
        },
      };
    } else if (liftLast && planFirst) {
      const n = liftLast.session.sets.length;
      const unit = isImperial ? 'lb' : 'kg';
      const w = liftLast.top.weight > 0 ? `${roundWeight(isImperial ? liftLast.top.weight * 2.20462 : liftLast.top.weight, unit)} ${unit}` : 'Bodyweight';
      nextUp = {
        ...nextUp,
        sub: `${n} ${n === 1 ? 'set' : 'sets'} · ${w} × ${liftLast.top.reps}`,
        cta: 'Repeat',
        onPress: () => {
          if (!once()) return;
          const row = repeatSession(liftSessions, planFirst.id, todayStr);
          if (!row) return playFrom('lift');
          setLiftSessions((prev) => [...prev, row].sort((a, b) => a.date.localeCompare(b.date)));
          flushPersistentWrites();
          track('log_added', { kind: 'lift' });
          // One notice per tap: the Undo toast says what was logged.
          haptic('success');
          undoable({ label: `${planFirst.l} logged`, restore: () => setLiftSessions((prev) => prev.filter((x) => x.id !== row.id)) });
        },
      };
    } else if (usual && usualRest.length && nextMeal) {
      const mealName = nextMeal.label.toLowerCase();
      nextUp = {
        ...nextUp,
        title: `Your usual ${mealName}`,
        sub: usualRest.map((x) => x.food.name.replace(/\s*\(.*?\)/g, '')).join(' · '),
        cta: 'Log it',
        onPress: () => {
          if (!once()) return;
          // The same save as the sheet's Your usual: one addFood per food not in the meal yet.
          const ids = usualRest.map((x) => addFood(x.food, nextMeal.id, x.servings));
          haptic('success');
          undoable({ label: `Usual ${mealName} logged`, restore: () => ids.forEach((id) => removeLog(id)) });
        },
      };
    } else if (k === 'water') {
      const oz = drink?.oz ?? waterStep;
      const amount = fmtWater(oz, water.plan.units);
      nextUp = {
        ...nextUp,
        cta: `+${amount}`,
        onPress: () => {
          if (!once()) return;
          const t = water.log(oz);
          haptic('success');
          undoable({ label: `${amount} water logged`, restore: () => water.remove(t) });
        },
      };
    }
    // A one-tap button gets "Other" beside it: the way to the card's sheet for anything else.
    if (nextUp !== plain) ghost = { label: 'Other', onPress: () => playFrom(k) };
  }
  // ── Kuma, behind the card (12-26, his pick) ──────────────────────────────
  // He holds the card Next up is about, and the headline is him talking about it: one voice on Home, one line,
  // always something real. A tap on the line opens that card; a tap on him opens his own.
  const panda = usePanda();
  const { bubble: kumaSays } = useMascot();
  const { width: winW } = useWindowDimensions();
  // He moves from card to card at random. Before the very first log he stays at the one to log, so nothing
  // pulls a new user away from it.
  const kumaFocused = useIsFocused();
  const kumaHold = inFirstWeek && !firstLogDone ? firstKey : null;
  const canLean = profileReady && !gymToday.live && !tutorialActive && handParts.length > 1 && kumaRoom(winW, Math.min(132, Math.floor((winW - 2 * SPACE.lg - SPACE.lg) / 2)), SPACE.lg);
  const kumaKey = useKumaCard(handParts.map((p) => p.key), kumaHold, canLean && kumaFocused && !playing && !kumaRect && !showLog);
  const leans = canLean && !!kumaKey;
  const kumaGift = useKumaGift();
  useEffect(() => {
    setKumaLeans(leans);
    return () => setKumaLeans(false);
  }, [leans]);
  // Where he leans out, his reactions run here: the corner that used to time them is away.
  const reacting = panda?.playing ?? null;
  const reactDone = panda?.done;
  useEffect(() => {
    if (!leans || !reacting || !reactDone) return;
    const ms = (reactionSteps(reacting) ?? []).reduce((s, x) => s + x.ms, 0);
    const t = setTimeout(reactDone, ms + 60);
    return () => clearTimeout(t);
  }, [leans, reacting, reactDone]);
  const liftSame = planFirstId ? lastTop(liftSessions, planFirstId, todayStr) : undefined;
  const sameW = liftSame && liftSame.top.weight > 0 ? `${roundWeight(isImperial ? liftSame.top.weight * 2.20462 : liftSame.top.weight, isImperial ? 'lb' : 'kg')} ${isImperial ? 'lb' : 'kg'}` : null;
  // One line for the card he's at, always from your day.
  const lineTap = leans && kumaKey && !playing && !kumaSays ? () => playFrom(kumaKey) : undefined;
  const kumaPart = handParts.find((p) => p.key === kumaKey);
  const partDone = !!kumaPart && (kumaPart.done ?? (kumaPart.goal > 0 && kumaPart.n >= kumaPart.goal));
  const kumaLine = !leans || !kumaPart ? null
    : kumaSays ? kumaSays.text
    : kumaKey === 'dose' ? (next ? `${next.compound} is next.` : looseDose ? 'Dose logged. Nice.' : partDone ? 'All doses done. Nice.'
      : noStack || unscheduled || kumaHold ? 'Took a dose? Log it here.' : 'No dose due today.')
    : kumaKey === 'lift' ? (partDone ? (kumaPart.label === 'Cardio' ? 'Cardio done. Nice.' : 'Lift logged. Strong.') : gymToday.endedToday ? 'Workout done. Nice.'
      : liftRest && !kumaHold ? 'Rest day. That counts too.' : sameW ? `${sameW} last time. Same again?` : 'Any lift counts. Log one?')
    : kumaKey === 'food' ? (partDone ? 'Every meal logged. Nice.' : nextMeal && nextMeal.status !== 'missed' && firstLogDone ? `What's for ${nextMeal.label.toLowerCase()}?` : 'What did you eat today?')
    : partDone ? 'Water goal hit. Nice.' : `${fmtWater(Math.max(0, water.goalOz - water.totalOz), water.plan.units)} to go. Take a sip?`;
  // His three answers from your own log, short and with something to do. Anything typed goes to the coach.
  const left = { cal: Math.round(targets.cal - eaten.cal), p: Math.round(targets.p - eaten.p) };
  // Only while his card is open: it walks the whole food history.
  const bestFood = !kumaRect ? null : (() => {
    const seen = new Set<string>();
    let best: { name: string; p: number } | null = null;
    for (const l of (allFood || []) as FoodLog[]) {
      if (l.date === todayStr || seen.has(l.foodId)) continue;
      seen.add(l.foodId);
      const f = findFood(l.foodId);
      const n = f ? { p: f.p * l.servings, cal: f.cal * l.servings } : null;
      const name = f?.name;
      if (name && n && n.p >= 15 && n.cal <= left.cal && n.p > (best?.p ?? 0)) best = { name, p: Math.round(n.p) };
    }
    return best as { name: string; p: number } | null;
  })();
  const foodSay = !hasTargets ? undefined
    : left.p <= 5 ? `Protein's done for today. ${left.cal > 50 ? `${left.cal.toLocaleString()} calories left, eat what you like.` : 'Calories too. Nice day.'}`
    : `${left.p} g of protein${left.cal > 50 ? ` and ${left.cal.toLocaleString()} calories` : ''} to go.${bestFood ? ` Your ${bestFood.name} gets you ${bestFood.p} g of it.` : ' Start with the protein.'}`;
  const liftSay = liftSame && planFirst && sameW && !liftRest && !gymToday.endedToday
    ? `${planFirst.l}: ${sameW} for ${liftSame.top.reps} last time. ${liftSame.top.reps >= 8 ? 'Try one more rep today, then add weight.' : 'Match it today, then go for one more rep.'}` : undefined;
  const liftDays = !kumaRect ? 0 : new Set(liftSessions.filter((x) => !x.cardio && daysBetween(x.date, todayStr) < 7).map((x) => x.date)).size;
  const liftGoing = liftDays ? `You lifted on ${liftDays} of the last 7 days. ${liftDays >= 3 ? "That's steady. Keep it there." : 'One more this week keeps it going.'}` : 'No lifts in the last 7 days. One set today gets you going again.';
  const kumaAsks: KumaAsk[] = [
    ...(hasTargets || (allFood?.length ?? 0) ? [{ q: 'What should I eat next?', key: 'food' as const, a: foodSay }] : []),
    ...(liftSessions.length ? [{ q: liftSay ? 'What should I lift today?' : "How's my lifting going?", key: 'lift' as const, a: liftSay ?? liftGoing }] : []),
    ...((weights || []).length ? [{ q: "How's my weight trending?", key: null }] : []),
    ...((protocols || []).length ? [{ q: 'Summarize my stack', key: 'dose' as const }] : []),
    ...(!firstLogDone ? [{ q: 'Where do I start?', key: kumaKey, a: 'One log. Whatever you did or ate today counts. I take it from there.' }] : []),
    { q: 'What can you help me with?', key: null, a: "Ask me about your food, lifts, water, weight or stack. The more you log, the better I get." },
  ].slice(0, 3);

  const guideLessonId = showGuide && firstDay ? lessonFor(firstDay, profile.focus, stackPin) : null;

  // The lit card: their first pillar's until the first log, then whatever Next up points at.
  const litKey: HandKey | null = !inFirstWeek ? null : !firstLogDone ? firstKey : (nextUp.key ?? null);
  const lit: HandLit | null =
    litKey && handParts.some((p) => p.key === litKey) ? { key: litKey, tag: firstLogDone ? 'NEXT UP' : 'LOG THIS', quietOthers: !firstLogDone } : null;

  // The 3-step tour (his 11-28 call) starts by itself once: a first-week user on Home with nothing
  // on top (no sheet, no Pro sheet, no workout) and their hand on screen. A beat later, so a sheet
  // that's about to open (the first step's Log Dose) wins. A Pro sheet on its way holds it too
  // (the first-dose sheet after its toast, the email-confirm onboarding sheet): no sheet ever
  // opens over the tour, and the tour never starts under one.
  const sheetComing = useSheetComing();
  const { verifyPending: proAfterVerify, firstLogSince: proFirstLogSince, offer: offerPro } = useOnboardingPaywall();
  const pathname = usePathname();
  const { paywallVisible, entitlementsKnown } = useRevenueCat();
  const tour = useTour();
  const homeClear =
    profileReady && pathname === '/' && !paywallVisible && !sheetComing && !proAfterVerify && !gymToday.live && !showLog && !playing && !kumaRect && !liftOne &&
    !bpOpen && !feelFor && !showStreakDetail;
  const tourAutoStart = tour.autoStart;
  const hasLit = lit != null;
  useEffect(() => {
    if (!inFirstWeek || !homeClear || !hasLit) return;
    // A first log already made (E3: on onboarding's Your plan) skips the step that asks for it.
    const t = setTimeout(() => tourAutoStart(firstLogDone), 1200);
    return () => clearTimeout(t);
  }, [inFirstWeek, homeClear, hasLit, tourAutoStart, firstLogDone]);

  // The Pro sheet after their first log (queue #49 B, his 12-03 pick). The dose and the first
  // meal / workout open it themselves at their own beat (useFirstDosePaywall, MilestoneMoments).
  // This picks up the rest: a first water, or a log made over the tour, another sheet or a
  // workout, once Home is clear. No log 48 hours after The Deal: it opens here anyway. The beat
  // lets a logger's sheet slide away and lets the moments above claim it first (they cancel this).
  const proFirstLogged = useMemo(
    () => proFirstLogSince > 0 && loggedAfter(proFirstLogSince, { doses, foods: allFood, lifts: liftSessions, water: water.entries, waterHistory: water.history }),
    [proFirstLogSince, doses, allFood, liftSessions, water.entries, water.history],
  );
  const gymBusy = useGymBusy(); // a workout or its summary still up (rule 12)
  const updateUp = useUpdateCardUp(); // the store-update sheet slides up on launch too
  useEffect(() => {
    if (!proFirstLogSince || !homeClear || gymBusy || updateUp || tutorialActive || !entitlementsKnown) return;
    const placement = proFirstLogged ? 'after_first_log' : Date.now() - proFirstLogSince > FIRST_LOG_WAIT_MS ? 'no_log_48h' : null;
    if (!placement) return;
    const t = setTimeout(() => offerPro(0, placement), PRO_AFTER_LOG_MS);
    return () => clearTimeout(t);
  }, [proFirstLogSince, proFirstLogged, homeClear, gymBusy, updateUp, tutorialActive, entitlementsKnown, offerPro]);

  // Targets move as the cards fill in; re-measure when the data behind them changes.
  useEffect(() => {
    measureTargets();
  }, [measureTargets, protocols, doses]);

  const heroLine = kumaLine ?? (firstLogMoment ? "Let's get your first log in." : line);
  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the ScrollView, so it never scrolls or re-renders with it.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView
        ref={scrollRef}
        // A card is open over it: a screen reader stays in the card.
        importantForAccessibility={playing || kumaRect ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={!!playing || !!kumaRect}
        onScroll={(e: { nativeEvent: { contentOffset: { y: number } } }) => {
          scrollYRef.current = e.nativeEvent.contentOffset.y;
          // Window-space rects go stale as the list scrolls; keep them fresh
          // while the tour runs. Zero work for normal users.
          if (tutorialActive) measureTargets();
          kumaScrolled(); // he tucks away while it scrolls (C175 A)
        }}
        scrollEventThrottle={48}
        // C166 B + C175 A (12-20): the list runs to 24 px above the tab bar (E3's 80 px lane left a dead
        // strip), and ends with Kuma's lane of room, so the last control (Log water) always scrolls clear
        // of him; while it scrolls he tucks away (lib/kumaTuck). Same rule as every tab.
        style={{ marginBottom: SPACE.xl }}
        contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: KUMA_LANE, gap: SPACE.md /* sections 12 apart (C184, L2) */ }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
            <DosrLogo size={26} accent={colors.em} />
            <DosrWordmark size={14} accent={colors.em} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
            {/* "Not synced" (E33): only while a change really can't reach the account. */}
            <SyncChip />
            {profileReady && !firstLogMoment && <StreakChip
              count={streak}
              onPress={() => setShowStreakDetail(true)}
            />}
          </View>
        </View>

        {/* Unconfirmed-email nudge — renders only while signed in with an
            unverified email; auto-clears once verified. */}
        {profileReady && !firstLogMoment && <VerifyEmailBanner />}
        {profileReady && !firstLogMoment && <SaveProgressNudge logged={hasLogs} />}

        <QuadFade covered>
        <Animated.View entering={FadeInDown.duration(MOTION.duration.base)}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={kicker}>
            {dayName} · {greeting.toLowerCase()}
          </Text>
          <Pressable feel="none" accessible={!!lineTap} disabled={!lineTap} onPress={lineTap} accessibilityRole={lineTap ? 'button' : undefined} hitSlop={{ top: 10, bottom: 10 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
            // One line, whatever card he's at, so the Hand never moves.
            {...(kumaLine && !kumaSays ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.75 } : null)}
            accessibilityRole={lineTap ? undefined : 'header'}
            style={{ paddingRight: leans && playing && reacting ? 112 /* own geometry: Kuma stands there while he reacts */ : 0, fontSize: leans && playing && reacting ? SIZE.lg : heroLine.length > 24 ? SIZE.xl : SIZE.xxl, lineHeight: leans && playing && reacting ? 21 : 33, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.66, marginTop: SPACE.xs }}
          >
            {heroLine}
          </Text>
          </Pressable>
          {/* "Set how often" rides on Next up's link (E8; the guide's step 2 in week 1): asked once, never twice. */}
        </Animated.View>
        </QuadFade>

        {profileReady && <HandNudges parts={handParts} gymLive={gymToday.live} sealed={sealed.includes(todayStr)} />}
        {profileReady && <TodayHand
          grid
          parts={handParts}
          day={streak}
          pulse={pulse}
          sealed={sealed}
          onPlayRect={(key, rect, then) => {
            quadFlush();
            const go = () => { setPlayRect({ key, rect }); then(); };
            const part = handParts.find((x) => x.key === key);
            // Nothing opens during the tour, and a workout under way opens Gym Mode, not a card.
            if (part && !isTourEventsActive() && !(key === 'lift' && gymToday.live)) quadTap(part, rect, go);
            else go();
            return true;
          }}
          lit={lit}
          active={kumaRect ? 'kuma' : playing}
          kuma={leans && kumaKey ? { key: kumaKey, gift: kumaGift, happy: !!reacting, happyN: panda?.playId ?? 0, onPress: (rect) => { if (isTourEventsActive()) return; quadFlush(); setKumaRect(rect); } } : null}
          litMeasure={litMeasureRef}
        />}
        <QuadFade>
        {/* C196 (12-20): Today asks, one quiet line under the Hand. */}
        {profileReady && <TodayPlan parts={handParts} />}
        {profileReady && !firstLogMoment && <SaveProgressNudge row logged={hasLogs} />}
        {profileReady && handParts.length > 0 && <HandTeach keys={handParts.map((p) => p.key)} />}

        {/* Not for someone who didn't come for compounds, even in week 1 (audit 11-18 #4). */}
        {!profileReady ? null : !inFirstWeek && !cameWithoutCompounds && noStack ? (
          <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.emLine /* the dose colour is the accent (handColors) */, borderRadius: RADIUS.lg, padding: SPACE.lg }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: handColor.dose }}>Start here</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xl, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.5, marginTop: SPACE.sm }}>
              Add your first stack
            </Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.body, color: colors.mutedHi, marginTop: SPACE.sm }}>
              The compounds you run, and when. Add one and your Ace joins the hand.
            </Text>
            {/* The kit button and a quiet 44 pt link (L2 H2). */}
            <Btn kind="color" color={handColor.dose} textColor={inkOn(handColor.dose)} size="xl" lines={1} style={{ marginTop: SPACE.lg }} onPress={goStacks} label="Add a stack" />
            <View style={{ marginTop: SPACE.xs }}>
              <Pressable onPress={() => openLog(null)} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: handColor.dose }}>Log a dose</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <NextUpCard
            item={nextUp}
            restock={nextUp.key === 'dose' && restock ? { ...restock, onPress: () => router.push('/more/calc?tab=vials' as never) } : null}
            onStacks={ghost ? ghost.onPress : skipsCompounds || inFirstWeek ? undefined : goStacks}
            ghostLabel={ghost?.label}
            week={showGuide ? firstDay : null}
            alt={guideAlt}
            onHide={showGuide ? hideGuide : undefined}
          >
            {guideLessonId ? <GuideLesson id={guideLessonId} /> : showGuide && firstDay === 7 ? <GuideRecap start={fwStart} /> : null}
          </NextUpCard>
        )}

        {/* Only when they have something to say (each hides itself otherwise). */}
        {/* Log it = whatever is next for THEM, not always a dose (food- or lift-only users have no stack). */}
        {profileReady && <FirstWeekCard onLog={() => (nextUp.onPress ? nextUp.onPress() : playFrom('dose'))} />}
        <GoalReachedCard />
        <WeekRecapCard streak={streak} />
        {/* Waits for the first log in week 1 (first-run inspection #3), like the streak chip. */}
        {profileReady && !(inFirstWeek && !firstLogDone) && <FocusCard onShowLift={() => showCard('lift')} onLogBP={() => setBpOpen(true)} onLogFood={() => playFrom('food')} />}
        </QuadFade>
      </ScrollView>
      {howOftenOpen && unschedFirst && (
        <HowOftenSheet
          compound={unschedFirst.compound}
          onClose={() => setHowOftenOpen(false)}
          onPick={(freq) => {
            const stack = (protocols || []).find((p) => p.id === unschedFirst.stackId);
            if (stack) updateProtocol(stack.id, { items: withFreq(stack, unschedFirst.compound, freq) });
            track('schedule_set', { source: 'home', freq: freqId(freq) });
            haptic('success');
            setHowOftenOpen(false);
          }}
          onCustom={() => {
            setHowOftenOpen(false);
            // The Stacks editor is a modal too: iOS won't present it while this sheet is still closing.
            const id = String(unschedFirst.stackId);
            setTimeout(() => router.push({ pathname: '/more/stacks', params: { edit: id } } as never), MODAL_HANDOFF_MS);
          }}
        />
      )}
      {bpOpen && (
        <BPSheet
          onClose={() => setBpOpen(false)}
          onSaved={(sys, dia) => celebrate({ level: 'shutter', title: 'Blood pressure saved', body: `${sys}/${dia}` })}
        />
      )}
      {feelFor && (
        <FeelSheet
          compound={feelFor.compound}
          doseId={feelFor.doseId}
          onClose={() => setFeelFor(null)}
          onSaved={(names) => names.length && celebrate({ level: 'shutter', title: 'Saved to Symptoms', body: names.join(' · ') })}
        />
      )}

      {showStreakDetail && (
        <StreakDetailModal
          count={streak}
          longest={longestRun}
          detail={streakDetail}
          onClose={() => setShowStreakDetail(false)}
        />
      )}

      <QuadGhost />
      {kumaRect && (
        <KumaCard
          rect={kumaRect}
          asks={kumaAsks}
          ctx={{
            userName: '', protocols: protocols || [], doses: (doses || []) as Dose[], weights: weights || [], // every weigh-in: these answers never leave the phone
             liftSessions, customExercises,
            nutritionLogs: (allFood || []) as FoodLog[], nutritionGoals: hasTargets ? targets : null, streak, demographics: null, unitSystem,
          } as unknown as CoachContext}
          onClose={() => quadClose(() => setKumaRect(null))}
          onLeave={() => quadClose(() => setKumaRect(null))}
        />
      )}
      {playing === 'water' && <WaterLite onClose={endPlay} above={playedCard} pour={waterPour} />}
      {playing === 'food' && <QuickLogSheet onClose={endPlay} above={playedCard} />}
      {playing === 'lift' && !liftOne && (
        <GymStartSheet above={playedCard} onClose={endPlay} oneLift={liftPick?.id} />
      )}
      {/* No lift plan yet: the card is one lift straight away. With a plan, One lift is a view inside GymStartSheet. */}
      {playing === 'lift' && liftOne && (
        <LiftLogSheet
          compact
          startExerciseId={liftOneId ?? undefined}
          subtitle={gymToday.day ? `${planDayName(gymPlan, gymToday.day)} day · one quick lift` : undefined}
          onClose={() => quadClose(() => { setLiftOne(false); endNow(); })}
          above={playedCard}
        />
      )}

      {showLog && (
        <LogModal
          prefill={logPrefill}
          customCompounds={customCompounds}
          protocols={protocols}
          onClose={() => quadClose(() => {
            setShowLog(false);
            setLogPrefill(null);
            endNow();
          })}
          onSave={(d) => void handleDoseSaved(d)}
          above={playing === 'dose' ? playedCard : undefined}
        />
      )}
    </SafeAreaView>
    </View>
  );
}
