// A drag ruler for onboarding numbers (lab 1GuXqoitMzYK85mf9fYtEh, his 12-06 pick: "quick taps,
// no manual input"). Drag the tape sideways, one tick = one step; the needle stays in the middle.
// Until it's dragged the value is a preset (an average, or nothing yet), drawn muted with a small
// tag ("avg", "optional"); the first drag makes it theirs and turns it white with an emerald needle.
//
// The pan only claims sideways drags (activeOffsetX / failOffsetY), so the screen still scrolls
// under a thumb that moves up and down. Screen readers get an adjustable control: swipe up/down
// to step it. Same gesture pattern as DemographicsSheet's AgeSlider (Pan + runOnJS).
import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { useTheme } from '../../lib/ThemeContext';
import { haptic } from '../../lib/haptics';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';

const PITCH = 8; // px per step
const TRACK_H = 28;

export function Ruler({
  label,
  value,
  min,
  max,
  touched,
  tag,
  big,
  unit,
  trailing,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  /** Dragged at least once: white value, emerald needle, no tag. */
  touched: boolean;
  /** The muted tag shown while untouched ("avg", "optional"). */
  tag?: string;
  /** The value as shown, e.g. "5'9\"" or "185". */
  big: string;
  unit?: string;
  /** Right of the value once touched, e.g. the goal weight's "-15 lb". */
  trailing?: string;
  onChange: (v: number) => void;
}) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const start = useRef(value);
  const last = useRef(value);
  last.current = value;

  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  const set = (v: number) => {
    const next = clamp(v);
    if (next === last.current) return;
    last.current = next;
    haptic('tick');
    onChange(next);
  };
  const begin = () => {
    start.current = last.current;
  };
  const move = (tx: number) => set(start.current + Math.round(-tx / PITCH));

  const pan = Gesture.Pan()
    .activeOffsetX([-6, 6])
    .failOffsetY([-12, 12])
    .onBegin(() => runOnJS(begin)())
    .onUpdate((e) => runOnJS(move)(e.translationX));

  // Only the ticks that fit: the tape is redrawn around the value on every step.
  const half = w ? Math.ceil(w / 2 / PITCH) + 1 : 0;
  const ticks: React.ReactNode[] = [];
  for (let i = -half; i <= half; i++) {
    const v = value + i;
    if (v < min || v > max) continue;
    const major = v % 5 === 0;
    ticks.push(
      <View
        key={v}
        style={{
          position: 'absolute',
          bottom: 0,
          left: w / 2 + i * PITCH,
          width: major ? 1.5 : 1,
          height: major ? 16 : 9,
          backgroundColor: major ? colors.mutedHi : colors.borderHi,
        }}
      />,
    );
  }

  return (
    <GestureDetector gesture={pan}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: `${big}${unit ? ` ${unit}` : ''}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => set(last.current + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
        style={{
          borderWidth: 1,
          borderColor: colors.borderHi,
          backgroundColor: colors.card,
          borderRadius: RADIUS.md,
          paddingTop: SPACE.sm,
          marginBottom: SPACE.sm,
          overflow: 'hidden',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACE.md, gap: SPACE.sm }}>
          <Text
            maxFontSizeMultiplier={TEXT_SCALE_CAP}
            style={{ flex: 1, fontSize: SIZE.xs, letterSpacing: 1, textTransform: 'uppercase', fontFamily: fonts.mono, color: colors.mutedHi }}
          >
            {label}
          </Text>
          {!touched && !!tag && (
            <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.sm, paddingHorizontal: SPACE.xs, paddingVertical: 1 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.muted }}>
                {tag}
              </Text>
            </View>
          )}
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.mono, fontWeight: '700', letterSpacing: -0.3, color: touched ? colors.white : colors.muted }}>
            {big}
            {unit ? <Text style={{ fontSize: SIZE.xs, fontWeight: '500' }}> {unit}</Text> : null}
          </Text>
          {touched && !!trailing && (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.em }}>
              {trailing}
            </Text>
          )}
        </View>
        <View style={{ height: TRACK_H, marginTop: 2 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
          {ticks}
          <View
            style={{
              position: 'absolute',
              bottom: 0,
              left: w / 2 - 1,
              width: 2,
              height: 24,
              backgroundColor: touched ? colors.em : colors.mutedHi,
            }}
          />
        </View>
      </View>
    </GestureDetector>
  );
}
