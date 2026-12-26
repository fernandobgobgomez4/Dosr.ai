// Progress numbers (then / now, doses taken of planned): run with `npx sucrase-node lib/progress/gains.check.ts`.
/* eslint-disable import/first -- the zone is set before anything reads a date */
process.env.TZ = 'America/New_York'; // the evening cases need a zone behind UTC
import { getScheduledToday, type Dose } from '../streak';
import { daysBetween, localDateStr, parseLocalDate } from '../dates';
import type { Protocol, ProtocolItem } from '../AppDataContext';
import type { LiftSession } from '../lifts';
import { doseGain, foodGain, headline, pairLabels, readText, trainingGains, waterGain, weightRead, type Gain, type Read } from './gainsMath';
import { dosePlan, dosesOnSchedule } from './dosePlan'; // what score.ts scores with

let failed = 0;
const ok = (name: string, got: unknown, want: unknown) => { const g = JSON.stringify(got), w = JSON.stringify(want); console.log(`${g === w ? 'ok  ' : 'FAIL'} ${name} ${g === w ? `(${g})` : `(got ${g}, want ${w})`}`); if (g !== w) failed++; };
const TODAY = '2026-12-26';
const add = (d: string, n: number) => { const x = parseLocalDate(d); x.setDate(x.getDate() + n); return localDateStr(x); };
const ago = (n: number) => add(TODAY, -n);
const range = (from: number, to: number, keep: (k: number) => boolean = () => true) => Array.from({ length: from - to + 1 }, (_, k) => k).filter(keep).map((k) => ago(from - k)); // k = days after the first
let id = 1;
const log = (days: string[], c = 'A', times = 1): Dose[] => days.flatMap((date) => Array.from({ length: times }, () => ({ id: id++, peptide: c, date })));
const stack = (startDate: string | undefined, items: (Partial<ProtocolItem> & { freq: ProtocolItem['freq'] })[], more: Partial<Protocol> = {}): Protocol => ({ id: 1, name: 'S', startDate, items: items.map((i) => ({ compound: 'A', dose: '', ...i })), ...more } as Protocol);
const t = (g: Gain | null, r: Read | null | undefined) => (g && r ? readText(g, r) : null);
const pair = (g: Gain | null) => [t(g, g?.then), t(g, g?.now)];

// ── Every dose taken, eight weeks: four weeks then, four weeks now ──
const dow = (d: string) => parseLocalDate(d).getDay();
const S = 56; // the first day, 56 days ago: day 57 today
const all = (freq: ProtocolItem['freq'], days: string[], times = 1) => pair(doseGain(log(days, 'A', times), [stack(days[0], [{ freq }])], TODAY));
const mwf = range(61, 0).filter((d) => [1, 3, 5].includes(dow(d)));
ok('Mon/Wed/Fri by weekday', all({ type: 'weekday', days: ['mon', 'wed', 'fri'] }, mwf), ['12 of 12', '12 of 12']);
ok('3x weekly, taken Mon/Wed/Fri', all('3x weekly', mwf), ['12 of 12', '12 of 12']);
ok('every other day', all('Every other day', range(S, 0, (k) => k % 2 === 0)), ['14 of 14', '14 of 14']);
ok('daily', all('Daily', range(S, 0)), ['28 of 28', '28 of 28']);
ok('2x daily', all('2x daily', range(S, 0), 2), ['56 of 56', '56 of 56']);
ok('2x daily, one of the two', all('2x daily', range(S, 0)), ['28 of 56', '28 of 56']);
ok('every 8 hours', all({ type: 'interval', hoursBetween: 8 }, range(S, 0), 3), ['84 of 84', '84 of 84']);
ok('2x weekly', all('2x weekly', range(S, 0, (k) => k % 7 === 0 || k % 7 === 3)), ['8 of 8', '8 of 8']);
ok('weekly', all('Weekly', range(S, 0, (k) => k % 7 === 0)), ['4 of 4', '4 of 4']);
ok('weekly with a note', all('Weekly (titrated)', range(S, 0, (k) => k % 7 === 0)), ['4 of 4', '4 of 4']);
ok('bi-weekly', all('Bi-weekly', range(S, 0, (k) => k % 14 === 0)), ['2 of 2', '2 of 2']);
ok('weekly, half taken', all('Weekly', range(S, 0, (k) => k % 14 === 0)), ['2 of 4', '2 of 4']);
ok('every other day, moved a day by one late dose', all('EOD', range(S, 0, (k) => (k < 30 ? k % 2 === 0 : k % 2 === 1))), ['14 of 14', '14 of 14']);
ok('as needed has no plan: a plain count', all('As needed', range(S, 0, (k) => k % 7 === 0)), ['4', '4']);

