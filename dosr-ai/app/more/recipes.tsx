// Nutrition v2 Part 4 — Recipes (canvas "Recipes"). Saved meals with exact
// macros from their ingredients; the ones you can make from your pantry first.
import React, { useState } from 'react';
import {
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { A, BOLD, Btn, Card, CartIcon, Chip, Footer, IconBtn, SparkIcon, Tag, useKit } from '../../components/nutrition/kit';
import { Sticker } from '../../components/nutrition/plate';
import { MACROS } from '../../lib/nutritionPlan';
import { RECIPE_TAGS, recipeTotals, shortName, useKitchen } from '../../lib/kitchen';
import { RecipeDrop } from '../../components/nutrition/RecipeDrop';
import type { DroppedRecipe } from '../../lib/nutritionAi';

import { AppTextInput } from '../../components/Input';
const r0 = (n: number) => Math.round(n);

export default function RecipesScreen() {
  const router = useRouter();
  const k = useKit();
  const kitchen = useKitchen();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<string>('All');

  const rows = kitchen.recipes
    .map((r) => ({ r, missing: kitchen.missingFor(r), t: recipeTotals(r, kitchen.find).perServing }))
    .filter(({ r, missing }) => (filter === 'All' ? true : filter === 'Makeable now' ? r.ingredients.length > 0 && missing.length === 0 : r.tags.includes(filter)))
    .filter(({ r }) => !q.trim() || r.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => a.missing.length - b.missing.length || b.r.made - a.r.made);
  const makeable = kitchen.recipes.filter((r) => r.ingredients.length && kitchen.missingFor(r).length === 0).length;
  const newRecipe = () => router.push({ pathname: '/more/recipe', params: { id: 'new' } });
  const [dropping, setDropping] = useState(false);
  // A dropped-in recipe is saved with the foods it matched; anything unmatched goes in its notes.
  const saveDropped = (d: DroppedRecipe) => {
    const base = kitchen.newRecipe();
    const missed = d.lines.filter((l) => !l.food);
    const recipe = {
      ...base,
      name: d.name,
      servings: d.servings,
      ingredients: d.lines.filter((l) => l.food).map((l, i) => ({ id: `i${Date.now()}${i}`, foodId: l.food!.id, amount: l.servings })),
      steps: [...d.steps, ...(missed.length ? [`Not matched yet: ${missed.map((l) => `${l.name}${l.grams ? ` (${l.grams} g)` : ''}`).join(', ')}`] : [])],
    };
    d.lines.forEach((l) => l.food && kitchen.keepFood(l.food));
    kitchen.saveRecipe(recipe);
    setDropping(false);
    router.push({ pathname: '/more/recipe', params: { id: recipe.id } });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: k.bg }} edges={['top']}>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 130, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <IconBtn name="chevL" label="Back" onPress={() => router.back()} iconSize={16} />
          <View style={{ alignItems: 'center', gap: 2 }}>
            <Text style={{ fontSize: 22, ...BOLD, color: k.white, letterSpacing: -0.6, lineHeight: 24 }}>Recipes</Text>
            <Text style={{ fontSize: 12, ...BOLD, color: A.muted }}>
              {kitchen.recipes.length} saved · <Text style={{ color: k.accent }}>{makeable} makeable now</Text>
            </Text>
          </View>
          <IconBtn label="New recipe" onPress={newRecipe} primary>
            <Text style={{ fontSize: 20, ...BOLD, color: k.onAccent }}>+</Text>
          </IconBtn>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 52, paddingHorizontal: 16, borderRadius: 16, backgroundColor: k.tile, borderWidth: 2, borderColor: q ? k.accent : k.line, borderBottomWidth: 4 }}>
          <Icon name="search" size={18} color={k.white} strokeWidth={2.8} />
          <AppTextInput maxLength={80} value={q} onChangeText={setQ} placeholder="Search recipes" placeholderTextColor={A.muted} style={{ flex: 1, fontSize: 14, ...BOLD, color: k.white }} />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 20 }} style={{ marginRight: -20 }}>
          {['All', 'Makeable now', ...RECIPE_TAGS].map((l) => (
            <Chip key={l} label={l} on={filter === l} color="white" height={38} onPress={() => setFilter(l)} />
          ))}
        </ScrollView>

        {kitchen.recipes.length === 0 && (
          <Card style={{ gap: 8 }}>
            <Text style={{ fontSize: 15, ...BOLD, color: k.white }}>Save a meal you make</Text>
            <Text style={{ fontSize: 12.5, lineHeight: 18, ...BOLD, color: A.muted }}>
              Build it from real foods once, like a chicken and rice bowl. The macros add up from the ingredients, and you can put a serving on any plate in one tap.
            </Text>
          </Card>
        )}

        <View style={{ gap: 8 }}>
          {rows.map(({ r, missing, t }) => {
            const ok = r.ingredients.length > 0 && missing.length === 0;
            const kcal = MACROS.map((m) => t[m.k] * m.kcal);
            const sub = [`${r.servings} serving${r.servings === 1 ? '' : 's'}`, `${r0(t.cal)} cal`, r.minutes ? `${r.minutes} min` : null, ...r.tags.map((x) => x.toLowerCase())].filter(Boolean).join(' · ');
            return (
              <Pressable
                key={r.id}
                onPress={() => router.push({ pathname: '/more/recipe', params: { id: r.id } })}
                accessibilityRole="button"
                feel="dim"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 20, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, opacity: ok || !r.ingredients.length ? 1 : 0.6 }}
              >
                <Sticker id="bowl" size={46} />
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ flex: 1, fontSize: 15, ...BOLD, color: k.white }} numberOfLines={1}>
                      {r.name || 'Untitled recipe'}
                    </Text>
                    {r.ingredients.length > 0 &&
                      (ok ? (
                        <Tag text="Makeable" style={{ paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8 }} />
                      ) : (
                        <Tag
                          text={missing.length === 1 ? `Need ${shortName(kitchen.find(missing[0].foodId)?.name ?? 'one').toLowerCase()}` : `Need ${missing.length}`}
                          color={A.amber}
                          style={{ paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8 }}
                        />
                      ))}
                  </View>
                  <Text style={{ fontSize: 12, ...BOLD, color: A.muted }} numberOfLines={1}>
                    {sub}
                  </Text>
                  {t.cal > 0 && (
                    <View style={{ flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', gap: 1, maxWidth: 150 }}>
                      {MACROS.map((m, i) => (kcal[i] > 0 ? <View key={m.k} style={{ flex: kcal[i], backgroundColor: m.color }} /> : null))}
                    </View>
                  )}
                </View>
              </Pressable>
            );
          })}
          {kitchen.recipes.length > 0 && rows.length === 0 && <Text style={{ fontSize: 12.5, ...BOLD, color: A.muted }}>Nothing here. Try another filter.</Text>}
        </View>
      </ScrollView>
      <Footer style={{ flexDirection: 'row' }}>
        <Btn label={`Grocery · ${kitchen.grocery.length}`} onPress={() => router.push('/more/grocery')} size="xl" flex={1} left={<CartIcon color={k.white} />} style={{ height: 50 }} />
        <Btn label="Drop in a recipe" onPress={() => setDropping(true)} kind="primary" size="xl" flex={1.2} left={<SparkIcon color={k.onAccent} />} style={{ height: 50 }} />
      </Footer>
      {dropping && <RecipeDrop onClose={() => setDropping(false)} onSave={saveDropped} />}
    </SafeAreaView>
  );
}
