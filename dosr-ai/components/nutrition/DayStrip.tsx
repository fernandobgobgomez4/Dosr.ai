// The day's numbers under the Q and J cards on Nutrition: calories against the target, and what is left of each
// macro. One tap opens the whole day. Only the macro you're behind on wears food's colour (the macro rule, E20).
import React from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { plateOf } from '../home/HandFaces';
import { A, BOLD, Chev, useKit } from './kit';
import { MACROS, type Macro } from '../../lib/nutritionPlan';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE } from '../../lib/theme';

type Totals = { cal: number; p: number; c: number; f: number };
const r0 = (v: number) => Math.round(v);

export function DayStrip({ eaten, targets, hasTargets, kicker, kickerColor, onOpen }: { eaten: Totals; targets: Totals; hasTargets: boolean; kicker: string; kickerColor: string; /** Nothing logged yet: there is no day to open. */ onOpen?: () => void }) {
  'use no memo'; // partColors reads the live theme, which the compiler can't see: cached, it kept Dark's colour on Paper
  const k = useKit();
  const { accentKey } = useTheme();
  const food = partColors(accentKey).food;
  const behind = hasTargets ? plateOf(eaten, targets)?.behind?.k.toLowerCase() : undefined;
  // Grams to go; "hit" (eaten grams) once met; plain eaten grams when it has no target (0-carb plans).
  const macro = (m: Macro, l: string) => {
    const t = hasTargets ? targets[m] : 0;
    const left = t - eaten[m];
    return !(t > 0) ? { g: r0(eaten[m]), word: l } : left <= 0.5 ? { g: r0(eaten[m]), word: `${l} hit` } : { g: r0(left), word: `${l} left` };
  };
  return (
    <Pressable onPress={onOpen} disabled={!onOpen} feel="dim" accessibilityRole={onOpen ? 'button' : undefined}
      accessibilityLabel={`${r0(eaten.cal).toLocaleString()}${hasTargets ? ` of ${r0(targets.cal).toLocaleString()}` : ''} calories. ${MACROS.map((m) => { const v = macro(m.k, m.l.toLowerCase()); return `${v.g} grams ${v.word}`; }).join(', ')}.${onOpen ? " Open the day's nutrients" : ''}`}
      style={{ borderRadius: RADIUS.lg, borderWidth: 1, borderColor: k.line, backgroundColor: k.card, padding: SPACE.lg, gap: SPACE.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, fontFamily: fonts.mono, fontSize: SIZE.xxl, color: k.white, letterSpacing: -1 }}>
          {r0(eaten.cal).toLocaleString()}
          <Text style={{ fontSize: SIZE.sm, letterSpacing: 0, color: A.muted }}>{hasTargets ? ` / ${r0(targets.cal).toLocaleString()} cal` : ' cal'}</Text>
        </Text>
        {hasTargets ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: kickerColor }}>{kicker}</Text> : null}
        {onOpen ? <Chev size={13} color={A.muted} /> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        {MACROS.map((m) => {
          const lit = m.k === behind;
          const v = macro(m.k, m.l.toLowerCase());
          return (
            <View key={m.k} style={{ flex: 1, minWidth: 0 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontFamily: fonts.mono, fontSize: SIZE.lg, color: lit ? food : k.white }}>{v.g}g</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, ...BOLD, color: lit ? food : A.muted }}>{v.word}</Text>
            </View>
          );
        })}
      </View>
    </Pressable>
  );
}
