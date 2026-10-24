// Nutrition v2 Part 4 — Grocery run (canvas "Grocery run"). The list is your
// pantry restocks (anything low or out) + ingredients a recipe is missing +
// your own items. Tap to drop a thing in the basket; Done moves the basket into
// the pantry as "have". Planning the week (Part 5, AI) will add to this list.
import React, { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { Card, Header, Segment } from '../../components/water/parts';
import { PrimaryButton, SecondaryButton, useOnAccent } from '../../components/nutrition/ui';
import { FoodSheet } from '../../components/nutrition/FoodSheet';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useWinFeedback } from '../../components/winFeedback';
import { ZERO, useNutrition } from '../../lib/nutritionPlan';
import { AISLES, useKitchen, type GroceryRow } from '../../lib/kitchen';

type View_ = 'aisle' | 'recipe' | 'restock';

export default function GroceryScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const onAccent = useOnAccent();
  const win = useWinFeedback();
  const kitchen = useKitchen();
  const n = useNutrition();
  const [view, setView] = useState<View_>('aisle');
  const [text, setText] = useState('');
  const [searching, setSearching] = useState(false);

  const rows = view === 'restock' ? kitchen.grocery.filter((g) => g.source === 'restock') : kitchen.grocery;
  const inBasket = (g: GroceryRow) => kitchen.basket.includes(g.id);
  const basketCount = kitchen.grocery.filter(inBasket).length;

  const groups: { key: string; label: string; items: GroceryRow[] }[] =
    view === 'recipe'
      ? [
          ...kitchen.recipes
            .map((r) => ({ key: r.id, label: r.name, items: rows.filter((g) => g.recipeId === r.id) }))
            .filter((x) => x.items.length),
          { key: 'restock', label: 'Pantry restocks', items: rows.filter((g) => g.source === 'restock') },
          { key: 'mine', label: 'Added by you', items: rows.filter((g) => g.source === 'mine' || (g.source === 'recipe' && !kitchen.recipes.some((r) => r.id === g.recipeId))) },
        ]
      : AISLES.map((a) => ({ key: a.id, label: a.l, items: rows.filter((g) => g.aisle === a.id) }));

  const addTyped = () => {
    if (!text.trim()) return;
    kitchen.addOwnToGrocery(text);
    setText('');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Header title="Grocery run" sub={`${basketCount} of ${kitchen.grocery.length} in the basket`} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 170, gap: 14 }} keyboardShouldPersistTaps="handled">
        <Segment
          options={[
            { id: 'aisle', label: 'By aisle' },
            { id: 'recipe', label: 'By recipe' },
            { id: 'restock', label: 'Restock only' },
          ]}
          value={view}
          color={colors.em}
          onChange={setView}
        />

        {kitchen.grocery.length === 0 && (
          <Card style={{ gap: 6 }}>
            <Text style={{ fontSize: 15, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>Nothing to buy</Text>
            <Text style={{ fontSize: 12.5, lineHeight: 18, fontFamily: fonts.regular, color: colors.mutedHi }}>
              Mark things low or out in your pantry and they land here. A recipe&apos;s &quot;Add missing&quot; does the same. Or add your own below.
            </Text>
          </Card>
        )}

        {groups
          .filter((g) => g.items.length)
          .map((g) => {
            const left = g.items.filter((x) => !inBasket(x)).length;
            return (
              <View key={g.key} style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <Text style={{ fontSize: 15, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>
                    {g.label} <Text style={{ fontSize: 12, fontFamily: fonts.mono, color: colors.muted }}>· {g.items.length}</Text>
                  </Text>
                  <Text style={{ fontSize: 11.5, fontFamily: fonts.mono, color: left ? colors.mutedHi : colors.em }}>{left ? `${left} to grab` : 'all in'}</Text>
                </View>
                {g.items.map((item) => {
                  const on = inBasket(item);
                  return (
                    <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 12, borderRadius: 12, backgroundColor: on ? 'transparent' : colors.card, borderWidth: 1, borderColor: on ? colors.border : '#23232b' }}>
                      <Pressable
                        onPress={() => {
                          haptic('light');
                          kitchen.toggleBasket(item.id);
                        }}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={item.name}
                        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 }}
                      >
                        <View style={{ width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: on ? colors.em : colors.borderHi, backgroundColor: on ? colors.em : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                          {on && <Icon name="check" size={13} color={onAccent} strokeWidth={3} />}
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 14, fontFamily: fonts.bold, fontWeight: '700', color: on ? colors.muted : colors.white, textDecorationLine: on ? 'line-through' : 'none' }} numberOfLines={1}>{item.name}</Text>
                          <Text style={{ fontSize: 11, fontFamily: fonts.regular, color: colors.muted }} numberOfLines={1}>
                            {item.source === 'restock'
                              ? `restock · ${item.amount}`
                              : item.source === 'recipe'
                                ? `for ${kitchen.recipes.find((r) => r.id === item.recipeId)?.name ?? 'a recipe'}`
                                : item.amount || 'added by you'}
                          </Text>
                        </View>
                      </Pressable>
                      {item.source !== 'restock' && (
                        <Pressable onPress={() => kitchen.removeFromGrocery(item.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${item.name}`}>
                          <Icon name="x" size={14} color={colors.muted} strokeWidth={2.2} />
                        </Pressable>
                      )}
                    </View>
                  );
                })}
              </View>
            );
          })}

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={text}
            onChangeText={setText}
            onSubmitEditing={addTyped}
            returnKeyType="done"
            placeholder="+ Add item"
            placeholderTextColor={colors.muted}
            style={{ flex: 1, height: 44, borderRadius: 11, backgroundColor: colors.surface, borderWidth: 1, borderColor: text ? colors.em : colors.border, color: colors.white, fontFamily: fonts.bold, fontSize: 14, paddingHorizontal: 12 }}
          />
          {text.trim() ? (
            <SecondaryButton label="Add" onPress={addTyped} style={{ height: 44, width: 72 }} />
          ) : (
            <Pressable
              onPress={() => setSearching(true)}
              accessibilityRole="button"
              accessibilityLabel="Find a food to add"
              style={{ width: 44, height: 44, borderRadius: 11, backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b', alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon name="search" size={16} color={colors.white} strokeWidth={2.2} />
            </Pressable>
          )}
        </View>
        <Text style={{ fontSize: 11.5, lineHeight: 16, fontFamily: fonts.regular, color: colors.muted }}>
          Tap a thing to drop it in the basket. Done puts the basket in your pantry.
        </Text>
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 34, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border }}>
        <PrimaryButton
          label={basketCount ? `Done · ${basketCount} into pantry` : 'Tap items as you grab them'}
          disabled={!basketCount}
          onPress={() => {
            const moved = kitchen.finishShop();
            haptic('success');
            win.small({ title: `${moved || basketCount} into your pantry`, icon: 'check' });
          }}
        />
      </View>

      {searching && (
        <FoodSheet
          mealLabel="Grocery"
          macro="p"
          target={ZERO}
          eaten={ZERO}
          recent={n.recentFoods}
          favorites={n.favorites}
          pickOnly
          onClose={() => setSearching(false)}
          onAdd={(food) => {
            kitchen.addFoodToGrocery(food);
            setSearching(false);
          }}
        />
      )}
    </SafeAreaView>
  );
}
