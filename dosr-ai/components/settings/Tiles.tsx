// Settings tiles (build 55, D6; Fernando 12-26: "too much text... a different way to format it"). One
// tile per setting, like a phone's Control Center: icon, name, what it's on now. Lit = on. Three kinds:
// a switch flips, a two-way choice swaps to the other one, and a tile that needs more (`open` set)
// opens its panel right under its row.
import React from 'react';
import { Image, Text, View, type ImageSourcePropType } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon, type IconName } from '../Icon';
import { useOnAccent } from '../nutrition/kit';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { haptic } from '../../lib/haptics';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE } from '../../lib/theme';

const DISC = 32; // own geometry: the icon's disc
const EDGES = 2 * (SPACE.md + 1); // a tile's padding and border, both sides

/** A row of tiles that share the width. */
export function TileRow({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: SPACE.sm }}>{children}</View>;
}

export function SettingTile({ icon, art, label, value, on, open, wide, pro, onPress }: {
  icon: IconName;
  /** Kuma's own face in the disc, in place of the icon. */
  art?: ImageSourcePropType;
  label: string;
  value: string;
  /** Lit. Leave it out on a choice (units, look), which is neither on nor off. */
  on?: boolean;
  /** Set on a tile that opens a panel. */
  open?: boolean;
  /** Two tiles wide. */
  wide?: boolean;
  /** Pro only, and they don't have it: says so before the tap opens the plans. */
  pro?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const onAccent = useOnAccent();
  const opens = open !== undefined;
  const isSwitch = !opens && on !== undefined;
  return (
    <Pressable
      onPress={() => {
        haptic('light');
        onPress();
      }}
      accessibilityRole={isSwitch ? 'switch' : 'button'}
      accessibilityLabel={isSwitch ? label : `${label}, ${value}${pro ? ', Pro' : ''}`}
      accessibilityHint={opens || isSwitch ? undefined : pro ? 'Opens the plans' : 'Changes it'}
      accessibilityState={isSwitch ? { checked: on } : opens ? { expanded: open } : undefined}
      style={{
        flexGrow: wide ? 2 : 1,
        flexShrink: 1,
        flexBasis: wide ? 2 * EDGES + SPACE.sm : EDGES, // two tiles and the gap between, so its edge lines up with the row above
        minWidth: 0,
        minHeight: 96,
        justifyContent: 'space-between',
        gap: SPACE.sm,
        padding: SPACE.md,
        borderRadius: RADIUS.lg,
        ...CARD_DEPTH,
        borderWidth: 1,
        borderColor: open ? colors.em : on ? colors.emLine : colors.border,
        backgroundColor: on ? colors.emDim : colors.card,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ width: DISC, height: DISC, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.em : colors.sub }}>
          {art ? <Image source={art} style={{ width: 28, height: 28 }} resizeMode="contain" accessibilityIgnoresInvertColors /> : <Icon name={icon} size={16} color={on ? onAccent : colors.mutedHi} strokeWidth={2} />}
        </View>
        {opens && <Icon name={open ? 'chevD' : 'chevR'} size={13} color={colors.muted} strokeWidth={2} />}
        {pro ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.em }}>Pro</Text> : null}
      </View>
      <View>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={label.includes(' ') ? 2 : 1} adjustsFontSizeToFit style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.ink }}>{label}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: SIZE.xs, fontFamily: fonts.medium, color: on ? colors.em : colors.mutedHi, marginTop: 2 }}>{value}</Text>
      </View>
    </Pressable>
  );
}
