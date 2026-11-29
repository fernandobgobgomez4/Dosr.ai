// Home tab — Home v2 (home lab, 10-28): one fixed page instead of reorderable
// sections. Top bar with the streak chip; a line on what's next; the next dose
// with its site; today's plate; the water tide; this week's pill organizer.
// The dose-logging flow, its celebrations and the tour targets (streak, Log
// Dose, Stacks) are unchanged.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MOTION } from '../../lib/motion';
import { Platform, ScrollView, Text, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { goTab } from '../../lib/navigation';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData } from '../../lib/AppDataContext';
import { getScheduledOn, getScheduledToday, STREAK_MILESTONES, type Dose } from '../../lib/streak';
import { useRecordDose } from '../../lib/useRecordDose';
import { useFirstDosePaywall } from '../../lib/useFirstDosePaywall';
import { useStreak } from '../../lib/useStreak';
import { localDateStr } from '../../lib/dates';
import { useToday } from '../../lib/useToday';
import { bestRun } from '../../lib/habit';
import { haptic, hapticRhythm } from '../../lib/haptics';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { emitTourEvent, isTourEventsActive } from '../../lib/tourEvents';
import {
  getTourTarget,
  registerTourRemeasureHandler,
  registerTourScrollHandler,
  registerTourTarget,
} from '../../lib/tourTargets';
import { useTourFlags } from '../../lib/tourFlags';
import { DosrLogo, DosrWordmark } from '../../components/Brand';
import { VerifyEmailBanner } from '../../components/VerifyEmailBanner';
import { StreakDetailModal } from '../../components/StreakFlame';
import { StreakChip } from '../../components/home/StreakChip';
import { useNextSite } from '../../components/home/useNextSite';
import { FirstWeekCard } from '../../components/home/FirstWeekCard';
import { GoalReachedCard } from '../../components/home/GoalReachedCard';
import { WeekRecapCard } from '../../components/home/WeekRecapCard';
import { FocusCard } from '../../components/home/FocusCard';
import { BPSheet } from '../../components/BPSheet';
import { FeelSheet } from '../../components/FeelSheet';
import { inGlp1CheckinWindow, isGlp1Name } from '../../lib/compoundModes';
import { weekDay, type StepKey } from '../../lib/firstWeek';
import { LogModal, type LogModalPrefill } from '../../components/LogModal';
import { useCelebrate } from '../../components/Celebration';
import { useProfile } from '../../lib/profile';
import * as Notifications from 'expo-notifications';
import { VIAL_ID_PREFIX, useVials } from '../../lib/useVials';
import { ACTION_LOG, ACTION_SNOOZE, snoozeReminder } from '../../lib/notifications';
import { PREFIX } from '../../lib/notifyBudget';
import Purchases from 'react-native-purchases';
import { doseKey, nextVial } from '../../lib/vials';
import { LIBRARY } from '../../lib/compounds';
import { nowHHMM } from '../../components/TimePickerField';
import { PlayedCard, TodayHand, handColors, type CardRect, type HandKey, type HandPart } from '../../components/home/TodayHand';
import { plateOf } from '../../components/home/HandFaces';
import { NextUpCard, type NextUp } from '../../components/home/NextUpCard';
import { FoodLogSheet, LiftLogSheet, currentMeal } from '../../components/home/HandSheets';
import { GymStartSheet } from '../../components/gym/GymStartSheet';
import { useGymToday } from '../../components/gym/GymMode';
import { gymState, openGym } from '../../lib/gymSession';
import { dayName as planDayName } from '../../lib/gymPlan';
import { WaterLite } from '../../components/home/lite/WaterLite';
import { QuickLogLite } from '../../components/home/lite/QuickLogLite';
import { LiftLite } from '../../components/home/lite/LiftLite';
import { usePersistentState } from '../../lib/storage';
import { scopedKey, useLocalUserId } from '../../lib/localUserId';
import { fmt as fmtWater, toUnit as waterUnit, useWater } from '../../lib/water';
import { timeLabel, useNutrition, mealLogged } from '../../lib/nutritionPlan';
import { planNext } from '../../lib/nextLift';
import { LIFT_EXERCISES } from '../../lib/lifts';
import { routeFor } from '../../lib/liftLoaders';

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

