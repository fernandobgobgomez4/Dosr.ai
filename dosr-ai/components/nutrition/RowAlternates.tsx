// Nothing hidden (1.0.9 brief, part 4): under a tapped Quick log row, three other foods of the same
// kind (lib/alternates.ts), one tap swaps, and "Search every food ›" for anything else. Inline, so
// the sheet never steps aside for the common fix.
import React from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { A, BOLD, MONO, round, useKit } from './kit';
import { Sticker, stickerFor } from './plate';
import { amountLabel } from './amount';
import { haptic } from '../../lib/haptics';
import type { Food } from '../../lib/foods';
import { RADIUS, SPACE, SIZE } from '../../lib/theme';

export type Alt = { food: Food; servings: number };

export function RowAlternates({ alts, onPick, onSearch }: { alts: Alt[]; onPick: (a: Alt) => void; onSearch: () => void }) {
  const k = useKit();
  return (
    <View style={{ paddingHorizontal: SPACE.md, paddingBottom: SPACE.md, gap: SPACE.sm }}>
      {alts.length > 0 && <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>Or one of these</Text>}
      {alts.map((a) => (
        <Pressable
          key={a.food.id}
          onPress={() => {
            haptic('light');
            onPick(a);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Use ${a.food.name}, ${amountLabel(a.food, a.servings)}`}
          feel="dim"
          style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 48, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: k.card, borderWidth: 1, borderColor: k.line }}
        >
          <Sticker id={stickerFor(a.food)} size={28} />
          <Text style={{ flex: 1, fontSize: SIZE.sm, ...BOLD, color: k.white }} numberOfLines={1}>
            {a.food.name}
          </Text>
          <Text style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }} numberOfLines={1}>
            {amountLabel(a.food, a.servings, true)} · {round(a.food.cal * a.servings)} cal
          </Text>
        </Pressable>
      ))}
      <Pressable onPress={onSearch} accessibilityRole="button" accessibilityLabel="Search every food" feel="dim" hitSlop={SPACE.xs} style={{ minHeight: 40, justifyContent: 'center' }}>
        <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.accent }}>Search every food ›</Text>
      </Pressable>
    </View>
  );
}
