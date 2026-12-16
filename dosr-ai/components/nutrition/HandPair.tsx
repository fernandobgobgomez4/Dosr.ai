// Food Today's top (L2 option A, E22): the Q (food) and J (water) Hand cards, held like two cards, each logging
// from itself. Q: + on a macro opens Quick log on the next meal (one log path, C56). J: + Glass logs at once (C57).
// Tap a card's number to open the day (Q) or Water (J). Domain colours only: food amber, water cyan, never the
// accent. Macros are labelled; only the one you're behind on wears food amber (the macro rule, E20).
import React from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { Pip } from '../home/TodayHand';
import { plateOf } from '../home/HandFaces';
import { A, BOLD, inkOn, useKit } from './kit';
import { MACROS, type Macro } from '../../lib/nutritionPlan';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE } from '../../lib/theme';
import { Amt, paceOf, waterKeys } from '../water/WaterJack';
import { toUnit, type useWater } from '../../lib/water';

type Totals = { cal: number; p: number; c: number; f: number };
type Props = {
  eaten: Totals;
  targets: Totals;
  hasTargets: boolean;
  kicker: string;
  kickerColor: string;
  onOpenDay: () => void;
  onMacro: (m: Macro) => void;
  w: ReturnType<typeof useWater>;
  /** A past day: its water and goal, read-only (no + Glass). */
  pastWater?: { oz: number | undefined; goalOz: number };
  onLog: (oz: number) => void;
  onOpenWater: () => void;
};

const r0 = (v: number) => Math.round(v);

function Index({ letter, k, color }: { letter: string; k: 'food' | 'water'; color: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, lineHeight: 22, fontFamily: fonts.extrabold, color }}>{letter}</Text>
      <Pip k={k} size={11} filled color={color} />
    </View>
  );
}

