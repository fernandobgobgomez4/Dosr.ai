// Nutrition v2 Part 4 — Recipes (canvas "Recipes"). Saved meals with exact
// macros from their ingredients, filtered by what's makeable from the pantry.
import React, { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { Card, Header } from '../../components/water/parts';
import { PrimaryButton, round } from '../../components/nutrition/ui';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { RECIPE_TAGS, recipeTotals, useKitchen } from '../../lib/kitchen';

export default function RecipesScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const kitchen = useKitchen();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<string>('All');

  const rows = kitchen.recipes
    .map((r) => ({ r, missing: kitchen.missingFor(r).length, t: recipeTotals(r, kitchen.find).perServing }))
    .filter(({ r, missing }) =>
      filter === 'All' ? true : filter === 'Makeable now' ? r.ingredients.length > 0 && missing === 0 : r.tags.includes(filter),
    )
    .filter(({ r }) => !q.trim() || r.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => a.missing - b.missing || b.r.made - a.r.made);
  const makeable = kitchen.recipes.filter((r) => r.ingredients.length && kitchen.missingFor(r).length === 0).length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Header title="Recipes" sub={`${kitchen.recipes.length} saved · ${makeable} makeable now`} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 140, gap: 12 }} keyboardShouldPersistTaps="handled">
        {kitchen.recipes.length > 0 && (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: 12, borderRadius: 11, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
              <Icon name="search" size={15} color={colors.muted} strokeWidth={2.2} />
              <TextInput value={q} onChangeText={setQ} placeholder="Search recipes" placeholderTextColor={colors.muted} style={{ flex: 1, color: colors.white, fontFamily: fonts.regular, fontSize: 14 }} />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {['All', 'Makeable now', ...RECIPE_TAGS].map((l) => {
                const on = filter === l;
                return (
                  <Pressable
                    key={l}
                    onPress={() => setFilter(l)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={{ height: 36, paddingHorizontal: 13, borderRadius: 10, backgroundColor: on ? colors.white : colors.card, borderWidth: 1, borderColor: on ? colors.white : '#23232b', justifyContent: 'center' }}
                  >
                    <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, fontWeight: '700', color: on ? '#070709' : colors.white }}>{l}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        )}

        {kitchen.recipes.length === 0 && (
          <Card style={{ gap: 8 }}>
            <Text style={{ fontSize: 15, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>Save a meal you make</Text>
            <Text style={{ fontSize: 12.5, lineHeight: 18, fontFamily: fonts.regular, color: colors.mutedHi }}>
              Build it from real foods once, like a chicken and rice bowl. The macros add up from the ingredients, and you can put a serving on any plate in one tap.
            </Text>
          </Card>
        )}

        {rows.map(({ r, missing, t }) => (
          <Pressable key={r.id} onPress={() => router.push({ pathname: '/more/recipe', params: { id: r.id } })} accessibilityRole="button" feel="dim">
            <View style={{ padding: 14, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b', gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ flex: 1, fontSize: 15, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }} numberOfLines={1}>{r.name || 'Untitled recipe'}</Text>
                {r.ingredients.length > 0 && (
                  <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7, backgroundColor: missing ? colors.sub : colors.emDim, borderWidth: 1, borderColor: missing ? colors.borderHi : colors.emLine }}>
                    <Text style={{ fontSize: 10.5, fontFamily: fonts.bold, color: missing ? colors.mutedHi : colors.em }}>{missing ? `Need ${missing}` : 'Makeable'}</Text>
                  </View>
                )}
              </View>
              <Text style={{ fontSize: 11.5, fontFamily: fonts.mono, color: colors.mutedHi }} numberOfLines={1}>
                {r.servings} serving{r.servings === 1 ? '' : 's'} · {round(t.cal)} cal{r.minutes ? ` · ${r.minutes} min` : ''}
                {r.tags.length ? ` · ${r.tags.join(', ').toLowerCase()}` : ''}
              </Text>
            </View>
          </Pressable>
        ))}
        {kitchen.recipes.length > 0 && rows.length === 0 && (
          <Text style={{ fontSize: 12.5, fontFamily: fonts.regular, color: colors.mutedHi }}>Nothing here. Try another filter.</Text>
        )}
      </ScrollView>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 34, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border }}>
        <PrimaryButton label="+ New recipe" onPress={() => router.push({ pathname: '/more/recipe', params: { id: 'new' } })} />
      </View>
    </SafeAreaView>
  );
}
