// Settings tiles (build 55, D6; Fernando 12-26: "too much text... a different way to format it"). One
// tile per setting, like a phone's Control Center: icon, name, what it's on now. Its icon lights up when it's on. Two even columns (Fernando 12-26: cleaner and sharper). Three kinds:
// a switch flips, a two-way choice swaps to the other one, and a tile that needs more (`open` set)
// opens its panel right under its row.
import React from 'react';
import { Image, Text, View, type ImageSourcePropType } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon, type IconName } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { haptic } from '../../lib/haptics';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE } from '../../lib/theme';

const ICON = 20; // own geometry: the tile's icon

/** A row of tiles that share the width. */
export function TileRow({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: SPACE.sm }}>{children}</View>;
}

export function SettingTile({ icon, art, label, value, on, open, pro, onPress }: {
  icon: IconName;
  /** Kuma's own face, in place of the icon. */
  art?: ImageSourcePropType;
  label: string;
  value: string;
  /** Lit. Leave it out on a choice (units, look), which is neither on nor off. */
  on?: boolean;
  /** Set on a tile that opens a panel. */
  open?: boolean;
  /** Pro only, and they don't have it: says so before the tap opens the plans. */
  pro?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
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
        flex: 1,
        minWidth: 0,
        minHeight: 64,
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.sm,
        padding: SPACE.md,
        borderRadius: RADIUS.lg,
        borderWidth: 1,
        borderColor: open ? colors.em : colors.borderHi,
        backgroundColor: colors.card,
      }}
    >
      {art ? <Image source={art} style={{ width: ICON, height: ICON, transform: [{ scale: 1.3 }] }} resizeMode="contain" accessibilityIgnoresInvertColors /> : <Icon name={icon} size={ICON} color={on ? colors.em : colors.ink} strokeWidth={2} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={label.includes(' ') ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.65} style={{ fontSize: SIZE.md, lineHeight: 20, fontFamily: fonts.bold, color: colors.ink, letterSpacing: -0.2 }}>{label}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} style={{ fontSize: SIZE.sm, lineHeight: 18, fontFamily: fonts.medium, color: on ? colors.em : colors.mutedHi }}>{value}</Text>
      </View>
      {pro ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.em, alignSelf: 'flex-start' }}>Pro</Text> : null}
      {opens && <Icon name={open ? 'chevD' : 'chevR'} size={13} color={colors.muted} strokeWidth={2} />}
    </Pressable>
  );
}
