// Home tab — Home v2 (home lab, 10-28): one fixed page instead of reorderable
// sections. Top bar with the streak chip; a line on what's next; the next dose
// with its site; today's plate; the water tide; this week's pill organizer.
// The dose-logging flow, its celebrations and the tour targets (streak, Log
// Dose, Stacks) are unchanged.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData } from '../../lib/AppDataContext';
import { getScheduledOn, getScheduledToday, STREAK_MILESTONES, type Dose } from '../../lib/streak';
import { useRecordDose } from '../../lib/useRecordDose';
import { useFirstDosePaywall } from '../../lib/useFirstDosePaywall';
import { useStreak } from '../../lib/useStreak';
import { localDateStr } from '../../lib/dates';
import { haptic, hapticRhythm } from '../../lib/haptics';
import { fonts, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { MOTION } from '../../lib/motion';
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
import { NextDoseCard, useNextSite } from '../../components/home/NextDoseCard';
import { PlateSummary } from '../../components/home/PlateSummary';
import { WaterTide } from '../../components/home/WaterTide';
import { NextLiftCard } from '../../components/home/NextLiftCard';
import { FirstWeekCard } from '../../components/home/FirstWeekCard';
import { GoalReachedCard } from '../../components/home/GoalReachedCard';
import { WeekRecapCard } from '../../components/home/WeekRecapCard';
import { FocusCard } from '../../components/home/FocusCard';
import { BPSheet } from '../../components/BPSheet';
import { FeelSheet } from '../../components/FeelSheet';
import { inGlp1CheckinWindow, isGlp1Name } from '../../lib/compoundModes';
import { PulseRing } from '../../components/home/PulseRing';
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
import { TodayHand, type HandPart } from '../../components/home/TodayHand';
import { useWater } from '../../lib/water';
import { useNutrition } from '../../lib/nutritionPlan';
import { planNext } from '../../lib/nextLift';
import { LIFT_EXERCISES } from '../../lib/lifts';

// ── Screen ───────────────────────────────────────────────────────────────────
// Notification taps already acted on (one launch can replay the same response).
const HANDLED_TAPS = new Set<string>();

export default function HomeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { doses, protocols, customCompounds, customExercises, liftSessions, updateProtocol } = useAppData();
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

  const hour = new Date().getHours();
  const greeting =
    hour < 5 ? 'Late night'
    : hour < 12 ? 'Good morning'
    : hour < 17 ? 'Good afternoon'
    : hour < 22 ? 'Good evening'
    : 'Late night';

  const todayStr = localDateStr();
  const scheduled = useMemo(() => getScheduledToday(protocols, doses), [protocols, doses]);

  const loggedTodaySet = useMemo(
    () => new Set((doses || []).filter((d) => d.date === todayStr).map((d) => d.peptide)),
    [doses, todayStr],
  );
  const pendingScheduled = scheduled.filter((s) => !loggedTodaySet.has(s.compound));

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
    const willCompleteDay =
      scheduledToday > 0 && dose.date === tStr && dosesToday + 1 >= scheduledToday;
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
    // GLP-1 mode: a one-tap check-in for the first 4 weeks, after Log Dose has closed.
    const custom = (customCompounds || []) as { name: string; cat?: string }[];
    if (isGlp1Name(dose.peptide, custom) && inGlp1CheckinWindow(doses || [], custom)) {
      setTimeout(() => setFeelFor(dose.peptide), 2400);
    }
    // Their first dose ever: the Pro sheet, once, after the toast below has run.
    showFirstDosePaywall();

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
  }, [protocols, doses]);

  const noStack = !protocols || protocols.length === 0;
  // Onboarding asked what they came for. Someone who didn't pick Compounds and has no stack
  // isn't greeted with "Add your first stack"; Home leads with their plate and water instead.
  const [profile] = useProfile();
  // During the first week every card stays on Home, so the guide's crossed-out steps have somewhere to point.
  const inFirstWeek = weekDay(profile.openedAt) != null;
  const cameWithoutCompounds = noStack && profile.focus.length > 0 && !profile.focus.includes('cmpd');
  const skipsCompounds = !inFirstWeek && cameWithoutCompounds;
  const next = pendingScheduled[0] ?? null;
  // First week "Show": scroll to the real card and pulse it (queue #41).
  const cardY = useRef<Partial<Record<StepKey, number>>>({});
  const [pulse, setPulse] = useState<{ key: StepKey; n: number } | null>(null);
  // Compound modes: the BP sheet and the GLP-1 "How's today?" check-in.
  const [bpOpen, setBpOpen] = useState(false);
  const [feelFor, setFeelFor] = useState<string | null>(null);
  const keepY = (key: StepKey) => (e: { nativeEvent: { layout: { y: number } } }) => {
    cardY.current[key] = e.nativeEvent.layout.y;
  };
  const showCard = (key: StepKey) => {
    const y = cardY.current[key];
    if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, y - 90), animated: true });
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

  // Tapping a notification: the dose reminder opens Log Dose already filled with the next dose
  // (from its vial, locked, when there is one) so it's tap + Save; a restock reminder opens My vials.
  const lastResponse = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!lastResponse) return;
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
      if (!quickLog()) openLog(next ? { compound: next.compound, dose: next.dose } : null);
      return;
    }
    if (act !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    if (id.startsWith('water-')) return;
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
    if (next) openLog({ compound: next.compound, dose: next.dose });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastResponse]);

  // ── The Hand (Home centerpiece, lab N4F9F5oc9f4Yz2bsEJPJ7o) ─────────────────
  // One card per part this user has today. Tap logs one, hold opens the page.
  const water = useWater();
  const { meals } = useNutrition();
  const liftPlan = useMemo(
    () => planNext(liftSessions, [...LIFT_EXERCISES, ...customExercises], todayStr),
    [liftSessions, customExercises, todayStr],
  );
  const showsLift = liftSessions.length > 0 || profile.focus.includes('lift') || inFirstWeek;
  const handParts: HandPart[] = [];
  if (!skipsCompounds && scheduled.length > 0) {
    const doneN = scheduled.length - pendingScheduled.length;
    handParts.push({
      key: 'dose', label: 'Dose', n: doneN, goal: scheduled.length,
      pips: Math.min(scheduled.length, 8), filled: Math.min(doneN, 8),
      onTap: () => {
        if (isTourEventsActive() || !quickLog()) openLog(next ? { compound: next.compound, dose: next.dose } : null);
      },
      onHold: goStacks,
    });
  }
  if (water.goalOz > 0) {
    const step = water.plan.buttons?.length ? Math.min(...water.plan.buttons.map((b) => b.oz).filter((x) => x > 0)) || 8 : 8;
    const pips = Math.max(1, Math.min(12, Math.ceil(water.goalOz / step)));
    const wDone = water.totalOz >= water.goalOz;
    handParts.push({
      key: 'water', label: 'Water', n: water.totalOz, goal: water.goalOz,
      pips, filled: wDone ? pips : Math.min(pips - 1, Math.floor((water.totalOz / water.goalOz) * pips)),
      onTap: () => water.log(step),
      onHold: () => router.push('/more/water' as never),
    });
  }
  if (meals.length > 0) {
    const ate = meals.filter((m) => m.status === 'done').length;
    handParts.push({
      key: 'food', label: 'Food', n: ate, goal: meals.length, pips: Math.min(meals.length, 8), filled: Math.min(ate, 8),
      onTap: () => router.push('/more/quick-log' as never),
      onHold: () => router.push('/more/food' as never),
    });
  }
  if (showsLift && liftPlan && liftPlan.lifts.length > 0) {
    const lifted = liftPlan.lifts.filter((l) => l.doneToday).length;
    handParts.push({
      key: 'lift', label: 'Lift', n: lifted, goal: liftPlan.lifts.length, pips: liftPlan.lifts.length, filled: lifted,
      onTap: () => showCard('lift'),
      onHold: () => router.push('/more/lifts' as never),
    });
  }

  // Targets move as the cards fill in; re-measure when the data behind them changes.
  useEffect(() => {
    measureTargets();
  }, [measureTargets, protocols, doses]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        ref={scrollRef}
        onScroll={(e: { nativeEvent: { contentOffset: { y: number } } }) => {
          scrollYRef.current = e.nativeEvent.contentOffset.y;
          // Window-space rects go stale as the list scrolls; keep them fresh
          // while the tour runs. Zero work for normal users.
          if (tutorialActive) measureTargets();
        }}
        scrollEventThrottle={48}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 120, gap: 18 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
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

        <Animated.View entering={FadeInDown.duration(360)}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={kicker}>
            {dayName} · {greeting.toLowerCase()}
          </Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{ fontSize: 22, lineHeight: 26, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.em, letterSpacing: -0.66, marginTop: 4 }}
          >
            {line}
          </Text>
        </Animated.View>

        <TodayHand parts={handParts} day={streak} />

        <FirstWeekCard onShow={showCard} onLog={() => openLog(next ? { compound: next.compound, dose: next.dose } : null)} />
        <GoalReachedCard />
        <WeekRecapCard streak={streak} />
        <FocusCard onShowLift={() => showCard('lift')} onLogBP={() => setBpOpen(true)} />

        {!skipsCompounds && (
        <Animated.View entering={FadeInDown.duration(360).delay(MOTION.stagger)} onLayout={keepY('dose')}>
          <PulseRing pulse={pulse?.key === 'dose' ? pulse.n : 0} />
          {noStack ? (
            <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.emLine, borderRadius: 16, padding: 16 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.em }}>Start here</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 25, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -1, marginTop: 8 }}>
                Add your first stack
              </Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 13, lineHeight: 19, fontFamily: fonts.regular, color: colors.mutedHi, marginTop: 6 }}>
                A stack is the set of compounds you&apos;re running and when. Add one and this card shows your next dose, with the site to use.
              </Text>
              <View ref={stacksWrapRef} onLayout={measureTargets} collapsable={false} style={{ marginTop: 14 }}>
                <Pressable
                  onPress={goStacks}
                  style={{ height: 50, borderRadius: 14, backgroundColor: colors.em, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 16, fontWeight: '900', fontFamily: fonts.black, color: '#000' }}>Add a stack</Text>
                </Pressable>
              </View>
              <View ref={logdoseWrapRef} onLayout={measureTargets} collapsable={false} style={{ marginTop: 8 }}>
                <Pressable onPress={() => openLog(null)} style={{ height: 40, alignItems: 'center', justifyContent: 'center' }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 13, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>Log a dose</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <NextDoseCard
              next={next}
              upcoming={upcoming}
              doneToday={scheduled.length > 0}
              onLog={(p) => openLog(p)}
              logRef={logdoseWrapRef}
              onLayout={measureTargets}
              onStacks={goStacks}
              stacksRef={stacksWrapRef}
            />
          )}
        </Animated.View>
        )}

        <Animated.View entering={FadeInDown.duration(360).delay(MOTION.stagger * 2)} onLayout={keepY('food')}>
          <PlateSummary />
          <PulseRing pulse={pulse?.key === 'food' ? pulse.n : 0} />
        </Animated.View>
        <Animated.View entering={FadeInDown.duration(360).delay(MOTION.stagger * 3)} onLayout={keepY('water')}>
          <WaterTide />
          <PulseRing pulse={pulse?.key === 'water' ? pulse.n : 0} />
        </Animated.View>
        {/* Lifting, one tap from Home (quick-log lab, 11-03): replaces the This week organizer.
            Shown to anyone who lifts or came for lifting. */}
        {(liftSessions.length > 0 || profile.focus.includes('lift') || inFirstWeek) && (
          <Animated.View entering={FadeInDown.duration(360).delay(MOTION.stagger * 4)} onLayout={keepY('lift')}>
            <NextLiftCard />
            <PulseRing pulse={pulse?.key === 'lift' ? pulse.n : 0} />
          </Animated.View>
        )}
      </ScrollView>

      {bpOpen && (
        <BPSheet
          onClose={() => setBpOpen(false)}
          onSaved={(sys, dia) => celebrate({ level: 'shutter', title: 'Blood pressure saved', body: `${sys}/${dia}` })}
        />
      )}
      {feelFor && (
        <FeelSheet
          compound={feelFor}
          onClose={() => setFeelFor(null)}
          onSaved={(names) => names.length && celebrate({ level: 'shutter', title: 'Saved to Symptoms', body: names.join(' · ') })}
        />
      )}

      {showStreakDetail && (
        <StreakDetailModal
          count={streak}
          longest={streak}
          detail={streakDetail}
          onClose={() => setShowStreakDetail(false)}
        />
      )}

      {showLog && (
        <LogModal
          prefill={logPrefill}
          customCompounds={customCompounds}
          protocols={protocols}
          onClose={() => {
            setShowLog(false);
            setLogPrefill(null);
          }}
          onSave={handleDoseSaved}
        />
      )}
    </SafeAreaView>
  );
}
