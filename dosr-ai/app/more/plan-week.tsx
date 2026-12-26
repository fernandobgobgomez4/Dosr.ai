// Nutrition v2 Part 5 — Plan the week, as Alex's canvas draws it (PlanWeek =
// the ask, PlanWeekResult = the proposal; one screen, two states). Pick the
// days, how to build them, a cooking style and variety, flag the days that are
// different, add a note. "Build it for me" asks the AI (lib/nutritionAi.ts sizes
// every portion to that day's meal targets); "Repeat my usual week" and "Copy
// one day" are built here from the log, no AI. Redo any day, then approve: the
// plan drives Today's "Up next" and its missing foods go on the grocery list. Pro.
import {
  aboutMe,
  useSavedAnswers } from '../../components/nutrition/onboarding/state';
import React,
  { useEffect,
  useMemo,
  useRef,
  useState } from 'react';
import { ScrollView,
  Text,
  View,
} from 'react-native';
import { BusyRow, ShutterLoader } from '../../components/ShutterLoader';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Path, Rect } from 'react-native-svg';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { Toggle } from '../../components/Toggle';
import { A, BOLD, Btn, Chev, Chip, Chips, CornerBtn, Footer, Hint, IconBtn, Label, MACRO_COLOR, MONO, NoteBox, OptionCard, SCREEN_PAD, useKit } from '../../components/nutrition/kit';
import { haptic } from '../../lib/haptics';
import { useWinFeedback } from '../../components/winFeedback';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { useFoodLogs } from '../../lib/AppDataContext';
import { localDateStr, shiftDays } from '../../lib/dates';
import { mealTargets, mealsForDay, timeLabel, toMinutes, useNutrition, type PlanMeal, type Totals } from '../../lib/nutritionPlan';
import { useKitchen, type Planned, type PlannedEntry, type Recipe } from '../../lib/kitchen';
import { portionMult, type Food } from '../../lib/foods';
import { aiFail, fromPlanned, planDays, sizedLabel, sumSized, toPlanned, type Sized, type WeekDay } from '../../lib/nutritionAi';
import { useFoodAiAsk } from '../../lib/foodAiConsent';
import { FoodAiAskSheet } from '../../components/nutrition/FoodAiConsent';
import { fonts, RADIUS, SPACE, SIZE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';

import { AppTextInput } from '../../components/Input';
// ── Small bits the kit doesn't have (the canvas's own glyphs) ────────────────
const Spark = ({ size = 14, color }: { size?: number; color: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
    <Path d="M12 2l2.2 6.3L21 10.5l-6.8 2.2L12 19l-2.2-6.3L3 10.5l6.8-2.2z" />
  </Svg>
);
const Refresh = ({ size = 14, color }: { size?: number; color: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={size >= 18 ? 2.4 : 2.6} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M4 12a8 8 0 0114-5.3M20 12a8 8 0 01-14 5.3M18 3v4h-4M6 21v-4h4" />
  </Svg>
);
const Copy = ({ size = 18, color }: { size?: number; color: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
    <Rect x={8} y={8} width={12} height={12} rx={2} />
    <Path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2" />
  </Svg>
);
const Mic = ({ color }: { color: string }) => (
  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
    <Rect x={9} y={3} width={6} height={11} rx={3} />
    <Path d="M5 11a7 7 0 0014 0M12 18v3" />
  </Svg>
);
/** The 30 px "Pro" chip in the header's right slot. */
function ProTag() {
  const k = useKit();
  return (
    <View style={{ height: 30, paddingHorizontal: 10 /* own geometry: Pro pill */, borderRadius: RADIUS.md, backgroundColor: k.accent, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 11.5 /* own geometry: Pro pill */, ...BOLD, color: k.onAccent }}>Pro</Text>
    </View>
  );
}

// ── Dates ────────────────────────────────────────────────────────────────────
const dayShort = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' });
const dayLong = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long' });
const dayNum = (d: string) => Number(d.slice(8));
const fmtCal = (n: number) => Math.round(n).toLocaleString();

/** The row of seven tiles: this week Mon–Sun; on a weekend, the seven days ahead. */
function weekDates(today: string) {
  const dow = new Date(today + 'T12:00:00').getDay();
  const back = dow === 0 || dow === 6 ? 0 : (dow + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => shiftDays(i - back));
}

const SHORT_MEAL: Record<string, string> = { Breakfast: 'Bfast', 'Pre-workout': 'Pre', 'Post-workout': 'Post', Snacks: 'Snack' };
const shortMeal = (label: string) => SHORT_MEAL[label] ?? label;

type How = 'build' | 'repeat' | 'copy';
type Cooking = 'prep' | 'daily' | 'mix';
type Variety = 'same' | 'mix' | 'new';
type DayMeal = PlanMeal & { target: Totals };
/** One day as the proposal needs it: its meals and targets, and what makes it different. */
type DayCtx = { date: string; meals: DayMeal[]; training: boolean; trainingTime?: string; eatOut?: string; prep: boolean };
type Proposal = Record<string, Record<string, Sized[]>>;

export default function PlanWeekScreen() {
  const router = useRouter();
  const k = useKit();
  const win = useWinFeedback();
  const { isPro, entitlementsKnown, presentPaywall } = useRevenueCat();
  const { nutritionLogs } = useFoodLogs();
  const n = useNutrition();
  const kitchen = useKitchen();
  const today = localDateStr();
   
  const dates = useMemo(() => weekDates(today), [today]);
  const [picked, setPicked] = useState<string[]>(() => {
    const ahead = dates.filter((d) => d > today);
    return ahead.length ? ahead : [today];
  });
  const [howPick, setHow] = useState<How | null>(null);
  const [copyFrom, setCopyFrom] = useState<string | null>(null);
  const [cooking, setCooking] = useState<Cooking>('prep');
  const [variety, setVariety] = useState<Variety>('same');
  const [trainingOff, setTrainingOff] = useState<string[]>([]);
  const [eatOut, setEatOut] = useState(false);
  const [eatOutDay, setEatOutDay] = useState<string | null>(null);
  const [custom, setCustom] = useState<{ text: string; on: boolean }[]>([]);
  const [adding, setAdding] = useState(false);
  const [customText, setCustomText] = useState('');
  const [notes, setNotes] = useState('');
  // What the nutrition onboarding was told (notes, can't-eats, cooking) rides along to the AI.
  const [savedAnswers] = useSavedAnswers();
  const [voiceHint, setVoiceHint] = useState(false);
  const [busy, setBusy] = useState<string | null>(null); // 'all' or a date being redone
  const [error, setError] = useState<{ text: string; paywall?: boolean } | null>(null);
  const [proposal, setProposal] = useState<{ days: DayCtx[]; meals: Proposal; how: How | 'recipe'; from?: string } | null>(null);
  const locked = entitlementsKnown && !isPro;
  // Which proposal is current: a new week build, Try another and Back from the skeleton all bump
  // it, so an answer that lands for a proposal they already left is dropped (week or Redo).
  const gen = useRef(0);
  const leaveProposal = () => {
    gen.current++;
    setProposal(null);
  };

  const sorted = [...picked].sort();
  const range = sorted.length ? (sorted.length === 1 ? dayShort(sorted[0]) : `${dayShort(sorted[0])} – ${dayShort(sorted[sorted.length - 1])}`) : 'No days';
  const training = n.plan.training;
  const trainingDays = sorted.filter((d) => training && training.days.includes(new Date(d + 'T12:00:00').getDay()));
  // Eating out leaves a dinner BUDGET open: only with their own targets (11-18).
  const eatOutOn = eatOut && sorted.length > 0 && n.hasTargets;
  const eatOutDate = eatOutOn ? (eatOutDay && sorted.includes(eatOutDay) ? eatOutDay : sorted[0]) : null;

  // Each day's meals and targets, the way Today works them out; a training day the
  // user switched off loses its pre/post meals; an eating-out night leaves dinner open.
  // `within` = the days being planned together (the recipe flow passes its own, a beat before picked catches up).
  const dayCtx = (date: string, within: string[] = sorted): DayCtx => {
    const tDays = within === sorted ? trainingDays : within.filter((d) => training && training.days.includes(new Date(d + 'T12:00:00').getDay()));
    const isTraining = tDays.includes(date) && !trainingOff.includes(date);
    let meals = mealsForDay(n.plan, date, false).filter((m) => m.on);
    if (!isTraining) meals = meals.filter((m) => m.kind !== 'pre' && m.kind !== 'post');
    const per = mealTargets(meals, n.targets);
    const regular = meals.filter((m) => m.kind === 'regular');
    const dinner = regular[regular.length - 1] ?? meals[meals.length - 1];
    const prepDay = (within.find((d) => !tDays.includes(d)) ?? within[0]) === date && cooking !== 'daily';
    return {
      date,
      meals: meals.map((m) => ({ ...m, target: per[m.id] ?? { cal: 0, p: 0, c: 0, f: 0 } })),
      training: isTraining,
      trainingTime: isTraining ? training?.time : undefined,
      eatOut: date === eatOutDate && dinner ? dinner.id : undefined,
      prep: prepDay,
    };
  };
  const toWeekDay = (d: DayCtx): WeekDay => {
    const parts: string[] = [];
    if (d.training && d.trainingTime) parts.push(`training at ${timeLabel(d.trainingTime)}, bigger day, carbs around the session`);
    if (d.eatOut) parts.push('eating out for dinner, leave it open and plan the rest around it');
    if (d.prep && cooking === 'prep') parts.push('prep day');
    return {
      date: d.date,
      meals: d.meals.filter((m) => m.id !== d.eatOut).map((m) => ({ id: m.id, label: m.label, time: m.time, kind: m.kind, target: m.target })),
      note: parts.length ? `${dayLong(d.date)}: ${parts.join('; ')}` : undefined,
    };
  };
  const ctx = { recent: n.recentFoods, favorites: n.favorites, kitchen, find: kitchen.find };
  const allNotes = [notes.trim(), ...custom.filter((c) => c.on).map((c) => c.text), aboutMe(savedAnswers)].filter(Boolean).join('. ');
  const legacyStyle = cooking === 'prep' ? 'meal prep' : cooking === 'daily' ? 'quick' : 'variety';

  // Days with something logged, newest first — the source for "repeat" and "copy".
  const loggedDays = useMemo(() => {
    const set = new Set<string>();
    for (const l of nutritionLogs) if (l.date < today || l.date === today) set.add(l.date);
    return [...set].sort().reverse().slice(0, 7);
  }, [nutritionLogs, today]);
  // 11-21 his call: opens on "Repeat my usual week" when there's a logged day to repeat; with
  // nothing logged yet (planned days or recipes only) it opens on Build, so it never starts on an error.
  const how: How = howPick ?? (loggedDays.length ? 'repeat' : 'build');
  const logsOf = (date: string): Record<string, PlannedEntry[]> => {
    const out: Record<string, PlannedEntry[]> = {};
    for (const l of nutritionLogs) {
      if (l.date !== date) continue;
      (out[l.meal] = out[l.meal] ?? []).push({ foodId: l.foodId, servings: l.servings });
    }
    return out;
  };
  /** A logged day pasted onto a planned day: meals the day has, foods looked up again. */
  const paste = (source: string, day: DayCtx): Record<string, Sized[]> => {
    const logs = logsOf(source);
    const out: Record<string, Sized[]> = {};
    for (const m of day.meals) {
      if (m.id === day.eatOut) continue;
      const xs = fromPlanned(logs[m.id] ?? [], kitchen.find, kitchen.recipes);
      if (xs.length) out[m.id] = xs;
    }
    return out;
  };

  const foodAi = useFoodAiAsk();
  const sellPro = locked && (foodAi.available || how !== 'build'); // signed out, a build needs the account before Pro
  const run = (only?: string) => {
    // Plates are sized to THEIR targets: without them, the plan comes first (11-18). Repeat / copy only
    // paste days already logged, so they don't need targets.
    if (!n.hasTargets && (only || how === 'build')) {
      router.push({ pathname: '/more/nutrition-onboarding', params: { then: 'plan' } });
      return;
    }
    if ((only || how === 'build') && foodAi.needsAccount()) return; // before the paywall: Pro can't fix this one
    if (!isPro) return void presentPaywall();
    const days = (only ? [only] : sorted).map((d) => dayCtx(d));
    if (!days.length) return;
    setError(null);
    const mode = only ? 'build' : how;
    if (mode === 'repeat' || mode === 'copy') {
      if (mode === 'copy' && !copyFrom) return setError({ text: 'Pick the day to copy first.' });
      if (!loggedDays.length) return setError({ text: 'Nothing logged yet to repeat. Log a day of food first.' });
      const meals: Proposal = {};
      days.forEach((d, i) => {
        // Repeat: the most recent logged day with the same weekday, else walk the logged days.
        const wd = new Date(d.date + 'T12:00:00').getDay();
        const same = loggedDays.find((x) => new Date(x + 'T12:00:00').getDay() === wd);
        const src = mode === 'copy' ? copyFrom! : same ?? loggedDays[i % loggedDays.length];
        meals[d.date] = paste(src, d);
      });
      if (!Object.values(meals).some((m) => Object.keys(m).length)) return setError({ text: 'Those days have nothing logged to repeat.' });
      haptic('success');
      setProposal({ days, meals, how: mode, from: mode === 'copy' ? copyFrom! : undefined });
      return;
    }
    foodAi.ask(() => void build(days, only)); // the first food AI use asks (D7); repeat and copy send nothing
  };
  const build = async (days: DayCtx[], only?: string) => {
    setBusy(only ?? 'all');
    const mine = only ? gen.current : ++gen.current;
    const r = await planDays(foodAi.uid, days.map(toWeekDay), legacyStyle, allNotes, ctx, { cooking, variety }).catch(() => null);
    // A redo only clears its own spinner: a whole-week build started since keeps its skeleton.
    if (only) setBusy((b) => (b === only ? null : b));
    if (mine !== gen.current) return; // they left that proposal (or the skeleton) meanwhile
    if (!only) setBusy(null);
    if (!r) return setError({ text: "Couldn't build it this time. Try again." });
    if (!r.ok) {
      const f = aiFail(r.reason, isPro);
      return setError({ text: f.text, paywall: f.paywall });
    }
    if (!Object.keys(r.data).length) return setError({ text: 'Nothing came back that fits. Try again.' });
    haptic('success');
    setProposal((p) => (only ? (p ? { ...p, meals: { ...p.meals, ...r.data } } : p) : { days, meals: r.data, how: 'build' }));
  };

  // ── T3 (12-10): "Plan for this week" on a recipe (?recipe=<id>) ──
  // Opens straight on the proposal with the recipe on the next open dinner; the day chips on it add or
  // take off dinners, then Approve. A day keeps what's already planned for its other meals (approve saves
  // whole days). Free users land on the ask screen as before (Unlock with Pro).
  const { recipe: recipeId } = useLocalSearchParams<{ recipe?: string }>();
  const planRecipe = recipeId ? kitchen.recipes.find((r) => r.id === recipeId) : undefined;
  const dinnerOf = (date: string) => {
    const regular = mealsForDay(n.plan, date, false).filter((m) => m.on && m.kind === 'regular');
    return regular[regular.length - 1];
  };
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  // Today counts only while its dinner is still ahead.
  const recipeDays = dates.filter((d) => {
    const dinner = dinnerOf(d);
    return dinner && (d > today || (d === today && toMinutes(dinner.time) > nowMin));
  });
  const recipeProposal = (ds: string[]) => {
    if (!planRecipe || !ds.length) return;
    const chosen = [...ds].sort();
    setPicked(chosen);
    const meals: Proposal = {};
    for (const d of chosen) {
      const day: Record<string, Sized[]> = {};
      for (const [mid, xs] of Object.entries(kitchen.planned[d] ?? {})) {
        const s = fromPlanned(xs, kitchen.find, kitchen.recipes);
        if (s.length) day[mid] = s;
      }
      const dinner = dinnerOf(d);
      if (dinner) day[dinner.id] = fromPlanned([{ recipeId: planRecipe.id, servings: 1 }], kitchen.find, kitchen.recipes);
      meals[d] = day;
    }
    haptic('light');
    setProposal({ days: chosen.map((d) => dayCtx(d, chosen)), meals, how: 'recipe' });
  };
  const recipeStarted = useRef(false);
  useEffect(() => {
    if (recipeStarted.current || !planRecipe || !kitchen.ready || !n.planReady || !entitlementsKnown) return;
    recipeStarted.current = true;
    if (!isPro) return;
    const open = recipeDays.find((d) => !(kitchen.planned[d]?.[dinnerOf(d)!.id]?.length)) ?? recipeDays[0];
    if (open) recipeProposal([open]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the recipe, the kitchen and Pro are known
  }, [planRecipe, kitchen.ready, n.planReady, entitlementsKnown, isPro]);

  // ── The proposal, summed up ──
  const foodsIn = (meals: Proposal) => {
    const foods = new Map<string, Food>();
    const recipes = new Map<string, { recipe: Recipe; servings: number }>();
    for (const day of Object.values(meals))
      for (const xs of Object.values(day))
        for (const x of xs) {
          if (x.food) foods.set(x.food.id, x.food);
          if (x.recipe) {
            recipes.set(x.recipe.id, { recipe: x.recipe, servings: (recipes.get(x.recipe.id)?.servings ?? 0) + x.servings });
            for (const ing of x.recipe.ingredients) {
              const f = kitchen.find(ing.foodId);
              if (f) foods.set(f.id, f);
            }
          }
        }
    return { foods: [...foods.values()], recipes: [...recipes.values()] };
  };
  /** What addPlannedToGrocery would add: foods the pantry doesn't have and the list doesn't hold. */
  const groceryCount = (meals: Proposal) =>
    foodsIn(meals).foods.filter((f) => {
      const p = kitchen.inPantry(f);
      return !((p && p.status !== 'out') || kitchen.grocery.some((g) => g.foodId === f.id));
    }).length;

  const approve = (onlyDate?: string) => {
    if (!proposal) return;
    const plan: Planned = {};
    for (const [d, meals] of Object.entries(proposal.meals)) {
      if (onlyDate && d !== onlyDate) continue;
      plan[d] = {};
      for (const [mid, xs] of Object.entries(meals)) plan[d][mid] = toPlanned(xs);
    }
    kitchen.savePlanned(plan);
    const added = kitchen.addPlannedToGrocery(plan);
    const count = Object.keys(plan).length;
    win.small({ title: `${count} day${count === 1 ? '' : 's'} planned${added ? ` · ${added} on your list` : ''}`, icon: 'check' });
    router.back();
  };

  const star = <Spark size={14} color={k.onAccent} />;
  const mic = (
    <CornerBtn label="Voice note" onPress={() => setVoiceHint(true)}>
      <Mic color={k.white} />
    </CornerBtn>
  );

  // ═════════════════════════════ Proposal ═════════════════════════════
  if (proposal) {
    const { days, meals } = proposal;
    const dayCal = (d: DayCtx) => {
      const got = sumSized(Object.values(meals[d.date] ?? {}).flat()).cal;
      const open = d.eatOut ? d.meals.find((m) => m.id === d.eatOut)?.target.cal ?? 0 : 0;
      return got + open;
    };
    const cals = days.map(dayCal);
    const avg = cals.length ? cals.reduce((s, v) => s + v, 0) / cals.length : 0;
    const highIdx = cals.findIndex((c) => avg > 0 && c > avg * 1.05);
    const grocery = groceryCount(meals);
    const { recipes } = foodsIn(meals);
    const prepMin = recipes.reduce((s, r) => s + (r.recipe.minutes ?? 0), 0);
    const prepDay = days.find((d) => d.prep) ?? days[0];
    const prepName = prepDay ? dayLong(prepDay.date) : 'Sunday';
    const isRecipe = proposal.how === 'recipe';
    const sub = isRecipe ? `${planRecipe?.name ?? 'Your recipe'} for dinner` : proposal.how === 'build' ? 'built for you' : proposal.how === 'repeat' ? 'your usual week, shifted' : `${dayShort(proposal.from!)} pasted across`;
    const first = days[0];

    return (
      <View style={{ flex: 1, backgroundColor: k.bg }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: SCREEN_PAD, paddingTop: SPACE.sm, paddingBottom: 230 /* own geometry: scroll-end clearance */, gap: SPACE.md }}>
          <HeaderRow title="Your week" sub={`${range} · ${sub}`} onBack={isRecipe ? () => router.back() : leaveProposal} />

          {isRecipe && recipeDays.length > 1 && (
            <View style={{ gap: SPACE.sm }}>
              <Label text="Which dinners" />
              <Chips>
                {recipeDays.map((d) => {
                  const on = days.some((x) => x.date === d);
                  return (
                    <Chip
                      key={d}
                      label={`${dayShort(d)} ${dayNum(d)}`}
                      on={on}
                      height={44}
                      onPress={() => {
                        const next = on ? days.map((x) => x.date).filter((x) => x !== d) : [...days.map((x) => x.date), d];
                        if (next.length) recipeProposal(next);
                      }}
                      accessibilityLabel={`${dayLong(d)} dinner${on ? ', planned' : ''}`}
                    />
                  );
                })}
              </Chips>
            </View>
          )}
          {isRecipe && (() => {
            // A dinner that already had a plan gets replaced: say so, never silently.
            const replaced = days.flatMap((x) => {
              const dinner = dinnerOf(x.date);
              const was = dinner ? fromPlanned(kitchen.planned[x.date]?.[dinner.id] ?? [], kitchen.find, kitchen.recipes).filter((s) => s.recipeId !== planRecipe?.id) : [];
              return was.length ? [`${dayShort(x.date)}: ${was.map(sizedLabel).join(', ')}`] : [];
            });
            return replaced.length ? <Hint text={`Replaces the dinner already planned · ${replaced.join(' · ')}`} /> : null;
          })()}

          {!isRecipe && (
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            <StatTile value={fmtCal(avg)} unit="avg" label={highIdx >= 0 ? `${dayShort(days[highIdx].date)} runs higher on purpose` : 'same every day'} />
            <StatTile value={`+${grocery}`} label="grocery items" color={k.accent} />
            <StatTile value={prepMin ? String(prepMin) : '—'} unit={prepMin ? 'min' : undefined} label={`${prepName} prep`} />
          </View>
          )}

          {days.map((d) => {
            const dm = meals[d.date] ?? {};
            const picks = Object.values(dm).flat();
            const hasPre = d.meals.some((m) => m.kind === 'pre' && dm[m.id]?.length);
            const hasPost = d.meals.some((m) => m.kind === 'post' && dm[m.id]?.length);
            const used = picks.filter((x) => x.recipe).map((x) => x.recipe!.name);
            const openCal = d.eatOut ? d.meals.find((m) => m.id === d.eatOut)?.target.cal ?? 0 : 0;
            const line = d.training && d.trainingTime
              ? { text: `Training ${timeLabel(d.trainingTime)} · ${d.eatOut ? 'eat-out dinner left open' : 'bigger day'}`, color: A.gray }
              : d.eatOut
                ? { text: 'Eat-out dinner left open', color: A.amber }
                : { text: d.prep ? 'Rest · prep day' : 'Rest day', color: A.muted };
            const notes: string[] = [];
            if (hasPre && hasPost) notes.push('Carbs stacked before your session, protein right after.');
            else if (hasPost) notes.push('Protein right after the session.');
            if (d.eatOut) notes.push(`"Aim ~${fmtCal(openCal)}" is the calorie room left for the restaurant, so you know what to order.`);
            if (used.length) notes.push(`${[...new Set(used)].join(', ')} from your recipes.`);
            if (!notes.length) notes.push(n.hasTargets ? `Sized to ${fmtCal(dayCal(d))} cal across ${d.meals.length} meals.` : `${fmtCal(dayCal(d))} cal across ${d.meals.length} meals.`);
            const regular = d.meals.filter((m) => m.kind === 'regular');
            const last = regular[regular.length - 1]?.id;
            return (
              <View key={d.date} style={{ backgroundColor: k.card, borderWidth: 1, borderColor: k.line, borderRadius: RADIUS.lg, paddingTop: SPACE.lg, paddingHorizontal: 14 /* own geometry: room for the meal tiles row */, paddingBottom: SPACE.md, gap: SPACE.md }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, flex: 1 }}>
                    <View style={{ width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: k.tile, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontSize: 9.5 /* own geometry: 40 px day badge */, ...BOLD, color: A.muted }}>{dayShort(d.date).toUpperCase()}</Text>
                      <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white, lineHeight: 16 }}>{dayNum(d.date)}</Text>
                    </View>
                    <View style={{ gap: 1, flex: 1 }}>
                      <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>
                        {fmtCal(dayCal(d))}
                        <Text style={{ fontSize: SIZE.sm, color: A.muted, fontFamily: fonts.regular }}> cal</Text>
                      </Text>
                      <Text style={{ fontSize: SIZE.xs, ...BOLD, color: line.color }} numberOfLines={1}>{line.text}</Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                    {n.hasTargets && !isRecipe && (
                      <IconBtn size={36} label={`Redo ${dayLong(d.date)}`} onPress={() => run(d.date)}>
                        {busy === d.date ? <ShutterLoader size={16} /> : <Refresh size={14} color={k.white} />}
                      </IconBtn>
                    )}
                    {/* Opens that day's Food page (the Plate is retired, E4). Only today and past days:
                        logging on a later day would record food as eaten before the day exists (C3 #26). */}
                    {d.date <= today && (
                      <IconBtn size={36} name="edit" iconSize={14} label={`Open ${dayLong(d.date)} in Food`} onPress={() => router.push({ pathname: '/more/food', params: { date: d.date } })} />
                    )}
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                  {d.meals.map((m) => {
                    const xs = dm[m.id] ?? [];
                    const isOut = m.id === d.eatOut;
                    const recipe = xs.some((x) => x.recipe);
                    const color = isOut ? A.amber : m.kind === 'pre' ? MACRO_COLOR.c : m.kind === 'post' ? MACRO_COLOR.p : recipe ? k.accent : m.id === last ? A.gray : k.white;
                    const bordered = isOut || m.kind === 'pre' || m.kind === 'post' || recipe || (m.id === last && m.id !== d.eatOut && !isOut && false);
                    const names = isOut ? `Eating out · aim ~${fmtCal(m.target.cal)}` : xs.length ? xs.map(sizedLabel).join(', ') : 'Nothing picked';
                    return (
                      <View key={m.id} style={{ flex: 1, minWidth: 0, paddingVertical: SPACE.sm, paddingHorizontal: 9 /* own geometry: multi-up meal tile */, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 1, borderColor: bordered ? color : k.line2, gap: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 /* own geometry: multi-up meal tile */ }}>
                          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }} />
                          <Text style={{ fontSize: 11.5 /* own geometry: multi-up meal tile */, ...BOLD, color: k.white, flex: 1 }} numberOfLines={1}>{shortMeal(m.label)}</Text>
                        </View>
                        <Text style={{ fontSize: 10.5 /* own geometry: multi-up meal tile */, ...BOLD, color: A.muted, lineHeight: 13 }} numberOfLines={3}>{names}</Text>
                      </View>
                    );
                  })}
                </View>
                <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>{notes.join(' ')}</Text>
              </View>
            );
          })}

          {recipes.length > 0 && !isRecipe && (
            <Pressable
              onPress={() => router.push('/more/recipes')}
              accessibilityRole="button"
              accessibilityLabel="Open recipes"
              feel="dim"
              style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.lg, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 1, borderColor: k.accent }}
            >
              <View style={{ width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: k.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="clock" size={18} color={k.onAccent} strokeWidth={2.6} />
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>
                  {prepName} prep{prepMin ? ` · ${prepMin} min` : ''}
                </Text>
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }} numberOfLines={2}>
                  {recipes.map((r) => `${Math.round(r.servings)} ${r.recipe.name}`).join(' · ')}
                </Text>
              </View>
              <Chev size={16} />
            </Pressable>
          )}

          {error && (
            <View style={{ gap: SPACE.sm }}>
              <Hint text={error.text} />
              {error.paywall && <Btn kind="primary" label="See Pro" onPress={() => presentPaywall()} />}
            </View>
          )}
        </ScrollView>

        <Footer>
          <Btn kind="primary" size="xl" label={grocery ? `${isRecipe ? 'Approve' : 'Approve week'} · add ${grocery} to grocery` : isRecipe ? 'Approve' : 'Approve week'} onPress={() => approve()} />
          {!isRecipe && (
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            <Btn size="lg" label="Try another" onPress={leaveProposal} flex={1} />
            <Btn size="lg" label={`Approve only ${first ? dayShort(first.date) : 'one'}`} onPress={() => first && approve(first.date)} flex={1} disabled={!first} />
          </View>
          )}
        </Footer>
      </SafeAreaView>
      <FoodAiAskSheet ask={foodAi} />
      </View>
    );
  }

  // ═══════════════════════ Building: the week as a skeleton ═══════════════════════
  // Lab TFTeMJiRds2yS4eDcwo3Lk pick 3-B: straight to "Your week" while the AI writes it. The day
  // badges are real (they picked them); only what the AI is writing pulses. Same footer loader.
  if (busy === 'all') {
    return (
      <View style={{ flex: 1, backgroundColor: k.bg }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: SCREEN_PAD, paddingTop: SPACE.sm, paddingBottom: 230 /* own geometry: clears the footer, as the proposal */, gap: SPACE.md }}>
          <HeaderRow
            title="Your week"
            sub={`${range} · built for you`}
            onBack={() => {
              gen.current++; // drop the answer when it lands
              setBusy(null);
            }}
          />
          <WeekSkeleton dates={sorted} />
        </ScrollView>
        <Footer>
          <BusyRow color={A.muted} lines={[`Planning ${sorted.length} days…`, 'Matching your macros…', 'Picking foods you eat…']} />
          <Hint text="Nothing is saved until you approve the week" />
        </Footer>
      </SafeAreaView>
      </View>
    );
  }

  // ═════════════════════════════ Ask ═════════════════════════════
  const count = sorted.length;
  const diffRows: { id: string; dot: string; title: string; sub: string; on: boolean; onToggle: () => void }[] = [
    ...trainingDays.map((d) => ({
      id: `t-${d}`,
      dot: A.gray,
      title: `${dayLong(d)} · training ${training ? timeLabel(training.time) : ''}`.trim(),
      sub: 'bigger day, carbs around the session',
      on: !trainingOff.includes(d),
      onToggle: () => setTrainingOff((xs) => (xs.includes(d) ? xs.filter((x) => x !== d) : [...xs, d])),
    })),
    ...(n.hasTargets ? [{
      id: 'eatout',
      dot: A.amber,
      title: 'Eating out one night',
      sub: 'leave dinner open, plan the rest around it',
      on: eatOut,
      onToggle: () => setEatOut((v) => !v),
    }] : []),
    ...custom.map((c, i) => ({
      id: `c-${i}`,
      dot: k.white,
      title: c.text,
      sub: 'noted for the plan',
      on: c.on,
      onToggle: () => setCustom((xs) => xs.map((x, j) => (j === i ? { ...x, on: !x.on } : x))),
    })),
  ];

  return (
    <View style={{ flex: 1, backgroundColor: k.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" contentContainerStyle={{ paddingHorizontal: SCREEN_PAD, paddingTop: SPACE.sm, paddingBottom: 190 /* own geometry: scroll-end clearance */, gap: SPACE.md }} keyboardShouldPersistTaps="handled">
        <HeaderRow title="Plan the week" sub={`${range} · ${count} day${count === 1 ? '' : 's'} open`} onBack={() => router.back()} />

        <View style={{ gap: SPACE.sm }}>
          <Label text="Which days" />
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            {dates.map((d) => {
              const past = d < today;
              const on = picked.includes(d);
              return (
                <Pressable
                  key={d}
                  disabled={past}
                  onPress={() => {
                    haptic('light');
                    setPicked((p) => (on ? p.filter((x) => x !== d) : [...p, d]));
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on, disabled: past }}
                  accessibilityLabel={`${dayLong(d)} ${dayNum(d)}`}
                  style={{ flex: 1, height: 58, borderRadius: RADIUS.lg, backgroundColor: on ? k.accent : k.tile, borderBottomWidth: on ? 4 : 0, borderBottomColor: k.accentEdge, alignItems: 'center', justifyContent: 'center', gap: 2, opacity: past ? 0.45 : 1 }}
                >
                  <Text style={{ fontSize: 10.5 /* own geometry: seven-up day tile */, ...BOLD, color: on ? k.onAccent : A.muted }}>{dayShort(d).toUpperCase()}</Text>
                  <Text style={{ fontSize: SIZE.md, ...BOLD, color: on ? k.onAccent : A.gray }}>{dayNum(d)}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={{ gap: SPACE.sm }}>
          <Label text="How" />
          <OptionCard
            title="Build it for me"
            sub="From your pantry and recipes, sized to each day's training"
            on={how === 'build'}
            onPress={() => setHow('build')}
            icon={<Spark size={18} color={how === 'build' ? k.onAccent : k.white} />}
          />
          <OptionCard
            title="Repeat my usual week"
            sub={loggedDays.length > 1 ? `What you ate ${dayShort(loggedDays[loggedDays.length - 1])}–${dayShort(loggedDays[0])}, shifted to these days` : 'What you ate this week, shifted to these days'}
            on={how === 'repeat'}
            onPress={() => setHow('repeat')}
            icon={<Refresh size={18} color={how === 'repeat' ? k.onAccent : k.white} />}
          />
          <OptionCard title="Copy one day" sub="Pick a day and paste it across" on={how === 'copy'} onPress={() => setHow('copy')} icon={<Copy size={18} color={how === 'copy' ? k.onAccent : k.white} />}>
            {how === 'copy' && (
              <Chips>
                {loggedDays.length ? (
                  loggedDays.map((d) => <Chip key={d} label={d === today ? 'Today' : `${dayShort(d)} ${dayNum(d)}`} on={copyFrom === d} onPress={() => setCopyFrom(d)} height={34} />)
                ) : (
                  <Hint text="Nothing logged yet to copy" style={{ textAlign: 'left' }} />
                )}
              </Chips>
            )}
          </OptionCard>
        </View>

        <View style={{ gap: SPACE.sm }}>
          <Label text="Cooking style" />
          <Chips style={{ gap: SPACE.sm }}>
            <Chip label="Prep Sunday, eat all week" on={cooking === 'prep'} onPress={() => setCooking('prep')} />
            <Chip label="Cook each day" on={cooking === 'daily'} onPress={() => setCooking('daily')} />
            <Chip label="Mix" on={cooking === 'mix'} onPress={() => setCooking('mix')} />
          </Chips>
        </View>

        <View style={{ gap: SPACE.sm }}>
          <Label text="Variety" />
          <Chips style={{ gap: SPACE.sm }}>
            <Chip label="Same meals, less thinking" color="white" on={variety === 'same'} onPress={() => setVariety('same')} />
            <Chip label="Mix it up" color="white" on={variety === 'mix'} onPress={() => setVariety('mix')} />
            <Chip label="New recipe once" color="white" on={variety === 'new'} onPress={() => setVariety('new')} />
          </Chips>
        </View>

        <View style={{ gap: SPACE.sm }}>
          <Label text="Days that are different" />
          {diffRows.map((r) => (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 1, borderColor: k.line }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: r.dot }} />
              <View style={{ flex: 1, gap: 1 }}>
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>{r.title}</Text>
                <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>{r.sub}</Text>
              </View>
              <Toggle on={r.on} onToggle={r.onToggle} />
            </View>
          ))}
          {eatOutOn && sorted.length > 1 && (
            <Chips>
              {sorted.map((d) => (
                <Chip key={d} label={dayShort(d)} color={A.amber} on={eatOutDate === d} onPress={() => setEatOutDay(d)} height={34} />
              ))}
            </Chips>
          )}
          {adding ? (
            <NoteBox
              minHeight={56}
              corner={
                <CornerBtn
                  name="plus"
                  label="Add this day"
                  onPress={() => {
                    const t = customText.trim();
                    if (t) setCustom((xs) => [...xs, { text: t, on: true }]);
                    setCustomText('');
                    setAdding(false);
                  }}
                />
              }
            >
              <AppTextInput
                value={customText}
                onChangeText={setCustomText}
                autoFocus
                maxLength={80}
                placeholder='"Thursday · late shift"'
                placeholderTextColor={A.dim}
                style={{ fontSize: SIZE.md, ...BOLD, color: k.white, padding: 0, lineHeight: 20 }}
              />
            </NoteBox>
          ) : (
            <Chips>
              <Chip label="+ add" onPress={() => setAdding(true)} height={34} />
            </Chips>
          )}
        </View>

        <NoteBox corner={mic}>
          <AppTextInput
            value={notes}
            onChangeText={setNotes}
            multiline
            maxLength={300}
            placeholder={'Anything for these days? "Family dinner Sunday" · "No fish"'}
            placeholderTextColor={A.dim}
            style={{ fontSize: SIZE.md, ...BOLD, color: k.white, lineHeight: 20, padding: 0, minHeight: 48, textAlignVertical: 'top' }}
          />
        </NoteBox>
        {voiceHint && <Hint text="Voice is coming" />}

        {error && (
          <View style={{ gap: SPACE.sm }}>
            <Hint text={error.text} />
            {error.paywall && <Btn kind="primary" label="See Pro" onPress={() => presentPaywall()} />}
          </View>
        )}
      </ScrollView>

      <Footer>
        <Btn kind="primary" size="xl" left={sellPro ? undefined : star} label={sellPro ? 'Unlock with Pro' : `Plan ${count} day${count === 1 ? '' : 's'}`} onPress={() => run()} disabled={!count} />
        <Hint text="Nothing is saved until you approve the week" />
      </Footer>
    </SafeAreaView>
    <FoodAiAskSheet ask={foodAi} />
    </View>
  );
}

/** The canvas's sub-screen header with the Pro chip at right. */
function HeaderRow({ title, sub, onBack }: { title: string; sub: string; onBack: () => void }) {
  const k = useKit();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <IconBtn name="chevL" label="Back" onPress={onBack} iconSize={16} />
      <View style={{ alignItems: 'center', gap: 2, flex: 1, paddingHorizontal: SPACE.sm }}>
        <Text style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.6, lineHeight: 24 }} numberOfLines={1}>{title}</Text>
        <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }} numberOfLines={1}>{sub}</Text>
      </View>
      <ProTag />
    </View>
  );
}

