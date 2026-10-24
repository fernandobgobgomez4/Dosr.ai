// Nutrition v2 Part 4 — Pantry (canvas "Pantry" + "Pantry · list", one screen).
// Shelves of what you keep at home. Tap a thing to cycle have → low → out; hold
// it to remove. Anything low or out shows up on the grocery list by itself.
// "Snap kitchen" and "Say it" are AI (Part 5).
import React, { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { Card, Header, Kicker } from '../../components/water/parts';
import { SecondaryButton, SoonTag } from '../../components/nutrition/ui';
import { FoodSheet } from '../../components/nutrition/FoodSheet';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { ZERO, useNutrition } from '../../lib/nutritionPlan';
import { SHELVES, starterFoods, useKitchen, type PantryItem, type Shelf, type Stock } from '../../lib/kitchen';

type Filter = 'all' | 'low' | 'out';

export default function PantryScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const kitchen = useKitchen();
  const n = useNutrition();
  const [filter, setFilter] = useState<Filter>('all');
  const [adding, setAdding] = useState(false);
  const [own, setOwn] = useState<{ shelf: Shelf; text: string } | null>(null);

  const count = (s: Stock) => kitchen.pantry.filter((i) => i.status === s).length;
  const shown = kitchen.pantry.filter((i) => filter === 'all' || i.status === filter);
  const makeable = kitchen.recipes.filter((r) => r.ingredients.length && kitchen.missingFor(r).length === 0);
  const toBuy = kitchen.grocery.length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Header
        title="Pantry"
        sub={`${count('have')} in stock · ${count('low')} low · ${count('out')} out`}
        onBack={() => router.back()}
        right={
          <Pressable
            onPress={() => setAdding(true)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Add to pantry"
            style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: colors.em, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="plus" size={16} color="#070709" strokeWidth={2.6} />
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 60, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {([
            ['all', `All · ${kitchen.pantry.length}`],
            ['low', `Low · ${count('low')}`],
            ['out', `Out · ${count('out')}`],
          ] as const).map(([id, l]) => {
            const on = filter === id;
            return (
              <Pressable
                key={id}
                onPress={() => setFilter(id)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={{ height: 36, paddingHorizontal: 14, borderRadius: 10, backgroundColor: on ? colors.white : colors.card, borderWidth: 1, borderColor: on ? colors.white : '#23232b', justifyContent: 'center' }}
              >
                <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, fontWeight: '700', color: on ? '#070709' : colors.white }}>{l}</Text>
              </Pressable>
            );
          })}
        </View>

        {SHELVES.map((shelf) => {
          const items = shown.filter((i) => i.shelf === shelf.id).sort((a, b) => a.name.localeCompare(b.name));
          const starters = filter === 'all' ? starterFoods(shelf.id).filter((f) => !kitchen.inPantry(f)).slice(0, 4) : [];
          if (!items.length && filter !== 'all') return null;
          return (
            <View key={shelf.id} style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <Kicker text={`${shelf.l} · ${items.length}`} />
                {filter === 'all' && (
                  <Pressable onPress={() => setOwn({ shelf: shelf.id, text: '' })} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Add your own to ${shelf.l}`}>
                    <Text style={{ fontSize: 11.5, fontFamily: fonts.bold, color: colors.mutedHi }}>+ your own</Text>
                  </Pressable>
                )}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {items.map((i) => (
                  <StockChip key={i.id} item={i} onPress={() => { haptic('light'); kitchen.cycleStock(i.id); }} onLongPress={() => { haptic('medium'); kitchen.removeFromPantry(i.id); }} />
                ))}
                {starters.map((f) => (
                  <Pressable
                    key={f.id}
                    onPress={() => {
                      haptic('light');
                      kitchen.addToPantry(f);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Add ${f.name}`}
                    style={{ height: 40, paddingHorizontal: 12, borderRadius: 11, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderHi, flexDirection: 'row', alignItems: 'center', gap: 5 }}
                  >
                    <Icon name="plus" size={11} color={colors.muted} strokeWidth={2.4} />
                    <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, color: colors.muted }}>{f.name.replace(/\s*\(.*?\)/g, '')}</Text>
                  </Pressable>
                ))}
              </View>
              {own?.shelf === shelf.id && (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    value={own.text}
                    onChangeText={(text) => setOwn({ shelf: shelf.id, text })}
                    autoFocus
                    placeholder="e.g. Hot sauce"
                    placeholderTextColor={colors.muted}
                    onSubmitEditing={() => {
                      if (own.text.trim()) kitchen.addOwnToPantry(own.text, shelf.id);
                      setOwn(null);
                    }}
                    returnKeyType="done"
                    style={{ flex: 1, height: 42, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.em, color: colors.white, fontFamily: fonts.bold, fontSize: 14, paddingHorizontal: 12 }}
                  />
                  <SecondaryButton label="Add" onPress={() => { if (own.text.trim()) kitchen.addOwnToPantry(own.text, shelf.id); setOwn(null); }} style={{ height: 42, width: 72 }} />
                </View>
              )}
            </View>
          );
        })}

        <Text style={{ fontSize: 11.5, lineHeight: 16, fontFamily: fonts.regular, color: colors.muted }}>
          Tap: have → low → out. Hold to remove. Low and out go on your grocery list.
        </Text>

        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10 }}>
          {(['Snap kitchen', 'Say it'] as const).map((l) => (
            <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.border, opacity: 0.6 }}>
              <Icon name={l === 'Say it' ? 'msg' : 'camera'} size={14} color={colors.mutedHi} strokeWidth={2} />
              <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, color: colors.mutedHi }}>{l}</Text>
              <SoonTag text="AI · Part 5" />
            </View>
          ))}
        </View>

        <Pressable onPress={() => router.push('/more/recipes')} accessibilityRole="button" feel="dim">
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>
                {makeable.length ? `${makeable.length} of your recipes ${makeable.length === 1 ? 'is' : 'are'} makeable now` : 'Recipes'}
              </Text>
              <Text style={{ fontSize: 11.5, fontFamily: fonts.regular, color: colors.mutedHi }} numberOfLines={1}>
                {makeable.length ? makeable.map((r) => r.name).join(' · ') : 'Save the meals you make and log them in one tap'}
              </Text>
            </View>
            <Icon name="chevR" size={15} color={colors.muted} strokeWidth={2.2} />
          </Card>
        </Pressable>
        <Pressable onPress={() => router.push('/more/grocery')} accessibilityRole="button" feel="dim">
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>Grocery · {toBuy}</Text>
              <Text style={{ fontSize: 11.5, fontFamily: fonts.regular, color: colors.mutedHi }}>Restocks and recipe ingredients, by aisle</Text>
            </View>
            <Icon name="chevR" size={15} color={colors.muted} strokeWidth={2.2} />
          </Card>
        </Pressable>
      </ScrollView>

      {adding && (
        <FoodSheet
          mealLabel="Pantry"
          macro="p"
          target={ZERO}
          eaten={ZERO}
          recent={n.recentFoods}
          favorites={n.favorites}
          pickOnly
          onClose={() => setAdding(false)}
          onAdd={(food) => {
            haptic('light');
            kitchen.addToPantry(food);
            setAdding(false);
          }}
        />
      )}
    </SafeAreaView>
  );
}