// Someone who takes what Home says is due, each day, is never shown a miss: the two agree.
const RealDate = Date;
const at = (d: string) => { const now = parseLocalDate(d).getTime() + 20 * 3600e3; globalThis.Date = class extends RealDate { constructor(...a: unknown[]) { super(...((a.length ? a : [now]) as [number])); } static now() { return now; } } as DateConstructor; };
for (const freq of ['Daily', '2x daily', '3x daily', 'AM daily', 'Every other day', '3x weekly', '2x weekly', 'Weekly', 'Bi-weekly', { type: 'weekday', days: ['tue', 'sat'] }, { type: 'interval', hoursBetween: 12 }] as ProtocolItem['freq'][]) {
  const plan = [stack(ago(100), [{ freq }])];
  let doses: Dose[] = []; const missed: string[] = [], scores = new Set<number | null>();
  for (let n = 100; n >= 0; n--) {
    at(ago(n));
    getScheduledToday(plan, doses).forEach((s) => { doses = [...doses, ...log([ago(n)], 'A', s.perDay ?? 1)]; });
    const g = doseGain(doses, plan, ago(n));
    // The first week still holds days to come; after it, every number shown is full.
    if (n <= 93) [g?.then, g?.now].forEach((r) => { if (r && r.v !== r.of) missed.push(`day ${101 - n}: ${r.v} of ${r.of}`); });
    scores.add(dosesOnSchedule(doses, plan, ago(n)));
  }
  globalThis.Date = RealDate;
  ok(`Home's due list followed for 100 days, ${typeof freq === 'string' ? freq : freq.type}`, missed, []);
  ok('  its score is 100% every day', [...scores].filter((x) => x !== null), [1]);
}

// ── More than planned ──
ok('extra doses never read 13 of 12', all('3x weekly', range(S, 0)), ['12 of 12', '12 of 12']);
ok('two on one day do not cover a missed day', all('Daily', range(S, 0, (k) => k % 2 === 0), 2), ['14 of 28', '14 of 28']);
ok("one compound's extras do not hide another's misses", pair(doseGain([...log(range(S, 0), 'A', 3), ...log(range(S, 0, (k) => k % 2 === 0), 'B')], [stack(ago(S), [{ freq: 'Daily' }, { compound: 'B', freq: 'Daily' }])], TODAY)), ['42 of 56', '42 of 56']);
ok('the same compound in two stacks is planned once', pair(doseGain(log(range(S, 0)), [stack(ago(S), [{ freq: 'Daily' }]), stack(ago(S), [{ freq: 'Daily' }], { id: 2 })], TODAY)), ['28 of 28', '28 of 28']);

// ── Only while it was active ──
const late = [...log(range(S, 0)), ...log(range(28, 0), 'B')];
ok('added 4 weeks ago, with its own start date', pair(doseGain(late, [stack(ago(S), [{ freq: 'Daily' }, { compound: 'B', freq: 'Daily', startDate: ago(28) }])], TODAY)), ['28 of 28', '56 of 56']);
ok('added 4 weeks ago, no start date stored', pair(doseGain(late, [stack(ago(S), [{ freq: 'Daily' }, { compound: 'B', freq: 'Daily' }])], TODAY)), ['28 of 28', '56 of 56']);
ok('added 4 weeks ago in a new stack', pair(doseGain(late, [stack(ago(S), [{ freq: 'Daily' }]), stack(ago(28), [{ compound: 'B', freq: 'Daily' }], { id: 2 })], TODAY)), ['28 of 28', '56 of 56']);
ok('one compound ended two weeks ago', pair(doseGain([...log(range(S, 0)), ...log(range(S, 14), 'B')], [stack(ago(S), [{ freq: 'Daily' }, { compound: 'B', freq: 'Daily', endDate: ago(14) }])], TODAY)), ['56 of 56', '43 of 43']);
ok('a stack that ran its 6 weeks', pair(doseGain(log(range(S, 15)), [stack(ago(S), [{ freq: 'Daily' }], { weeks: 6 })], TODAY)), ['28 of 28', '14 of 14']);
const over = doseGain(log(range(100, 45)), [stack(ago(100), [{ freq: 'Daily' }], { weeks: 8 })], TODAY);
ok('a finished cycle shows its last stretch, dated', [...pair(over), over?.now?.date], ['28 of 28', '28 of 28', ago(45)]);
ok('off weeks of a cycle are not misses', pair(doseGain(log(range(S, 0, (k) => k % 28 < 14)), [stack(ago(S), [{ freq: 'Daily' }], { cycleOnWeeks: 2, cycleOffWeeks: 2 })], TODAY)), ['14 of 14', '14 of 14']);