/** A compound name as dose counting compares it (same as lib/reminderPlan). */
const normName = (n: string | undefined) => (n || '').toLowerCase().trim();

export default function HomeScreen() {
  const { colors, accentKey } = useTheme();
  const router = useRouter();
  const { doses, protocols, customCompounds, customExercises, liftSessions, updateProtocol, unitSystem, machineSetups, gymPlan, hydrated: dataReady } = useAppData();
  const recordDose = useRecordDose();
  const showFirstDosePaywall = useFirstDosePaywall();
  const celebrate = useCelebrate();
  const { active: tutorialActive } = useTourFlags();

  const [showStreakDetail, setShowStreakDetail] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [logPrefill, setLogPrefill] = useState<LogModalPrefill>(null);

  // ── Tour target wiring (tour revamp §4.2) ──────────────────────────────────
  // Home sections are user-reorderable, so the three Home targets register
  // measured window rects instead of assuming positions. Registration is a
  // Map write behind an equality check — always on, so rects already exist
  // the instant the tour starts. Re-measure on scroll is tour-gated.
  const scrollRef = useRef<ScrollView>(null);
  const scrollYRef = useRef(0);
  const streakWrapRef = useRef<View>(null);
  const logdoseWrapRef = useRef<View>(null);
  const stacksWrapRef = useRef<View>(null);

  const measureTargets = useCallback(() => {
    streakWrapRef.current?.measureInWindow((x, y, width, height) =>
      registerTourTarget('home:streak', { x, y, width, height }),
    );
    logdoseWrapRef.current?.measureInWindow((x, y, width, height) =>
      registerTourTarget('home:logdose', { x, y, width, height }),
    );
    stacksWrapRef.current?.measureInWindow((x, y, width, height) =>
      registerTourTarget('home:stacks', { x, y, width, height }),
    );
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

  // Screen unmount — never leave a stale rect for the overlay to halo.
  useEffect(
    () => () => {
      registerTourTarget('home:streak', null);
      registerTourTarget('home:logdose', null);
      registerTourTarget('home:stacks', null);
    },
    [],
  );

  const { streak, detail: streakDetail, streakWith } = useStreak();
  // The streak sheet's LONGEST is the best run ever (same rule as Welcome back), never less than now (Home audit 11-21 #2).
  const { nutritionLogs: allFood } = useAppData();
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

  const openLog = (prefill: LogModalPrefill = null) => {
    // Tour non-goal: the tour never creates data. While it runs, every
    // Log-Dose entry point emits step 8's tap gate instead of opening the
    // modal — the tap is the lesson, the modal would invite a real log.
    if (isTourEventsActive()) {
      emitTourEvent('target:tapped', { id: 'home:logdose' });
      return;
    }
    setLogPrefill(prefill);
    setShowLog(true);
  };

  // The Mascot's Quick-Action FAB ("Log Dose") routes to / with ?openLog=1 so
  // the LogModal opens from anywhere. Clear the param after firing so it doesn't
  // re-open on re-mount (e.g. tab switch + back). Onboarding's last step adds
  // &compound=<name> so the form opens on the first compound of their stack.
  const params = useLocalSearchParams<{ openLog?: string; compound?: string }>();
  useEffect(() => {
    if (params.openLog === '1' && !showLog) {
      openLog(params.compound ? { compound: params.compound } : null);
      router.setParams({ openLog: undefined, compound: undefined });
    }
  }, [params.openLog, params.compound, showLog, router]);

  // Persist a logged dose, then fire the mascot reaction + celebration tiers
  // the web build ran inside addDose (App.jsx.txt:18559) — kept here since the
  // RN addDose stays pure. Tiers escalate: inline "+1" → toast → milestone modal.
  const handleDoseSaved = (dose: Dose & { siteId?: string }) => {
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
    if (logged && dose.amount) {
      (protocols || []).forEach((p) => {
        if (!p.items.some((it) => it.compound === dose.peptide && !it.dose)) return;
        updateProtocol(p.id, {
          items: p.items.map((it) => (it.compound === dose.peptide && !it.dose ? { ...it, dose: logged } : it)),
        });
      });
    }
    // Their first dose ever: the Pro sheet, once, after the toast below has run.
    const paywallComing = showFirstDosePaywall();
    // GLP-1 mode: a one-tap check-in for the first 4 weeks, after Log Dose has closed. Never stacked on
    // the first-dose paywall (the next dose asks) and never over a live workout (audit 11-18).
    const custom = (customCompounds || []) as { name: string; cat?: string }[];
    if (!paywallComing && isGlp1Name(dose.peptide, custom) && inGlp1CheckinWindow(doses || [], custom)) {
      setTimeout(() => !gymState().workout && setFeelFor({ compound: dose.peptide, doseId: dose.id }), 2400);
    }

    // No mascot here: the panda is never attached to dose logging (mascot spec).

    // Log confirmation. Milestones (day complete, then first dose of the day)
    // get Ring → Shutter; every other dose gets the Shutter. Either fires the
    // success haptic as the logo completes.
    const doseLine = [`${dose.amount ?? ''}${dose.unit ?? ''}`.trim(), dose.peptide]
      .filter(Boolean)
      .join(' · ');
    if (willCompleteDay) {
      celebrate({ level: 'ring', title: 'Day complete', body: 'All scheduled doses logged' });
    } else if (willBeFirstToday) {
      celebrate({ level: 'ring', title: 'First dose logged', body: doseLine || 'Streak alive for today' });
    } else {
      celebrate({ level: 'shutter', title: 'Dose logged', body: doseLine });
    }

    // Modal — streak milestones only, with the Pro unlock's 5-tick rhythm.
    if (isMilestone) {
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
  // Onboarding asked what they came for. Someone who didn't pick Compounds and has no stack
  // isn't greeted with "Add your first stack"; Home leads with their plate and water instead.
  const [profile] = useProfile();
  // During the first week every card stays on Home, so the guide's crossed-out steps have somewhere to point.
  const inFirstWeek = weekDay(profile.openedAt) != null;
  const cameWithoutCompounds = noStack && profile.focus.length > 0 && !profile.focus.includes('cmpd');
  const skipsCompounds = !inFirstWeek && cameWithoutCompounds;
  const next = pendingScheduled[0] ?? null;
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
  const { vials, take } = useVials();
  const nextRoute =
    ((next && [...LIBRARY, ...(customCompounds || [])].find((c) => c.name === next.compound)) as { route?: string } | undefined)?.route || 'SubQ';
  const { site: nextSiteForLog } = useNextSite(next?.compound, nextRoute);
  const dayName = new Date().toLocaleDateString(undefined, { weekday: 'long' });
  const line = cameWithoutCompounds
    ? profile.focus[0] === 'lift'
      ? "Let's get a lift in."
      : "Let's eat on pace today."
    : noStack
    ? "Let's set up your first stack."
    : next
      ? `${next.compound} is next.`
      : scheduled.length > 0
        ? 'All doses done. Nice.'
        : unscheduled
          ? 'Set how often in Stacks.'
          : 'Rest day. Eat and drink to plan.';
  const kicker = { ...TYPE.kicker, color: colors.mutedHi };

  const goStacks = () => {
    haptic('light');
    router.push('/more/stacks' as never);
    // Step 9's gate. Hard no-op while the tour is inactive.
    emitTourEvent('nav:arrived', { pathname: '/more/stacks' });
  };

  // "Log it" on the reminder: save the next dose without the sheet. False when there's no dose to
  // log (nothing due, or a stack item with no dose yet), and the caller opens Log Dose instead.
  const quickLog = () => {
    // The tour never creates data (same rule as openLog).
    if (isTourEventsActive()) return false;
    if (!next) return false;
    const v = nextVial(vials, next.compound);
    const m = v ? null : (next.dose || '').match(/(\d+(?:\.\d+)?)\s*(mcg|mg|g|IU|mL)/i);
    if (!v && !m) return false;
    const takesSite = nextRoute === 'SubQ' || nextRoute === 'IM';
    const dose = {
      id: Date.now(),
      peptide: next.compound,
      amount: v ? v.dose : m![1],
      unit: v ? v.doseUnit : m![2],
      date: localDateStr(),
      time: nowHHMM(),
      route: nextRoute,
      notes: '',
      siteId: takesSite ? nextSiteForLog?.id : undefined,
    };
    handleDoseSaved(dose);
    if (v && takesSite) take(next.compound, doseKey(dose));
    return true;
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
    if (act === ACTION_SNOOZE) {
      snoozeReminder().then((at) => {
        if (at) celebrate({ level: 'shutter', title: 'Snoozed', body: `Back at ${at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` });
      });
      return;
    }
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
      setTimeout(() => play('water'), NOTIF_OPEN_MS);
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
    // A dose reminder: the dose it named if that's still open today, else whatever's next.
    const named = (n.request.content.data as { compound?: string } | null | undefined)?.compound;
    const target = (named && pendingScheduled.find((s) => s.compound === named)) || next;
    if (!target) {
      goHomeTop();
      return;
    }
    goHomeTop();
    setTimeout(() => {
      if (!isTourEventsActive()) setPlaying('dose');
      openLog({ compound: target.compound, dose: target.dose, siteId: target === next ? nextSiteForLog?.id : undefined });
    }, NOTIF_OPEN_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastResponse, dataReady]);

  // ── The Hand (Home centerpiece, lab N4F9F5oc9f4Yz2bsEJPJ7o) ─────────────────
  // One card per part this user has today. Tapping a card plays it: the card
  // rises, the rest dim, and that part's real log opens as a sheet, filled with
  // the likely answer (never a blind log: every log keeps its data). Holding a
  // card opens its page. Next up below says the one thing to do now.
  const water = useWater();
  const { meals, eaten, targets, hasTargets } = useNutrition();
  const liftPlan = useMemo(
    () => planNext(liftSessions, [...LIFT_EXERCISES, ...customExercises], todayStr),
    [liftSessions, customExercises, todayStr],
  );
  const showsLift = liftSessions.length > 0 || profile.focus.includes('lift') || inFirstWeek;
  const firstLift = liftPlan?.lifts.find((l) => !l.doneToday);
  const [playing, setPlaying] = useState<HandKey | null>(null);
  // Where the played card sits, so its sheet can draw it lifted above the shade.
  const [playRect, setPlayRect] = useState<{ key: HandKey; rect: CardRect } | null>(null);
  // The lite loggers hand off to the full tools: the barcode panel, the full lift sheet.
  // The scan sheet, and the meal picked in the quick log before Scan (true = none picked).
  const [foodScan, setFoodScan] = useState<string | boolean>(false);
  const [liftFull, setLiftFull] = useState(false);
  // Gym Mode (components/gym): the K card plays today's planned day; "Log one lift" keeps the lite logger.
  const [liftOne, setLiftOne] = useState(false);
  // Frozen when the quick logger opens: its first set writes today's row, which moves the plan's
  // "next lift" on; the open sheet must keep logging the lift it opened with.
  const [liftOneId, setLiftOneId] = useState<string | null>(null);
  const gymToday = useGymToday();
  const endPlay = () => {
    setPlaying(null);
    setPlayRect(null);
  };
  const play = (key: HandKey) => {
    if (key === 'dose') {
      // openLog handles the tour's tap gate (and opens nothing while it runs).
      if (!isTourEventsActive()) setPlaying('dose');
      openLog(next ? { compound: next.compound, dose: next.dose, siteId: nextSiteForLog?.id } : null);
      return;
    }
    if (isTourEventsActive()) return;
    setPlaying(key);
  };
  const doneN = scheduled.length - pendingScheduled.length;
  const handParts: HandPart[] = [];
  // The Ace stays in the hand whenever there's a stack (Alex 1.0.5: it vanished the day after a
  // shot, so a weekly user lost the one-tap way in). Nothing due today = a "Rest" card, goal 0,
  // that still opens Log Dose and never blocks the Royal hand.
  if (!skipsCompounds && (scheduled.length > 0 || !noStack)) {
    handParts.push({
      key: 'dose', label: scheduled.length > 0 ? 'Dose' : 'Rest', n: doneN, goal: scheduled.length,
      pips: Math.max(1, Math.min(scheduled.length, 8)), filled: Math.min(doneN, 8),
      onTap: () => play('dose'),
      onHold: goStacks,
    });
  }
  // oz as is; ml as litres to one decimal, so the number fits a card (1.9/3.0, not 1893/2957).
  const cardWater = (oz: number) => (water.plan.units === 'ml' ? Math.round(waterUnit(oz, 'ml') / 100) / 10 : Math.round(oz));
  const waterStep = water.plan.buttons?.length ? Math.min(...water.plan.buttons.map((b) => b.oz).filter((x) => x > 0)) || 8 : 8;
  if (water.goalOz > 0) {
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
  if (meals.length > 0) {
    handParts.push({
      key: 'food', label: 'Food', n: ate, goal: meals.length, pips: Math.min(meals.length, 8), filled: Math.min(ate, 8),
      // One plate filling by macros (lab "Arcs"); the number stays meals logged, and the flip
      // stays "every meal logged" (his 11-18 rule) until he says otherwise.
      // Only on THEIR targets (useNutrition hasTargets); a fresh account keeps the meal pips.
      plate: hasTargets ? plateOf(eaten, targets) ?? undefined : undefined,
      onTap: () => play('food'),
      onHold: () => router.push('/more/food' as never),
    });
  }
  // The K card shows for people who lift (history or the lift focus), as before; Gym Mode feeds it the plan.
  // In week 1 every card is on Home (the First week card points at each one), as :294 promises.
  if ((liftSessions.length > 0 || profile.focus.includes('lift') || gymToday.live || inFirstWeek) && gymToday.lifts.length > 0) {
    const lifted = gymToday.doneIds.length;
    // Shown only because it's week 1 (they didn't pick lifting): the card is there to find, but it
    // doesn't block a royal hand or take over Next up (goal 0, like the Ace on a rest day).
    const onlyForWeekOne = !(liftSessions.length > 0 || profile.focus.includes('lift') || gymToday.live);
    const goal = onlyForWeekOne && lifted === 0 ? 0 : gymToday.lifts.length;
    handParts.push({
      key: 'lift', label: 'Lift', n: lifted, goal, pips: Math.max(1, Math.min(goal, 8)), filled: Math.min(lifted, 8), live: gymToday.live,
      // Mid-workout the card goes straight back into Gym Mode.
      onTap: () => (gymToday.live ? openGym() : play('lift')),
      onHold: () => router.push('/more/lifts' as never),
    });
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
  const playedCard = playRect && playedPart ? <PlayedCard part={playedPart} rect={playRect.rect} /> : undefined;
  const planFirstId = gymToday.lifts.find((id) => !gymToday.doneIds.includes(id));
  const planFirst = planFirstId ? [...LIFT_EXERCISES, ...customExercises].find((e) => e.id === planFirstId) : undefined;
  // The lift the K card's sheet shows (today's plan) is the one "Log one lift" opens, so it counts
  // on the card (audit 11-18 #5); the history guess only without a plan.
  const liftPick = planFirst ?? firstLift?.ex ?? liftPlan?.lifts[0]?.ex;
  const planFirstLast = planFirstId
    ? liftSessions.filter((x) => x.exerciseId === planFirstId && x.sets.length).sort((a, b) => b.date.localeCompare(a.date))[0]?.sets.reduce((b, x) => (x.weight > b.weight ? x : b))
    : undefined;
  const liftLiftId = liftPick && routeFor(liftPick, machineSetups[liftPick.id]?.loader).loader !== 'assisted' ? liftPick.id : undefined;

  // Next up: a due dose always wins; otherwise the part you're furthest behind on.
  const handColor = handColors(accentKey);
  const isImperial = unitSystem === 'imperial';
  const behind = handParts
    // A workout already ended today doesn't ask for more lifting.
    .filter((p) => p.key !== 'dose' && !(p.done ?? p.n >= p.goal) && !(p.key === 'lift' && gymToday.endedToday))
    .sort((a, b) => a.n / a.goal - b.n / b.goal);
  let nextUp: NextUp;
  const liveLift = gymToday.live ? [...LIFT_EXERCISES, ...customExercises].find((e) => e.id === gymToday.currentLift) : undefined;
  if (gymToday.live && liveLift) {
    nextUp = {
      kicker: 'Gym Mode · live', color: handColor.lift,
      title: `${liveLift.l} · set ${gymToday.currentSet + 1} of ${gymToday.setsOf}`,
      sub: `${gymToday.doneSets} of ${gymToday.totalSets} sets done · every set saved`,
      count: `${gymToday.doneIds.length}/${gymToday.lifts.length}`, cta: 'Back to Gym Mode', onPress: openGym,
    };
  } else if (next && handParts.some((p) => p.key === 'dose')) {
    nextUp = {
      kicker: 'Next up · Dose', color: handColor.dose, title: next.compound,
      sub: [next.dose, nextSiteForLog ? `${nextSiteForLog.side ? `${nextSiteForLog.side} ` : ''}${nextSiteForLog.name}`.trim() : null].filter(Boolean).join(' · ') || undefined,
      count: `${doneN}/${scheduled.length}`, cta: 'Log dose', onPress: () => play('dose'),
    };
  } else if (behind[0]?.key === 'water') {
    const u = water.plan.units;
    nextUp = {
      kicker: 'Next up · Water', color: handColor.water, title: `${fmtWater(Math.max(0, water.goalOz - water.totalOz), u)} to go`,
      sub: `${fmtWater(water.totalOz, u)} of ${fmtWater(water.goalOz, u)} today`, cta: 'Log water', onPress: () => play('water'),
    };
  } else if (behind[0]?.key === 'food') {
    // The next meal that has nothing in it yet (the one just logged is already counted below).
    const meal = meals.find((m) => !mealLogged(m) && m.status !== 'missed') ?? meals.find((m) => !mealLogged(m)) ?? currentMeal(meals);
    nextUp = {
      kicker: 'Next up · Food', color: handColor.food,
      title: meal ? (hasTargets ? `${meal.label} · ${Math.round(meal.target.cal).toLocaleString()} kcal` : meal.label) : 'Log a meal',
      sub: `${meal ? `${timeLabel(meal.time)} · ` : ''}${ate} of ${meals.length} meals in`, cta: 'Log food', onPress: () => play('food'),
    };
  } else if (behind[0]?.key === 'lift' && gymToday.day && planFirst && !gymToday.endedToday) {
    const last = planFirstLast;
    nextUp = {
      kicker: 'Next up · Lift', color: handColor.lift,
      title: `${planDayName(gymPlan, gymToday.day)} day · ${planFirst.l}`,
      sub: last ? `Last time ${last.weight > 0 ? `${Math.round(isImperial ? last.weight * 2.20462 : last.weight)} ${isImperial ? 'lb' : 'kg'}` : 'body'} × ${last.reps}` : 'First time on this one',
      count: `${gymToday.doneIds.length}/${gymToday.lifts.length}`, cta: 'Log lift', onPress: () => play('lift'),
    };
  } else if (showsLift && !gymToday.lifts.length) {
    nextUp = { kicker: 'Next up · Lift', color: handColor.lift, title: 'Log your first lift', sub: 'Your split builds itself from what you log', cta: 'Log a lift', onPress: () => play('lift') };
  } else {
    nextUp = {
      kicker: 'All in', color: colors.em,
      title: royalToday ? 'Every card is face-up' : 'Nothing left for today',
      sub: upcoming ? `Next dose ${upcoming.label.toLowerCase()}: ${upcoming.item.compound}` : 'Tomorrow starts with a fresh deal.',
    };
  }

  // Targets move as the cards fill in; re-measure when the data behind them changes.
  useEffect(() => {
    measureTargets();
  }, [measureTargets, protocols, doses]);

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the ScrollView, so it never scrolls or re-renders with it.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView
        ref={scrollRef}
        onScroll={(e: { nativeEvent: { contentOffset: { y: number } } }) => {
          scrollYRef.current = e.nativeEvent.contentOffset.y;
          // Window-space rects go stale as the list scrolls; keep them fresh
          // while the tour runs. Zero work for normal users.
          if (tutorialActive) measureTargets();
        }}
        scrollEventThrottle={48}
        contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.lg, paddingBottom: 120, gap: SPACE.lg }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
            <DosrLogo size={26} accent={colors.em} />
            <DosrWordmark size={14} accent={colors.em} />
          </View>
          <View ref={streakWrapRef} onLayout={measureTargets} collapsable={false}>
            <StreakChip
              count={streak}
              onPress={() => {
                // Step 7's tap gate — advance without opening the streak
                // detail modal while the tour runs.
                if (isTourEventsActive()) {
                  emitTourEvent('target:tapped', { id: 'home:streak' });
                  return;
                }
                setShowStreakDetail(true);
              }}
            />
          </View>
        </View>

        {/* Unconfirmed-email nudge — renders only while signed in with an
            unverified email; auto-clears once verified. */}
        <VerifyEmailBanner />

        <Animated.View entering={FadeInDown.duration(MOTION.duration.base)}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={kicker}>
            {dayName} · {greeting.toLowerCase()}
          </Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{ fontSize: SIZE.xl, lineHeight: 26, fontFamily: fonts.extrabold, color: colors.em, letterSpacing: -0.66, marginTop: SPACE.xs }}
          >
            {line}
          </Text>
        </Animated.View>

        <TodayHand
          parts={handParts}
          day={streak}
          active={playing}
          pulse={pulse}
          sealed={sealed}
          doseRef={logdoseWrapRef}
          onDoseLayout={measureTargets}
          onPlayRect={(key, rect) => setPlayRect({ key, rect })}
        />

        {/* Not for someone who didn't come for compounds, even in week 1 (audit 11-18 #4). */}
        {!cameWithoutCompounds && noStack ? (
          <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.emLine, borderRadius: RADIUS.lg, padding: SPACE.lg }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.em }}>Start here</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xl, fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -1, marginTop: SPACE.sm }}>
              Add your first stack
            </Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 19, fontFamily: fonts.regular, color: colors.mutedHi, marginTop: SPACE.sm }}>
              A stack is the set of compounds you&apos;re running and when. Add one and your Ace joins the hand, with the site to use next.
            </Text>
            <View ref={stacksWrapRef} onLayout={measureTargets} collapsable={false} style={{ marginTop: SPACE.lg }}>
              <Pressable
                onPress={goStacks}
                style={{ height: 50, borderRadius: RADIUS.lg, backgroundColor: colors.em, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.black, color: '#000' }}>Add a stack</Text>
              </Pressable>
            </View>
            <View ref={logdoseWrapRef} onLayout={measureTargets} collapsable={false} style={{ marginTop: SPACE.sm }}>
              <Pressable onPress={() => openLog(null)} style={{ height: 40, alignItems: 'center', justifyContent: 'center' }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.em }}>Log a dose</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <NextUpCard
            item={nextUp}
            onStacks={skipsCompounds ? undefined : goStacks}
            stacksRef={stacksWrapRef}
            onLayout={measureTargets}
          />
        )}

        {/* Only when they have something to say (each hides itself otherwise). */}
        {/* Log it = whatever is next for THEM, not always a dose (food- or lift-only users have no stack). */}
        <FirstWeekCard onShow={showCard} onLog={() => (nextUp.onPress ? nextUp.onPress() : play('dose'))} />
        <GoalReachedCard />
        <WeekRecapCard streak={streak} />
        <FocusCard onShowLift={() => showCard('lift')} onLogBP={() => setBpOpen(true)} />
      </ScrollView>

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

      {playing === 'water' && <WaterLite onClose={endPlay} above={playedCard} />}
      {playing === 'food' && <QuickLogLite onClose={endPlay} onScan={(mealId) => { endPlay(); setTimeout(() => setFoodScan(mealId ?? true), MODAL_HANDOFF_MS); }} above={playedCard} />}
      {playing === 'lift' && !liftOne && (
        <GymStartSheet above={playedCard} onClose={endPlay} onLogOne={() => { setLiftOneId(liftLiftId ?? null); setLiftOne(true); }} />
      )}
      {playing === 'lift' && liftOne && liftOneId && (
        <LiftLite
          exerciseId={liftOneId}
          subtitle={gymToday.day ? `${planDayName(gymPlan, gymToday.day)} day · one quick lift` : undefined}
          onClose={() => { setLiftOne(false); endPlay(); }}
          onFull={() => { setLiftOne(false); endPlay(); setTimeout(() => setLiftFull(true), MODAL_HANDOFF_MS); }}
          above={playedCard}
        />
      )}
      {(liftFull || (playing === 'lift' && liftOne && !liftOneId)) && (
        <LiftLogSheet startExerciseId={planFirst?.id ?? firstLift?.ex.id} onClose={() => { setLiftFull(false); setLiftOne(false); endPlay(); }} />
      )}
      {foodScan && <FoodLogSheet startOnScan mealId={typeof foodScan === 'string' ? foodScan : undefined} onClose={() => setFoodScan(false)} />}

      {showLog && (
        <LogModal
          prefill={logPrefill}
          customCompounds={customCompounds}
          protocols={protocols}
          onClose={() => {
            setShowLog(false);
            setLogPrefill(null);
            endPlay();
          }}
          onSave={handleDoseSaved}
          above={playing === 'dose' ? playedCard : undefined}
        />
      )}
    </SafeAreaView>
    </View>
  );
}
