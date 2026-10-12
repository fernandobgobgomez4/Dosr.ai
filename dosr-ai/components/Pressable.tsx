// Drop-in Pressable with press feedback — a quick shrink + dim the moment a
// finger lands, springing back on release. Native apps answer every touch on
// screen, not just with a haptic; before this, most of the app's ~420 buttons
// showed nothing while held. Same props as react-native's Pressable, so a
// screen adopts it by changing its import:
//   import { Pressable } from '../components/Pressable';
//
// `feel` picks the response: 'scale' (default, buttons/chips/icons), 'dim'
// (full-width rows and big cards, where a shrink moves the edges too far), or
// 'none'. A style that is a function of { pressed } still works, and any
// transform in the caller's style is kept (the scale is appended to it).
import React, { useMemo, useRef, useState } from 'react';
import {
  Dimensions,
  Pressable as RNPressable,
  StyleSheet,
  type GestureResponderEvent,
  type PressableProps as RNPressableProps,
  type StyleProp,
  type View,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { MOTION } from '../lib/motion';

const AnimatedPressable = Animated.createAnimatedComponent(RNPressable);

/** Most a press may pull an edge inward, whatever the element's size. */
const MAX_SHRINK_PX = 8;

export type PressFeel = 'scale' | 'dim' | 'none';

const PRESSED = {
  scale: { scale: 0.96, opacity: 0.85 },
  dim: { scale: 1, opacity: 0.7 },
  none: { scale: 1, opacity: 1 },
} as const;

export type PressableProps = RNPressableProps & {
  feel?: PressFeel;
  /** Override the 'scale' feel's shrink for one control (e.g. a big CTA). */
  scaleTo?: number;
  /** Passed straight through (tour anchors measure buttons by ref). */
  ref?: React.Ref<View>;
};

export function Pressable({ feel = 'scale', scaleTo, style, onPressIn, onPressOut, onLayout, ...rest }: PressableProps) {
  const [pressed, setPressed] = useState(false);
  const width = useRef(0);
  const height = useRef(0);
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  // Resolve a { pressed } style function ourselves: the animated component
  // needs a plain style to merge its animated style into.
  const flat = useMemo(
    () => StyleSheet.flatten(typeof style === 'function' ? style({ pressed, hovered: false }) : style) ?? {},
    [style, pressed],
  );
  const { transform: baseTransform, opacity: baseOpacity, ...baseStyle } = flat as ViewStyle;

  const animStyle = useAnimatedStyle(
    () => ({
      opacity: (typeof baseOpacity === 'number' ? baseOpacity : 1) * opacity.value,
      transform: [...((baseTransform as ViewStyle['transform'] & object[]) ?? []), { scale: scale.value }],
    }),
    [baseTransform, baseOpacity],
  );

  const target = feel === 'scale' && scaleTo != null ? { ...PRESSED.scale, scale: scaleTo } : PRESSED[feel];
  // A big card shrinking 4% moves its edges ~15 px. Cap the travel at ~8 px
  // so a full-width row and a small chip feel like the same press.
  const pressScale = () =>
    width.current > 0 ? Math.max(target.scale, 1 - MAX_SHRINK_PX / width.current) : target.scale;
  const handleIn = (e: GestureResponderEvent) => {
    setPressed(true);
    // Anything taller than half the screen is a backdrop ("tap outside to
    // close"), not a button: dimming it would flash the whole modal.
    if (height.current > Dimensions.get('window').height / 2) {
      onPressIn?.(e);
      return;
    }
    // Down is instant-ish (a stiff spring) so the touch reads immediately;
    // release springs back softer.
    scale.value = withSpring(pressScale(), MOTION.spring.snappy);
    opacity.value = withSpring(target.opacity, MOTION.spring.snappy);
    onPressIn?.(e);
  };
  const handleOut = (e: GestureResponderEvent) => {
    setPressed(false);
    scale.value = withSpring(1, MOTION.spring.soft);
    opacity.value = withSpring(1, MOTION.spring.soft);
    onPressOut?.(e);
  };

  return (
    <AnimatedPressable
      {...rest}
      onPressIn={handleIn}
      onPressOut={handleOut}
      onLayout={(e) => {
        width.current = e.nativeEvent.layout.width;
        height.current = e.nativeEvent.layout.height;
        onLayout?.(e);
      }}
      style={[baseStyle as StyleProp<ViewStyle>, animStyle]}
    />
  );
}