// ── "Doses on schedule" (score.ts) is the shelf's own count ──
const agree = (name: string, doses: Dose[], plan: Protocol[], want: number) => ok(`score and shelf agree: ${name}`, [dosesOnSchedule(doses, plan, TODAY), doseGain(doses, plan, TODAY)?.now?.f], [want, want]);
const daily = [stack(ago(S), [{ freq: 'Daily' }])];
agree('misses every fourth day', log(range(S, 0, (k) => k % 4 !== 1)), daily, 21 / 28);
agree('weekly, one of four missed', log([S, 49, 42, 35, 28, 14, 7].map(ago)), [stack(ago(S), [{ freq: 'Weekly' }])], 3 / 4);
agree('2x daily, evenings missed', log(range(S, 0)), [stack(ago(S), [{ freq: '2x daily' }])], 1 / 2);
agree('a compound added two weeks ago', [...log(range(S, 0)), ...log(range(14, 0), 'B')], [stack(ago(S), [{ freq: 'Daily' }, { compound: 'B', freq: 'Daily' }])], 1);
agree('a cycle that ended two weeks ago', log(range(S, 15)), [stack(ago(S), [{ freq: 'Daily' }], { weeks: 6 })], 1);
agree("today's dose still to come", log(range(S, 1)), daily, 1);
ok('score: a cycle long over has none', dosesOnSchedule(log(range(100, 45)), [stack(ago(100), [{ freq: 'Daily' }], { weeks: 8 })], TODAY), null);
ok('score: a new user', [dosesOnSchedule([], daily, TODAY), dosesOnSchedule([], [stack(ago(3), [{ freq: 'Daily', startDate: ago(3) }])], TODAY), dosesOnSchedule(log([TODAY]), [stack(TODAY, [{ freq: 'Daily' }])], TODAY)], [null, null, 1]);
ok('score: nothing taken in four weeks', dosesOnSchedule(log(range(S, 40)), daily, TODAY), 0);

// ── Stopped while the plan still runs: a zero, not the last good month ──
const both = (doses: Dose[], plan: Protocol[]) => { const g = doseGain(doses, plan, TODAY); return [t(g, g?.now), dosesOnSchedule(doses, plan, TODAY)]; };
ok('daily, stopped 40 days ago', both(log(range(100, 40)), [stack(ago(100), [{ freq: 'Daily' }])]), ['0 of 28', 0]);
ok('daily, stopped 8 days ago on day 41', both(log(range(40, 8)), [stack(ago(40), [{ freq: 'Daily' }])]), ['0 of 7', 21 / 28]);
ok('off weeks now: the last stretch, not a zero', both(log(range(84, 29)), [stack(ago(84), [{ freq: 'Daily' }], { cycleOnWeeks: 8, cycleOffWeeks: 4 })]), ['28 of 28', null]);
ok('day 9, nothing logged since the first week', pair(doseGain(log(range(8, 2)), [stack(ago(8), [{ freq: 'Daily' }])], TODAY)), ['7 of 7', null]);

