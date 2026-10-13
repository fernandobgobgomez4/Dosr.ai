// One accent choice, drawn the way the Pro Lab draws it (docs/labs/pro-lab,
// `.opt`): the DOSR-AI app icon in that colour on a dark icon tile, the name
// under it, the whole option boxed and tinted in the accent when chosen. The
// same control everywhere an accent is picked (Settings, the Pro welcome's
// Choose your accent), per Fernando 10-12: the shades are the app's own
// icon, not plain colour dots. Everything scales from `size` (the tile).
import React, { useEffect, useRef } from 'react';
import { Text } from 'react-native';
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
  const k = size / 40;
  // The box fades in; the tile pops and SETTLES BACK to 1. A tile left at
  // 1.08× keeps its SVG rasterised small and scaled up, which is the blur
  // Fernando saw on the chosen icon.
  const on = useSharedValue(sel ? 1 : 0);
  const pop = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    on.value = withTiming(sel ? 1 : 0, { duration: 180 });
    if (sel && !first.current) {
      pop.value = withSequence(withSpring(1.08, { damping: 13, stiffness: 240, mass: 0.6 }), withSpring(1, { damping: 16, stiffness: 220, mass: 0.6 }));
    }
    first.current = false;
  }, [sel, on, pop]);
  const tileStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const boxStyle = useAnimatedStyle(() => ({ opacity: on.value }));

  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={`${accent.name} accent`}
      accessibilityState={{ selected: sel }}
      style={{ flex: 1, alignItems: 'center', gap: 6 * k, paddingTop: 8 * k, paddingBottom: 7 * k, paddingHorizontal: 2, borderRadius: 12 * k }}
    >
      {/* the chosen option's box: a hairline of the accent over a 10% tint */}
      <Animated.View
        pointerEvents="none"
        style={[
          { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 12 * k, borderWidth: 1, borderColor: accent.base, backgroundColor: accent.dim },
          boxStyle,
        ]}
      />
      <Animated.View
        style={[
          {
            width: size,
            height: size,
            borderRadius: size * 0.275,
            backgroundColor: '#0b0b0d',
            borderWidth: 1,
            borderColor: colors.borderHi,
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0px 6px 14px rgba(0,0,0,0.55)',
          },
          tileStyle,
        ]}
      >
        <LogoMark px={Math.round(size * 0.675)} accent={accent.base} blade="#e6efe8" disc="#0c0f0c" dot={accent.hi} />
      </Animated.View>
      <Text
        numberOfLines={1}
        style={{
          fontSize: 9.5 * k,
          fontFamily: fonts.mono,
          fontWeight: '500',
          letterSpacing: 0.4 * k,
          textTransform: 'uppercase',
          color: sel ? colors.white : colors.mutedHi,
        }}
      >
        {accent.name}
      </Text>
    </Pressable>
  );
}
