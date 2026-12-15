// Nutrition v2 — Today, built to Alex's canvas (Column artboard) from the kit.
// Replaced the old Food page (deleted 11-21 with the food audit).
//
// Top to bottom: the date + "Nutrition" + Today/Plan, the Q card opened up (DayTop, D5 12-08:
// calories eaten/target, macros as grams to go), the J card opened up right under it (JackTop, water
// lab B1 12-08: pace in words, + Glass / + Bottle, opens Water), Log food, the day's meals (a logged
// one opens its full picture, MealSheet C3; an empty one opens Quick log on it). Kept: past-day arrows (folded into the date line),
// the planned-meal "Log the plan" block, win feedback. The Plate is gone from this page (12-08).
import React, { useEffect, useRef, useState } from 'react';
import { currentMeal, mealByStatus } from '../../components/home/HandSheets';
import { AppState, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { A, BOLD, MONO as MONO_TEXT, Btn, Card, Chev, Fraction, IconBtn, round, useKit } from '../../components/nutrition/kit';
import { Sticker, stickerFor } from '../../components/nutrition/plate';
import { DayTop } from '../../components/nutrition/DayTop';
import { JackTop } from '../../components/water/WaterJack';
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
import { RADIUS, TYPE, SPACE, SIZE, partColors } from '../../lib/theme';
import { PartScope, useTheme } from '../../lib/ThemeContext';
import { Backdrop } from '../../components/Backdrop';
import { MOTION } from '../../lib/motion';
import { QuickLogSheet } from '../../components/nutrition/QuickLogSheet';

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
  const [logging, setLogging] = useState<{ meal?: string } | null>(null);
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
  const { targets, eaten, meals, expectedCal } = n;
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
          ? 'Behind'
          : diff > 150
            ? 'Ahead'
            : 'On pace';
  const paceColor = paceWord === 'Behind' || paceWord === 'Over target' ? A.amber : k.accent;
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
  // One primary button on the page (E12): a plan for the up-next meal goes inside its Up next card; a plan for
  // another meal stays in the Meals card as a plain button.
  const planInCard = !!nextMeal && !!up && up.id === nextMeal.id && plannedUp.length > 0;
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
  const logWater = (oz: number) => {
    w.log(oz);
    haptic('success');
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
                <Text style={{ ...TYPE.kicker, color: past ? k.white : A.muted }}>{dateLine}</Text>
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

        {/* TOP: the Home Q card, opened up (D5, 12-08) */}
        <DayTop past={past} eaten={eaten} targets={targets} hasTargets={n.hasTargets} kicker={n.hasTargets ? paceWord : past ? `Calories · ${dayWord}` : 'Calories today'} kickerColor={n.hasTargets ? paceColor : A.muted} onPress={() => (n.items.length ? setDayOpen(true) : setLogging({}))} pressLabel={n.items.length ? "Open the day's nutrients" : 'Log food'} />

        {/* WATER, right under the Queen (water lab B1, 12-08): the most frequent log on the page, so not last */}
        <JackTop w={w} pastDay={pastWater} onLog={logWater} onOpen={() => router.push('/more/water')} />

        {/* No targets yet (a new account): what they ate, and where targets come from. Never the app's defaults. */}
        {!n.hasTargets && (
          <Pressable onPress={() => router.push('/more/nutrition-onboarding')} accessibilityRole="link" accessibilityLabel="Build your plan to get your targets" hitSlop={10} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
              {loggedLine} · <Text style={{ color: k.accent }}>build your plan</Text> to get your targets
            </Text>
          </Pressable>
        )}

        {/* Log food, right under the numbers (Fernando 11-18): people open Food to log. Inside, they type, snap, scan or say it. */}
        {nextMeal ? (
          <Card border={foodColor} pad={16} style={{ gap: SPACE.md }}>
            <View style={{ gap: 2 }}>
              <Text style={{ ...TYPE.kicker, color: foodColor }}>Up next · {timeLabel(nextMeal.time)}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: SPACE.md }}>
                <Text style={{ fontSize: SIZE.xxl, ...BOLD, color: k.white, letterSpacing: -0.6, flexShrink: 1 }} numberOfLines={1}>{nextMeal.label}</Text>
                {n.hasTargets && (
                  <Text style={{ fontSize: SIZE.md, ...MONO_TEXT, color: k.white }}>
                    {round(nextMeal.target.cal)}
                    <Text style={{ color: A.muted, fontSize: SIZE.sm }}> cal</Text>
                  </Text>
                )}
              </View>
            </View>
            {planInCard ? (
              <>
                <Text style={{ fontSize: SIZE.sm, lineHeight: 19, ...BOLD, color: k.text }} numberOfLines={2}>
                  Planned · {plannedUp.map(sizedLabel).join(' · ')}
                </Text>
                <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                  <Btn label="Log the plan" kind="primary" size="lg" flex={1} onPress={logPlan} />
                  <Btn label="Change it" size="lg" flex={1} onPress={() => setLogging({ meal: nextMeal.id })} />
                </View>
              </>
            ) : (
              <Btn label={`Log ${nextMeal.label.toLowerCase()}`} kind="primary" size="lg" onPress={() => setLogging({ meal: nextMeal.id })} left={<Icon name="edit" size={15} color={k.onAccent} strokeWidth={2.4} />} />
            )}
            {stillEating && (
              <Pressable onPress={() => setLogging({ meal: stillEating.id })} accessibilityRole="button" hitSlop={8} style={{ minHeight: 32, justifyContent: 'center', alignItems: 'center' }}>
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
                  Still eating? <Text style={{ color: k.accent }}>Add to {stillEating.label.toLowerCase()}</Text>
                </Text>
              </Pressable>
            )}
          </Card>
        ) : (
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            <Btn label="Log food" size="lg" flex={1} left={<Icon name="edit" size={15} color={k.accent} strokeWidth={2.4} />} onPress={() => setLogging({})} />
          </View>
        )}

        {/* Fine-tune your meals (12-05, lab WVVZpbZvfs9zSWB5VW9Fv9): the food builder, moved out of onboarding.
            Onboarding's plan sets the targets; this tunes meals and water around them. A suggestion under the
            numbers, not the first thing on the page (11-18). Gone once the builder is done or the card is
            closed; Plan › Goals still links to it. */}
        {!onboarded && !cardHidden && !past && (
          <Card border={k.accent} pad={16} onPress={() => router.push('/more/nutrition-onboarding')} accessibilityLabel="Fine-tune your meals" style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
            <View style={{ width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: k.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="spark" size={18} color={k.onAccent} strokeWidth={2.4} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>Fine-tune your meals</Text>
              <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }}>{n.hasTargets ? 'Meal times, sizes and water · a few minutes' : 'Targets, meals and water · a few minutes'}</Text>
            </View>
            <IconBtn name="x" label="Hide this card. You can set up your plan from Plan, Goals, any time" size={34} iconSize={12} onPress={() => setCardHidden(true)} />
          </Card>
        )}

        {/* MEALS (D5): a logged meal opens its full picture (MealSheet); an empty one opens Quick log on it */}
        {meals.length > 0 && (
          <Card style={{ gap: SPACE.sm }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>{nextMeal ? `${doneLabels.length} of ${meals.length} meals · ${dayWord}` : `Meals · ${dayWord}`}</Text>
            {/* The up-next meal leads above, so it isn't listed twice */}
            {meals.filter((m) => m.id !== nextMeal?.id).map((m) => (
              <MealRow key={m.id} meal={m} hasTargets={n.hasTargets} onPress={() => (m.items.length ? setShown(m.id) : setLogging({ meal: m.id }))} />
            ))}
            {/* Planned for the up-next meal (Plan the week): log it in one tap, or change it in Quick log */}
            {up && plannedUp.length > 0 && !planInCard && (
              <View style={{ gap: SPACE.sm, paddingTop: SPACE.sm }}>
                <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
                  Planned for {up.label.toLowerCase()} · {round(sumSized(plannedUp).cal)} cal
                </Text>
                <Text style={{ fontSize: SIZE.sm, lineHeight: 19, ...BOLD, color: k.text }} numberOfLines={2}>
                  {plannedUp.map(sizedLabel).join(' · ')}
                </Text>
                <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                  {/* The Up next card holds the page's one primary button when it's showing */}
                  <Btn label="Log the plan" kind={nextMeal ? undefined : 'primary'} size="lg" flex={1} onPress={logPlan} />
                  <Btn label="Change it" size="lg" flex={1} onPress={() => setLogging({ meal: up.id })} />
                </View>
              </View>
            )}
          </Card>
        )}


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
          addTimer.current = setTimeout(() => setLogging({ meal: id }), MOTION.duration.page);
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
    {logging && <QuickLogSheet date={past ? viewDate : undefined} meal={logging.meal} onClose={() => setLogging(null)} />}
    </View>
  );
}

