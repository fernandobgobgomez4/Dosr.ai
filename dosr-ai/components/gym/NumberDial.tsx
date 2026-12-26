// A number you drag: the tape of numbers slides under a fixed window, one number per notch. Tap a number
// beside the window to jump to it; tap the window to type any number (his 12-25: no fixed row of boxes, 8 sets
// must be as easy as 3). The tape runs on the UI thread; the value is saved once it settles, not per notch.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, runOnJS, useAnimatedReaction, useAnimatedStyle, useReducedMotion, useSharedValue, withDecay, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { AppTextInput } from '../Input';
import { useTheme } from '../../lib/ThemeContext';
import { haptic } from '../../lib/haptics';
import { MOTION } from '../../lib/motion';
import { inkOn } from '../nutrition/kit';
import { fonts, RADIUS, SIZE, TEXT_SCALE_CAP } from '../../lib/theme';

const PITCH = 46;
const BOX = 54;
const H = 52;
const SIDE = 12; // numbers drawn each side of the window

export function NumberDial({ value, min, max, color, bg, label, onChange }: { value: number; min: number; max: number; color: string; /** The surface behind, for the soft ends. */ bg: string; label: string; onChange: (v: number) => void }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const [w, setW] = useState(0);
  const [near, setNear] = useState(value); // the numbers drawn are around this one
  const [typing, setTyping] = useState<string | null>(null);
  const pos = useSharedValue(value);
  const from = useSharedValue(value);
  const sent = useRef(value);
  const before = useRef(value); // the number when typing began: clearing the field goes back to it

  useEffect(() => {
    if (value === sent.current) return;
    sent.current = value;
    cancelAnimation(pos);
    pos.value = value;
    setNear(value);
  }, [value, pos]);

  const onStep = useCallback((v: number) => { haptic('tick'); setNear(v); }, []);
  useAnimatedReaction(() => Math.round(pos.value), (v, was) => { if (was !== null && v !== was) runOnJS(onStep)(v); }, [onStep]);

  const saveRef = useRef(onChange);
  saveRef.current = onChange;
  const save = useCallback((v: number) => {
    if (v === sent.current) return;
    sent.current = v;
    saveRef.current(v);
  }, []);
  const typeIt = useCallback(() => { haptic('light'); before.current = sent.current; setTyping(''); }, []);

  const gesture = useMemo(() => {
    const settle = (to: number) => {
      'worklet';
      const v = Math.max(min, Math.min(max, Math.round(to)));
      pos.value = withTiming(v, { duration: reduced ? 1 : MOTION.duration.fast });
      runOnJS(save)(v);
    };
    const pan = Gesture.Pan()
      .activeOffsetX([-5, 5])
      .failOffsetY([-14, 14])
      .onStart(() => { cancelAnimation(pos); from.value = pos.value; })
      .onUpdate((e) => { pos.value = Math.max(min - 0.35, Math.min(max + 0.35, from.value - e.translationX / PITCH)); })
      .onEnd((e) => {
        const v = -e.velocityX / PITCH;
        if (reduced || Math.abs(v) < 3) { settle(pos.value); return; }
        pos.value = withDecay({ velocity: v, deceleration: 0.993, clamp: [min, max] }, (done) => { if (done) settle(pos.value); });
      });
    const tap = Gesture.Tap().maxDistance(8).onEnd((e) => {
      const off = Math.round((e.x - w / 2) / PITCH);
      if (off === 0) runOnJS(typeIt)();
      else settle(Math.round(pos.value) + off);
    });
    return Gesture.Exclusive(pan, tap);
  }, [min, max, reduced, w, pos, from, save, typeIt]);

  const strip = useAnimatedStyle(() => ({ transform: [{ translateX: w / 2 - PITCH / 2 - pos.value * PITCH }] }), [w]);
  const inner = useAnimatedStyle(() => ({ transform: [{ translateX: BOX / 2 - PITCH / 2 - pos.value * PITCH }] }));
  const nums = useMemo(() => {
    const out: number[] = [];
    for (let v = Math.max(min, near - SIDE); v <= Math.min(max, near + SIDE); v++) out.push(v);
    return out;
  }, [near, min, max]);
  const tape = (on: boolean) => nums.map((v) => (
    <Text key={v} maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ position: 'absolute', left: v * PITCH, width: PITCH, top: 0, lineHeight: H, textAlign: 'center', fontSize: on ? SIZE.xl : SIZE.lg, fontFamily: fonts.mono, fontWeight: '700', color: on ? inkOn(color) : colors.mutedHi }}>{v}</Text>
  ));
  // Saved as it's typed: a phone's number pad has no return key, and tapping Done takes the field away before it blurs.
  const onType = (t: string) => {
    const d = t.replace(/[^0-9]/g, '').slice(0, 3);
    setTyping(d);
    save(Number(d) > 0 ? Math.max(min, Math.min(max, Number(d))) : before.current);
  };
  const commit = () => {
    const n = Number(typing);
    setTyping(null);
    if (!typing || !(n > 0)) return;
    const v = Math.max(min, Math.min(max, n));
    cancelAnimation(pos);
    pos.value = v;
    setNear(v);
    save(v);
  };

  return (
    <View style={{ flex: 1, height: H }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <GestureDetector gesture={gesture} touchAction="pan-y">
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ min, max, now: value }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
          onAccessibilityAction={(e) => {
            const a = e.nativeEvent.actionName;
            if (a === 'activate') { typeIt(); return; }
            const v = Math.max(min, Math.min(max, value + (a === 'increment' ? 1 : -1)));
            pos.value = v;
            setNear(v);
            save(v);
          }}
          style={{ flex: 1, overflow: 'hidden' }}
        >
          {w > 0 ? (
            <>
              <Animated.View style={[{ position: 'absolute', left: 0, top: 0 }, strip]}>{tape(false)}</Animated.View>
              <Svg pointerEvents="none" width={w} height={H} style={{ position: 'absolute' }}>
                <Defs>
                  <LinearGradient id="dl" x1="0" x2="1" y1="0" y2="0"><Stop offset="0" stopColor={bg} stopOpacity={1} /><Stop offset="1" stopColor={bg} stopOpacity={0} /></LinearGradient>
                  <LinearGradient id="dr" x1="0" x2="1" y1="0" y2="0"><Stop offset="0" stopColor={bg} stopOpacity={0} /><Stop offset="1" stopColor={bg} stopOpacity={1} /></LinearGradient>
                </Defs>
                <Rect x={0} y={0} width={w * 0.3} height={H} fill="url(#dl)" />
                <Rect x={w * 0.7} y={0} width={w * 0.3} height={H} fill="url(#dr)" />
              </Svg>
              <View pointerEvents="none" style={{ position: 'absolute', left: w / 2 - BOX / 2, top: 2, width: BOX, height: H - 4, borderRadius: RADIUS.md, backgroundColor: color, overflow: 'hidden' }}>
                <Animated.View style={[{ position: 'absolute', left: 0, top: -2 }, inner]}>{tape(true)}</Animated.View>
              </View>
            </>
          ) : null}
        </View>
      </GestureDetector>
      {typing !== null ? (
        <View style={{ position: 'absolute', left: w / 2 - BOX / 2 - 8, top: 0, width: BOX + 16, height: H, borderRadius: RADIUS.md, borderWidth: 2, borderColor: color, backgroundColor: colors.bg, justifyContent: 'center' }}>
          <AppTextInput autoFocus value={typing} placeholder={String(value)} placeholderTextColor={colors.muted} onChangeText={onType} onSubmitEditing={commit} onBlur={commit} keyboardType="number-pad" returnKeyType="done" maxLength={3} maxFontSizeMultiplier={TEXT_SCALE_CAP} accessibilityLabel={`${label}, type a number`} style={{ textAlign: 'center', fontSize: SIZE.xl, fontFamily: fonts.mono, color: colors.ink, padding: 0, width: '100%' }} />
        </View>
      ) : null}
    </View>
  );
}
