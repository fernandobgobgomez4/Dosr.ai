// The first week's pieces inside Next up (his 11-28 brief: Next up and First Week merged for
// days 1-7, lab To8kv2LXAML2kUFnW1gkEh). The week bar, the day's lesson (days 2-6) and the
// day-7 recap. Next up carries them; the old separate First Week card is gone for week 1.
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { familyOf } from '../../lib/learn/families';
import { haptic } from '../../lib/haptics';
import { useLiftSessions, useFoodLogs, useDoses } from '../../lib/AppDataContext';
import { useWater } from '../../lib/water';
import { BUNDLED_LESSONS } from '../../lib/learn/content';

/** Seven segments, one per day of the first week; today and the days before it are filled. */
export function WeekBar({ day, color }: { day: number; color?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.week} accessible accessibilityLabel={`Day ${day} of 7`}>
      {[1, 2, 3, 4, 5, 6, 7].map((d) => (
        <View key={d} style={[styles.seg, { backgroundColor: d <= day ? color ?? colors.em : colors.border }]} />
      ))}
    </View>
  );
}

/** The day's lesson as a row inside Next up (days 2-6). */
export function GuideLesson({ id }: { id: string }) {
  const { colors } = useTheme();
  const router = useRouter();
  const lesson = BUNDLED_LESSONS.find((l) => l.id === id);
  if (!lesson) return null;
  return (
    <Pressable
      onPress={() => {
        haptic('light');
        router.push({ pathname: '/learn/[id]', params: { id: lesson.id } });
      }}
      style={[styles.lesson, { borderColor: colors.borderHi }]}
      accessibilityRole="button"
      accessibilityLabel={`Open today's lesson, ${lesson.title}`}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.rowTitle, { color: colors.ink }]} numberOfLines={2}>{lesson.title}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.rowSub, { color: colors.mutedHi }]}>Today&apos;s lesson · {lesson.minutes} min</Text>
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.go, { color: partColors()[familyOf(lesson)] }]}>Open ›</Text>
    </Pressable>
  );
}

/** Day 7: what they logged since onboarding, inside Next up. */
export function GuideRecap({ start }: { start: string }) {
  const { colors } = useTheme();
  const { doses } = useDoses();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const water = useWater();
  const cells = useMemo(() => {
    const days = (xs: { date: string }[]) => new Set(xs.filter((x) => x.date >= start).map((x) => x.date)).size;
    const waterDays =
      Object.entries(water.history).filter(([d, oz]) => d >= start && oz >= water.goalOz).length + (water.totalOz >= water.goalOz ? 1 : 0);
    return [
      { n: (doses || []).filter((d) => d.date >= start).length, l: 'doses' },
      { n: days(nutritionLogs || []), l: 'days eaten' },
      { n: (liftSessions || []).filter((s) => s.date >= start).length, l: 'lifts' },
      { n: waterDays, l: 'water goals' },
    ];
  }, [start, doses, nutritionLogs, liftSessions, water.history, water.goalOz, water.totalOz]);
  return (
    <View style={[styles.recapBox, { borderTopColor: colors.border }]}>
      <View style={styles.recap}>
        {cells.map((r) => (
          <View key={r.l} style={styles.recapCell}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.recapN, { color: colors.ink }]}>{r.n}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.rowSub, { color: colors.mutedHi }]}>{r.l}</Text>
          </View>
        ))}
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.rowSub, { color: colors.mutedHi, marginTop: SPACE.md }]}>
        That&apos;s a real week. The guide steps back after today.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Bar geometry (under 6, own geometry): seven thin segments.
  week: { flexDirection: 'row', gap: SPACE.xs, marginTop: SPACE.md },
  seg: { flex: 1, height: 4, borderRadius: 2 },
  lesson: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginTop: SPACE.md, padding: SPACE.md, borderRadius: RADIUS.md, borderWidth: 1, borderStyle: 'dashed' },
  rowTitle: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  rowSub: { fontSize: SIZE.xs, fontFamily: fonts.mono, marginTop: 2 },
  go: { fontSize: SIZE.sm, fontFamily: fonts.extrabold },
  recapBox: { marginTop: SPACE.md, paddingTop: SPACE.md, borderTopWidth: 1 },
  recap: { flexDirection: 'row' },
  recapCell: { flex: 1, alignItems: 'center' },
  recapN: { fontSize: SIZE.xl, fontFamily: fonts.mono, fontWeight: '800' },
});
