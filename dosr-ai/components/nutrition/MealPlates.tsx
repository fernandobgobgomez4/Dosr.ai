// The day's meals on Nutrition (12-26, "too much text"): one small plate each. Eaten = the food on it; next = a
// plus in food's colour; the rest wait empty. A tap opens the meal, or logs to it.
import React from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { Sticker, stickerFor } from './plate';
import { A, BOLD, round, useKit } from './kit';
import { timeLabel, type MealState } from '../../lib/nutritionPlan';
import { artGround } from '../parts/PartArt';
import { PART_ART, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';

const SIZE_OF = 74;

function MealPlate({ meal: m, next, color, onPress }: { meal: MealState; next: boolean; color: string; onPress: () => void }) {
  const k = useKit();
  // One of each food, up to three, so a plate reads at a glance.
  const foods = [...new Set(m.items.map((i) => stickerFor(i.food, i.macro)))].slice(0, 3);
  const s = foods.length > 1 ? 34 : 46;
  const ring = foods.length ? PART_ART.rice : next ? color : k.line;
  return (
    <Pressable onPress={onPress} feel="dim" accessibilityRole="button" accessibilityLabel={foods.length ? `${m.label}, ${round(m.eaten.cal)} calories, open` : `${m.label}, nothing yet, log food`} style={{ width: `${100 / 4}%`, alignItems: 'center', gap: SPACE.sm, paddingVertical: SPACE.sm }}>
      <View style={{ width: SIZE_OF, height: SIZE_OF, borderRadius: SIZE_OF / 2, borderWidth: 2, borderColor: ring, backgroundColor: foods.length ? artGround('food', 0.08) : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {foods.length ? (
          <View style={{ width: SIZE_OF - 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center' }}>
            {foods.map((id, i) => <View key={id} style={{ marginLeft: i % 2 ? -8 : 0, marginTop: i === 2 ? -12 : 0 }}><Sticker id={id} size={s} /></View>)}
          </View>
        ) : next ? <Icon name="plus" size={24} color={color} strokeWidth={2.6} /> : null}
      </View>
      <View style={{ alignItems: 'center' }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.sm, ...BOLD, color: foods.length || next ? k.white : A.muted }}>{m.label}</Text>
        {foods.length ? null : <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, ...BOLD, color: next ? color : A.muted }}>{timeLabel(m.time)}</Text>}
      </View>
    </Pressable>
  );
}

export function MealPlates({ meals, nextId, color, onPick }: { meals: MealState[]; nextId?: string; color: string; onPick: (m: MealState) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
      {meals.map((m) => <MealPlate key={m.id} meal={m} next={m.id === nextId} color={color} onPress={() => onPick(m)} />)}
    </View>
  );
}
