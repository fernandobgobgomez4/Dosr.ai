// Home's headline: Kuma's one line about the card he's at, in your accent (Fernando 12-26: "make the screen pop").
// Its box is always the same height, so new words never move the Hand. Each line is its own text at a size worked
// out from its length: one Text that kept changing its words and its size, shrinking to fit, kept the last line's
// shrink for a moment on iPhone and the words jumped or were cut.
import React from 'react';
import { PixelRatio, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { MOTION } from '../../lib/motion';
import { fonts, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';

const BOX = 33; // own geometry: one line of SIZE.xxl
/** A line's width at size 1, on the wide side, so it never runs past the edge. */
const widthOf = (s: string) => [...s].reduce((sum, ch) => sum + (ch === ' ' ? 0.3 : /[A-Z0-9]/.test(ch) ? 0.66 : /[^a-z.,'?!:-]/.test(ch) ? 0.8 : 0.55), 0);

export function Headline({ text, onPress, aside = 0 }: { text: string; onPress?: () => void; /** Room at the right for Kuma while he stands on the open card. */ aside?: number }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const scale = Math.min(PixelRatio.getFontScale(), TEXT_SCALE_CAP);
  const fits = Math.floor((width - 2 * SPACE.lg - aside) / (Math.max(1, widthOf(text)) * scale));
  const one = fits >= SIZE.lg;
  return (
    <View style={{ height: BOX * scale, marginTop: SPACE.xs, paddingRight: aside, justifyContent: 'center' }}>
      <Pressable feel="none" accessible={!!onPress} disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? 'button' : undefined} hitSlop={{ top: 10, bottom: 10 }}>
        <Animated.View key={text} entering={FadeIn.duration(MOTION.duration.fast)}>
          <Text
            maxFontSizeMultiplier={TEXT_SCALE_CAP}
            numberOfLines={one ? 1 : 2}
            accessibilityRole={onPress ? undefined : 'header'}
            style={{ fontSize: one ? Math.min(SIZE.xxl, fits) : SIZE.sm, lineHeight: one ? BOX : BOX / 2, fontFamily: fonts.extrabold, color: colors.em, letterSpacing: one ? -0.66 : -0.2 }}
          >
            {text}
          </Text>
        </Animated.View>
      </Pressable>
    </View>
  );
}
