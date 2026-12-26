// Next up — the one thing to do now, under the Hand (Home rebuild, lab
// 16a1totWiq9wGhz5ADMa4T, layout A). A due dose always wins; otherwise the part
// you're furthest behind on. It carries the line the old Home cards did (the
// site for a dose, the meal and its calories, the next lift and last time) and
// its button opens the same sheet as that part's card.
//
// First week (his 11-28 brief, lab To8kv2LXAML2kUFnW1gkEh): it also carries the first-week
// guide. "Day N of 7" leads, a week bar sits under the title, there is one full-width button
// (plus, for the first log, one quiet link to learn it first) and the day's lesson or recap
// goes inside the same card.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, mixColor, partFill, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useDepth } from '../../lib/depth';
import { haptic } from '../../lib/haptics';
import { Btn, useOnAccent } from '../nutrition/kit';
import { onPartColor, Pip, type HandKey } from './TodayHand';
import { WeekBar } from './FirstWeekGuide';
import { VialGlyph } from '../VialGlyph';
import { shortDay } from '../../lib/stackStats';
import type { Vial } from '../../lib/vials';

export type NextUp = {
  kicker: string;
  color: string;
  title: string;
  sub?: string;
  count?: string;
  cta?: string;
  onPress?: () => void;
  /** The Hand card this points at (the first week lights it). */
  key?: HandKey;
};

/** Lab, build 55: which of the two looks Next up wears. */
const LOOK = 'A' as 'A' | 'B';
/** The number that matters on it ("202.5 lb × 8", "36 oz", "8:00 AM"), for the big line in B. */
function heroOf(item: NextUp): { big: string; small: string[] } | null {
  const bits = [...item.title.split(' · '), ...(item.sub ?? '').split(' · ')].filter(Boolean);
  const i = bits.findIndex((b) => /\d.*×/.test(b));
  const k = i >= 0 ? i : bits.findIndex((b) => /^[\d.,]+ ?(oz|ml|l|kcal|mg|mcg|iu|units)\b/i.test(b));
  return k < 0 ? null : { big: bits[k], small: bits.filter((_, n) => n !== k) };
}

