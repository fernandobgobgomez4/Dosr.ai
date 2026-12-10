// Your week — Home's Sunday recap with a Share button (competitor research #4,
// 11-03). The research: people who have a real person in the loop log more, so
// make it one tap to send the week to a friend, partner, trainer or doctor.
// Text share for now (a real image card needs a native module: 1.0.6). Shows
// on Sundays, dismissible per week, never during the first week (its Day 7
// recap covers it).
import React, { useEffect, useMemo } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import { useReviewPrompt } from '../../lib/reviewPrompt';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useLiftSessions, useFoodLogs, useDoses, useGymSetup, usePrefs } from '../../lib/AppDataContext';
import { useWater } from '../../lib/water';
import { useProfile } from '../../lib/profile';
import { usePersistentState } from '../../lib/storage';
import { scopedKey, useLocalUserId } from '../../lib/localUserId';
import { localDateStr } from '../../lib/dates';
import { weekDay } from '../../lib/firstWeek';
import { recapText, weekRecap } from '../../lib/weekRecap';

export function WeekRecapCard({ streak }: { streak: number }) {
  const { colors } = useTheme();
  const { doses } = useDoses();
  const { customExercises } = useGymSetup();
  const { unitSystem } = usePrefs();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const water = useWater();
  const [profile] = useProfile();
  const { userId } = useLocalUserId();
  const today = localDateStr();
  const [dismissedFor, setDismissedFor] = usePersistentState<string | null>(scopedKey('weekRecapDismissed', userId), null);

  const recap = useMemo(
    () =>
      weekRecap({
        doses: doses || [],
        foodDates: (nutritionLogs || []).map((l) => l.date),
        liftSessions: liftSessions || [],
        customExercises,
        waterByDay: { ...water.history, [water.today]: water.totalOz },
        waterGoalOz: water.goalOz,
        streak,
        today,
      }),
    [doses, nutritionLogs, liftSessions, customExercises, water.history, water.today, water.totalOz, water.goalOz, streak, today],
  );

  const isSunday = new Date().getDay() === 0;
  const anything = recap.doses + recap.daysEaten + recap.lifts + recap.waterDays > 0;

  // A good week (5+ day streak going into Sunday's recap): a happy moment to ask for a rating.
  const askReview = useReviewPrompt();
  const goodWeek = isSunday && anything && recap.streak >= 5 && weekDay(profile.openedAt) == null;
  useEffect(() => {
    if (goodWeek) void askReview('good-week', 2500);
  }, [goodWeek, askReview]);
  if (!isSunday || !anything || dismissedFor === today || weekDay(profile.openedAt) != null) return null;

  const imperial = unitSystem === 'imperial';
  const share = async () => {
    haptic('light');
    try {
      await Share.share({ message: recapText(recap, imperial) });
    } catch {
      // the share sheet was closed; nothing to do
    }
  };
  const cells = [
    { n: recap.doses, l: 'doses' },
    { n: recap.daysEaten, l: 'days eaten' },
    { n: recap.lifts, l: 'lifts' },
    { n: recap.waterDays, l: 'water goals' },
  ];

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.emLine }]}>
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.em }]}>Your week</Text>
        <Pressable onPress={() => setDismissedFor(today)} hitSlop={8} accessibilityLabel="Dismiss your week">
          <Icon name="x" size={14} color={colors.mutedHi} />
        </Pressable>
      </View>
      <View style={styles.cells}>
        {cells.map((c) => (
          <View key={c.l} style={styles.cell}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.n, { color: colors.white }]}>{c.n}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.l, { color: colors.mutedHi }]}>{c.l}</Text>
          </View>
        ))}
      </View>
      {(recap.byCompound.length > 0 || recap.bestLift) && (
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.line, { color: colors.mutedHi }]} numberOfLines={2}>
          {[
            recap.byCompound.slice(0, 2).map((c) => `${c.name} ${c.n}×`).join(' · '),
            recap.bestLift ? `best ${recap.bestLift.name} ${Math.round(imperial ? recap.bestLift.weight * 2.20462 : recap.bestLift.weight)} × ${recap.bestLift.reps}` : '',
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      )}
      <Pressable onPress={share} accessibilityRole="button" style={[styles.btn, { borderColor: colors.emLine, backgroundColor: colors.emDim }]}>
        <Icon name="share" size={14} color={colors.em} />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.btnText, { color: colors.em }]}>Share my week</Text>
      </Pressable>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.hint, { color: colors.muted }]}>Send it to a friend, your trainer or your doctor. Someone in the loop keeps you going.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.lg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cells: { flexDirection: 'row', marginTop: SPACE.md },
  cell: { flex: 1, alignItems: 'center' },
  n: { fontSize: SIZE.xl, fontWeight: '800', fontFamily: fonts.mono },
  l: { fontSize: SIZE.xs, fontFamily: fonts.mono, marginTop: 2 },
  line: { fontSize: SIZE.xs, fontFamily: fonts.mono, marginTop: SPACE.md, textAlign: 'center' },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.sm, borderWidth: 1, borderRadius: RADIUS.md, height: 44, marginTop: SPACE.md },
  btnText: { fontSize: SIZE.md, fontFamily: fonts.extrabold },
  hint: { fontSize: SIZE.xs, fontFamily: fonts.regular, marginTop: SPACE.sm, textAlign: 'center' },
});
