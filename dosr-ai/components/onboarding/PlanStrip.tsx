// What "Keep your plan" keeps (E18, D14 lab HACNxsZJPe8NGKGgqJgora, his pick P1): the plan's four
// numbers, one per Hand card, read from what onboarding just saved. Each card's letter wears its
// suit colour (the Hand's own tokens); the numbers stay white, so it reads as their plan, not a chart.
import React from 'react';
import { Text, View } from 'react-native';
import { handColors } from '../home/TodayHand';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData } from '../../lib/AppDataContext';
import { useNutrition } from '../../lib/nutritionPlan';
import { fmt as fmtWater, useWater } from '../../lib/water';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';

export function PlanStrip() {
  const { colors, accentKey } = useTheme();
  const pc = handColors(accentKey);
  const { gymPlan, protocols } = useAppData();
  const nutrition = useNutrition();
  const water = useWater();
  const days = gymPlan.days.filter(Boolean).length;
  const t = nutrition.hasTargets ? nutrition.targets : null;
  const compounds = protocols.reduce((n, p) => n + p.items.length, 0);
  const cells: { k: string; v: string; l: string; c: string }[] = [
    { k: 'K', v: days ? `${days}×` : '—', l: 'a week', c: pc.lift },
    { k: 'Q', v: t ? Math.round(t.cal).toLocaleString() : '—', l: 'kcal a day', c: pc.food },
    { k: 'J', v: fmtWater(water.goalRest, water.plan.units), l: 'a day', c: pc.water },
    { k: 'A', v: compounds ? String(compounds) : '—', l: compounds ? (compounds === 1 ? 'compound' : 'compounds') : 'add later', c: pc.dose },
  ];
  return (
    <View
      accessible
      accessibilityLabel={`Your plan: lift ${days || 'no'} days a week, ${t ? `${Math.round(t.cal)} calories` : 'no food target yet'}, ${fmtWater(water.goalRest, water.plan.units)} of water a day, ${compounds ? `${compounds} compounds` : 'no compounds yet'}.`}
      style={{ flexDirection: 'row', gap: SPACE.sm }}
    >
      {cells.map(({ k, v, l, c }) => (
        <View key={k} style={{ flex: 1, minWidth: 0, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.sm, gap: 2 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: c }}>{k}</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.mono, color: colors.white }} numberOfLines={1} adjustsFontSizeToFit>{v}</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.mutedHi }} numberOfLines={1}>{l}</Text>
        </View>
      ))}
    </View>
  );
}
