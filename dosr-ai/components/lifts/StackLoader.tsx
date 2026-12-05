// StackLoader — set a selectorised stack the way you do at the gym: drag the
// pin (or tap a plate) and every plate above it lifts. Design approved
// 2026-09-24 (canvas board 8). Used for cables and pin-stack machines.
//
// Controlled: the sheet owns pin (plates selected), step (plate size, display
// unit) and add-on. Total = pin × step + add-on, where add-on is the sum of the
// add-on plates switched on (each is its own toggle, so both can be on).
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MOTION } from '../../lib/motion';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import type { PlateUnit } from '../../lib/plates';
import { LoaderPanel, PanelDivider } from './LoaderPanel';

// Both stacks top out at 300 lb, or 135 kg (cofounder feedback 2026-09-28).
export const STACK_STEPS: Record<PlateUnit, { step: number; count: number }[]> = {
  lb: [{ step: 10, count: 30 }, { step: 15, count: 20 }],
  kg: [{ step: 5, count: 27 }, { step: 7.5, count: 18 }],
};
// The add-on plates, each an independent toggle: lb +2.5 and +5 (+7.5 with
// both), kg +1.25 and +2.5. Every sum comes from exactly one combination.
export const STACK_ADDONS: Record<PlateUnit, number[]> = { lb: [2.5, 5], kg: [1.25, 2.5] };
export const stackCount = (unit: PlateUnit, step: number) =>
  STACK_STEPS[unit].find((s) => s.step === step)?.count ?? 20;

const r2 = (n: number) => Math.round(n * 100) / 100;
/** Every add-on total the toggles can make, smallest first: 0, each alone, all. */
export const addonTotals = (unit: PlateUnit): number[] => {
  const a = STACK_ADDONS[unit];
  const sums = Array.from({ length: 1 << a.length }, (_, mask) => r2(a.reduce((s, w, i) => (mask & (1 << i) ? s + w : s), 0)));
  return [...new Set(sums)].sort((x, y) => x - y);
};
/** Whether the add-on plate `plate` is switched on within the total `addon`. */
export const addonHas = (unit: PlateUnit, addon: number, plate: number): boolean => {
  const a = STACK_ADDONS[unit];
  for (let mask = 0; mask < 1 << a.length; mask++) {
    if (Math.abs(a.reduce((s, w, i) => (mask & (1 << i) ? s + w : s), 0) - addon) < 1e-6) {
      return (mask & (1 << a.indexOf(plate))) !== 0;
    }
  }
  return false;
};
/** A saved total back as pin, step and add-ons, or null when the stack can't make it. */
export function stackFor(unit: PlateUnit, total: number, step: number): { pin: number; step: number; addon: number } | null {
  for (const addon of addonTotals(unit)) {
    const pin = (total - addon) / step;
    if (Math.abs(pin - Math.round(pin)) < 1e-6 && pin >= 1 && pin <= stackCount(unit, step)) {
      return { pin: Math.round(pin), step, addon };
    }
  }
  return null;
}

const PLATE_H = 13;
const GAP = 3;
// A tall stack (more than 20 plates) packs its plates tighter so the whole
// 300 lb still fits beside the controls.
const DENSE_H = 10;
const DENSE_GAP = 2.5;
const TOP = 12;
const LIFT = 8;
const fmt = (n: number) => String(Math.round(n * 100) / 100);

