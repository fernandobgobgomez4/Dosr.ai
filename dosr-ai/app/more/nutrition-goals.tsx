// Nutrition v2 — Goals (canvas "Goals (adjust)"): the phase, the pace it sets,
// macros, and the day's meals with their times and sizes. Saving writes the day
// targets into the synced goals too (lib/nutritionPlan.ts → savePlan).
import React, { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { Toggle } from '../../components/Toggle';
import { TimePickerField } from '../../components/TimePickerField';
import { DatePickerField } from '../../components/DatePickerField';
import { DemographicsSheet } from '../../components/DemographicsSheet';
import { Card, Header, Kicker, Segment, Stepper } from '../../components/water/parts';
import { PrimaryButton, SecondaryButton, round, useOnAccent } from '../../components/nutrition/ui';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useAppData } from '../../lib/AppDataContext';
import { localDateStr } from '../../lib/dates';
import {
  MACROS,
  MEAL_TEMPLATES,
  PHASES,
  dayTargets,
  mealTargets,
  useNutrition,
  type MacroPreset,
  type NutritionPlan,
} from '../../lib/nutritionPlan';

const LB = 2.20462;
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DEFAULT_TRAINING = { days: [1, 2, 4, 5], time: '17:00' };

export default function NutritionGoalsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const onAccent = useOnAccent();
  const n = useNutrition();
  const { nutritionGoals, setDemographics, unitSystem } = useAppData();
  const metric = unitSystem === 'metric';
  const [draft, setDraft] = useState<NutritionPlan>(() => ({ ...n.plan, startDate: n.plan.startDate || localDateStr() }));
  const [own, setOwn] = useState({ cal: nutritionGoals.cal, p: nutritionGoals.p, c: nutritionGoals.c, f: nutritionGoals.f });
  const [stats, setStats] = useState(false);
  const [goalText, setGoalText] = useState(
    draft.goalWeightKg ? String(round(metric ? draft.goalWeightKg : draft.goalWeightKg * LB)) : '',
  );

  const hasBody = !!n.demographics?.weightKg && !!n.demographics?.heightCm && !!n.demographics?.age && !!n.demographics?.gender;
  const t = dayTargets(draft, n.demographics, { ...nutritionGoals, ...own });
  const perMeal = mealTargets(draft.meals, t);
  const set = (fn: (p: NutritionPlan) => NutritionPlan) => setDraft((d) => fn(d));
  const weeks = draft.startDate ? Math.max(1, Math.ceil((Date.now() - new Date(draft.startDate + 'T12:00:00').getTime()) / (7 * 86_400_000))) : 1;
  const unit = metric ? 'kg' : 'lb';
  const nowW = n.demographics?.weightKg ? round(metric ? n.demographics.weightKg : n.demographics.weightKg * LB) : null;

  const save = () => {
    n.savePlan(draft, draft.mode === 'own' ? own : undefined);
    router.back();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <Header title="Goals" sub="phase · pace · macros · meals" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 150, gap: 12 }} keyboardShouldPersistTaps="handled">
        {/* How targets are set */}
        <Segment
          options={[
            { id: 'body', label: 'Plan it for me' },
            { id: 'own', label: 'My own numbers' },
          ]}
          value={draft.mode}
          color={colors.em}
          onChange={(v) => set((d) => ({ ...d, mode: v }))}
        />

        {draft.mode === 'body' && !hasBody && (
          <Card>
            <Text style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.text }}>Planning needs your height, weight, age and sex.</Text>
            <SecondaryButton label="Add my stats" onPress={() => setStats(true)} />
          </Card>
        )}

        {draft.mode === 'body' && (
          <>
            {/* Phase */}
            <Kicker text="Phase" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {PHASES.map((p) => {
                const on = draft.phase === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      haptic('light');
                      set((d) => ({ ...d, phase: p.id }));
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={{ height: 38, paddingHorizontal: 14, borderRadius: 10, backgroundColor: on ? colors.em : colors.card, borderWidth: 1, borderColor: on ? colors.em : '#23232b', justifyContent: 'center' }}
                  >
                    <Text style={{ fontSize: 13, fontFamily: fonts.bold, fontWeight: '700', color: on ? onAccent : colors.white }}>{p.l}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={{ fontSize: 11.5, fontFamily: fonts.regular, color: colors.mutedHi }}>
              {PHASES.find((p) => p.id === draft.phase)?.sub} · started {new Date(draft.startDate + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · week {weeks}
            </Text>

            {/* Maintenance + pace */}
            {t.maintenance && (
              <Card>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View>
                    <Kicker text="Maintenance estimate" />
                    <Text style={{ fontSize: 22, fontFamily: fonts.mono, color: colors.white, marginTop: 4 }}>{t.maintenance.toLocaleString()} cal/day</Text>
                  </View>
                  <SecondaryButton label="My stats" onPress={() => setStats(true)} style={{ height: 38 }} />
                </View>
                <View style={{ height: 1, backgroundColor: colors.border }} />
                <Kicker text="Your pace" />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {[
                    [t.cal.toLocaleString(), 'cal target'],
                    [`${t.delta > 0 ? '+' : ''}${round(t.delta)}`, 'vs maintenance'],
                    [`${t.lbPerWeek > 0 ? '+' : ''}${(metric ? t.lbPerWeek / LB : t.lbPerWeek).toFixed(1)}`, `${unit} / week`],
                  ].map(([v, l]) => (
                    <View key={l} style={{ flex: 1, padding: 10, borderRadius: 10, backgroundColor: colors.surface }}>
                      <Text style={{ fontSize: 17, fontFamily: fonts.mono, color: colors.white }}>{v}</Text>
                      <Text style={{ fontSize: 10.5, fontFamily: fonts.bold, color: colors.mutedHi }}>{l}</Text>
                    </View>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, color: colors.mutedHi }}>Goal weight</Text>
                  <TextInput
                    value={goalText}
                    onChangeText={(v) => {
                      setGoalText(v);
                      const num = parseFloat(v);
                      set((d) => ({ ...d, goalWeightKg: num > 0 ? (metric ? num : num / LB) : null }));
                    }}
                    placeholder={nowW ? String(nowW) : unit}
                    placeholderTextColor={colors.muted}
                    keyboardType="decimal-pad"
                    style={{ width: 80, height: 40, borderRadius: 10, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, color: colors.white, fontFamily: fonts.mono, fontSize: 15, paddingHorizontal: 10 }}
                  />
                  <Text style={{ fontSize: 12.5, fontFamily: fonts.mono, color: colors.mutedHi }}>{unit}</Text>
                </View>
                {draft.goalWeightKg ? (
                  <View style={{ gap: 6 }}>
                    <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, color: colors.mutedHi }}>By when (optional)</Text>
                    <DatePickerField
                      value={draft.targetDate ?? ''}
                      maxDate="2030-12-31"
                      placeholder="No date: the phase sets the pace"
                      onChange={(d: string) => set((x) => ({ ...x, targetDate: d || null }))}
                      onClear={() => set((x) => ({ ...x, targetDate: null }))}
                    />
                  </View>
                ) : null}
                <Text style={{ fontSize: 12, lineHeight: 17, fontFamily: fonts.regular, color: colors.mutedHi }}>
                  {t.projected
                    ? `At this pace you reach ${goalText} ${unit} around ${new Date(t.projected + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}. Change the goal or the date and the plan recalculates; the numbers aren't dialed by hand.`
                    : 'Set a goal weight to see when you get there. The numbers are worked out from your phase, not dialed by hand.'}
                </Text>
              </Card>
            )}

            {/* Macro preset */}
            <Kicker text="Macros" />
            <Segment
              options={[
                { id: 'high', label: 'High protein' },
                { id: 'balanced', label: 'Balanced' },
              ]}
              value={draft.preset === 'custom' ? 'high' : (draft.preset as Exclude<MacroPreset, 'custom'>)}
              color={colors.em}
              onChange={(v) => set((d) => ({ ...d, preset: v }))}
            />
          </>
        )}

        {/* The numbers (editable when they're your own) */}
        <Card style={{ gap: 8 }}>
          {draft.mode === 'own' && (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 13.5, fontFamily: fonts.bold, color: colors.white }}>Calories</Text>
              <Stepper value={`${own.cal}`} onMinus={() => setOwn((o) => ({ ...o, cal: Math.max(1000, o.cal - 50) }))} onPlus={() => setOwn((o) => ({ ...o, cal: o.cal + 50 }))} />
            </View>
          )}
          {MACROS.map((m) => {
            const g = draft.mode === 'own' ? own[m.k] : t[m.k];
            const pct = t.cal > 0 ? round(((g * m.kcal) / t.cal) * 100) : 0;
            return (
              <View key={m.k} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: m.color }} />
                  <Text style={{ fontSize: 13.5, fontFamily: fonts.bold, color: colors.white }}>{m.l}</Text>
                  <Text style={{ fontSize: 11.5, fontFamily: fonts.mono, color: colors.muted }}>{pct}%</Text>
                </View>
                {draft.mode === 'own' ? (
                  <Stepper value={`${own[m.k]} g`} onMinus={() => setOwn((o) => ({ ...o, [m.k]: Math.max(0, o[m.k] - 5) }))} onPlus={() => setOwn((o) => ({ ...o, [m.k]: o[m.k] + 5 }))} />
                ) : (
                  <Text style={{ fontSize: 14, fontFamily: fonts.mono, color: m.color }}>{g} g</Text>
                )}
              </View>
            );
          })}
          {draft.mode === 'own' && (
            <Text style={{ fontSize: 11.5, fontFamily: fonts.regular, color: colors.muted }}>
              Macros add up to {own.p * 4 + own.c * 4 + own.f * 9} cal.
            </Text>
          )}
        </Card>

        {/* Training: pre/post-workout meals follow it (lib/nutritionPlan.ts mealsForDay) */}
        <Kicker text="Training" />
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13.5, fontFamily: fonts.bold, color: colors.white }}>I train on set days</Text>
              <Text style={{ fontSize: 11.5, fontFamily: fonts.regular, color: colors.mutedHi }}>
                Pre-workout moves to 1 h before, post-workout to 30 min after. Rest days skip both.
              </Text>
            </View>
            <Toggle on={!!draft.training} onToggle={() => set((d) => ({ ...d, training: d.training ? undefined : DEFAULT_TRAINING }))} />
          </View>
          {draft.training && (
            <>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {WEEKDAYS.map((l, day) => {
                  const on = draft.training!.days.includes(day);
                  return (
                    <Pressable
                      key={day}
                      onPress={() => {
                        haptic('light');
                        set((d) => {
                          const days = d.training!.days;
                          return { ...d, training: { ...d.training!, days: on ? days.filter((x) => x !== day) : [...days, day].sort() } };
                        });
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={new Date(2026, 0, 4 + day).toLocaleDateString(undefined, { weekday: 'long' })}
                      style={{ flex: 1, height: 38, borderRadius: 10, backgroundColor: on ? colors.em : colors.surface, borderWidth: 1, borderColor: on ? colors.em : colors.border, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Text style={{ fontSize: 13, fontFamily: fonts.bold, fontWeight: '700', color: on ? onAccent : colors.mutedHi }}>{l}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, color: colors.mutedHi }}>Usually at</Text>
                <View style={{ flex: 1 }}>
                  <TimePickerField value={draft.training.time} onChange={(v) => set((d) => ({ ...d, training: { ...d.training!, time: v } }))} />
                </View>
              </View>
              <Text style={{ fontSize: 11, fontFamily: fonts.regular, color: colors.muted }}>
                Log a lift on an off day and that day counts as training too.
              </Text>
            </>
          )}
        </Card>

        {/* Meals */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 4 }}>
          <Kicker text="Meal split" />
          <Text style={{ fontSize: 11, fontFamily: fonts.regular, color: colors.muted }}>sizes each plate</Text>
        </View>
        {draft.meals.map((m, i) => (
          <Card key={m.id} style={{ gap: 10, padding: 12, opacity: m.on ? 1 : 0.6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TextInput
                value={m.label}
                onChangeText={(v) => set((d) => ({ ...d, meals: d.meals.map((x) => (x.id === m.id ? { ...x, label: v } : x)) }))}
                accessibilityLabel="Meal name"
                style={{ flex: 1, fontSize: 15, fontFamily: fonts.bold, color: colors.white, padding: 0 }}
              />
              <Text style={{ fontSize: 12.5, fontFamily: fonts.mono, color: colors.em }}>{m.on ? `${perMeal[m.id]?.cal ?? 0} cal` : 'off'}</Text>
              <Toggle on={m.on} onToggle={() => set((d) => ({ ...d, meals: d.meals.map((x) => (x.id === m.id ? { ...x, on: !x.on } : x)) }))} />
            </View>
            {m.on && (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  {draft.training && (m.kind === 'pre' || m.kind === 'post') ? (
                    <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, color: colors.mutedHi }}>
                      {m.kind === 'pre' ? '1 h before training' : '30 min after training'}
                    </Text>
                  ) : (
                    <TimePickerField value={m.time} onChange={(v) => set((d) => ({ ...d, meals: d.meals.map((x) => (x.id === m.id ? { ...x, time: v } : x)) }))} />
                  )}
                </View>
                <Stepper
                  value={'●'.repeat(m.share)}
                  onMinus={() => set((d) => ({ ...d, meals: d.meals.map((x) => (x.id === m.id ? { ...x, share: Math.max(1, x.share - 1) } : x)) }))}
                  onPlus={() => set((d) => ({ ...d, meals: d.meals.map((x) => (x.id === m.id ? { ...x, share: Math.min(5, x.share + 1) } : x)) }))}
                />
              </View>
            )}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 11, fontFamily: fonts.regular, color: colors.muted }}>
                {m.kind === 'pre' ? 'Carb-heavy, before training' : m.kind === 'post' ? 'Protein-heavy, after training' : m.kind === 'snack' ? 'Small' : 'Regular'}
              </Text>
              <View style={{ flexDirection: 'row', gap: 14 }}>
                {i > 0 && (
                  <Pressable onPress={() => set((d) => { const ms = [...d.meals]; [ms[i - 1], ms[i]] = [ms[i], ms[i - 1]]; return { ...d, meals: ms }; })} hitSlop={8} accessibilityLabel="Move up">
                    <Text style={{ fontSize: 11.5, fontFamily: fonts.bold, color: colors.mutedHi }}>Move up</Text>
                  </Pressable>
                )}
                {!['breakfast', 'lunch', 'dinner', 'snack'].includes(m.id) && (
                  <Pressable onPress={() => set((d) => ({ ...d, meals: d.meals.filter((x) => x.id !== m.id) }))} hitSlop={8} accessibilityLabel={`Remove ${m.label}`}>
                    <Text style={{ fontSize: 11.5, fontFamily: fonts.bold, color: colors.mutedHi }}>Remove</Text>
                  </Pressable>
                )}
              </View>
            </View>
          </Card>
        ))}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {MEAL_TEMPLATES.map((tpl) => (
            <Pressable
              key={tpl.label}
              onPress={() => {
                haptic('light');
                set((d) => ({ ...d, meals: [...d.meals, { ...tpl, id: `m${Date.now()}`, on: true }] }));
              }}
              accessibilityRole="button"
              style={{ height: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderHi, flexDirection: 'row', alignItems: 'center', gap: 5 }}
            >
              <Icon name="plus" size={12} color={colors.mutedHi} strokeWidth={2.4} />
              <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, color: colors.mutedHi }}>{tpl.label}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={{ fontSize: 11.5, fontFamily: fonts.regular, color: colors.muted }}>
          Turning a meal off moves its calories into the others. Dots = how big a share of the day it gets.
        </Text>
      </ScrollView>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 34, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border }}>
        <PrimaryButton label="Save goals" onPress={save} />
      </View>
      {stats && (
        <DemographicsSheet
          initial={n.demographics}
          onClose={() => setStats(false)}
          onSave={(demo) => {
            setDemographics(demo);
            setStats(false);
          }}
        />
      )}
    </SafeAreaView>
  );
}
