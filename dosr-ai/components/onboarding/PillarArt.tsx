// The three pillar drawings on onboarding's "What are you here for?" cards.
// Each rests idle and plays once when its card is picked: plates slide onto
// the bar (BarbellLoader's look), the plate's macro rings draw in with a water
// drop (protein Crimson, carbs amber, fat violet, water's colour, as on Today), and the syringe
// fills to the mark (SyringeBody's look).
import React, { useEffect } from 'react';
import { MOTION } from '../../lib/motion';
import { View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../../lib/ThemeContext';
import { MACRO, waterColor } from '../../lib/theme';
import type { Pillar } from '../../lib/profile';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);
const W = 64;
const H = 44;
const STEEL = '#8a8a93';
const PLATE = '#26262d';

function usePick(on: boolean, delay = 0) {
  const p = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    p.value = withDelay(on ? delay : 0, withTiming(on ? 1 : 0, { duration: 600 }));
  }, [on, delay, p]);
  return p;
}

function Barbell({ on }: { on: boolean }) {
  const { colors } = useTheme();
  const p = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    p.value = on ? withSpring(1, MOTION.character.pillar) : withTiming(0, { duration: 250 });
  }, [on, p]);
  const left = useAnimatedStyle(() => ({ transform: [{ translateX: -26 * (1 - p.value) }] }));
  const right = useAnimatedStyle(() => ({ transform: [{ translateX: 26 * (1 - p.value) }] }));
  const plate = { width: 6, height: 26, borderRadius: 1.5, backgroundColor: PLATE, borderWidth: 1, borderColor: colors.em };
  const collar = { width: 4, height: 18, borderRadius: 1, backgroundColor: PLATE };
  return (
    <View style={{ width: W, height: H, justifyContent: 'center', overflow: 'hidden' }}>
      <View style={{ position: 'absolute', left: 4, right: 4, height: 2.4, borderRadius: 1.2, backgroundColor: STEEL }} />
      <Animated.View style={[{ position: 'absolute', left: 12, flexDirection: 'row', alignItems: 'center', gap: 0.5 }, left]}>
        <View style={plate} />
        <View style={collar} />
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', right: 12, flexDirection: 'row', alignItems: 'center', gap: 0.5 }, right]}>
        <View style={collar} />
        <View style={plate} />
      </Animated.View>
    </View>
  );
}

function Ring({ r, color, width, p }: { r: number; color: string; width: number; p: SharedValue<number> }) {
  const len = 2 * Math.PI * r;
  const props = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - p.value) }));
  return (
    <AnimatedCircle
      cx={26}
      cy={22}
      r={r}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeDasharray={`${len} ${len}`}
      strokeLinecap="round"
      transform="rotate(-90 26 22)"
      animatedProps={props}
    />
  );
}

// The app's macro colours (protein Crimson, carbs Amber, fat Violet) and water's part colour,
// so the plate reads like Today's (C4 #41).
function Plate({ on }: { on: boolean }) {
  const a = usePick(on, 0);
  const b = usePick(on, 150);
  const c = usePick(on, 300);
  const drop = usePick(on, 350);
  const dropProps = useAnimatedProps(() => ({ fillOpacity: drop.value }));
  return (
    <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <Circle cx={26} cy={22} r={17} fill="none" stroke={PLATE} strokeWidth={5} />
      <Ring r={17} width={5} color={MACRO.p} p={a} />
      <Ring r={11} width={4} color={MACRO.c} p={b} />
      <Ring r={6} width={3.5} color={MACRO.f} p={c} />
      <AnimatedPath d="M54 12c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12z" fill={waterColor()} animatedProps={dropProps} />
    </Svg>
  );
}

function Syringe({ on }: { on: boolean }) {
  const { colors } = useTheme();
  const p = usePick(on);
  // A transform, not width: no layout pass on every frame (C4 #40). Grows from the needle end.
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: 0.08 + 0.92 * p.value }] }));
  return (
    <View style={{ width: W, height: H, flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ width: 9, height: 4, borderRadius: 1, backgroundColor: STEEL }} />
      <View style={{ width: 34, height: 14, borderRadius: 3, borderWidth: 1.6, borderColor: STEEL, padding: 1.5 }}>
        <Animated.View style={[{ width: '100%', height: '100%', borderRadius: 2, backgroundColor: colors.em, opacity: 0.85, transformOrigin: 'left' }, fill]} />
      </View>
      <View style={{ width: 5, height: 4, backgroundColor: STEEL }} />
      <View style={{ width: 12, height: 1.2, backgroundColor: '#c4c4cc' }} />
    </View>
  );
}

export function PillarArt({ pillar, on }: { pillar: Pillar; on: boolean }) {
  if (pillar === 'lift') return <Barbell on={on} />;
  if (pillar === 'food') return <Plate on={on} />;
  return <Syringe on={on} />;
}
