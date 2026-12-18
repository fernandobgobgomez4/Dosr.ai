// The route chip on a stack's compound: "Into the muscle" / "Under the skin" / "Muscle or skin".
// Tap it for why, the difference between the two, and the pin lesson (Alex 1.0.5).
// Low-noise: one chip until you ask.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, partColors, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useStack } from '../../lib/AppDataContext';
import { ROUTE_DIFF, routeInfo } from '../../lib/routeInfo';
import { useLessons } from '../../lib/learn/content';

/**
 * `onLeave` runs before a lesson link pushes: RouteNote sits inside an RN
 * Modal sheet, and a pushed screen opens *behind* a Modal, so the sheet has to
 * get out of the way first.
 */
export function RouteNote({ compound, onLeave }: { compound: string; onLeave?: () => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { customCompounds } = useStack();
  const [open, setOpen] = useState(false);
  // Titles from the lesson data (C5 #19), so a remote lesson edit shows here too.
  const lessons = useLessons();
  const info = routeInfo(compound, (customCompounds || []) as { name: string; route?: string }[]);
  if (!info) return null;

  return (
    <View style={{ gap: SPACE.sm }}>
      <Pressable
        onPress={() => {
          haptic('light');
          setOpen((o) => !o);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${info.chip}. ${open ? 'Hide' : 'Show'} the difference`}
        hitSlop={6}
        style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderWidth: 1, borderColor: colors.emLine, backgroundColor: colors.emDim, borderRadius: RADIUS.pill, paddingHorizontal: SPACE.md, paddingVertical: SPACE.xs }}
      >
        <Icon name="droplet" size={11} color={colors.em} />
        {/* own geometry: the route pill keeps its label size */}
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 11.5, fontFamily: fonts.bold, color: colors.em }}>{info.chip}</Text>
        <Icon name={open ? 'chevU' : 'chevD'} size={10} color={colors.em} />
      </Pressable>

      {open && (
        <View style={{ gap: SPACE.md, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: SPACE.md }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.body, color: colors.text }}>{info.line}</Text>
          <View style={{ gap: SPACE.sm }}>
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              <View style={{ width: 56 }} />
              <Text style={{ flex: 1, fontSize: SIZE.xs, fontFamily: fonts.bold, color: colors.mutedHi, letterSpacing: 0.4 }}>UNDER THE SKIN</Text>
              <Text style={{ flex: 1, fontSize: SIZE.xs, fontFamily: fonts.bold, color: colors.mutedHi, letterSpacing: 0.4 }}>INTO THE MUSCLE</Text>
            </View>
            {ROUTE_DIFF.map((r) => (
              <View key={r.title} style={{ flexDirection: 'row', gap: SPACE.sm }}>
                <Text style={{ width: 56, fontSize: 11.5 /* own geometry: the fixed 56 px name column */, fontFamily: fonts.bold, color: colors.ink }}>{r.title}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.xs, lineHeight: 16, fontFamily: fonts.regular, color: info.kind === 'IM' ? colors.mutedHi : colors.text }}>{r.skin}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.xs, lineHeight: 16, fontFamily: fonts.regular, color: info.kind === 'SubQ' ? colors.mutedHi : colors.text }}>{r.muscle}</Text>
              </View>
            ))}
          </View>
          {info.lessons.map((id) => lessons.find((l) => l.id === id)).filter((l) => l !== undefined).map((l) => (
            <Pressable
              key={l.id}
              onPress={() => {
                haptic('light');
                onLeave?.();
                router.push({ pathname: '/learn/[id]', params: { id: l.id } });
              }}
              accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, minHeight: 44 }}
            >
              <Text style={{ flex: 1, fontSize: SIZE.sm, fontFamily: fonts.bold, color: partColors().dose }}>{l.title}</Text>
              <Icon name="chevR" size={12} color={partColors().dose} />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