// ── In the stack, never logged ──
const never = [{ freq: 'Daily' }, { compound: 'B', freq: 'Daily' }];
ok('just joined an old stack, never logged: no misses', both(log(range(S, 0)), [stack(ago(S), never)]), ['28 of 28', 1]);
ok('then counted from its first dose', both([...log(range(S, 0)), ...log(range(9, 0), 'B')], [stack(ago(S), never)]), ['37 of 37', 1]);
const second = (startDate: string | undefined, more: Partial<Protocol>) => [stack(ago(S), [{ freq: 'Daily' }]), stack(startDate, [{ compound: 'B', freq: 'Daily' }], more)];
ok('the only compound of an older stack swapped yesterday: no misses', both(log(range(S, 0)), second(ago(S), { id: 2 })), ['28 of 28', 1]);
ok('swapped in a stack with no start date', both(log(range(S, 0)), second(undefined, { id: new Date(2026, 9, 31, 21).getTime() })), ['28 of 28', 1]);
ok('nothing at all logged since its stack began: due from that day', both(log(range(S, 41)), second(ago(40), { id: 2 })), ['0 of 56', 0]);
ok('the same, from the day it was made', both(log(range(S, 41)), second(undefined, { id: new Date(2026, 10, 16, 21).getTime() })), ['0 of 56', 0]);
ok('nothing logged since, no date stored: not counted', both(log(range(S, 41)), second(undefined, { id: 2 })), ['0 of 28', 0]);

// ── A second cycle, or logging long before the stack: the plain count keeps the zero too ──
const again = [stack(ago(60), [{ freq: 'Daily' }])];
ok('restarted 60 days ago, stopped 40 days ago', both(log([...range(200, 150), ...range(60, 40)]), again), ['0 of 28', 0]);
ok('logged long before the stack, then stopped', both(log([ago(120), ...range(60, 40)]), again), ['0 of 28', 0]);
ok('restarted and still going: a plain count', both(log([...range(200, 150), ...range(60, 0)]), again), ['28', 1]);

// ── One day late ──
const lateOn = (freq: ProtocolItem['freq'], given: number[], start: number) => { const seen: string[] = []; for (let n = 14; n >= 0; n--) { const d = given.filter((x) => x >= n).map(ago), g = doseGain(log(d), [stack(ago(start), [{ freq }])], ago(n)); if (g?.now && g.now.v !== g.now.of) seen.push(`${n}: ${t(g, g.now)}`); const x = dosesOnSchedule(log(d), [stack(ago(start), [{ freq }])], ago(n)); if (x !== 1) seen.push(`${n}: score ${x}`); } return seen; };
ok('weekly, one dose a day late: never short', lateOn('Weekly', [35, 28, 21, 14, 6], 35), []);
ok('weekly by weekday, one dose a day late: never short', lateOn({ type: 'weekday', days: ['sat'] }, [35, 28, 21, 14, 6, 0], 35), []);
ok('bi-weekly, a day late', lateOn('Bi-weekly', [43, 29, 14, 0], 43), []);
ok('monthly, a day late', lateOn('Monthly', [38, 7], 38), []);
ok('weekly, two days late: a miss until it is taken', both(log([30, 23, 16, 9].map(ago)), [stack(ago(30), [{ freq: 'Weekly' }])]), ['0 of 1', 3 / 4]);

// ── Monthly: always a reading once a dose has been planned ──
const month = [stack(ago(100), [{ freq: 'Monthly' }])];
const gaps: number[] = [];
for (let n = 100; n >= 0; n--) if (dosesOnSchedule(log([100, 70, 40, 10].map(ago)), month, ago(n)) !== 1) gaps.push(101 - n);
ok('monthly, every dose taken: 100% on each of 101 days', gaps, []);
ok('monthly, day 30', dosesOnSchedule(log([ago(29)]), [stack(ago(29), [{ freq: 'Monthly' }])], TODAY), 1);

// ── Evening in the US: 8:30 pm on day N is already N+1 in UTC ──
const evening = new Date(2026, 10, 30, 20, 30).toISOString();
ok('the stored start is the next UTC day', evening.slice(0, 10), '2026-12-01');
const eve = doseGain(log(range(26, 0)), [stack(evening, [{ freq: 'Daily' }])], TODAY);
ok('started in the evening: counts from that local day', [eve?.first, ...pair(eve)], ['2026-11-30', '7 of 7', '7 of 7']);
ok('started in the evening: a 2-week stack ends on its local day', pair(doseGain(log(range(26, 13)), [stack(evening, [{ freq: 'Daily' }], { weeks: 2 })], TODAY)), ['7 of 7', '7 of 7']);

