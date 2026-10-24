// Nutrition v2 Part 5 — Plan the week (canvas "Plan week · ask" + "proposal",
// one screen). Pick the days, a style, any notes; the AI picks foods and recipes
// per meal from the user's own list, lib/nutritionAi.ts sizes every portion to
// that day's meal targets (training days included). Redo any day, then approve:
// the plan drives Today's "Up next" and its missing foods go on the grocery list.
// Pro.
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Card, Header, Kicker, Segment } from '../../components/water/parts';
import { Toggle } from '../../components/Toggle';
import { PrimaryButton, SecondaryButton, round, useOnAccent } from '../../components/nutrition/ui';
import { amountLabel } from '../../components/nutrition/amount';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useWinFeedback } from '../../components/winFeedback';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { localDateStr, shiftDays } from '../../lib/dates';
import { mealTargets, mealsForDay, timeLabel, useNutrition } from '../../lib/nutritionPlan';
import { useKitchen, type Planned } from '../../lib/kitchen';
import { AI_FAIL_TEXT, planDays, sizedLabel, sumSized, toPlanned, type Sized, type WeekDay } from '../../lib/nutritionAi';

type Style = 'variety' | 'meal prep' | 'quick';
const dayName = (d: string, long = false) => new Date(d + 'T12:00:00').toLocaleDateString(undefined, long ? { weekday: 'long', month: 'short', day: 'numeric' } : { weekday: 'short' });

