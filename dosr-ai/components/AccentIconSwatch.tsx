// One accent choice, shown as the DOSR-AI app icon in that colour: the logo
// mark on a dark icon tile, ringed in the accent when chosen, with a spring
// as the pick lands. The same control everywhere an accent is picked
// (Settings, the Pro welcome's Choose your accent), per Fernando 10-12: the
// shades are the app's own icon, not plain colour dots.
import React, { useEffect, useRef } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Pressable } from './Pressable';
import { LogoMark } from './ProUnlock';
import { useTheme } from '../lib/ThemeContext';
import { fonts, type Accent } from '../lib/theme';

export function AccentIconSwatch({
  accent,
  sel,
  onPress,
  size = 40,
}: {
  accent: Accent;
  sel: boolean;
  onPress: () => void;
  size?: number;
}) {
  const { colors } = useTheme();
  // The ring fades in; the tile pops and SETTLES BACK to 1. A tile left at
  // 1.08× keeps its SVG rasterised small and scaled up, which is the blur
  // Fernando saw on the chosen icon.
  const ring = useSharedValue(sel ? 1 : 0);
  const pop = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    ring.value = withTiming(sel ? 1 : 0, { duration: 180 });
    if (sel && !first.current) {
      pop.value = withSequence(withSpring(1.08, { damping: 13, stiffness: 240, mass: 0.6 }), withSpring(1, { damping: 16, stiffness: 220, mass: 0.6 }));
    }
    first.current = false;
  }, [sel, ring, pop]);
  const tileStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: ring.value }));

  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`${accent.name} accent`}
      accessibilityState={{ selected: sel }}
      style={{ flex: 1, alignItems: 'center', gap: 7 }}
    >
      <Animated.View style={[{ width: size + 10, height: size + 10, alignItems: 'center', justifyContent: 'center' }, tileStyle]}>
        {/* the ring: a gap of background, then the accent */}
        <Animated.View
          style={[
            {
              position: 'absolute',
              width: size + 9,
              height: size + 9,
              borderRadius: (size + 9) * 0.3,
              borderWidth: 1.5,
              borderColor: accent.base,
            },
            ringStyle,
          ]}
        />
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size * 0.275,
            backgroundColor: '#0b0b0d',
            borderWidth: 1,
            borderColor: sel ? accent.base : colors.borderHi,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <LogoMark px={Math.round(size * 0.68)} accent={accent.base} blade="#e6efe8" disc="#0c0f0c" dot={accent.hi} />
        </View>
      </Animated.View>
      <Text
        style={{
          fontSize: 9.5,
          fontFamily: fonts.bold,
          color: sel ? colors.white : colors.mutedHi,
          fontWeight: '700',
          letterSpacing: 0.2,
        }}
      >
        {accent.name}
      </Text>
    </Pressable>
  );
}
