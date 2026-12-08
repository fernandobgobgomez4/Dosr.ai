// The line (food lab "Type feel", B5 "The line", Fernando's pick 12-08): what Quick log has understood
// so far, as one short row under the text box. Recognised foods sit left to right joined by a quiet
// "+", the newest in the food colour and the earlier ones white, and the meal's calories close the row
// behind a food-colour rule. A food pops in (MOTION.spring.pop) the moment it joins or is corrected;
// nothing else on the row moves. Reduce Motion = it simply appears.
// Which foods are on it, and when (the "settle" rule), is Quick log's call: this only draws them.
// One row, never two: the foods scroll and the newest is kept in view; the calories never scroll.
import React, { useEffect, useRef } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { A, BOLD, MONO, round, useKit } from './kit';
import { MOTION } from '../../lib/motion';
import { useTheme } from '../../lib/ThemeContext';
import { partColors, SIZE, SPACE } from '../../lib/theme';

export type LineFood = { key: string; name: string; cal: number };

const ROW_H = 22; // own geometry: one line of SIZE.sm text
// own geometry: the rule before the calories, a 2 pt stroke as tall as the SIZE.sm cap height (a bar under 6 px keeps its own shape)
const RULE = { width: 2, height: 14, borderRadius: 1 } as const;

/** One food on the line. Pops when it first lands and again only when its own name changes. */
function Word({ name, color, reduced }: { name: string; color: string; reduced: boolean }) {
  const s = useSharedValue(reduced ? 1 : 0.6);
  const o = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) {
      s.value = 1;
      o.value = 1;
      return;
    }
    s.value = 0.6;
    o.value = 0;
    s.value = withSpring(1, MOTION.spring.pop);
    o.value = withTiming(1, { duration: MOTION.duration.fast });
  }, [name, reduced, s, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value, transform: [{ scale: s.value }] }));
  return (
    <Animated.View style={style}>
      <Text numberOfLines={1} style={{ fontSize: SIZE.sm, ...BOLD, color }}>
        {name}
      </Text>
    </Animated.View>
  );
}

export function FoodLine({ foods }: { foods: LineFood[] }) {
  const k = useKit();
  const food = partColors(useTheme().accentKey).food;
  const reduced = useReducedMotion();
  const scroll = useRef<ScrollView>(null);
  const cal = foods.reduce((s, f) => s + f.cal, 0);
  if (!foods.length) return null;
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${foods.map((f) => f.name).join(', ')}. ${round(cal)} calories`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, height: ROW_H }}
    >
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        // The newest food is the one being typed: keep the end of the row in view.
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: !reduced })}
        style={{ flex: 1 }}
        contentContainerStyle={{ alignItems: 'center', gap: SPACE.xs }}
      >
        {foods.map((f, i) => (
          <View key={f.key} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}>
            {i > 0 && <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.dim }}>+</Text>}
            <Word name={f.name} color={i === foods.length - 1 ? food : k.white} reduced={reduced} />
          </View>
        ))}
      </ScrollView>
      <View style={{ ...RULE, backgroundColor: food }} />
      <Text numberOfLines={1} style={{ fontSize: SIZE.sm, ...MONO, color: k.white }}>
        {round(cal).toLocaleString()}
        <Text style={{ color: A.muted }}> cal</Text>
      </Text>
    </View>
  );
}
