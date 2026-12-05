// "Tie it to…" — the reminder anchor picker (habit layer, lib/habit.ts). One row
// of chips shared by the reminder sheet (ReminderAsk) and Settings. Tapping the
// picked chip again clears it: the anchor is optional.
import React from 'react';
import { Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { useTheme } from '../lib/ThemeContext';
import { RADIUS, SIZE, SPACE, fonts, TEXT_SCALE_CAP } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { ANCHORS, type AnchorKey } from '../lib/habit';

export function AnchorChips({
  value,
  onChange,
  center,
}: {
  value: string | null;
  onChange: (key: AnchorKey | null) => void;
  center?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm, justifyContent: center ? 'center' : 'flex-start' }}>
      {ANCHORS.map((a) => {
        const on = value === a.key;
        return (
          <Pressable
            key={a.key}
            onPress={() => {
              haptic('light');
              onChange(on ? null : a.key);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`Tie the reminder to ${a.label}`}
            style={{
              height: 34,
              paddingHorizontal: SPACE.md,
              borderRadius: RADIUS.md,
              borderWidth: 1,
              justifyContent: 'center',
              backgroundColor: on ? colors.emDim : colors.surface,
              borderColor: on ? colors.emLine : colors.border,
            }}
          >
            <Text
              maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, fontWeight: '600', color: on ? colors.em : colors.text }}
            >
              {a.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
