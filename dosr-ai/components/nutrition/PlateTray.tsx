// Drag-to-plate (canvas "Plate"): a tray of foods under the plate, already sized
// to what's left. Hold one, drag it onto the plate, let go: it's added. A plain
// tap adds it too, for one thumb and for screen readers.
//
// The tray sits on the Plate screen itself, not in a Modal, so nothing covers
// the plate while you drag. The dragged chip is a "ghost" drawn at the screen's
// root (usePlateDrop().ghost) so it can float over everything; positions come
// from the gesture's window coordinates and measure() of the root and plate.
import React, { useCallback, useRef, useState } from 'react';
import { MOTION } from '../../lib/motion';
import { Text, View } from 'react-native';
import Animated, { measure, runOnJS, useAnimatedRef, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
// The gesture library's ScrollView, so a drag that's started wins over scrolling.
import { Gesture, GestureDetector, ScrollView } from 'react-native-gesture-handler';
import { useTheme } from '../../lib/ThemeContext';
import { C, fonts, RADIUS, SIZE, SPACE } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { dominantMacro, macroOf } from '../../lib/nutritionPlan';
import type { Food } from '../../lib/foods';
import { amountLabel } from './amount';

export type TrayItem = { key: string; food: Food; servings: number; fills?: boolean };

const GHOST_W = 150;
const GHOST_H = 52;

export function usePlateDrop(onDrop: (food: Food, servings: number) => void) {
  const rootRef = useAnimatedRef<View>();
  const plateRef = useAnimatedRef<View>();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const over = useSharedValue(0);
  const active = useSharedValue(0);
  const root = useSharedValue({ x: 0, y: 0 });
  const plate = useSharedValue({ x: 0, y: 0, w: 0, h: 0 });
  const [dragging, setDragging] = useState<TrayItem | null>(null);
  const draggingRef = useRef<TrayItem | null>(null);
  const items = useRef(new Map<string, TrayItem>());

  const begin = useCallback((key: string) => {
    const item = items.current.get(key) ?? null;
    draggingRef.current = item;
    setDragging(item);
    haptic('medium');
  }, []);
  const finish = useCallback(
    (hit: boolean) => {
      const item = draggingRef.current;
      draggingRef.current = null;
      setDragging(null);
      if (hit && item) {
        haptic('success');
        onDrop(item.food, item.servings);
      }
    },
    [onDrop],
  );
  const tick = useCallback(() => haptic('tick'), []);
  const tapAdd = useCallback(
    (key: string) => {
      const item = items.current.get(key);
      if (item) {
        haptic('light');
        onDrop(item.food, item.servings);
      }
    },
    [onDrop],
  );

  const gestureFor = (item: TrayItem) => {
    items.current.set(item.key, item);
    const key = item.key;
    const pan = Gesture.Pan()
      .activateAfterLongPress(180)
      .onStart((e) => {
        const r = measure(rootRef);
        const p = measure(plateRef);
        if (r) root.value = { x: r.pageX, y: r.pageY };
        if (p) plate.value = { x: p.pageX, y: p.pageY, w: p.width, h: p.height };
        x.value = e.absoluteX;
        y.value = e.absoluteY;
        active.value = 1;
        runOnJS(begin)(key);
      })
      .onUpdate((e) => {
        x.value = e.absoluteX;
        y.value = e.absoluteY;
        const p = plate.value;
        // A little slack around the plate so a near miss still lands.
        const inside = e.absoluteX > p.x - 12 && e.absoluteX < p.x + p.w + 12 && e.absoluteY > p.y - 12 && e.absoluteY < p.y + p.h + 12;
        const next = inside ? 1 : 0;
        if (next !== over.value) {
          over.value = next;
          runOnJS(tick)();
        }
      })
      .onFinalize((_e, success) => {
        const hit = success && over.value === 1;
        over.value = 0;
        if (active.value) {
          active.value = 0;
          runOnJS(finish)(hit);
        }
      });
    const tap = Gesture.Tap().onEnd((_e, success) => {
      if (success) runOnJS(tapAdd)(key);
    });
    return Gesture.Exclusive(pan, tap);
  };

  const plateStyle = useAnimatedStyle(() => ({
    transform: [{ scale: withSpring(over.value ? 1.05 : 1, MOTION.spring.snappy) }],
    opacity: withTiming(active.value && !over.value ? 0.85 : 1, { duration: 120 }),
  }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: withTiming(over.value ? 1 : active.value ? 0.35 : 0, { duration: 120 }) }));

  const ghost = dragging ? <Ghost item={dragging} x={x} y={y} over={over} root={root} /> : null;
  return { rootRef, plateRef, plateStyle, ringStyle, gestureFor, ghost, dragging: !!dragging, tapAdd };
}

type Num = SharedValue<number>;
function Ghost({ item, x, y, over, root }: { item: TrayItem; x: Num; y: Num; over: Num; root: SharedValue<{ x: number; y: number }> }) {
  const { colors } = useTheme();
  const style = useAnimatedStyle(() => ({
    left: x.value - root.value.x - GHOST_W / 2,
    top: y.value - root.value.y - GHOST_H - 18, // above the finger, so you can see it
    transform: [{ scale: withSpring(over.value ? 0.9 : 1.05, MOTION.spring.snappy) }],
  }));
  const m = macroOf(dominantMacro(item.food));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: 'absolute', width: GHOST_W, height: GHOST_H, borderRadius: RADIUS.lg, backgroundColor: C.card, borderWidth: 2, borderColor: m.color, paddingHorizontal: SPACE.md, justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 10 },
        style,
      ]}
    >
      <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.white }} numberOfLines={1}>{item.food.name.replace(/\s*\(.*?\)/g, '')}</Text>
      <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: m.color }} numberOfLines={1}>{amountLabel(item.food, item.servings)}</Text>
    </Animated.View>
  );
}

/** The tray: a row of sized foods to drag (or tap) onto the plate. */
export function PlateTray({ items, drop, scrollEnabled }: { items: TrayItem[]; drop: ReturnType<typeof usePlateDrop>; scrollEnabled: boolean }) {
  const { colors } = useTheme();
  if (!items.length) return null;
  return (
    <View style={{ gap: SPACE.sm }}>
      <Text style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.mutedHi }}>Hold and drag onto the plate, or tap</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} scrollEnabled={scrollEnabled} contentContainerStyle={{ gap: SPACE.sm, paddingRight: SPACE.sm }}>
        {items.map((item) => {
          const m = macroOf(dominantMacro(item.food));
          return (
            <GestureDetector key={item.key} gesture={drop.gestureFor(item)}>
              <View
                accessible
                accessibilityRole="button"
                accessibilityLabel={`Add ${amountLabel(item.food, item.servings)} ${item.food.name}`}
                onAccessibilityTap={() => drop.tapAdd(item.key)}
                style={{ width: 140, minHeight: 62, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm, borderRadius: RADIUS.lg, backgroundColor: '#0b0b0e', borderWidth: 2, borderColor: item.fills ? m.color : C.borderHi, gap: 2, justifyContent: 'center' }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                  <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: m.color }} />
                  <Text style={{ flex: 1, fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.white }} numberOfLines={1}>{item.food.name.replace(/\s*\(.*?\)/g, '')}</Text>
                </View>
                <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }} numberOfLines={1}>
                  {amountLabel(item.food, item.servings, true)} · {Math.round(item.food.cal * item.servings)} cal
                </Text>
                {item.fills && <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, color: m.color }}>fills it</Text>}
              </View>
            </GestureDetector>
          );
        })}
      </ScrollView>
    </View>
  );
}
