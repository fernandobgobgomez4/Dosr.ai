// Nutrition v2 — the Plate (canvas "Plate"): one meal, split by macro.
// The plate shows how much of each macro this meal is planned to have and how
// much is on it, with the logged foods as stickers in their wedge. Tap a macro
// to see its foods and step them up or down; drag (or tap) a sized food from the
// tray onto the plate; or swipe up the panel at the bottom for everything else.
// ?meal=<plan meal id>&date=<YYYY-MM-DD, past days>
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Directions, Gesture, GestureDetector, ScrollView as GestureScrollView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { FoodSheet, MacroButtons } from '../../components/nutrition/FoodSheet';
import { PlateTray, usePlateDrop, type TrayItem } from '../../components/nutrition/PlateTray';
import { amountLabel, fillSuggestions, stepOf } from '../../components/nutrition/amount';
import { A, BOLD, Card, IconBtn, MacroDot, MONO, Pill, Sheet, SheetTitle, useKit } from '../../components/nutrition/kit';
import { PlateArt, PlateMini, stickersOf } from '../../components/nutrition/plate';
import { useKitchen } from '../../lib/kitchen';
import { FOOD_DB, portionMult, type Food } from '../../lib/foods';
import { haptic } from '../../lib/haptics';
import { undoable } from '../../lib/dialogs';
import { useWinFeedback } from '../../components/winFeedback';
import { MACROS, ZERO, dominantMacro, macroOf, timeLabel, useNutrition, type Macro } from '../../lib/nutritionPlan';
import { fonts, SPACE, SIZE, RADIUS } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { QuickLogSheet } from '../../components/nutrition/QuickLogSheet';
import { currentMeal } from '../../components/home/HandSheets';

const r0 = (n: number) => Math.round(n);
// iOS won't present a Modal while another is still dismissing (Home uses the same beat).
const MODAL_HANDOFF_MS = 450;

