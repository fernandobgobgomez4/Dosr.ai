// First week — Home's guide card for a brand-new user's first 7 days (queue
// #41; rules in lib/firstWeek.ts). Day 1 is a short checklist: the step for
// what they came for is live, the rest show crossed out but still work. "Show"
// asks Home to scroll to the real card and pulse it while the panda (in his
// corner) says one line. Days 2-6 offer one lesson; Day 7 is a recap.
// Days 8-66 (habit layer, lib/habit.ts): the same card carries on as "Building
// the habit", one idea a week, then retires. Sundays belong to the week recap.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { Bounce } from '../Bounce';
import { HabitDial } from '../habit/HabitDial';
import { HabitFlame } from '../habit/HabitFlame';
import { EMBER, INKS } from '../StreakFlame';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useAppData } from '../../lib/AppDataContext';
import { useProfile } from '../../lib/profile';
import { useWater } from '../../lib/water';
import { usePersistentState } from '../../lib/storage';
import { scopedKey, useLocalUserId } from '../../lib/localUserId';
import { useMascot } from '../Mascot';
import { BUNDLED_LESSONS } from '../../lib/learn/content';
import { firstWeekSteps, lessonFor, weekDay, weekStart, type StepKey } from '../../lib/firstWeek';
import { useReviewPrompt } from '../../lib/reviewPrompt';
import { GUIDE_LAST_DAY, HABIT_MARKS, HABIT_WEEKS, dialIntensity, guideDay, habitWeek } from '../../lib/habit';
import { useStreak } from '../../lib/useStreak';
import { trackHabit } from '../../lib/habitEvents';
import { STREAK_TIERS, streakTier } from '../../lib/streak';
import { localDateStr } from '../../lib/dates';
import { useReminderSetting } from '../../lib/reminderSettings';

