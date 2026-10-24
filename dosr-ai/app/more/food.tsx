// Nutrition v2 — Today (canvas "Today"). Replaces the shipped Food page on
// feat/nutrition-v2; the old one is kept unrouted in components/nutrition/classic.tsx.
//
// One screen for the day: calories against the plan with a pace line, the
// three macros, the meal that's up next (tap → its plate), quick log, and water.
import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Pressable } from '../../components/Pressable';
import { Icon } from '../../components/Icon';
import { Card, Kicker, RoundButton, Segment } from '../../components/water/parts';
import { WaterStrip } from '../../components/water/WaterStrip';
import { MacroBar, MacroRows, PlateArt, PrimaryButton, SecondaryButton, round, useOnAccent } from '../../components/nutrition/ui';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { MACROS, timeLabel, useNutrition } from '../../lib/nutritionPlan';
import { daysBetween, localDateStr, parseLocalDate, shiftDays } from '../../lib/dates';
import { haptic } from '../../lib/haptics';
import { WATER, fmt, useWater } from '../../lib/water';
import { useKitchen } from '../../lib/kitchen';
import { fromPlanned, logSized, sizedLabel, sumSized } from '../../lib/nutritionAi';
import { useWinFeedback } from '../../components/winFeedback';

export default function NutritionToday() {
  const router = useRouter();
  const { colors } = useTheme();
  const onAccent = useOnAccent();
  // The day being viewed — today by default, back through past days with the arrows.
  const todayStr = localDateStr();
  const [viewDate, setViewDate] = useState(todayStr);
  const n = useNutrition(viewDate);
  const { targets, eaten, meals, expectedCal } = n;
  const past = !n.isToday;
  const withDate = (params: Record<string, string>) => (past ? { ...params, date: viewDate } : params);
  const dayLabel = (() => {
    if (!past) return 'Today';
    if (daysBetween(viewDate, todayStr) === 1) return 'Yesterday';
    return parseLocalDate(viewDate).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  })();

  const left = Math.max(0, targets.cal - eaten.cal);
  const pct = targets.cal > 0 ? Math.min(1, eaten.cal / targets.cal) : 0;
  const pace = targets.cal > 0 ? Math.min(1, expectedCal / targets.cal) : 0;
  const diff = eaten.cal - expectedCal;
  const paceWord =
    eaten.cal >= targets.cal
      ? eaten.cal > targets.cal * 1.05
        ? 'Over target'
        : 'Target hit'
      : past
        ? `${round(targets.cal - eaten.cal).toLocaleString()} under`
        : diff < -150
          ? 'Behind pace'
          : diff > 150
            ? 'Ahead of pace'
            : 'On pace';
  const loggedMeals = meals.filter((m) => m.items.length > 0).map((m) => m.label);
  const up = meals.find((m) => m.status === 'now') ?? meals.find((m) => m.status !== 'done') ?? meals[meals.length - 1];
  // Plan the week (Part 5): what's planned for the up-next meal, until it's logged.
  const kitchen = useKitchen();
  const win = useWinFeedback();
  const plannedUp = up && !past && up.items.length === 0 ? fromPlanned(kitchen.planned[viewDate]?.[up.id] ?? [], kitchen.find, kitchen.recipes) : [];

  // The macro furthest from done in the up-next meal: "22 g carbs to go".
  const gap = up
    ? MACROS.map((m) => ({ m, g: up.target[m.k] - up.eaten[m.k] })).sort((a, b) => b.g - a.g)[0]
    : null;

  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 10, paddingBottom: 138, gap: 12 }} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <RoundButton icon="chevL" label="Go back" onPress={() => router.back()} />
            <View>
              <Text style={{ fontSize: 11.5, fontFamily: fonts.bold, color: colors.mutedHi }}>{today}</Text>
              <Text style={{ fontSize: 26, lineHeight: 29, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, letterSpacing: -0.9 }}>Nutrition</Text>
            </View>
          </View>
          <Segment
            options={[
              { id: 'today', label: 'Today' },
              { id: 'plan', label: 'Plan' },
            ]}
            value="today"
            color={colors.em}
            onChange={(v) => v === 'plan' && router.push('/more/nutrition-plan')}
          />
        </View>

        {/* Day switcher — step back through past days */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 40, paddingHorizontal: 4, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b' }}>
          <Pressable
            onPress={() => {
              haptic('light');
              setViewDate((d) => shiftDays(-1, parseLocalDate(d)));
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Previous day"
            style={{ width: 40, height: 36, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="chevL" size={16} color={colors.white} strokeWidth={2.4} />
          </Pressable>
          <Pressable onPress={() => setViewDate(todayStr)} accessibilityRole="button" accessibilityLabel="Back to today" disabled={!past}>
            <Text style={{ fontSize: 13.5, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>{dayLabel}</Text>
            {past && <Text style={{ fontSize: 10.5, fontFamily: fonts.regular, color: colors.em, textAlign: 'center' }}>Tap for today</Text>}
          </Pressable>
          <Pressable
            onPress={() => {
              if (!past) return;
              haptic('light');
              setViewDate((d) => shiftDays(1, parseLocalDate(d)));
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Next day"
            accessibilityState={{ disabled: !past }}
            style={{ width: 40, height: 36, alignItems: 'center', justifyContent: 'center', opacity: past ? 1 : 0.25 }}
          >
            <Icon name="chevR" size={16} color={colors.white} strokeWidth={2.4} />
          </Pressable>
        </View>

        {/* Calories + macros */}
        <Card style={{ gap: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View>
              <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, color: colors.mutedHi }}>
                {past ? `Calories · ${dayLabel}` : 'Calories today'}
                {n.plan.training ? (n.trainingDay ? ' · training day' : ' · rest day') : ''}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 7 }}>
                <Text style={{ fontSize: 40, lineHeight: 44, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, letterSpacing: -1.8 }}>
                  {round(eaten.cal).toLocaleString()}
                </Text>
                <Text style={{ fontSize: 14, fontFamily: fonts.bold, color: colors.mutedHi }}>/ {round(targets.cal).toLocaleString()}</Text>
              </View>
            </View>
            <View style={{ paddingVertical: 9, paddingHorizontal: 13, borderRadius: 12, backgroundColor: colors.em }}>
              <Text style={{ fontSize: 13.5, fontFamily: fonts.bold, fontWeight: '700', color: onAccent }}>
                {left > 0 ? `${round(left).toLocaleString()} left` : 'Done'}
              </Text>
            </View>
          </View>
          <View style={{ gap: 8 }}>
            <View style={{ height: 24, justifyContent: 'center' }}>
              <MacroBar value={pct} goal={1} color={colors.em} height={20} />
              {n.isToday && pace > 0 && pace < 1 && (
                <View style={{ position: 'absolute', left: `${pace * 100}%`, top: 0, bottom: 0, width: 3, marginLeft: -1.5, borderRadius: 2, backgroundColor: colors.white }} />
              )}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 12, fontFamily: fonts.bold, color: colors.em }}>{paceWord}</Text>
              <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.mutedHi }} numberOfLines={1}>
                {loggedMeals.length ? `${loggedMeals.join(' · ')} logged` : 'Nothing logged yet'}
              </Text>
            </View>
          </View>
          <View style={{ height: 1, backgroundColor: colors.border }} />
          <MacroRows eaten={eaten} goal={targets} fiber={n.fiber} />
        </Card>

        {/* A past day: every meal, tap to edit that day's plate */}
        {past && (
          <Card style={{ gap: 8 }}>
            <Kicker text={`Meals · ${dayLabel}`} />
            {meals.map((m) => (
              <Pressable
                key={m.id}
                onPress={() => router.push({ pathname: '/more/plate', params: withDate({ meal: m.id }) })}
                accessibilityRole="button"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 12, borderRadius: 11, backgroundColor: colors.surface }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>{m.label}</Text>
                  <Text style={{ fontSize: 11.5, fontFamily: fonts.regular, color: colors.mutedHi }} numberOfLines={1}>
                    {m.items.length ? m.items.map((i) => i.food.name).join(', ') : 'Nothing logged'}
                  </Text>
                </View>
                <Text style={{ fontSize: 12.5, fontFamily: fonts.mono, color: m.items.length ? colors.white : colors.muted }}>
                  {round(m.eaten.cal)}
                  <Text style={{ fontSize: 11, color: colors.mutedHi }}>/{round(m.target.cal)}</Text>
                </Text>
                <Icon name="chevR" size={13} color={colors.muted} strokeWidth={2.2} />
              </Pressable>
            ))}
          </Card>
        )}

        {/* Up next */}
        {up && !past && (
          <Pressable
            onPress={() => router.push({ pathname: '/more/plate', params: { meal: up.id } })}
            accessibilityRole="button"
            accessibilityLabel={`${up.label}, open plate`}
            feel="dim"
            style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.emLine, borderRadius: 16, padding: 16, gap: 12, boxShadow: `0px 0px 28px ${colors.emDim}` }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View>
                <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, color: colors.mutedHi }}>
                  {up.status === 'now' ? 'Now' : 'Up next'} · {timeLabel(up.time)}
                </Text>
                <Text style={{ fontSize: 20, fontFamily: fonts.bold, fontWeight: '700', color: colors.white, letterSpacing: -0.5 }}>{up.label}</Text>
              </View>
              <Pressable
                onPress={() => router.push('/more/meals')}
                accessibilityRole="button"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 38, paddingHorizontal: 12, borderRadius: 11, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}
              >
                <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>All meals</Text>
                <Icon name="chevR" size={13} color={colors.white} strokeWidth={2.4} />
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <PlateArt target={up.target} eaten={up.eaten} width={124} />
              <View style={{ flex: 1, gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <MacroBar value={up.eaten.cal} goal={up.target.cal} color={colors.em} height={14} />
                  </View>
                  <Text style={{ fontSize: 13, fontFamily: fonts.mono, color: colors.em }}>
                    {round(up.eaten.cal)}
                    <Text style={{ fontSize: 11, color: colors.mutedHi }}>/{round(up.target.cal)}</Text>
                  </Text>
                </View>
                {gap && gap.g > 2 && (
                  <Text style={{ fontSize: 12, fontFamily: fonts.regular, color: colors.mutedHi }}>
                    {round(gap.g)} g {gap.m.l.toLowerCase()} to go
                  </Text>
                )}
                {plannedUp.length === 0 && (
                  <PrimaryButton
                    label={up.items.length ? 'Continue' : 'Build this plate'}
                    onPress={() => router.push({ pathname: '/more/plate', params: { meal: up.id } })}
                    style={{ height: 42 }}
                  />
                )}
              </View>
            </View>
            {plannedUp.length > 0 && (
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 12, fontFamily: fonts.bold, color: colors.mutedHi }}>
                  Planned · {round(sumSized(plannedUp).cal)} cal
                </Text>
                <Text style={{ fontSize: 13, lineHeight: 19, fontFamily: fonts.regular, color: colors.text }} numberOfLines={2}>
                  {plannedUp.map(sizedLabel).join(' · ')}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <PrimaryButton
                    label="Log the plan"
                    onPress={() => {
                      logSized(plannedUp, up.id, n.addFood, kitchen.find);
                      win.small({ title: `${up.label} logged`, icon: 'flame' });
                    }}
                    style={{ flex: 1, height: 42 }}
                  />
                  <SecondaryButton label="Change it" onPress={() => router.push({ pathname: '/more/plate', params: { meal: up.id } })} style={{ flex: 1, height: 42 }} />
                </View>
              </View>
            )}
          </Pressable>
        )}

        {/* Quick log */}
        <Pressable
          onPress={() => router.push({ pathname: '/more/quick-log', params: withDate({}) })}
          accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b' }}
        >
          <Icon name="edit" size={16} color={colors.em} strokeWidth={2.2} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>Quick log</Text>
            <Text style={{ fontSize: 11.5, fontFamily: fonts.regular, color: colors.mutedHi }}>
              {past ? `Add something you ate ${dayLabel === 'Yesterday' ? 'yesterday' : `on ${dayLabel}`}.` : 'Type what you ate. We sort it out.'}
            </Text>
          </View>
          <Icon name="chevR" size={15} color={colors.muted} strokeWidth={2.2} />
        </Pressable>

        {/* Water — live today; a past day shows its total */}
        {past ? <PastWater date={viewDate} /> : <WaterStrip />}

        {/* Goals */}
        <Pressable
          onPress={() => router.push('/more/nutrition-goals')}
          accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 50, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: '#23232b' }}
        >
          <View>
            <Kicker text="Goals" />
            <Text style={{ fontSize: 12.5, fontFamily: fonts.mono, color: colors.text, marginTop: 3 }}>
              {round(targets.cal).toLocaleString()} cal · P {round(targets.p)} · C {round(targets.c)} · F {round(targets.f)}
            </Text>
          </View>
          <Icon name="chevR" size={15} color={colors.muted} strokeWidth={2.2} />
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

// A past day's water: the total kept in water history (lib/water.ts). Days from
// before Water v2 have no history, so they read "not tracked".
function PastWater({ date }: { date: string }) {
  const { colors } = useTheme();
  const w = useWater();
  const oz = w.history[date];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 50, paddingHorizontal: 14, borderRadius: 13, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }}>
      <Text style={{ fontSize: 12.5, fontFamily: fonts.bold, fontWeight: '700', color: colors.white }}>Water</Text>
      <Text style={{ fontSize: 13, fontFamily: fonts.mono, color: oz !== undefined ? WATER : colors.muted }}>
        {oz !== undefined ? `${fmt(oz, w.plan.units)}${oz >= w.goalOz ? ' · goal hit' : ''}` : 'not tracked'}
      </Text>
    </View>
  );
}
