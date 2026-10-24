// Nutrition v2 Part 5 — Fill the rest of today (canvas "AI fill · ask" +
// "proposal", one screen). The AI picks foods for the meals still open, from the
// user's own foods, pantry and recipes; lib/nutritionAi.ts sizes every portion
// to what each meal has left. Review, then add a meal or all of them. Pro.
import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Card, Header } from '../../components/water/parts';
import { PrimaryButton, SecondaryButton, round } from '../../components/nutrition/ui';
import { amountLabel } from '../../components/nutrition/amount';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useWinFeedback } from '../../components/winFeedback';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { MACROS, timeLabel, useNutrition, type Totals } from '../../lib/nutritionPlan';
import { useKitchen } from '../../lib/kitchen';
import { AI_FAIL_TEXT, fillToday, logSized, sizedLabel, sumSized, type Sized } from '../../lib/nutritionAi';

export default function FillScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const win = useWinFeedback();
  const { isPaid, entitlementsKnown, presentPaywall } = useRevenueCat();
  const n = useNutrition();
  const kitchen = useKitchen();
  const [state, setState] = useState<'idle' | 'busy' | { error: string; paywall?: boolean }>('idle');
  const [proposal, setProposal] = useState<Record<string, Sized[]> | null>(null);

  const open = n.meals.filter((m) => m.status !== 'done' && m.target.cal - m.eaten.cal > 80);
  const leftCal = Math.max(0, n.targets.cal - n.eaten.cal);
  const locked = entitlementsKnown && !isPaid;

  const run = async () => {
    if (!isPaid) return presentPaywall();
    setState('busy');
    const r = await fillToday(n.meals, { recent: n.recentFoods, favorites: n.favorites, kitchen, find: kitchen.find });
    if (!r.ok) return setState({ error: AI_FAIL_TEXT[r.reason], paywall: r.reason === 'pro_required' });
    if (!Object.keys(r.data).length) return setState({ error: 'Nothing came back that fits. Try again.' });
    haptic('success');
    setProposal(r.data);
    setState('idle');
  };

  const addMeal = (mealId: string) => {
    const xs = proposal?.[mealId];
    if (!xs) return;
    logSized(xs, mealId, n.addFood, kitchen.find);
    setProposal((p) => {
      if (!p) return p;
      const next = { ...p };
      delete next[mealId];
      return next;
    });
    win.small({ title: `Added to ${n.meals.find((m) => m.id === mealId)?.label.toLowerCase() ?? 'your meal'}`, icon: 'flame' });
  };
  const addAll = () => {
    if (!proposal) return;
    for (const id of Object.keys(proposal)) logSized(proposal[id], id, n.addFood, kitchen.find);
    win.small({ title: 'Today is planned', icon: 'check' });
    router.back();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Header title="Fill the rest" sub={`${round(leftCal).toLocaleString()} cal left · ${open.length} meal${open.length === 1 ? '' : 's'} open`} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 160, gap: 12 }}>
        {!proposal && (
          <Card style={{ gap: 8 }}>
            <Text style={{ fontSize: 15, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>
              {open.length ? 'Plates for the rest of today' : 'Every meal is covered'}
            </Text>
            <Text style={{ fontSize: 12.5, lineHeight: 18, fontFamily: fonts.regular, color: colors.mutedHi }}>
              {open.length
                ? 'Picked from foods you eat, your pantry and your recipes, then sized so each meal lands on what it has left. You check them before anything is logged.'
                : 'Nothing left to fill today.'}
            </Text>
            {locked && <Text style={{ fontSize: 12, fontFamily: fonts.bold, color: colors.em }}>Pro</Text>}
          </Card>
        )}

        {proposal &&
          n.meals
            .filter((m) => proposal[m.id])
            .map((m) => {
              const xs = proposal[m.id];
              const got = sumSized(xs);
              const need: Totals = { cal: m.target.cal - m.eaten.cal, p: m.target.p - m.eaten.p, c: m.target.c - m.eaten.c, f: m.target.f - m.eaten.f };
              return (
                <Card key={m.id} style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <Text style={{ fontSize: 16, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>{m.label}</Text>
                    <Text style={{ fontSize: 12, fontFamily: fonts.mono, color: colors.mutedHi }}>{timeLabel(m.time)}</Text>
                  </View>
                  {xs.map((x, i) => (
                    <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                      <Text style={{ flex: 1, fontSize: 13.5, fontFamily: fonts.bold, color: colors.text }} numberOfLines={1}>{sizedLabel(x)}</Text>
                      <Text style={{ fontSize: 12, fontFamily: fonts.mono, color: colors.mutedHi }}>
                        {x.food ? amountLabel(x.food, x.servings, true) : `${x.servings} serving`} · {round(x.t.cal)}
                      </Text>
                    </View>
                  ))}
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Text style={{ fontSize: 12, fontFamily: fonts.mono, color: colors.white }}>
                      {round(got.cal)}<Text style={{ color: colors.muted }}>/{round(need.cal)} cal</Text>
                    </Text>
                    {MACROS.map((x) => (
                      <Text key={x.k} style={{ fontSize: 12, fontFamily: fonts.mono, color: x.color }}>
                        {' '}{x.letter} {round(got[x.k])}<Text style={{ color: colors.muted }}>/{round(need[x.k])}</Text>
                      </Text>
                    ))}
                  </View>
                  <SecondaryButton label={`Add to ${m.label.toLowerCase()}`} onPress={() => addMeal(m.id)} style={{ height: 42 }} />
                </Card>
              );
            })}

        {typeof state === 'object' && (
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.text }}>{state.error}</Text>
            {state.paywall && <PrimaryButton label="See Pro" onPress={() => presentPaywall()} />}
          </View>
        )}
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 34, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border, gap: 8 }}>
        {state === 'busy' ? (
          <View style={{ height: 50, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10 }}>
            <ActivityIndicator color={colors.em} />
            <Text style={{ fontSize: 13.5, fontFamily: fonts.bold, color: colors.mutedHi }}>Building your plates…</Text>
          </View>
        ) : proposal && Object.keys(proposal).length ? (
          <>
            <PrimaryButton label="Add them all" onPress={addAll} />
            <SecondaryButton label="Try another" onPress={run} />
          </>
        ) : (
          <PrimaryButton label={locked ? 'Unlock with Pro' : proposal ? 'Fill again' : 'Fill the rest of today'} onPress={run} disabled={!open.length} />
        )}
      </View>
    </SafeAreaView>
  );
}