export function FirstWeekCard({ onShow, onLog }: { onShow: (key: StepKey) => void; onLog: () => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { say } = useMascot();
  const [profile] = useProfile();
  const { doses, nutritionLogs, liftSessions, protocols } = useAppData();
  const water = useWater();
  const { userId } = useLocalUserId();
  const [hidden, setHidden] = usePersistentState<boolean>(scopedKey('firstWeekHidden', userId), false);

  const day = weekDay(profile.openedAt);
  const start = profile.openedAt ? weekStart(profile.openedAt) : '';
  const done = useMemo(
    () => ({
      dose: (doses || []).some((d) => d.date >= start),
      food: (nutritionLogs || []).some((l) => l.date >= start),
      lift: (liftSessions || []).some((s) => s.date >= start),
      water: water.totalOz > 0 || Object.entries(water.history).some(([d, oz]) => d >= start && oz > 0),
    }),
    [doses, nutritionLogs, liftSessions, water.totalOz, water.history, start],
  );
  const hasStack = (protocols || []).length > 0;
  const steps = useMemo(() => firstWeekSteps(profile.focus, done, hasStack), [profile.focus, done, hasStack]);

  // Day 7: the recap of the week (a hook, so above the early return).
  const recap = useRecap(day === 7, start);

  // Every main step of the first week done: a happy moment to ask for a rating
  // (the prompt's own gates hold it until the account is 3 days old).
  const askReview = useReviewPrompt();
  const primaryAllDone = steps.filter((s) => s.primary).every((s) => s.done);
  useEffect(() => {
    if (day && primaryAllDone) void askReview('first-week');
  }, [day, primaryAllDone, askReview]);

  if (!day) {
    const week = habitWeek(guideDay(profile.openedAt));
    // Sundays are the week recap's (WeekRecapCard): never two weekly cards on Home.
    if (!week || !profile.openedAt || new Date().getDay() === 0) return null;
    return <HabitWeekCard week={week} openedAt={profile.openedAt} onLog={onLog} />;
  }
  if (hidden) return null;

  const show = (key: StepKey, line: string) => {
    haptic('light');
    onShow(key);
    say(line, { urgent: true, pose: 'explaining', duration: 4500 });
  };
  const doneCount = steps.filter((s) => s.done).length;
  const primaryDone = steps.filter((s) => s.primary).every((s) => s.done);
  const lessonId = lessonFor(day, profile.focus);
  const lesson = lessonId ? BUNDLED_LESSONS.find((l) => l.id === lessonId) : undefined;


  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.emLine }]}>
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.em }]}>Your first week · Day {day} of 7</Text>
        <Pressable onPress={() => setHidden(true)} hitSlop={8} accessibilityLabel="Hide the first-week guide">
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.hide, { color: colors.mutedHi }]}>Hide</Text>
        </Pressable>
      </View>

      {day === 1 ? (
        <>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.title, { color: colors.white }]}>{primaryDone ? 'Day 1 done' : 'Start with this'}</Text>
          <View style={[styles.bar, { backgroundColor: colors.border }]}>
            <View style={{ width: `${(doneCount / steps.length) * 100}%`, height: '100%', backgroundColor: colors.em }} />
          </View>
          <View style={{ marginTop: SPACE.sm }}>
            {steps.map((s, i) => {
              // Not what they came for and not done yet: crossed out, but it still works.
              const crossed = !s.primary && !s.done;
              return (
                <Pressable
                  key={s.key}
                  onPress={() => show(s.key, s.say)}
                  accessibilityRole="button"
                  accessibilityLabel={`${s.title}${s.done ? ', done' : ''}`}
                  style={[styles.step, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
                >
                  <View style={[styles.check, s.done ? { backgroundColor: colors.em, borderColor: colors.em } : { borderColor: colors.borderHi }]}>
                    {s.done && <Icon name="check" size={12} color="#000" strokeWidth={3} />}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      style={[
                        styles.stepTitle,
                        { color: s.done || crossed ? colors.mutedHi : colors.white },
                        (s.done || crossed) && { textDecorationLine: 'line-through' },
                      ]}
                      numberOfLines={1}
                    >
                      {s.title}
                    </Text>
                    {!crossed && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.stepSub, { color: colors.mutedHi }]}>{s.sub}</Text>}
                  </View>
                  {!s.done && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.go, { color: crossed ? colors.mutedHi : colors.em }]}>{crossed ? '?' : 'Show ›'}</Text>}
                </Pressable>
              );
            })}
          </View>
        </>
      ) : day === 7 ? (
        <>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.title, { color: colors.white }]}>Your first week</Text>
          <View style={styles.recap}>
            {recap.map((r) => (
              <View key={r.l} style={styles.recapCell}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.recapN, { color: colors.white }]}>{r.n}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.recapL, { color: colors.mutedHi }]}>{r.l}</Text>
              </View>
            ))}
          </View>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.stepSub, { color: colors.mutedHi, marginTop: SPACE.md }]}>That&apos;s a real week. The guide steps back after today.</Text>
        </>
      ) : (
        <>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.title, { color: colors.white }]}>One short lesson today</Text>
          {lesson && (
            <Pressable
              onPress={() => {
                haptic('light');
                router.push({ pathname: '/learn/[id]', params: { id: lesson.id } });
              }}
              style={[styles.lesson, { borderColor: colors.borderHi }]}
              accessibilityRole="button"
              accessibilityLabel={`Open the lesson ${lesson.title}`}
            >
              <View style={{ flex: 1 }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.stepTitle, { color: colors.white }]}>{lesson.title}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.stepSub, { color: colors.mutedHi }]}>{lesson.minutes} min</Text>
              </View>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.go, { color: colors.em }]}>Open ›</Text>
            </Pressable>
          )}
        </>
      )}

      <View style={styles.days}>
        {[1, 2, 3, 4, 5, 6, 7].map((d) => (
          <View
            key={d}
            style={[
              styles.dayDot,
              d < day ? { backgroundColor: colors.emDim, borderColor: colors.emLine } : d === day ? { borderColor: colors.em } : { borderColor: colors.border },
            ]}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.dayText, { color: d <= day ? colors.em : colors.mutedHi }]}>D{d}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * Weeks 2-9 (lab: DOSR-AI habit builder lab v3). Two numbers: the streak, which
 * can be lost (flame + how far to the next tier), and habit days, which can't
 * (the dial: every logged day adds a mark, a missed day never takes one off).
 * The first log of the day "seals" it: the flame leaps, the needle steps on.
 * After 8 PM with nothing logged, only this card shows it: the fire burns low,
 * today's mark blinks and the panda dozes. It rewards tracking, never a dose:
 * any log seals the day.
 */
function HabitWeekCard({ week, openedAt, onLog }: { week: number; openedAt: string; onLog: () => void }) {
  const { colors, themeKey } = useTheme();
  const router = useRouter();
  const { doses, nutritionLogs, liftSessions, weights, symptomEntries, siteLogs } = useAppData();
  const water = useWater();
  const { streak } = useStreak();
  const { userId } = useLocalUserId();
  const [hidden, setHidden] = usePersistentState<boolean>(scopedKey('habitCardHidden', userId), false);
  const [sealedFor, setSealedFor, sealHydrated] = usePersistentState<string | null>(scopedKey('habitSealedFor', userId), null);
  const [anchor] = useReminderSetting('reminderAnchor', userId);
  const today = localDateStr();
  const since = localDateStr(new Date(openedAt));

  // Every day with any log since onboarding: habit days. Today in it = sealed.
  const { habitDays, loggedToday } = useMemo(() => {
    const set = new Set<string>([
      ...(doses || []).map((d) => d.date),
      ...(nutritionLogs || []).map((l) => l.date),
      ...(liftSessions || []).map((l) => l.date.slice(0, 10)),
      ...(weights || []).map((l) => l.date.slice(0, 10)),
      ...(symptomEntries || []).map((l) => l.date.slice(0, 10)),
      ...(siteLogs || []).map((l) => l.date.slice(0, 10)),
      ...Object.entries(water.history).filter(([, oz]) => oz > 0).map(([d]) => d),
      ...(water.totalOz > 0 ? [today] : []),
    ]);
    const days = [...set].filter((d) => d >= since && d <= today);
    return { habitDays: Math.min(GUIDE_LAST_DAY, days.length), loggedToday: set.has(today) };
  }, [doses, nutritionLogs, liftSessions, weights, symptomEntries, siteLogs, water.history, water.totalOz, today, since]);

  // The seal: once per day, the first time the card sees today logged. Logged
  // while the card is up, it plays now; logged elsewhere (the notification's
  // Log it), it plays after the dial's rev the next time Home opens.
  const [seal, setSeal] = useState(0);
  const wasLogged = useRef(loggedToday);
  useEffect(() => {
    if (!sealHydrated || !loggedToday || sealedFor === today) {
      wasLogged.current = loggedToday;
      return;
    }
    const live = !wasLogged.current;
    wasLogged.current = true;
    const t = setTimeout(() => {
      setSeal((n) => n + 1);
      haptic('medium');
      setSealedFor(today);
      trackHabit('day_sealed', { streak, habit_days: habitDays, live });
    }, live ? 350 : 2600);
    return () => clearTimeout(t);
    // streak/habitDays are read at seal time, not triggers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedToday, sealHydrated, sealedFor, today, setSealedFor]);

  // Proof signals (lib/habitEvents.ts): the evening state was seen; 66 reached.
  const eveningNow = !loggedToday && new Date().getHours() >= 20;
  useEffect(() => {
    if (eveningNow && !hidden) trackHabit('evening_open', { streak, habit_days: habitDays });
    // Once per day is enforced in trackHabit; the counts are context, not triggers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eveningNow, hidden]);
  useEffect(() => {
    if (habitDays >= GUIDE_LAST_DAY) trackHabit('habit_day_66');
  }, [habitDays]);

  if (hidden) return null;
  const idea = HABIT_WEEKS[week];
  // Week 2's idea is the anchor: link to it only if they haven't picked one.
  const action = idea.action === 'anchor' && anchor ? undefined : idea.action;

  const now = new Date();
  const evening = !loggedToday && now.getHours() >= 20;
  const left = 24 * 60 - (now.getHours() * 60 + now.getMinutes());
  const leftLabel = `${Math.floor(left / 60)}h ${left % 60}m`;

  const tier = streakTier(streak);
  const inkSet = INKS[tier.min]?.[themeKey === 'light' ? 'light' : 'dark'];
  const ink = inkSet ? { line: inkSet.line, heart: inkSet.heart } : { line: colors.borderHi, heart: colors.mutedHi };
  const nextTier = tier.next != null ? STREAK_TIERS.find((t) => t.min === tier.next) : null;
  const span = nextTier ? nextTier.min - tier.min : 0;
  const into = streak - tier.min;
  const toGo = nextTier ? nextTier.min - streak : 0;
  const dayWord = (n: number) => `${n} day${n === 1 ? '' : 's'}`;

  const head = loggedToday
    ? { t: `Day ${streak} sealed.`, s: 'Done for today. See you tomorrow.' }
    : evening
      ? { t: 'Still open tonight.', s: streak > 0 ? `${leftLabel} left for your ${dayWord(streak)}.` : `${leftLabel} left to start a streak.` }
      : { t: "Today's open.", s: streak > 0 ? `Keep your ${dayWord(streak)} going.` : 'One log starts your streak.' };

  const nextMark = HABIT_MARKS.find((m) => m > habitDays);
  const dialLine =
    habitDays >= GUIDE_LAST_DAY ? 'Automatic.' : habitDays >= 44 ? 'Two-thirds of the way.' : habitDays >= 22 ? 'A third of the way to automatic.' : 'Building the base.';
  const k = dialIntensity(habitDays);

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: loggedToday ? colors.emLine : colors.border }]}>
      {evening && (
        <Image source={require('../../assets/mascot/peek-sleep.png')} style={styles.sleepy} resizeMode="contain" accessibilityIgnoresInvertColors />
      )}
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.mutedHi }]}>Building the habit · Week {week} of 9</Text>
        <Pressable onPress={() => setHidden(true)} hitSlop={8} accessibilityLabel="Hide the habit card">
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.hide, { color: colors.mutedHi }]}>Hide</Text>
        </Pressable>
      </View>

      <View style={styles.hero}>
        <HabitFlame outer={ink.line} heart={ink.heart} dim={evening} seal={seal} growMs={k.up} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.heroT, { color: colors.white }]}>{head.t}</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.body, { color: colors.mutedHi, marginTop: 2 }]}>{head.s}</Text>
        </View>
        {!loggedToday && (
          <Bounce
            onPress={() => {
              haptic('light');
              onLog();
            }}
            haptic={null}
            scaleTo={0.96}
            style={[styles.logBtn, { backgroundColor: colors.em }]}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={styles.logBtnT}>Log it</Text>
          </Bounce>
        )}
      </View>

      {nextTier ? (
        <View style={{ marginTop: SPACE.lg }}>
          <View style={styles.ladderRow}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.mono, { color: colors.white }]}>{tier.label}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.mono, { color: colors.mutedHi }]}>
              {nextTier.label} · {nextTier.min}
            </Text>
          </View>
          {span <= 16 ? (
            <View style={styles.pips}>
              {Array.from({ length: span }, (_, i) => ( // index key: static list (day pips)
                <View
                  key={i}
                  style={[
                    styles.pip,
                    i < into
                      ? { backgroundColor: ink.line, borderColor: ink.line }
                      : i === into && !loggedToday
                        ? { borderColor: evening ? EMBER : colors.borderHi, borderStyle: 'dashed', backgroundColor: colors.surface }
                        : { borderColor: colors.border, backgroundColor: colors.surface },
                  ]}
                />
              ))}
            </View>
          ) : (
            <View style={[styles.bar, { backgroundColor: colors.border, height: 8, borderRadius: 3 }]}>
              <View style={{ width: `${(into / span) * 100}%`, height: '100%', backgroundColor: ink.line }} />
            </View>
          )}
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.mono, { color: colors.mutedHi, marginTop: SPACE.sm }]}>
            <Text style={{ color: colors.white }}>{dayWord(toGo)}</Text> to {nextTier.label}
            {evening ? ', if today holds' : ''}
          </Text>
        </View>
      ) : (
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.mono, { color: colors.mutedHi, marginTop: SPACE.lg }]}>
          <Text style={{ color: colors.white }}>{tier.label}</Text> · the top tier. Keep it lit.
        </Text>
      )}

      <View style={[styles.dialRow, { borderTopColor: colors.border }]}>
        <HabitDial days={habitDays} evening={evening} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.mutedHi }]}>Habit days</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.dialT, { color: colors.white }]}>{dialLine}</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.caption, { color: colors.mutedHi, marginTop: SPACE.xs }]}>
            Every day you log adds a mark. Missed days never take one off.
          </Text>
          {nextMark && (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.mono, { color: colors.em, marginTop: SPACE.sm }]}>
              Next: day {nextMark}
            </Text>
          )}
        </View>
      </View>

      <Pressable
        onPress={
          action
            ? () => {
                haptic('light');
                router.push((action === 'anchor' ? '/more/settings' : '/progress') as never);
              }
            : undefined
        }
        disabled={!action}
        style={[styles.idea, { borderTopColor: colors.border }]}
        accessibilityRole={action ? 'button' : undefined}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.stepTitle, { color: colors.white }]}>
            <Text style={{ color: colors.em, fontFamily: fonts.mono, fontWeight: '500' }}>WK {week} </Text>
            {idea.title}
          </Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.caption, { color: colors.mutedHi, marginTop: 2 }]}>{idea.body}</Text>
        </View>
        {action && (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.go, { color: colors.em }]}>
            {action === 'anchor' ? 'Set it ›' : 'Open ›'}
          </Text>
        )}
      </Pressable>
    </View>
  );
}

