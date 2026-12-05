// LoaderPanel — the frame every Log a lift loader sits in, matching the
// approved boards 6–9: one bordered panel with a header (small label, the big
// number, a detail line, and est. 1RM / PR pace on the right), the drawing
// edge to edge, then a divider and the controls as tiles with their own
// background. Shared pieces live here so the four loaders can't drift apart.
import React from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Pressable } from '../Pressable';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';

export function LoaderPanel({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: RADIUS.lg,
        overflow: 'hidden',
      }}
    >
      {children}
    </View>
  );
}

export function LoaderHeader({
  label,
  value,
  unit,
  detail,
  right,
}: {
  label: string;
  value: React.ReactNode;
  unit: string;
  detail?: React.ReactNode;
  right?: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingHorizontal: SPACE.md, paddingTop: SPACE.md, gap: SPACE.md }}>
      <View style={{ flexShrink: 1 }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.bold, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' }}>
          {label}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.xs }}>
          {typeof value === 'string' || typeof value === 'number' ? (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 36 /* own geometry: the Dumbbell field sizes itself 23 per char at 36 */, lineHeight: 42, fontWeight: '800', fontFamily: fonts.mono, color: colors.white, letterSpacing: -1.2 }}>
              {value}
            </Text>
          ) : (
            value
          )}
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>{unit}</Text>
        </View>
        {typeof detail === 'string' ? (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono }}>{detail}</Text>
        ) : (
          detail ?? null
        )}
      </View>
      {right ? <View style={{ alignItems: 'flex-end', gap: SPACE.sm }}>{right}</View> : null}
    </View>
  );
}

/** A thin rule across the whole panel, with optional padding under it. */
export function PanelDivider() {
  const { colors } = useTheme();
  return <View style={{ height: 1, backgroundColor: colors.border }} />;
}

/** "each side 45 35 2.5": small chips naming the plates on one side. */
export function PlateChips({ label, weights, newest }: { label: string; weights: string[]; newest?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, marginTop: SPACE.xs, flexWrap: 'wrap' }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 9.5 /* own geometry: matches the plate chips */, color: colors.muted, fontFamily: fonts.mono, fontWeight: '700', marginRight: 3 /* own geometry: matches the plate chips */ }}>{label}</Text>
      {weights.map((w, i) => (
        <View
          key={`${w}-${i}`}
          style={{
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: i === newest ? colors.emLine : colors.border,
            borderRadius: 4,
            paddingHorizontal: SPACE.xs,
          }}
        >
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 9.5 /* own geometry: tiny plate chip */, fontFamily: fonts.mono, fontWeight: '800', color: i === newest ? colors.em : colors.text }}>{w}</Text>
        </View>
      ))}
    </View>
  );
}

/** The plate buttons: tiles with their own background, discs on one centre line. */
export function PlateTiles({
  plates,
  unit,
  label,
  onAdd,
}: {
  plates: { weight: number; halfHeight: number }[];
  unit: string;
  label: (w: string) => string;
  onAdd: (w: number) => void;
}) {
  const { colors } = useTheme();
  const fmt = (n: number) => String(Math.round(n * 100) / 100);
  return (
    <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
      {plates.map((p) => {
        const d = Math.round(16 + (p.halfHeight / 57) * 26);
        return (
          <Pressable
            key={p.weight}
            onPress={() => onAdd(p.weight)}
            accessibilityRole="button"
            accessibilityLabel={label(`${fmt(p.weight)} ${unit}`)}
            style={({ pressed }) => ({
              flex: 1,
              height: 72,
              borderRadius: RADIUS.md,
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
              gap: SPACE.xs,
              transform: [{ scale: pressed ? 0.95 : 1 }],
            })}
          >
            <View style={{ height: 44, justifyContent: 'center', alignItems: 'center' }}>
              <Svg width={d} height={d} viewBox="0 0 40 40">
                <Circle cx={20} cy={20} r={19} fill="#26262d" stroke="#44444f" strokeWidth={1.4} />
                <Circle cx={20} cy={20} r={16.5} fill="none" stroke={colors.em} strokeWidth={1.6} />
                <Circle cx={20} cy={20} r={13.5} fill="none" stroke="#1a1a20" strokeWidth={2} />
                <Circle cx={20} cy={20} r={5} fill="#8a8a94" />
                <Circle cx={20} cy={20} r={2.6} fill="#0e0e11" />
              </Svg>
            </View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 12 /* own geometry: fixed 72 tall tile, several across */, fontFamily: fonts.mono, fontWeight: '800', color: colors.white }}>{fmt(p.weight)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Undo / Strip, centred under the tiles. */
export function PanelActions({ actions }: { actions: { label: string; onPress: () => void; disabled?: boolean }[] }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: SPACE.sm }}>
      {actions.map((a) => (
        <Pressable
          key={a.label}
          onPress={() => {
            if (a.disabled) return;
            haptic('light');
            a.onPress();
          }}
          accessibilityRole="button"
          accessibilityState={{ disabled: !!a.disabled }}
          style={{ minHeight: 36, paddingHorizontal: SPACE.md, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', opacity: a.disabled ? 0.45 : 1 }}
        >
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, fontWeight: '700', color: colors.mutedHi }}>{a.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** A small segmented control (bar weight, sled). */
export function MiniSegment<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: SPACE.xs, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.sm, padding: 2 }}>
      {options.map((o) => {
        const sel = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => {
              haptic('tick');
              onChange(o.value);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: sel }}
            style={{ minHeight: 28, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.sm, justifyContent: 'center', backgroundColor: sel ? colors.border : 'transparent' }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 10 /* own geometry: segment pill in the header */, fontFamily: fonts.bold, fontWeight: '700', color: sel ? colors.white : colors.mutedHi }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const panelPad: StyleProp<ViewStyle> = { paddingHorizontal: SPACE.md, paddingTop: SPACE.md, paddingBottom: SPACE.md, gap: SPACE.md };