// ── Then and now never share a day, and now is never today ──
const fuel = (days: string[], g = (_d: string) => 100) => days.map((date) => ({ date, kcal: 2000, protein: g(date) }));
for (const d of [14, 15, 56, 57]) {
  const days = range(d - 1, 0);
  // Protein = the day's own number, so an average says which days were read.
  const g = foodGain(fuel(days, (x) => daysBetween(days[0], x) + 1), 150, TODAY)!;
  const w = d > 56 ? 28 : d > 14 ? 7 : 1;
  ok(`day ${d}: ${w} day${w > 1 ? 's' : ''} then, ${w} now`, [g.w, g.then.v, g.now?.v], [w, Math.round((w + 1) / 2), Math.round(d - 1 - (w - 1) / 2)]);
}
const shared: string[] = [];
for (let d = 1; d <= 130; d++) {
  const g = foodGain(fuel(range(d - 1, 0)), 150, TODAY)!;
  const end = add(g.first, g.w - 1);
  if (g.now && (add(g.now.date, 1 - g.w) <= end || g.now.date >= TODAY)) shared.push(`day ${d}`);
}
ok('days 1 to 130: then and now apart, now before today', shared, []);

const small = (d: string) => (d === TODAY ? 20 : 150);
ok("now is the last full day, not today's unfinished one", foodGain(fuel(range(5, 0), small), 150, TODAY)?.now?.v, 150);
const two = foodGain(fuel(range(1, 0), small), 150, TODAY)!;
ok('day 2: yesterday, and now waits for tomorrow', [two.then.v, two.now, pairLabels(two, TODAY)[1], two.steps[0]?.v], [150, null, 'Tomorrow', 150]);
const skipped = foodGain(fuel([ago(5), ago(4), TODAY], small), 150, TODAY)!;
ok('nothing yesterday: the last full day, dated', [skipped.now?.v, skipped.now?.date], [150, ago(4)]);
const water = (h: Record<string, number>, today: number, ml = false) => waterGain(h, today, () => 100, ml ? 'ml' : 'oz', (oz, u) => (u === 'ml' ? Math.round((oz * 29.5735) / 10) * 10 : Math.round(oz)), TODAY);
ok('water: now is yesterday', water({ [ago(2)]: 60, [ago(1)]: 80 }, 8)?.now?.v, 80);
ok('water in ml', water({ [ago(2)]: 60, [ago(1)]: 80 }, 8, true)?.now?.v, 2370);

// ── A gap ──
const gap = foodGain(fuel([...range(90, 70), ...range(10, 0)]), 150, TODAY)!;
ok('a gap is not counted as zeros', [gap.then.v, gap.now?.v, gap.steps[1]?.v ?? null, gap.steps[2]?.v ?? null], [100, 100, 100, null]);
ok('a gap in a dose plan is misses', pair(doseGain(log([...range(S, 29), ...range(7, 0)]), [stack(ago(S), [{ freq: 'Daily' }])], TODAY)), ['28 of 28', '7 of 28']);

// ── Training ──
const gym = { customExercises: [], machineSetups: {} };
const lift = (date: string, lb: number): LiftSession => ({ id: `l${id++}`, date, exerciseId: 'bench', sets: [{ weight: lb / 2.20462, reps: 5 }] });
const run = (date: string, min: number): LiftSession => ({ id: `c${id++}`, date, exerciseId: 'run', sets: [], cardio: { kind: 'run', min } });
const press = [lift(ago(30), 135), lift(ago(2), 185)];
const lb = trainingGains(press, gym, 'lb', TODAY)[0], kg = trainingGains(press, gym, 'kg', TODAY)[0];
ok('lb', [...pair(lb), lb.unit, headline(lb).n], ['135', '185', 'lb', '+50']);
ok('kg', [kg.unit, Math.round(kg.then.v), Math.round(kg.now!.v)], ['kg', 61, 84]);
ok('weight in lb and kg', [weightRead([{ date: ago(9), kg: 90 }, { date: TODAY, kg: 88.5 }], 'lb'), weightRead([{ date: ago(9), kg: 90 }, { date: TODAY, kg: 88.5 }], 'kg')], [{ then: 198, now: 195, unit: 'lb' }, { then: 90, now: 88.5, unit: 'kg' }]);
const cardio = trainingGains(range(27, 0, (k) => k % 7 === 0 || k % 7 === 3).map((d) => run(d, daysBetween(ago(27), d) < 7 ? 20 : 45)), gym, 'lb', TODAY);
ok('cardio only: minutes a week', [cardio.length, cardio[0].name, cardio[0].unit, ...pair(cardio[0])], [1, 'Cardio a week', 'min', '40', '90']);
const c1 = trainingGains([run(TODAY, 25)], gym, 'lb', TODAY)[0];
ok('cardio only, day 1', [c1.name, c1.then.v, c1.now, pairLabels(c1, TODAY)], ['Cardio this week', 25, null, ['Today', 'Next week']]);
const lead = (xs: LiftSession[]) => trainingGains(xs, gym, 'lb', TODAY).map((g) => g.id);
ok('lifts and cardio this week: the lifts lead', lead([...press, run(ago(1), 30)]), ['bench', 'cardio']);
ok('one old lift, cardio since: cardio leads', lead([lift(ago(60), 135), run(ago(20), 30), run(ago(1), 30)]), ['cardio', 'bench']);
ok('both long ago: the later one leads', lead([lift(ago(40), 135), run(ago(60), 30)]), ['bench', 'cardio']);

