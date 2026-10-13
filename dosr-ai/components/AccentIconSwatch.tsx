// One accent choice, shown as the DOSR-AI app icon in that colour: the logo
// mark on a dark icon tile, ringed in the accent when chosen, with a spring
// as the pick lands. The same control everywhere an accent is picked
// (Settings, the Pro welcome's Choose your accent), per Fernando 10-12: the
// shades are the app's own icon, not plain colour dots.
import React, { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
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
  const progress = useSharedValue(sel ? 1 : 0);
  useEffect(() => {
    progress.value = withSpring(sel ? 1 : 0, { damping: 13, stiffness: 240, mass: 0.6 });
  }, [sel, progress]);
  const tileStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + progress.value * 0.08 }] }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: progress.value }));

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