export function NextUpCard({
  item,
  onStacks,
  restock,
  week,
  alt,
  onHide,
  children,
  ghostLabel,
}: {
  /** The ghost button's words (default "Compounds"; "Other" beside a one-tap repeat, D2). */
  ghostLabel?: string;
  item: NextUp;
  onStacks?: () => void;
  /** The next dose's vial running low: a quiet row under a divider, in the dose's colour (never amber). */
  restock?: { vial: Vial; left: number; out: string | null; onPress: () => void } | null;
  /** Day 1-7 of the first week: the week bar, one full-width button, the accent edge. */
  week?: number | null;
  /** A quiet link under the button (the first log: learn it before doing it). */
  alt?: { label: string; onPress: () => void } | null;
  /** First week: a quiet "Hide" in the corner (Home decides how long it stays hidden). */
  onHide?: () => void;
  /** The day's lesson or the week's recap, inside the card. */
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const depth = useDepth();
  const onAccent = useOnAccent();
  const guide = week != null;
  const accentFill = item.color === colors.em;
  // Ink on the button's fill: the accent's own on-accent ink, or the part colour's (white on
  // Crimson). Black ink on a Crimson part used to read black-on-red (C1 #15 / C4 #21).
  const onColor = accentFill ? onAccent : onPartColor(partFill(item.color));
  // The first week's one full-width button is the kit's. Day 8 on the card is exactly as it was.
  const button =
    guide && item.cta && item.onPress ? (
      <Btn
        label={item.cta}
        onPress={item.onPress}
        kind={accentFill ? 'primary' : 'color'}
        color={accentFill ? undefined : partFill(item.color)}
        textColor={accentFill ? undefined : onPartColor(partFill(item.color))}
        size={alt ? 'xl' : 'lg'}
      />
    ) : null;
  const hero = heroOf(item);
  const c = item.color;
  if (!restock && item.key) {
    const top = (
      <View style={styles.head}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, flexShrink: 1 }}>
          <Pip k={item.key} size={14} filled color={c} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: c, flexShrink: 1 }}>{guide ? `Day ${week} of 7` : 'Next up'}</Text>
        </View>
        {guide && onHide ? (
          <Pressable onPress={onHide} hitSlop={{ top: 16, bottom: 16, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel="Hide the first-week guide until tomorrow"><Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: colors.mutedHi }}>Hide</Text></Pressable>
        ) : onStacks ? (
          <Pressable onPress={onStacks} hitSlop={{ top: 16, bottom: 16, left: 12, right: 12 }} accessibilityRole="button"><Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: colors.mutedHi }}>{ghostLabel ?? 'Compounds'} ›</Text></Pressable>
        ) : null}
      </View>
    );
    const box = { borderColor: `${c}59`, backgroundColor: mixColor(colors.cardHi, c, 0.06), padding: SPACE.lg };
    const go = item.cta && item.onPress ? <Btn label={item.cta} onPress={item.onPress} kind="color" color={partFill(c)} textColor={onPartColor(partFill(c))} size="xl" lines={1} /> : null;
    if (LOOK === 'B' && hero) {
      return (
        <View style={[styles.card, box]}>
          {top}
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: SIZE.display, lineHeight: 46, fontFamily: fonts.semibold, letterSpacing: -1.4, color: colors.ink, fontVariant: ['tabular-nums'], marginTop: SPACE.sm }}>{hero.big}</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.md, fontFamily: fonts.medium, color: colors.mutedHi, marginBottom: SPACE.md }}>{hero.small.join(' · ')}</Text>
          {guide ? <View style={{ marginBottom: SPACE.md }}><WeekBar day={week} color={c} /></View> : null}
          {go}
          {children}
        </View>
      );
    }
    if (LOOK === 'A' && !guide) {
      return (
        <View style={[styles.card, box]}>
          {top}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, marginTop: SPACE.sm }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: SIZE.xl, lineHeight: 27, fontFamily: fonts.extrabold, letterSpacing: -0.6, color: colors.ink }}>{item.title.split(' · ').pop()}</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.md, fontFamily: fonts.medium, color: colors.mutedHi, marginTop: SPACE.xs }}>{item.sub ?? item.title.split(' · ')[0]}</Text>
            </View>
            {go}
          </View>
          {children}
        </View>
      );
    }
    return (
      <View style={[styles.card, box]}>
        {top}
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={2} style={{ fontSize: SIZE.xl, lineHeight: 27, fontFamily: fonts.extrabold, letterSpacing: -0.6, color: colors.ink, marginTop: SPACE.sm }}>{item.title}</Text>
        {item.sub ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={2} style={{ fontSize: SIZE.md, fontFamily: fonts.medium, color: colors.mutedHi, marginTop: SPACE.xs }}>{item.sub}</Text> : null}
        {guide ? <WeekBar day={week} color={c} /> : null}
        <View style={{ marginTop: SPACE.lg }}>{go}</View>
        {children}
      </View>
    );
  }
  return (
    <View style={[styles.card, depth.card, { borderColor: guide ? colors.emLine : colors.border, backgroundColor: colors.card }]}>
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: guide ? colors.em : colors.mutedHi, flexShrink: 1 }]}>{item.kicker}</Text>
        {item.count ? (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.mono, { color: item.color }]}>{item.count}</Text>
        ) : null}
        {guide && onHide ? (
          <Pressable onPress={onHide} hitSlop={{ top: 16, bottom: 16, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel="Hide the first-week guide until tomorrow">
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.hide, { color: colors.mutedHi }]}>Hide</Text>
          </Pressable>
        ) : null}
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.title, { color: colors.ink }]} numberOfLines={2}>{item.title}</Text>
      {item.sub ? (
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.sub, { color: colors.mutedHi }]} numberOfLines={2}>{item.sub}</Text>
      ) : null}
      {guide ? <WeekBar day={week} /> : null}
      {guide ? (
        button && <View style={styles.full}>{button}</View>
      ) : (item.cta || onStacks) && (
        <View style={styles.row}>
          {/* The small button sits left: Kuma peeks up in the right corner and would cover it. */}
          {onStacks ? (
            <View>
              <Pressable onPress={onStacks} accessibilityRole="button" accessibilityLabel={ghostLabel === 'Other' ? `Other: open the ${item.key ?? ''} sheet` : undefined} style={[styles.ghost, { borderColor: colors.borderHi }]}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.ghostText, { color: colors.mutedHi }]}>{ghostLabel ?? 'Compounds'}</Text>
              </Pressable>
            </View>
          ) : null}
          {item.cta && item.onPress ? (
            <View style={{ flex: 1 }}>
              <Pressable onPress={item.onPress} accessibilityRole="button" style={[styles.cta, { backgroundColor: partFill(item.color) }]}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.ctaText, { color: onColor }]}>{item.cta}</Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ flex: 1 }} />
          )}
        </View>
      )}
      {alt ? (
        <Pressable
          onPress={() => {
            haptic('light');
            alt.onPress();
          }}
          accessibilityRole="link"
          style={styles.alt}
        >
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.altText, { color: colors.em }]}>{alt.label}</Text>
        </Pressable>
      ) : null}
      {restock ? (
        <Pressable
          onPress={() => {
            haptic('light');
            restock.onPress();
          }}
          accessibilityRole="link"
          accessibilityLabel={`${restock.left === 0 ? 'Vial empty' : `${restock.left} dose${restock.left === 1 ? '' : 's'} left`}${restock.out ? `, runs out ${shortDay(restock.out)}` : ''}. Open vials`}
          style={[styles.restock, { borderTopColor: colors.border }]}
        >
          <VialGlyph vial={restock.vial} height={44} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={[styles.restockTitle, { color: colors.text }]}>
              {restock.left === 0 ? 'Vial empty' : `${restock.left} dose${restock.left === 1 ? '' : 's'} left`}
            </Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={[styles.restockSub, { color: colors.mutedHi }]}>
              {restock.left === 0 ? 'Restock before this dose' : restock.out ? `Runs out ${shortDay(restock.out)}` : 'Running low'}
            </Text>
          </View>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.altText, { color: item.color }]}>Vials ›</Text>
        </Pressable>
      ) : null}
      {children}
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
  full: { marginTop: SPACE.md },
  // A quiet text link, 44pt tall so it's an honest tap target; the negative margin keeps the
  // card's bottom padding even when it's the last thing in it.
  alt: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: SPACE.xs, marginBottom: -SPACE.sm },
  altText: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  // Restock (tunneling C): under a hairline, quiet, the vial drawing on the left.
  restock: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderTopWidth: StyleSheet.hairlineWidth, marginTop: SPACE.md, paddingTop: SPACE.md, minHeight: 44 },
  restockTitle: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  restockSub: { fontSize: SIZE.xs, fontFamily: fonts.regular, marginTop: 1 },
  // The old First Week card's Hide, as it was.
  hide: { fontSize: SIZE.xs, fontFamily: fonts.bold, letterSpacing: 0.6, textTransform: 'uppercase' },
});
