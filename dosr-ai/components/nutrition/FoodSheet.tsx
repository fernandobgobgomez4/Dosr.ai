// The Plate's food panel (canvas "Sheet · half / full / size", one panel here):
// pick a macro, see the foods that fill what's left of it sized for you, browse
// recent / favorites / everything in that macro, then size the pick and add it.
// "Search all & scan" hands off to the shipped picker (Open Food Facts search +
// barcode), components/nutrition/classic.tsx → AddFoodSheet.
import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { FOOD_DB, portionMult, servGrams, type Food } from '../../lib/foods';
import { MACROS, dominantMacro, macroOf, type Macro, type Totals } from '../../lib/nutritionPlan';
import { PrimaryButton, SoonTag, round, useOnAccent } from './ui';
import { amountLabel } from './amount';

type Props = {
  mealLabel: string;
  macro: Macro;
  target: Totals;
  eaten: Totals;
  recent: Food[];
  favorites: string[];
  onClose: () => void;
  onAdd: (food: Food, servings: number) => void;
  onSearchAll: () => void;
};

const STEPS = [0.5, 1, 1.5, 2];

/** Portions of `food` that cover `gap` grams of `macro`, to the nearest half. */
function portionsFor(food: Food, macro: Macro, gap: number) {
  const per = food[macro] * portionMult(food);
  if (per <= 0) return 0;
  return Math.max(0.5, Math.round((gap / per) * 2) / 2);
}

