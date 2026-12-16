// Nutrition v2 — the Plan tab. Since E25 (L4 option A, his pick 12-16) its front page is "Your kitchen"
// (components/nutrition/PlanKitchen.tsx): targets as one line, Pantry and Recipes as one card, the week
// folded to a row. The screens behind it (Goals, Pantry, Recipes, This week, Plan the week, Fill) are as
// they were; the phase card lives in Goals and "Fill the rest of today" on Pantry.
import React, { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRouter } from 'expo-router';
import { SCREEN_PAD, useKit } from '../../components/nutrition/kit';
import { SplitHeader } from '../../components/SplitHeader';
import { useFoodLogs } from '../../lib/AppDataContext';
import { ZERO, addTotals, totalsOf, useNutrition, type Totals } from '../../lib/nutritionPlan';
import { useKitchen, type Planned } from '../../lib/kitchen';
import { useWinFeedback } from '../../components/winFeedback';
import { fromPlanned } from '../../lib/nutritionAi';
import { localDateStr, parseLocalDate, shiftDays } from '../../lib/dates';
import { SPACE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { PlanKitchen } from '../../components/nutrition/PlanKitchen';
import { PartScope } from '../../lib/ThemeContext';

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

// The Plan tab wears food amber like Today (E25); the Today/Plan switch keeps the user's accent.
export default function NutritionPlanScreen() {
  return (
    <PartScope part="food">
      <NutritionPlanInner />
    </PartScope>
  );
}

function NutritionPlanInner() {
  const router = useRouter();
  const nav = useNavigation();
  const k = useKit();
  const insets = useSafeAreaInsets();
  const { nutritionLogs } = useFoodLogs();
  const n = useNutrition();
  const kitchen = useKitchen();
  const win = useWinFeedback();
  const today = localDateStr();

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
        const split = hasLogs ? eaten : planned;
        return { date, hasLogs, hasPlanned, cal: split.cal, isToday: date === today };
      }),
    [days, nutritionLogs, kitchen.planned, kitchen.find, kitchen.recipes, findFood, today],
  );

  // Copy today → the rest of the week: free, one tap, and only into days with nothing planned yet,
  // so a day planned by hand is never overwritten (kept from the old Plan tab, E25).
  const rest = restOfWeek(days, today);
  const todayLogs = nutritionLogs.filter((l) => l.date === today);
  const copyTargets = rest.dates.length ? rest.dates : weekOf(shiftDays(7)); // Sunday: next week
  const copyLabel = rest.label || 'next week';
  const copyToday = () => {
    if (!todayLogs.length) return;
    const dayPlan: Record<string, { foodId: string; servings: number }[]> = {};
    for (const l of todayLogs) (dayPlan[l.meal] = dayPlan[l.meal] ?? []).push({ foodId: l.foodId, servings: l.servings });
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
  // The week row shows once there's anything to plan around: targets, any log, or any planned day.
  const plannedAny = Object.values(kitchen.planned).some((d) => Object.values(d ?? {}).some((x) => x.length > 0));
  const showWeek = n.hasTargets || nutritionLogs.length > 0 || plannedAny;

  const goToday = () => {
    const st = nav.getState();
    const prev = st?.routes?.[(st.index ?? 0) - 1];
    if (prev?.name === 'food') router.back();
    else router.push('/more/food');
  };

  const kicker = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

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

        {/* Your kitchen (L4 option A, E25). Held until the kitchen has loaded, so nothing flashes empty first. */}
        {kitchen.ready && <PlanKitchen days={week} showWeek={showWeek} copy={todayLogs.length ? { label: copyLabel, run: copyToday } : null} />}
      </ScrollView>
    </View>
    </View>
  );
}