export default function PlateScreen() {
  const router = useRouter();
  const k = useKit();
  const win = useWinFeedback();
  const params = useLocalSearchParams<{ meal?: string; date?: string }>();
  const n = useNutrition(params.date || undefined);
  const kitchen = useKitchen();
  // Opens on the meal they're on now (the same pick as Quick log), not the day's first (12-06).
  // Locked when the Plate opens, so it doesn't jump meals while it's up; if the saved plan is still
  // loading then, it locks once it has.
  const [mealId, setMealId] = useState<string | undefined>(() => params.meal ?? (n.planReady ? currentMeal(n.meals, n.isToday)?.id : undefined));
  useEffect(() => {
    if (!mealId && n.planReady) setMealId(currentMeal(n.meals, n.isToday)?.id);
  }, [mealId, n.planReady, n.meals, n.isToday]);
  const meal = n.meals.find((m) => m.id === mealId) ?? currentMeal(n.meals, n.isToday);
  const [sel, setSel] = useState<Macro>(() => {
    if (!meal || !n.hasTargets) return 'p';
    return MACROS.map((m) => ({ k: m.k, g: meal.target[m.k] - meal.eaten[m.k] })).sort((a, b) => b.g - a.g)[0].k;
  });
  const [sheet, setSheet] = useState<'food' | 'scan' | 'meals' | 'options' | 'quick' | null>(null);
  // The options -> scanner (or Quick log) handoff waits a beat; a screen that closes first never opens it.
  const handoff = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (handoff.current) clearTimeout(handoff.current);
  }, []);

  const add = (food: Food, servings: number, close = true) => {
    if (!meal) return;
    const before = n.eaten.cal;
    n.addFood(food, meal.id, servings);
    if (close) setSheet(null);
    const goal = n.targets.cal;
    // Only their own goal is a goal worth a celebration (11-18).
    if (n.hasTargets && goal > 0 && before < goal && before + food.cal * servings >= goal) {
      win.milestone({ title: 'Daily goal hit!', body: `You reached your ${r0(goal)} kcal target.`, icon: 'check', pose: 'cheering', line: "Nailed your calories today — that's how it's done." });
    } else {
      win.small({ title: `Added to ${meal.label.toLowerCase()}`, icon: 'flame' });
    }
  };
  const drop = usePlateDrop((f, s) => add(f, s));

  // The tray: what fills the selected macro (sized), then recent and favorite foods in it.
  // No gap to fill without their own targets (no "fills it" sized to a made-up number; 11-18).
  const gapNow = meal && n.hasTargets ? meal.target[sel] - meal.eaten[sel] : 0;
  const tray: TrayItem[] = useMemo(() => {
    const inMacro = (f: Food) => dominantMacro(f) === sel && f[sel] > 0;
    const recent = n.recentFoods.filter(inMacro);
    const favs = n.allFoods.filter((f) => n.favorites.includes(f.id) && inMacro(f));
    const fills = fillSuggestions([...recent, ...favs, ...FOOD_DB.filter(inMacro)], sel, gapNow, recent.length);
    const out: TrayItem[] = fills.map((x) => ({ key: `fill-${x.f.id}`, food: x.f, servings: x.servings, fills: true }));
    // Without targets nothing "fills it": the tray still offers foods for this macro at a normal portion,
    // so a new account keeps its one-drag log (11-18).
    for (const f of n.hasTargets ? [...recent, ...favs] : [...recent, ...favs, ...FOOD_DB.filter(inMacro)]) {
      if (out.length >= (n.hasTargets ? 10 : 6)) break;
      if (out.some((o) => o.food.id === f.id)) continue;
      out.push({ key: `food-${f.id}`, food: f, servings: portionMult(f) });
    }
    return out;
     
  }, [sel, gapNow, n.recentFoods, n.allFoods, n.favorites, n.hasTargets]);

  // A swipe up on the bottom panel opens the food panel.
  const swipeUp = Gesture.Fling()
    .direction(Directions.UP)
    .runOnJS(true)
    .onEnd(() => setSheet('food'));

  if (!meal) {
    return (
      <View style={{ flex: 1, backgroundColor: k.bg }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <View style={{ paddingHorizontal: 20 /* own geometry: screen gutter 20 */, paddingTop: SPACE.md }}>
          <IconBtn name="chevL" label="Back" onPress={() => router.back()} iconSize={16} />
        </View>
        <Text style={{ color: A.muted, ...BOLD, padding: SPACE.xl }}>No meals in your plan. Add one in Goals.</Text>
      </SafeAreaView>
      </View>
    );
  }

  const m = macroOf(sel);
  const items = meal.items.filter((i) => i.macro === sel);
  const newest = items[items.length - 1]?.log.id;
  const gap = meal.target[sel] - meal.eaten[sel];
  const dayLabel = new Date(n.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long' });
  const subLine = n.isToday ? `${timeLabel(meal.time)} · ${dayLabel}` : new Date(n.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  const mealIdx = n.meals.findIndex((x) => x.id === meal.id);

  return (
    // k.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the ScrollView, so it never scrolls with it.
    <View style={{ flex: 1, backgroundColor: k.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Animated.View ref={drop.rootRef} style={{ flex: 1 }}>
        <GestureScrollView contentContainerStyle={{ paddingHorizontal: 20 /* own geometry: screen gutter */, paddingTop: SPACE.md, paddingBottom: 150 /* own geometry: scroll-end clearance */, gap: SPACE.lg }} showsVerticalScrollIndicator={false} scrollEnabled={!drop.dragging}>
          {/* Header: back · time over the meal name (tap to switch meal) · options */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <IconBtn name="chevL" label="Back" onPress={() => router.back()} iconSize={16} />
            <Pressable onPress={() => setSheet('meals')} accessibilityRole="button" accessibilityLabel={`${meal.label}. Switch meal`} feel="dim" style={{ alignItems: 'center', gap: 2 }}>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{subLine}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                <Text style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.6, lineHeight: 24 }}>{meal.label}</Text>
                <Icon name="chevD" size={16} color={A.muted} strokeWidth={3} />
              </View>
            </Pressable>
            <IconBtn name="moreH" label="Meal options" onPress={() => setSheet('options')} />
          </View>

          {/* The plate */}
          <Card style={{ paddingTop: SPACE.lg, paddingHorizontal: SPACE.lg, paddingBottom: SPACE.lg, gap: SPACE.md }}>
            <View style={{ alignItems: 'center' }}>
              <Animated.View ref={drop.plateRef} style={drop.plateStyle}>
                <PlateArt target={n.hasTargets ? meal.target : meal.eaten} eaten={meal.eaten} selected={sel} width={326} stickers={stickersOf(meal.items)} />
                {/* Drop glow: faint while dragging, bright when you're over the plate */}
                <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 14, right: 14, top: 8, bottom: 26, borderRadius: RADIUS.pill, borderWidth: 2, borderColor: m.color }, drop.ringStyle]} />
              </Animated.View>
            </View>

            {/* One dot per meal: done ones in the accent, this one long and white */}
            <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: SPACE.md, marginTop: -4 }}>
              {n.meals.map((x, i) => (
                <Pressable key={x.id} onPress={() => setMealId(x.id)} hitSlop={{ top: 19, bottom: 19, left: 4, right: 4 }} accessibilityRole="button" accessibilityLabel={x.label} feel="none">
                  <View style={{ width: i === mealIdx ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: i === mealIdx ? A.white : x.status === 'done' ? k.accent : k.line }} />
                </Pressable>
              ))}
            </View>

            {/* Calories + the three macro tiles; the selected one is outlined in its colour */}
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              <View style={{ flex: 1.3, justifyContent: 'center', paddingVertical: 10 /* own geometry: four-up tile row */, paddingHorizontal: 10 /* own geometry: four-up tile row */, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.8, lineHeight: 24 }}>
                  {r0(meal.eaten.cal)}
                  {n.hasTargets && <Text style={{ fontSize: 12 /* own geometry: four-up tile */, color: A.muted, letterSpacing: 0, fontFamily: fonts.regular }}> / {r0(meal.target.cal)}</Text>}
                </Text>
                <Text style={{ fontSize: 10.5 /* own geometry: four-up tile */, ...BOLD, color: A.muted }}>calories</Text>
              </View>
              {MACROS.map((x) => {
                const on = x.k === sel;
                return (
                  <Pressable
                    key={x.k}
                    onPress={() => {
                      haptic('light');
                      setSel(x.k);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={n.hasTargets ? `${x.l}, ${r0(meal.eaten[x.k])} of ${r0(meal.target[x.k])} grams` : `${x.l}, ${r0(meal.eaten[x.k])} grams`}
                    style={{ flex: 1, justifyContent: 'center', paddingVertical: 10 /* own geometry: four-up tile row */, paddingHorizontal: 10 /* own geometry: four-up tile row */, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: on ? x.color : 'transparent', opacity: on ? 1 : 0.55 }}
                  >
                    <Text style={{ fontSize: 16 /* own geometry: four-up tile, macro grams never shrink */, ...MONO, color: x.color, lineHeight: 20 }}>
                      {r0(meal.eaten[x.k])}
                      {n.hasTargets && <Text style={{ fontSize: 10.5 /* own geometry: four-up tile */, color: A.muted, fontFamily: fonts.regular }}>/{r0(meal.target[x.k])}</Text>}
                    </Text>
                    <Text style={{ fontSize: 10.5 /* own geometry: four-up tile */, ...BOLD, color: on ? A.white : A.muted }}>{x.l}</Text>
                  </Pressable>
                );
              })}
            </View>

            <PlateTray items={tray} drop={drop} scrollEnabled={!drop.dragging} />
          </Card>

          {/* The selected macro's foods */}
          <Card style={{ paddingVertical: SPACE.lg, paddingHorizontal: 20 /* own geometry: screen gutter 20 */, gap: SPACE.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
                <MacroDot k={sel} size={34} />
                <View style={{ gap: 1 }}>
                  <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>{m.l}</Text>
                  <Text style={{ fontSize: SIZE.sm, ...MONO, color: m.color }}>
                    {r0(meal.eaten[sel])}
                    {n.hasTargets ? <Text style={{ color: A.muted }}> / {r0(meal.target[sel])} g</Text> : <Text style={{ color: A.muted }}> g</Text>}
                  </Text>
                </View>
              </View>
              {n.hasTargets && <Pill text={gap > 2 ? `${r0(gap)} g to go` : gap < -2 ? `${r0(-gap)} g over` : 'Filled'} color={gap < -2 ? A.red : k.white} />}
            </View>
            {items.length === 0 ? (
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Nothing here yet. Drag a food onto the plate, or swipe up below.</Text>
            ) : (
              items.map((i) => (
                <View key={i.log.id} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: i.log.id === newest ? m.color : k.line }}>
                  <View style={{ flex: 1, gap: 1 }}>
                    <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>
                      {i.food.name.replace(/\s*\(.*?\)/g, '')}
                    </Text>
                    <Text style={{ fontSize: 11.5 /* own geometry: one-line amount beside steppers, the cal number must not truncate */, ...MONO, color: A.muted }} numberOfLines={1}>
                      {amountLabel(i.food, i.log.servings)} · {r0(i.t.cal)} cal
                    </Text>
                  </View>
                  {(['−', '+'] as const).map((s) => (
                    <Pressable
                      key={s}
                      onPress={() => {
                        haptic('light');
                        const step = stepOf(i.food);
                        const next = Math.max(0, Math.round((i.log.servings + (s === '+' ? step : -step)) * 1000) / 1000);
                        n.setServings(i.log.id, next);
                        if (next <= 0) {
                          const log = i.log;
                          undoable({ label: `${i.food.name} removed`, restore: () => n.restoreLog(log) });
                        }
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={s === '+' ? `More ${i.food.name}` : `Less ${i.food.name}`}
                      hitSlop={4}
                      style={{ width: 34, height: 34, borderRadius: RADIUS.md, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Text style={{ fontSize: 16 /* own geometry: glyph in the 34 px stepper */, ...BOLD, color: k.white }}>{s}</Text>
                    </Pressable>
                  ))}
                </View>
              ))
            )}
            {meal.items.length > items.length && (
              <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.dim }}>
                Also on this plate:{' '}
                {MACROS.filter((x) => x.k !== sel)
                  .map((x) => ({ x, c: meal.items.filter((i) => i.macro === x.k).length }))
                  .filter((v) => v.c)
                  .map((v) => `${v.c} ${v.x.l.toLowerCase()}`)
                  .join(' · ')}
              </Text>
            )}
          </Card>
        </GestureScrollView>

        {/* The bottom panel, peeking: macro buttons and the swipe-up hint. A card of its own that floats
            clear of the tab bar (11-10, his 11-08 note): it used to sit flush on the bar with no bottom
            edge, so the two read as one shape running into the Home button. */}
        <GestureDetector gesture={swipeUp}>
          <View style={{ position: 'absolute', left: 12, right: 12, bottom: 10, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderRadius: RADIUS.lg, paddingTop: SPACE.md, paddingBottom: SPACE.lg, paddingHorizontal: SPACE.lg, gap: SPACE.md }}>
            <Pressable onPress={() => setSheet('food')} accessibilityRole="button" accessibilityLabel="Open the food panel" hitSlop={10} feel="none" style={{ alignSelf: 'center' }}>
              <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: k.line }} />
            </Pressable>
            <MacroButtons value={sel} onChange={setSel} />
            <Pressable onPress={() => setSheet('food')} accessibilityRole="button" feel="none">
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, textAlign: 'center' }}>Swipe up · drag a food onto the plate</Text>
            </Pressable>
          </View>
        </GestureDetector>

        {(sheet === 'food' || sheet === 'scan') && (
          <FoodSheet
            startOnScan={sheet === 'scan'}
            mealLabel={meal.label}
            macro={sel}
            target={n.hasTargets ? meal.target : ZERO}
            eaten={meal.eaten}
            recent={n.recentFoods}
            favorites={n.favorites}
            onClose={() => setSheet(null)}
            onAdd={(f, s, close) => {
              add(f, s, close !== false);
              setSel(dominantMacro(f));
            }}
            onAddRecipe={(rc) => {
              // One serving: every ingredient, scaled, under this meal.
              for (const ing of rc.ingredients) {
                const f = kitchen.find(ing.foodId);
                if (f) n.addFood(f, meal.id, ing.amount / Math.max(1, rc.servings));
              }
              kitchen.markMade(rc.id);
              setSheet(null);
              win.small({ title: `${rc.name} on ${meal.label.toLowerCase()}`, icon: 'flame' });
            }}
          />
        )}

        {sheet === 'meals' && (
          <Sheet onClose={() => setSheet(null)}>
            <SheetTitle title="Meals" sub={subLine.split(' · ').pop()} onClose={() => setSheet(null)} />
            {n.meals.map((x) => {
              const on = x.id === meal.id;
              return (
                <Pressable
                  key={x.id}
                  onPress={() => {
                    haptic('light');
                    setMealId(x.id);
                    setSheet(null);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: on ? k.accent : k.line }}
                >
                  <PlateMini target={n.hasTargets ? x.target : x.eaten} dashed={!n.hasTargets && !x.items.length} width={40} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>{x.label}</Text>
                    <Text style={{ fontSize: SIZE.sm, ...MONO, color: A.muted }}>
                      {timeLabel(x.time)} · {r0(x.eaten.cal)}{n.hasTargets ? ` / ${r0(x.target.cal)}` : ''} cal
                    </Text>
                  </View>
                  {x.status === 'done' ? <Icon name="check" size={16} color={k.accent} strokeWidth={3} /> : x.status === 'now' ? <Text style={{ fontSize: 11.5 /* own geometry: status word */, ...BOLD, color: k.accent }}>now</Text> : null}
                </Pressable>
              );
            })}
          </Sheet>
        )}

        {sheet === 'options' && (
          <Sheet onClose={() => setSheet(null)}>
            <SheetTitle title={meal.label} sub={`${meal.items.length} food${meal.items.length === 1 ? '' : 's'} on this plate`} onClose={() => setSheet(null)} />
            {[
              // The one Quick log sheet, on this meal; it's a Modal too, so it follows the options sheet down.
              { l: 'Quick log into this meal', icon: 'edit' as const, on: () => {
                  if (handoff.current) clearTimeout(handoff.current);
                  handoff.current = setTimeout(() => setSheet((s) => s ?? 'quick'), MODAL_HANDOFF_MS);
                } },
              // The scanner is its own Modal: iOS won't present it while this one is still closing,
              // so the options sheet drops first and the scanner follows (it never opened before).
              { l: 'Scan a barcode', icon: 'camera' as const, on: () => {
                  if (handoff.current) clearTimeout(handoff.current);
                  // Only if nothing else opened in the meantime.
                  handoff.current = setTimeout(() => setSheet((s) => s ?? 'scan'), MODAL_HANDOFF_MS);
                } },
              { l: 'Edit meals', icon: 'cal' as const, on: () => router.push('/more/nutrition-goals') },
              ...(meal.items.length
                ? [{
                    l: 'Clear this plate',
                    icon: 'x' as const,
                    on: () => {
                      // Same Undo as the stepper's remove (C3 #3).
                      const logs = meal.items.map((i) => i.log);
                      logs.forEach((l) => n.removeLog(l.id));
                      undoable({ label: `${meal.label} cleared`, restore: () => logs.forEach((l) => n.restoreLog(l)) });
                    },
                    danger: true,
                  }]
                : []),
            ].map((o) => (
              <Pressable
                key={o.l}
                onPress={() => {
                  haptic('light');
                  setSheet(null);
                  o.on();
                }}
                accessibilityRole="button"
                style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 54, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile }}
              >
                <Icon name={o.icon} size={16} color={'danger' in o ? A.red : k.white} strokeWidth={2.4} />
                <Text style={{ fontSize: SIZE.md, ...BOLD, color: 'danger' in o ? A.red : k.white }}>{o.l}</Text>
              </Pressable>
            ))}
          </Sheet>
        )}

        {sheet === 'quick' && (
          <QuickLogSheet
            date={n.isToday ? undefined : n.date}
            meal={meal.id}
            onClose={() => setSheet(null)}
            // Already on the plate: "Open on the plate instead" just shows the meal it was on.
            onPlate={(id) => {
              if (id) setMealId(id);
              setSheet(null);
            }}
          />
        )}

        {drop.ghost}
      </Animated.View>
    </SafeAreaView>
    </View>
  );
}
