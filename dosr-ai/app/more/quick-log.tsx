// Nutrition v2 — Quick log (canvas "Quick log"): type what you ate, check what
// we matched, log it to a meal. Matching runs on the phone (lib/quickParse.ts);
// voice and photo are AI and come in Part 5.
import React, { useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { Card, Header } from '../../components/water/parts';
import { PrimaryButton, SoonTag, round, useOnAccent } from '../../components/nutrition/ui';
import { FoodSheet } from '../../components/nutrition/FoodSheet';
import { amountLabel, stepOf } from '../../components/nutrition/amount';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useWinFeedback } from '../../components/winFeedback';
import { useAppData } from '../../lib/AppDataContext';
import { parseQuickLog, type Parsed } from '../../lib/quickParse';
import { MACROS, ZERO, addTotals, dominantMacro, totalsOf, useNutrition } from '../../lib/nutritionPlan';

export default function QuickLogScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const onAccent = useOnAccent();
  const win = useWinFeedback();
  const params = useLocalSearchParams<{ date?: string }>();
  const n = useNutrition(params.date || undefined);
  const { nutritionCustomFoods } = useAppData();
  const [text, setText] = useState('');
  const [meal, setMeal] = useState(() => (n.meals.find((m) => m.status === 'now') ?? n.meals.find((m) => m.status !== 'done') ?? n.meals[0])?.id);
  // Edits on top of the parse, keyed by the chunk's position.
  const [edits, setEdits] = useState<Record<number, Partial<Parsed> | null>>({});
  const [swap, setSwap] = useState<number | null>(null);

  const parsed = useMemo(() => parseQuickLog(text, nutritionCustomFoods), [text, nutritionCustomFoods]);
  const items = parsed
    .map((p, i) => (edits[i] === null ? null : { ...p, ...(edits[i] ?? {}), i }))
    .filter((x): x is Parsed & { i: number } => !!x);
  const matched = items.filter((x) => x.food && x.servings > 0);
  const target = n.meals.find((m) => m.id === meal);
  const after = matched.reduce((s, x) => addTotals(s, totalsOf(x.food!, x.servings)), target?.eaten ?? ZERO);

  const logAll = () => {
    if (!meal) return;
    for (const x of matched) n.addFood(x.food!, meal, x.servings);
    win.small({ title: `${matched.length} logged`, icon: 'flame' });
    router.back();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Header title="Quick log" sub="Type it. We sort it out." onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 150, gap: 12 }} keyboardShouldPersistTaps="handled">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {n.meals.map((m) => {
            const on = m.id === meal;
            return (
              <Pressable
                key={m.id}
                onPress={() => setMeal(m.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={{ height: 36, paddingHorizontal: 12, borderRadius: 10, backgroundColor: on ? colors.em : colors.card, borderWidth: 1, borderColor: on ? colors.em : '#23232b', justifyContent: 'center' }}
              >
                <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, fontWeight: '700', color: on ? onAccent : m.status === 'done' ? colors.muted : colors.white }}>
                  {m.label}
                  {m.status === 'done' ? ' ✓' : m.status === 'now' ? ' · now' : ''}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <TextInput
          value={text}
          onChangeText={(v) => {
            setText(v);
            setEdits({});
          }}
          multiline
          autoFocus
          placeholder="two scoops of rice, a banana and a scoop of whey"
          placeholderTextColor={colors.muted}
          style={{ minHeight: 96, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: text ? colors.em : colors.border, padding: 14, color: colors.white, fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, textAlignVertical: 'top' }}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10 }}>
          {(['Say it', 'Snap it'] as const).map((l) => (
            <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.border, opacity: 0.6 }}>
              <Icon name={l === 'Say it' ? 'msg' : 'camera'} size={14} color={colors.mutedHi} strokeWidth={2} />
              <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, color: colors.mutedHi }}>{l}</Text>
              <SoonTag text="AI · Part 5" />
            </View>
          ))}
        </View>

        {items.length > 0 && (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 12, fontFamily: fonts.bold, color: colors.mutedHi }}>We heard · tap anything to fix</Text>
              <Text style={{ fontSize: 12, fontFamily: fonts.mono, color: colors.mutedHi }}>{items.length} items</Text>
            </View>
            {items.map((x) => (
              <View key={x.i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: x.food ? colors.border : colors.borderHi }}>
                <Pressable onPress={() => setSwap(x.i)} accessibilityRole="button" accessibilityLabel={x.food ? `Change ${x.food.name}` : `Pick a food for ${x.text}`} style={{ flex: 1, gap: 2 }}>
                  {x.food ? (
                    <>
                      <Text style={{ fontSize: 14, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }} numberOfLines={1}>{x.food.name}</Text>
                      <Text style={{ fontSize: 11.5, fontFamily: fonts.mono, color: colors.mutedHi }} numberOfLines={1}>
                        {amountLabel(x.food, x.servings)} · {round(x.food.cal * x.servings)} cal
                        {x.guessedSize ? ' · size guessed' : ''}
                      </Text>
                    </>
                  ) : (
                    <>
                      <Text style={{ fontSize: 14, fontFamily: fonts.bold, color: colors.text }}>&ldquo;{x.text}&rdquo;</Text>
                      <Text style={{ fontSize: 11.5, fontFamily: fonts.regular, color: colors.em }}>No match. Tap to pick it.</Text>
                    </>
                  )}
                </Pressable>
                {x.food &&
                  (['−', '+'] as const).map((s) => (
                    <Pressable
                      key={s}
                      onPress={() => {
                        haptic('light');
                        const step = stepOf(x.food!);
                        setEdits((e) => ({ ...e, [x.i]: { ...(e[x.i] ?? {}), servings: Math.max(step, x.servings + (s === '+' ? step : -step)), guessedSize: false } }));
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={s === '+' ? 'More' : 'Less'}
                      style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Text style={{ fontSize: 15, fontFamily: fonts.bold, color: colors.white }}>{s}</Text>
                    </Pressable>
                  ))}
                <Pressable onPress={() => setEdits((e) => ({ ...e, [x.i]: null }))} hitSlop={8} accessibilityRole="button" accessibilityLabel="Remove">
                  <Icon name="x" size={14} color={colors.muted} strokeWidth={2.2} />
                </Pressable>
              </View>
            ))}

            {target && matched.length > 0 && (
              <Card style={{ gap: 8 }}>
                <Text style={{ fontSize: 13, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>{target.label} after this</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1.1 }}>
                    <Text style={{ fontSize: 15, fontFamily: fonts.mono, color: colors.white }}>
                      {round(after.cal)}
                      <Text style={{ fontSize: 11, color: colors.mutedHi }}> / {round(target.target.cal)}</Text>
                    </Text>
                    <Text style={{ fontSize: 10.5, fontFamily: fonts.bold, color: colors.mutedHi }}>calories</Text>
                  </View>
                  {MACROS.map((m) => (
                    <View key={m.k} style={{ flex: 1 }}>
                      <Text style={{ fontSize: 15, fontFamily: fonts.mono, color: m.color }}>
                        {round(after[m.k])}
                        <Text style={{ fontSize: 11, color: colors.mutedHi }}> / {round(target.target[m.k])}</Text>
                      </Text>
                      <Text style={{ fontSize: 10.5, fontFamily: fonts.bold, color: colors.mutedHi }}>{m.l.toLowerCase()}</Text>
                    </View>
                  ))}
                </View>
              </Card>
            )}
          </>
        )}
      </ScrollView>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 34, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border }}>
        <PrimaryButton label={matched.length ? `Log ${matched.length} item${matched.length === 1 ? '' : 's'}` : 'Type what you ate'} onPress={logAll} disabled={!matched.length} />
      </View>
      {swap !== null && (
        <FoodSheet
          mealLabel={target?.label ?? 'Meal'}
          macro={items.find((x) => x.i === swap)?.food ? dominantMacro(items.find((x) => x.i === swap)!.food!) : 'p'}
          target={target?.target ?? ZERO}
          eaten={target?.eaten ?? ZERO}
          recent={n.recentFoods}
          favorites={n.favorites}
          addLabel="Use this"
          onClose={() => setSwap(null)}
          onAdd={(food, servings) => {
            setEdits((e) => ({ ...e, [swap]: { food, servings, guessedSize: false } }));
            setSwap(null);
          }}
        />
      )}
    </SafeAreaView>
  );
}
