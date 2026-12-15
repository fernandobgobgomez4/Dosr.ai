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
//
// E17 (12-09, a tester: "gets stuck every once in a while"). The tape used to move only when JS
// re-rendered: every step re-drew the ticks around the new value, through a re-render of the whole
// onboarding screen and a draft save, so on a busy phone the tape froze and then jumped. Now the
// tape is a strip translated on the UI thread from `pos` (the needle's value, fractional while it
// moves), so it follows the thumb whatever JS is doing; JS hears each whole step, as before. A
// flick decays inside the range (no invisible spin past an end) and settles on a tick. And typing
// wasn't discoverable: a typeable number has the dotted "tap me" underline (as on a glossary word;
// dotted and emerald on iOS, plain in the text colour on Android) and a small "tap to type" under
// it until the ruler is set (the line keeps its room after, so nothing moves under the thumb).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDecay,
  withTiming,
} from 'react-native-reanimated';
import { Pressable } from '../Pressable';
import { AppTextInput, fieldStyle } from '../Input';
import { useTheme } from '../../lib/ThemeContext';
import { haptic } from '../../lib/haptics';
import { MOTION } from '../../lib/motion';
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
  // The needle's value on the UI thread: fractional while the tape moves, whole once it settles.
  const pos = useSharedValue(clamp(value));
  const lastX = useSharedValue(0);
  const set = (v: number) => {
    const next = clamp(v);
    if (next === last.current) return;
    last.current = next;
    pos.value = next;
    haptic('tick');
    onChange(next);
  };
  // Each whole step the tape crosses (from the UI thread). Stable, so the reaction is built once.
  const stepRef = useRef<(v: number) => void>(() => undefined);
  stepRef.current = (v: number) => {
    if (v === last.current) return;
    last.current = v;
    haptic('tick');
    onChange(v);
  };
  const onStep = useCallback((v: number) => stepRef.current(v), []);
  useAnimatedReaction(
    () => Math.round(pos.value),
    (step, prev) => {
      if (prev !== null && step !== prev) runOnJS(onStep)(step);
    },
    [onStep],
  );
  // A value changed from outside moves the tape to it: the average for the sex picked (while
  // untouched), or a new range (units). Never mid-drag: neither can change under a finger.
  useEffect(() => {
    if (!touched) {
      cancelAnimation(pos);
      pos.value = clamp(value);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, touched]);
  useEffect(() => {
    cancelAnimation(pos);
    pos.value = clamp(last.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [min, max]);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-6, 6])
        .failOffsetY([-12, 12])
        .onBegin(() => {
          // A touch stops a spinning tape where it is.
          cancelAnimation(pos);
          lastX.value = 0;
        })
        .onUpdate((e) => {
          // Each move from the last one, clamped: an overshoot past an end is thrown away, so the
          // tape answers the moment the thumb turns back.
          pos.value = Math.max(min, Math.min(max, pos.value - (e.translationX - lastX.value) / PITCH));
          lastX.value = e.translationX;
        })
        .onEnd((e) => {
          if (reduced) {
            pos.value = Math.round(pos.value);
            return;
          }
          pos.value = withDecay({ velocity: -e.velocityX / PITCH, deceleration: 0.996, clamp: [min, max] }, (done) => {
            if (done) pos.value = withTiming(Math.round(pos.value), { duration: MOTION.duration.fast });
          });
        })
        .onFinalize((_e, success) => {
          // A touch that never became a drag (a tap, a page scroll) after stopping a spin: back onto a tick.
          if (!success) pos.value = reduced ? Math.round(pos.value) : withTiming(Math.round(pos.value), { duration: MOTION.duration.fast });
        }),
    [reduced, min, max, pos, lastX],
  );

  // The strip: every tick of the range, drawn once (a few hundred at most); only the UI thread
  // slides it, so nothing JS draws depends on the live value and a frozen JS thread can't freeze it.
  const ticks = useMemo(() => {
    const out: React.ReactNode[] = [];
    if (!w) return out;
    for (let v = min; v <= max; v++) {
      const major = v % 5 === 0;
      out.push(
        <View
          key={v}
          style={{
            position: 'absolute',
            bottom: 0,
            left: (v - min) * PITCH,
            width: major ? 1.5 : 1,
            height: major ? 16 : 9,
            backgroundColor: major ? colors.mutedHi : colors.borderHi,
          }}
        />,
      );
    }
    return out;
  }, [w, min, max, colors.mutedHi, colors.borderHi]);
  const strip = useAnimatedStyle(() => ({ transform: [{ translateX: w / 2 - (pos.value - min) * PITCH }] }), [w, min]);

  // Always reports, even when it equals what's shown: typing "30" over the average 30 makes it theirs.
  const keep = (v: number, buzz = true) => {
    last.current = v;
    cancelAnimation(pos);
    pos.value = v;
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
    setTyping(String(clamp(Math.round(pos.value))));
  };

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
            else keep(clamp(Math.round(pos.value)));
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
              onPress={typeable ? openTyping : () => keep(clamp(Math.round(pos.value)))}
              accessibilityRole="button"
              accessibilityLabel={typeable ? `Type your ${label.toLowerCase()}` : `Keep ${big} as your ${label.toLowerCase()}`}
              hitSlop={8}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.mono, fontWeight: '700', letterSpacing: -0.3, color: touched ? colors.white : colors.muted }}>
                {/* Typeable: the dotted "tap me" underline (as on a glossary word), number only. */}
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={
                    typeable
                      ? {
                          textDecorationLine: 'underline',
                          textDecorationColor: colors.em,
                          ...(Platform.OS === 'ios' ? { textDecorationStyle: 'dotted' as const } : null),
                        }
                      : undefined
                  }
                >
                  {big}
                </Text>
                {unit ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontWeight: '500' }}> {unit}</Text> : null}
              </Text>
              {typeable && (
                // Keeps its room once set (just hidden), so the card never shrinks under a thumb.
                <Text
                  maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  importantForAccessibility="no"
                  accessibilityElementsHidden
                  style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.muted, textAlign: 'right', opacity: touched ? 0 : 1 }}
                >
                  tap to type
                </Text>
              )}
            </Pressable>
          )}
          {touched && !!trailing && (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.em }}>
              {trailing}
            </Text>
          )}
        </View>
        <View style={{ height: TRACK_H, marginTop: 2 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
          <Animated.View style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, width: (max - min + 1) * PITCH }, strip]}>{ticks}</Animated.View>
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