/** The + on a macro: a 32pt key that takes a 44pt tap. */
function PlusKey({ color, line, label, onPress }: { color: string; line: string; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={label}
      style={{ width: 32, height: 32, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: line, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="plus" size={14} color={color} strokeWidth={2.6} />
    </Pressable>
  );
}

export function HandPair(p: Props) {
  const k = useKit();
  const { accentKey } = useTheme();
  const { food, water } = partColors(accentKey);
  // Held like two cards, but less on a small phone, so the numbers stay level enough to read.
  const { width } = useWindowDimensions();
  const tilt = width < 390 ? 2 : 2.5;
  // Under 390pt the label says "left" for "to go", so it fits at large text and still means grams to go.
  const narrow = width < 390;
  const u = p.w.plan.units;
  const past = p.pastWater;
  const pace = past ? null : paceOf(p.w);
  const total = past ? past.oz ?? 0 : p.w.totalOz;
  const goal = past ? past.goalOz : p.w.goalOz;
  const [glass] = waterKeys(p.w.plan);
  const behind = p.hasTargets ? plateOf(p.eaten, p.targets)?.behind?.k.toLowerCase() : undefined;
  // Each macro: grams to go; "hit" (eaten grams) once met; plain eaten grams when it has no target (0-carb plans).
  const macro = (m: Macro, l: string) => {
    const t = p.hasTargets ? p.targets[m] : 0;
    if (!(t > 0)) return { g: r0(p.eaten[m]), word: l };
    const left = t - p.eaten[m];
    return left <= 0.5 ? { g: r0(p.eaten[m]), word: `${l} hit` } : { g: r0(left), word: narrow ? `${l} left` : `${l} to go` };
  };
  const frame = (c: string) => <View pointerEvents="none" style={{ position: 'absolute', left: 6, top: 6, right: 6, bottom: 6, borderWidth: 1, borderColor: `${c}4d`, borderRadius: RADIUS.md }} />;
  const waterKicker = past
    ? past.oz === undefined ? 'Not tracked' : total >= goal ? 'Goal hit' : 'Short'
    : pace!.behind ? 'Behind' : pace!.lead;
  const waterSub = past
    ? past.oz === undefined ? 'No water logged this day' : total >= goal ? 'Goal hit this day' : `${toUnit(Math.max(0, goal - total), u)} ${u} short`
    : pace!.sub;

  const card = (c: string, rot: number) => ({
    flex: 1,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
    borderColor: c,
    backgroundColor: k.card,
    padding: SPACE.md,
    gap: SPACE.sm,
    transform: [{ rotate: `${rot}deg` }, { translateY: 3 }],
  });

  return (
    <View style={{ flexDirection: 'row', gap: SPACE.lg, alignItems: 'stretch', paddingHorizontal: SPACE.xs, paddingVertical: SPACE.sm }}>
      <View style={card(food, -tilt)}>
        {frame(food)}
        <Pressable onPress={p.onOpenDay} accessibilityRole="button" accessibilityLabel="Open the day's nutrients" style={{ gap: SPACE.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: SPACE.xs }}>
            <Index letter="Q" k="food" color={food} />
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: p.kickerColor, marginTop: 2, flexShrink: 1 }} numberOfLines={1}>{p.kicker}</Text>
          </View>
          <View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.mono, fontSize: 30 /* own geometry: the card's big number, as on Home's Hand */, lineHeight: 36, color: k.white, letterSpacing: -1 }}>{r0(p.eaten.cal).toLocaleString()}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: A.muted }} numberOfLines={1}>{p.hasTargets ? `of ${r0(p.targets.cal).toLocaleString()} cal` : 'calories'}</Text>
          </View>
        </Pressable>
        <View style={{ height: 1, backgroundColor: `${food}40` }} />
        <View style={{ gap: SPACE.xs }}>
          {MACROS.map((m) => {
            const lit = m.k === behind;
            const v = macro(m.k, m.l.toLowerCase());
            return (
              <View key={m.k} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                <View style={{ flex: 1 }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.sm, color: lit ? food : k.white, lineHeight: 17 }} numberOfLines={1}>{v.g}g</Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, ...BOLD, color: lit ? food : A.muted, lineHeight: 15 }} numberOfLines={1}>{v.word}</Text>
                </View>
                <PlusKey color={lit ? food : k.white} line={lit ? `${food}80` : k.line} label={`Log ${m.l.toLowerCase()}`} onPress={() => p.onMacro(m.k)} />
              </View>
            );
          })}
        </View>
      </View>
      <View style={card(water, tilt)}>
        {frame(water)}
        <Pressable onPress={p.onOpenWater} accessibilityRole="button" accessibilityLabel="Open water" style={{ gap: SPACE.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: SPACE.xs }}>
            <Index letter="J" k="water" color={water} />
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: !past && pace!.behind ? A.red : water, marginTop: 2, flexShrink: 1 }} numberOfLines={1}>{waterKicker}</Text>
          </View>
          <View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.mono, fontSize: 30 /* own geometry: the card's big number, as on Home's Hand */, lineHeight: 36, color: k.white, letterSpacing: -1 }}>{past && past.oz === undefined ? '—' : toUnit(total, u)}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: A.muted }} numberOfLines={1}>of {toUnit(goal, u)} {u}</Text>
          </View>
        </Pressable>
        <View style={{ height: 1, backgroundColor: `${water}40` }} />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, ...BOLD, color: k.white, lineHeight: 16 }} numberOfLines={2}>{waterSub}</Text>
        {!past && glass && (
          <View style={{ flex: 1, justifyContent: 'flex-end' }}>
            <Pressable onPress={() => p.onLog(glass.oz)} accessibilityRole="button" accessibilityLabel={`Log ${glass.word}`}
              style={{ minHeight: 44, borderRadius: RADIUS.md, backgroundColor: water, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.xs, paddingHorizontal: SPACE.sm }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: inkOn(water), flexShrink: 1 }} numberOfLines={1}>+ {glass.word}</Text>
              <Amt oz={glass.oz} u={u} size={SIZE.sm} color={inkOn(water)} />
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}
