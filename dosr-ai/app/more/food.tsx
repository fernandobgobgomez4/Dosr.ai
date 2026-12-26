// Nutrition v2 — Today, built to Alex's canvas (Column artboard) from the kit.
// Replaced the old Food page (deleted 11-21 with the food audit).
//
// Top to bottom: the date + "Nutrition" + Today/Plan, Home's Q and J cards (a tap logs, in place), the day's
// calories and macros in one strip (a tap opens the whole day), then the day's meals with the next one outlined (a logged one opens its full picture,
// MealSheet C3; an empty one opens Quick log on it), the planned-meal block, and fine-tune as one line.
// Kept: past-day arrows (folded into the date line), win feedback.
import React, { useEffect, useRef, useState } from 'react';
import { currentMeal, mealByStatus } from '../../components/home/HandSheets';
import { AppState, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { A, BOLD, MONO as MONO_TEXT, Btn, Chev, Fraction, IconBtn, inkOn, round, useKit } from '../../components/nutrition/kit';
import { Sticker, stickerFor } from '../../components/nutrition/plate';
import { DayStrip } from '../../components/nutrition/DayStrip';
import { usePageHand } from '../../components/home/pageHand';
import { foodFace, waterFace } from '../../components/home/handParts';
import { fromCard } from '../../components/home/TodayHand';
import { WaterLite } from '../../components/home/lite/WaterLite';
import { usePour } from '../../components/water/pour';
import { MealSheet } from '../../components/nutrition/MealSheet';
import { useNutritionOnboarded, useOnboardingCardHidden } from '../../components/nutrition/onboarding/state';
import { dominantMacro, timeLabel, useNutrition, ZERO, type LoggedItem, type MealState } from '../../lib/nutritionPlan';
import { FoodSheet } from '../../components/nutrition/FoodSheet';
import { swapServings } from '../../lib/quickParse';
import { daysBetween, localDateStr, parseLocalDate, shiftDays } from '../../lib/dates';
import { haptic } from '../../lib/haptics';
import { undoable } from '../../lib/dialogs';
import { useWater } from '../../lib/water';
import { useKitchen } from '../../lib/kitchen';
import { fromPlanned, logSized, sizedLabel, sumSized } from '../../lib/nutritionAi';
import { useWinFeedback } from '../../components/winFeedback';
import { SplitHeader } from '../../components/SplitHeader';
import { RADIUS, TYPE, SPACE, SIZE, partColors, TEXT_SCALE_CAP } from '../../lib/theme';
import { PartScope, useTheme } from '../../lib/ThemeContext';
import { Backdrop } from '../../components/Backdrop';
import { MOTION } from '../../lib/motion';
import { QuickLogSheet } from '../../components/nutrition/QuickLogSheet';
import { FirstOpenAsk } from '../../components/FirstOpenAsk';
import { PaceUpdateNote } from '../../components/nutrition/PaceUpdateNote';

// The Food page wears food amber (E20: the domain owns its colour).
export default function NutritionToday() {
  return (
    <PartScope part="food">
      <NutritionTodayInner />
    </PartScope>
  );
}
function NutritionTodayInner() {
  const router = useRouter();
  const k = useKit();
  const { accentKey } = useTheme();
  const insets = useSafeAreaInsets();
  // The day being viewed — today by default, back through past days with the arrows.
  const todayStr = localDateStr();
  // ?date=YYYY-MM-DD (Plan the week's pencil, Week): open on that day when it's a real day up to today.
  const { date: dateParam } = useLocalSearchParams<{ date?: string }>();
  const startDate = typeof dateParam === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) && dateParam <= todayStr ? dateParam : null;
  const [viewDate, setViewDate] = useState(startDate ?? todayStr);
  // A new ?date while this screen is still mounted moves to that day.
  useEffect(() => {
    if (startDate) setViewDate(startDate);
  }, [startDate]);
  // Log food opens the one Quick log sheet here, on the day being viewed (on a meal, from an empty meal row).
  const [logging, setLogging] = useState<{ meal?: string }>({});
  // The logged meal whose full picture is open (by id, so it follows the live data).
  const [shown, setShown] = useState<string | null>(null);
  // A logged food being swapped through search (E11, MealSheet's "Search every food"): its meal reopens after.
  const [swapping, setSwapping] = useState<LoggedItem | null>(null);
  // Another day = another meal list: a sheet left open on the old day must not reopen later.
  // The whole day's nutrients (E5): the Q card opens the meal sheet over every log of the day.
  const [dayOpen, setDayOpen] = useState(false);
  useEffect(() => {
    setShown(null);
    setDayOpen(false);
  }, [viewDate]);
  // Quick log waits for the meal sheet to slide away (see onAdd); cancelled if the screen goes.
  const addTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (addTimer.current) clearTimeout(addTimer.current);
  }, []);
  // Left open past midnight: whoever was on "today" moves to the new today when the app comes back
  // (a past day being looked at stays put). Coming back also re-renders, so the pace line catches up.
  const lastToday = useRef(todayStr);
  const lastPlanLog = useRef(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      const t = localDateStr();
      setViewDate((v) => (v === lastToday.current ? t : v));
      lastToday.current = t;
    });
    return () => sub.remove();
  }, []);
  const n = useNutrition(viewDate);
  const { targets, eaten, meals, expectedCal, paced } = n;
  const past = !n.isToday;
  const dateLine = parseLocalDate(viewDate).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  const dayWord = !past ? 'today' : daysBetween(viewDate, todayStr) === 1 ? 'yesterday' : parseLocalDate(viewDate).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const [onboarded] = useNutritionOnboarded();
  const [cardHidden, setCardHidden] = useOnboardingCardHidden();

  // ── Calories ──
  const diff = eaten.cal - expectedCal;
  const paceWord =
    eaten.cal >= targets.cal && targets.cal > 0
      ? eaten.cal > targets.cal * 1.05
        ? 'Over target'
        : 'Target hit'
      : past
        ? 'Under target'
        : diff < -60
          ? paced ? 'Behind' : 'First day'
          : diff > 150
            ? 'Ahead'
            : 'On pace';
  // Behind / over in red: amber is food's own colour now, so it can't also be the warning (E21/E22).
  const paceColor = paceWord === 'Behind' || paceWord === 'Over target' ? A.red : k.white;
  const doneLabels = meals.filter((m) => m.items.length > 0).map((m) => m.label);
  const loggedLine = doneLabels.length ? `${doneLabels.join(' · ')} logged` : 'Nothing logged yet';

  // ── The meal card: the now/next meal; the last one when everything is done ──
  // The plan's now / up-next meal (its label says Now / Up next), not the clock's logging pick: at
  // 10:30 Lunch is up next, though a log then lands on the snack (12-07). Past days: as the loggers.
  const up: MealState | undefined = past ? currentMeal(meals, false) : mealByStatus(meals);
  // E11 (his D7 pick A1, "Next meal leads"): today, the next meal with nothing in it yet leads the page with one
  // button that logs to it. "Log food" used to open on the clock's meal even when that one was already logged.
  const nextMeal = !past
    ? meals.find((m) => m.items.length === 0 && (m.status === 'now' || m.status === 'next')) ?? meals.find((m) => m.items.length === 0 && m.status !== 'missed')
    : undefined;
  // The meal the clock says it is, when it already has food: a second plate goes there ("Still eating?").
  const clockNow = !past ? currentMeal(meals, true) : undefined;
  const stillEating = clockNow && nextMeal && clockNow.id !== nextMeal.id && clockNow.items.length > 0 ? clockNow : undefined;
  const foodColor = partColors(accentKey).food;
  const shownMeal = shown ? meals.find((m) => m.id === shown && m.items.length > 0) : undefined;
  // Its last food stepped to zero: the sheet closes for good, so a later log to that meal
  // (Quick log, Undo) doesn't pop it open again by itself.
  useEffect(() => {
    if (shown && !shownMeal) setShown(null);
  }, [shown, shownMeal]);

  // Plan the week (Part 5): what's planned for the up-next meal, until it's logged.
  const kitchen = useKitchen();
  const win = useWinFeedback();
  const plannedUp = up && !past && up.items.length === 0 ? fromPlanned(kitchen.planned[viewDate]?.[up.id] ?? [], kitchen.find, kitchen.recipes) : [];
  const logPlan = () => {
    if (!up) return;
    // A double tap would put the meal in twice: ignore a second tap within 1.5 s.
    if (Date.now() - lastPlanLog.current < 1500) return;
    lastPlanLog.current = Date.now();
    logSized(plannedUp, up.id, n.addFood, kitchen.find);
    win.small({ title: `${up.label} logged`, icon: 'flame' });
  };

  // ── Water ──
  const w = useWater();
  // A past day is judged by the goal it had (rest or training), not today's (C3 #17).
  const pastWater = past ? { oz: w.history[viewDate], goalOz: w.goalFor(viewDate) } : undefined;
  const pour = usePour(w.totalOz);
  const oz = past ? pastWater?.oz ?? 0 : w.totalOz;
  const goalOz = past ? pastWater?.goalOz ?? 0 : w.goalOz;
  const steps = (w.plan.buttons ?? []).map((b) => b.oz).filter((x) => x > 0);
  const water = waterFace(oz, goalOz, w.plan.units, steps.length ? Math.min(...steps) : 8);
  const page = usePageHand([
    foodFace(meals, eaten, targets, n.hasTargets),
    // A past day's water can't be logged, so its card doesn't offer to.
    { ...water, label: past && !water.done ? 'See water' : water.label, instead: past ? () => router.push('/more/water') : undefined, onHold: () => router.push('/more/water') },
  ]);
  /** Every way to log food here is the Q card, opened on that meal. */
  const logFood = (meal?: string) => {
    setLogging({ meal });
    fromCard('food', () => {});
  };

  const dayArrow = (dir: 'l' | 'r') => {
    const off = dir === 'r' && !past;
    return (
      <Pressable
        onPress={() => {
          if (off) return;
          haptic('light');
          setViewDate((d) => shiftDays(dir === 'l' ? -1 : 1, parseLocalDate(d)));
        }}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={dir === 'l' ? 'Previous day' : 'Next day'}
        accessibilityState={{ disabled: off }}
        style={{ width: 26, height: 26, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.25 : 1 }}
      >
        <Chev dir={dir} size={12} color={A.muted} />
      </Pressable>
    );
  };

  // ── Food Today (L2 option A, E22): the Q and J cards held at the top, the meals below ──
  const mealList = meals.length > 0 ? (
    <View style={{ gap: SPACE.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 2 }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: foodColor }}>{past ? `Meals · ${dayWord}` : "Today's meals"}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...MONO_TEXT, color: A.muted }}>{doneLabels.length} of {meals.length}</Text>
      </View>
      {/* A logged meal opens its full picture (MealSheet); an empty one opens Quick log on it. The next one is outlined. */}
      {meals.map((m) => (
        <MealRow key={m.id} meal={m} hasTargets={n.hasTargets} next={m.id === nextMeal?.id ? foodColor : undefined} onPress={() => (m.items.length ? setShown(m.id) : logFood(m.id))} />
      ))}
      {stillEating && (
        <Pressable onPress={() => logFood(stillEating.id)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
            Still eating? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: foodColor }}>Add to {stillEating.label.toLowerCase()}</Text>
          </Text>
        </Pressable>
      )}
      {/* Planned for the up-next meal (Plan the week): log it in one tap, or change it in Quick log */}
      {up && plannedUp.length > 0 && (
        <View style={{ gap: SPACE.sm, paddingTop: SPACE.xs }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 19, ...BOLD, color: k.text }} numberOfLines={2}>
            Planned for {up.label.toLowerCase()} · {round(sumSized(plannedUp).cal)} cal · {plannedUp.map(sizedLabel).join(' · ')}
          </Text>
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            <Btn label="Log the plan" kind="color" color={foodColor} textColor={inkOn(foodColor)} size="lg" flex={1} onPress={logPlan} />
            <Btn label="Change it" size="lg" flex={1} onPress={() => logFood(up.id)} />
          </View>
        </View>
      )}
    </View>
  ) : null;
  // Fine-tune, one quiet line under the meals (C58). Gone once the builder is done or past days; Plan › Goals keeps it.
  const fineTuneLine = n.hasTargets && !onboarded && !cardHidden && !past && (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.xs }}>
      <Pressable onPress={() => router.push('/more/nutrition-onboarding')} accessibilityRole="link" accessibilityLabel="Fine-tune meal times and sizes, about 2 minutes" style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
        {/* D12: a brighter star (his ask): the filled spark, a size up, in the food colour. */}
        <Icon name="spark" filled size={18} color={foodColor} />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Fine-tune meal times and sizes · <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: foodColor }}>2 min</Text></Text>
      </Pressable>
      <IconBtn name="x" label="Hide this. You can fine-tune your meals from Plan, Goals, any time" size={44} iconSize={11} onPress={() => setCardHidden(true)} />
    </View>
  );

  return (
    // Insets from context, not <SafeAreaView>: that one measures after its first frame, so a
    // freshly pushed screen drew without the notch gap and jumped (Today -> Plan, Alex 1.0.5).
    // k.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the ScrollView, so it never scrolls with it.
    <View style={{ flex: 1, backgroundColor: k.bg }}>
    <Backdrop />
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20 /* own geometry: screen gutter */, paddingTop: SPACE.md, paddingBottom: 40 /* own geometry: scroll-end clearance */, gap: SPACE.lg }} showsVerticalScrollIndicator={false}>
        {/* Header — the shared split header (11-08); the past-day arrows sit around the date */}
        <SplitHeader
          kicker={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
              {dayArrow('l')}
              <Pressable onPress={() => setViewDate(todayStr)} accessibilityRole="button" accessibilityLabel="Back to today" disabled={!past}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: past ? k.white : A.muted }}>{dateLine}</Text>
              </Pressable>
              {dayArrow('r')}
            </View>
          }
          title="Nutrition"
          onBack={() => router.back()}
          group="nutrition"
          options={[
            { id: 'today', label: 'Today', icon: 'cal' },
            { id: 'plan', label: 'Plan', icon: 'book' },
          ]}
          value="today"
          onChange={(v) => v === 'plan' && router.push('/more/nutrition-plan')}
        />
        {/* E6: setup no longer asks food level; Food asks once. */}
        <FirstOpenAsk ask="food" />
        {/* The Q and J cards, as on Home: a tap opens Quick log or Water in place (12-26). A past day's water is only read. */}
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: SPACE.lg }}>
          {page.hand('food')}
          {page.hand('water')}
        </View>
        <DayStrip eaten={eaten} targets={targets} hasTargets={n.hasTargets} kicker={paceWord} kickerColor={paceColor} onOpen={n.items.length ? () => setDayOpen(true) : undefined} />
        {/* D6: once, for people whose target moved with the body-weight pace. */}
        {!past && <PaceUpdateNote color={foodColor} changed={n.paceChanged} oldCal={n.oldCal} newCal={targets.cal} phase={n.plan.phase} onAccept={n.acceptPace} />}

        {/* No targets yet (a new account): what they ate, and where targets come from. Never the app's defaults. */}
        {!n.hasTargets && (
          <Pressable onPress={() => router.push('/more/nutrition-onboarding')} accessibilityRole="link" accessibilityLabel="Build your plan to get your targets" hitSlop={10} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
              {loggedLine} · <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: foodColor }}>build your plan</Text> to get your targets
            </Text>
          </Pressable>
        )}

        {mealList}
        {fineTuneLine}
      </ScrollView>
    </View>
    {dayOpen && <MealSheet meal={{ label: past ? dateLine : 'Today', items: n.items, eaten }} onClose={() => setDayOpen(false)} />}
    {shownMeal && (
      <MealSheet
        meal={shownMeal}
        onClose={() => setShown(null)}
        onAdd={() => {
          const id = shownMeal.id;
          setShown(null);
          // iOS drops a Modal presented while another is still sliding away: wait for this one to go.
          if (addTimer.current) clearTimeout(addTimer.current);
          addTimer.current = setTimeout(() => logFood(id), MOTION.duration.page);
        }}
        setServings={n.setServings}
        restoreLog={n.restoreLog}
        swapFood={n.swapFood}
        putLog={n.putLog}
        onSearchSwap={(item) => {
          setShown(null);
          if (addTimer.current) clearTimeout(addTimer.current);
          addTimer.current = setTimeout(() => setSwapping(item), MOTION.duration.page);
        }}
      />
    )}
    {swapping && (
      <FoodSheet
        mealLabel={meals.find((m) => m.id === swapping.log.meal)?.label ?? 'Meal'}
        macro={dominantMacro(swapping.food)}
        target={ZERO}
        eaten={ZERO}
        recent={n.recentFoods}
        favorites={n.favorites}
        addLabel="Use this"
        query={swapping.food.name}
        // The amount eaten stays, as a tap on one of the three swaps does (grams when both weigh).
        sizeOf={(f) => swapServings(swapping.food, swapping.log.servings, f)}
        onClose={() => {
          const meal = swapping.log.meal;
          setSwapping(null);
          if (addTimer.current) clearTimeout(addTimer.current);
          addTimer.current = setTimeout(() => setShown(meal), MOTION.duration.page);
        }}
        onAdd={(food, servings) => {
          const was = swapping.log;
          n.swapFood(was, food, servings);
          undoable({ label: `Swapped to ${food.name}`, restore: () => n.putLog(was) });
          setSwapping(null);
          if (addTimer.current) clearTimeout(addTimer.current);
          addTimer.current = setTimeout(() => setShown(was.meal), MOTION.duration.page);
        }}
      />
    )}
    {page.ghost}
    {page.open === 'food' && <QuickLogSheet above={page.above()} date={past ? viewDate : undefined} meal={logging.meal} onClose={() => page.close(() => setLogging({}))} />}
    {page.open === 'water' && <WaterLite above={page.above({ level: pour.level, amp: pour.amp, goalOz: w.goalOz, units: w.plan.units })} pour={pour} onClose={() => page.close()} />}
    </View>
  );
}

