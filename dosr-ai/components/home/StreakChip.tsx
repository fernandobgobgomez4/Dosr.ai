// Streak chip — Home v2's Ember (home lab, option A, 10-28). The Signature
// stroke from StreakFlame, small, inside a pill that is the same size lit or
// dormant, so the top bar never changes shape. Dormant: the stroke in a
// readable grey with the ember dot breathing. Lighting up inks the stroke in.
import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { stopLoop, useCalmMotion } from '../../lib/useCalmMotion';
import Svg, { Circle, Path } from 'react-native-svg';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { streakTier } from '../../lib/streak';
import { EMBER, INKS, SIG, SIG_LEN } from '../StreakFlame';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const EASE_INK = Easing.bezier(0.65, 0, 0.35, 1);
const FLAME = 22;
const STROKE = 7; // in the 100-unit box: ~1.5 px at 22 px

export function StreakChip({ count, onPress }: { count: number; onPress?: () => void }) {
  const { colors, themeKey } = useTheme();
  const reduced = useReducedMotion();
  // The breath and the sway are idle loops: they hold still in Low Power Mode / Reduce Motion.
  const calm = useCalmMotion();
  const lit = count > 0;
  const ink = lit ? INKS[streakTier(count).min]?.[themeKey === 'light' ? 'light' : 'dark'] : null;

  const inked = useSharedValue(lit ? 1 : 0);
  const wasLit = useRef(lit);
  useEffect(() => {
    if (lit && !wasLit.current) {
      inked.value = 0;
      inked.value = reduced ? 1 : withTiming(1, { duration: 1250, easing: EASE_INK });
    } else {
      inked.value = lit ? 1 : 0;
    }
    wasLit.current = lit;
  }, [lit, reduced, inked]);
  const strokeProps = useAnimatedProps(() => ({ strokeDashoffset: SIG_LEN * (1 - inked.value) }));

  // Dormant only: the ember dot breathes.
  const breath = useSharedValue(1);
  useEffect(() => {
    if (lit || calm) {
      stopLoop(breath, 1);
      return;
    }
    breath.value = 1;
    breath.value = withRepeat(withTiming(0.45, { duration: 1600, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [lit, calm, breath]);
  const dotProps = useAnimatedProps(() => ({ opacity: breath.value }));
  const sway = useSharedValue(0);
  useEffect(() => {
    if (!lit || calm) {
      stopLoop(sway, 0.5);
      return;
    }
    sway.value = 0;
    sway.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [lit, calm, sway]);
  const swayStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${-1.4 + 2.8 * sway.value}deg` }] }));

  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={lit ? `${count}-day streak` : 'No streak yet'}
      style={[
        styles.chip,
        lit
          ? { backgroundColor: colors.card, borderColor: colors.border }
          : { backgroundColor: 'transparent', borderColor: colors.border, borderStyle: 'dashed' },
      ]}
    >
      <Animated.View style={[{ width: FLAME, height: FLAME, transformOrigin: '50% 86%' }, swayStyle]}>
        <Svg width={FLAME} height={FLAME} viewBox="0 0 100 100">
          {ink ? (
            <>
              <AnimatedPath
                d={SIG}
                fill="none"
                stroke={ink.line}
                strokeWidth={STROKE}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={[SIG_LEN, SIG_LEN]}
                animatedProps={strokeProps}
              />
              <Circle cx={51.2} cy={82.2} r={3.9} fill={ink.heart} />
              <Circle cx={50} cy={86} r={6.6} fill={ink.heart} />
            </>
          ) : (
            <>
              <Path d={SIG} fill="none" stroke={colors.muted} strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" />
              <AnimatedCircle cx={50} cy={86} r={6.3} fill={EMBER} animatedProps={dotProps} />
            </>
          )}
        </Svg>
      </Animated.View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.num, { color: ink?.num ?? colors.mutedHi }]}>{count}</Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.unit, { color: colors.mutedHi }]}>{count === 1 ? 'day' : 'days'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.xs,
    height: 34,
    paddingLeft: SPACE.sm,
    paddingRight: SPACE.md,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  num: { fontSize: SIZE.md, fontFamily: fonts.extrabold, letterSpacing: -0.3 },
  unit: { fontSize: SIZE.xs, fontFamily: fonts.bold, letterSpacing: 0.7, textTransform: 'uppercase' },
});
