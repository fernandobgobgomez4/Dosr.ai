// The equipment row over every lift list (One lift > Change, Swap, Add a lift): one tap narrows the list,
// together with the search.
import React from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { useOnAccent } from '../nutrition/kit';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, TEXT_SCALE_CAP } from '../../lib/theme';

export const EQUIP_FILTERS = [
  { id: 'all', l: 'All' },
  { id: 'barbell', l: 'Barbell' },
  { id: 'dumbbell', l: 'Dumbbell' },
  { id: 'machine', l: 'Machine' },
  { id: 'cable', l: 'Cable' },
  { id: 'bw', l: 'Bodyweight' },
];

/** An even 3 × 2 grid. */
export function EquipFilter({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 /* own geometry: 3 x 2 grid */ }}>
      {EQUIP_FILTERS.map((f) => {
        const sel = value === f.id;
        return (
          <Pressable
            key={f.id}
            onPress={() => onChange(f.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: sel }}
            style={{ flexBasis: '31%', flexGrow: 1, minHeight: 40, backgroundColor: sel ? colors.em : colors.card, borderWidth: 1, borderColor: sel ? colors.em : colors.border, borderRadius: RADIUS.sm, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold, color: sel ? onAccent : colors.mutedHi }}>{f.l}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