/** Day 7 numbers: what they logged since onboarding. */
function useRecap(on: boolean, start: string) {
  const { doses, nutritionLogs, liftSessions } = useAppData();
  const water = useWater();
  return useMemo(() => {
    if (!on) return [];
    const days = (xs: { date: string }[]) => new Set(xs.filter((x) => x.date >= start).map((x) => x.date)).size;
    const waterDays = Object.entries(water.history).filter(([d, oz]) => d >= start && oz >= water.goalOz).length + (water.totalOz >= water.goalOz ? 1 : 0);
    return [
      { n: (doses || []).filter((d) => d.date >= start).length, l: 'doses' },
      { n: days(nutritionLogs || []), l: 'days eaten' },
      { n: (liftSessions || []).filter((s) => s.date >= start).length, l: 'lifts' },
      { n: waterDays, l: 'water goals' },
    ];
  }, [on, start, doses, nutritionLogs, liftSessions, water.history, water.goalOz, water.totalOz]);
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.lg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hide: { fontSize: SIZE.xs, fontFamily: fonts.bold, letterSpacing: 0.6, textTransform: 'uppercase' },
  title: { fontSize: SIZE.lg, fontFamily: fonts.extrabold, letterSpacing: -0.5, marginTop: SPACE.sm },
  bar: { height: 4, borderRadius: 2, marginTop: SPACE.sm, overflow: 'hidden' },
  step: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md },
  check: { width: 22, height: 22, borderRadius: RADIUS.pill, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  stepTitle: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  stepSub: { fontSize: SIZE.xs, fontFamily: fonts.mono, marginTop: 2 },
  go: { fontSize: SIZE.sm, fontFamily: fonts.extrabold },
  lesson: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginTop: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, borderWidth: 1, borderStyle: 'dashed' },
  recap: { flexDirection: 'row', marginTop: SPACE.md },
  recapCell: { flex: 1, alignItems: 'center' },
  recapN: { fontSize: SIZE.xl, fontWeight: '800', fontFamily: fonts.mono },
  recapL: { fontSize: SIZE.xs, fontFamily: fonts.mono, marginTop: 2 },
  days: { flexDirection: 'row', gap: SPACE.xs, marginTop: SPACE.md },
  dayDot: { flex: 1, alignItems: 'center', paddingVertical: SPACE.xs, borderRadius: RADIUS.sm, borderWidth: 1 },
  dayText: { fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.mono },
  sleepy: { position: 'absolute', right: 14, top: -34, width: 54, height: 54 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginTop: SPACE.md },
  heroT: { fontSize: SIZE.lg, lineHeight: 21, fontFamily: fonts.extrabold, letterSpacing: -0.4 },
  logBtn: { height: 34, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  logBtnT: { fontSize: SIZE.sm, fontFamily: fonts.bold, color: '#000' },
  ladderRow: { flexDirection: 'row', justifyContent: 'space-between' },
  mono: { fontSize: SIZE.xs, fontFamily: fonts.mono },
  pips: { flexDirection: 'row', gap: SPACE.xs, marginTop: SPACE.sm },
  pip: { flex: 1, height: 8, borderRadius: 3, borderWidth: 1 },
  dialRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.lg, marginTop: SPACE.md, paddingTop: SPACE.md, borderTopWidth: 1 },
  dialT: { fontSize: SIZE.md, lineHeight: 19, fontFamily: fonts.extrabold, letterSpacing: -0.3, marginTop: SPACE.xs },
  // Bleeds to the card's edges: the negative margins cancel the card's padding (SPACE.lg).
  idea: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginTop: SPACE.md, marginHorizontal: -SPACE.lg, marginBottom: -SPACE.lg, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md, borderTopWidth: 1 },
});
