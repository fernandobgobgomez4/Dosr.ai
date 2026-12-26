// Lifts before the first log: the lifts on today's K card (the starter day, or the split they picked), so the page
// isn't empty under its top. A row opens the card on that lift. The first log swaps it for the shelf and the wall.
import React from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useGymSetup } from '../../lib/AppDataContext';
import type { useGymToday } from '../gym/GymMode';
import { dayName, liftsFor } from '../../lib/gymPlan';
import { LIFT_EXERCISES } from '../../lib/lifts';

export function FirstDay({ g, onPick }: { g: ReturnType<typeof useGymToday>; onPick: (id: string) => void }) {
  const { colors } = useTheme();
  const { gymPlan, customExercises } = useGymSetup();
  const rows = g.day ? liftsFor(gymPlan, g.day) : [];
  if (!g.day || !rows.length) return null;
  const all = [...LIFT_EXERCISES, ...customExercises];
  return (
    <View style={{ marginTop: SPACE.sm }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.extrabold, color: colors.ink, marginBottom: SPACE.xs }}>{g.rest ? 'Next: ' : ''}{dayName(gymPlan, g.day)} day</Text>
      {rows.map((p, i) => {
        const name = all.find((e) => e.id === p.exerciseId)?.l ?? p.exerciseId;
        return (
          <Pressable key={`${p.exerciseId}${i}`} onPress={() => onPick(p.exerciseId)} feel="dim" accessibilityRole="button" accessibilityLabel={`${name}, ${p.sets} sets of ${p.reps}`}
            style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ flex: 1, fontSize: SIZE.md, fontFamily: fonts.semibold, color: colors.ink }}>{name}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: colors.mutedHi }}>{p.sets} × {p.reps}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
