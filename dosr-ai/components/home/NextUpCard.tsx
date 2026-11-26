// Next up — the one thing to do now, under the Hand (Home rebuild, lab
// 16a1totWiq9wGhz5ADMa4T, layout A). A due dose always wins; otherwise the part
// you're furthest behind on. It carries the line the old Home cards did (the
// site for a dose, the meal and its calories, the next lift and last time) and
// its button opens the same sheet as that part's card.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useDepth } from '../../lib/depth';

export type NextUp = {
  kicker: string;
  color: string;
  title: string;
  sub?: string;
  count?: string;
  cta?: string;
  onPress?: () => void;
};

export function NextUpCard({
  item,
  ctaRef,
  stacksRef,
  onStacks,
  onLayout,
}: {
  item: NextUp;
  /** The tour's Log Dose target when the next thing is a dose. */
  ctaRef?: React.RefObject<View | null>;
  stacksRef?: React.RefObject<View | null>;
  onStacks?: () => void;
  onLayout?: () => void;
}) {
  const { colors, accentKey } = useTheme();
  const depth = useDepth();
  const onColor = accentKey === 'rose' && item.color === colors.em ? '#fff' : '#000';
  return (
    <View style={[styles.card, depth.card, { borderColor: colors.border, backgroundColor: colors.card }]}>
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.mutedHi }]}>{item.kicker}</Text>
        {item.count ? (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.mono, { color: item.color }]}>{item.count}</Text>
        ) : null}
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.title, { color: colors.white }]} numberOfLines={2}>{item.title}</Text>
      {item.sub ? (
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.sub, { color: colors.mutedHi }]} numberOfLines={2}>{item.sub}</Text>
      ) : null}
      {(item.cta || onStacks) && (
        <View style={styles.row}>
          {item.cta && item.onPress ? (
            <View ref={ctaRef} onLayout={onLayout} collapsable={false} style={{ flex: 1 }}>
              <Pressable onPress={item.onPress} accessibilityRole="button" style={[styles.cta, { backgroundColor: item.color }]}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.ctaText, { color: onColor }]}>{item.cta}</Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          {onStacks ? (
            <View ref={stacksRef} onLayout={onLayout} collapsable={false}>
              <Pressable onPress={onStacks} accessibilityRole="button" style={[styles.ghost, { borderColor: colors.borderHi }]}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.ghostText, { color: colors.mutedHi }]}>Stacks</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.lg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.sm },
  mono: { fontSize: SIZE.xs, fontFamily: fonts.mono },
  title: { fontSize: SIZE.lg, fontFamily: fonts.extrabold, letterSpacing: -0.4, marginTop: SPACE.sm },
  sub: { fontSize: SIZE.sm, fontFamily: fonts.regular, marginTop: SPACE.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginTop: SPACE.md },
  cta: { height: 46, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
  ctaText: { fontSize: SIZE.md, fontFamily: fonts.black },
  ghost: { height: 46, borderRadius: RADIUS.md, borderWidth: 1, paddingHorizontal: SPACE.lg, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontSize: SIZE.sm, fontFamily: fonts.bold },
});
