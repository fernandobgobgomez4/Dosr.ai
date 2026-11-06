// First week — Home's guide card for a brand-new user's first 7 days (queue
// #41; rules in lib/firstWeek.ts). Day 1 is a short checklist: the step for
// what they came for is live, the rest show crossed out but still work. "Show"
// asks Home to scroll to the real card and pulse it while the panda (in his
// corner) says one line. Days 2-6 offer one lesson; Day 7 is a recap.
import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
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

export function FirstWeekCard({ onShow }: { onShow: (key: StepKey) => void }) {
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

  if (!day || hidden) return null;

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
        <Pressable onPress={() => setHidden(true)} hitSlop={8} accessibilityLabel="Hide the first week guide">
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.hide, { color: colors.mutedHi }]}>Hide</Text>
        </Pressable>
      </View>

      {day === 1 ? (
        <>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.title, { color: colors.white }]}>{primaryDone ? 'Day 1 done' : 'Start with this'}</Text>
          <View style={[styles.bar, { backgroundColor: colors.border }]}>
            <View style={{ width: `${(doneCount / steps.length) * 100}%`, height: '100%', backgroundColor: colors.em }} />
          </View>
          <View style={{ marginTop: 6 }}>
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
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.stepSub, { color: colors.mutedHi, marginTop: 10 }]}>That&apos;s a real week. The guide steps back after today.</Text>
        </>
      ) : (
        <>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.title, { color: colors.white }]}>One short lesson today</Text>
          {lesson && (
            <Pressable
              onPress={() => {
                haptic('light');
                router.push({ pathname: '/learn/[id]', params: { id: lesson.id } } as never);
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
  card: { borderWidth: 1, borderRadius: 16, padding: 14 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hide: { fontSize: 10.5, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.6, textTransform: 'uppercase' },
  title: { fontSize: 19, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: -0.5, marginTop: 6 },
  bar: { height: 4, borderRadius: 2, marginTop: 8, overflow: 'hidden' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  check: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  stepTitle: { fontSize: 13.5, fontWeight: '700', fontFamily: fonts.bold },
  stepSub: { fontSize: 11, fontFamily: fonts.mono, marginTop: 2 },
  go: { fontSize: 12, fontWeight: '800', fontFamily: fonts.extrabold },
  lesson: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed' },
  recap: { flexDirection: 'row', marginTop: 10 },
  recapCell: { flex: 1, alignItems: 'center' },
  recapN: { fontSize: 22, fontWeight: '800', fontFamily: fonts.mono },
  recapL: { fontSize: 10, fontFamily: fonts.mono, marginTop: 2 },
  days: { flexDirection: 'row', gap: 4, marginTop: 10 },
  dayDot: { flex: 1, alignItems: 'center', paddingVertical: 4, borderRadius: 6, borderWidth: 1 },
  dayText: { fontSize: 9.5, fontWeight: '700', fontFamily: fonts.mono },
});
