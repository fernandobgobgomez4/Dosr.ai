// The Settings page's three parts (build 55): a titled group in one card, a row, and a segmented
// choice. One look for every setting: a short name at the left, its control at the right, no paragraphs.
import React from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { useOnAccent } from '../nutrition/kit';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE } from '../../lib/theme';

/** One card of rows with a hairline between them. Empty children (a hidden row) leave no line. */
export function Group({ title, children }: { title?: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  const rows = React.Children.toArray(children); // keys keep each child's own slot, so a row coming or going never remounts another
  if (!rows.length) return null;
  return (
    <View style={{ gap: SPACE.sm }}>
      {title ? <Text accessibilityRole="header" maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.mutedHi, marginTop: SPACE.sm, marginLeft: SPACE.xs }}>{title}</Text> : null}
      <View style={{ backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, overflow: 'hidden' }}>
        {rows.map((r, i) => (
          <View key={(r as React.ReactElement).key ?? i} style={i ? { borderTopWidth: 1, borderTopColor: colors.sub } : null}>
            {r}
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * A setting. `children` is its control (a toggle, a choice); it drops under the name when the two don't
 * fit on one line. With `onPress` it's a button: `value` at the right, then a chevron (`open` turns it
 * into a fold), or red with no chevron for `danger`.
 */
export function SettingRow({ title, sub, value, open, danger, strong, wrap, onPress, children }: { title: string; sub?: string; value?: string; open?: boolean; danger?: boolean; /** In the accent: the one row that sells or saves something. */ strong?: boolean; /** A wide control: drops under its name when the two don't fit. A toggle never does. */ wrap?: boolean; onPress?: () => void; children?: React.ReactNode }) {
  const { colors } = useTheme();
  const ink = danger ? colors.red : strong ? colors.em : colors.text;
  const box = { flexDirection: 'row', flexWrap: wrap ? 'wrap' : 'nowrap', alignItems: 'center', alignContent: 'center', columnGap: SPACE.md, rowGap: SPACE.sm, minHeight: 52, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.lg } as const;
  const words = (
    <View style={{ flexGrow: 1, flexShrink: 1, gap: 2 }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: strong ? fonts.bold : fonts.semibold, color: ink }}>{title}</Text>
      {sub ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.caption, color: colors.mutedHi }}>{sub}</Text> : null}
    </View>
  );
  if (!onPress) {
    return (
      <View style={box}>
        {words}
        {children}
      </View>
    );
  }
  return (
    <Pressable
      feel="dim"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, value, sub].filter(Boolean).join('. ')}
      accessibilityState={open === undefined ? undefined : { expanded: open }}
      style={box}
    >
      {words}
      {value ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.regular, color: colors.mutedHi }}>{value}</Text> : null}
      {danger ? null : <Icon name={open ? 'chevD' : 'chevR'} size={13} color={strong ? colors.em : colors.muted} strokeWidth={2} />}
    </Pressable>
  );
}

/** Pick one of two or three. `value` null = nothing picked yet. */
export function Choice<T extends string | number>({ label, options, value, onChange }: { label: string; options: { id: T; l: string }[]; value: T | null | undefined; onChange: (id: T) => void }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md }}>
      {options.map((o) => {
        const on = value === o.id;
        return (
          <Pressable
            key={o.id}
            onPress={() => onChange(o.id)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.l}
            style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: on ? colors.em : 'transparent' }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, color: on ? onAccent : colors.mutedHi }}>{o.l}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