function StockChip({ item, onPress, onLongPress }: { item: PantryItem; onPress: () => void; onLongPress: () => void }) {
  const { colors } = useTheme();
  const look =
    item.status === 'have'
      ? { bg: colors.card, border: '#23232b', text: colors.white, dot: colors.em, label: 'have' }
      : item.status === 'low'
        ? { bg: colors.card, border: colors.borderHi, text: colors.text, dot: colors.mutedHi, label: 'low' }
        : { bg: 'transparent', border: colors.border, text: colors.muted, dot: 'transparent', label: 'out' };
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={450}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${look.label}. Tap to change, hold to remove.`}
      style={{ height: 40, paddingHorizontal: 12, borderRadius: 11, backgroundColor: look.bg, borderWidth: 1, borderColor: look.border, flexDirection: 'row', alignItems: 'center', gap: 7 }}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: look.dot, borderWidth: item.status === 'out' ? 1 : 0, borderColor: colors.muted }} />
      <Text style={{ fontSize: 13, fontFamily: fonts.bold, fontWeight: '700', color: look.text, textDecorationLine: item.status === 'out' ? 'line-through' : 'none' }}>{item.name}</Text>
      {item.status !== 'have' && <Text style={{ fontSize: 10.5, fontFamily: fonts.mono, color: colors.muted }}>{look.label}</Text>}
    </Pressable>
  );
}
