// Nutrition v2 — This week (canvas artboard Week.dc.html, 10-26). The whole
// week as one skyline chart: a column per day against the target line, solid
// for what was eaten, dashed for what is planned, red when over. Tap a day to
// see it below and open it (Today / a past day → the food log, a future day →
// Plan the week). Reached from the Plan tab's "Week ›".
import React, { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { Pressable } from '../../components/Pressable';
import { A, BOLD, Card, Chev, Footer, HeaderB, Hint, IconBtn, SCREEN_PAD, useKit } from '../../components/nutrition/kit';
import { haptic } from '../../lib/haptics';
import { RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, fonts } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { useAppData, useLiftSessions, useFoodLogs } from '../../lib/AppDataContext';
import { PHASES, ZERO, addTotals, mealTargets, mealsForDay, toMinutes, totalsOf, useNutrition, type Totals } from '../../lib/nutritionPlan';
import { useKitchen } from '../../lib/kitchen';
import { fromPlanned } from '../../lib/nutritionAi';
import { daysBetween, parseLocalDate, shiftDays } from '../../lib/dates';
import { useToday } from '../../lib/useToday';

const LB = 2.20462;
const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// The chart as the canvas draws it: 318 × 190, the target line at y = 60, the
// baseline at y = 150, columns 34 wide every 45 px from x = 6.
const CW = 318, CH = 190, TARGET_Y = 60, BASE_Y = 150, COL_W = 34, COL_STEP = 45, COL_X0 = 6, TOP_Y = 8;

/** Monday → Sunday of the week holding `anchor` (a day-key). */
function weekOf(anchor: string): string[] {
  const d = parseLocalDate(anchor);
  const mondayBack = (d.getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => shiftDays(i - mondayBack, d));
}

const shortDate = (key: string) => parseLocalDate(key).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

// Full meal names (11-18: 'Bfast' read as 'Be fast'); only '-workout' is trimmed (Pre, Post).
const shortMeal = (label: string) => label.replace(/-?workout$/i, '').trim();

function CartIcon({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M3 4h2l2.5 11h11L21 7H6" />
      <Circle cx={9} cy={20} r={1.6} />
      <Circle cx={17} cy={20} r={1.6} />
    </Svg>
  );
}

function SparkFill({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 2l2.2 6.3L21 10.5l-6.8 2.2L12 19l-2.2-6.3L3 10.5l6.8-2.2z" fill={color} />
    </Svg>
  );
}

/** The footer's 50 px button: 16 px radius, 5 px edge, 14 px label (between the kit's lg and xl). */
function FootBtn({ label, onPress, primary, left, flex, accessibilityLabel }: { label: string; onPress: () => void; primary?: boolean; left?: React.ReactNode; flex: number; accessibilityLabel?: string }) {
  const k = useKit();
  return (
    <Pressable
      onPress={() => {
        haptic('light');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={{
        flex,
        height: 50,
        borderRadius: RADIUS.lg,
        backgroundColor: primary ? k.accent : k.card,
        borderWidth: primary ? 0 : 2,
        borderColor: k.line,
        borderBottomWidth: 5,
        borderBottomColor: primary ? k.accentEdge : k.line,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: primary ? 6 : 8,
      }}
    >
      {left}
      {/* own geometry: label inside the fixed 50 px two-up footer buttons */}
      <Text style={{ fontSize: 14, ...BOLD, color: primary ? k.onAccent : k.white }}>{label}</Text>
    </Pressable>
  );
}

export default function WeekScreen() {
  const router = useRouter();
  const k = useKit();
  const { unitSystem } = useAppData();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const n = useNutrition();
  const kitchen = useKitchen();
  const { plan, targets, findFood } = n; // findFood is stable; `n` is a new object every render (C6 #32)
  const metric = unitSystem === 'metric';

  const today = useToday(); // rolls over at midnight and on return to the app (C6 #11)
  const [weekOffset, setWeekOffset] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- today: rebuild the week when the day rolls over
  const days = useMemo(() => weekOf(shiftDays(weekOffset * 7)), [weekOffset, today]);
  const [picked, setPicked] = useState<string | null>(null);

  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();

  // One row per day: targets, meals, what was eaten, what is planned.
  const week = useMemo(
    () =>
      days.map((date) => {
        const lifted = liftSessions.some((s) => s.date === date);
        const meals = mealsForDay(plan, date, lifted)
          .filter((m) => m.on)
          .sort((a, b) => toMinutes(a.time) - toMinutes(b.time));
        const perMeal = mealTargets(meals, targets);
        const logs = nutritionLogs.filter((l) => l.date === date);
        const eatenBy: Record<string, Totals> = {};
        let eaten: Totals = { ...ZERO };
        for (const l of logs) {
          const f = findFood(l.foodId);
          if (!f) continue;
          const t = totalsOf(f, l.servings);
          eaten = addTotals(eaten, t);
          eatenBy[l.meal] = addTotals(eatenBy[l.meal] ?? { ...ZERO }, t);
        }
        const plannedDay = kitchen.planned[date] ?? {};
        const plannedBy: Record<string, Totals> = {};
        let planned: Totals = { ...ZERO };
        for (const [mealId, entries] of Object.entries(plannedDay)) {
          const t = fromPlanned(entries, kitchen.find, kitchen.recipes).reduce((s, x) => addTotals(s, x.t), { ...ZERO } as Totals);
          plannedBy[mealId] = t;
          planned = addTotals(planned, t);
        }
        const isToday = date === today;
        const when: 'past' | 'today' | 'future' = isToday ? 'today' : date < today ? 'past' : 'future';
        const training = plan.training ? plan.training.days.includes(parseLocalDate(date).getDay()) || lifted : lifted;
        const expected = isToday ? meals.filter((m) => toMinutes(m.time) <= nowMin).reduce((s, m) => s + (perMeal[m.id]?.cal ?? 0), 0) : 0;
        return { date, when, isToday, meals, perMeal, eaten, eatenBy, planned, plannedBy, hasLogs: logs.length > 0, hasPlanned: Object.values(plannedDay).some((e) => e.length > 0), training, expected };
      }),
    [days, liftSessions, plan, targets, nutritionLogs, kitchen.planned, kitchen.find, kitchen.recipes, findFood, today, nowMin],
  );

  const selected = week.find((d) => d.date === picked) ?? week.find((d) => d.isToday) ?? week[0];
  const isThisWeek = weekOffset === 0;

  // ── Header ──
  const phase = PHASES.find((p) => p.id === plan.phase);
  const weekNo = plan.startDate ? Math.floor(Math.max(0, daysBetween(plan.startDate, today)) / 7) + 1 : 1;
  const totalDays = plan.startDate && targets.projected ? Math.max(7, daysBetween(plan.startDate, targets.projected)) : null;
  const weekTotal = totalDays ? Math.max(weekNo, Math.ceil(totalDays / 7)) : null;
  const T = n.hasTargets; // their own targets (11-18): without them, no target line, pace or red days
  const phaseName = !T ? 'No plan yet' : plan.mode === 'own' ? 'Your own numbers' : phase?.l ?? 'Plan';
  const sub = isThisWeek ? (!T ? phaseName : `${phaseName} · ${weekTotal ? `week ${weekNo} of ${weekTotal}` : `week ${weekNo}`}`) : `${shortDate(days[0])} – ${shortDate(days[6])}`;

  // ── Average so far + pace pill ──
  const eatenDays = week.filter((d) => d.when !== 'future' && d.hasLogs);
  const avg = eatenDays.length ? Math.round(eatenDays.reduce((s, d) => s + d.eaten.cal, 0) / eatenDays.length) : null;
  const perWeek = metric ? targets.lbPerWeek / LB : targets.lbPerWeek;
  const pill = !T ? '' : Math.abs(perWeek) < 0.05 ? 'Holding this week' : `${perWeek < 0 ? '−' : '+'}${Math.abs(perWeek).toFixed(1)} ${metric ? 'kg' : 'lb'} this week`;

  // ── Chart scale: the target sits at TARGET_Y, the baseline at BASE_Y ──
  // Without targets the bars scale to the week's own biggest day (it sits where the target line would).
  const ref = T ? targets.cal : Math.max(0, ...week.map((d) => Math.max(d.eaten.cal, d.planned.cal)));
  const scale = ref > 0 ? (BASE_Y - TARGET_Y) / ref : 0;
  const hOf = (cal: number) => Math.min(BASE_Y - TOP_Y, Math.max(0, cal * scale));
  const over = (cal: number) => T && targets.cal > 0 && cal > targets.cal * 1.05;

  // ── Footer: the future days with nothing planned ──
  const unplanned = week.filter((d) => d.when === 'future' && !d.hasPlanned);
  const planLabel = unplanned.length
    ? unplanned.length === 1
      ? `Plan ${DAY_SHORT[days.indexOf(unplanned[0].date)]}`
      : `Plan ${DAY_SHORT[days.indexOf(unplanned[0].date)]} – ${DAY_SHORT[days.indexOf(unplanned[unplanned.length - 1].date)]}`
    : 'Plan next week';

  // ── Selected day ──
  const dayName = parseLocalDate(selected.date).toLocaleDateString(undefined, { weekday: 'long' });
  const rel = selected.isToday ? 'today' : daysBetween(selected.date, today) === 1 ? 'yesterday' : daysBetween(today, selected.date) === 1 ? 'tomorrow' : shortDate(selected.date);
  const shown = selected.when === 'future' ? selected.planned.cal : selected.eaten.cal;
  const openDay = () => {
    if (selected.when === 'future') router.push('/more/plan-week');
    else if (selected.isToday) router.push('/more/food');
    else router.push({ pathname: '/more/food', params: { date: selected.date } });
  };
  // Today's "now" meal: the first not ~done whose time has come, as Today computes it.
  const nowId = (() => {
    if (!selected.isToday) return null;
    const list = selected.meals;
    const done = (id: string) => (T ? (selected.perMeal[id]?.cal ?? 0) > 0 && (selected.eatenBy[id]?.cal ?? 0) >= (selected.perMeal[id]?.cal ?? 0) * 0.85 : selected.eatenBy[id] != null);
    const i = list.findIndex((m) => !done(m.id) && toMinutes(m.time) <= nowMin + 60);
    const j = i === -1 ? list.findIndex((m) => !done(m.id)) : i;
    return j === -1 ? null : list[j].id;
  })();

  return (
    // k.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView. The kit Footer stays opaque (k.bg).
    <View style={{ flex: 1, backgroundColor: k.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: SCREEN_PAD, paddingTop: SPACE.sm, paddingBottom: 130 /* own geometry: scroll-end clearance */, gap: SPACE.lg }} showsVerticalScrollIndicator={false}>
        <HeaderB
          title="This week"
          sub={sub}
          onBack={() => router.back()}
          right={
            <IconBtn label={isThisWeek ? 'Previous week' : 'Back to this week'} onPress={() => { setWeekOffset((o) => (o === 0 ? -1 : 0)); setPicked(null); }}>
              <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={k.white} strokeWidth={2.6} strokeLinecap="round">
                <Rect x={3} y={5} width={18} height={16} rx={3} />
                <Path d="M3 10h18M8 3v4M16 3v4" />
              </Svg>
            </IconBtn>
          }
        />

        {/* SKYLINE */}
        <Card pad={18} style={{ paddingBottom: SPACE.lg, gap: SPACE.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ gap: 2 }}>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>Average so far</Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm }}>
                {/* own geometry: the hero numeral, tuned with its 32 lineHeight */}
                <Text style={{ fontSize: 30, ...BOLD, color: k.white, letterSpacing: -1, lineHeight: 32 }}>{avg === null ? '—' : avg.toLocaleString()}</Text>
                {n.hasTargets && <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>/ {Math.round(targets.cal).toLocaleString()}</Text>}
              </View>
            </View>
            {!!pill && <View style={{ paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: k.accent }}>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.onAccent }}>{pill}</Text>
            </View>}
          </View>

          <Svg width="100%" height={CH} viewBox={`0 0 ${CW} ${CH}`} accessibilityLabel={T ? 'Seven columns, one per day, height is calories against the target line' : 'Seven columns, one per day, height is calories eaten'}>
            {/* target line: only their own */}
            {T && (
              <>
                <Line x1={0} y1={TARGET_Y} x2={CW} y2={TARGET_Y} stroke={k.white} strokeWidth={2} strokeDasharray="4 5" opacity={0.5} />
                {/* own geometry: SVG chart text in the 318 × 190 viewBox, here and below */}
                <Rect x={258} y={48} width={60} height={18} rx={9} fill={k.tile} stroke={k.line} strokeWidth={2} />
                <SvgText x={288} y={60.5} textAnchor="middle" fontFamily={fonts.bold} fontSize={9.5} fontWeight="800" fill={k.white}>
                  target
                </SvgText>
              </>
            )}
            {/* baseline */}
            <Line x1={0} y1={BASE_Y} x2={CW} y2={BASE_Y} stroke={k.line} strokeWidth={3} strokeLinecap="round" />

            {week.map((d, i) => {
              const x = COL_X0 + i * COL_STEP;
              const cx = x + COL_W / 2;
              const stripe = (top: number) => <Rect x={x + 6} y={top + 6} width={22} height={3} rx={1.5} fill="#fff" opacity={0.25} />;
              let column: React.ReactNode = null;
              if (d.when === 'past' && d.hasLogs) {
                const h = hOf(d.eaten.cal);
                const isOver = over(d.eaten.cal);
                column = (
                  <>
                    <Rect x={x} y={BASE_Y - h} width={COL_W} height={h} rx={10} fill={isOver ? A.red : k.accent} opacity={isOver ? 0.9 : 0.85} />
                    {h > 14 && stripe(BASE_Y - h)}
                  </>
                );
              } else if (d.when === 'today') {
                const h = hOf(d.eaten.cal);
                const paceY = BASE_Y - hOf(d.expected);
                column = (
                  <>
                    <Rect x={x} y={TARGET_Y} width={COL_W} height={BASE_Y - TARGET_Y} rx={10} fill={k.tile} stroke={k.white} strokeWidth={2} />
                    {h > 0 && <Rect x={x} y={BASE_Y - h} width={COL_W} height={h} rx={10} fill={over(d.eaten.cal) ? A.red : k.accent} />}
                    {h > 14 && stripe(BASE_Y - h)}
                    {T && d.expected > 0 && <Line x1={x - 4} y1={paceY} x2={x + COL_W + 4} y2={paceY} stroke={k.white} strokeWidth={3} strokeLinecap="round" />}
                  </>
                );
              } else if (d.when === 'future' && d.hasPlanned) {
                const h = Math.max(12, hOf(d.planned.cal));
                column = <Rect x={x} y={BASE_Y - h} width={COL_W} height={h} rx={10} fill="none" stroke={over(d.planned.cal) ? A.gray : k.line} strokeWidth={2} strokeDasharray="5 4" />;
              } else if (d.when === 'future') {
                column = (
                  <>
                    <Rect x={x} y={BASE_Y - 32} width={COL_W} height={32} rx={10} fill="none" stroke={k.line} strokeWidth={2} strokeDasharray="3 4" />
                    <SvgText x={cx} y={BASE_Y - 12} textAnchor="middle" fontFamily={fonts.bold} fontSize={14} fontWeight="800" fill={A.dim}>
                      +
                    </SvgText>
                  </>
                );
              }
              const sel = d.date === selected.date;
              const glyphColor = d.isToday ? k.white : A.muted;
              return (
                <G key={d.date}>
                  {column}
                  <SvgText x={cx} y={170} textAnchor="middle" fontFamily={fonts.bold} fontSize={11} fontWeight="800" fill={d.isToday ? k.white : A.muted}>
                    {DAY_LETTERS[i]}
                  </SvgText>
                  {d.training ? (
                    <G transform={`translate(${x + 10} 178)`}>
                      <Path d="M3 5h8" stroke={glyphColor} strokeWidth={2} strokeLinecap="round" />
                      <Rect x={0} y={2.5} width={3} height={5} rx={1} fill={glyphColor} />
                      <Rect x={11} y={2.5} width={3} height={5} rx={1} fill={glyphColor} />
                    </G>
                  ) : (
                    <G transform={`translate(${x + 12} 178)`}>
                      <Path d="M7 1a4 4 0 1 0 3 7A5 5 0 0 1 7 1z" fill={A.dim} />
                    </G>
                  )}
                  {/* the tap target, drawn last so it sits on top */}
                  <Rect
                    x={x - 5}
                    y={TOP_Y}
                    width={COL_STEP}
                    height={CH - TOP_Y}
                    fill="transparent"
                    onPress={() => {
                      haptic('light');
                      setPicked(d.date);
                    }}
                    accessibilityLabel={`${DAY_SHORT[i]}${sel ? ', selected' : ''}`}
                  />
                </G>
              );
            })}
          </Svg>
          <Hint>
            Tap a day · solid = eaten · dashed = planned{T && <> · <Text style={{ color: A.red }}>red</Text> = over</>}
          </Hint>
        </Card>

        {/* SELECTED DAY */}
        <Card border={k.white} pad={20} style={{ paddingVertical: SPACE.lg, borderBottomWidth: 5, gap: SPACE.md }} onPress={openDay} accessibilityLabel={`${dayName}, open`}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ gap: 2, flexShrink: 1 }}>
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: A.muted }}>
                {dayName} · {rel}
              </Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xl, ...BOLD, color: k.white, letterSpacing: -0.5 }}>
                {Math.round(shown).toLocaleString()} {n.hasTargets && <Text style={{ color: A.muted, fontSize: SIZE.sm, fontFamily: fonts.regular }}>/ {Math.round(targets.cal).toLocaleString()}</Text>}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                haptic('light');
                openDay();
              }}
              accessibilityRole="button"
              accessibilityLabel={selected.when === 'future' ? 'Plan this day' : 'Open this day'}
              style={{ height: 42, paddingLeft: SPACE.lg, paddingRight: SPACE.md, borderRadius: RADIUS.lg, backgroundColor: k.card, borderWidth: 2, borderColor: k.line, borderBottomWidth: 4, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}
            >
              <Text style={{ fontSize: SIZE.sm, ...BOLD, color: k.white }}>Open</Text>
              <Chev size={14} />
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            {selected.meals.map((m) => {
              const target = selected.perMeal[m.id]?.cal ?? 0;
              const done = selected.when !== 'future' && (T ? target > 0 && (selected.eatenBy[m.id]?.cal ?? 0) >= target * 0.85 : selected.eatenBy[m.id] != null);
              const now = m.id === nowId;
              const planned = selected.when === 'future' && (selected.plannedBy[m.id]?.cal ?? 0) > 0;
              const lit = now || planned;
              return (
                <View
                  key={m.id}
                  style={{ flex: 1, height: 34, borderRadius: RADIUS.md, backgroundColor: done ? k.accent : k.tile, borderWidth: done ? 0 : 2, borderColor: lit ? k.white : k.line, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}
                >
                  {/* own geometry: label in the fixed 34 px meal chips */}
                  {/* The lit border already says "now"; the tick stays visible by shrinking the text, never cutting it. */}
                  <Text style={{ fontSize: 11.5, ...BOLD, color: done ? k.onAccent : lit ? k.white : A.muted }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                    {done ? `${shortMeal(m.label)} ✓` : shortMeal(m.label)}
                  </Text>
                </View>
              );
            })}
          </View>
        </Card>
      </ScrollView>

      <Footer style={{ flexDirection: 'row', gap: SPACE.sm }}>
        <FootBtn label={`Grocery · ${kitchen.grocery.length}`} onPress={() => router.push('/more/grocery')} flex={1} left={<CartIcon size={15} color={k.white} />} accessibilityLabel={`Grocery list, ${kitchen.grocery.length} items`} />
        <FootBtn label={planLabel} onPress={() => router.push('/more/plan-week')} primary flex={1.2} left={<SparkFill size={14} color={k.onAccent} />} />
      </Footer>
    </SafeAreaView>
    </View>
  );
}
