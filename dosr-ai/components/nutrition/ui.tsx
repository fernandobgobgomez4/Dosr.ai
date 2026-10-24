// Shared pieces for the Nutrition v2 screens: the plate drawing, macro bars,
// buttons. Accent = primary actions and selection; macro colors only on macro
// data; water stays blue (components/water).
import React from 'react';
import { Text, View, type ViewStyle } from 'react-native';
import Svg, { Ellipse, G, Path } from 'react-native-svg';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { MACROS, type Macro, type Totals } from '../../lib/nutritionPlan';

/** Text on an accent fill: dark, except white on Crimson. */
export function useOnAccent() {
  const { accentKey } = useTheme();
  return accentKey === 'rose' ? '#ffffff' : '#070709';
}

export const round = (n: number) => Math.round(n);

export function MacroBar({ value, goal, color, height = 9 }: { value: number; goal: number; color: string; height?: number }) {
  const { colors } = useTheme();
  const pct = goal > 0 ? Math.min(1, value / goal) : 0;
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: colors.surface, overflow: 'hidden' }}>
      <View style={{ width: `${pct * 100}%`, height: '100%', borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
}

export function MacroDot({ k, size = 28 }: { k: Macro; size?: number }) {
  const m = MACROS.find((x) => x.k === k)!;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: m.color, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size * 0.42, fontFamily: fonts.bold, fontWeight: '700', color: '#070709' }}>{m.letter}</Text>
    </View>
  );
}

/**
 * Three macro rows: dot, name, bar, eaten/goal. Fiber, when given, is a quieter
 * fourth line in neutral grey: every hue is taken by a macro, water or an accent.
 */
export function MacroRows({ eaten, goal, fiber }: { eaten: Totals; goal: Totals; fiber?: { eaten: number; goal: number } }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 12 }}>
      {MACROS.map((m) => (
        <View key={m.k} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <MacroDot k={m.k} size={26} />
          <Text style={{ width: 56, fontSize: 13.5, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>{m.l}</Text>
          <View style={{ flex: 1 }}>
            <MacroBar value={eaten[m.k]} goal={goal[m.k]} color={m.color} height={12} />
          </View>
          <Text style={{ width: 70, textAlign: 'right', fontSize: 13, fontFamily: fonts.mono, color: m.color }}>
            {round(eaten[m.k])}
            <Text style={{ fontSize: 11, color: colors.mutedHi }}>/{round(goal[m.k])}</Text>
          </Text>
        </View>
      ))}
      {fiber && fiber.goal > 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ width: 26, alignItems: 'center' }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.mutedHi }} />
          </View>
          <Text style={{ width: 56, fontSize: 12.5, fontFamily: fonts.bold, color: colors.mutedHi }}>Fiber</Text>
          <View style={{ flex: 1 }}>
            <MacroBar value={fiber.eaten} goal={fiber.goal} color={colors.mutedHi} height={6} />
          </View>
          <Text style={{ width: 70, textAlign: 'right', fontSize: 12, fontFamily: fonts.mono, color: colors.mutedHi }}>
            {round(fiber.eaten)}
            <Text style={{ fontSize: 11, color: colors.muted }}>/{round(fiber.goal)} g</Text>
          </Text>
        </View>
      )}
    </View>
  );
}

// ── Plate ────────────────────────────────────────────────────────────────────
function wedge(cx: number, cy: number, r: number, a0: number, a1: number) {
  const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} Z`;
}

/**
 * The tilted plate from the canvas. Each wedge's size is that macro's share of
 * the meal's planned calories; how far it fills outward is how much of it you've
 * eaten. The selected macro is drawn brighter.
 */
export function PlateArt({
  target,
  eaten,
  selected,
  width = 300,
}: {
  target: Totals;
  eaten: Totals;
  selected?: Macro | null;
  width?: number;
}) {
  const W = 300, H = 220, cx = 150, cy = 108, R = 104;
  const kcal = MACROS.map((m) => target[m.k] * m.kcal);
  const sum = kcal.reduce((s, v) => s + v, 0);
  let a = -Math.PI / 2;
  const wedges = MACROS.map((m, i) => {
    const span = sum > 0 ? (kcal[i] / sum) * Math.PI * 2 : (Math.PI * 2) / 3;
    const fill = target[m.k] > 0 ? Math.min(1, eaten[m.k] / target[m.k]) : 0;
    const w = { m, a0: a, a1: a + span, fill };
    a += span;
    return w;
  });
  return (
    <Svg width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`}>
      <Ellipse cx={cx} cy={cy + 14} rx={142} ry={100} fill="#000000" opacity={0.55} />
      <Ellipse cx={cx} cy={cy + 6} rx={140} ry={98} fill="#111115" />
      <Ellipse cx={cx} cy={cy} rx={140} ry={98} fill="#24242c" />
      <Ellipse cx={cx} cy={cy + 2} rx={118} ry={83} fill="#0d0d11" />
      <G transform={`translate(${cx} ${cy + 2}) scale(1 0.7) translate(${-cx} ${-(cy + 2)})`}>
        {wedges.map(({ m, a0, a1, fill }) => {
          if (a1 - a0 < 0.01) return null;
          const on = !selected || selected === m.k;
          return (
            <G key={m.k} opacity={on ? 1 : 0.45}>
              <Path d={wedge(cx, cy + 2, R, a0, a1)} fill={m.color} opacity={0.1} />
              {fill > 0 && <Path d={wedge(cx, cy + 2, 18 + (R - 18) * fill, a0, a1)} fill={m.color} opacity={selected === m.k ? 0.55 : 0.32} />}
              <Path d={wedge(cx, cy + 2, R, a0, a1)} fill="none" stroke="#0d0d11" strokeWidth={3} />
            </G>
          );
        })}
      </G>
    </Svg>
  );
}

// ── Buttons ──────────────────────────────────────────────────────────────────
export function PrimaryButton({ label, onPress, disabled, style }: { label: string; onPress: () => void; disabled?: boolean; style?: ViewStyle }) {
  const { colors } = useTheme();
  const on = useOnAccent();
  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        haptic('light');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={[{ height: 50, borderRadius: 13, backgroundColor: disabled ? colors.card : colors.em, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }, style]}
    >
      <Text style={{ fontSize: 14.5, fontFamily: fonts.bold, fontWeight: '700', color: disabled ? colors.muted : on }}>{label}</Text>
    </Pressable>
  );
}

export function SecondaryButton({ label, onPress, style, right }: { label: string; onPress: () => void; style?: ViewStyle; right?: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptic('light');
        onPress();
      }}
      accessibilityRole="button"
      style={[
        { height: 44, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, flexDirection: 'row', gap: 6 },
        style,
      ]}
    >
      <Text style={{ fontSize: 13, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>{label}</Text>
      {right}
    </Pressable>
  );
}

/** A small "Soon · Part N" pill for parts of the canvas not wired yet. */
export function SoonTag({ text = 'Soon' }: { text?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, backgroundColor: colors.sub, borderWidth: 1, borderColor: colors.borderHi }}>
      <Text style={{ fontSize: 10, fontFamily: fonts.bold, color: colors.mutedHi, letterSpacing: 0.4 }}>{text}</Text>
    </View>
  );
}
