// The planned meal in Quick log (T1, 12-10): Plan the week saves a meal for today, and this card puts it
// where people log, the Hand's Q card sheet, first, as "Planned · chicken bowl · 520 cal · Log it".
// Same build as UsualCard (its sibling), so the two read as one family. Logging goes through
// lib/nutritionAi.ts logSized, the same save as the Food page's "Log the plan".
import React from 'react';
import { Text, View } from 'react-native';
import { A, BOLD, Btn, MONO, round, useKit } from './kit';
import { Sticker, stickerFor } from './plate';
import { sizedLabel, sumSized, type Sized } from '../../lib/nutritionAi';
import { RADIUS, SPACE, SIZE } from '../../lib/theme';

const STACK = 3; // stickers shown, overlapped; the names say the rest

/** `quiet` = the list below has items: the card stays put, dimmed, and Log it is off (as UsualCard). */
export function PlannedCard({ planned, quiet, mealLabel, onLog }: { planned: Sized[]; quiet?: boolean; mealLabel?: string; onLog: () => void }) {
  const k = useKit();
  const cal = sumSized(planned).cal;
  const line = planned.map(sizedLabel).join(' · ');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line, opacity: quiet ? 0.45 : 1 }}>
      <View style={{ flexDirection: 'row' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {planned.slice(0, STACK).map((x, j) => (
          <View key={`${x.recipeId ?? x.foodId}-${j}`} style={{ marginLeft: j ? -SPACE.lg : 0 }}>
            <Sticker id={stickerFor(x.food ?? sizedLabel(x))} size={36} />
          </View>
        ))}
      </View>
      <View style={{ flex: 1, gap: SPACE.xs }}>
        <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>
          Planned{mealLabel ? ` ${mealLabel.toLowerCase()}` : ''}
        </Text>
        <Text style={{ fontSize: SIZE.xs, lineHeight: 15 /* own geometry: two compact lines of names, as UsualCard */, ...BOLD, color: A.muted }} numberOfLines={2}>
          {line}
        </Text>
        <Text style={{ fontSize: SIZE.xs, ...MONO, color: A.muted }} numberOfLines={1}>
          {round(cal)} cal · from your week plan
        </Text>
      </View>
      {/* Opacity 1 on the button: the card already dims it, disabled must not dim it twice. */}
      <Btn
        label="Log it"
        kind="primary"
        size="md"
        onPress={onLog}
        disabled={quiet}
        style={{ opacity: 1 }}
        accessibilityLabel={quiet ? 'Your planned meal, off while the list below has items' : `Log your planned meal: ${line}`}
      />
    </View>
  );
}
