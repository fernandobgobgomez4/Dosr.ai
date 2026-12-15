// First week, then the habit: days 1-7 are carried by Next up (FirstWeekGuide, his 11-28
// brief), so this card renders nothing then. Days 8-66 (habit layer, lib/habit.ts): "Building
// the habit", one idea a week, then retires. Sundays belong to the week recap.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { Bounce } from '../Bounce';
import { HabitDial } from '../habit/HabitDial';
import { HabitFlame } from '../habit/HabitFlame';
import { EMBER, INKS } from '../StreakFlame';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useLiftSessions, useFoodLogs, useDoses, useBodyLogs } from '../../lib/AppDataContext';
import { useCheckIns } from '../../lib/progress/checkins';
import { useProfile } from '../../lib/profile';
import { useWater } from '../../lib/water';
import { usePersistentState } from '../../lib/storage';
import { scopedKey, useLocalUserId } from '../../lib/localUserId';
import { weekDay } from '../../lib/firstWeek';
import { GUIDE_LAST_DAY, HABIT_MARKS, HABIT_WEEKS, dialIntensity, guideDay, habitWeek } from '../../lib/habit';
import { useStreak } from '../../lib/useStreak';
import { useLessonReadDates } from '../../lib/learn/progress';
import { trackHabit } from '../../lib/habitEvents';
import { STREAK_TIERS, streakTier } from '../../lib/streak';
import { localDateStr } from '../../lib/dates';
import { useReminderSetting } from '../../lib/reminderSettings';
import { photoAddedDay } from '../../lib/lifts';
import { useOnAccent } from '../nutrition/kit';

export function FirstWeekCard({ onLog }: { onLog: () => void }) {
  const [profile] = useProfile();
  // Days 1-7 live inside Next up now (components/home/FirstWeekGuide): one card, not two.
  if (weekDay(profile.openedAt)) return null;
  const week = habitWeek(guideDay(profile.openedAt));
  // Sundays are the week recap's (WeekRecapCard): never two weekly cards on Home.
  if (!week || !profile.openedAt || new Date().getDay() === 0) return null;
  return <HabitWeekCard week={week} openedAt={profile.openedAt} onLog={onLog} />;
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
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  const router = useRouter();
  const { doses, siteLogs } = useDoses();
  const { weights, symptomEntries, progressPhotos } = useBodyLogs();
  const { checkins } = useCheckIns();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const water = useWater();
  const { streak } = useStreak();
  const { userId } = useLocalUserId();
  const [hidden, setHidden] = usePersistentState<boolean>(scopedKey('habitCardHidden', userId), false);
  const [sealedFor, setSealedFor, sealHydrated] = usePersistentState<string | null>(scopedKey('habitSealedFor', userId), null);
  const [anchor] = useReminderSetting('reminderAnchor', userId);
  const today = localDateStr();
  const since = localDateStr(new Date(openedAt));
  const lessonDays = useLessonReadDates(); // a finished lesson seals the day too (F1, 12-05)

  // Every day with any log since onboarding: habit days. Today in it = sealed.
  const { habitDays, loggedToday } = useMemo(() => {
    const set = new Set<string>([
      ...(doses || []).map((d) => d.date),
      ...(nutritionLogs || []).map((l) => l.date),
      ...(liftSessions || []).map((l) => l.date.slice(0, 10)),
      ...(weights || []).map((l) => l.date.slice(0, 10)),
      ...(symptomEntries || []).map((l) => l.date.slice(0, 10)),
      ...(siteLogs || []).map((l) => l.date.slice(0, 10)),
      ...(progressPhotos || []).map(photoAddedDay), // photos (the day added, C25) and check-ins seal a day too
      ...(checkins || []).map((c) => c.date.slice(0, 10)),
      ...Object.entries(water.history).filter(([, oz]) => oz > 0).map(([d]) => d),
      ...(water.totalOz > 0 ? [today] : []),
      ...lessonDays,
    ]);
    const days = [...set].filter((d) => d >= since && d <= today);
    return { habitDays: Math.min(GUIDE_LAST_DAY, days.length), loggedToday: set.has(today) };
  }, [doses, nutritionLogs, liftSessions, weights, symptomEntries, siteLogs, progressPhotos, checkins, water.history, water.totalOz, lessonDays, today, since]);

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
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.logBtnT, { color: onAccent }]}>Log it</Text>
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

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.lg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hide: { fontSize: SIZE.xs, fontFamily: fonts.bold, letterSpacing: 0.6, textTransform: 'uppercase' },
  bar: { height: 4, borderRadius: 2, marginTop: SPACE.sm, overflow: 'hidden' },
  stepTitle: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  go: { fontSize: SIZE.sm, fontFamily: fonts.extrabold },
  sleepy: { position: 'absolute', right: 14, top: -34, width: 54, height: 54 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginTop: SPACE.md },
  heroT: { fontSize: SIZE.lg, lineHeight: 21, fontFamily: fonts.extrabold, letterSpacing: -0.4 },
  logBtn: { height: 34, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  logBtnT: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  ladderRow: { flexDirection: 'row', justifyContent: 'space-between' },
  mono: { fontSize: SIZE.xs, fontFamily: fonts.mono },
  pips: { flexDirection: 'row', gap: SPACE.xs, marginTop: SPACE.sm },
  pip: { flex: 1, height: 8, borderRadius: 3, borderWidth: 1 },
  dialRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.lg, marginTop: SPACE.md, paddingTop: SPACE.md, borderTopWidth: 1 },
  dialT: { fontSize: SIZE.md, lineHeight: 19, fontFamily: fonts.extrabold, letterSpacing: -0.3, marginTop: SPACE.xs },
  // Bleeds to the card's edges: the negative margins cancel the card's padding (SPACE.lg).
  idea: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginTop: SPACE.md, marginHorizontal: -SPACE.lg, marginBottom: -SPACE.lg, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md, borderTopWidth: 1 },
});
