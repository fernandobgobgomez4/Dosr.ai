// History's sections (11-05 wheel rework; E27 12-10): History (every log, the binder,
// components/history/HistoryHome.tsx), Pins (the dose log, app/more/history.tsx?tab=pins) and
// Safety (symptoms + interactions, app/more/safety.tsx), which lost its own wedge. Two big text tabs with an underline, so it reads as a section switch,
// distinct from each screen's own pill strip underneath.
import React from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Pressable } from './Pressable';
import { useTheme } from '../lib/ThemeContext';
import { SIZE, SPACE, fonts } from '../lib/theme';
import { haptic } from '../lib/haptics';

const SECTIONS = [
  { id: 'all', l: 'History', route: '/more/history' },
  { id: 'doses', l: 'Pins', route: '/more/history?tab=pins' },
  { id: 'safety', l: 'Safety', route: '/more/safety' },
] as const;

export function HistorySwitch({ active }: { active: 'all' | 'doses' | 'safety' }) {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <View style={{ flexDirection: 'row', gap: SPACE.xl, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      {SECTIONS.map((s) => {
        const on = s.id === active;
        return (
          <Pressable
            key={s.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            hitSlop={8}
            onPress={() => {
              if (on) return;
              haptic('tick');
              router.replace(s.route as never);
            }}
            style={{ paddingVertical: SPACE.md, borderBottomWidth: 2, borderBottomColor: on ? colors.em : 'transparent', marginBottom: -1 }}
          >
            <Text style={{ fontSize: SIZE.md, fontFamily: fonts.semibold, fontWeight: '600', color: on ? colors.white : colors.mutedHi }}>{s.l}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
