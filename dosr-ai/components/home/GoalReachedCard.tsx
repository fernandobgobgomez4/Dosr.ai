// Goal reached → what's next (competitor research #9, 11-03). "Reached my goal"
// is one of the top reasons people delete a health app, so when the latest
// weigh-in reaches the goal weight, Home celebrates it and offers the next
// chapter instead of letting the app go quiet. Dismissed per goal value, so a
// new goal can celebrate again.
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useBodyLogs, usePrefs } from '../../lib/AppDataContext';
import { useProfile } from '../../lib/profile';
import { goalWeightOf, useNutrition } from '../../lib/nutritionPlan';
import { usePersistentState } from '../../lib/storage';
import { scopedKey, useLocalUserId } from '../../lib/localUserId';

const NEAR_KG = 0.5;

export function GoalReachedCard() {
  const { colors } = useTheme();
  const router = useRouter();
  const { weights } = useBodyLogs();
  const { unitSystem } = usePrefs();
  const [profile] = useProfile();
  const { plan } = useNutrition();
  const { userId } = useLocalUserId();
  const [dismissed, setDismissed] = usePersistentState<number | null>(scopedKey('goalReachedDismissed', userId), null);

  const goal = goalWeightOf(plan, profile.goalWeightKg);
  const reached = useMemo(() => {
    if (!goal || !weights?.length) return null;
    const sorted = [...weights].sort((a, b) => a.date.localeCompare(b.date));
    const first = sorted[0].kg;
    const latest = sorted[sorted.length - 1];
    // Which way they were heading: the plan's phase, else onboarding, else where they started.
    const down =
      plan.phase === 'cut' ? true : plan.phase === 'bulk' || plan.phase === 'leanbulk' ? false : profile.direction === 'fat' ? true : profile.direction === 'muscle' ? false : first > goal;
    const hit = Math.abs(latest.kg - goal) <= NEAR_KG || (down ? latest.kg < goal : latest.kg > goal);
    // Only a real journey: they started at least a kilo away from it.
    return hit && Math.abs(first - goal) >= 1 ? { latest, down } : null;
  }, [goal, weights, plan.phase, profile.direction]);

  if (!goal || !reached || dismissed === goal) return null;
  const imperial = unitSystem === 'imperial';
  const show = (kg: number) => `${Math.round(imperial ? kg * 2.20462 : kg)} ${imperial ? 'lb' : 'kg'}`;
  const go = (route: string) => {
    haptic('light');
    setDismissed(goal);
    router.push(route as never);
  };

  const options: { l: string; s: string; route: string; icon: 'heart' | 'activity' | 'trend' }[] = [
    { l: 'Hold it here', s: 'Switch your plan to maintain', route: '/more/nutrition-plan', icon: 'heart' },
    { l: 'Build strength', s: 'Keep what you earned, add muscle', route: '/more/lifts', icon: 'activity' },
    { l: 'Set a new goal', s: 'Pick the next number', route: '/more/nutrition-goals', icon: 'trend' },
  ];

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.emLine }]}>
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.em }]}>Goal reached</Text>
        <Pressable onPress={() => setDismissed(goal)} hitSlop={8} accessibilityLabel="Dismiss">
          <Icon name="x" size={14} color={colors.mutedHi} />
        </Pressable>
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.big, { color: colors.white }]}>You hit {show(goal)}.</Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.sub, { color: colors.mutedHi }]}>
        Latest weigh-in {show(reached.latest.kg)}. That took real consistency. What&apos;s next?
      </Text>
      <View style={{ marginTop: SPACE.md, gap: SPACE.sm }}>
        {options.map((o) => (
          <Pressable key={o.l} onPress={() => go(o.route)} accessibilityRole="button" style={[styles.row, { backgroundColor: colors.cardHi, borderColor: colors.borderHi }]}>
            <Icon name={o.icon} size={15} color={colors.em} />
            <View style={{ flex: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.rowT, { color: colors.white }]}>{o.l}</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.rowS, { color: colors.mutedHi }]}>{o.s}</Text>
            </View>
            <Icon name="chevR" size={13} color={colors.mutedHi} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.lg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  big: { fontSize: SIZE.xl, fontFamily: fonts.extrabold, letterSpacing: -0.6, marginTop: SPACE.sm },
  sub: { fontSize: SIZE.sm, fontFamily: fonts.regular, marginTop: SPACE.xs, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md },
  rowT: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  rowS: { fontSize: SIZE.xs, fontFamily: fonts.mono, marginTop: 2 },
});
