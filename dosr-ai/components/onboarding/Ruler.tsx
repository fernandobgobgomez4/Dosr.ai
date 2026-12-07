// A drag ruler for onboarding numbers (lab 1GuXqoitMzYK85mf9fYtEh, his 12-06 pick: "quick taps").
// Drag the tape sideways, one tick = one step; the needle stays in the middle. Until it's set the
// value is a preset (an average, or nothing yet), drawn muted with a small tag ("avg", "optional");
// the first drag, typed number or tap makes it theirs and turns it white with an emerald needle.
//
// The pan only claims sideways drags (activeOffsetX / failOffsetY), so the screen still scrolls
// under a thumb that moves up and down. Screen readers get an adjustable control: swipe up/down
// to step it, and "activate" to type it (or, not typeable, to keep the number shown).
//
// 12-06 round 2 (his ask, weight "has a lotta range"): a flick keeps the tape spinning and slows to
// a stop (withDecay, like the iOS timer wheel), so one flick gets anyone close and a small drag
// fine-tunes it. Reduce Motion = no spin, the tape stops under the thumb. And `typeable`: tap the
// number to type it, for the far ends of the range and for anyone who'd rather type. A typed number
// counts as soon as it's in range (iOS's number pad has no return key, and Continue lives outside
// the field), and is clamped on blur. Not typeable (feet + inches): tapping the number keeps it as
// theirs, so someone who really is the average never has to drag away and back.
import React, { useCallback, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { cancelAnimation, runOnJS, useAnimatedReaction, useReducedMotion, useSharedValue, withDecay } from 'react-native-reanimated';
import { Pressable } from '../Pressable';
import { AppTextInput, fieldStyle } from '../Input';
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
  typeable,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  /** Set (dragged, typed or tapped): white value, emerald needle, no tag. */
  touched: boolean;
  /** The muted tag shown while untouched ("avg", "optional"). */
  tag?: string;
  /** The value as shown, e.g. "5'9\"" or "185". */
  big: string;
  unit?: string;
  /** Right of the value once touched, e.g. the goal weight's "-15 lb". */
  trailing?: string;
  /** Tap the number to type it (whole numbers in the ruler's own unit). */
  typeable?: boolean;
  onChange: (v: number) => void;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const [w, setW] = useState(0);
  const [typing, setTyping] = useState<string | null>(null);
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
  // The tape's travel in px, never reset: each whole step it crosses nudges the value by one, so a
  // value changed from outside (sex, units) never makes the tape jump. Past an end, nudges are no-ops.
  const offset = useSharedValue(0);
  const from = useSharedValue(0);
  // Stable, so the UI-thread reaction is built once, not on every step's re-render.
  const setRef = useRef(set);
  setRef.current = set;
  const nudge = useCallback((d: number) => setRef.current(last.current + d), []);
  useAnimatedReaction(
    () => Math.round(-offset.value / PITCH),
    (step, prev) => {
      if (prev !== null && step !== prev) runOnJS(nudge)(step - prev);
    },
    [nudge],
  );

  const pan = Gesture.Pan()
    .activeOffsetX([-6, 6])
    .failOffsetY([-12, 12])
    .onBegin(() => {
      // A touch stops a spinning tape where it is.
      cancelAnimation(offset);
      from.value = offset.value;
    })
    .onUpdate((e) => {
      offset.value = from.value + e.translationX;
    })
    .onEnd((e) => {
      if (!reduced) offset.value = withDecay({ velocity: e.velocityX, deceleration: 0.996 });
    });

  // Always reports, even when it equals what's shown: typing "30" over the average 30 makes it theirs.
  const keep = (v: number, buzz = true) => {
    last.current = v;
    if (buzz) haptic('tick');
    onChange(v);
  };
  const typed = (t: string) => {
    const digits = t.replace(/[^0-9]/g, '').slice(0, 3);
    setTyping(digits);
    const n = Number(digits);
    if (digits && n >= min && n <= max) keep(n, false); // the keyboard already clicks
  };
  const commit = () => {
    if (typing === null) return;
    const n = Number(typing);
    setTyping(null);
    if (typing && n > 0) keep(clamp(n));
  };
  const openTyping = () => {
    haptic('light');
    setTyping(String(value));
  };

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
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
        onAccessibilityAction={(e) => {
          const a = e.nativeEvent.actionName;
          if (a === 'activate') {
            if (typeable) openTyping();
            else keep(value);
          }
          else set(last.current + (a === 'increment' ? 1 : -1));
        }}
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
          {typing !== null ? (
            <AppTextInput
              value={typing}
              onChangeText={typed}
              onSubmitEditing={commit}
              onBlur={commit}
              autoFocus
              selectTextOnFocus
              keyboardType="number-pad"
              returnKeyType="done"
              maxLength={3}
              accessibilityLabel={`${label}${unit ? ` in ${unit}` : ''}`}
              style={{ ...fieldStyle(colors, 'number'), paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm, minWidth: 72, textAlign: 'right' }}
            />
          ) : (
            <Pressable
              onPress={typeable ? openTyping : () => keep(value)}
              accessibilityRole="button"
              accessibilityLabel={typeable ? `Type your ${label.toLowerCase()}` : `Keep ${big} as your ${label.toLowerCase()}`}
              hitSlop={8}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.mono, fontWeight: '700', letterSpacing: -0.3, color: touched ? colors.white : colors.muted }}>
                {big}
                {unit ? <Text style={{ fontSize: SIZE.xs, fontWeight: '500' }}> {unit}</Text> : null}
              </Text>
            </Pressable>
          )}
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
