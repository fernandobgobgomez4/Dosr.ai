// A sheet's liquid surface (E5 "Fill", his pick C135; lab Fmg8ME37dAKRC2sX1xNWng): as the sheet rises,
// its top edge sloshes like the water card's level and settles flat. Drawn in the sheet's own fill and
// border just above its top edge, inside the sheet's moving view, so it rides the rise. Tapered to
// nothing at the rounded corners; flat (and not drawn) once settled. Reduce Motion: never drawn.
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { MOTION } from '../lib/motion';
import { RADIUS } from '../lib/theme';

const APath = Animated.createAnimatedComponent(Path);
const N = 32; // points along the edge
const ROOM = MOTION.arrive.surfaceAmp + 2; // pt above the sheet's top edge the svg reaches
const W = 1000; // viewBox width, stretched to the sheet's (the stroke doesn't scale)

export function SheetSurface({ fill, line, lineWidth = 1 }: { fill: string; line: string; lineWidth?: number }) {
  const reduced = useReducedMotion();
  const t = useSharedValue(reduced ? 1 : 0);
  // The wave lives between the rounded corners: its ends sit RADIUS.sheet in from each side, so the
  // corners keep their curve (in viewBox units, from the sheet's measured width).
  const [inset, setInset] = useState(0.06 * W);
  useEffect(() => {
    if (!reduced) t.value = withTiming(1, { duration: MOTION.arrive.surfaceMs, easing: Easing.out(Easing.quad) });
  }, [reduced, t]);
  const props = useAnimatedProps(() => {
    const amp = MOTION.arrive.surfaceAmp * (1 - t.value);
    const phase = t.value * 9;
    const span = W - inset * 2;
    let d = `M${inset} ${ROOM}`;
    for (let i = 0; i <= N; i++) {
      const x = inset + (span * i) / N;
      const taper = Math.sin((Math.PI * i) / N);
      // Only ever above the edge: the sheet's own top border is the trough.
      const y = ROOM - amp * taper * taper * (0.5 + 0.5 * Math.sin((i / N) * Math.PI * 2.2 + phase));
      d += ` L${x.toFixed(1)} ${y.toFixed(2)}`;
    }
    return { d: d + ` Z` };
  });
  const shown = useAnimatedStyle(() => ({ opacity: t.value < 0.995 ? 1 : 0 }));
  if (reduced) return null;
  return (
    <Animated.View
      pointerEvents="none"
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0) setInset((RADIUS.sheet / w) * W);
      }}
      style={[styles.wrap, { top: -ROOM + lineWidth, height: ROOM }, shown]}
    >
      <View style={StyleSheet.absoluteFill}>
        <Svg width="100%" height={ROOM} viewBox={`0 0 ${W} ${ROOM}`} preserveAspectRatio="none">
          <APath animatedProps={props} fill={fill} stroke={line} strokeWidth={lineWidth} vectorEffect="non-scaling-stroke" />
        </Svg>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0 },
});
