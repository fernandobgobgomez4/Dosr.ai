// Nutrition v2 — the Plate (canvas "Plate"): one meal, split by macro.
// The plate shows how much of each macro this meal is planned to have and how
// much is on it; tap a macro to see its foods, step them up or down, drag (or
// tap) a sized food from the tray onto the plate, or add anything from the food
// panel. ?meal=<plan meal id>&date=<YYYY-MM-DD, past days>
import React, { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { Card, Header } from '../../components/water/parts';
import { MacroDot, PlateArt, PrimaryButton, round, useOnAccent } from '../../components/nutrition/ui';
import { FoodSheet } from '../../components/nutrition/FoodSheet';
import { useKitchen } from '../../lib/kitchen';
import { PlateTray, usePlateDrop, type TrayItem } from '../../components/nutrition/PlateTray';
import { amountLabel, fillSuggestions, stepOf } from '../../components/nutrition/amount';
import { FOOD_DB, portionMult } from '../../lib/foods';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useWinFeedback } from '../../components/winFeedback';
import { MACROS, dominantMacro, macroOf, timeLabel, useNutrition, type Macro } from '../../lib/nutritionPlan';

export default function PlateScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const onAccent = useOnAccent();
  const win = useWinFeedback();
  const params = useLocalSearchParams<{ meal?: string; date?: string }>();
  const n = useNutrition(params.date || undefined);
  const [mealId, setMealId] = useState(params.meal ?? n.meals[0]?.id);
  const meal = n.meals.find((m) => m.id === mealId) ?? n.meals[0];
  const [sel, setSel] = useState<Macro>(() => {
    if (!meal) return 'p';
    return MACROS.map((m) => ({ k: m.k, g: meal.target[m.k] - meal.eaten[m.k] })).sort((a, b) => b.g - a.g)[0].k;
  });
  const [sheet, setSheet] = useState<'macro' | 'scan' | null>(null);
  const kitchen = useKitchen();

  const add = (food: Parameters<typeof n.addFood>[0], servings: number) => {
    if (!meal) return;
    const before = n.eaten.cal;
    n.addFood(food, meal.id, servings);
    setSheet(null);
    const goal = n.targets.cal;
    if (goal > 0 && before < goal && before + food.cal * servings >= goal) {
      win.milestone({ title: 'Daily goal hit!', body: `You reached your ${round(goal)} kcal target.`, icon: 'check', pose: 'cheering', line: "Nailed your calories today — that's how it's done." });
    } else {
      win.small({ title: `Added to ${meal.label.toLowerCase()}`, icon: 'flame' });
    }
  };
  const drop = usePlateDrop(add);

  // The tray: what fills the selected macro (sized), then recent and favorite foods in it.
  const gapNow = meal ? meal.target[sel] - meal.eaten[sel] : 0;
  const tray: TrayItem[] = useMemo(() => {
    const inMacro = (f: (typeof n.allFoods)[number]) => dominantMacro(f) === sel && f[sel] > 0;
    const recent = n.recentFoods.filter(inMacro);
    const favs = n.allFoods.filter((f) => n.favorites.includes(f.id) && inMacro(f));
    const fills = fillSuggestions([...recent, ...favs, ...FOOD_DB.filter(inMacro)], sel, gapNow, recent.length);
    const out: TrayItem[] = fills.map((x) => ({ key: `fill-${x.f.id}`, food: x.f, servings: x.servings, fills: true }));
    for (const f of [...recent, ...favs]) {
      if (out.length >= 10) break;
      if (out.some((o) => o.food.id === f.id)) continue;
      out.push({ key: `food-${f.id}`, food: f, servings: portionMult(f) });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, gapNow, n.recentFoods, n.allFoods, n.favorites]);

  if (!meal) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
        <Header title="Plate" onBack={() => router.back()} />
        <Text style={{ color: colors.mutedHi, fontFamily: fonts.regular, padding: 18 }}>No meals in your plan. Add one in Goals.</Text>
      </SafeAreaView>
    );
  }

  const m = macroOf(sel);
  const items = meal.items.filter((i) => i.macro === sel);
  const gap = meal.target[sel] - meal.eaten[sel];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Animated.View ref={drop.rootRef} style={{ flex: 1 }}>
      <Header
        title={meal.label}
        sub={`${n.isToday ? timeLabel(meal.time) : new Date(n.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · ${round(meal.eaten.cal)} / ${round(meal.target.cal)} cal`} onBack={() => router.back()} />
      <GestureScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 4, paddingBottom: 150, gap: 12 }} showsVerticalScrollIndicator={false} scrollEnabled={!drop.dragging}>
        {/* Meal switcher — the canvas's page dots, as names */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {n.meals.map((x) => {
            const on = x.id === meal.id;
            return (
              <Pressable
                key={x.id}
                onPress={() => {
                  haptic('light');
                  setMealId(x.id);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={{ height: 34, paddingHorizontal: 12, borderRadius: 9, backgroundColor: on ? colors.em : colors.card, borderWidth: 1, borderColor: on ? colors.em : '#23232b', flexDirection: 'row', alignItems: 'center', gap: 6 }}
              >
                {x.status === 'done' && <Icon name="check" size={12} color={on ? onAccent : colors.em} strokeWidth={3} />}
                <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, fontWeight: '700', color: on ? onAccent : colors.white }}>{x.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Plate + numbers */}
        <Card style={{ alignItems: 'stretch', gap: 10 }}>
          <View style={{ alignItems: 'center' }}>
            <Animated.View ref={drop.plateRef} style={drop.plateStyle}>
              <PlateArt target={meal.target} eaten={meal.eaten} selected={sel} width={300} />
              {/* Drop glow: faint while dragging, bright when you're over the plate */}
              <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 14, right: 14, top: 8, bottom: 26, borderRadius: 999, borderWidth: 2, borderColor: m.color }, drop.ringStyle]} />
            </Animated.View>
          </View>
          <PlateTray items={tray} drop={drop} scrollEnabled={!drop.dragging} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1.15, justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.surface }}>
              <Text style={{ fontSize: 20, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, letterSpacing: -0.6 }}>
                {round(meal.eaten.cal)}
                <Text style={{ fontSize: 12, color: colors.mutedHi }}> / {round(meal.target.cal)}</Text>
              </Text>
              <Text style={{ fontSize: 10.5, fontFamily: fonts.bold, color: colors.mutedHi }}>calories</Text>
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
                  accessibilityLabel={`${x.l}, ${round(meal.eaten[x.k])} of ${round(meal.target[x.k])} grams`}
                  style={{ flex: 1, justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 10, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: on ? colors.em : 'transparent', opacity: on ? 1 : 0.7 }}
                >
                  <Text style={{ fontSize: 15, fontFamily: fonts.mono, color: x.color }}>
                    {round(meal.eaten[x.k])}
                    <Text style={{ fontSize: 10.5, color: colors.mutedHi }}>/{round(meal.target[x.k])}</Text>
                  </Text>
                  <Text style={{ fontSize: 10.5, fontFamily: fonts.bold, color: on ? colors.white : colors.mutedHi }}>{x.l}</Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {/* The selected macro's foods */}
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <MacroDot k={sel} size={32} />
              <View>
                <Text style={{ fontSize: 16, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>{m.l}</Text>
                <Text style={{ fontSize: 12, fontFamily: fonts.mono, color: m.color }}>
                  {round(meal.eaten[sel])}
                  <Text style={{ color: colors.mutedHi }}> / {round(meal.target[sel])} g</Text>
                </Text>
              </View>
            </View>
            <View style={{ paddingVertical: 7, paddingHorizontal: 11, borderRadius: 10, backgroundColor: colors.sub, borderWidth: 1, borderColor: colors.borderHi }}>
              <Text style={{ fontSize: 12, fontFamily: fonts.bold, color: gap < -2 ? '#ef4444' : colors.white }}>
                {gap > 2 ? `${round(gap)} g to go` : gap < -2 ? `${round(-gap)} g over` : 'Filled'}
              </Text>
            </View>
          </View>
          {items.length === 0 ? (
            <Text style={{ fontSize: 12.5, fontFamily: fonts.regular, color: colors.mutedHi }}>Nothing here yet.</Text>
          ) : (
            items.map((i) => (
              <View key={i.log.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.surface }}>
                <View style={{ flex: 1, gap: 1 }}>
                  <Text style={{ fontSize: 14, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }} numberOfLines={1}>{i.food.name}</Text>
                  <Text style={{ fontSize: 11.5, fontFamily: fonts.mono, color: colors.mutedHi }} numberOfLines={1}>
                    {amountLabel(i.food, i.log.servings)} · {round(i.t.cal)} cal
                  </Text>
                </View>
                {(['−', '+'] as const).map((s) => (
                  <Pressable
                    key={s}
                    onPress={() => {
                      haptic('light');
                      const step = stepOf(i.food);
                      n.setServings(i.log.id, Math.max(0, Math.round((i.log.servings + (s === '+' ? step : -step)) * 1000) / 1000));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={s === '+' ? `More ${i.food.name}` : `Less ${i.food.name}`}
                    hitSlop={4}
                    style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={{ fontSize: 16, fontFamily: fonts.bold, color: colors.white }}>{s}</Text>
                  </Pressable>
                ))}
              </View>
            ))
          )}
          {/* Foods on this plate under the other macros, so nothing feels lost */}
          {meal.items.length > items.length && (
            <Text style={{ fontSize: 11.5, fontFamily: fonts.regular, color: colors.muted }}>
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

      {/* Bottom actions */}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 34, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border, flexDirection: 'row', gap: 8 }}>
        <PrimaryButton label={`+ Add ${m.l.toLowerCase()}`} onPress={() => setSheet('macro')} style={{ flex: 1 }} />
        <Pressable
          onPress={() => setSheet('scan')}
          accessibilityRole="button"
          accessibilityLabel="Scan a barcode"
          style={{ width: 50, height: 50, borderRadius: 13, backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b', alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="camera" size={18} color={colors.white} strokeWidth={2} />
        </Pressable>
      </View>

      {sheet && (
        <FoodSheet
          startOnScan={sheet === 'scan'}
          mealLabel={meal.label}
          macro={sel}
          target={meal.target}
          eaten={meal.eaten}
          recent={n.recentFoods}
          favorites={n.favorites}
          onClose={() => setSheet(null)}
          onAdd={(f, s) => {
            add(f, s);
            setSel(dominantMacro(f));
          }}
          onAddRecipe={(r) => {
            // One serving: every ingredient, scaled, under this meal.
            for (const ing of r.ingredients) {
              const f = kitchen.find(ing.foodId);
              if (f) n.addFood(f, meal.id, ing.amount / Math.max(1, r.servings));
            }
            kitchen.markMade(r.id);
            setSheet(null);
            win.small({ title: `${r.name} on ${meal.label.toLowerCase()}`, icon: 'flame' });
          }}
        />
      )}
      {drop.ghost}
      </Animated.View>
    </SafeAreaView>
  );
}
