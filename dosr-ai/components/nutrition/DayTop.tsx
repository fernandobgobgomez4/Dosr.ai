// The Food page's top: the Home Q card, opened up (D5 "Behind first", food lab round 3, 12-08).
// It copies the card's own drawing: rounded card in the food colour, the inner frame inset from
// the edge, Q over its ring in the corner and turned in the far corner, the mono eaten/target and
// the tracked FOOD label. Under a hairline, the macros as grams to go, the furthest-behind one
// leading big, picked by the same rule as the Home card's readout (HandFaces plateOf: protein
// wins within 10 points). No plate drawing, no fill bars.
import React from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Pip } from '../home/TodayHand';
import { plateOf } from '../home/HandFaces';
import { A, BOLD, useKit } from './kit';
import { MACROS, type Macro } from '../../lib/nutritionPlan';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, partColors, RADIUS, SIZE, SPACE, TYPE } from '../../lib/theme';

type Totals = { cal: number; p: number; c: number; f: number };

type Props = {
  eaten: Totals;
  targets: Totals;
  hasTargets: boolean;
  /** A finished day: the label says under / over, never "left". */
  past: boolean;
  /** "Ahead", "On pace", "1,905 under"… (the page's pace word) and its colour. */
  kicker: string;
  kickerColor: string;
  /** Tap: the whole day's nutrients (E5), or Quick log on an empty day (E6). */
  onPress?: () => void;
  /** What a tap does, for screen readers. */
  pressLabel?: string;
};

const LETTER: Record<'P' | 'C' | 'F', Macro> = { P: 'p', C: 'c', F: 'f' };

/** The card's corner index: Q over the food ring. */
function Corner({ color, turned }: { color: string; turned?: boolean }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', alignItems: 'center', ...(turned ? { right: SPACE.lg, bottom: SPACE.lg, transform: [{ rotate: '180deg' }] } : { left: SPACE.lg, top: SPACE.lg }) }}>
      <Text style={{ fontSize: SIZE.xxl, lineHeight: 30 /* own geometry: rank sits tight on its ring */, fontFamily: fonts.extrabold, color }}>Q</Text>
      <Pip k="food" size={14} filled color={color} />
    </View>
  );
}

export function DayTop({ eaten, targets, hasTargets, past, kicker, kickerColor, onPress, pressLabel = "Open the day's nutrients" }: Props) {
  const k = useKit();
  const { accentKey } = useTheme();
  const food = partColors(accentKey).food;
  const r0 = (v: number) => Math.round(v);
  const left = targets.cal - eaten.cal;
  const label = !hasTargets ? 'Food · calories' : left >= 0 ? `Food · ${r0(left).toLocaleString()} cal ${past ? 'under' : 'left'}` : `Food · ${r0(-left).toLocaleString()} cal over`;

  // Lead macro: the Home Q card's own pick. All hit (or no macro targets) = plain P, C, F.
  const behind = hasTargets ? plateOf(eaten, targets)?.behind ?? null : null;
  const lead = behind ? LETTER[behind.k] : null;
  const order = lead ? [MACROS.find((m) => m.k === lead)!, ...MACROS.filter((m) => m.k !== lead)] : MACROS;

  return (
    <Pressable onPress={onPress} disabled={!onPress} feel="dim" accessibilityRole="button" accessibilityLabel={`${label}. ${pressLabel}`}>
    <View style={{ borderRadius: RADIUS.lg, borderWidth: 1.5, borderColor: food, backgroundColor: k.card, paddingVertical: SPACE.xl, paddingHorizontal: 44 /* own geometry: clears the corner indices */ }}>
      {/* The card's inner frame, inset from the edge like the Hand's cards */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 7, top: 7, right: 7, bottom: 7, borderWidth: 1, borderColor: `${food}4d`, borderRadius: RADIUS.md }} />
      <Corner color={food} />
      <Corner color={food} turned />

      <View style={{ alignItems: 'center', gap: SPACE.xs }}>
        <Text style={{ ...TYPE.kicker, color: kickerColor }} numberOfLines={1}>
          {kicker}
        </Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.mono, fontSize: 56 /* own geometry: the card's hero count */, lineHeight: 64, color: k.white, letterSpacing: -2 }}>
          {r0(eaten.cal).toLocaleString()}
          {hasTargets && <Text style={{ fontSize: SIZE.xl, letterSpacing: 0, color: A.muted }}>/{r0(targets.cal).toLocaleString()}</Text>}
        </Text>
        <Text style={{ ...TYPE.kicker, fontSize: SIZE.sm, letterSpacing: 1.6, color: food }} numberOfLines={1}>
          {label}
        </Text>
      </View>

      <View style={{ height: 1, backgroundColor: `${food}40`, marginVertical: SPACE.lg }} />

      <View style={{ gap: SPACE.sm }}>
        {order.map((m) => {
          const big = m.k === lead;
          const togo = targets[m.k] - eaten[m.k];
          const hit = hasTargets && targets[m.k] > 0 && togo <= 0.5;
          const num = !hasTargets || !(targets[m.k] > 0) ? r0(eaten[m.k]) : hit ? r0(eaten[m.k]) : r0(togo);
          const words = !hasTargets || !(targets[m.k] > 0) ? m.l.toLowerCase() : hit ? `${m.l.toLowerCase()} hit` : `${m.l.toLowerCase()} to go`;
          return (
            <View key={m.k} style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm }}>
              <Text style={{ fontFamily: fonts.mono, fontSize: big ? 34 /* own geometry: the lead macro */ : SIZE.xl, color: big ? food : A.muted /* E20: the lead macro wears food, the rest are labelled */, letterSpacing: big ? -1 : -0.5 }}>
                {num}
                <Text style={{ fontSize: big ? SIZE.lg : SIZE.md }}>g</Text>
              </Text>
              <Text style={{ flex: 1, fontSize: big ? SIZE.lg : SIZE.md, ...BOLD, color: big ? k.white : A.muted }} numberOfLines={1}>
                {words}
              </Text>
              {hasTargets && targets[m.k] > 0 && (
                <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.sm, color: A.muted }}>
                  {r0(eaten[m.k])}/{r0(targets[m.k])}
                </Text>
              )}
            </View>
          );
        })}
      </View>
    </View>
    </Pressable>
  );
}
