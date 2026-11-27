// Sanity checks for lib/progress/score.ts. Run: npx tsx lib/progress/score.check.ts
// Plain assertions on built sample people, so a change to the rules that breaks
// the spec fails loudly. Not shipped (no screen imports it).
import { scoreShutter, weekChange, ratePctPerWeek, bpBand, lerp, dosesOnSchedule, type ScoreInput } from './score';

const TODAY = '2026-11-05';
const d = (n: number) => { const x = new Date(2026, 10, 5); x.setDate(x.getDate() - n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
let fails = 0;
const ok = (cond: boolean, msg: string) => { if (!cond) { fails++; console.log('FAIL', msg); } else console.log('ok  ', msg); };

const empty: ScoreInput = { today: TODAY, goal: 'fat', weights: [], checkins: [], lifts: [], plannedTrainingDays: 4, fuel: [], targets: { kcal: 2100, protein: 185 }, defaultTargets: false, doses: [], protocols: [], anyLogDays: [], draws: [], bp: [] };

// 1. Nothing logged: every blade off, no overall.
{
  const s = scoreShutter(empty);
  ok(s.blades.every((b) => b.state === 'off'), 'empty: all six blades Not tracked');
  ok(s.overall === null && s.open === 0, 'empty: no overall score');
}

// 2. A fat-loss person losing ~0.6%/wk, lifting, eating, on a daily stack.
const weights = Array.from({ length: 60 }, (_, k) => ({ date: d(59 - k), kg: 90 - k * 0.075 })).filter((_, k) => k % 7 !== 3);
const lifts = Array.from({ length: 16 }, (_, k) => ({ id: 's' + k, date: d(k * 3.5 | 0), exerciseId: ['bench', 'squat'][k % 2], sets: [{ weight: 100 + (16 - k) * 0.2, reps: 5 }] }));
const fuel = Array.from({ length: 26 }, (_, k) => ({ date: d(k), kcal: 2100 + ((k % 5) - 2) * 120, protein: k % 4 === 0 ? 150 : 190 }));
const doses = Array.from({ length: 28 }, (_, k) => ({ id: k, peptide: 'BPC-157', date: d(k) })).filter((_, k) => k !== 9);
const protocols = [{ id: 1, name: 'Stack 1', items: [{ compound: 'BPC-157', freq: 'Daily' }] }] as never;
const full: ScoreInput = {
  ...empty, weights, lifts, fuel, doses, protocols,
  checkins: [{ date: d(21), feel: 3, waistIn: 36 }, { date: d(14), feel: 4, waistIn: 35.75 }, { date: d(7), feel: 4, waistIn: 35.5 }, { date: d(0), feel: 4, waistIn: 35.25 }],
  anyLogDays: Array.from({ length: 28 }, (_, k) => d(k)),
  draws: [{ date: d(40), values: { hct: 47.1, hdl: 44 } }],
  bp: [{ date: d(2), sys: 124, dia: 78 }, { date: d(9), sys: 122, dia: 79 }, { date: d(16), sys: 126, dia: 77 }],
};
{
  const s = scoreShutter(full);
  const by = Object.fromEntries(s.blades.map((b) => [b.id, b]));
  console.log('   scores', s.blades.map((b) => `${b.id}:${b.score}(${b.state})`).join(' '), 'overall', s.overall, 'focus', s.focus);
  ok(s.blades.every((b) => b.state === 'active'), 'full: all six active');
  const r = ratePctPerWeek(weights, TODAY)!;
  ok(r < -0.4 && r > -1.0, `full: rate ${r.toFixed(2)}%/wk is in the loss zone`);
  ok(by.body.score! >= 85, `full: body strong when pace is in zone (${by.body.score})`);
  ok(by.health.score! >= 70 && !by.health.cap, `full: health good, no cap (${by.health.score})`);
  ok(Math.abs((dosesOnSchedule(doses, protocols, TODAY) ?? 0) - 27 / 28) < 0.01, 'full: 27 of 28 daily doses on schedule');
  ok(s.overall != null && s.overall > 60, `full: overall ${s.overall}`);
}

// 3. Guard-rail: hematocrit past 52 caps Health at 50, whatever else is fine.
{
  const s = scoreShutter({ ...full, draws: [{ date: d(10), values: { hct: 53.4, hdl: 50 } }] });
  const h = s.blades.find((b) => b.id === 'health')!;
  ok(h.score! <= 50 && !!h.cap, `cap: hct 53.4 caps health at ${h.score}`);
}

// 4. A gap is not a failure: no weigh-in for 14 days keeps a score and goes stale.
{
  const gap = { ...full, weights: weights.filter((w) => w.date <= d(14)) };
  const b = scoreShutter(gap).blades.find((x) => x.id === 'body')!;
  ok(b.state === 'stale' && b.score != null && /Last weigh-in \d+ days ago/.test(b.note || ''), `stale: body keeps ${b.score}, note "${b.note}"`);
}

// 5. Not lifting never hurts: no lifts → Strength off and out of the overall.
{
  const s = scoreShutter({ ...full, lifts: [] });
  ok(s.blades.find((b) => b.id === 'strength')!.state === 'off', 'off: no lifts → Strength Not tracked');
  ok(s.open === 5, 'off: overall counts 5 blades');
}

// 6. Pace curves hit the spec's anchors.
ok(lerp(0.75, [[0.5, 100], [1, 100]]) === 100, 'lerp: inside zone = 100');
ok(Math.round(lerp(0.25, [[0, 40], [0.5, 100]])) === 70, 'lerp: halfway to the zone = 70');
ok(bpBand(124, 79).label === 'Elevated' && bpBand(185, 90).crisis, 'bp: AHA bands');

// 7. Week change is computed.
{
  const wc = weekChange(full);
  ok(wc.overall != null, `week change: overall ${wc.overall}`);
}
// 8. New user (C6 #1): 21 daily weigh-ins losing 0.8%/wk is a real pace, not "no change".
{
  const early = Array.from({ length: 21 }, (_, k) => ({ date: d(20 - k), kg: 90 * Math.pow(0.992, k / 7) }));
  const r = ratePctPerWeek(early, TODAY);
  ok(r != null && r < -0.7 && r > -0.9, `early: rate from first weigh-in ${r?.toFixed(2)}%/wk`);
  const b = scoreShutter({ ...empty, weights: early }).blades.find((x) => x.id === 'body')!;
  ok(b.score! >= 85, `early: body strong at -0.8%/wk with 21 weigh-ins (${b.score})`);
  // Under 2 weeks of span: no pace, so Body stays off instead of scoring Pace as 0.
  const tooSoon = early.slice(-10);
  ok(ratePctPerWeek(tooSoon, TODAY) === null, 'early: 10 days of weigh-ins = no pace yet');
  ok(scoreShutter({ ...empty, weights: tooSoon }).blades[0].state === 'off', 'early: Body off until pace exists');
}
// 9. Week-ago uses only what existed then (C6 #10): a compound started 3 days ago was not
// "100% on schedule" a week ago, it had no schedule yet.
{
  const newDoses = [0, 1, 2].map((k) => ({ id: k, peptide: 'BPC-157', date: d(k) }));
  ok(dosesOnSchedule(newDoses, protocols, d(7)) === null, 'week-ago: doses started after that day = no schedule (was 100%)');
  const wc = weekChange({ ...full, doses: newDoses });
  const c = wc.before.blades.find((b) => b.id === 'consistency')!;
  ok(!c.parts.some((p) => p.label === 'Doses on schedule'), 'week-ago: consistency has no doses part a week ago');
  const felt = weekChange(full).before.blades.find((b) => b.id === 'recovery')!.parts[0].score;
  ok(Math.abs(felt - (65 + 85 + 85) / 3) < 0.01, `week-ago: recovery feel uses only check-ins up to then (${felt.toFixed(1)})`);
}

// 10. A stack added this week did not exist a week ago: no fake "+N" on Consistency.
{
  const newStack = [{ id: 2, name: 'New', startDate: d(3), items: [{ compound: 'TB-500', freq: 'Daily' }] }] as never;
  const wc = weekChange({ ...empty, protocols: newStack, doses: [0, 1, 2].map((k) => ({ id: k, peptide: 'TB-500', date: d(k) })) });
  const c = wc.before.blades.find((b) => b.id === 'consistency')!;
  ok(c.state === 'off' && wc.blades.consistency === null, `week-ago: stack started 3 days ago leaves last week's Consistency off (${c.state}, delta ${wc.blades.consistency})`);
}
// 11. Pace is robust and continuous.
{
  const series = (n: number) => Array.from({ length: n }, (_, k) => ({ date: d(n - 1 - k), kg: 90 * Math.pow(0.992, k / 7) }));
  // Steady -0.8%/wk walked from day 20 to day 60 of history: no day-to-day jump over 0.05.
  const all = series(61);
  let prev: number | null = null, jump = 0;
  const walk: string[] = [];
  for (let age = 20; age <= 60; age++) {
    const r = ratePctPerWeek(all.slice(0, age + 1), all[age].date)!;
    if (prev != null) jump = Math.max(jump, Math.abs(r - prev));
    prev = r;
    walk.push(`${age}:${r.toFixed(2)}`);
  }
  console.log('   pace by day', walk.join(' '));
  ok(jump < 0.05, `pace: no jump bigger than 0.05 from day 20 to 60 (max ${jump.toFixed(3)})`);
  // One 10 kg typo among 21 daily weigh-ins barely moves it.
  const typo = series(21).map((w, k) => (k === 15 ? { ...w, kg: w.kg + 10 } : w));
  const rt = ratePctPerWeek(typo, TODAY)!;
  ok(rt < -0.7 && rt > -0.9, `pace: one 10 kg outlier, rate still ${rt.toFixed(2)}%/wk`);
  // Five weigh-ins on one day are one day: not enough for a pace.
  const oneDay = Array.from({ length: 5 }, (_, k) => ({ date: d(0), kg: 90 + k * 0.1 })).concat([{ date: d(16), kg: 91 }]);
  ok(ratePctPerWeek(oneDay, TODAY) === null, 'pace: 5 weigh-ins on one day + 1 more = 2 days, no pace');
}
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
