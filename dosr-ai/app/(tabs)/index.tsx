// Home tab — the daily dashboard. Rebuilt fresh from the web build's Home
// (App.jsx.txt:3948): reorderable sections (greeting / today / glance / log
// button) driven by homeSections, the streak flame, scheduled-dose list, and
// the dose-logging flow.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData } from '../../lib/AppDataContext';
import { getScheduledToday, STREAK_MILESTONES, type Dose } from '../../lib/streak';
import { siteLogIdForDose } from '../../lib/sites';
import { useStreak } from '../../lib/useStreak';
import { localDateStr, parseLocalDate } from '../../lib/dates';
import { haptic } from '../../lib/haptics';
import { fonts, TYPE } from '../../lib/theme';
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
import { Icon } from '../../components/Icon';
import { Mascot, useMascot } from '../../components/Mascot';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { StreakFlame, StreakDetailModal } from '../../components/StreakFlame';
import { LogModal, type LogModalPrefill } from '../../components/LogModal';
import { useCelebrate } from '../../components/Celebration';

// ISO-8601 week key — "YYYY-Www", used to dedupe distinct weeks tracked.
// The Date.UTC normalization below is the standard ISO-week idiom (it makes the
// week arithmetic DST-proof) — but it must be fed the date's LOCAL y/m/d, so the
// input is parsed with parseLocalDate, not `new Date(dateStr)` (which would read
// a stored 'YYYY-MM-DD' as UTC midnight and slide boundary doses a week over).
function isoWeekKey(dateStr: string): string | null {
  const d = parseLocalDate(dateStr);
  if (isNaN(d.getTime())) return null;
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const weekNum = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(weekNum).padStart(2, '0')}`;
}

const slotColor = (slot: string) =>
  slot === 'AM' ? '#fbbf24' : slot === 'PM' ? '#a78bfa' : slot === 'AM/PM' ? '#22d3ee' : '#71717a';

// ── Log-dose button — the primary CTA ────────────────────────────────────────
function LogDoseButton({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  const press = useSharedValue(0);
  // Accent glow that blooms when the button is pressed — the click feedback.
  // Peak matches the TabBar center-button halo (0.34) so the one glow trick
  // carries the same weight everywhere it appears.
  const glowStyle = useAnimatedStyle(() => ({
    opacity: 0.34 * press.value,
    transform: [{ scale: 1 + 0.06 * press.value }],
  }));

  return (
    <View>
      {/* Glow halo behind the button — extends past the edges, blooms on press. */}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            left: -10,
            right: -10,
            top: -6,
            bottom: -6,
            borderRadius: 26,
            backgroundColor: colors.em,
          },
          glowStyle,
        ]}
      />
      <Pressable
        onPressIn={() => {
          press.value = withTiming(1, { duration: 110, easing: Easing.out(Easing.quad) });
        }}
        onPressOut={() => {
          press.value = withTiming(0, { duration: 360, easing: Easing.out(Easing.quad) });
        }}
        onPress={() => {
          haptic('medium');
          onPress();
        }}
        style={{
          width: '100%',
          minHeight: 96,
          marginVertical: 4,
          backgroundColor: colors.em,
          borderRadius: 18,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
        }}
      >
        <Icon name="plus" size={26} color="#000" strokeWidth={2.8} />
        <Text style={{ fontSize: 18, fontWeight: '900', fontFamily: fonts.bold, color: '#000', letterSpacing: -0.36 }}>
          Log dose
        </Text>
      </Pressable>
    </View>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────────
export default function HomeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { doses, protocols, userName, nickname, username, customCompounds, homeSections, addDose, setSiteLogs } =
    useAppData();
  const celebrate = useCelebrate();
  const { reactMascot, say } = useMascot();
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

  const { streak, streakWith } = useStreak();

  const hour = new Date().getHours();
  const greeting =
    hour < 5 ? 'Late night'
    : hour < 12 ? 'Good morning'
    : hour < 17 ? 'Good afternoon'
    : hour < 22 ? 'Good evening'
    : 'Late night';

  const todayStr = localDateStr();
  const scheduled = useMemo(() => getScheduledToday(protocols), [protocols]);

  const loggedTodaySet = useMemo(
    () => new Set((doses || []).filter((d) => d.date === todayStr).map((d) => d.peptide)),
    [doses, todayStr],
  );
  const pendingScheduled = scheduled.filter((s) => !loggedTodaySet.has(s.compound));
  const completedScheduled = scheduled.filter((s) => loggedTodaySet.has(s.compound));

  // Cumulative counters for the greeting caption.
  const totalDosesLogged = (doses || []).length;
  const weeksTracked = useMemo(() => {
    const weeks = new Set<string>();
    for (const d of doses || []) {
      const k = isoWeekKey(d.date);
      if (k) weeks.add(k);
    }
    return weeks.size;
  }, [doses]);
  // A stack counts as a completed cycle once its planned end date has passed
  // AND at least one of its compounds was actually dosed.
  const cyclesCompleted = useMemo(() => {
    if (!protocols || protocols.length === 0) return 0;
    const todayMs = Date.now();
    let n = 0;
    for (const stack of protocols) {
      if (!stack.weeks || !stack.startDate) continue;
      const endMs = new Date(stack.startDate).getTime() + stack.weeks * 7 * 86400000;
      if (isNaN(endMs) || endMs > todayMs) continue;
      const compounds = new Set((stack.items || []).map((i) => i.compound));
      if ((doses || []).some((d) => compounds.has(d.peptide))) n++;
    }
    return n;
  }, [protocols, doses]);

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
  // re-open on re-mount (e.g. tab switch + back).
  const params = useLocalSearchParams<{ openLog?: string }>();
  useEffect(() => {
    if (params.openLog === '1' && !showLog) {
      openLog(null);
      router.setParams({ openLog: undefined });
    }
  }, [params.openLog, showLog, router]);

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

    // Keep the synced dose record clean (no site column), and if a site was
    // chosen, also record it on the Sites page so it shows as used + lands in
    // that site's history.
    const { siteId, ...doseRest } = dose;
    // Store the site on the dose (synced via migration 0014) so it shows in the
    // dose's own History row, and also log it to the Sites page below.
    // One id ties both records, so the Sites page can edit the dose with its entry.
    const doseId = Date.now();
    addDose({ ...doseRest, id: doseId, site: siteId });
    if (siteId) {
      setSiteLogs((prev) => [
        ...prev,
        {
          id: siteLogIdForDose(doseId),
          siteId,
          compound: doseRest.peptide,
          dose: `${doseRest.amount ?? ''}${doseRest.unit ?? ''}`.trim() || '—',
          // SiteLog.date is an INSTANT (full ISO timestamp) — that's what the
          // Sites screen writes and what daysSince() rotation math expects.
          // Writing the dose's bare 'YYYY-MM-DD' here made a site logged through
          // the dose flow read a day older ("Resting" instead of "Used today").
          date: new Date().toISOString(),
          route: doseRest.route ?? 'SubQ',
        },
      ]);
    }

    // Mascot reaction — milestone wins, else a cheer.
    if (isMilestone) {
      reactMascot('celebrating', 2500);
      say(`${newStreak}-day streak. That's real.`, {
        duration: 5500,
        pose: 'celebrating',
        urgent: true,
      });
    } else if (willCompleteDay) {
      reactMascot('cheering', 1500);
      say('Day complete. All scheduled doses logged.', {
        duration: 4500,
        pose: 'cheering',
        urgent: true,
      });
    } else if (willBeFirstToday) {
      reactMascot('cheering', 1500);
      say('First dose today — streak alive.', { duration: 4000, pose: 'happy', urgent: true });
    } else {
      reactMascot('cheering', 1500);
    }

    // Log confirmation. Milestones (day complete, then first dose of the day)
    // get Ring → Shutter; every other dose gets the Shutter. Either fires the
    // success haptic as the logo completes.
    const doseLine = [`${doseRest.amount ?? ''}${doseRest.unit ?? ''}`.trim(), doseRest.peptide]
      .filter(Boolean)
      .join(' · ');
    if (willCompleteDay) {
      celebrate({ level: 'ring', title: 'Day complete', body: 'All scheduled doses logged' });
    } else if (willBeFirstToday) {
      celebrate({ level: 'ring', title: 'First dose logged', body: doseLine || 'Streak alive for today' });
    } else {
      celebrate({ level: 'shutter', title: 'Dose logged', body: doseLine });
    }

    // Modal — streak milestones only.
    if (isMilestone) {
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

  const kicker = { ...TYPE.kicker, color: colors.mutedHi };

  // ── Section renderers ──────────────────────────────────────────────────────
  const renderGreeting = () => (
    <View key="greeting" style={{ paddingTop: 10, paddingBottom: 4 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <View style={{ flex: 1, minWidth: 0, alignItems: 'flex-start', gap: 5 }}>
          <Text style={{ ...TYPE.kicker, color: colors.mutedHi }}>{greeting}</Text>
          <Text
            style={{
              fontSize: 32,
              fontWeight: '800',
              color: colors.white,
              fontFamily: fonts.bold,
              lineHeight: 33.6,
              letterSpacing: -1.12,
            }}
          >
            {userName || nickname || username || 'Friend'}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
            {(
              [
                [totalDosesLogged, 'doses'],
                [weeksTracked, 'weeks'],
                [cyclesCompleted, 'cycles'],
              ] as [number, string][]
            ).map(([v, label], i) => (
              <View key={label} style={{ flexDirection: 'row', alignItems: 'center' }}>
                {i > 0 && (
                  <Text style={{ fontSize: 10.5, color: colors.muted, fontFamily: fonts.mono }}> · </Text>
                )}
                <AnimatedNumber
                  value={v}
                  style={{ fontSize: 10.5, color: colors.muted, fontFamily: fonts.mono, fontWeight: '500' }}
                />
                <Text style={{ fontSize: 10.5, color: colors.muted, fontFamily: fonts.mono, fontWeight: '500' }}>
                  {' '}
                  {label}
                </Text>
              </View>
            ))}
          </View>
        </View>
        <View ref={streakWrapRef} onLayout={measureTargets} collapsable={false}>
          <StreakFlame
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
    </View>
  );

  const renderToday = () => (
    <View key="today">
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 9,
        }}
      >
        <Text style={kicker}>Today</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {scheduled.length > 0 && (
            <View style={{ flexDirection: 'row' }}>
              <AnimatedNumber
                value={completedScheduled.length}
                style={{ fontSize: 10.5, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500' }}
              />
              <Text style={{ fontSize: 10.5, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500' }}>
                /
              </Text>
              <AnimatedNumber
                value={scheduled.length}
                style={{ fontSize: 10.5, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500' }}
              />
              <Text style={{ fontSize: 10.5, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500' }}>
                {' '}
                done
              </Text>
            </View>
          )}
          <View ref={stacksWrapRef} onLayout={measureTargets} collapsable={false}>
            <Pressable
              onPress={() => {
                haptic('light');
                router.push('/more/stacks' as never);
                // Step 9's gate. Hard no-op while the tour is inactive.
                emitTourEvent('nav:arrived', { pathname: '/more/stacks' });
              }}
              hitSlop={6}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 9, minHeight: 40 }}
            >
              <Text
                style={{
                  fontSize: 10.5,
                  color: colors.em,
                  fontWeight: '700',
                  fontFamily: fonts.bold,
                  letterSpacing: 0.63,
                  textTransform: 'uppercase',
                }}
              >
                Stacks
              </Text>
              <Icon name="chevR" size={11} color={colors.em} />
            </Pressable>
          </View>
        </View>
      </View>

      {scheduled.length === 0 ? (
        <View
          style={{
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderStyle: 'dashed',
            borderRadius: 14,
            paddingTop: 20,
            paddingHorizontal: 16,
            paddingBottom: 24,
            alignItems: 'center',
          }}
        >
          {/* Hidden while the tour runs — the caption card's jar is the one
              mascot on screen (TOUR_SPEC_V2 §2.1). */}
          {!tutorialActive && (
            <View style={{ marginBottom: 10 }}>
              <Mascot pose="idle" size={84} />
            </View>
          )}
          <Text
            style={{
              fontSize: 13,
              color: colors.text,
              fontWeight: '700',
              fontFamily: fonts.bold,
              letterSpacing: -0.13,
              textAlign: 'center',
            }}
          >
            {!protocols || protocols.length === 0
              ? "I'll help you build your first stack."
              : 'Looks like a rest day.'}
          </Text>
          <Text
            style={{
              fontSize: 11.5,
              color: colors.mutedHi,
              marginTop: 3,
              fontFamily: fonts.regular,
              lineHeight: 17.25,
              textAlign: 'center',
            }}
          >
            {!protocols || protocols.length === 0
              ? "Tap below to start — I'll keep today's doses here once you do."
              : "I'll be here tomorrow when something's on the calendar."}
          </Text>
        </View>
      ) : (
        <View style={{ gap: 6 }}>
          {pendingScheduled.map((s, i) => (
            <Animated.View
              key={s.compound}
              entering={FadeIn.duration(MOTION.duration.base).delay(i * MOTION.stagger)}
              style={{
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 11,
                paddingVertical: 11,
                paddingHorizontal: 12,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  style={{
                    fontSize: 13,
                    color: colors.white,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    letterSpacing: -0.13,
                  }}
                >
                  {s.compound}
                </Text>
                <Text
                  style={{
                    fontSize: 10.5,
                    color: colors.mutedHi,
                    fontFamily: fonts.mono,
                    marginTop: 1,
                    fontWeight: '500',
                  }}
                >
                  {s.dose} · {s.stackName}
                </Text>
              </View>
              {!!s.slot && s.slot !== 'anytime' && (
                <View
                  style={{
                    backgroundColor: `${slotColor(s.slot)}1a`,
                    borderWidth: 1,
                    borderColor: `${slotColor(s.slot)}33`,
                    paddingVertical: 2.5,
                    paddingHorizontal: 7,
                    borderRadius: 5,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 9,
                      color: slotColor(s.slot),
                      fontWeight: '700',
                      fontFamily: fonts.bold,
                      letterSpacing: 0.54,
                      textTransform: 'uppercase',
                    }}
                  >
                    {s.slot}
                  </Text>
                </View>
              )}
              <Pressable
                onPress={() => {
                  haptic('light');
                  openLog({ compound: s.compound, dose: s.dose });
                }}
                hitSlop={6}
                style={{
                  backgroundColor: colors.emDim,
                  borderWidth: 1,
                  borderColor: colors.emLine,
                  borderRadius: 8,
                  paddingVertical: 9,
                  paddingHorizontal: 14,
                  minHeight: 40,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontSize: 11, fontWeight: '800', fontFamily: fonts.bold, color: colors.em }}>
                  Log
                </Text>
              </Pressable>
            </Animated.View>
          ))}
          {completedScheduled.map((s, i) => (
            <Animated.View
              key={s.compound}
              entering={FadeIn.duration(MOTION.duration.base).delay(
                (Math.min(pendingScheduled.length, MOTION.staggerCap) + i) * MOTION.stagger,
              )}
              style={{
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 11,
                paddingVertical: 10,
                paddingHorizontal: 12,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                opacity: 0.55,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                {/* Same type as pending rows — the strikethrough + dimmed
                    opacity already say "done"; weakening the weight too made
                    the row read as broken rather than completed. */}
                <Text
                  style={{
                    fontSize: 13,
                    color: colors.text,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    letterSpacing: -0.13,
                    textDecorationLine: 'line-through',
                  }}
                >
                  {s.compound}
                </Text>
                <Text
                  style={{
                    fontSize: 10,
                    color: colors.mutedHi,
                    fontFamily: fonts.mono,
                    marginTop: 1,
                    fontWeight: '500',
                  }}
                >
                  Logged
                </Text>
              </View>
            </Animated.View>
          ))}
        </View>
      )}
    </View>
  );

  const renderGlance = () => (
    <View
      key="glance"
      style={{
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 11,
        paddingVertical: 11,
        paddingHorizontal: 12,
      }}
    >
      <Text style={{ ...TYPE.kicker, color: colors.mutedHi }}>Pending</Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 5 }}>
        <AnimatedNumber
          value={pendingScheduled.length}
          style={{
            fontSize: 24,
            color: pendingScheduled.length > 0 ? colors.white : colors.em,
            fontWeight: '800',
            fontFamily: fonts.bold,
            letterSpacing: -0.72,
          }}
        />
        <Text style={{ fontSize: 11, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
          {pendingScheduled.length === 1 ? 'dose' : 'doses'}
        </Text>
      </View>
      <Text
        style={{
          fontSize: 10,
          color: pendingScheduled.length > 0 ? colors.mutedHi : colors.em,
          marginTop: 3,
          fontFamily: fonts.regular,
          fontWeight: '500',
        }}
      >
        {pendingScheduled.length === 0 ? 'All done for today' : 'remaining today'}
      </Text>
    </View>
  );

  const renderSection = (id: string) => {
    if (id === 'greeting') return renderGreeting();
    if (id === 'today') return renderToday();
    if (id === 'glance') return renderGlance();
    if (id === 'logbutton')
      return (
        <View key="logbutton" ref={logdoseWrapRef} onLayout={measureTargets} collapsable={false}>
          <LogDoseButton onPress={() => openLog(null)} />
        </View>
      );
    return null;
  };

  const orderedSections = (homeSections && homeSections.length > 0 ? homeSections : [])
    .filter((s) => s.visible !== false)
    .map((s) => s.id);

  // A hidden/removed section takes its target with it — unregister so the
  // tour's 2s fallback degrades that step instead of haloing a stale rect.
  // (Answers the spec's open item: 'today' CAN be hidden, and the Stacks
  // link lives inside it, as do 'greeting'/streak and 'logbutton'/Log Dose.)
  const sectionsKey = orderedSections.join(',');
  useEffect(() => {
    if (!orderedSections.includes('greeting')) registerTourTarget('home:streak', null);
    if (!orderedSections.includes('logbutton')) registerTourTarget('home:logdose', null);
    if (!orderedSections.includes('today')) registerTourTarget('home:stacks', null);
    measureTargets();
    // orderedSections is fully represented by sectionsKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionsKey, measureTargets]);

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
        {/* Brand mark — always at top, not part of the reorderable sections */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 2, marginBottom: -6 }}>
          <DosrLogo size={26} />
          <DosrWordmark size={14} />
        </View>

        {/* Unconfirmed-email nudge — renders only while signed in with an
            unverified email; auto-clears once verified. */}
        <VerifyEmailBanner />

        {orderedSections.map((id, i) => (
          <Animated.View key={id} entering={FadeInDown.duration(360).delay(i * MOTION.stagger)}>
            {renderSection(id)}
          </Animated.View>
        ))}
      </ScrollView>

      {showStreakDetail && (
        <StreakDetailModal
          count={streak}
          longest={streak}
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
