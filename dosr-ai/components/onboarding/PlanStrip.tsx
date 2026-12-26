// What "Keep your plan" keeps (E18, D14 lab HACNxsZJPe8NGKGgqJgora, his pick P1): the plan's four
// numbers, one per Hand card, read from what onboarding just saved. Each card's letter wears its
// suit colour (the Hand's own tokens); the numbers stay white, so it reads as their plan, not a chart.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { handColors } from '../home/TodayHand';
import { useTheme } from '../../lib/ThemeContext';
import { useStack, useGymSetup } from '../../lib/AppDataContext';
import { useNutrition } from '../../lib/nutritionPlan';
import { fmt as fmtWater, useWater } from '../../lib/water';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';

export function PlanStrip() {
  const { colors, accentKey } = useTheme();
  const pc = handColors(accentKey);
  const { protocols } = useStack();
  const { gymPlan } = useGymSetup();
  const nutrition = useNutrition();
  const waterHook = useWater();
  // Only a lift plan they built: a non-lifter's gymPlan is the 6-day default, never theirs.
  const days = gymPlan.daysChosen ? gymPlan.days.filter(Boolean).length : 0;
  const t = nutrition.hasTargets ? nutrition.targets : null;
  const compounds = protocols.reduce((n, p) => n + p.items.length, 0);
  // Today's goal, as the J card behind the sheet shows it (a lift just logged adds to it, E2).
  const water = fmtWater(waterHook.goalOz, waterHook.plan.units);
  const waterWhen = waterHook.goalOz !== waterHook.goalRest ? 'today' : 'a day';
  const live = {
    cells: [
      { k: 'K', v: days ? `${days}×` : '—', l: days ? 'a week' : 'add later', c: pc.lift },
      { k: 'Q', v: t ? Math.round(t.cal).toLocaleString() : '—', l: t ? 'kcal a day' : 'set later', c: pc.food },
      { k: 'J', v: water, l: waterWhen, c: pc.water },
      { k: 'A', v: compounds ? String(compounds) : '—', l: compounds ? (compounds === 1 ? 'compound' : 'compounds') : 'add later', c: pc.dose },
    ],
    label: [
      'Your plan:',
      days ? `lift ${days} ${days === 1 ? 'day' : 'days'} a week,` : 'lifting to add later,',
      t ? `${Math.round(t.cal)} calories a day,` : 'food targets to set later,',
      `${water} of water ${waterWhen},`,
      compounds ? `${compounds} ${compounds === 1 ? 'compound' : 'compounds'}.` : 'compounds to add later.',
    ].join(' '),
  };
  // Frozen as the sheet opens: once an account lands, these hooks read its (still empty) storage for
  // a moment before the plan is saved onto it, and the numbers must not flash to defaults meanwhile.
  const [{ cells, label }] = useState(live);
  return (
    <View
      accessible
      accessibilityLabel={label}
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
