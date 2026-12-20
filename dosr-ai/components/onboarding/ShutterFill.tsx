// Building your plan's loader (D8, his pick L1-A from lab SQWRKKcTUPFEVjCSoFom4n, 12-18): the app's
// shutter mark (components/onboarding/Shutter.tsx: same blade, disc and dot) with the accent rising
// inside its six blades, one pour per ticked row, on the rows' own timing. At full the dot lights.
// The exit is the existing ShutterFinale, unchanged. Only this screen uses it for now: the small
// ShutterLoader spinners stay as they are (C147 is still his call).
// Reduce Motion: the mark is full and lit from the start, as ShutterLoader is today.
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, G, Path } from 'react-native-svg';
import { useTheme } from '../../lib/ThemeContext';
import { MOTION } from '../../lib/motion';
import { BLADE, DIM, DISC } from './Shutter';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
// The J card's pour: 260 ms plus 18 ms a step, over a cup's 8 steps.
const POUR_MS = MOTION.character.pour.ms + MOTION.character.pour.msPerOz * 8;
let seq = 0;

/** `rows` pours, the first at `start` ms and each `every` ms after (Building your plan's Reveal timing). */
export function ShutterFill({ size, rows, start, every }: { size: number; rows: number; start: number; every: number }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const [id] = useState(() => `shutter-fill-${++seq}`);
  // One clock for the whole fill (ms since the screen arrived). Each row's pour overlaps the next
  // (a pour outlasts the rows' spacing), so the level is the sum of every row's own eased pour.
  const end = start + every * Math.max(0, rows - 1) + POUR_MS;
  const t = useSharedValue(reduced ? end : 0);
  useEffect(() => {
    t.value = reduced || rows < 1 ? end : withTiming(end, { duration: end, easing: Easing.linear });
  }, [reduced, rows, end, t]);
  const em = colors.em;
  const emHi = colors.emHi;
  // The liquid's top: from the box's bottom (338) to its top, with a soft wave that calms as it fills
  // and is flat at full. The wave's phase moves with the level, so it ripples as it rises.
  const liquid = useAnimatedProps(() => {
    const n = Math.max(1, rows);
    let L = 0;
    for (let i = 0; i < n; i++) {
      const p = Math.min(1, Math.max(0, (t.value - start - i * every) / POUR_MS));
      L += (1 - (1 - p) ** 3) / n;
    }
    if (rows < 1 || t.value >= end) L = 1;
    const y = 338 - 676 * L;
    const amp = L > 0 && L < 1 ? 16 * (1 - L) + 6 : 0;
    const ph = L * 18;
    let d = `M-340 ${y.toFixed(1)}`;
    for (let i = 1; i <= 24; i++) {
      const x = -340 + (680 * i) / 24;
      d += ` L${x.toFixed(1)} ${(y + Math.sin((i / 24) * Math.PI * 2.4 + ph) * amp).toFixed(1)}`;
    }
    return { d: `${d} V340 H-340Z` };
  });
  // The lit dot fades in over the dim one: an animated opacity, which every platform's SVG takes
  // (an animated fill colour never updated on web).
  const dot = useAnimatedProps(() => ({ opacity: t.value >= end ? 1 : 0 }));
  return (
    // The label sits on a View, as ShutterLoader's does: react-native-svg's Svg drops it on some platforms.
    <View accessible accessibilityRole="image" accessibilityLabel="Building your plan">
    <Svg width={size} height={size} viewBox="-340 -340 680 680">
      <Defs>
        <ClipPath id={id}>
          {[0, 1, 2, 3, 4, 5].map((k) => (
            <Path key={k} d={BLADE} transform={`rotate(${k * 60})`} />
          ))}
        </ClipPath>
      </Defs>
      {[0, 1, 2, 3, 4, 5].map((k) => (
        <Path key={k} d={BLADE} transform={`rotate(${k * 60})`} fill={DIM} />
      ))}
      <G clipPath={`url(#${id})`}>
        <AnimatedPath animatedProps={liquid} fill={em} />
      </G>
      <Circle r={85} fill={DISC} />
      <Circle r={26} fill={DIM} />
      <AnimatedCircle r={26} fill={emHi} animatedProps={dot} />
    </Svg>
    </View>
  );
}
