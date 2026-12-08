// The meal selector (food lab round 2, A1 "Tab rail", Fernando's pick 12-08): meal names as words on
// one line, no boxes. The picked meal gets the food-colour bar on the rail, and each meal's time (or
// "now", "logged", "any time") sits under its name in mono. Four meals fit across the narrowest phone
// (320 pt) with no sideways scroll: each name shrinks to 75% at most, then ellipsizes, never wraps (TabName). A plan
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
const FLOOR = 0.75; // the smallest a meal name gets; past that it ellipsizes
const PLUS_W = 32; // own geometry: the "+" slot; its hitSlop takes the tap target to 44

/**
 * A meal's name, shrunk to fit its tab down to 75%, then ellipsized (never smaller, never wrapped).
 * iOS does that itself (adjustsFontSizeToFit + minimumFontScale). Android on Fabric ignores the floor
 * and kept shrinking a long custom name to ~8.7 pt on a 320-wide phone (E3), so there the name's full
 * width is measured once off-screen (onTextLayout) and the size worked out here.
 */
function TabName({ label, color }: { label: string; color: string }) {
  const [box, setBox] = useState(0);
  const [full, setFull] = useState<{ label: string; w: number } | null>(null);
  const style = { fontSize: SIZE.md, ...BOLD, color };
  if (Platform.OS !== 'android')
    return (
      <Text numberOfLines={1} ellipsizeMode="tail" adjustsFontSizeToFit minimumFontScale={FLOOR} style={style}>
        {label}
      </Text>
    );
  // Width scales with the font size; a point of slack so a name that just fits doesn't clip.
  const w = full && full.label === label ? full.w : 0;
  const scale = w && box ? Math.max(FLOOR, Math.min(1, (box - 1) / w)) : 1;
  return (
    <View onLayout={(e) => setBox(e.nativeEvent.layout.width)}>
      {/* hidden until this name is measured, so a long one never flashes at full size first */}
      <Text numberOfLines={1} ellipsizeMode="tail" style={{ ...style, fontSize: SIZE.md * scale, opacity: w ? 1 : 0 }}>
        {label}
      </Text>
      {/* the measure: the whole name on one line at full size, out of sight */}
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', top: 0, left: 0, width: 1000, opacity: 0 }}>
        <Text style={{ ...style, alignSelf: 'flex-start' }} onTextLayout={(e) => {
            const lw = e.nativeEvent.lines[0]?.width ?? 0;
            // Only a new name or a new width re-renders (onTextLayout fires on every layout).
            setFull((f) => (f && f.label === label && f.w === lw ? f : { label, w: lw }));
          }}>
          {label}
        </Text>
      </View>
    </View>
  );
}

const sub = (m: MealState) => (mealLogged(m) ? 'logged' : m.status === 'now' ? 'now' : m.kind === 'snack' ? 'any time' : timeLabel(m.time));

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
        <TabName label={m.label} color={on ? k.white : mealLogged(m) ? A.dim : A.muted} />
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