/** "2,250 avg / Sat runs higher on purpose" — the proposal's three stat tiles. */
function StatTile({ value, unit, label, color }: { value: string; unit?: string; label: string; color?: string }) {
  const k = useKit();
  return (
    <View style={{ flex: 1, gap: 2, paddingVertical: SPACE.md, paddingHorizontal: 14 /* own geometry: three-up stat tile */, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 1, borderColor: k.line }}>
      <Text style={{ fontSize: 17 /* own geometry: three-up stat tile, calories never shrink */, ...MONO, color: color ?? k.white }} numberOfLines={1}>
        {value}
        {unit ? <Text style={{ fontSize: 10.5 /* own geometry: three-up stat tile */, ...BOLD, color: A.muted }}> {unit}</Text> : null}
      </Text>
      <Text style={{ fontSize: 10.5 /* own geometry: three-up stat tile */, ...BOLD, color: A.muted }} numberOfLines={2}>{label}</Text>
    </View>
  );
}

/**
 * The proposal's shape before it exists: three stat tiles and one card per picked day, with the
 * real day badge and pulsing bars where the AI's numbers and meals will land. A pulse (opacity
 * 0.55 to 0.9), never a shimmer: the app has no moving glow. Reduce Motion: still, at 0.7.
 */
function WeekSkeleton({ dates }: { dates: string[] }) {
  const k = useKit();
  const reduced = useReducedMotion();
  const o = useSharedValue(reduced ? 0.7 : 0.55);
  useEffect(() => {
    if (reduced) return;
    o.value = withRepeat(withTiming(0.9, { duration: 1040, easing: Easing.inOut(Easing.ease) }), -1, true);
    return () => cancelAnimation(o);
  }, [o, reduced]);
  const pulse = useAnimatedStyle(() => ({ opacity: o.value }));
  const bar = (width: `${number}%`, tall = true) => (
    <View style={{ height: tall ? 12 : 10, width, borderRadius: tall ? 6 : 5, backgroundColor: k.colors.sub }} />
  );
  return (
    <View style={{ gap: SPACE.md }} accessibilityRole="progressbar" accessibilityLabel="Building your week">
      <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
        {(['70%', '50%', '40%'] as const).map((w) => (
          <Animated.View key={w} style={[{ flex: 1, gap: SPACE.sm, paddingVertical: SPACE.md, paddingHorizontal: 14 /* own geometry: three-up stat tile */, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 1, borderColor: k.line }, pulse]}>
            {bar(w)}
            {bar('85%', false)}
          </Animated.View>
        ))}
      </View>
      {dates.map((d, i) => (
        <View key={d} style={{ backgroundColor: k.card, borderWidth: 1, borderColor: k.line, borderRadius: RADIUS.lg, paddingTop: SPACE.lg, paddingHorizontal: 14 /* own geometry: room for the meal tiles row */, paddingBottom: SPACE.md, gap: SPACE.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
            <View style={{ width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: k.tile, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 9.5 /* own geometry: 40 px day badge */, ...BOLD, color: A.muted }}>{dayShort(d).toUpperCase()}</Text>
              <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white, lineHeight: 16 }}>{dayNum(d)}</Text>
            </View>
            <Animated.View style={[{ flex: 1, gap: SPACE.sm }, pulse]}>
              {bar(`${38 + (i % 3) * 6}%`)}
              {bar(`${64 - (i % 3) * 8}%`, false)}
            </Animated.View>
          </View>
          <Animated.View style={[{ flexDirection: 'row', gap: 6 /* own geometry: the proposal's meal tile row */ }, pulse]}>
            {[0, 1, 2].map((m) => (
              <View key={m} style={{ flex: 1, height: 54 /* own geometry: a meal tile's height */, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 1, borderColor: k.line2 }} />
            ))}
          </Animated.View>
        </View>
      ))}
    </View>
  );
}

// Keep the portion helper referenced for the light-food rule used by Fill; the
// week tiles only need names, so nothing else from foods.ts is used here.
void portionMult;