function StackPlate({ index, on, isPin, label, accent, accentHi, h, pitch }: {
  index: number;
  on: boolean;
  isPin: boolean;
  label: string;
  accent: string;
  accentHi: string;
  h: number;
  pitch: number;
}) {
  const lift = useSharedValue(on ? -LIFT : 0);
  useEffect(() => {
    lift.value = withSpring(on ? -LIFT : 0, MOTION.character.pin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: 14,
          top: TOP + index * pitch,
          width: 108,
          height: h,
          borderRadius: 3,
          backgroundColor: on ? `${accent}38` : '#1f1f25',
          borderWidth: 1,
          borderColor: on ? `${accent}99` : '#2e2e36',
          justifyContent: 'center',
          paddingLeft: SPACE.sm,
        },
        style,
      ]}
    >
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: h < PLATE_H ? 8 : 9, lineHeight: h, fontFamily: fonts.mono, fontWeight: '700', color: isPin ? accentHi : on ? '#a1a1aa' : '#52525b' }}>
        {label}
      </Text>
      <View style={{ position: 'absolute', left: 51, width: 6, height: 6, borderRadius: 3, backgroundColor: '#0e0e11' }} />
      {isPin && (
        <View style={{ position: 'absolute', left: 54, right: -26, top: h / 2 - 2, height: 4, borderRadius: 2, backgroundColor: '#d4d4d8' }} />
      )}
      {isPin && (
        <View style={{ position: 'absolute', right: -34, top: h / 2 - 8, width: 16, height: 16, borderRadius: RADIUS.pill, backgroundColor: accent, borderWidth: 2, borderColor: '#ffffff' }} />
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
  const plateH = count > 20 ? DENSE_H : PLATE_H;
  const pitch = plateH + (count > 20 ? DENSE_GAP : GAP);
  const height = TOP + count * pitch + 6;
  // While the pin is dragged it lives here, and the set's weight is written once, on release. Writing
  // it on every plate (the old way) re-rendered the whole Gym set screen per plate, so the pin fell
  // behind the finger and kept moving after the finger had stopped, and Done waited behind it.
  const [dragPin, setDragPin] = useState<number | null>(null);
  const shownPin = dragPin ?? pin;
  const total = shownPin * step + addon;

  const setPin = (p: number) => {
    const next = Math.max(1, Math.min(count, p));
    if (next !== pin) {
      haptic('tick');
      onChange({ pin: next, step, addon });
    }
  };
  // The gesture is built once per stack size and reads the latest props through a ref, so a pin move
  // never re-configures the live gesture under the finger.
  const live = useRef({ pin, step, addon, onChange, drag: null as number | null });
  useLayoutEffect(() => {
    Object.assign(live.current, { pin, step, addon, onChange });
  });
  const dragTo = useCallback((p: number) => {
    live.current.drag = p;
    haptic('tick');
    setDragPin(p);
  }, []);
  const dropDrag = useCallback((commit: boolean) => {
    const { drag: p, pin: was, step: st, addon: ad, onChange: send } = live.current;
    live.current.drag = null;
    setDragPin(null);
    // A cancelled drag (the page took the touch) leaves the weight where it was.
    if (commit && p != null && p !== was) send({ pin: p, step: st, addon: ad });
  }, []);
  const tapAt = useCallback((p: number) => {
    const { pin: was, step: st, addon: ad, onChange: send } = live.current;
    if (p !== was) {
      haptic('tick');
      send({ pin: p, step: st, addon: ad });
    }
  }, []);
  // The stack runs the same way the page scrolls, so a plain drag can't be told from a scroll
  // (C2 #4: a thumb scrolling over it moved the pin). A tap still sets the pin; dragging the pin
  // needs a short hold first, so a swipe over the stack scrolls the page and leaves the weight.
  // The plate under the finger is worked out on the UI thread; JS hears only when it changes.
  const lastPlate = useSharedValue(-1);
  const stackGesture = useMemo(() => {
    const plateAt = (y: number) => {
      'worklet';
      return Math.max(1, Math.min(count, Math.floor((y - TOP + LIFT / 2) / pitch) + 1));
    };
    const drag = Gesture.Pan()
      .activateAfterLongPress(220)
      .onStart((e) => {
        lastPlate.value = plateAt(e.y);
        runOnJS(dragTo)(lastPlate.value);
      })
      .onUpdate((e) => {
        const p = plateAt(e.y);
        if (p !== lastPlate.value) {
          lastPlate.value = p;
          runOnJS(dragTo)(p);
        }
      })
      .onEnd((_e, ok) => runOnJS(dropDrag)(ok))
      .onFinalize(() => runOnJS(dropDrag)(false));
    const tap = Gesture.Tap().onEnd((e, ok) => {
      if (ok) runOnJS(tapAt)(plateAt(e.y));
    });
    return Gesture.Race(drag, tap);
  }, [count, pitch, lastPlate, dragTo, dropDrag, tapAt]);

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
        borderRadius: RADIUS.sm,
        borderWidth: 1,
        borderColor: sel ? colors.emLine : colors.border,
        backgroundColor: sel ? colors.emDim : colors.card,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, fontWeight: '800', color: sel ? colors.em : colors.mutedHi }}>{label}</Text>
    </Pressable>
  );
  const kicker = { fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.bold, fontWeight: '700' as const, letterSpacing: 1, textTransform: 'uppercase' as const };

  return (
    <LoaderPanel>
    {drawing ? (
      <>
        {drawing}
        <PanelDivider />
      </>
    ) : null}
    <View style={{ flexDirection: 'row', gap: SPACE.md, padding: SPACE.md }}>
      {/* The stack: drag the pin, or tap a plate */}
      <GestureDetector gesture={stackGesture}>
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
          <View style={{ position: 'absolute', left: 67, top: 0, width: 4, height: TOP + (shownPin - 1) * pitch - LIFT + plateH / 2, backgroundColor: '#6b6b75' }} />
          {Array.from({ length: count }, (_, i) => (
            <StackPlate
              key={i}
              index={i}
              on={i < shownPin}
              isPin={i === shownPin - 1}
              label={fmt((i + 1) * step)}
              accent={colors.em}
              accentHi={colors.emHi}
              h={plateH}
              pitch={pitch}
            />
          ))}
        </View>
      </GestureDetector>

      <View style={{ flex: 1, gap: SPACE.sm }}>
        <View>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={kicker}>Pinned at</Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.xs }}>
            {/* 307.5 has to fit a 360-wide phone: step down for five characters */}
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit style={{ flexShrink: 1, fontSize: fmt(total).length > 4 ? 26 : 34 /* own geometry: has to fit beside the 170 wide stack */, fontWeight: '800', fontFamily: fonts.mono, color: colors.white }}>
              {fmt(total)}
            </Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>{unit}</Text>
          </View>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono }}>
            plate {shownPin} of {count}
          </Text>
          {note ? <View style={{ marginTop: SPACE.sm, alignItems: 'flex-start' }}>{note}</View> : null}
        </View>
        <View style={{ gap: SPACE.xs }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={kicker}>Add-ons</Text>
          <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
            {STACK_ADDONS[unit].map((a) => {
              const on = addonHas(unit, addon, a);
              return chip(`+${fmt(a)}`, on, () => onChange({ pin, step, addon: r2(addon + (on ? -a : a)) }));
            })}
          </View>
        </View>
        <View style={{ gap: SPACE.xs }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={kicker}>Stack</Text>
          <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
            {STACK_STEPS[unit].map((s) =>
              chip(`${fmt(s.step)} ${unit}`, s.step === step, () =>
                onChange({ pin: Math.min(pin, s.count), step: s.step, addon }),
              ),
            )}
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 6 /* own geometry: two-up buttons in a ~137 wide column */, marginTop: 'auto' }}>
          {[
            { l: '▲ lighter', d: -1 },
            { l: '▼ heavier', d: 1 },
          ].map((b) => (
            <Pressable
              key={b.l}
              onPress={() => setPin(pin + b.d)}
              accessibilityRole="button"
              style={{ flex: 1, minHeight: 44, borderRadius: RADIUS.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 12.5 /* own geometry: two-up buttons in a ~137 wide column */, fontFamily: fonts.extrabold, fontWeight: '800', color: colors.white }}>{b.l}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
    </LoaderPanel>
  );
}
