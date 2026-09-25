// StackLoader — set a selectorised stack the way you do at the gym: drag the
// pin (or tap a plate) and every plate above it lifts. Design approved
// 2026-09-24 (canvas board 8). Used for cables and pin-stack machines.
//
// Controlled: the sheet owns pin (plates selected), step (plate size, display
// unit) and add-on. Total = pin × step + add-on.
import React, { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import type { PlateUnit } from '../../lib/plates';
import { LoaderPanel, PanelDivider } from './LoaderPanel';

export const STACK_STEPS: Record<PlateUnit, { step: number; count: number }[]> = {
  lb: [{ step: 10, count: 20 }, { step: 15, count: 16 }],
  kg: [{ step: 5, count: 20 }, { step: 7.5, count: 16 }],
};
export const STACK_ADDONS: Record<PlateUnit, number[]> = { lb: [0, 2.5, 5], kg: [0, 1.25, 2.5] };
export const stackCount = (unit: PlateUnit, step: number) =>
  STACK_STEPS[unit].find((s) => s.step === step)?.count ?? 20;

const PLATE_H = 13;
const GAP = 3;
const TOP = 12;
const LIFT = 8;
const fmt = (n: number) => String(Math.round(n * 100) / 100);

function StackPlate({ index, on, isPin, label, accent, accentHi }: {
  index: number;
  on: boolean;
  isPin: boolean;
  label: string;
  accent: string;
  accentHi: string;
}) {
  const lift = useSharedValue(on ? -LIFT : 0);
  useEffect(() => {
    lift.value = withSpring(on ? -LIFT : 0, { damping: 11, stiffness: 260, mass: 0.6 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: 14,
          top: TOP + index * (PLATE_H + GAP),
          width: 108,
          height: PLATE_H,
          borderRadius: 3,
          backgroundColor: on ? `${accent}38` : '#1f1f25',
          borderWidth: 1,
          borderColor: on ? `${accent}99` : '#2e2e36',
          justifyContent: 'center',
          paddingLeft: 6,
        },
        style,
      ]}
    >
      <Text style={{ fontSize: 9, fontFamily: fonts.mono, fontWeight: '700', color: isPin ? accentHi : on ? '#a1a1aa' : '#52525b' }}>
        {label}
      </Text>
      <View style={{ position: 'absolute', left: 51, width: 6, height: 6, borderRadius: 3, backgroundColor: '#0e0e11' }} />
      {isPin && (
        <View style={{ position: 'absolute', left: 54, right: -26, top: PLATE_H / 2 - 2, height: 4, borderRadius: 2, backgroundColor: '#d4d4d8' }} />
      )}
      {isPin && (
        <View style={{ position: 'absolute', right: -34, top: PLATE_H / 2 - 8, width: 16, height: 16, borderRadius: 8, backgroundColor: accent, borderWidth: 2, borderColor: '#ffffff' }} />
      )}
    </Animated.View>
  );
}

export function StackLoader({
  unit,
  pin,
  step,
  addon,
  drawing,
  note,
  onChange,
}: {
  unit: PlateUnit;
  pin: number;
  step: number;
  addon: number;
  drawing?: React.ReactNode; // the machine, above the stack (pin-stack machines)
  note?: React.ReactNode; // est. 1RM or PR pace
  onChange: (next: { pin: number; step: number; addon: number }) => void;
}) {
  const { colors } = useTheme();
  const count = stackCount(unit, step);
  const total = pin * step + addon;
  const height = TOP + count * (PLATE_H + GAP) + 6;

  const setPin = (p: number) => {
    const next = Math.max(1, Math.min(count, p));
    if (next !== pin) {
      haptic('tick');
      onChange({ pin: next, step, addon });
    }
  };
  const fromY = (y: number) => setPin(Math.floor((y - TOP + LIFT / 2) / (PLATE_H + GAP)) + 1);
  const drag = Gesture.Pan()
    .minDistance(0)
    .onBegin((e) => runOnJS(fromY)(e.y))
    .onUpdate((e) => runOnJS(fromY)(e.y));

  const chip = (label: string, sel: boolean, onPress: () => void) => (
    <Pressable
      key={label}
      onPress={() => {
        haptic('tick');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: sel }}
      style={{
        flex: 1,
        minHeight: 34,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: sel ? colors.emLine : colors.border,
        backgroundColor: sel ? colors.emDim : colors.card,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: 11, fontFamily: fonts.mono, fontWeight: '800', color: sel ? colors.em : colors.mutedHi }}>{label}</Text>
    </Pressable>
  );
  const kicker = { fontSize: 9.5, color: colors.mutedHi, fontFamily: fonts.bold, fontWeight: '700' as const, letterSpacing: 1, textTransform: 'uppercase' as const };

  return (
    <LoaderPanel>
    {drawing ? (
      <>
        {drawing}
        <PanelDivider />
      </>
    ) : null}
    <View style={{ flexDirection: 'row', gap: 12, padding: 12 }}>
      {/* The stack: drag the pin, or tap a plate */}
      <GestureDetector gesture={drag}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`Weight stack, pinned at ${fmt(total)} ${unit}`}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => setPin(pin + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
          style={{ width: 170, height }}
        >
          <View style={{ position: 'absolute', left: 6, top: 0, width: 124, height, borderRadius: 6, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border }} />
          <View style={{ position: 'absolute', left: 34, top: 2, bottom: 2, width: 3, backgroundColor: colors.border }} />
          <View style={{ position: 'absolute', left: 99, top: 2, bottom: 2, width: 3, backgroundColor: colors.border }} />
          <View style={{ position: 'absolute', left: 67, top: 0, width: 4, height: TOP + (pin - 1) * (PLATE_H + GAP) - LIFT + PLATE_H / 2, backgroundColor: '#6b6b75' }} />
          {Array.from({ length: count }, (_, i) => (
            <StackPlate
              key={i}
              index={i}
              on={i < pin}
              isPin={i === pin - 1}
              label={fmt((i + 1) * step)}
              accent={colors.em}
              accentHi={colors.emHi}
            />
          ))}
        </View>
      </GestureDetector>

      <View style={{ flex: 1, gap: 10 }}>
        <View>
          <Text style={kicker}>Pinned at</Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 3 }}>
            <Text style={{ fontSize: 34, fontWeight: '800', fontFamily: fonts.mono, color: colors.white }}>{fmt(total)}</Text>
            <Text style={{ fontSize: 12, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>{unit}</Text>
          </View>
          <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono }}>
            plate {pin} of {count}
          </Text>
          {note ? <View style={{ marginTop: 6, alignItems: 'flex-start' }}>{note}</View> : null}
        </View>
        <View style={{ gap: 5 }}>
          <Text style={kicker}>Add-on</Text>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {STACK_ADDONS[unit].map((a) => chip(`+${fmt(a)}`, a === addon, () => onChange({ pin, step, addon: a })))}
          </View>
        </View>
        <View style={{ gap: 5 }}>
          <Text style={kicker}>Stack</Text>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {STACK_STEPS[unit].map((s) =>
              chip(`${fmt(s.step)} ${unit}`, s.step === step, () =>
                onChange({ pin: Math.min(pin, s.count), step: s.step, addon }),
              ),
            )}
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 'auto' }}>
          {[
            { l: '▲ lighter', d: -1 },
            { l: '▼ heavier', d: 1 },
          ].map((b) => (
            <Pressable
              key={b.l}
              onPress={() => setPin(pin + b.d)}
              accessibilityRole="button"
              style={{ flex: 1, minHeight: 44, borderRadius: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, fontWeight: '800', color: colors.white }}>{b.l}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
    </LoaderPanel>
  );
}
