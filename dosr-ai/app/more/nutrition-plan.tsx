// Nutrition v2 — the Plan tab, rebuilt to Alex's canvas artboard Plan.dc.html
// (10-26). Top to bottom exactly as drawn: the header shared with Today, the
// phase card, the week card with its seven day tiles, the Pantry + Recipes
// half cards, and the AI fill row. Sample data on the canvas is bound to the
// real plan, logs, planned days and kitchen; the label copy is the canvas's.
import React, { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRouter } from 'expo-router';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { Pressable } from '../../components/Pressable';
import { A, BOLD, Bar, Btn, Card, Chev, MONO, Rule, SCREEN_PAD, Stat, Tag, Tile, useKit } from '../../components/nutrition/kit';
import { PlateMini, STICKERS, stickerFor } from '../../components/nutrition/plate';
import { useWinFeedback } from '../../components/winFeedback';
import { SplitHeader } from '../../components/SplitHeader';
import { useAppData, useFoodLogs } from '../../lib/AppDataContext';
import { PHASES, ZERO, addTotals, totalsOf, useNutrition, type Totals } from '../../lib/nutritionPlan';
import { recipeTotals, useKitchen, type Planned } from '../../lib/kitchen';
import { fromPlanned } from '../../lib/nutritionAi';
import { daysBetween, localDateStr, parseLocalDate, shiftDays } from '../../lib/dates';
import { RADIUS, SPACE, SIZE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';

const LB = 2.20462;
const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Monday → Sunday of the week holding `today`, as day-keys. */
function weekOf(today: string): string[] {
  const d = parseLocalDate(today);
  const mondayBack = (d.getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => shiftDays(i - mondayBack, d));
}

/** "Fri–Sun", "Sun", or "" for the days after `today` in its week. */
function restOfWeek(days: string[], today: string): { dates: string[]; label: string } {
  const dates = days.filter((d) => d > today);
  if (!dates.length) return { dates, label: '' };
  const a = DAY_SHORT[days.indexOf(dates[0])];
  const b = DAY_SHORT[days.indexOf(dates[dates.length - 1])];
  return { dates, label: dates.length === 1 ? a : `${a}–${b}` };
}

const fmtK = (cal: number) => (cal >= 1000 ? `${(cal / 1000).toFixed(1)}k` : String(Math.round(cal)));
const shortDate = (key: string) => parseLocalDate(key).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** The filled star the canvas draws for the AI row (Icon's spark is an outline). */
function SparkFill({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 2l2.2 6.3L21 10.5l-6.8 2.2L12 19l-2.2-6.3L3 10.5l6.8-2.2z" fill={color} />
    </Svg>
  );
}

function CartIcon({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M3 4h2l2.5 11h11L21 7H6" />
      <Circle cx={9} cy={20} r={1.6} />
      <Circle cx={17} cy={20} r={1.6} />
    </Svg>
  );
}

export default function NutritionPlanScreen() {
  const router = useRouter();
  const nav = useNavigation();
  const k = useKit();
  const insets = useSafeAreaInsets();
  const win = useWinFeedback();
  const { unitSystem } = useAppData();
  const { nutritionLogs } = useFoodLogs();
  const n = useNutrition();
  const kitchen = useKitchen();
  const { plan, targets, demographics } = n;

  const metric = unitSystem === 'metric';
  const unit = metric ? 'kg' : 'lb';
  const weight = (kg?: number | null, dp = 1) => (kg ? (metric ? kg : kg * LB).toFixed(dp).replace(/\.0$/, '') : '—');
  const phase = PHASES.find((p) => p.id === plan.phase);

  // ── Phase: week N of M ──
  const today = localDateStr();
  const dayOfPlan = plan.startDate ? Math.max(0, daysBetween(plan.startDate, today)) : 0;
  const weekNo = Math.floor(dayOfPlan / 7) + 1;
  const totalDays = plan.startDate && targets.projected ? Math.max(7, daysBetween(plan.startDate, targets.projected)) : null;
  const weekTotal = totalDays ? Math.max(weekNo, Math.ceil(totalDays / 7)) : null;
  // No projected date = no honest progress to show, so no bar.
  const weekPct = totalDays ? Math.min(1, dayOfPlan / totalDays) : null;
  const deltaLabel = `${targets.delta < 0 ? '−' : '+'}${Math.abs(Math.round(targets.delta))}`;

  // ── This week: one entry per day, Mon–Sun ──
  const days = useMemo(() => weekOf(today), [today]);
  // Keyed on findFood, not `n` (a new object every render), so the 7 passes over every food log
  // don't rerun on every render (C3 #42).
  const { findFood } = n;
  const week = useMemo(
    () =>
      days.map((date) => {
        const logs = nutritionLogs.filter((l) => l.date === date);
        const eaten = logs.reduce((s, l) => {
          const f = findFood(l.foodId);
          return f ? addTotals(s, totalsOf(f, l.servings)) : s;
        }, { ...ZERO } as Totals);
        const entries = Object.values(kitchen.planned[date] ?? {}).flat();
        const planned = fromPlanned(entries, kitchen.find, kitchen.recipes).reduce((s, x) => addTotals(s, x.t), { ...ZERO } as Totals);
        const hasLogs = logs.length > 0;
        const hasPlanned = entries.length > 0;
        // What the tile's plate shows: what was eaten, else what is planned.
        const split = hasLogs ? eaten : planned;
        return { date, hasLogs, hasPlanned, split, cal: split.cal, isToday: date === today };
      }),
    [days, nutritionLogs, kitchen.planned, kitchen.find, kitchen.recipes, findFood, today],
  );
  // ── Stages (11-21): Plan shows a feature only once it can do something with what they have.
  // 0 nothing yet → one first step · 1 targets or a first log → targets + this week
  // 2 two days logged (11-21 his call) → repeat / plan the week · 3 pantry or recipes → the full tool
  const loggedDays = useMemo(() => new Set(nutritionLogs.map((l) => l.date)).size, [nutritionLogs]);
  const kitchenUsed = kitchen.pantry.length > 0 || kitchen.recipes.length > 0;
  const plannedAny = Object.values(kitchen.planned).some((d) => Object.values(d ?? {}).some((x) => x.length > 0));
  // -1 until the kitchen has loaded, so a pantry user never sees an early stage flash first.
  const stage = !kitchen.ready ? -1 : !n.hasTargets && loggedDays === 0 && !kitchenUsed && !plannedAny ? 0 : kitchenUsed ? 3 : loggedDays >= 2 || plannedAny ? 2 : 1;
  // Same rule as the tiles: a day counts once it has food on it, planned or logged.
  const plannedCount = week.filter((d) => d.hasLogs || d.hasPlanned).length;
  const rest = restOfWeek(days, today);
  const todayLogs = nutritionLogs.filter((l) => l.date === today);
  const copyTargets = rest.dates.length ? rest.dates : weekOf(shiftDays(7)); // Sunday: next week
  const copyLabel = rest.label || 'next week';

  const copyToday = () => {
    if (!todayLogs.length) return;
    const dayPlan: Record<string, { foodId: string; servings: number }[]> = {};
    for (const l of todayLogs) (dayPlan[l.meal] = dayPlan[l.meal] ?? []).push({ foodId: l.foodId, servings: l.servings });
    // Only into days with nothing planned yet: a day they planned by hand is never overwritten.
    const open = copyTargets.filter((d) => !Object.values(kitchen.planned[d] ?? {}).some((x) => x.length > 0));
    if (!open.length) {
      win.small({ title: `${copyLabel[0].toUpperCase()}${copyLabel.slice(1)} is already planned`, icon: 'check' });
      return;
    }
    const out: Planned = {};
    for (const d of open) out[d] = dayPlan;
    kitchen.savePlanned(out);
    const skipped = copyTargets.length - open.length;
    win.small({ title: skipped ? `Copied to ${open.length} open day${open.length === 1 ? '' : 's'}` : `Copied to ${copyLabel}`, icon: 'check' });
  };

  // ── Kitchen ──
  const low = kitchen.pantry.filter((i) => i.status !== 'have').length;
  const shelfItems = kitchen.pantry.slice(0, 6);
  const topRecipe = kitchen.recipes[0];
  const topCal = topRecipe ? Math.round(recipeTotals(topRecipe, kitchen.find).perServing.cal) : 0;

  // ── AI fill ──
  const leftCal = Math.max(0, Math.round(targets.cal - n.eaten.cal));
  const mealsLeft = n.meals.filter((m) => m.status !== 'done').length;

  const goToday = () => {
    const st = nav.getState();
    const prev = st?.routes?.[(st.index ?? 0) - 1];
    if (prev?.name === 'food') router.back();
    else router.push('/more/food');
  };

  const kicker = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  const goalsBtn = (label: string, onPress: () => void) => (
    <Btn label={label} onPress={onPress} kind="secondary" size="md" right={<Chev size={14} />} style={{ paddingLeft: SPACE.lg, paddingRight: SPACE.md, gap: 6 /* own geometry: button chevron */ }} />
  );

  return (
    // Insets from context, not <SafeAreaView>: that one measures after its first frame, so a
    // freshly pushed screen drew without the notch gap and jumped (Today -> Plan, Alex 1.0.5).
    // k.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the fixed
    // Obsidian backdrop sits over it, outside the ScrollView, so it never scrolls with it.
    <View style={{ flex: 1, backgroundColor: k.bg }}>
    <Backdrop />
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: SCREEN_PAD, paddingTop: SPACE.md, paddingBottom: 138 /* own geometry: scroll-end clearance */, gap: SPACE.lg }} showsVerticalScrollIndicator={false}>
        <SplitHeader
          kicker={kicker}
          title="Nutrition"
          onBack={() => router.back()}
          group="nutrition"
          options={[
            { id: 'today', label: 'Today', icon: 'cal' },
            { id: 'plan', label: 'Plan', icon: 'book' },
          ]}
          value="plan"
          onChange={(v) => v === 'today' && goToday()}
        />

        {/* STAGE 0: one first step, and a look at what fills in as they go */}
        {stage === 0 && (
          <Card style={{ paddingTop: SPACE.xl, gap: SPACE.lg }}>
            <View style={{ gap: SPACE.sm }}>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Your plan</Text>
              <Text style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.6, lineHeight: 29 }}>Start with one step</Text>
              <Text style={{ fontSize: SIZE.md, lineHeight: 20, ...BOLD, color: A.muted }}>Set your targets in about 2 minutes, or just log food. Plan fills in as you go.</Text>
            </View>
            <View style={{ gap: SPACE.sm }}>
              <Btn label="Set my targets" kind="primary" size="lg" onPress={() => router.push('/more/nutrition-onboarding')} />
              <Btn label="Just log food" kind="secondary" size="lg" onPress={goToday} />
            </View>
            <Rule />
            <View style={{ gap: SPACE.md }}>
              {[
                ['Your week', 'after a few days of logging'],
                ['Repeat a good week', 'once you have one'],
                ['Pantry and recipes', 'for meals planned for you'],
              ].map(([t, sub]) => (
                <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: A.muted }} />
                  <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>{t}</Text>
                  <Text style={{ flex: 1, fontSize: SIZE.sm, ...BOLD, color: A.muted }} numberOfLines={1}>{sub}</Text>
                </View>
              ))}
            </View>
          </Card>
        )}

        {/* STAGE 1+ without targets: logging already, targets are one tap away */}
        {stage >= 1 && !n.hasTargets && (
          <Card onPress={() => router.push('/more/nutrition-onboarding')} accessibilityLabel="Set my targets" style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>Set your targets</Text>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>About 2 minutes. Calories, macros, meals, water.</Text>
            </View>
            <Chev size={14} />
          </Card>
        )}

        {/* PHASE card (once they have targets) */}
        {stage >= 1 && n.hasTargets && (
        <Card onPress={() => router.push('/more/nutrition-goals')} accessibilityLabel="Current phase and goals" style={{ paddingTop: SPACE.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            {/* The week sits on the small line above, not beside the title: on a
                phone the title, the week and Goals ran into each other (11-09). */}
            <View style={{ gap: 2, flex: 1, paddingRight: SPACE.md }}>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }} numberOfLines={1}>
                {n.hasTargets ? `Current phase · ${weekTotal ? `week ${weekNo} of ${weekTotal}` : `week ${weekNo}`}` : 'Your plan'}
              </Text>
              <Text style={{ fontSize: SIZE.xxl, ...BOLD, color: k.white, letterSpacing: -0.8, lineHeight: 30 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                {!n.hasTargets ? 'No plan yet' : plan.mode === 'own' ? 'Your own numbers' : phase?.l}
              </Text>
            </View>
            {goalsBtn('Goals', () => router.push('/more/nutrition-goals'))}
          </View>
          {n.hasTargets && weekPct !== null && <Bar pct={weekPct} color={k.accent} height={18} />}
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            <Tile style={{ flex: 1 }}>
              <Stat value={weight(demographics?.weightKg)} unit={unit} label="now" />
            </Tile>
            <Tile style={{ flex: 1 }}>
              <Stat value={weight(plan.goalWeightKg, 0)} unit={unit} label="goal" />
            </Tile>
            <Tile style={{ flex: 1.3 }}>
              <Stat value={n.hasTargets && targets.projected ? `~${shortDate(targets.projected)}` : '—'} label={!n.hasTargets ? 'build your plan' : targets.delta ? `at ${deltaLabel} / day · est.` : 'set a goal weight'} color={k.accent} />
            </Tile>
          </View>
        </Card>
        )}

        {/* STAGE 1-2: pantry + recipes wait as one quiet row until they're wanted */}
        {(stage === 1 || stage === 2) && (
          <Card pad={14} onPress={() => router.push('/more/pantry')} accessibilityLabel="Pantry and recipes" style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>Pantry and recipes</Text>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Add what you cook with, and Plan can build meals from it</Text>
            </View>
            <Chev size={14} />
          </Card>
        )}

        {/* PANTRY + RECIPES — row 2 (11-18): they earn the higher spot */}
        {stage === 3 && (
        <View style={{ flexDirection: 'row', gap: SPACE.md }}>
          <Card pad={16} style={{ flex: 1, gap: SPACE.md, overflow: 'hidden' }} onPress={() => router.push('/more/pantry')} accessibilityLabel="Pantry">
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white, flexShrink: 1 }}>Pantry</Text>
              {kitchen.pantry.length ? (
                low ? <Tag text={`${low} low`} color={A.amber} style={{ paddingHorizontal: SPACE.sm }} /> : <Tag text="all stocked" style={{ paddingHorizontal: SPACE.sm }} />
              ) : null}
            </View>
            <Svg width="100%" height={78} viewBox="0 0 150 78">
              <Rect x={0} y={62} width={150} height={8} rx={4} fill={k.line} />
              <Rect x={0} y={30} width={150} height={6} rx={3} fill={k.line} />
              {shelfItems.map((item, i) => {
                const Glyph = STICKERS[stickerFor(item.name)];
                const row = i < 3 ? 0 : 1;
                const x = [25, 67, 111][i % 3];
                const y = row === 0 ? 19 : 51;
                return (
                  <G key={item.id}>
                    <G transform={`translate(${x} ${y}) scale(0.45)`} opacity={item.status === 'out' ? 0.55 : 1}>
                      <Glyph />
                    </G>
                    {item.status === 'low' && <Circle cx={x + 13} cy={y - 12} r={5} fill={A.amber} stroke={A.ink} strokeWidth={2} />}
                  </G>
                );
              })}
            </Svg>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 12 /* own geometry: two-up card footer */, ...BOLD, color: A.muted }}>
                {kitchen.pantry.length} item{kitchen.pantry.length === 1 ? '' : 's'}
              </Text>
              <Btn label="Open" onPress={() => router.push('/more/pantry')} kind="secondary" size="sm" right={<Chev size={13} />} style={{ paddingLeft: SPACE.md, paddingRight: 10 /* own geometry: two-up card button */, gap: SPACE.xs }} />
            </View>
          </Card>

          <Card pad={16} style={{ flex: 1, gap: SPACE.md, overflow: 'hidden' }} onPress={() => router.push('/more/recipes')} accessibilityLabel="Recipes">
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white, flexShrink: 1 }}>Recipes</Text>
              <Tag text={String(kitchen.recipes.length)} style={{ paddingHorizontal: SPACE.sm }} />
            </View>
            <View style={{ height: 78 }}>
              <View style={{ position: 'absolute', left: 14, right: 14, top: 0, height: 56, borderRadius: RADIUS.md, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line2 }} />
              <View style={{ position: 'absolute', left: 7, right: 7, top: 8, height: 56, borderRadius: RADIUS.md, backgroundColor: '#111115', borderWidth: 2, borderColor: k.line }} />
              <View style={{ position: 'absolute', left: 0, right: 0, top: 16, height: 62, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: k.line, flexDirection: 'row', alignItems: 'center', gap: 10 /* own geometry: 62 px card in a two-up tile */, paddingHorizontal: 12 /* own geometry: 62 px card in a two-up tile */ }}>
                <Svg width={34} height={30} viewBox="0 0 40 34">
                  <G transform="translate(20 18)">{STICKERS.bowl()}</G>
                </Svg>
                <View style={{ flex: 1, gap: 1 }}>
                  <Text style={{ fontSize: 12 /* own geometry: two-up tile */, ...BOLD, color: k.white }} numberOfLines={1}>
                    {topRecipe ? topRecipe.name : 'Save a meal you make'}
                  </Text>
                  {topRecipe ? (
                    <Text style={{ fontSize: 12 /* own geometry: two-up tile */, ...MONO, color: A.muted }} numberOfLines={1}>
                      {topRecipe.servings} serving{topRecipe.servings === 1 ? '' : 's'} · {topCal}
                    </Text>
                  ) : null}
                </View>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}>
                <CartIcon size={13} color={A.muted} />
                <Text style={{ fontSize: 12 /* own geometry: two-up card footer */, ...BOLD, color: A.muted }}>{kitchen.grocery.length}</Text>
              </View>
              <Btn label="Open" onPress={() => router.push('/more/recipes')} kind="secondary" size="sm" right={<Chev size={13} />} style={{ paddingLeft: SPACE.md, paddingRight: 10 /* own geometry: two-up card button */, gap: SPACE.xs }} />
            </View>
          </Card>
        </View>
        )}

        {/* THIS WEEK card — an observation of the week */}
        {stage >= 1 && (
        <Card style={{ paddingTop: SPACE.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ gap: 2, flexShrink: 1 }}>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>This week</Text>
              <Text style={{ fontSize: SIZE.lg, ...BOLD, color: k.white, letterSpacing: -0.5, flexShrink: 1 }}>{plannedCount} of 7 days filled in</Text>
            </View>
            {goalsBtn('Week', () => router.push('/more/week'))}
          </View>
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            {week.map((d, i) => {
              const has = d.hasLogs || d.hasPlanned;
              const text = d.isToday ? k.white : A.muted;
              return (
                <View
                  key={d.date}
                  style={{ flex: 1, alignItems: 'center', gap: SPACE.sm, paddingVertical: SPACE.sm, borderRadius: RADIUS.lg, backgroundColor: k.tile, borderWidth: 2, borderColor: d.isToday ? k.white : 'transparent' }}
                >
                  <Text style={{ fontSize: 12 /* own geometry: seven-up day tile */, ...BOLD, color: text }}>{DAY_LETTERS[i]}</Text>
                  {has ? (
                    <PlateMini target={d.split} width={26} />
                  ) : (
                    <View style={{ width: 22, height: 22, borderRadius: RADIUS.pill, borderWidth: 2, borderStyle: 'dashed', borderColor: k.line, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.dim, lineHeight: 15 }}>+</Text>
                    </View>
                  )}
                  <Text style={{ fontSize: SIZE.xs, ...MONO, color: has ? text : A.dim }}>{has ? fmtK(d.cal) : '—'}</Text>
                </View>
              );
            })}
          </View>
          {stage === 1 ? (
            // Nothing to repeat yet: say what unlocks it instead of showing buttons that can't help.
            <Text style={{ fontSize: SIZE.sm, lineHeight: 19, ...BOLD, color: A.muted }}>
              Log food on {Math.max(1, 2 - loggedDays)} more day{2 - loggedDays === 1 ? '' : 's'} and you can repeat your week or plan the next one.
            </Text>
          ) : (
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              {todayLogs.length > 0 && (
                <Btn label={`Copy today → ${copyLabel}`} onPress={copyToday} kind="secondary" size="lg" flex={1} accessibilityLabel={`Copy today's foods to ${copyLabel}`} />
              )}
              <Btn label="Plan the week" onPress={() => router.push('/more/plan-week')} kind="primary" size="lg" flex={1} />
            </View>
          )}
        </Card>
        )}

        {/* AI fill (Pro) */}
        {stage === 3 && (
        <Pressable
          onPress={() => (n.hasTargets ? router.push('/more/fill') : router.push({ pathname: '/more/nutrition-onboarding', params: { then: 'fill' } }))}
          accessibilityRole="button"
          accessibilityLabel="Fill the rest of today from my pantry"
          feel="dim"
          style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.lg, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.accent, borderBottomWidth: 4, borderBottomColor: k.accentEdge }}
        >
          <View style={{ width: 40, height: 40, borderRadius: RADIUS.md, backgroundColor: k.accent, alignItems: 'center', justifyContent: 'center' }}>
            <SparkFill size={18} color={k.onAccent} />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <Text style={{ fontSize: SIZE.md, ...BOLD, color: k.white }}>Fill the rest of today from my pantry</Text>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
              {n.hasTargets ? `${leftCal.toLocaleString()} cal left · ${mealsLeft} meal${mealsLeft === 1 ? '' : 's'}` : 'Build your plan first'}
            </Text>
          </View>
          <Tag text="Pro" />
        </Pressable>
        )}
      </ScrollView>
    </View>
    </View>
  );
}
