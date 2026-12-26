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
import { Pressable } from '../Pressable';
import type { Usual } from '../../lib/usuals';
import { RADIUS, SPACE, SIZE, TEXT_SCALE_CAP } from '../../lib/theme';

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

/** Nothing set yet: the same card with empty plates. Log it opens the pick-your-usual step (his 12-25). */
export function UsualEmpty({ onSet }: { onSet: () => void }) {
  const k = useKit();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line }}>
      <View style={{ flexDirection: 'row' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {[0, 1, 2].map((j) => <View key={j} style={{ marginLeft: j ? -SPACE.lg : 0, width: 36, height: 36, borderRadius: RADIUS.pill, borderWidth: 2, borderStyle: 'dashed', borderColor: A.dim, backgroundColor: k.tile }} />)}
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>Your usual</Text>
      <Btn label="Log it" kind="primary" size="md" onPress={onSet} accessibilityLabel="Log your usual: pick what it is first" />
    </View>
  );
}

/** `rest` = how many of its foods aren't in the meal yet (fewer than all = "Log the rest"). Tap the name to change it. */
export function UsualCard({ usual, rest, onLog, onEdit }: { usual: Usual; rest: number; onLog: () => void; onEdit: () => void }) {
  const k = useKit();
  const cal = usual.items.reduce((s, x) => s + totalsOf(x.food, x.servings).cal, 0);
  const shown = usual.items.slice(0, STACK);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line }}>
      <View style={{ flexDirection: 'row' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {shown.map((x, j) => (
          <View key={x.food.id} style={{ marginLeft: j ? -SPACE.lg : 0 }}>
            <Sticker id={stickerFor(x.food)} size={36} />
          </View>
        ))}
      </View>
      <Pressable onPress={onEdit} feel="dim" accessibilityRole="button" accessibilityLabel="Change your usual" style={{ flex: 1, gap: SPACE.xs }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>Your usual</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }} numberOfLines={1}>{round(cal)} cal · change</Text>
      </Pressable>
      <Btn
        label={rest < usual.items.length ? 'Log the rest' : 'Log it'}
        kind="primary"
        size="md"
        onPress={onLog}
        accessibilityLabel={`${rest < usual.items.length ? 'Log the rest of your usual' : 'Log your usual'}: ${usualLine(usual)}`}
      />
    </View>
  );
}