export default function PlanWeekScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const onAccent = useOnAccent();
  const win = useWinFeedback();
  const { isPaid, entitlementsKnown, presentPaywall } = useRevenueCat();
  const n = useNutrition();
  const kitchen = useKitchen();
  const today = localDateStr();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const dates = useMemo(() => Array.from({ length: 7 }, (_, i) => shiftDays(i)), [today]);
  const [picked, setPicked] = useState<string[]>(() => dates.slice(1, 4));
  const [style, setStyle] = useState<Style>('variety');
  const [notes, setNotes] = useState('');
  const [toGrocery, setToGrocery] = useState(true);
  const [busy, setBusy] = useState<string | null>(null); // 'all' or a date being redone
  const [error, setError] = useState<{ text: string; paywall?: boolean } | null>(null);
  const [proposal, setProposal] = useState<Record<string, Record<string, Sized[]>> | null>(null);
  const locked = entitlementsKnown && !isPaid;

  // Each day's meals and targets, the same way Today works them out.
  const weekDay = (date: string): WeekDay => {
    const meals = mealsForDay(n.plan, date, false).filter((m) => m.on);
    const per = mealTargets(meals, n.targets);
    return { date, meals: meals.map((m) => ({ id: m.id, label: m.label, time: m.time, target: per[m.id] })) };
  };
  const ctx = { recent: n.recentFoods, favorites: n.favorites, kitchen, find: kitchen.find };

  const run = async (only?: string) => {
    if (!isPaid) return presentPaywall();
    const days = (only ? [only] : [...picked].sort()).map(weekDay);
    if (!days.length) return;
    setBusy(only ?? 'all');
    setError(null);
    const r = await planDays(days, style, notes, ctx);
    setBusy(null);
    if (!r.ok) return setError({ text: AI_FAIL_TEXT[r.reason], paywall: r.reason === 'pro_required' });
    if (!Object.keys(r.data).length) return setError({ text: 'Nothing came back that fits. Try again.' });
    haptic('success');
    setProposal((p) => ({ ...(only ? p ?? {} : {}), ...r.data }));
  };

  const approve = () => {
    if (!proposal) return;
    const plan: Planned = {};
    for (const [d, meals] of Object.entries(proposal)) {
      plan[d] = {};
      for (const [mid, xs] of Object.entries(meals)) plan[d][mid] = toPlanned(xs);
    }
    kitchen.savePlanned(plan);
    const added = toGrocery ? kitchen.addPlannedToGrocery(plan) : 0;
    win.small({ title: `${Object.keys(plan).length} days planned${added ? ` · ${added} on your list` : ''}`, icon: 'check' });
    router.back();
  };

  // Already-approved days ahead, for the empty state.
  const ahead = Object.keys(kitchen.planned).filter((d) => d >= today && Object.keys(kitchen.planned[d] ?? {}).length).sort();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Header title="Plan the week" sub={proposal ? `${Object.keys(proposal).length} days to review` : `${round(n.targets.cal).toLocaleString()} cal a day`} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 190, gap: 12 }} keyboardShouldPersistTaps="handled">
        {!proposal && (
          <>
            <Kicker text="Which days" />
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {dates.map((d) => {
                const on = picked.includes(d);
                return (
                  <Pressable
                    key={d}
                    onPress={() => {
                      haptic('light');
                      setPicked((p) => (on ? p.filter((x) => x !== d) : [...p, d]));
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={dayName(d, true)}
                    style={{ flex: 1, height: 52, borderRadius: 11, backgroundColor: on ? colors.em : colors.card, borderWidth: 1, borderColor: on ? colors.em : '#23232b', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={{ fontSize: 11, fontFamily: fonts.bold, color: on ? onAccent : colors.mutedHi }}>{d === today ? 'Today' : dayName(d)}</Text>
                    <Text style={{ fontSize: 14, fontFamily: fonts.mono, color: on ? onAccent : colors.white }}>{Number(d.slice(8))}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Kicker text="Style" />
            <Segment
              options={[
                { id: 'variety', label: 'Variety' },
                { id: 'meal prep', label: 'Meal prep' },
                { id: 'quick', label: 'Quick' },
              ]}
              value={style}
              color={colors.em}
              onChange={setStyle}
            />
            <Kicker text="Anything to know (optional)" />
            <TextInput
              value={notes}
              onChangeText={setNotes}
              multiline
              maxLength={300}
              placeholder="Family dinner Sunday. No fish."
              placeholderTextColor={colors.muted}
              style={{ minHeight: 70, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: notes ? colors.em : colors.border, padding: 12, color: colors.white, fontFamily: fonts.regular, fontSize: 14, textAlignVertical: 'top' }}
            />
            <Card style={{ gap: 6 }}>
              <Text style={{ fontSize: 12.5, lineHeight: 18, fontFamily: fonts.regular, color: colors.mutedHi }}>
                Built from foods you eat, your pantry and your recipes, sized to each day&apos;s targets
                {n.plan.training ? ', training days included' : ''}. You review every day before it&apos;s saved.
              </Text>
              {locked && <Text style={{ fontSize: 12, fontFamily: fonts.bold, color: colors.em }}>Pro</Text>}
            </Card>
            {ahead.length > 0 && (
              <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.muted }}>
                Already planned: {ahead.map((d) => (d === today ? 'today' : dayName(d))).join(', ')}. Planning a day again replaces it.
              </Text>
            )}
          </>
        )}

        {proposal &&
          Object.keys(proposal)
            .sort()
            .map((d) => {
              const day = weekDay(d);
              const meals = proposal[d];
              const all = Object.values(meals).flat();
              const got = sumSized(all);
              return (
                <Card key={d} style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View>
                      <Text style={{ fontSize: 16, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>{d === today ? 'Today' : dayName(d, true)}</Text>
                      <Text style={{ fontSize: 11.5, fontFamily: fonts.mono, color: colors.mutedHi }}>
                        {round(got.cal).toLocaleString()} / {round(n.targets.cal).toLocaleString()} cal · P {round(got.p)}/{round(n.targets.p)}
                      </Text>
                    </View>
                    <Pressable onPress={() => run(d)} disabled={!!busy} accessibilityRole="button" accessibilityLabel={`Redo ${dayName(d, true)}`} hitSlop={6}>
                      {busy === d ? <ActivityIndicator size="small" color={colors.em} /> : <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, color: colors.em }}>Redo day</Text>}
                    </Pressable>
                  </View>
                  {day.meals.map((m) => {
                    const xs = meals[m.id] ?? [];
                    return (
                      <View key={m.id} style={{ gap: 3, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, color: colors.mutedHi }}>{m.label} · {timeLabel(m.time)}</Text>
                          <Text style={{ fontSize: 11.5, fontFamily: fonts.mono, color: colors.muted }}>{round(sumSized(xs).cal)}/{round(m.target.cal)}</Text>
                        </View>
                        {xs.length ? (
                          xs.map((x, i) => (
                            <Text key={i} style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.text }} numberOfLines={1}>
                              {sizedLabel(x)}
                              <Text style={{ fontFamily: fonts.mono, color: colors.muted }}> · {x.food ? amountLabel(x.food, x.servings, true) : `${x.servings} serving`}</Text>
                            </Text>
                          ))
                        ) : (
                          <Text style={{ fontSize: 12.5, fontFamily: fonts.regular, color: colors.muted }}>Nothing planned. You&apos;ll build this one on the day.</Text>
                        )}
                      </View>
                    );
                  })}
                </Card>
              );
            })}
        {proposal && (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <Text style={{ flex: 1, fontSize: 13, fontFamily: fonts.bold, color: colors.white }}>Put what I don&apos;t have on my grocery list</Text>
            <Toggle on={toGrocery} onToggle={() => setToGrocery((v) => !v)} />
          </View>
        )}
        {error && (
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.text }}>{error.text}</Text>
            {error.paywall && <PrimaryButton label="See Pro" onPress={() => presentPaywall()} />}
          </View>
        )}
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 34, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border, gap: 8 }}>
        {busy === 'all' ? (
          <View style={{ height: 50, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10 }}>
            <ActivityIndicator color={colors.em} />
            <Text style={{ fontSize: 13.5, fontFamily: fonts.bold, color: colors.mutedHi }}>Planning {picked.length} days…</Text>
          </View>
        ) : proposal ? (
          <>
            <PrimaryButton label={`Save ${Object.keys(proposal).length} days`} onPress={approve} />
            <SecondaryButton label="Start over" onPress={() => setProposal(null)} />
          </>
        ) : (
          <PrimaryButton label={locked ? 'Unlock with Pro' : `Plan ${picked.length} day${picked.length === 1 ? '' : 's'}`} onPress={() => run()} disabled={!picked.length} />
        )}
      </View>
    </SafeAreaView>
  );
}
