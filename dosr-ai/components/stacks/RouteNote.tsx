// The route chip on a stack's compound: "Into the muscle" / "Under the skin" / "Muscle or skin".
// Tap it for why, the difference between the two, and the pin lesson (Alex 1.0.5).
// Low-noise: one chip until you ask.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useAppData } from '../../lib/AppDataContext';
import { ROUTE_DIFF, routeInfo } from '../../lib/routeInfo';

const LESSON_TITLE = { 'how-to-pin': 'How to pin under the skin', 'how-to-pin-im': 'How to pin into the muscle' } as const;

export function RouteNote({ compound }: { compound: string }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { customCompounds } = useAppData();
  const [open, setOpen] = useState(false);
  const info = routeInfo(compound, (customCompounds || []) as { name: string; route?: string }[]);
  if (!info) return null;

  return (
    <View style={{ gap: 8 }}>
      <Pressable
        onPress={() => {
          haptic('light');
          setOpen((o) => !o);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${info.chip}. ${open ? 'Hide' : 'Show'} the difference`}
        hitSlop={6}
        style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: colors.emLine, backgroundColor: colors.emDim, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 }}
      >
        <Icon name="droplet" size={11} color={colors.em} />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 11.5, fontFamily: fonts.bold, color: colors.em }}>{info.chip}</Text>
        <Icon name={open ? 'chevU' : 'chevD'} size={10} color={colors.em} />
      </Pressable>

      {open && (
        <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.body, fontSize: 13, color: colors.text }}>{info.line}</Text>
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ width: 56 }} />
              <Text style={{ flex: 1, fontSize: 10.5, fontFamily: fonts.bold, color: colors.mutedHi, letterSpacing: 0.4 }}>UNDER THE SKIN</Text>
              <Text style={{ flex: 1, fontSize: 10.5, fontFamily: fonts.bold, color: colors.mutedHi, letterSpacing: 0.4 }}>INTO THE MUSCLE</Text>
            </View>
            {ROUTE_DIFF.map((r) => (
              <View key={r.title} style={{ flexDirection: 'row', gap: 8 }}>
                <Text style={{ width: 56, fontSize: 11.5, fontFamily: fonts.bold, color: colors.white }}>{r.title}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: 11.5, lineHeight: 16, fontFamily: fonts.regular, color: info.kind === 'IM' ? colors.mutedHi : colors.text }}>{r.skin}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: 11.5, lineHeight: 16, fontFamily: fonts.regular, color: info.kind === 'SubQ' ? colors.mutedHi : colors.text }}>{r.muscle}</Text>
              </View>
            ))}
          </View>
          {info.lessons.map((id) => (
            <Pressable
              key={id}
              onPress={() => {
                haptic('light');
                router.push({ pathname: '/learn/[id]', params: { id } } as never);
              }}
              accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
            >
              <Text style={{ flex: 1, fontSize: 12.5, fontFamily: fonts.bold, color: colors.em }}>{LESSON_TITLE[id]}</Text>
              <Icon name="chevR" size={12} color={colors.em} />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