// ── A new user ──
ok('nothing logged', [doseGain([], [], TODAY), doseGain([], [stack(TODAY, [{ freq: 'Daily' }])], TODAY), foodGain([], 150, TODAY), water({}, 0), trainingGains([], gym, 'lb', TODAY), weightRead([], 'lb')], [null, null, null, null, [], null]);
const d1 = doseGain(log([TODAY]), [stack(TODAY, [{ freq: 'Daily' }])], TODAY);
ok('day 1: one dose of this week, no now yet', [...pair(d1), pairLabels(d1!, TODAY)], ['1 of 7', null, ['Today', 'Next week']]);
ok('day 1: one meal', [foodGain(fuel([TODAY]), 150, TODAY)?.then.v, foodGain(fuel([TODAY]), 150, TODAY)?.now], [100, null]);
ok('no stack: a plain count', pair(doseGain(log(range(20, 0)), [], TODAY)), ['7', '7']);

// ── Random plans and logs (seeded: the same ones every run; N=2500 for a long run) ──
let seed = 20261226;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1)), pick = <T,>(xs: T[]): T => xs[int(0, xs.length - 1)];
const FREQS: ProtocolItem['freq'][] = ['Daily', '2x daily', '3x daily', 'Every other day', 'Weekly', 'Bi-weekly', 'Monthly', '3x weekly', '2x weekly', { type: 'weekday', days: ['mon', 'wed', 'fri'] }, { type: 'weekday', days: ['sun'] }, { type: 'interval', hoursBetween: 12 }];
const loose = (plan: Protocol[]) => plan.some((p) => p.items.some((i) => i.freq === '3x weekly' || i.freq === '2x weekly'));
/** A life with the app: stacks added, restarted, swapped, ended, cycled; Home's list followed as `take` says. */
function life(take: (day: number, len: number) => 'yes' | 'no' | 'late') {
  const len = int(16, 130), more = () => (rnd() < 0.15 ? { weeks: int(2, 10) } : rnd() < 0.15 ? { cycleOnWeeks: int(1, 4), cycleOffWeeks: int(1, 4) } : {});
  let next = 0; // a new name each time: a compound whose frequency was changed is judged by today's (the old one isn't stored)
  const item = (n: number) => ({ compound: `C${next++}`, freq: pick(FREQS), ...(rnd() < 0.2 ? { startDate: ago(n) } : {}) });
  let plan: Protocol[] = [], doses: Dose[] = []; const owed: { c: string; n: number }[] = [];
  const add = (n: number) => { plan = [...plan, stack(ago(n), Array.from({ length: int(1, 2) }, () => item(n)), { id: plan.length + 1, ...more() })]; };
  if (rnd() < 0.25) doses = log(range(len + int(20, 90), len + 15, () => rnd() < 0.5), pick(['C0', 'C1', 'Z'])); // logging long before any stack
  add(len);
  for (let n = len; n >= 0; n--) {
    if (n < len && plan.length < 3 && rnd() < 0.012) add(n);
    if (n < len && rnd() < 0.01) { const i = int(0, plan.length - 1); plan = plan.map((p, j) => (j === i ? { ...p, startDate: ago(n), items: p.items.map((x) => ({ ...x, startDate: x.startDate ? ago(n) : undefined })) } : p)); } // restarted
    if (n < len && rnd() < 0.01) { const i = int(0, plan.length - 1), it = item(n); plan = plan.map((p, j) => (j === i ? { ...p, items: [{ dose: '', ...it }, ...p.items.slice(1)] } : p)); } // swapped
    at(ago(n));
    owed.splice(0).forEach((o) => { doses = [...doses, ...log([ago(n)], o.c, o.n)]; });
    getScheduledToday(plan, doses).forEach((s) => {
      if (doses.some((d) => d.peptide === s.compound && d.date === ago(n))) return;
      const how = take(n, len), k = s.perDay ?? 1;
      if (how === 'yes') doses = [...doses, ...log([ago(n)], s.compound, k)]; else if (how === 'late') owed.push({ c: s.compound, n: k });
    });
    globalThis.Date = RealDate;
  }
  return { plan, doses, len };
}
const story = (x: { plan: Protocol[]; doses: Dose[] }) => JSON.stringify([x.plan.map((p) => [p.startDate, p.weeks, p.cycleOnWeeks, p.cycleOffWeeks, p.items.map((i) => [i.compound, i.freq, i.startDate])]), x.doses.slice(-12).map((d) => `${d.peptide}${d.date.slice(5)}`).join(' ')]).slice(0, 700);
const bad: Record<string, string[]> = { agree: [], cap: [], short: [], zero: [] };
let compared = 0, followed = 0, stopped = 0;
/** What must hold for anyone. */
function sane(x: { plan: Protocol[]; doses: Dose[] }) {
  const g = doseGain(x.doses, x.plan, TODAY), score = dosesOnSchedule(x.doses, x.plan, TODAY), now = g?.now;
  if ([g?.then, now, ...(g?.steps ?? [])].some((r) => r?.of && r.v > r.of) || (score ?? 0) > 1) bad.cap.push(story(x));
  if (!g || !now || now.date !== ago(1)) return { g, score };
  const same = dosePlan(x.doses, x.plan, TODAY).count(ago(g.w), ago(1)); // the score's count, over the shelf's own window
  compared++;
  if (now.of ? now.v !== same.taken || now.of !== same.planned || (g.w === 28 && Math.abs(score! - now.f) > 1e-9) : same.planned && !same.taken) bad.agree.push(`${t(g, now)} vs ${same.taken} of ${same.planned}, ${score}: ${story(x)}`);
  return { g, score };
}
for (let i = 0; i < Number(process.env.N ?? 100); i++) {
  // Follows Home every day.
  const all = life(() => 'yes'), a = sane(all);
  followed++;
  const now = a.g?.now, short = (now?.of && now.v < now.of) || (a.score ?? 1) < 1;
  // Known edge: 2x / 3x weekly has no fixed days, so right after a start or restart its week can be one ahead of Home's.
  const r28 = dosePlan(all.doses, all.plan, TODAY).count(ago(28), ago(1));
  if (short && !(loose(all.plan) && r28.planned - r28.taken <= 1)) bad.short.push(`${t(a.g, now)}, ${a.score}: ${story(all)}`);
  // Misses, gaps and late doses.
  const p = rnd(), gap = int(0, 100), l = life((n) => (n < gap && n > gap - 15 ? 'no' : rnd() < p ? 'yes' : rnd() < 0.5 ? 'late' : 'no'));
  sane(l);
  // Stops, with the plan still running.
  const end = int(1, 90), q = life((n) => (n < end ? 'no' : 'yes')), s = sane(q), c = dosePlan(q.doses, q.plan, TODAY);
  const w = s.g?.w ?? 0, lastDose = q.doses.map((d) => d.date).sort().pop();
  if (s.g && lastDose && s.g.days > 2 * w && c.counted.length && lastDose < ago(w) && c.count(ago(w), ago(1)).planned) { stopped++; if (s.g.now?.v !== 0 || !s.g.now.of || (w === 28 && s.score !== 0)) bad.zero.push(`${t(s.g, s.g.now)}, ${s.score}: ${story(q)}`); }
}
ok(`random: shelf and score agree (${compared} compared)`, bad.agree.slice(0, 2), []);
ok('random: never more than planned', bad.cap.slice(0, 2), []);
ok(`random: following Home is never short (${followed} people)`, bad.short.slice(0, 2), []);
ok(`random: a stopped plan reads zero (${stopped} people)`, bad.zero.slice(0, 2), []);

if (failed) process.exit(1);
