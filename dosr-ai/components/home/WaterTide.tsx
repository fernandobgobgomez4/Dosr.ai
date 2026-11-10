// Water tide — Home v2's water card (home lab, 10-28). A full-width tank whose
// level is today's water, drawn as water: two wave layers sliding at different
// speeds over a deepening body. The dashed line is where the pace (wake→bed,
// the same one the water nudges use) says you should be by now; when you're
// behind, the gap above the water tints amber. + logs the first water button,
// − takes the last drink back off (a mis-tap shouldn't need the Water page).
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, TYPE, TEXT_SCALE_CAP, waterColor, waterTint } from '../../lib/theme';
import { useDepth } from '../../lib/depth';
import { haptic } from '../../lib/haptics';
import { useWater } from '../../lib/water';
import { stopLoop, useCalmMotion } from '../../lib/useCalmMotion';

const BEHIND = '#f59e0b';
const TANK_H = 96;

/** A periodic wave strip: `w` wide (two wavelengths more than the tank), crest at y = amp. */
function wavePath(w: number, amp: number, len: number, h: number) {
  let d = `M0 ${h} L0 ${amp}`;
  for (let x = 0; x <= w; x += 3) d += ` L${x} ${(amp + amp * Math.sin((x / len) * Math.PI * 2)).toFixed(2)}`;
  return `${d} L${w} ${h} Z`;
}

function Wave({ width, len, amp, color, period, reverse, opacity = 1 }: { width: number; len: number; amp: number; color: string; period: number; reverse?: boolean; opacity?: number }) {
  // The drift is an idle loop: it holds still in Low Power Mode / Reduce Motion.
  const calm = useCalmMotion();
  const x = useSharedValue(0);
  useEffect(() => {
    if (calm) {
      stopLoop(x, 0);
      return;
    }
    x.value = 0;
    x.value = withRepeat(withTiming(1, { duration: period, easing: Easing.linear }), -1, false);
  }, [calm, period, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: reverse ? -len + len * x.value : -len * x.value }] }));
  const w = width + len * 2;
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: w, height: amp * 2 + 2, opacity }, style]}>
      <Svg width={w} height={amp * 2 + 2}>
        <Path d={wavePath(w, amp, len, amp * 2 + 2)} fill={color} />
      </Svg>
    </Animated.View>
  );
}

export function WaterTide() {
  const { colors } = useTheme();
  const depth = useDepth();
  const reduced = useReducedMotion();
  const { totalOz, goalOz, expected, behindOz, plan, log, remove, lastDrink } = useWater();
  const [w, setW] = React.useState(0);
  const frac = goalOz > 0 ? Math.min(1, totalOz / goalOz) : 0;
  const paceFrac = goalOz > 0 ? Math.min(1, expected / goalOz) : 0;
  const done = totalOz >= goalOz && goalOz > 0;
  const behindN = Math.round(behindOz);
  const behind = !done && behindN >= 1;
  // Home steps by the SMALLEST water button (the first is often a 24 oz bottle; too big a step here).
  const addOz = plan.buttons?.length ? Math.min(...plan.buttons.map((b) => b.oz).filter((x) => x > 0)) || 8 : 8;

  // A small slosh when a drink is logged.
  const slosh = useSharedValue(0);
  const sloshStyle = useAnimatedStyle(() => ({ transform: [{ skewY: `${slosh.value}deg` }] }));
  const add = () => {
    haptic('light');
    log(addOz);
    if (!reduced) slosh.value = withSequence(withTiming(-2.4, { duration: 160 }), withTiming(1.5, { duration: 220 }), withTiming(0, { duration: 320 }));
  };
  const undo = () => {
    if (!lastDrink) return;
    haptic('light');
    remove(lastDrink.t);
  };

  const level = TANK_H * frac;
  return (
    <View style={[styles.card, depth.card, { borderColor: colors.border }]}>
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: waterColor() }]}>Water</Text>
        <View style={styles.btns}>
          {lastDrink && (
            <Pressable
              onPress={undo}
              hitSlop={6}
              accessibilityLabel={`Remove the last ${Math.round(lastDrink.oz)} oz`}
              style={[styles.add, { backgroundColor: 'transparent', borderColor: colors.border }]}
            >
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.addText, { color: colors.mutedHi }]}>− {Math.round(lastDrink.oz)}</Text>
            </Pressable>
          )}
          <Pressable onPress={add} hitSlop={6} style={[styles.add, { backgroundColor: waterTint(0.14), borderColor: waterTint(0.32) }]}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.addText, { color: waterColor() }]}>+ {addOz} oz</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.top}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.oz, { color: waterColor() }]}>
          {Math.round(totalOz)} <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.ozUnit, { color: colors.mutedHi }]}>/ {Math.round(goalOz)} oz</Text>
        </Text>
        <View style={{ alignItems: 'flex-end' }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.pace, { color: behind ? BEHIND : waterColor() }]}>
            {done ? 'Goal hit' : behind ? `${behindN} oz behind pace` : 'On pace'}
          </Text>
          {!done && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.mono, { color: colors.mutedHi }]}>pace {Math.round(expected)} oz by now</Text>}
        </View>
      </View>

      <Animated.View
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        style={[styles.tank, { backgroundColor: '#0b0b0f', borderColor: colors.border }, sloshStyle]}
      >
        {behind && (
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: level, height: Math.max(0, TANK_H * (paceFrac - frac)), backgroundColor: 'rgba(245,158,11,0.07)' }} />
        )}
        {w > 0 && frac > 0 && (
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: level + 6 }}>
            <Svg width={w} height={level + 6} style={StyleSheet.absoluteFill}>
              <Defs>
                <LinearGradient id="deep" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#0e7490" />
                  <Stop offset="1" stopColor="#082f3a" />
                </LinearGradient>
              </Defs>
              <Rect x={0} y={6} width={w} height={level} fill="url(#deep)" />
            </Svg>
            <Wave width={w} len={92} amp={3} color="#155e75" period={6200} reverse opacity={0.8} />
            <Wave width={w} len={64} amp={3} color="#0e7490" period={3600} />
          </View>
        )}
        {/* The pace line is drawn in SVG: a dashed border on one side of a View doesn't render on iOS. */}
        {!done && goalOz > 0 && w > 0 && (
          <Svg width={w} height={TANK_H} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Line
              x1={0}
              x2={w}
              y1={TANK_H * (1 - paceFrac)}
              y2={TANK_H * (1 - paceFrac)}
              stroke={behind ? BEHIND : '#a1a1aa'}
              strokeWidth={1.5}
              strokeDasharray={[4, 4]}
            />
          </Svg>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 14 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  btns: { flexDirection: 'row', gap: 6 },
  add: { borderWidth: 1, borderRadius: 9, paddingVertical: 6, paddingHorizontal: 11 },
  addText: { fontSize: 12, fontWeight: '800', fontFamily: fonts.extrabold },
  top: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 6 },
  oz: { fontSize: 28, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: -1.1 },
  ozUnit: { fontSize: 12, fontWeight: '500', fontFamily: fonts.mono, letterSpacing: 0 },
  pace: { fontSize: 12, fontWeight: '700', fontFamily: fonts.bold },
  mono: { fontSize: 10, fontFamily: fonts.mono, marginTop: 3 },
  tank: { height: TANK_H, borderRadius: 12, borderWidth: 1, marginTop: 10, overflow: 'hidden' },
});
