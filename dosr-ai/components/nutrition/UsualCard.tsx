// Your usual (1.0.9 brief, part 3): the meal you keep repeating, one tap logs all of it. Sits above
// Recent in Quick log. Its own component, from kit parts, so a restyle of the sheet around it (2b)
// doesn't touch it. The rule that finds a usual lives in lib/usuals.ts.
import React from 'react';
import { Text, View } from 'react-native';
import { A, BOLD, Btn, MONO, round, useKit } from './kit';
import { Sticker, stickerFor } from './plate';
import { niceNumber } from './amount';
import { totalsOf } from '../../lib/nutritionPlan';
import { portionMult } from '../../lib/foods';
import type { Usual } from '../../lib/usuals';
import { RADIUS, SPACE, SIZE } from '../../lib/theme';

const STACK = 3; // stickers shown, overlapped; the names say the rest

/** "Whole Eggs ×3 · White Bread": each food, with its count only when it isn't one portion. */
export function usualLine(u: Usual) {
  return u.items
    .map(({ food, servings }) => {
      const n = servings / portionMult(food);
      return Math.abs(n - 1) < 0.01 ? food.name : `${food.name} ×${niceNumber(n)}`;
    })
    .join(' · ');
}

/**
 * `rest` = how many of its foods aren't in the meal yet (fewer than all = "Log the rest").
 * `quiet` = the list below has items: the card stays put, dimmed, and Log it is off.
 */
export function UsualCard({ usual, rest, quiet, mealLabel, onLog }: { usual: Usual; rest: number; quiet?: boolean; mealLabel?: string; onLog: () => void }) {
  const k = useKit();
  const cal = usual.items.reduce((s, x) => s + totalsOf(x.food, x.servings).cal, 0);
  const shown = usual.items.slice(0, STACK);
  const line = usualLine(usual);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line, opacity: quiet ? 0.45 : 1 }}>
      <View style={{ flexDirection: 'row' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {shown.map((x, j) => (
          <View key={x.food.id} style={{ marginLeft: j ? -SPACE.lg : 0 }}>
            <Sticker id={stickerFor(x.food)} size={36} />
          </View>
        ))}
      </View>
      <View style={{ flex: 1, gap: SPACE.xs }}>
        <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>
          Your usual{mealLabel ? ` ${mealLabel.toLowerCase()}` : ''}
        </Text>
        <Text style={{ fontSize: SIZE.xs, lineHeight: 15 /* own geometry: two compact lines of names */, ...BOLD, color: A.muted }} numberOfLines={2}>
          {line}
        </Text>
        <Text style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }} numberOfLines={1}>
          {round(cal)} cal · {usual.days} of the last 14 days
        </Text>
      </View>
      {/* Opacity 1 on the button: the card already dims it, disabled must not dim it twice. */}
      <Btn
        label={rest < usual.items.length ? 'Log the rest' : 'Log it'}
        kind="primary"
        size="md"
        onPress={onLog}
        disabled={quiet}
        style={{ opacity: 1 }}
        accessibilityLabel={quiet ? 'Your usual, off while the list below has items' : `${rest < usual.items.length ? 'Log the rest of your usual' : 'Log your usual'}: ${line}`}
      />
    </View>
  );
}
