// The accent option, everywhere an accent is picked (Settings, the Pro
// welcome's Choose your accent). Fernando 10-13: this is the look from now
// on. It is the Pro Lab's `.opt` (docs/labs/pro-lab): a filled disc of the
// colour with the DOSR-AI mark on it (pale blades, dark hub, the lit blade
// in the disc's own colour) and a hairline of the ground inside its edge,
// the name beneath in mono caps; chosen, the whole option is boxed and
// tinted in the accent and the disc glows.
//
// Nothing here is ever scaled by a transform: a scaled SVG is rasterised
// small and stretched, which is the blur he saw twice. The glow is the
// disc's own shadow, so it starts at the disc's edge and nothing shows
// through the dark ring. Memoised; the mark is too.
import React, { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Pressable } from './Pressable';
import { LogoMark } from './ProUnlock';
import { useTheme } from '../lib/ThemeContext';
import { ACCENTS, fonts, type AccentKey } from '../lib/theme';

const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

export const AccentDot = React.memo(function AccentDot({
  accentKey,
  sel,
  k = 1,
  onPick,
}: {
  accentKey: AccentKey;
  sel: boolean;
  /** Layout scale (the welcome passes its screen scale; Settings uses 1). */
  k?: number;
  onPick: (key: AccentKey) => void;
}) {
  const a = ACCENTS[accentKey];
  const { colors } = useTheme();
  const on = useSharedValue(sel ? 1 : 0);
  useEffect(() => {
    on.value = withTiming(sel ? 1 : 0, { duration: 220, easing: EASE_OUT });
  }, [sel, on]);
  const boxStyle = useAnimatedStyle(() => ({ opacity: on.value }));
  const d = 34 * k;
  return (
    <Pressable
      onPress={() => onPick(accentKey)}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={`${a.name} accent`}
      accessibilityState={{ selected: sel }}
      style={{ flex: 1, alignItems: 'center', gap: 7 * k, paddingTop: 10 * k, paddingBottom: 8 * k, paddingHorizontal: 2, borderRadius: 12 * k }}
    >
      {/* the chosen option's box: a hairline of the accent over a 10% tint */}
      <Animated.View
        pointerEvents="none"
        style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 12 * k, borderWidth: 1, borderColor: a.base, backgroundColor: a.dim }, boxStyle]}
      />
      <View
        style={{
          width: d,
          height: d,
          borderRadius: d / 2,
          backgroundColor: a.base,
          borderWidth: 3 * k,
          borderColor: colors.bg,
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: sel ? `0px 0px ${16 * k}px ${-2 * k}px ${a.glow}` : undefined,
        }}
      >
        <LogoMark px={Math.round(27 * k)} accent={a.base} blade="#e6efe8" disc="#0c0f0c" dot={a.hi} />
      </View>
      <Text numberOfLines={1} style={{ fontSize: 9.5 * k, fontFamily: fonts.mono, fontWeight: '500', letterSpacing: 0.4 * k, color: sel ? colors.white : colors.mutedHi }}>
        {a.name.toUpperCase()}
      </Text>
    </Pressable>
  );
});
