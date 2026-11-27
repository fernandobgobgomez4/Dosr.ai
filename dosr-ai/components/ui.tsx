// Shared UI primitives — themed building blocks used across every ported
// screen. Keeps individual screen files concise and visually consistent.
import React from 'react';
import {
  Keyboard,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Pressable } from './Pressable';
import { useTheme } from '../lib/ThemeContext';
import { useDepth } from '../lib/depth';
import { haptic } from '../lib/haptics';
import { RADIUS, SIZE, SPACE, fonts, TYPE } from '../lib/theme';
import { Icon, type IconName } from './Icon';

import { AppTextInput, fieldLabel, fieldStyle } from './Input';
export function ScreenScroll({
  children,
  contentStyle,
  refreshing,
  onRefresh,
}: {
  children: React.ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={!!refreshing}
              onRefresh={onRefresh}
              tintColor={colors.em}
              colors={[colors.em]}
              progressBackgroundColor={colors.card}
            />
          ) : undefined
        }
      >
        {/* Tapping empty space dismisses the keyboard. */}
        <Pressable style={[ui.scrollContent, contentStyle]} onPress={() => Keyboard.dismiss()}>
          {children}
        </Pressable>
      </ScrollView>
    </View>
  );
}

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const depth = useDepth();
  return (
    <View style={[ui.card, depth.card, style]}>
      {children}
    </View>
  );
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  return <Text style={[ui.sectionLabel, { color: colors.mutedHi }]}>{children}</Text>;
}

export function TextField({
  label,
  ...props
}: { label?: string } & TextInputProps) {
  const { colors } = useTheme();
  return (
    <View>
      {label ? <Text style={fieldLabel(colors)}>{label}</Text> : null}
      <AppTextInput
        maxLength={props.multiline ? 1000 : 80}
        {...props}
        style={[fieldStyle(colors), { paddingVertical: 14 }, props.style]}
      />
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  icon,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: IconName;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptic('medium');
        onPress();
      }}
      disabled={disabled}
      style={[ui.primaryBtn, { backgroundColor: disabled ? colors.sub : colors.em }]}
    >
      {icon && <Icon name={icon} size={16} color={disabled ? colors.muted : '#000'} strokeWidth={2.6} />}
      <Text style={[ui.primaryBtnText, { color: disabled ? colors.muted : '#000' }]}>{label}</Text>
    </Pressable>
  );
}

export function GhostButton({ label, onPress, icon }: { label: string; onPress: () => void; icon?: IconName }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptic('light');
        onPress();
      }}
      style={[ui.ghostBtn, { backgroundColor: colors.sub, borderColor: colors.border }]}
    >
      {icon && <Icon name={icon} size={15} color={colors.text} />}
      <Text style={[ui.ghostBtnText, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

export type SegOption = { key: string; label: string };

export function Segmented({
  options,
  value,
  onChange,
}: {
  options: SegOption[];
  value: string;
  onChange: (key: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[ui.segGroup, { backgroundColor: colors.bg, borderColor: colors.border }]}>
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => {
              haptic('light');
              onChange(o.key);
            }}
            hitSlop={6}
            style={[ui.segPill, active && { backgroundColor: colors.emDim, borderColor: colors.emLine }]}
          >
            <Text style={[ui.segText, { color: active ? colors.em : colors.mutedHi }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function StatTile({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[ui.statTile, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[ui.statLabel, { color: colors.mutedHi }]}>{label.toUpperCase()}</Text>
      <Text style={[ui.statValue, { color: accent ? colors.em : colors.white }]}>{value}</Text>
    </View>
  );
}

export function EmptyState({ icon, title, sub }: { icon: IconName; title: string; sub?: string }) {
  const { colors } = useTheme();
  return (
    <View style={ui.empty}>
      <View style={[ui.emptyIcon, { backgroundColor: colors.emDim, borderColor: colors.emLine }]}>
        <Icon name={icon} size={28} color={colors.em} />
      </View>
      <Text style={[ui.emptyTitle, { color: colors.text }]}>{title}</Text>
      {sub ? <Text style={[ui.emptySub, { color: colors.muted }]}>{sub}</Text> : null}
    </View>
  );
}

const ui = StyleSheet.create({
  scrollContent: { padding: SPACE.lg, gap: SPACE.lg, paddingBottom: 48 },
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.lg },
  sectionLabel: { ...TYPE.kicker },
  fieldLabel: { fontSize: SIZE.xs, fontWeight: '700', letterSpacing: 1, fontFamily: fonts.bold },
  // paddingVertical matches the onboarding form fields (14 ≈ 48pt) so auth
  // screens don't feel more cramped than the rest of the first-run flow.
  input: { borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, paddingVertical: 14, fontSize: 14, fontFamily: fonts.regular }, // unused; left as it was
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.sm,
    borderRadius: RADIUS.md,
    paddingVertical: SPACE.lg,
    minHeight: 52,
  },
  primaryBtnText: { fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.extrabold },
  ghostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.sm,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingVertical: SPACE.md,
    paddingHorizontal: SPACE.lg,
    minHeight: 44,
  },
  ghostBtnText: { fontSize: SIZE.md, fontWeight: '700', fontFamily: fonts.bold },
  segGroup: { flexDirection: 'row', gap: 3, borderWidth: 1, borderRadius: RADIUS.md, padding: 3 }, // own geometry: 3 px inset
  segPill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: RADIUS.sm,
    paddingVertical: SPACE.md,
    minHeight: 44,
  },
  segText: { fontSize: 14, fontWeight: '700', fontFamily: fonts.bold }, // own geometry: multi-up segment pills
  statTile: { flex: 1, borderWidth: 1, borderRadius: RADIUS.md, padding: SPACE.md },
  statLabel: { ...TYPE.kicker },
  statValue: { fontSize: 20, fontWeight: '800', letterSpacing: -0.4, marginTop: SPACE.xs, fontFamily: fonts.mono }, // own geometry: number in a multi-up tile
  empty: { alignItems: 'center', gap: SPACE.md, paddingVertical: 40 },
  emptyIcon: { width: 64, height: 64, borderRadius: RADIUS.lg, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: SIZE.md, fontWeight: '700', fontFamily: fonts.bold },
  emptySub: { fontSize: SIZE.sm, textAlign: 'center', maxWidth: 260, lineHeight: 19, fontFamily: fonts.regular },
});
