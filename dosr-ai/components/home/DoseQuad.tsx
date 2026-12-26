// The pieces the A card is built from. Three plain questions (What, How much, Where), and the
// compound shown as its vial with what it's about in two or three words.
import React from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { VialGlyph } from '../VialGlyph';
import { MechanismAnim, compoundMechType } from '../MechanismAnim';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { CATEGORIES, hasHl, type Compound } from '../../lib/compounds';
import { plainOf } from '../../lib/compoundPlain';
import type { Vial } from '../../lib/vials';

const INJECTED = ['SubQ', 'IM', 'IV'];
const HOW: Record<string, string> = { SubQ: 'Under the skin', IM: 'Into muscle', IV: 'Into a vein', oral: 'By mouth', sublingual: 'Under the tongue', intranasal: 'Nasal spray', transdermal: 'Through skin', topical: 'On the skin' };
type AnyCompound = Pick<Compound, 'name' | 'cat' | 'cls' | 'route'> & Partial<Compound>;

/** One question of the card, and on its right what's answered so far (or a way to learn more). */
export function Ask({ q, right, onRight, label, strong }: { q: string; right?: string; onRight?: () => void; label?: string; strong?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md, height: 24 }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: colors.ink }}>{q}</Text>
      {right ? (
        <Pressable disabled={!onRight} onPress={onRight} accessibilityRole={onRight ? 'button' : undefined} accessibilityLabel={label ?? right} hitSlop={{ top: 12, bottom: 12, left: 12, right: 8 }} style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, minHeight: 32 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ flexShrink: 1, fontSize: SIZE.sm, fontFamily: fonts.bold, color: onRight && !strong ? colors.em : strong ? colors.text : colors.mutedHi }}>{right}</Text>
          {onRight ? <Icon name="chevR" size={12} color={strong ? colors.mutedHi : colors.em} strokeWidth={2.6} /> : null}
        </Pressable>
      ) : null}
    </View>
  );
}

/** Its own vial (your real one when you track it, so the level is true); a pill for anything you swallow. */
export function CompoundArt({ c, vial, height }: { c: AnyCompound; vial?: Vial; height: number }) {
  const { colors } = useTheme();
  if (!INJECTED.includes(c.route)) {
    const dot = CATEGORIES.find((x) => x.id === c.cat)?.c ?? colors.em;
    return <View style={{ width: Math.round(height * 0.49), height, alignItems: 'center', justifyContent: 'center' }}><Icon name="pill" size={Math.round(height * 0.44)} color={dot} strokeWidth={2} /></View>;
  }
  const shown: Vial = vial ?? { id: `art-${c.name.replace(/\W/g, '')}-${height}`, compound: c.name, form: 'liquid', label: '', dose: '', doseUnit: 'mcg', ml: 0, per: 10, taken: 3, opened: null } as unknown as Vial;
  return <VialGlyph vial={shown} height={height} />;
}

export function CompoundTile({ c, vial, on, big, onPress }: { c: AnyCompound; vial?: Vial; on?: boolean; big?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const narrow = useWindowDimensions().width < 385;
  const p = plainOf(c);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }} accessibilityLabel={`${c.name}${p.tag ? `, ${p.tag}` : ''}`} style={{ flex: 1, minHeight: big ? 96 : 68, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.lg, borderWidth: on ? 2 : 1, borderColor: on ? colors.em : colors.border, backgroundColor: on ? colors.emDim : colors.card }}>
      <CompoundArt c={c} vial={vial} height={big ? 80 : 54} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={big && c.name.includes(' ') ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: big && narrow ? SIZE.sm : SIZE.md, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.3 }}>{c.name.replace(/ \(.*\)$/, '')}</Text>
        {p.tag ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={2} style={{ fontSize: SIZE.sm, lineHeight: 16, fontFamily: fonts.medium, color: colors.mutedHi }}>{p.tag}</Text> : null}
      </View>
    </Pressable>
  );
}

/** "What is it?": the vial, the Library's own moving drawing of what it does, one plain line, two facts. */
export function CompoundAbout({ c, vial, onMore }: { c: AnyCompound; vial?: Vial; onMore?: () => void }) {
  const { colors } = useTheme();
  const p = plainOf(c);
  const mech = compoundMechType({ cls: c.cls, cat: c.cat, custom: c.custom });
  const facts = [
    { l: 'How it goes in', v: HOW[c.route] ?? c.route },
    ...(hasHl(c.hl) ? [{ l: 'Half is gone in', v: c.hl!.replace('~', '') }] : []),
  ];
  return (
    <View style={{ flex: 1, gap: SPACE.lg, justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.lg }}>
        <CompoundArt c={c} vial={vial} height={132} />
        <View style={{ flex: 1, gap: SPACE.sm }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.extrabold, color: colors.em, letterSpacing: -0.3 }}>{p.tag}</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, lineHeight: 21, fontFamily: fonts.medium, color: colors.text }}>{p.line}</Text>
        </View>
      </View>
      {mech ? <View style={{ marginBottom: -SPACE.md }}><MechanismAnim type={mech} accent={colors.em} seed={c.name} /></View> : null}
      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        {facts.map((x) => (
          <View key={x.l} style={{ flex: 1, padding: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, gap: 2 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.medium, color: colors.mutedHi }}>{x.l}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.3 }}>{x.v}</Text>
          </View>
        ))}
      </View>
      {onMore ? <Pressable onPress={onMore} accessibilityRole="button" style={{ minHeight: 44, flexDirection: 'row', gap: SPACE.xs, alignItems: 'center', justifyContent: 'center' }}><Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.bold, color: colors.em }}>Studies and side effects</Text><Icon name="chevR" size={14} color={colors.em} strokeWidth={2.6} /></Pressable> : <View />}
    </View>
  );
}