/** One meal on the page (D5): its first food's sticker or an empty ring, the foods or its time, cal. */
function MealRow({ meal: m, hasTargets, onPress, next }: { meal: MealState; hasTargets: boolean; onPress: () => void; next?: string }) {
  const k = useKit();
  const logged = m.items.length > 0;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={logged ? `${m.label}, ${round(m.eaten.cal)} calories, open` : `${m.label}, nothing yet, log food`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 60, paddingHorizontal: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile, ...(next ? { borderWidth: 1.5, borderColor: next, backgroundColor: k.card } : null) }}
    >
      <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
        {logged ? (
          <Sticker id={stickerFor(m.items[0].food, m.items[0].macro)} size={40} />
        ) : (
          next ? (
          <View style={{ width: 30, height: 30, borderRadius: RADIUS.pill, borderWidth: 1.5, borderColor: next, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={14} color={next} strokeWidth={2.6} /></View>
        ) : (
          <View style={{ width: 30, height: 30, borderRadius: RADIUS.pill, borderWidth: 1.5, borderStyle: 'dashed', borderColor: k.line }} />
        )
        )}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>{m.label}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, ...BOLD, color: next && !logged ? next : A.muted }} numberOfLines={1}>
          {logged ? m.items.map((i) => i.food.name).join(' · ') : next ? `Up next · ${timeLabel(m.time)} · tap to log` : `${timeLabel(m.time)} · nothing yet`}
        </Text>
      </View>
      {hasTargets ? (
        <Fraction value={round(m.eaten.cal)} goal={round(m.target.cal)} color={logged ? k.white : A.muted} size={13} />
      ) : (
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...MONO_TEXT, color: logged ? k.white : A.muted }}>{round(m.eaten.cal)}</Text>
      )}
      <Chev size={13} color={A.muted} />
    </Pressable>
  );
}
