// Nutrition v2 — Goals (canvas "Goals (adjust)"), drawn as a sheet over the
// screen behind: phase, maintenance, the pace your goal and date set, macros,
// and the meal split that sizes each plate. Saving writes the day targets into
// the synced goals too (lib/nutritionPlan.ts → savePlan).
// "Custom" macros = your own numbers (plan.mode 'own'); High protein and
// Balanced work them out from your body stats and phase.
import React, { useEffect, useRef, useState } from 'react';
import {
  ScrollView,
  Text,
  View,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { Toggle } from '../../components/Toggle';
import { TimePickerField } from '../../components/TimePickerField';
import { DatePickerField } from '../../components/DatePickerField';
import { DemographicsSheet } from '../../components/DemographicsSheet';
import { A, Bar, BOLD, Btn, Chev, Chip, Chips, MacroDot, MONO, Stepper, useKit } from '../../components/nutrition/kit';
import { useNutritionOnboarded } from '../../components/nutrition/onboarding/state';
import { useAppData, useLiftSessions, usePrefs, useFoodSetup } from '../../lib/AppDataContext';
import { localDateStr } from '../../lib/dates';
import { NO_CUT_LINE, isUnderweight } from '../../lib/demographics';
import { MACROS, MEAL_TEMPLATES, PHASES, calorieFloor, dayTargets, floorLine, isTrainingDay, planDateLabel, mealTargets, isDeficit, safePhase, toMinutes, useNutrition, type NutritionPlan, type PlanMeal } from '../../lib/nutritionPlan';
import { RADIUS, fonts, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { parseNum } from '../../lib/numericField';

import { AppTextInput } from '../../components/Input';
import { LearnText } from '../../components/learn/LearnText';
const LB = 2.20462;
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DEFAULT_TRAINING = { days: [1, 2, 4, 5], time: '17:00' };
const r0 = (n: number) => Math.round(n);


// Glossary terms this screen opts in to (E12, glossary step 1 = Food).
const GOAL_TERMS = ['maintenance', 'macros'];
export default function NutritionGoalsScreen() {
  const router = useRouter();
  const [onboarded] = useNutritionOnboarded();
  const k = useKit();
  const n = useNutrition();
  const { setDemographics } = useAppData();
  const { unitSystem } = usePrefs();
  const { nutritionGoals } = useFoodSetup();
  const { liftSessions } = useLiftSessions();
  const metric = unitSystem === 'metric';
  const unit = metric ? 'kg' : 'lb';
  const [draft, setDraft] = useState<NutritionPlan>(() => ({ ...n.plan, startDate: n.plan.startDate || localDateStr() }));
  const [own, setOwnRaw] = useState({ cal: nutritionGoals.cal, p: nutritionGoals.p, c: nutritionGoals.c, f: nutritionGoals.f });
  const setOwn: typeof setOwnRaw = (v) => {
    touched.current = true;
    setOwnRaw(v);
  };
  const [stats, setStats] = useState(false);
  const [editGoal, setEditGoal] = useState(false);
  const [openMeal, setOpenMeal] = useState<string | null>(null);
  const [goalText, setGoalText] = useState(draft.goalWeightKg ? String(metric ? Math.round(draft.goalWeightKg * 10) / 10 : r0(draft.goalWeightKg * LB)) : '');
  // Saved data loads a beat after the first render: until something is edited, follow it.
  const touched = useRef(false);
  useEffect(() => {
    if (touched.current) return;
    setDraft({ ...n.plan, startDate: n.plan.startDate || localDateStr() });
    setOwnRaw({ cal: nutritionGoals.cal, p: nutritionGoals.p, c: nutritionGoals.c, f: nutritionGoals.f });
    setGoalText(n.plan.goalWeightKg ? String(metric ? Math.round(n.plan.goalWeightKg * 10) / 10 : r0(n.plan.goalWeightKg * LB)) : '');
  }, [n.plan, nutritionGoals, metric]);
  const set = (fn: (p: NutritionPlan) => NutritionPlan) => {
    touched.current = true;
    setDraft((d) => fn(d));
  };
  const setMeal = (id: string, fn: (m: PlanMeal) => PlanMeal) => set((d) => ({ ...d, meals: d.meals.map((x) => (x.id === id ? fn(x) : x)) }));

  const demo = n.demographics;
  const hasBody = !!demo?.weightKg && !!demo?.heightCm && !!demo?.age && !!demo?.gender;
  // Underweight: no cut or recomp to pick, and one already saved reads as maintain (D15).
  const low = isUnderweight(demo);
  const phase = safePhase(draft.phase, demo);
  const custom = draft.mode === 'own';
  const t = dayTargets(draft, demo, { ...nutritionGoals, ...own });
  const goals = custom ? { ...t, ...own } : t;
  const perMeal = mealTargets(draft.meals, goals);
  const today = localDateStr();
  const restToday = !!draft.training && !isTrainingDay(draft.training, today, liftSessions.some((s) => s.date === today));
  const weeks = Math.max(1, Math.ceil((Date.now() - new Date(draft.startDate + 'T12:00:00').getTime()) / (7 * 86_400_000)));
  const totalWeeks = t.projected ? Math.max(weeks, Math.round((new Date(t.projected + 'T12:00:00').getTime() - new Date(draft.startDate + 'T12:00:00').getTime()) / (7 * 86_400_000))) : null;
  const w = (kg?: number | null) => (kg ? r0(metric ? kg : kg * LB) : null);
  const height = demo?.heightCm ? (metric ? `${r0(demo.heightCm)} cm` : `${Math.floor(demo.heightCm / 2.54 / 12)}'${r0((demo.heightCm / 2.54) % 12)}"`) : null;
  const trainDays = draft.training?.days.length;
  const statLine = [w(demo?.weightKg) ? `${w(demo?.weightKg)} ${unit}` : null, height, demo?.age ?? null, trainDays ? `lifts ${trainDays}×/wk` : null].filter(Boolean).join(' · ');

  // Meal colours, as the canvas draws the split: regular meals white then greys, pre the accent, post protein.
  const regular = draft.meals.filter((m) => m.kind === 'regular');
  const mealColor = (m: PlanMeal) =>
    m.kind === 'pre' ? k.accent : m.kind === 'post' ? MACROS[0].color : m.kind === 'snack' ? k.line : ([A.white, A.gray, '#d4d4d8', A.muted][regular.indexOf(m)] ?? A.gray);
  const sorted = [...draft.meals].sort((a, b) => toMinutes(a.time) - toMinutes(b.time));
  const onMeals = sorted.filter((m) => m.on && !(restToday && (m.kind === 'pre' || m.kind === 'post')));
  const offMeals = sorted.filter((m) => !m.on);

  const move = (id: string, dir: -1 | 1) =>
    set((d) => {
      // Order is by time: moving a meal swaps its time with its neighbour's.
      const list = [...d.meals].sort((a, b) => toMinutes(a.time) - toMinutes(b.time));
      const i = list.findIndex((x) => x.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return d;
      const a = list[i], b = list[j];
      return { ...d, meals: d.meals.map((x) => (x.id === a.id ? { ...x, time: b.time } : x.id === b.id ? { ...x, time: a.time } : x)) };
    });

  const save = () => {
    n.savePlan({ ...draft, phase }, custom ? own : undefined);
    router.back();
  };

  const section = (title: string, right?: React.ReactNode) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.sm }}>
      {/* Glossary (E12): a section named after a term underlines it until learned */}
      <LearnText style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }} terms={GOAL_TERMS}>{title}</LearnText>
      {typeof right === 'string' ? <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{right}</Text> : right}
    </View>
  );
  const smallPill = (label: string, onPress?: () => void, on?: boolean) => (
    <Pressable
      key={label}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      hitSlop={{ top: 10, bottom: 10, left: 2, right: 2 }}
      style={{ paddingVertical: 6 /* own geometry: small toggle pill */, paddingHorizontal: 10 /* own geometry: small toggle pill */, borderRadius: RADIUS.sm, backgroundColor: on ? A.white : k.tile, borderWidth: on ? 0 : 2, borderColor: k.line }}
    >
      <Text style={{ fontSize: 12 /* own geometry: small toggle pill */, ...BOLD, color: on ? A.ink : k.white }}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: k.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      {/* The dimmed screen behind the sheet; tap it to close */}
      <Pressable onPress={() => router.back()} accessibilityLabel="Close goals" feel="none" style={{ height: 30 }} />
      <View style={{ flex: 1, backgroundColor: k.card, borderWidth: 1, borderBottomWidth: 0, borderColor: k.line, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet }}>
        <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: k.line, alignSelf: 'center', marginTop: SPACE.md }} />
        <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" contentContainerStyle={{ paddingHorizontal: 20 /* own geometry: screen gutter */, paddingTop: SPACE.md, paddingBottom: 40 /* own geometry: scroll-end clearance */, gap: SPACE.lg }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.7 }}>Goals</Text>
            <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close" hitSlop={6} style={{ width: 38, height: 38, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="x" size={14} color={k.white} strokeWidth={3} />
            </Pressable>
          </View>

          {/* No targets yet: the numbers below are a starting point, not theirs (11-18). */}
          {!n.hasTargets && (
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, lineHeight: 18 }}>
              Suggested starting numbers, not yours yet. Change them and save, or let the setup work them out for you.
            </Text>
          )}

          {/* The walkthrough, any time: the one way back to it once Today's card is gone */}
          <Pressable
            onPress={() => router.push('/more/nutrition-onboarding')}
            accessibilityRole="button"
            accessibilityLabel={onboarded ? 'Redo the setup walkthrough' : 'Set up with the walkthrough'}
            style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 54, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile }}
          >
            <Icon name="spark" size={16} color={k.accent} strokeWidth={2.4} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>{onboarded ? 'Redo setup' : 'Set it up for me'}</Text>
              <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>A few questions, then your numbers, meals and water</Text>
            </View>
            <Chev color={A.muted} />
          </Pressable>

          {/* PHASE */}
          <View style={{ gap: SPACE.md }}>
            {section('Phase')}
            <Chips>
              {PHASES.filter((p) => !low || !isDeficit(p.id)).map((p) => (
                <Chip key={p.id} label={p.l} on={phase === p.id} onPress={() => set((d) => ({ ...d, phase: p.id }))} />
              ))}
            </Chips>
            {low && <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{NO_CUT_LINE}</Text>}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
                Started {new Date(draft.startDate + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · <Text style={{ color: k.white }}>week {weeks}</Text>
              </Text>
              <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                {totalWeeks ? smallPill(`${totalWeeks} wk`) : null}
                {smallPill('Reset', () => set((d) => ({ ...d, startDate: localDateStr() })))}
              </View>
            </View>
          </View>

          {/* MAINTENANCE */}
          <View style={{ gap: SPACE.md }}>
            {section('Maintenance', 'estimate')}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, padding: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, ...MONO, color: k.white, letterSpacing: -0.8, lineHeight: 32 }}>
                  {t.maintenance ? t.maintenance.toLocaleString() : '—'}
                  <Text style={{ fontSize: SIZE.sm, color: A.muted, ...BOLD }}> cal/day</Text>
                </Text>
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{hasBody ? statLine : 'Add your height, weight, age and sex'}</Text>
              </View>
              <Btn label="My stats" onPress={() => setStats(true)} size="sm" right={<Chev size={13} />} style={{ height: 38 }} />
            </View>
          </View>

          {/* PACE — worked out from the goal and the date, never dialed by hand */}
          {!custom && (
            <View style={{ gap: SPACE.md }}>
              {section('Your pace', 'set from your goal and date')}
              <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                <View style={{ flex: 1, gap: 2, padding: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.accent }}>
                  <Text style={{ fontSize: SIZE.lg, ...MONO, color: k.white }}>{t.cal.toLocaleString()}</Text>
                  <Text style={{ fontSize: 10.5 /* own geometry: three-up tile */, ...BOLD, color: A.muted }}>cal target</Text>
                </View>
                <View style={{ flex: 1, gap: 2, padding: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
                  <Text style={{ fontSize: SIZE.lg, ...MONO, color: k.white }}>{t.maintenance ? `${t.delta > 0 ? '+' : t.delta < 0 ? '−' : ''}${Math.abs(r0(t.delta))}` : '—'}</Text>
                  <Text style={{ fontSize: 10.5 /* own geometry: three-up tile */, ...BOLD, color: A.muted }}>{t.delta > 0 ? 'over maintenance' : t.delta < 0 ? 'under maintenance' : 'at maintenance'}</Text>
                </View>
                <View style={{ flex: 1, gap: 2, padding: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
                  <Text style={{ fontSize: SIZE.lg, ...MONO, color: k.white }}>
                    ~{Math.abs(metric ? t.lbPerWeek / LB : t.lbPerWeek).toFixed(1) /* D5: paces are % of body weight now, e.g. 1.4 */}
                    <Text style={{ fontSize: SIZE.xs, color: A.muted, fontFamily: fonts.regular }}> {unit}/wk</Text>
                  </Text>
                  <Text style={{ fontSize: 10.5 /* own geometry: three-up tile */, ...BOLD, color: A.muted }}>to start</Text>
                </View>
              </View>
              {/* E21: the floor kicked in. Say so, and show the date the safe pace lands on. */}
              {t.floored && (
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 18, ...BOLD, color: A.amber }}>
                  {floorLine(t, !!draft.targetDate)}
                </Text>
              )}
              <View style={{ gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
                  <Text style={{ flex: 1, fontSize: SIZE.sm, ...BOLD, color: A.muted, lineHeight: 17 }}>
                    {draft.goalWeightKg ? (
                      <>
                        {w(draft.goalWeightKg)} {unit} by{' '}
                        <Text style={{ color: k.white }}>
                          {draft.targetDate && !t.floored
                            ? new Date(draft.targetDate + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                            : t.projected
                              ? `~${planDateLabel(t.projected)}`
                              : 'no date'}
                        </Text>
                        . Want it gentler or sooner? Change the date or the goal weight and the plan recalculates; the numbers are never dialed by hand.
                      </>
                    ) : (
                      'Set a goal weight and, if you like, a date. The plan works out the pace; the numbers are never dialed by hand.'
                    )}
                  </Text>
                  <Btn label="Change goal" onPress={() => setEditGoal((v) => !v)} size="sm" right={<Chev size={13} dir={editGoal ? 'd' : 'r'} />} style={{ height: 38 }} />
                </View>
                {editGoal && (
                  <View style={{ gap: SPACE.md }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
                      <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Goal weight</Text>
                      <AppTextInput
                        maxLength={8}
                        value={goalText}
                        onChangeText={(v) => {
                          setGoalText(v);
                          const num = parseNum(v);
                          set((d) => ({ ...d, goalWeightKg: num > 0 ? (metric ? num : num / LB) : null }));
                        }}
                        placeholder={w(demo?.weightKg) ? String(w(demo?.weightKg)) : unit}
                        placeholderTextColor={A.dim}
                        keyboardType="decimal-pad"
                        style={{ width: 84, height: 42, borderRadius: RADIUS.md, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, color: k.white, fontSize: SIZE.md, paddingHorizontal: 10 /* own geometry: 84 px field */, ...MONO }}
                      />
                      <Text style={{ fontSize: SIZE.sm, ...MONO, color: A.muted }}>{unit}</Text>
                    </View>
                    <DatePickerField
                      value={draft.targetDate ?? ''}
                      maxDate="2030-12-31"
                      placeholder="No date: the phase sets the pace"
                      onChange={(d: string) => set((x) => ({ ...x, targetDate: d || null }))}
                      onClear={() => set((x) => ({ ...x, targetDate: null }))}
                    />
                  </View>
                )}
              </View>
              {!hasBody && (
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.amber }}>Planning needs your stats. Until then your own numbers are used.</Text>
              )}
            </View>
          )}

          {/* MACROS */}
          <View style={{ gap: SPACE.md }}>
            {section(
              'Macros',
              <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
                {smallPill('High protein', () => set((d) => ({ ...d, mode: 'body', preset: 'high' })), !custom && draft.preset !== 'balanced')}
                {smallPill('Balanced', () => set((d) => ({ ...d, mode: 'body', preset: 'balanced' })), !custom && draft.preset === 'balanced')}
                {smallPill('Custom', () => set((d) => ({ ...d, mode: 'own' })), custom)}
              </View>,
            )}
            {custom && (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: SPACE.sm, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile }}>
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>Calories</Text>
                <Stepper value={own.cal.toLocaleString()} onMinus={() => setOwn((o) => ({ ...o, cal: Math.max(1000, o.cal - 50) }))} onPlus={() => setOwn((o) => ({ ...o, cal: o.cal + 50 }))} minWidth={58} />
              </View>
            )}
            {MACROS.map((m) => {
              const g = goals[m.k];
              const pct = goals.cal > 0 ? (g * m.kcal) / goals.cal : 0;
              return (
                <View key={m.k} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
                  <MacroDot k={m.k} size={30} />
                  <View style={{ flex: 1 }}>
                    {custom ? (
                      <Stepper value={`${own[m.k]} g`} color={m.color} onMinus={() => setOwn((o) => ({ ...o, [m.k]: Math.max(0, o[m.k] - 5) }))} onPlus={() => setOwn((o) => ({ ...o, [m.k]: o[m.k] + 5 }))} minWidth={64} />
                    ) : (
                      <Bar pct={pct} color={m.color} height={18} />
                    )}
                  </View>
                  <Text style={{ width: 74, textAlign: 'right', fontSize: SIZE.sm, ...MONO, color: m.color }}>
                    {custom ? '' : `${r0(g)} g`}
                    <Text style={{ fontSize: 10.5 /* own geometry: 74 px value cell */, color: A.muted, fontFamily: fonts.regular }}> {r0(pct * 100)}%</Text>
                  </Text>
                </View>
              );
            })}
            {custom && (
              <Text style={{ fontSize: SIZE.xs, ...BOLD, color: Math.abs(own.p * 4 + own.c * 4 + own.f * 9 - own.cal) > 60 ? A.amber : A.muted }}>
                Macros add up to {(own.p * 4 + own.c * 4 + own.f * 9).toLocaleString()} cal.
              </Text>
            )}
            {/* E21: their own number is theirs to set, but under the safe minimum we say so. */}
            {custom && own.cal > 0 && own.cal < calorieFloor(demo) && (
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 18, ...BOLD, color: A.amber }}>
                {own.cal.toLocaleString()} is under a safe minimum ({calorieFloor(demo).toLocaleString()} for you). Lower than that is hard to keep up and costs muscle.
              </Text>
            )}
          </View>

          {/* MEAL SPLIT */}
          <View style={{ gap: SPACE.md }}>
            {section('Meal split', 'sizes each plate')}
            <View style={{ flexDirection: 'row', height: 22, borderRadius: RADIUS.md, overflow: 'hidden', gap: 2 }}>
              {onMeals.map((m) => (
                <View key={m.id} style={{ flex: Math.max(1, perMeal[m.id]?.cal ?? 1), backgroundColor: mealColor(m) }} />
              ))}
            </View>
            <View style={{ gap: SPACE.sm }}>
              {onMeals.map((m, i) => {
                const mt = perMeal[m.id] ?? { cal: 0, p: 0, c: 0, f: 0 };
                const optional = m.kind === 'snack';
                const opened = openMeal === m.id;
                return (
                  <View key={m.id} style={{ borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: opened ? k.accent : m.kind === 'pre' ? k.line : 'transparent', opacity: optional && !opened ? 0.7 : 1 }}>
                    <Pressable onPress={() => setOpenMeal(opened ? null : m.id)} accessibilityRole="button" accessibilityLabel={`Edit ${m.label}`} feel="dim" style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md }}>
                      <Grip />
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: mealColor(m) }} />
                      <Text style={{ flex: 1, fontSize: SIZE.sm, ...BOLD, color: optional ? A.muted : k.white }}>
                        {m.label}
                        {optional ? <Text style={{ color: A.dim }}> · optional</Text> : null}
                      </Text>
                      <Text style={{ fontSize: SIZE.sm, ...MONO, color: optional ? A.muted : k.white }}>{r0(mt.cal)}</Text>
                      <View style={{ width: 70, height: 10, borderRadius: 5, overflow: 'hidden', flexDirection: 'row', gap: 1 }}>
                        {MACROS.map((x) => (mt[x.k] > 0 ? <View key={x.k} style={{ flex: mt[x.k], backgroundColor: x.color }} /> : null))}
                      </View>
                    </Pressable>
                    {opened && (
                      <View style={{ gap: SPACE.md, paddingHorizontal: SPACE.md, paddingBottom: SPACE.md }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
                          <Text style={{ width: 54, fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Time</Text>
                          <View style={{ flex: 1 }}>
                            <TimePickerField value={m.time} onChange={(v) => setMeal(m.id, (x) => ({ ...x, time: v }))} />
                          </View>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
                          <Text style={{ width: 54, fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Size</Text>
                          <Stepper value={'●'.repeat(m.share)} onMinus={() => setMeal(m.id, (x) => ({ ...x, share: Math.max(1, x.share - 1) }))} onPlus={() => setMeal(m.id, (x) => ({ ...x, share: Math.min(5, x.share + 1) }))} minWidth={70} />
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                          <Btn label="Earlier" onPress={() => move(m.id, -1)} size="sm" disabled={i === 0} left={<Chev size={12} dir="l" />} />
                          <Btn label="Later" onPress={() => move(m.id, 1)} size="sm" disabled={i === onMeals.length - 1} right={<Chev size={12} />} />
                          <View style={{ flex: 1 }} />
                          <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>On</Text>
                          <Toggle on={m.on} onToggle={() => setMeal(m.id, (x) => ({ ...x, on: !x.on }))} />
                        </View>
                        {!['breakfast', 'lunch', 'dinner', 'snack'].includes(m.id) && (
                          <Pressable onPress={() => set((d) => ({ ...d, meals: d.meals.filter((x) => x.id !== m.id) }))} accessibilityRole="button" style={{ alignSelf: 'flex-start' }}>
                            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.red }}>Remove {m.label.toLowerCase()}</Text>
                          </Pressable>
                        )}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
            {offMeals.map((m) => (
              <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderStyle: 'dashed', borderColor: k.line }}>
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{m.label} · off</Text>
                {smallPill('+ Add back', () => setMeal(m.id, (x) => ({ ...x, on: true })))}
              </View>
            ))}
            {restToday &&
              sorted
                .filter((m) => m.on && (m.kind === 'pre' || m.kind === 'post'))
                .map((m) => (
                  <View key={`rest-${m.id}`} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderStyle: 'dashed', borderColor: k.line }}>
                    <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{m.label} · off today</Text>
                    <Text style={{ fontSize: 10.5 /* own geometry: status word */, ...BOLD, color: A.dim }}>rest day</Text>
                  </View>
                ))}
            <Chips>
              {MEAL_TEMPLATES.map((tpl) => (
                <Chip key={tpl.label} label={`+ ${tpl.label}`} height={34} onPress={() => set((d) => ({ ...d, meals: [...d.meals, { ...tpl, id: `m${Date.now()}`, on: true }] }))} />
              ))}
            </Chips>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, textAlign: 'center' }}>Tap a row to edit its time, size and order · a meal off moves its calories into the others</Text>
          </View>

          {/* TRAINING — pre/post-workout meals follow it (lib/nutritionPlan.ts mealsForDay) */}
          <View style={{ gap: SPACE.md }}>
            {section('Training', <Toggle on={!!draft.training} onToggle={() => set((d) => ({ ...d, training: d.training ? undefined : DEFAULT_TRAINING }))} />)}
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted, lineHeight: 17 }}>
              On set days, pre-workout moves to 1 h before and post-workout to 30 min after. Rest days skip both. A lift logged on an off day counts too.
            </Text>
            {draft.training && (
              <>
                <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                  {WEEKDAYS.map((l, day) => { // index key: static list (weekdays)
                    const on = draft.training!.days.includes(day);
                    return (
                      <Chip
                        key={day}
                        label={l}
                        on={on}
                        style={{ flex: 1, paddingHorizontal: 0 }}
                        accessibilityLabel={new Date(2026, 0, 4 + day).toLocaleDateString(undefined, { weekday: 'long' })}
                        onPress={() =>
                          set((d) => {
                            const days = d.training!.days;
                            return { ...d, training: { ...d.training!, days: on ? days.filter((x) => x !== day) : [...days, day].sort() } };
                          })
                        }
                      />
                    );
                  })}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
                  <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Usually at</Text>
                  <View style={{ flex: 1 }}>
                    <TimePickerField value={draft.training.time} onChange={(v) => set((d) => ({ ...d, training: { ...d.training!, time: v } }))} />
                  </View>
                </View>
              </>
            )}
          </View>

          <Btn label="Save goals" onPress={save} kind="primary" size="xl" style={{ height: 50, marginTop: SPACE.xs }} />
        </ScrollView>
      </View>

      {stats && (
        <DemographicsSheet
          initial={demo}
          onClose={() => setStats(false)}
          onSave={(d) => {
            setDemographics(d);
            setStats(false);
          }}
        />
      )}
    </SafeAreaView>
    </View>
  );
}

/** The six-dot grip at the start of a meal row. */
function Grip() {
  return (
    <Svg width={10} height={14} viewBox="0 0 10 14">
      {[0, 1].map((c) => [0, 1, 2].map((r) => <Circle key={`${c}${r}`} cx={2 + c * 6} cy={2 + r * 5} r={1.6} fill={A.dim} />))}
    </Svg>
  );
}
