// THE app toggle — the hand-built 38×22 sliding-pill from the web original
// (App.jsx:16445), extracted so every screen renders the exact same control.
// Settings and Profile previously each had their own copy at different sizes
// (38×22 vs 42×24); this is the single canonical one. Knob slide + track/knob
// colors animate via a Reanimated spring. `dim` mirrors the web's 0.6 opacity
// for required/disabled-looking rows.
import React, { useEffect } from 'react';
import { MOTION } from '../lib/motion';
import { Pressable } from './Pressable';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useNeutralTheme } from '../lib/ThemeContext';
import { inkOn } from './nutrition/kit';
import { haptic } from '../lib/haptics';

export function Toggle({
  on,
  onToggle,
  dim,
  label,
}: {
  on: boolean;
  onToggle: () => void;
  dim?: boolean;
  /** What it switches, for screen readers (the row's title). */
  label?: string;
}) {
  // A switch is chrome: the user's accent even inside a domain's page (E20).
  const { colors } = useNeutralTheme();
  const onAccent = inkOn(colors.em); // knob ink by contrast
  const progress = useSharedValue(on ? 1 : 0);

  useEffect(() => {
    progress.value = withSpring(on ? 1 : 0, MOTION.spring.snappy);
  }, [on, progress]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [colors.sub, colors.em]),
  }));
  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * 16 }],
    backgroundColor: interpolateColor(progress.value, [0, 1], [colors.mutedHi, onAccent]),
  }));

  return (
    <Pressable
      onPress={() => {
        haptic('light');
        onToggle();
      }}
      hitSlop={11}
      // VoiceOver / TalkBack read it as a switch with its on/off state (C9 #30).
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
    >
      <Animated.View
        style={[{ width: 38, height: 22, borderRadius: 11, opacity: dim ? 0.6 : 1 }, trackStyle]}
      >
        <Animated.View
          style={[
            { position: 'absolute', top: 2, left: 2, width: 18, height: 18, borderRadius: 9 },
            knobStyle,
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}
