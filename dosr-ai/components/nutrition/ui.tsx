// Nutrition v2 helpers kept for screens that import them by these names. The
// look is the canvas's (components/nutrition/kit.tsx); new work imports kit
// and plate directly.
import React from 'react';
import { Text, View, type ViewStyle } from 'react-native';
import { fonts, MACRO, RADIUS, SIZE, SPACE } from '../../lib/theme';
import { MACROS, type Totals } from '../../lib/nutritionPlan';
import { A, Bar, Btn, MacroDot, Fraction, useKit, useOnAccent, round } from './kit';

export { MacroDot, useOnAccent, round };
export { PlateArt } from './plate';

export function MacroBar({ value, goal, color, height = 18, pace }: { value: number; goal: number; color: string; height?: number; pace?: number | null }) {
  return <Bar pct={goal > 0 ? value / goal : 0} color={color} height={height} pace={pace} />;
}

/**
 * The three macro rows as the canvas draws them: a 34 px lettered dot, the
 * name, an 18 px bar with the stripe, and "84/200" in mono. Fiber, when given,
 * is a quieter fourth line.
 */
/** goal null = no targets yet (a new account): grams eaten, no bars, no made-up goals. */
export function MacroRows({ eaten, goal, fiber }: { eaten: Totals; goal: Totals | null; fiber?: { eaten: number; goal: number } }) {
  const k = useKit();
  return (
    <View style={{ gap: SPACE.lg }}>
      {MACROS.map((m) => (
        <View key={m.k} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
          <MacroDot k={m.k} size={34} />
          {/* own geometry: the fixed 56 px name column */}
          <Text style={{ width: 56, fontSize: 14, fontFamily: fonts.bold, color: k.white }}>{m.l}</Text>
          <View style={{ flex: 1 }}>
            {goal && <Bar pct={goal[m.k] > 0 ? eaten[m.k] / goal[m.k] : 0} color={m.color} height={18} />}
          </View>
          {/* own geometry: the fixed 66 px value column */}
          <View style={{ width: 66, alignItems: 'flex-end' }}>
            {goal ? (
              <Fraction value={round(eaten[m.k])} goal={round(goal[m.k])} color={m.color} size={14} />
            ) : (
              <Text style={{ fontSize: 14, fontFamily: fonts.mono, color: m.color }}>{round(eaten[m.k])} g</Text>
            )}
          </View>
        </View>
      ))}
      {goal && fiber && fiber.goal > 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
          <View style={{ width: 34, alignItems: 'center' }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: MACRO.fib }} />
          </View>
          <Text style={{ width: 56, fontSize: SIZE.sm, fontFamily: fonts.bold, color: MACRO.fib }}>Fiber</Text>
          <View style={{ flex: 1 }}>
            <Bar pct={fiber.eaten / fiber.goal} color={MACRO.fib} height={10} />
          </View>
          <View style={{ width: 66, alignItems: 'flex-end' }}>
            <Fraction value={round(fiber.eaten)} goal={round(fiber.goal)} color={MACRO.fib} size={SIZE.xs} unit="g" />
          </View>
        </View>
      )}
    </View>
  );
}

export function PrimaryButton({ label, onPress, disabled, style }: { label: string; onPress: () => void; disabled?: boolean; style?: ViewStyle }) {
  return <Btn label={label} onPress={onPress} kind="primary" size="xl" disabled={disabled} style={style} />;
}

export function SecondaryButton({ label, onPress, style, right }: { label: string; onPress: () => void; style?: ViewStyle; right?: React.ReactNode }) {
  return <Btn label={label} onPress={onPress} kind="secondary" size="lg" style={style} right={right} />;
}

/** A small "Soon" pill for parts of the canvas not wired yet. */
export function SoonTag({ text = 'Soon' }: { text?: string }) {
  const k = useKit();
  return (
    <View style={{ paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs, borderRadius: RADIUS.sm, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line }}>
      <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, color: A.muted }}>{text}</Text>
    </View>
  );
}
