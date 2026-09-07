// Bounce — the universal press micro-interaction. A drop-in animated Pressable
// that springs down a touch on press and snaps back, with an optional haptic.
// This is the app's baseline "instant tactile feedback" primitive; swap a
// plain <Pressable> for <Bounce> on any action button to make taps feel alive.
//
// Intensity is tuned "a little more than subtle but still premium": a small
// 0.94 scale dip on a snappy spring — noticeable, never bouncy-cartoonish.
//
// For cases where you can't replace the Pressable (e.g. it already uses a
// pressed-function style, or it's a GestureDetector target), use the useBounce()
// hook instead and spread its handlers + style onto your own Animated.View.
import React from 'react';
import { Pressable, type PressableProps } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { haptic, type HapticIntensity } from '../lib/haptics';
import { MOTION } from '../lib/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// Snappy, premium spring — shared app-wide motion token (settles fast, minimal
// overshoot).
export const BOUNCE_SPRING = MOTION.spring.snappy;
const DEFAULT_SCALE = 0.94;

type BounceProps = Omit<PressableProps, 'style'> & {
  // Object style only (no pressed-function form — Bounce owns the press visual).
  style?: PressableProps['style'] extends infer S ? Exclude<S, (...args: any) => any> : never;
  scaleTo?: number;
  // Haptic fired on a completed press. Pass null to silence (e.g. destructive
  // actions that fire their own haptic, or rapidly-repeated controls).
  haptic?: HapticIntensity | null;
  children?: React.ReactNode;
};

export function Bounce({
  style,
  scaleTo = DEFAULT_SCALE,
  haptic: hapticStyle = 'light',
  onPress,
  onPressIn,
  onPressOut,
  children,
  ...rest
}: BounceProps) {
  const s = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));

  return (
    <AnimatedPressable
      onPressIn={(e) => {
        s.value = withSpring(scaleTo, BOUNCE_SPRING);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.value = withSpring(1, BOUNCE_SPRING);
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (hapticStyle) haptic(hapticStyle);
        onPress?.(e);
      }}
      style={[animStyle, style as object]}
      {...rest}
    >
      {children}
    </AnimatedPressable>
  );
}

// Hook form — for controls you can't swap to <Bounce>. Spread the handlers onto
// your Pressable and put `style` on an Animated.View wrapping the content.
export function useBounce(scaleTo = DEFAULT_SCALE) {
  const s = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return {
    style,
    onPressIn: () => {
      s.value = withSpring(scaleTo, BOUNCE_SPRING);
    },
    onPressOut: () => {
      s.value = withSpring(1, BOUNCE_SPRING);
    },
  };
}
