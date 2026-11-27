// Shared pieces for the Water v2 screens (app/more/water.tsx, water-settings.tsx).
import React from 'react';
import { Text, View, type ViewStyle } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { C, fonts, RADIUS, SIZE, SPACE, TYPE, waterColor } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { type WaterButtonKind } from '../../lib/water';

export function Header({
  title,
  sub,
  onBack,
  right,
}: {
  title: string;
  sub?: string;
  onBack: () => void;
  right?: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACE.lg, paddingTop: SPACE.md, paddingBottom: SPACE.sm }}>
      <RoundButton icon="chevL" label="Go back" onPress={onBack} />
      <View style={{ alignItems: 'center' }}>
        <Text style={{ fontSize: SIZE.xl, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, letterSpacing: -0.5 }}>{title}</Text>
        {sub ? <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi, marginTop: 1 }}>{sub}</Text> : null}
      </View>
      {right ?? <View style={{ width: 36 }} />}
    </View>
  );
}

export function RoundButton({
  icon,
  label,
  onPress,
}: {
  icon: React.ComponentProps<typeof Icon>['name'];
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        width: 36,
        height: 36,
        borderRadius: RADIUS.md,
        backgroundColor: colors.sub,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={icon} size={16} color={colors.mutedHi} strokeWidth={2} />
    </Pressable>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        { backgroundColor: colors.card, ...CARD_DEPTH, borderWidth: 1, borderColor: '#23232b', borderRadius: 16, padding: 16, gap: 12 },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Kicker({ text }: { text: string }) {
  const { colors } = useTheme();
  return <Text style={{ ...TYPE.kicker, color: colors.mutedHi }}>{text}</Text>;
}

/** A row inside a card: title + optional sub on the left, a control on the right. */
export function Row({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: SPACE.md,
        minHeight: 54,
        paddingVertical: SPACE.sm,
        paddingHorizontal: SPACE.lg,
        borderRadius: RADIUS.md,
        backgroundColor: colors.surface,
      }}
    >
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ ...TYPE.rowTitle, color: colors.white }}>{title}</Text>
        {sub ? <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.mutedHi }}>{sub}</Text> : null}
      </View>
      {children}
    </View>
  );
}

/** Two-or-more option switch (oz/ml, Set for me / I'll set it). */
export function Segment<T extends string>({
  options,
  value,
  onChange,
  color,
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  color?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b', borderRadius: 11, padding: 3 }}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable
            key={o.id}
            onPress={() => {
              haptic('light');
              onChange(o.id);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={{ paddingVertical: 7, paddingHorizontal: 14, borderRadius: RADIUS.sm, backgroundColor: on ? color ?? waterColor() : 'transparent' }}
          >
            <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, fontWeight: '700', color: on ? C.bg : colors.mutedHi }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Stepper({ value, onMinus, onPlus }: { value: string; onMinus: () => void; onPlus: () => void }) {
  const { colors } = useTheme();
  const btn = (label: string, on: () => void) => (
    <Pressable
      onPress={() => {
        haptic('light');
        on();
      }}
      accessibilityRole="button"
      accessibilityLabel={label === '−' ? 'Less' : 'More'}
      hitSlop={4}
      // own geometry: a fixed 32 px stepper button; its #23232b edge has no exact token, so the line stays as is
      style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b', alignItems: 'center', justifyContent: 'center' }}
    >
      {/* own geometry: the sign sits in a fixed 32 px button */}
      <Text style={{ fontSize: 16, fontFamily: fonts.bold, color: colors.white }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {btn('−', onMinus)}
      <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.md, color: waterColor(), minWidth: 58, textAlign: 'center' }}>{value}</Text>
      {btn('+', onPlus)}
    </View>
  );
}

/** The little bottle / glass / cup drawings from the canvas, in water blue. */
export function Vessel({ kind, size = 22 }: { kind: WaterButtonKind; size?: number }) {
  const h = size;
  const w = Math.round(size * 0.8);
  if (kind === 'bottle')
    return (
      <Svg width={w} height={h} viewBox="0 0 18 26">
        <Rect x={5} y={0} width={8} height={5} rx={1.5} fill="#ffffff" />
        <Path d="M3 6 L15 6 L16 24 A2 2 0 0 1 14 26 L4 26 A2 2 0 0 1 2 24 Z" fill={waterColor()} />
      </Svg>
    );
  if (kind === 'glass')
    return (
      <Svg width={w} height={h} viewBox="0 0 18 26">
        <Path d="M2 4 L16 4 L14 24 A2 2 0 0 1 12 26 L6 26 A2 2 0 0 1 4 24 Z" fill={waterColor()} />
      </Svg>
    );
  if (kind === 'cup')
    return (
      <Svg width={Math.round(size * 0.95)} height={h} viewBox="0 0 22 26">
        <Path d="M2 8 L16 8 L15 24 A2 2 0 0 1 13 26 L5 26 A2 2 0 0 1 3 24 Z" fill={waterColor()} />
        <Path d="M16 12 C21 12 21 20 16 20" fill="none" stroke="#ffffff" strokeWidth={2.5} />
      </Svg>
    );
  return (
    <Svg width={w} height={h} viewBox="0 0 24 30">
      <Path d="M12 3 C12 3 4 13 4 19 A8 8 0 0 0 20 19 C20 13 12 3 12 3 Z" fill={waterColor()} />
    </Svg>
  );
}
