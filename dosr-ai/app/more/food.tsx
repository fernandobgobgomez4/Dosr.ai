// Nutrition v2 — Today, built to Alex's canvas (Column artboard) from the kit.
// Replaced the old Food page (deleted 11-21 with the food audit).
//
// Top to bottom, as the artboard has it: the date + "Nutrition" + Today/Plan,
// the calories hero (pace line, macros), the up-next meal (→ its plate), the
// water card (→ Water, with the two smallest quick-log buttons). Kept from the
// current screen: past-day arrows (folded into the date line), quick log, the
// planned-meal "Log the plan" block, win feedback, and the Goals link.
import React, { useEffect, useRef, useState } from 'react';
import { currentMeal } from '../../components/home/HandSheets';
import { AppState, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { A, BOLD, MONO as MONO_TEXT, Bar, Btn, Card, Chev, Fraction, IconBtn, Rule, round, useKit } from '../../components/nutrition/kit';
import { PlateCard, stickersOf } from '../../components/nutrition/plate';
import { MacroRows } from '../../components/nutrition/ui';
import { useNutritionOnboarded, useOnboardingCardHidden } from '../../components/nutrition/onboarding/state';
import { MACROS, timeLabel, useNutrition, type MealState } from '../../lib/nutritionPlan';
import { daysBetween, localDateStr, parseLocalDate, shiftDays } from '../../lib/dates';
import { haptic } from '../../lib/haptics';
import { dayFraction, toUnit, useWater } from '../../lib/water';
import { useKitchen } from '../../lib/kitchen';
import { fromPlanned, logSized, sizedLabel, sumSized } from '../../lib/nutritionAi';
import { useWinFeedback } from '../../components/winFeedback';
import { SplitHeader } from '../../components/SplitHeader';
import { RADIUS, TYPE } from '../../lib/theme';

export default function NutritionToday() {
  const router = useRouter();
  const k = useKit();
  const insets = useSafeAreaInsets();
  // The day being viewed — today by default, back through past days with the arrows.
  const todayStr = localDateStr();
  const [viewDate, setViewDate] = useState(todayStr);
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
  const withDate = (params: Record<string, string>) => (past ? { ...params, date: viewDate } : params);
  const dateLine = parseLocalDate(viewDate).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  const dayWord = !past ? 'today' : daysBetween(viewDate, todayStr) === 1 ? 'yesterday' : parseLocalDate(viewDate).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const [onboarded] = useNutritionOnboarded();
  const [cardHidden, setCardHidden] = useOnboardingCardHidden();

  // ── Calories ──
  const left = Math.max(0, targets.cal - eaten.cal);
  const pct = targets.cal > 0 ? eaten.cal / targets.cal : 0;
  const pace = targets.cal > 0 ? Math.min(1, expectedCal / targets.cal) : 0;
  const diff = eaten.cal - expectedCal;
  const paceWord =
    eaten.cal >= targets.cal && targets.cal > 0
      ? eaten.cal > targets.cal * 1.05
        ? 'Over target'
        : 'Target hit'
      : past
        ? `${round(left).toLocaleString()} under`
        : diff < -60
          ? 'Behind'
          : diff > 150
            ? 'Ahead'
            : 'On pace';
  const paceColor = paceWord === 'Behind' || paceWord === 'Over target' ? A.amber : k.accent;
  const doneLabels = meals.filter((m) => m.items.length > 0).map((m) => m.label);
  const loggedLine = doneLabels.length ? `${doneLabels.join(' · ')} logged` : 'Nothing logged yet';

  // ── The meal card: the now/next meal; the last one when everything is done ──
  const allDone = meals.length > 0 && meals.every((m) => m.status === 'done');
  // The same pick as every logger (a 9 pm snack never lands on a missed Breakfast; audit 11-18).
  const up: MealState | undefined = currentMeal(meals, !past);
  const gap = up ? MACROS.map((m) => ({ m, g: up.target[m.k] - up.eaten[m.k] })).sort((a, b) => b.g - a.g)[0] : null;
  const openPlate = (m: MealState) => router.push({ pathname: '/more/plate', params: withDate({ meal: m.id }) });

  // Plan the week (Part 5): what's planned for the up-next meal, until it's logged.
  const kitchen = useKitchen();
  const win = useWinFeedback();
  const plannedUp = up && !past && up.items.length === 0 ? fromPlanned(kitchen.planned[viewDate]?.[up.id] ?? [], kitchen.find, kitchen.recipes) : [];

  // ── Water ──
  const w = useWater();
  const units = w.plan.units;
  const pastOz = w.history[viewDate];
  const waterOz = past ? (pastOz ?? 0) : w.totalOz;
  const waterPace = past ? null : dayFraction(new Date(), w.plan);
  const goalHit = waterOz >= w.goalOz && w.goalOz > 0;
  const quick = [...w.plan.buttons].sort((a, b) => a.oz - b.oz).slice(0, 2);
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
    <View style={{ flex: 1, backgroundColor: k.bg, paddingTop: insets.top }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 40, gap: 16 }} showsVerticalScrollIndicator={false}>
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

        {/* HERO: calories + macros */}
        <Card style={{ gap: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ gap: 2 }}>
              <Text style={{ fontSize: 13, ...BOLD, color: A.muted }}>{past ? `Calories · ${dayWord}` : 'Calories today'}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <Text style={{ fontSize: 44, lineHeight: 46, ...BOLD, color: k.accent, letterSpacing: -2 }}>{round(eaten.cal).toLocaleString()}</Text>
                {n.hasTargets && <Text style={{ fontSize: 15, ...BOLD, color: A.muted }}>/ {round(targets.cal).toLocaleString()}</Text>}
              </View>
            </View>
            {n.hasTargets && (
              <View style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: RADIUS.lg, backgroundColor: k.accent }}>
                <Text style={{ fontSize: 14, ...BOLD, color: k.onAccent }}>{left > 0 ? `${round(left).toLocaleString()} left` : 'Done'}</Text>
              </View>
            )}
          </View>

          {/* No targets yet (a new account): what they ate, and where targets come from. Never the app's defaults. */}
          {!n.hasTargets && (
            <Pressable onPress={() => router.push('/more/nutrition-onboarding')} accessibilityRole="link" accessibilityLabel="Build your plan to get your targets" hitSlop={10} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontSize: 12, ...BOLD, color: A.muted }}>
                {loggedLine} · <Text style={{ color: k.accent }}>build your plan</Text> to get your targets
              </Text>
            </Pressable>
          )}

          {/* calorie bar with a pace line: where you'd be at this time of day */}
          {n.hasTargets && <View style={{ gap: 8 }}>
            <Bar pct={pct} color={k.accent} height={26} pace={past ? null : pace} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <Text style={{ fontSize: 12, ...BOLD, color: paceColor }}>{paceWord}</Text>
              <Text style={{ fontSize: 12, ...BOLD, color: A.muted, flexShrink: 1 }} numberOfLines={1}>
                {loggedLine}
              </Text>
            </View>
          </View>}

          <Rule />

          <MacroRows eaten={eaten} goal={n.hasTargets ? targets : null} fiber={n.fiber} />
        </Card>

        {/* Log food, right under the numbers (Fernando 11-18): people open Food to log. Inside, they type, snap, scan or say it. */}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn label="Log food" size="lg" flex={1} left={<Icon name="edit" size={15} color={k.accent} strokeWidth={2.4} />} onPress={() => router.push({ pathname: '/more/quick-log', params: withDate({}) })} />
        </View>

        {/* Build your plan: a suggestion under the numbers, not the first thing on the page (11-18). Gone once the plan is built or the card is closed; Plan › Goals still links to it. */}
        {!onboarded && !cardHidden && !past && (
          <Card border={k.accent} pad={16} onPress={() => router.push('/more/nutrition-onboarding')} accessibilityLabel="Build your plan" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: k.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="spark" size={18} color={k.onAccent} strokeWidth={2.4} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: 14.5, ...BOLD, color: k.white }}>Build your plan</Text>
              <Text style={{ fontSize: 11.5, ...BOLD, color: A.muted }}>Calories, macros, meals, water · a few minutes</Text>
            </View>
            <IconBtn name="x" label="Hide this card. You can set up your plan from Plan, Goals, any time" size={34} iconSize={12} onPress={() => setCardHidden(true)} />
          </Card>
        )}

        {/* MEAL — today: the up-next meal; a past day: that day's meals */}
        {past ? (
          <Card style={{ gap: 8 }}>
            <Text style={{ fontSize: 13, ...BOLD, color: A.muted }}>Meals · {dayWord}</Text>
            {meals.map((m) => (
              <Pressable
                key={m.id}
                onPress={() => openPlate(m)}
                accessibilityRole="button"
                accessibilityLabel={`${m.label}, open plate`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingHorizontal: 14, borderRadius: 14, backgroundColor: k.tile }}
              >
                <View style={{ flex: 1, gap: 1 }}>
                  <Text style={{ fontSize: 14, ...BOLD, color: k.white }}>{m.label}</Text>
                  <Text style={{ fontSize: 11.5, ...BOLD, color: A.muted }} numberOfLines={1}>
                    {m.items.length ? m.items.map((i) => i.food.name).join(', ') : 'Nothing logged'}
                  </Text>
                </View>
                {n.hasTargets ? (
                  <Fraction value={round(m.eaten.cal)} goal={round(m.target.cal)} color={m.items.length ? k.white : A.muted} size={13} />
                ) : (
                  <Text style={{ fontSize: 13, ...MONO_TEXT, color: m.items.length ? k.white : A.muted }}>{round(m.eaten.cal)}</Text>
                )}
                <Chev size={13} color={A.muted} />
              </Pressable>
            ))}
          </Card>
        ) : (
          up && (
            <Card style={{ paddingTop: 18, gap: 14 }} onPress={() => openPlate(up)} accessibilityLabel={`${up.label}, open plate`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ gap: 2, flexShrink: 1 }}>
                  <Text style={{ fontSize: 13, ...BOLD, color: A.muted }}>
                    {allDone ? 'Done' : up.status === 'now' ? 'Now' : up.status === 'done' ? 'Last meal' : 'Up next'} · {timeLabel(up.time)}
                  </Text>
                  <Text style={{ fontSize: 20, ...BOLD, color: k.white, letterSpacing: -0.5 }} numberOfLines={1}>
                    {up.label}
                  </Text>
                </View>
                <Btn label="All meals" size="md" right={<Chev />} onPress={() => router.push('/more/meals')} style={{ paddingLeft: 16, paddingRight: 12, gap: 6 }} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                {/* Without targets the plate shows only what's on it (no made-up split). */}
                <PlateCard target={n.hasTargets ? up.target : up.eaten} eaten={up.eaten} width={128} stickers={stickersOf(up.items)} />
                <View style={{ flex: 1, gap: 10 }}>
                  {n.hasTargets ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <Bar pct={up.target.cal > 0 ? up.eaten.cal / up.target.cal : 0} color={k.accent} height={18} />
                      </View>
                      <Fraction value={round(up.eaten.cal)} goal={round(up.target.cal)} color={k.accent} size={14} />
                    </View>
                  ) : (
                    <Text style={{ fontSize: 14, ...MONO_TEXT, color: k.accent }}>{round(up.eaten.cal)} kcal</Text>
                  )}
                  <Text style={{ fontSize: 12, ...BOLD, color: A.muted }} numberOfLines={1}>
                    {!n.hasTargets ? (up.items.length ? `${up.items.length} on the plate` : 'Nothing on the plate yet') : allDone ? 'All done · nice' : gap && gap.g > 2 ? `${round(gap.g)} g ${gap.m.l.toLowerCase()} to go` : up.items.length ? 'Plate is full' : 'Nothing on the plate yet'}
                  </Text>
                  {plannedUp.length === 0 && <Btn label={up.items.length ? 'Continue' : 'Build this plate'} kind="primary" size="lg" onPress={() => openPlate(up)} />}
                </View>
              </View>
              {/* Planned for this meal (Plan the week) — log it in one tap, or change it on the plate */}
              {plannedUp.length > 0 && (
                <View style={{ gap: 8 }}>
                  <Text style={{ fontSize: 12, ...BOLD, color: A.muted }}>Planned · {round(sumSized(plannedUp).cal)} cal</Text>
                  <Text style={{ fontSize: 13, lineHeight: 19, ...BOLD, color: k.text }} numberOfLines={2}>
                    {plannedUp.map(sizedLabel).join(' · ')}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Btn
                      label="Log the plan"
                      kind="primary"
                      size="lg"
                      flex={1}
                      onPress={() => {
                        // A double tap would put the meal in twice: ignore a second tap within 1.5 s.
                        if (Date.now() - lastPlanLog.current < 1500) return;
                        lastPlanLog.current = Date.now();
                        logSized(plannedUp, up.id, n.addFood, kitchen.find);
                        win.small({ title: `${up.label} logged`, icon: 'flame' });
                      }}
                    />
                    <Btn label="Change it" size="lg" flex={1} onPress={() => openPlate(up)} />
                  </View>
                </View>
              )}
            </Card>
          )
        )}

        {/* WATER */}
        <Card style={{ paddingTop: 18, gap: 12 }} onPress={() => router.push('/more/water')} accessibilityLabel="Water, open">
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ gap: 2 }}>
              <Text style={{ fontSize: 13, ...BOLD, color: A.muted }}>Water</Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                <Text style={{ fontSize: 24, ...BOLD, color: A.water, letterSpacing: -0.8 }}>{past && pastOz === undefined ? '—' : toUnit(waterOz, units).toLocaleString()}</Text>
                <Text style={{ fontSize: 14, ...BOLD, color: A.muted }}>
                  / {toUnit(w.goalOz, units).toLocaleString()} {units}
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {goalHit ? (
                <View style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: k.accent }}>
                  <Text style={{ fontSize: 12, ...BOLD, color: k.onAccent }}>Goal hit</Text>
                </View>
              ) : !past && w.behindOz >= 8 ? (
                <View style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: A.amber }}>
                  <Text style={{ fontSize: 12, ...BOLD, color: A.ink }}>
                    {toUnit(w.behindOz, units)} {units} behind
                  </Text>
                </View>
              ) : null}
              <Btn label="Open" size="md" right={<Chev />} onPress={() => router.push('/more/water')} style={{ paddingLeft: 16, paddingRight: 12, gap: 6 }} />
            </View>
          </View>
          <Bar pct={w.goalOz > 0 ? waterOz / w.goalOz : 0} color={A.water} height={26} pace={waterPace} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <Text style={{ fontSize: 12, ...BOLD, color: A.muted, flexShrink: 1 }} numberOfLines={1}>
              {past ? (pastOz === undefined ? 'Not tracked' : goalHit ? 'Goal hit' : `${toUnit(w.goalOz - waterOz, units)} ${units} short`) : goalHit ? 'Goal hit · keep sipping' : 'Stay ahead of the line'}
            </Text>
            {!past && (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {quick.map((b) => (
                  <Btn key={b.id} label={`+${toUnit(b.oz, units)}`} size="md" textColor={A.water} onPress={() => logWater(b.oz)} accessibilityLabel={`Log ${toUnit(b.oz, units)} ${units}`} style={{ height: 44 }} />
                ))}
              </View>
            )}
          </View>
        </Card>

      </ScrollView>
    </View>
  );
}
