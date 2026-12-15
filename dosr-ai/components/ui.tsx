// Shared UI primitives used by the auth screens, the disclaimer and the stack
// sheets: a labelled text field and the primary button.
import React from 'react';
import { StyleSheet, Text, View, type TextInputProps } from 'react-native';
import { Pressable } from './Pressable';
import { useTheme } from '../lib/ThemeContext';
import { useOnAccent } from './nutrition/kit';
import { haptic } from '../lib/haptics';
import { RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, fonts } from '../lib/theme';
import { Icon, type IconName } from './Icon';
import { AppTextInput, fieldLabel, fieldStyle } from './Input';

export function TextField({
  label,
  ...props
}: { label?: string } & TextInputProps) {
  const { colors } = useTheme();
  return (
    <View>
      {label ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={fieldLabel(colors)}>{label}</Text> : null}
      <AppTextInput
        maxLength={props.multiline ? 1000 : 80}
        {...props}
        style={[fieldStyle(colors), { paddingVertical: SPACE.lg }, props.style]}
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
  const onAccent = useOnAccent(); // ink on an accent fill: white on Crimson (C4 #21)
  return (
    <Pressable
      onPress={() => {
        haptic('medium');
        onPress();
      }}
      disabled={disabled}
      style={[ui.primaryBtn, { backgroundColor: disabled ? colors.sub : colors.em }]}
    >
      {icon && <Icon name={icon} size={16} color={disabled ? colors.muted : onAccent} strokeWidth={2.6} />}
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[ui.primaryBtnText, { color: disabled ? colors.muted : onAccent }]}>{label}</Text>
    </Pressable>
  );
}

const ui = StyleSheet.create({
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
});
