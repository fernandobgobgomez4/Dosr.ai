// Sanity checks for lib/history.ts. Run: npx tsx lib/history.check.ts
// Not shipped (no screen imports it).
import { compoundsOf, daysWith, foodTotals, historyDays, liftTotals, mealsOf, withTodayWater } from './history';
import type { Food } from './foods';

let fails = 0;
const ok = (cond: boolean, msg: string) => { if (!cond) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };

const foods: Record<string, Food> = {
  egg: { id: 'egg', name: 'Whole Eggs', brand: 'Generic', serv: '1 lg', cal: 72, p: 6.3, c: 0.4, f: 4.8, fib: 0, cat: 'protein' } as Food,
  rice: { id: 'rice', name: 'Rice (cooked)', brand: 'Generic', serv: '100g', cal: 130, p: 2.7, c: 28, f: 0.3, fib: 0.4, cat: 'carb' } as Food,
};

// 1. Nothing logged: no days.
ok(historyDays({ doses: [], liftSessions: [], nutritionLogs: [], findFood: () => undefined, waterHistory: {} }).length === 0, 'empty: no days');

// 2. Every type on one day, and a second day with only water.
const input: Parameters<typeof historyDays>[0] = {
  doses: [
    { id: 2, peptide: 'TB-500', date: '2026-12-09', time: '20:00', route: 'SubQ' },
    { id: 1, peptide: 'BPC-157', date: '2026-12-09', time: '08:00', route: 'SubQ', site: 'abd-ul' },
  ],
  liftSessions: [
    { id: 'a', date: '2026-12-09', exerciseId: 'bench', sets: [{ weight: 100, reps: 5 }, { weight: 100, reps: 4 }] },
    { id: 'b', date: '2026-12-09', exerciseId: 'walking', sets: [], cardio: { kind: 'walk', min: 30 } },
    { id: 'c', date: '2026-12-09', exerciseId: 'squat', sets: [] }, // an empty strength session: not a log
  ],
  nutritionLogs: [
    { id: 'n1', date: '2026-12-09', meal: 'breakfast', foodId: 'egg', servings: 3 },
    { id: 'n2', date: '2026-12-09', meal: 'lunch', foodId: 'rice', servings: 2 },
    { id: 'n3', date: '2026-12-09', meal: 'lunch', foodId: 'gone', servings: 1 }, // a deleted custom food
  ],
  findFood: (id) => foods[id],
  waterHistory: { '2026-12-09': 96, '2026-12-08': 64, '2026-12-07': 0 },
  waterToday: { date: '2026-12-10', entries: [{ t: 1, oz: 16 }], totalOz: 16 },
};
const days = historyDays(input);
ok(days.map((d) => d.date).join() === '2026-12-10,2026-12-09,2026-12-08', 'days newest first; a 0 oz day is not a day');
const d9 = days[1];
ok(d9.parts.join() === 'dose,lift,food,water', 'full day: all four parts in Hand order');
ok(d9.dose.map((x) => x.compound).join() === 'BPC-157,TB-500', 'doses sorted by time');
ok(compoundsOf(d9.dose).length === 2, 'two compounds');
ok(d9.lift.length === 2, 'empty strength session left out, cardio kept');
const lt = liftTotals(d9.lift);
ok(lt.lifts === 1 && lt.sets === 2 && lt.kg === 900 && lt.cardioMin === 30, 'lift totals: 1 lift, 2 sets, 900 kg, 30 min cardio');
const ft = foodTotals(d9.food);
ok(ft.kcal === 216 + 260 && Math.abs(ft.p - (18.9 + 5.4)) < 0.01, 'food totals from the food rows × servings; unknown food counts 0');
ok(d9.food.find((f) => f.id === 'n3')?.name === 'Food', 'a missing food still shows, named Food');
ok(mealsOf(d9.food).join() === 'breakfast,lunch', 'meals in eaten order');
ok(d9.water?.oz === 96, 'past water from history');
ok(days[0].parts.join() === 'water' && days[0].water?.entries.length === 1, "today's water from today's sips");
ok(days[2].parts.join() === 'water', 'a water-only day still counts');
ok(daysWith(days, 'water', '2026-12-08') === 3 && daysWith(days, 'dose', '2026-12-10') === 0, 'daysWith counts from a day');

// withTodayWater (the hook's two-step build) gives the same days as one pass.
{
  const { waterToday, ...rest } = { ...input };
  const two = withTodayWater(historyDays(rest), waterToday);
  ok(JSON.stringify(two) === JSON.stringify(days), "two-step build (today's water on top) matches one pass");
  const onDay = withTodayWater(historyDays(rest), { date: '2026-12-09', entries: [], totalOz: 20 });
  ok(onDay.find((d) => d.date === '2026-12-09')?.water?.oz === 20, "today's water replaces a day's total, never adds");
}

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
