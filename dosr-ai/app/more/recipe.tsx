// Nutrition v2 Part 4 — one recipe (canvas "Recipe"). View: the recipe card
// with servings and macros per serving, ingredients against your pantry (tap a
// generic one to pick your brand, so the macros are exact), steps, then put a
// serving on a plate or send what's missing to the grocery list. Edit: name,
// servings, time, tags, ingredients from the food list, and steps.
// ?id=new opens a blank recipe in edit mode.
import React, { useState } from 'react';
import {
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { FoodSheet } from '../../components/nutrition/FoodSheet';
import { amountLabel, stepOf } from '../../components/nutrition/amount';
import { A, BOLD, Btn, Card, CartIcon, Chip, Chips, IconBtn, Label, MONO, Stepper, Tag, useKit } from '../../components/nutrition/kit';
import { Sticker, stickerFor } from '../../components/nutrition/plate';
import { haptic } from '../../lib/haptics';
import { useWinFeedback } from '../../components/winFeedback';
import { servGrams, type Food } from '../../lib/foods';
import { foodSourceLabel } from '../../lib/foodSearch';
import { MACROS, ZERO, dominantMacro, useNutrition } from '../../lib/nutritionPlan';
import { RECIPE_TAGS, recipeTotals, shortName, useKitchen, type Recipe } from '../../lib/kitchen';
import { fonts } from '../../lib/theme';

import { AppTextInput } from '../../components/Input';
const r0 = (n: number) => Math.round(n);

export default function RecipeScreen() {
  const router = useRouter();
  const k = useKit();
  const win = useWinFeedback();
  const kitchen = useKitchen();
  const n = useNutrition();
  const params = useLocalSearchParams<{ id?: string }>();
  const [id, setId] = useState(params.id);
  const saved = kitchen.recipes.find((r) => r.id === id);
  const [draft, setDraft] = useState<Recipe | null>(() => (saved ? null : kitchen.newRecipe()));
  const [stepsText, setStepsText] = useState('');
  const [adding, setAdding] = useState(false);
  const [picking, setPicking] = useState(false);
  const [brandFor, setBrandFor] = useState<string | null>(null);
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
      <SafeAreaView style={{ flex: 1, backgroundColor: k.bg }} edges={['top']}>
        <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 140, gap: 14 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <IconBtn name="chevL" label="Back" onPress={() => (saved ? setDraft(null) : router.back())} iconSize={16} />
            <Text style={{ fontSize: 22, ...BOLD, color: k.white, letterSpacing: -0.6 }}>{saved ? 'Edit recipe' : 'New recipe'}</Text>
            <View style={{ width: 42 }} />
          </View>
          <Card style={{ gap: 12, paddingVertical: 18 }}>
            <AppTextInput
              maxLength={80}
              value={draft.name}
              onChangeText={(name) => set({ name })}
              autoFocus={!saved}
              placeholder="Chicken & rice bowls"
              placeholderTextColor={A.dim}
              accessibilityLabel="Recipe name"
              style={{ fontSize: 22, ...BOLD, color: k.white, paddingVertical: 4 }}
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: k.tile }}>
              <Text style={{ fontSize: 13, ...BOLD, color: k.white }}>Makes</Text>
              <Stepper value={`${draft.servings}`} onMinus={() => set({ servings: Math.max(1, draft.servings - 1) })} onPlus={() => set({ servings: Math.min(20, draft.servings + 1) })} minWidth={28} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: k.tile }}>
              <Text style={{ fontSize: 13, ...BOLD, color: k.white }}>Time</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <AppTextInput
                  maxLength={8}
                  value={draft.minutes ? String(draft.minutes) : ''}
                  onChangeText={(v) => set({ minutes: parseInt(v, 10) > 0 ? parseInt(v, 10) : null })}
                  placeholder="—"
                  placeholderTextColor={A.dim}
                  keyboardType="number-pad"
                  accessibilityLabel="Minutes"
                  style={{ width: 64, height: 40, borderRadius: 12, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, color: k.white, fontSize: 15, paddingHorizontal: 10, textAlign: 'right', ...MONO }}
                />
                <Text style={{ fontSize: 12.5, ...MONO, color: A.muted }}>min</Text>
              </View>
            </View>
            <Chips>
              {RECIPE_TAGS.map((tag) => {
                const on = draft.tags.includes(tag);
                return <Chip key={tag} label={tag} on={on} height={36} onPress={() => set({ tags: on ? draft.tags.filter((x) => x !== tag) : [...draft.tags, tag] })} />;
              })}
            </Chips>
          </Card>

          <Label text="Ingredients · whole recipe" right={<Text style={{ fontSize: 12, ...MONO, color: A.muted }}>{r0(t.perServing.cal)} cal / serving</Text>} />
          {draft.ingredients.map((ing) => {
            const f = kitchen.find(ing.foodId);
            if (!f) return null;
            const step = stepOf(f);
            const bump = (d: number) => {
              haptic('light');
              set({ ingredients: draft.ingredients.map((x) => (x.id === ing.id ? { ...x, amount: Math.max(step, x.amount + d * step) } : x)) });
            };
            return (
              <View key={ing.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 14, backgroundColor: k.tile }}>
                <Sticker id={stickerFor(f)} size={40} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontSize: 13.5, ...BOLD, color: k.white }} numberOfLines={1}>
                    {shortName(f.name)}
                  </Text>
                  <Text style={{ fontSize: 11, ...MONO, color: A.muted }}>
                    {amountLabel(f, ing.amount)} · {r0(f.cal * ing.amount)} cal
                  </Text>
                </View>
                <Stepper value="" onMinus={() => bump(-1)} onPlus={() => bump(1)} size={30} minWidth={0} />
                <Pressable onPress={() => set({ ingredients: draft.ingredients.filter((x) => x.id !== ing.id) })} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${f.name}`}>
                  <Icon name="x" size={14} color={A.dim} strokeWidth={2.6} />
                </Pressable>
              </View>
            );
          })}
          <Pressable
            onPress={() => setAdding(true)}
            accessibilityRole="button"
            style={{ height: 46, borderRadius: 14, borderWidth: 2, borderStyle: 'dashed', borderColor: k.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}
          >
            <Icon name="plus" size={13} color={A.muted} strokeWidth={2.6} />
            <Text style={{ fontSize: 13, ...BOLD, color: A.muted }}>Add ingredient</Text>
          </Pressable>

          <Label text="Steps (optional) · one per line" />
          <AppTextInput
            maxLength={1000}
            value={stepsText}
            onChangeText={setStepsText}
            multiline
            placeholder={'Cook the rice.\nSear the chicken, 6 min a side.\nSplit into containers.'}
            placeholderTextColor={A.dim}
            style={{ minHeight: 110, borderRadius: 14, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line, padding: 14, color: k.white, fontSize: 14, lineHeight: 21, textAlignVertical: 'top', ...BOLD }}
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
              <Text style={{ fontSize: 13, ...BOLD, color: A.red }}>Delete recipe</Text>
            </Pressable>
          )}
        </ScrollView>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 34, backgroundColor: k.bg }}>
          <Btn label="Save recipe" onPress={save} kind="primary" size="xl" disabled={!draft.ingredients.length} />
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
      <SafeAreaView style={{ flex: 1, backgroundColor: k.bg }} edges={['top']}>
        <View style={{ paddingHorizontal: 20, paddingTop: 10 }}>
          <IconBtn name="chevL" label="Back" onPress={() => router.back()} iconSize={16} />
        </View>
        <Text style={{ color: A.muted, ...BOLD, padding: 20 }}>This recipe was deleted.</Text>
      </SafeAreaView>
    );
  }
  const r = saved;
  const servings = scale ?? r.servings;
  const kx = servings / Math.max(1, r.servings);
  const t = recipeTotals(r, kitchen.find).perServing;
  const missing = kitchen.missingFor(r);
  const meta = [r.minutes ? `${r.minutes} min` : null, ...r.tags.map((x) => x.toLowerCase()), r.made ? `made ${r.made}×` : null].filter(Boolean).join(' · ') || 'saved recipe';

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

  // Swap a generic ingredient for a branded one, keeping the same weight when both have one.
  const pickBrand = (ingId: string, food: Food) => {
    const ing = r.ingredients.find((x) => x.id === ingId);
    if (!ing) return;
    const old = kitchen.find(ing.foodId);
    const gOld = old ? servGrams(old) : null;
    const gNew = servGrams(food);
    const amount = gOld && gNew ? (ing.amount * gOld) / gNew : ing.amount;
    kitchen.keepFood(food);
    kitchen.saveRecipe({ ...r, ingredients: r.ingredients.map((x) => (x.id === ingId ? { ...x, foodId: food.id, amount } : x)) });
    setBrandFor(null);
  };
  const brandIng = brandFor ? r.ingredients.find((x) => x.id === brandFor) : null;
  const brandFood = brandIng ? kitchen.find(brandIng.foodId) : undefined;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: k.bg }} edges={['top']}>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 40, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <IconBtn name="chevL" label="Back" onPress={() => router.back()} iconSize={16} />
          <IconBtn name="edit" label="Edit recipe" onPress={startEdit} iconSize={16} />
        </View>

        <Card style={{ paddingVertical: 18, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Sticker id="bowl" size={58} />
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={{ fontSize: 22, ...BOLD, color: k.white, letterSpacing: -0.6, lineHeight: 24 }}>{r.name}</Text>
              <Text style={{ fontSize: 12, ...BOLD, color: A.muted }}>{meta}</Text>
              <View style={{ flexDirection: 'row' }}>
                <Chip label={missing.length ? `Missing ${missing.length} from your pantry` : 'Makeable now'} on color={missing.length ? A.amber : 'accent'} height={38} />
              </View>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: k.tile }}>
            <Text style={{ fontSize: 13, ...BOLD, color: k.white }}>Servings</Text>
            <Stepper value={`${servings}`} onMinus={() => setScale(Math.max(1, servings - 1))} onPlus={() => setScale(Math.min(20, servings + 1))} minWidth={24} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1.1, gap: 2, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: k.tile }}>
              <Text style={{ fontSize: 16, ...BOLD, color: k.white }}>{r0(t.cal)}</Text>
              <Text style={{ fontSize: 10.5, ...BOLD, color: A.muted }}>cal / serving</Text>
            </View>
            {MACROS.map((m) => (
              <View key={m.k} style={{ flex: 1, gap: 2, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: k.tile }}>
                <Text style={{ fontSize: 16, ...MONO, color: m.color }}>
                  {r0(t[m.k])}
                  <Text style={{ fontSize: 10.5, color: A.muted, fontFamily: fonts.regular }}> g</Text>
                </Text>
                <Text style={{ fontSize: 10.5, ...BOLD, color: A.muted }}>{m.l.toLowerCase()}</Text>
              </View>
            ))}
          </View>
        </Card>

        <View style={{ gap: 8 }}>
          <Label text={`Ingredients · for ${servings}`} right={<Text style={{ fontSize: 12, ...BOLD, color: A.muted }}>brands from your pantry → exact macros</Text>} />
          {r.ingredients.map((ing) => {
            const f = kitchen.find(ing.foodId);
            if (!f) return null;
            const p = kitchen.inPantry(f);
            const state = !p || p.status === 'out' ? 'missing' : p.status;
            const generic = f.source === 'usda' || f.brand === 'Generic';
            return (
              <Pressable
                key={ing.id}
                onPress={() => setBrandFor(ing.id)}
                accessibilityRole="button"
                accessibilityLabel={`${shortName(f.name)}. Pick a brand`}
                feel="dim"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 14, backgroundColor: k.tile }}
              >
                <Sticker id={stickerFor(f)} size={40} opacity={state === 'missing' ? 0.45 : 1} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontSize: 13.5, ...BOLD, color: k.white }} numberOfLines={1}>
                    {shortName(f.name)}
                  </Text>
                  {generic ? (
                    <Text style={{ fontSize: 11, ...BOLD, color: A.muted }} numberOfLines={1}>
                      generic (USDA) · <Text style={{ color: k.white }}>pick your brand</Text>
                    </Text>
                  ) : (
                    <Text style={{ fontSize: 11, ...BOLD, color: A.muted }} numberOfLines={1}>
                      {foodSourceLabel(f)}
                      {p && state !== 'missing' ? ' · from your pantry' : ''}
                    </Text>
                  )}
                </View>
                <Text style={{ fontSize: 12, ...MONO, color: A.muted }}>{amountLabel(f, ing.amount * kx, true)}</Text>
                {state === 'have' ? (
                  <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: k.accent, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="check" size={11} color={k.onAccent} strokeWidth={3.5} />
                  </View>
                ) : state === 'low' ? (
                  <Tag text="low" color={A.amber} style={{ paddingVertical: 3, paddingHorizontal: 7, borderRadius: 7 }} />
                ) : (
                  <View style={{ paddingVertical: 2, paddingHorizontal: 6, borderRadius: 7, borderWidth: 2, borderColor: k.line }}>
                    <Text style={{ fontSize: 10, ...BOLD, color: A.muted }}>need</Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>

        {r.steps.length > 0 && (
          <View style={{ gap: 10 }}>
            <Label text="Steps" />
            {r.steps.map((s, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: A.white, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 12, ...BOLD, color: A.ink }}>{i + 1}</Text>
                </View>
                <Text style={{ flex: 1, fontSize: 13.5, ...BOLD, color: A.gray, lineHeight: 19, paddingTop: 3 }}>{s}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={{ gap: 8, marginTop: 4 }}>
          {picking ? (
            <View style={{ gap: 8 }}>
              <Label text="1 serving on which meal?" />
              <Chips>
                {n.meals.map((m) => (
                  <Chip key={m.id} label={m.label} on={m.status === 'now'} height={44} onPress={() => logServing(m.id)} />
                ))}
              </Chips>
            </View>
          ) : (
            <Btn label="Put 1 serving on a plate" onPress={() => setPicking(true)} kind="primary" size="xl" />
          )}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn label="Plan for this week" onPress={() => router.push('/more/plan-week')} size="lg" flex={1} />
            {missing.length > 0 && (
              <Btn
                label={`Add missing · ${missing.length}`}
                onPress={() => {
                  kitchen.addMissingToGrocery(r);
                  win.small({ title: `${missing.length} on your grocery list`, icon: 'check' });
                }}
                size="lg"
                flex={1}
                left={<CartIcon color={k.white} size={14} />}
              />
            )}
          </View>
        </View>
      </ScrollView>

      {brandFor && brandFood && (
        <FoodSheet
          mealLabel={shortName(brandFood.name)}
          macro={dominantMacro(brandFood)}
          target={ZERO}
          eaten={ZERO}
          recent={n.recentFoods}
          favorites={n.favorites}
          pickOnly
          onClose={() => setBrandFor(null)}
          onAdd={(food) => pickBrand(brandFor, food)}
        />
      )}
    </SafeAreaView>
  );
}
