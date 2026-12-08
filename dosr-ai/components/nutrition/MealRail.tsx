// The meal selector (food lab round 2, A1 "Tab rail", Fernando's pick 12-08): meal names as words on
// one line, no boxes. The picked meal gets the food-colour bar on the rail, and each meal's time (or
// "now", "logged", "any time") sits under its name in mono. Four meals fit across the narrowest phone
// (320 pt) with no sideways scroll: each name shrinks a little, then ellipsizes, never wraps. A plan
// with more than four meals keeps four in view and scrolls the rest. A quiet "+" ends the rail
// (where "+ New" lives for good is still open; this is the smallest change).
import React, { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { A, BOLD, MONO, useKit } from './kit';
import { haptic } from '../../lib/haptics';
import { timeLabel, mealLogged, type MealState } from '../../lib/nutritionPlan';
import { useTheme } from '../../lib/ThemeContext';
import { partColors, SIZE, SPACE } from '../../lib/theme';

const IN_VIEW = 4;
const PLUS_W = 32; // own geometry: the "+" slot; its hitSlop takes the tap target to 44

const sub = (m: MealState) => (mealLogged(m) ? 'logged' : m.status === 'now' ? 'now' : m.kind === 'snack' ? 'any time' : timeLabel(m.time));

// Android on the new architecture ignores minimumFontScale and shrinks to 4 dp; its own raw prop
// (minimumFontSize, not in the TS types) holds the same 75% floor, then the name ellipsizes.
const ANDROID_FLOOR = (Platform.OS === 'android' ? { minimumFontSize: SIZE.md * 0.75 } : {}) as object;

export function MealRail({ meals, meal, onPick, onAdd }: { meals: MealState[]; meal?: string; onPick: (id: string) => void; onAdd?: () => void }) {
  const k = useKit();
  const food = partColors(useTheme().accentKey).food;
  const [railW, setRailW] = useState(0);
  const scroll = useRef<ScrollView>(null);
  const offset = useRef(0);
  const tabW = railW ? (railW - (onAdd ? PLUS_W : 0)) / IN_VIEW : 0; // only used when the rail scrolls
  const scrolls = meals.length > IN_VIEW;

  // More than four meals: keep the picked one in view (the clock's pick on open, the plan loading later).
  // A tapped tab is already in view, so a tap never moves the rail.
  const idx = meals.findIndex((m) => m.id === meal);
  const laidOut = useRef(false);
  useEffect(() => {
    if (!scrolls || !tabW || idx < 0) return;
    const left = idx * tabW;
    const inView = left >= offset.current - 1 && left + tabW <= offset.current + tabW * IN_VIEW + 1;
    if (!inView) {
      const x = Math.max(0, Math.min(left, (meals.length - IN_VIEW) * tabW));
      scroll.current?.scrollTo({ x, animated: laidOut.current }); // first layout: straight to it, no slide on open
      offset.current = x;
    }
    laidOut.current = true;
  }, [scrolls, tabW, idx, meals.length]);

  // One tab. A plain function called inline (never a component defined in here: rule 10, no remounts).
  const tab = (m: MealState) => {
    const on = m.id === meal;
    return (
      <Pressable
        key={m.id}
        onPress={() => {
          haptic('light');
          onPick(m.id);
        }}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={`${m.label}, ${sub(m)}`}
        style={{ ...(scrolls ? { width: tabW } : { flex: 1, minWidth: 0 }), paddingRight: SPACE.xs, paddingBottom: SPACE.sm, gap: 1, minHeight: 48, justifyContent: 'flex-end' }}
      >
        <Text numberOfLines={1} ellipsizeMode="tail" adjustsFontSizeToFit minimumFontScale={0.75} {...ANDROID_FLOOR} style={{ fontSize: SIZE.md, ...BOLD, color: on ? k.white : mealLogged(m) ? A.dim : A.muted }}>
          {m.label}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: SIZE.xs, ...MONO, color: on ? food : A.dim }}>
          {sub(m)}
        </Text>
        {on && <View style={{ position: 'absolute', left: 0, right: SPACE.md, bottom: -2, height: 4, borderRadius: 2, backgroundColor: food }} />}
      </Pressable>
    );
  };

  return (
    <View onLayout={(e) => setRailW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
      {/* the rail: drawn under the tabs so the picked bar sits on it, also inside the scroll (Android clips a ScrollView) */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, backgroundColor: k.line2 }} />
      {scrolls ? (
        <ScrollView
          ref={scroll}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onScroll={(e) => (offset.current = e.nativeEvent.contentOffset.x)}
          scrollEventThrottle={32}
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 2 }}
          accessibilityRole="tablist"
        >
          {tabW > 0 && meals.map(tab)}
        </ScrollView>
      ) : (
        <View accessibilityRole="tablist" style={{ flex: 1, flexDirection: 'row', paddingBottom: 2 }}>
          {meals.map(tab)}
        </View>
      )}
      {onAdd && (
        <Pressable
          onPress={() => {
            haptic('light');
            onAdd();
          }}
          hitSlop={{ left: 6, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel="Add a meal in Goals"
          style={{ width: PLUS_W, minHeight: 48, marginBottom: 2, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="plus" size={18} color={A.dim} strokeWidth={2.5} />
        </Pressable>
      )}
    </View>
  );
}