export function FoodSheet({ mealLabel, macro: initialMacro, target, eaten, recent, favorites, onClose, onAdd, onSearchAll }: Props) {
  const { colors } = useTheme();
  const onAccent = useOnAccent();
  const [macro, setMacro] = useState<Macro>(initialMacro);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'recent' | 'favs' | 'all'>('recent');
  const [picked, setPicked] = useState<{ food: Food; portions: number } | null>(null);
  const [grams, setGrams] = useState('');
  const m = macroOf(macro);
  const gap = Math.max(0, target[macro] - eaten[macro]);

  const inMacro = (f: Food) => dominantMacro(f) === macro && f[macro] > 0;
  const favFoods = useMemo(() => FOOD_DB.filter((f) => favorites.includes(f.id)), [favorites]);

  const fills = useMemo(() => {
    if (gap < 3) return [];
    const pool = [...recent, ...favFoods, ...FOOD_DB].filter(inMacro);
    const seen = new Set<string>();
    return pool
      .filter((f) => (seen.has(f.id) ? false : (seen.add(f.id), true)))
      .map((f, i) => {
        const portions = portionsFor(f, macro, gap);
        const servings = portions * portionMult(f);
        const got = f[macro] * servings;
        const otherCal = f.cal * servings - got * m.kcal;
        const bonus = i < recent.length ? 8 : 0; // foods you actually eat first
        return { f, portions, servings, got, score: Math.abs(got - gap) + otherCal / 25 - bonus };
      })
      .filter((x) => x.portions <= 3)
      .sort((a, b) => a.score - b.score)
      .slice(0, 3);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [macro, gap, recent, favFoods]);

  const list = useMemo(() => {
    const text = q.trim().toLowerCase();
    const base = text
      ? FOOD_DB.filter((f) => f.name.toLowerCase().includes(text) || f.brand.toLowerCase().includes(text))
      : tab === 'recent'
        ? recent.filter(inMacro)
        : tab === 'favs'
          ? favFoods.filter(inMacro)
          : FOOD_DB.filter(inMacro);
    return base.slice(0, 40);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, tab, macro, recent, favFoods]);

  // ── Size step ──
  if (picked) {
    const f = picked.food;
    const g1 = servGrams(f);
    const gramsNum = parseFloat(grams);
    const servings = grams && g1 && gramsNum > 0 ? gramsNum / g1 : picked.portions * portionMult(f);
    const after = eaten[macro] + f[macro] * servings;
    const over = after - target[macro];
    return (
      <Shell onClose={onClose}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable onPress={() => setPicked(null)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back to foods">
            <Icon name="chevL" size={18} color={colors.mutedHi} strokeWidth={2.2} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 18, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }} numberOfLines={1}>{f.name}</Text>
            <Text style={{ fontSize: 11.5, fontFamily: fonts.mono, color: colors.mutedHi }}>{f.brand}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {STEPS.map((s) => {
            const on = !grams && picked.portions === s;
            return (
              <Pressable
                key={s}
                onPress={() => {
                  haptic('light');
                  setGrams('');
                  setPicked({ food: f, portions: s });
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={{ flex: 1, height: 40, borderRadius: 10, backgroundColor: on ? colors.em : colors.card, borderWidth: 1, borderColor: on ? colors.em : '#23232b', alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ fontSize: 12, fontFamily: fonts.bold, fontWeight: '700', color: on ? onAccent : colors.white }}>
                  {amountLabel(f, s * portionMult(f), true)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {g1 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, color: colors.mutedHi }}>Or exactly</Text>
            <TextInput
              value={grams}
              onChangeText={setGrams}
              placeholder={String(round(servings * g1))}
              placeholderTextColor={colors.muted}
              keyboardType="decimal-pad"
              accessibilityLabel="Grams"
              style={{ flex: 1, height: 42, borderRadius: 10, backgroundColor: colors.bg, borderWidth: 1, borderColor: grams ? colors.em : colors.border, color: colors.white, fontFamily: fonts.mono, fontSize: 15, paddingHorizontal: 12 }}
            />
            <Text style={{ fontSize: 13, fontFamily: fonts.mono, color: colors.mutedHi }}>g</Text>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {MACROS.map((x) => (
            <View key={x.k} style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: colors.card }}>
              <Text style={{ fontSize: 15, fontFamily: fonts.mono, color: x.color }}>{round(f[x.k] * servings)} g</Text>
              <Text style={{ fontSize: 10.5, fontFamily: fonts.bold, color: colors.mutedHi }}>{x.l}</Text>
            </View>
          ))}
          <View style={{ flex: 1.1, padding: 10, borderRadius: 10, backgroundColor: colors.card }}>
            <Text style={{ fontSize: 15, fontFamily: fonts.mono, color: colors.white }}>{round(f.cal * servings)}</Text>
            <Text style={{ fontSize: 10.5, fontFamily: fonts.bold, color: colors.mutedHi }}>cal</Text>
          </View>
        </View>
        <Text style={{ fontSize: 12.5, fontFamily: fonts.regular, color: over > 2 ? '#ef4444' : colors.mutedHi }}>
          {m.l} after this: {round(after)} / {round(target[macro])} g
          {over > 2 ? ` · ${round(over)} g over` : over >= -2 ? ' · fills it' : ` · ${round(-over)} g to go`}
        </Text>
        <PrimaryButton label={`Add to ${mealLabel.toLowerCase()}`} onPress={() => onAdd(f, servings)} disabled={!(servings > 0)} />
      </Shell>
    );
  }

  // ── Browse step ──
  return (
    <Shell onClose={onClose}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {MACROS.map((x) => {
          const on = x.k === macro;
          return (
            <Pressable
              key={x.k}
              onPress={() => {
                haptic('light');
                setMacro(x.k);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={{ flex: 1, height: 42, borderRadius: 11, backgroundColor: on ? colors.em : colors.card, borderWidth: 1, borderColor: on ? colors.em : '#23232b', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: x.color }} />
              <Text style={{ fontSize: 13, fontFamily: fonts.bold, fontWeight: '700', color: on ? onAccent : colors.white }}>{x.l}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: 12, borderRadius: 11, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border }}>
        <Icon name="search" size={15} color={colors.muted} strokeWidth={2.2} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={`Search ${m.l.toLowerCase()}`}
          placeholderTextColor={colors.muted}
          style={{ flex: 1, color: colors.white, fontFamily: fonts.regular, fontSize: 14 }}
        />
      </View>

      {!q && fills.length > 0 && (
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 12, fontFamily: fonts.bold, color: colors.mutedHi }}>Fills the {round(gap)} g, sized for you</Text>
          {fills.map((x) => (
            <FoodRow
              key={x.f.id}
              food={x.f}
              sub={`${amountLabel(x.f, x.servings)} · ${round(x.f.cal * x.servings)} cal · ${round(x.got)} g ${m.l.toLowerCase()}`}
              tag="Fills it"
              onPress={() => setPicked({ food: x.f, portions: x.portions })}
            />
          ))}
        </View>
      )}

      {!q && (
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {([
            ['recent', 'Recent'],
            ['favs', 'Favorites'],
            ['all', `All ${m.l.toLowerCase()}`],
          ] as const).map(([id, l]) => {
            const on = tab === id;
            return (
              <Pressable
                key={id}
                onPress={() => setTab(id)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={{ height: 34, paddingHorizontal: 12, borderRadius: 9, backgroundColor: on ? colors.white : colors.card, borderWidth: 1, borderColor: on ? colors.white : '#23232b', justifyContent: 'center' }}
              >
                <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, fontWeight: '700', color: on ? '#070709' : colors.white }}>{l}</Text>
              </Pressable>
            );
          })}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 34, paddingHorizontal: 10, borderRadius: 9, borderWidth: 1, borderColor: colors.border, opacity: 0.6 }}>
            <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, color: colors.mutedHi }}>Pantry</Text>
            <SoonTag />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 34, paddingHorizontal: 10, borderRadius: 9, borderWidth: 1, borderColor: colors.border, opacity: 0.6 }}>
            <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, color: colors.mutedHi }}>Recipes</Text>
            <SoonTag />
          </View>
        </View>
      )}

      <View style={{ gap: 6 }}>
        {list.length === 0 && (
          <Text style={{ fontSize: 12.5, fontFamily: fonts.regular, color: colors.mutedHi, paddingVertical: 8 }}>
            {tab === 'recent' && !q ? `Nothing in ${m.l.toLowerCase()} logged yet. Try All.` : 'No matches.'}
          </Text>
        )}
        {list.map((f) => (
          <FoodRow key={f.id} food={f} sub={`${amountLabel(f, portionMult(f))} · ${round(f.cal * portionMult(f))} cal`} onPress={() => setPicked({ food: f, portions: 1 })} />
        ))}
      </View>

      <Pressable
        onPress={onSearchAll}
        accessibilityRole="button"
        style={{ height: 44, borderRadius: 11, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderHi, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
      >
        <Icon name="camera" size={15} color={colors.mutedHi} strokeWidth={2} />
        <Text style={{ fontSize: 13, fontFamily: fonts.bold, fontWeight: '700', color: colors.mutedHi }}>Search every food or scan a barcode</Text>
      </Pressable>
    </Shell>
  );
}

function FoodRow({ food, sub, tag, onPress }: { food: Food; sub: string; tag?: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 11, backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b' }}
    >
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ fontSize: 13.5, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }} numberOfLines={1}>{food.name}</Text>
        <Text style={{ fontSize: 11, fontFamily: fonts.mono, color: colors.mutedHi }} numberOfLines={1}>{sub}</Text>
      </View>
      {tag ? (
        <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 7, backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine }}>
          <Text style={{ fontSize: 10.5, fontFamily: fonts.bold, color: colors.em }}>{tag}</Text>
        </View>
      ) : (
        <Icon name="plus" size={15} color={colors.mutedHi} strokeWidth={2.2} />
      )}
    </Pressable>
  );
}

function Shell({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  const { colors } = useTheme();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" feel="none" />
          <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: colors.border, maxHeight: '88%' }}>
            <ScrollView contentContainerStyle={{ paddingTop: 14, paddingHorizontal: 18, paddingBottom: 34, gap: 12 }} keyboardShouldPersistTaps="handled">
              <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center' }} />
              {children}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
