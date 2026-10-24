// Nutrition v2 Part 4 — one recipe (canvas "Recipe"). View: macros per serving,
// ingredients against the pantry, steps, then log a serving or send what's
// missing to the grocery list. Edit: name, servings, time, tags, ingredients
// (from the food list, so macros are exact) and steps, one per line.
// ?id=new opens a blank recipe in edit mode.
import React, { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { Card, Header, Kicker, Stepper } from '../../components/water/parts';
import { PrimaryButton, SecondaryButton, round, useOnAccent } from '../../components/nutrition/ui';
import { FoodSheet } from '../../components/nutrition/FoodSheet';
import { amountLabel, stepOf } from '../../components/nutrition/amount';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useWinFeedback } from '../../components/winFeedback';
import { MACROS, ZERO, useNutrition } from '../../lib/nutritionPlan';
import { RECIPE_TAGS, recipeTotals, shortName, useKitchen, type Recipe } from '../../lib/kitchen';

export default function RecipeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const onAccent = useOnAccent();
  const win = useWinFeedback();
  const kitchen = useKitchen();
  const n = useNutrition();
  const params = useLocalSearchParams<{ id?: string }>();
  // A new recipe gets its real id on first save; the screen then shows it.
  const [id, setId] = useState(params.id);
  const saved = kitchen.recipes.find((r) => r.id === id);
  const [draft, setDraft] = useState<Recipe | null>(() => (saved ? null : kitchen.newRecipe()));
  const [stepsText, setStepsText] = useState('');
  const [adding, setAdding] = useState(false);
  const [picking, setPicking] = useState(false);
  const [scale, setScale] = useState<number | null>(null);

  const startEdit = () => {
    if (!saved) return;
    setDraft({ ...saved, ingredients: [...saved.ingredients] });
    setStepsText(saved.steps.join('\n'));
  };

  // ── Edit ──
  if (draft) {
    const t = recipeTotals(draft, kitchen.find);
    const set = (patch: Partial<Recipe>) => setDraft((d) => (d ? { ...d, ...patch } : d));
    const save = () => {
      const steps = stepsText.split('\n').map((s) => s.trim()).filter(Boolean);
      kitchen.saveRecipe({ ...draft, name: draft.name.trim() || 'Untitled recipe', steps });
      setId(draft.id);
      setDraft(null);
    };
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
        <Header title={saved ? 'Edit recipe' : 'New recipe'} onBack={() => (saved ? setDraft(null) : router.back())} />
        <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 150, gap: 12 }} keyboardShouldPersistTaps="handled">
          <TextInput
            value={draft.name}
            onChangeText={(name) => set({ name })}
            autoFocus={!saved}
            placeholder="Chicken & rice bowls"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Recipe name"
            style={{ fontSize: 22, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border }}
          />
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 13.5, fontFamily: fonts.bold, color: colors.white }}>Makes</Text>
              <Stepper value={`${draft.servings} serving${draft.servings === 1 ? '' : 's'}`} onMinus={() => set({ servings: Math.max(1, draft.servings - 1) })} onPlus={() => set({ servings: Math.min(20, draft.servings + 1) })} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 13.5, fontFamily: fonts.bold, color: colors.white }}>Time</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TextInput
                  value={draft.minutes ? String(draft.minutes) : ''}
                  onChangeText={(v) => set({ minutes: parseInt(v, 10) > 0 ? parseInt(v, 10) : null })}
                  placeholder="—"
                  placeholderTextColor={colors.muted}
                  keyboardType="number-pad"
                  accessibilityLabel="Minutes"
                  style={{ width: 64, height: 40, borderRadius: 10, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, color: colors.white, fontFamily: fonts.mono, fontSize: 15, paddingHorizontal: 10, textAlign: 'right' }}
                />
                <Text style={{ fontSize: 12.5, fontFamily: fonts.mono, color: colors.mutedHi }}>min</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {RECIPE_TAGS.map((tag) => {
                const on = draft.tags.includes(tag);
                return (
                  <Pressable
                    key={tag}
                    onPress={() => set({ tags: on ? draft.tags.filter((x) => x !== tag) : [...draft.tags, tag] })}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={{ height: 34, paddingHorizontal: 12, borderRadius: 9, backgroundColor: on ? colors.em : colors.surface, borderWidth: 1, borderColor: on ? colors.em : colors.border, justifyContent: 'center' }}
                  >
                    <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, fontWeight: '700', color: on ? onAccent : colors.mutedHi }}>{tag}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Card>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Kicker text={`Ingredients · whole recipe`} />
            <Text style={{ fontSize: 11.5, fontFamily: fonts.mono, color: colors.mutedHi }}>{round(t.perServing.cal)} cal / serving</Text>
          </View>
          {draft.ingredients.map((ing) => {
            const f = kitchen.find(ing.foodId);
            if (!f) return null;
            const step = stepOf(f);
            const bump = (d: number) => {
              haptic('light');
              set({ ingredients: draft.ingredients.map((x) => (x.id === ing.id ? { ...x, amount: Math.max(step, x.amount + d * step) } : x)) });
            };
            return (
              <View key={ing.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 13, backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b' }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13.5, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }} numberOfLines={1}>{f.name}</Text>
                  <Text style={{ fontSize: 11, fontFamily: fonts.mono, color: colors.mutedHi }}>{amountLabel(f, ing.amount)} · {round(f.cal * ing.amount)} cal</Text>
                </View>
                {(['−', '+'] as const).map((s) => (
                  <Pressable key={s} onPress={() => bump(s === '+' ? 1 : -1)} accessibilityRole="button" accessibilityLabel={s === '+' ? 'More' : 'Less'} style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontSize: 15, fontFamily: fonts.bold, color: colors.white }}>{s}</Text>
                  </Pressable>
                ))}
                <Pressable onPress={() => set({ ingredients: draft.ingredients.filter((x) => x.id !== ing.id) })} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${f.name}`}>
                  <Icon name="x" size={14} color={colors.muted} strokeWidth={2.2} />
                </Pressable>
              </View>
            );
          })}
          <Pressable
            onPress={() => setAdding(true)}
            accessibilityRole="button"
            style={{ height: 46, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderHi, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}
          >
            <Icon name="plus" size={13} color={colors.mutedHi} strokeWidth={2.4} />
            <Text style={{ fontSize: 13, fontFamily: fonts.bold, fontWeight: '700', color: colors.mutedHi }}>Add ingredient</Text>
          </Pressable>

          <Kicker text="Steps (optional) · one per line" />
          <TextInput
            value={stepsText}
            onChangeText={setStepsText}
            multiline
            placeholder={'Cook the rice.\nSear the chicken, 6 min a side.\nSplit into containers.'}
            placeholderTextColor={colors.muted}
            style={{ minHeight: 110, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, padding: 14, color: colors.white, fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, textAlignVertical: 'top' }}
          />
          {saved && (
            <Pressable
              onPress={() => {
                kitchen.deleteRecipe(saved.id);
                router.back();
              }}
              accessibilityRole="button"
              style={{ alignSelf: 'center', padding: 10 }}
            >
              <Text style={{ fontSize: 13, fontFamily: fonts.bold, color: '#ef4444' }}>Delete recipe</Text>
            </Pressable>
          )}
        </ScrollView>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 34, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border }}>
          <PrimaryButton label="Save recipe" onPress={save} disabled={!draft.ingredients.length} />
        </View>
        {adding && (
          <FoodSheet
            mealLabel={draft.name || 'Recipe'}
            macro="p"
            target={ZERO}
            eaten={ZERO}
            recent={n.recentFoods}
            favorites={n.favorites}
            addLabel="Add ingredient"
            onClose={() => setAdding(false)}
            onAdd={(food, servings) => {
              kitchen.keepFood(food);
              set({ ingredients: [...draft.ingredients, { id: `i${Date.now()}`, foodId: food.id, amount: servings }] });
              setAdding(false);
            }}
          />
        )}
      </SafeAreaView>
    );
  }

  // ── View ──
  if (!saved) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
        <Header title="Recipe" onBack={() => router.back()} />
        <Text style={{ color: colors.mutedHi, fontFamily: fonts.regular, padding: 18 }}>This recipe was deleted.</Text>
      </SafeAreaView>
    );
  }
  const r = saved;
  const servings = scale ?? r.servings;
  const k = servings / Math.max(1, r.servings);
  const t = recipeTotals(r, kitchen.find).perServing;
  const missing = kitchen.missingFor(r);
  const logServing = (mealId: string) => {
    const meal = n.meals.find((m) => m.id === mealId);
    for (const ing of r.ingredients) {
      const f = kitchen.find(ing.foodId);
      if (f) n.addFood(f, mealId, ing.amount / Math.max(1, r.servings));
    }
    kitchen.markMade(r.id);
    setPicking(false);
    win.small({ title: `${r.name} on ${meal?.label.toLowerCase() ?? 'your plate'}`, icon: 'flame' });
    router.push({ pathname: '/more/plate', params: { meal: mealId } });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Header
        title="Recipe"
        onBack={() => router.back()}
        right={
          <Pressable onPress={startEdit} hitSlop={6} accessibilityRole="button" accessibilityLabel="Edit recipe" style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: colors.sub, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="edit" size={15} color={colors.mutedHi} strokeWidth={2} />
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 170, gap: 12 }}>
        <View style={{ gap: 4 }}>
          <Text style={{ fontSize: 26, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, letterSpacing: -0.8 }}>{r.name}</Text>
          <Text style={{ fontSize: 12, fontFamily: fonts.mono, color: colors.mutedHi }}>
            {[r.minutes ? `${r.minutes} min` : null, ...r.tags.map((x) => x.toLowerCase()), r.made ? `made ${r.made}×` : null].filter(Boolean).join(' · ') || 'saved recipe'}
          </Text>
          <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, color: missing.length ? colors.mutedHi : colors.em }}>
            {missing.length ? `Missing ${missing.length} from your pantry` : 'Makeable now'}
          </Text>
        </View>

        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1.1, padding: 10, borderRadius: 10, backgroundColor: colors.surface }}>
              <Text style={{ fontSize: 18, fontFamily: fonts.mono, color: colors.white }}>{round(t.cal)}</Text>
              <Text style={{ fontSize: 10.5, fontFamily: fonts.bold, color: colors.mutedHi }}>cal / serving</Text>
            </View>
            {MACROS.map((m) => (
              <View key={m.k} style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: colors.surface }}>
                <Text style={{ fontSize: 18, fontFamily: fonts.mono, color: m.color }}>{round(t[m.k])}<Text style={{ fontSize: 11 }}> g</Text></Text>
                <Text style={{ fontSize: 10.5, fontFamily: fonts.bold, color: colors.mutedHi }}>{m.l.toLowerCase()}</Text>
              </View>
            ))}
          </View>
        </Card>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Kicker text={`Ingredients · for ${servings}`} />
          <Stepper value={`${servings}`} onMinus={() => setScale(Math.max(1, servings - 1))} onPlus={() => setScale(Math.min(20, servings + 1))} />
        </View>
        {r.ingredients.map((ing) => {
          const f = kitchen.find(ing.foodId);
          if (!f) return null;
          const p = kitchen.inPantry(f);
          const state = !p || p.status === 'out' ? 'missing' : p.status;
          return (
            <View key={ing.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b' }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: state === 'have' ? colors.em : state === 'low' ? colors.mutedHi : 'transparent', borderWidth: state === 'missing' ? 1 : 0, borderColor: colors.muted }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13.5, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }} numberOfLines={1}>{shortName(f.name)}</Text>
                <Text style={{ fontSize: 11, fontFamily: fonts.regular, color: colors.mutedHi }} numberOfLines={1}>
                  {f.brand}{state === 'missing' ? ' · not in pantry' : state === 'low' ? ' · running low' : ''}
                </Text>
              </View>
              <Text style={{ fontSize: 12.5, fontFamily: fonts.mono, color: colors.text }}>{amountLabel(f, ing.amount * k, true)}</Text>
            </View>
          );
        })}

        {r.steps.length > 0 && (
          <>
            <Kicker text="Steps" />
            {r.steps.map((s, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 12 }}>
                <Text style={{ width: 18, fontSize: 14, fontFamily: fonts.mono, color: colors.em }}>{i + 1}</Text>
                <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, fontFamily: fonts.regular, color: colors.text }}>{s}</Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 34, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border, gap: 8 }}>
        {picking ? (
          <>
            <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, color: colors.mutedHi }}>1 serving on which meal?</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {n.meals.map((m) => (
                <Pressable
                  key={m.id}
                  onPress={() => logServing(m.id)}
                  accessibilityRole="button"
                  style={{ height: 44, paddingHorizontal: 14, borderRadius: 11, backgroundColor: m.status === 'now' ? colors.em : colors.card, borderWidth: 1, borderColor: m.status === 'now' ? colors.em : '#23232b', justifyContent: 'center' }}
                >
                  <Text style={{ fontSize: 13, fontFamily: fonts.bold, fontWeight: '700', color: m.status === 'now' ? onAccent : colors.white }}>{m.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </>
        ) : (
          <PrimaryButton label="Put 1 serving on a plate" onPress={() => setPicking(true)} />
        )}
        {missing.length > 0 && (
          <SecondaryButton
            label={`Add missing to grocery · ${missing.length}`}
            onPress={() => {
              kitchen.addMissingToGrocery(r);
              win.small({ title: `${missing.length} on your grocery list`, icon: 'check' });
            }}
          />
        )}
      </View>
    </SafeAreaView>
  );
}