/** One meal on the page (D5): its first food's sticker or an empty ring, the foods or its time, cal. */
function MealRow({ meal: m, hasTargets, onPress }: { meal: MealState; hasTargets: boolean; onPress: () => void }) {
  const k = useKit();
  const logged = m.items.length > 0;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={logged ? `${m.label}, ${round(m.eaten.cal)} calories, open` : `${m.label}, nothing yet, log food`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 60, paddingHorizontal: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.tile }}
    >
      <View style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
        {logged ? (
          <Sticker id={stickerFor(m.items[0].food, m.items[0].macro)} size={40} />
        ) : (
          <View style={{ width: 30, height: 30, borderRadius: RADIUS.pill, borderWidth: 1.5, borderStyle: 'dashed', borderColor: k.line }} />
        )}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }} numberOfLines={1}>{m.label}</Text>
        <Text style={{ fontSize: SIZE.xs, ...BOLD, color: A.muted }} numberOfLines={1}>
          {logged ? m.items.map((i) => i.food.name).join(' · ') : `${timeLabel(m.time)} · nothing yet`}
        </Text>
      </View>
      {hasTargets ? (
        <Fraction value={round(m.eaten.cal)} goal={round(m.target.cal)} color={logged ? k.white : A.muted} size={13} />
      ) : (
        <Text style={{ fontSize: SIZE.sm, ...MONO_TEXT, color: logged ? k.white : A.muted }}>{round(m.eaten.cal)}</Text>
      )}
      <Chev size={13} color={A.muted} />
    </Pressable>
  );
}
