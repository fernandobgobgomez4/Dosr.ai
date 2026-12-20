// Their name, letter by letter, above the Welcome field (his 12-06 ask: "if you do type something
// out, it should show the letters in a different color"). Each new letter pops up in emerald;
// a deleted one just goes. Keyed by position + letter, so fixing a typo pops only that letter.
// The row keeps its height when empty, so the field under it never jumps.
import React from 'react';
import { Platform, View } from 'react-native';
import Animated, { Easing, FadeIn, Keyframe } from 'react-native-reanimated';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { MOTION } from '../../lib/motion';

// Web gets a plain fade: a custom Keyframe there can throw on unmount (queue #90, see onboarding riseAt).
const POP =
  Platform.OS === 'web'
    ? FadeIn.duration(MOTION.duration.base)
    : new Keyframe({
        0: { opacity: 0, transform: [{ translateY: 14 }, { scale: 0.5 }] },
        100: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }], easing: Easing.out(Easing.back(2.2)) },
      }).duration(MOTION.duration.base);

const LINE = 36;

export function NamePop({ name, reduced }: { name: string; reduced: boolean }) {
  const { colors } = useTheme();
  // Up to 20 letters (TEXT_RULES.name): a long name steps down a size instead of being cut off.
  const size = name.length > 14 ? SIZE.lg : name.length > 10 ? SIZE.xl : SIZE.xxl;
  return (
    <View
      style={{ height: LINE, flexDirection: 'row', alignItems: 'flex-end', overflow: 'hidden', marginBottom: SPACE.sm }}
      // The field under it already reads the name out; this line is decoration for sighted users.
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {[...name].map((c, i) => (
        <Animated.Text
          key={`${i}:${c}`}
          entering={reduced ? undefined : POP}
          maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{ fontSize: size, lineHeight: LINE, fontFamily: fonts.black, letterSpacing: -1, color: colors.em }}
        >
          {c === ' ' ? ' ' : c}
        </Animated.Text>
      ))}
    </View>
  );
}
