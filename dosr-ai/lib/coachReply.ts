// AI Coach reply generator — ported from the web AssistantScreen's buildReply
// (App.jsx:17895). Grounded in real user state from AppDataContext + the
// various persisted stores. Keyword-driven, returns one-sentence-to-paragraph
// responses using actual numbers when available.
//
// Swap-in path: replace `buildCoachReply` with an async call to the Anthropic
// API later — same signature (string, context) → string. The assistant
// screen treats this as a black box.

import type { Dose } from './streak';
import type { Protocol } from './AppDataContext';
import type { FoodLog, Goals } from './foods';
import { FOOD_DB } from './foods';
import { LIFT_EXERCISES, type LiftSession } from './lifts';
import type { Demographics } from './demographics';

export type WeightEntry = { date: string; kg: number };

export type CoachContext = {
  userName: string;
  protocols: Protocol[];
  doses: Dose[];
  weights: WeightEntry[];
  liftSessions: LiftSession[];
  nutritionLogs: FoodLog[];
  nutritionGoals: Goals | null;
  streak: number;
  demographics: Demographics | null;
  unitSystem: string;
};

export function coachGreeting(userName: string): string {
  return `Hey ${userName || 'there'} — I'm here to help with your stack, training, nutrition, and recovery. Ask me anything, or try one of the suggestions below.`;
}

export function buildCoachReply(text: string, ctx: CoachContext): string {
  const lc = text.toLowerCase();

  const isImperial = ctx.unitSystem === 'imperial';
  const wUnit = isImperial ? 'lb' : 'kg';
  const wDisp = (kg: number) => (isImperial ? (kg * 2.20462).toFixed(1) : kg.toFixed(1));

  const todayStr = new Date().toISOString().split('T')[0];
  const now = Date.now();

  const last7 = ctx.doses.filter((d) => now - new Date(d.date || 0).getTime() < 7 * 86400000);
  const dosesToday = ctx.doses.filter((d) => d.date === todayStr).length;
  const totalDoses = ctx.doses.length;
  const myStacks = ctx.protocols || [];
  const myCompounds = Array.from(
    new Set(myStacks.flatMap((s) => (s.items || []).map((i) => i.compound))),
  );

  const sortedWeights = [...ctx.weights].sort((a, b) => a.date.localeCompare(b.date));
  const latestWeightKg = sortedWeights.length > 0 ? sortedWeights[sortedWeights.length - 1].kg : null;
  // Pre-period weight = ~14 entries back, or oldest if fewer
  const preIdx = Math.max(0, sortedWeights.length - 14);
  const oldestRecentWeightKg = sortedWeights.length > 1 ? sortedWeights[preIdx].kg : null;
  const weightTrendKg =
    latestWeightKg != null && oldestRecentWeightKg != null
      ? latestWeightKg - oldestRecentWeightKg
      : null;

  const lastLift =
    ctx.liftSessions.length > 0
      ? [...ctx.liftSessions].sort((a, b) => b.date.localeCompare(a.date))[0]
      : null;

  // ── Streak / adherence ─────────────────────────────────────────────────────
  if (lc.includes('streak') || lc.includes('adherence') || lc.includes('consistency')) {
    if (ctx.streak === 0 && totalDoses === 0) {
      return "You haven't logged a streak yet — log your first dose on Home to kick it off. I'll start tracking from there.";
    }
    return `You're on a ${ctx.streak}-day streak with ${totalDoses} total dose${totalDoses === 1 ? '' : 's'} logged. ${last7.length} in the last 7 days. Consistency is the entire game — keep showing up.`;
  }

  // ── Stack summary ──────────────────────────────────────────────────────────
  if (
    lc.includes('my stack') ||
    lc.includes('summarize') ||
    lc.includes('what am i') ||
    lc.includes('what compounds')
  ) {
    if (myStacks.length === 0) {
      return "You don't have any stacks set up yet. Head to Home → build your first stack and I'll be able to comment on it specifically.";
    }
    const stackList = myStacks
      .map((s) => `${s.name} (${s.items.length} compound${s.items.length === 1 ? '' : 's'})`)
      .join(', ');
    const compoundList =
      myCompounds.length > 0
        ? ` (${myCompounds.slice(0, 5).join(', ')}${myCompounds.length > 5 ? '…' : ''})`
        : '';
    return `You're running ${myStacks.length} stack${myStacks.length === 1 ? '' : 's'}: ${stackList}. Across them: ${myCompounds.length} unique compound${myCompounds.length === 1 ? '' : 's'}${compoundList}. Want me to flag anything specific — timing, interactions, or counters?`;
  }

  // ── Weight trend ───────────────────────────────────────────────────────────
  if (
    lc.includes('weight') &&
    (lc.includes('trend') ||
      lc.includes('changing') ||
      lc.includes('losing') ||
      lc.includes('gaining'))
  ) {
    if (latestWeightKg == null) {
      return "I don't see any weight entries yet — log one on the Progress page and I'll be able to track the trend from there.";
    }
    if (weightTrendKg == null) {
      return `Latest weight: ${wDisp(latestWeightKg)} ${wUnit}. Log a few more days and I'll be able to give you a real trend.`;
    }
    const dir = weightTrendKg < -0.3 ? 'down' : weightTrendKg > 0.3 ? 'up' : 'holding steady';
    const sign = weightTrendKg > 0 ? '+' : '';
    const advice =
      dir === 'holding steady'
        ? "Plateau-ish. If that's not the goal, calories or sleep is usually where it breaks."
        : dir === 'down'
          ? 'Nice work. Keep protein high to protect lean mass.'
          : "If that's intentional, great. If not, check weekend calories and step count first.";
    return `Latest weight: ${wDisp(latestWeightKg)} ${wUnit}. Over the last ~2 weeks you're ${dir} (${sign}${wDisp(weightTrendKg)} ${wUnit}). ${advice}`;
  }

  // ── Today's logging status ─────────────────────────────────────────────────
  if (lc.includes('today') && (lc.includes('dose') || lc.includes('logged'))) {
    if (dosesToday === 0) {
      return 'Nothing logged today yet. Tap the green button on Home to log your first dose of the day.';
    }
    return `You've logged ${dosesToday} dose${dosesToday === 1 ? '' : 's'} today. Last 7 days total: ${last7.length}.`;
  }

  // ── Nutrition / calories ───────────────────────────────────────────────────
  if (
    lc.includes('calorie') ||
    lc.includes('macro') ||
    lc.includes('nutrition') ||
    lc.includes('eat') ||
    lc.includes('lunch') ||
    lc.includes('dinner')
  ) {
    const goal = ctx.nutritionGoals?.cal;
    const proteinGoal = ctx.nutritionGoals?.p;
    const todayLogs = ctx.nutritionLogs.filter((l) => l.date === todayStr);
    // FoodLog stores foodId × servings; compute totals via FOOD_DB.
    let todayCal = 0;
    let todayP = 0;
    todayLogs.forEach((l) => {
      const food = FOOD_DB.find((f) => f.id === l.foodId);
      if (!food) return;
      todayCal += (food.cal || 0) * l.servings;
      todayP += (food.p || 0) * l.servings;
    });
    if (!goal) {
      return 'Set your goals on the Nutrition page (or fill in demographics in Settings) and I can tell you exactly where you are vs. target.';
    }
    const remaining = Math.max(0, goal - todayCal);
    const proteinPct = proteinGoal ? Math.round((todayP / proteinGoal) * 100) : null;
    const proteinPart = proteinGoal
      ? `, protein at ${Math.round(todayP)}/${proteinGoal}g (${proteinPct}%)`
      : '';
    const tail = remaining > 0 ? `~${Math.round(remaining)} cal left.` : 'Over goal — easy day tomorrow.';
    return `Today: ${Math.round(todayCal)} of ${goal} cal (${Math.round((todayCal / goal) * 100)}%)${proteinPart}. ${tail}`;
  }

  // ── Lifts / training ───────────────────────────────────────────────────────
  if (
    lc.includes('deload') ||
    lc.includes('stalling') ||
    lc.includes('lift') ||
    lc.includes('training') ||
    lc.includes('workout')
  ) {
    if (!lastLift) {
      return "I don't see any lift sessions yet — log one on Progress → Lifts and I'll be able to comment on your training specifically.";
    }
    const ex = LIFT_EXERCISES.find((e) => e.id === lastLift.exerciseId);
    const daysAgo = Math.round((now - new Date(lastLift.date).getTime()) / 86400000);
    const when = daysAgo === 0 ? 'today' : daysAgo === 1 ? 'yesterday' : `${daysAgo} days ago`;
    return `Last session: ${ex?.l || lastLift.exerciseId}, ${when}. ${lastLift.sets.length} sets logged. For a deload week: drop intensity ~30% (work weight only, not warm-ups), hold volume similar, keep protein at 1g/lb. Come back at week 6 fresh.`;
  }

  // ── Dose timing ────────────────────────────────────────────────────────────
  if (
    lc.includes('ipamorelin') ||
    lc.includes('timing') ||
    lc.includes('when should') ||
    lc.includes('when to')
  ) {
    const has = (name: string) =>
      myCompounds.some((c) => c.toLowerCase().includes(name.toLowerCase()));
    if (lc.includes('ipamorelin') || has('Ipamorelin')) {
      return 'Ipamorelin: empty stomach, 30+ min from last meal. Pre-bed pulse (1.5–2h after dinner) is golden for sleep + GH overlap. AM and pre-workout are the other strong slots. If you stack with CJC-1295 no-DAC, mix in the same syringe.';
    }
    return "Tell me which compound you're asking about — I'll give you the standard timing for it and how it stacks against the rest of what you're running.";
  }

  // ── Bloodwork ──────────────────────────────────────────────────────────────
  if (lc.includes('blood') || lc.includes('lab') || lc.includes('hct') || lc.includes('e2')) {
    return "Upload a lab PDF on the Bloodwork screen and I'll walk through each flagged marker — what it means, what tends to drive it, and what to do about it. Without numbers I can't give you anything useful.";
  }

  // ── Mood / motivation — kept short, no fake hype ───────────────────────────
  if (
    lc.includes('tired') ||
    lc.includes('motivation') ||
    lc.includes('hype') ||
    lc.includes("can't")
  ) {
    return totalDoses > 7
      ? `You've logged ${totalDoses} doses on a ${ctx.streak}-day streak. That's not nothing — that's the work. Today doesn't have to be your best, it just has to count.`
      : 'The first two weeks are the hardest. Just log one dose today. Then we\'ll talk about the next one.';
  }

  // ── Fallback — honest about scope, but actually useful ─────────────────────
  const weightPart = latestWeightKg
    ? `latest weight ${wDisp(latestWeightKg)} ${wUnit}`
    : 'no weights yet';
  return `I can pull from your real data — doses, weights, stacks, lifts, nutrition logs — and give you specific answers. Try asking about your streak, weight trend, today's macros, or a specific compound's timing. Right now: ${totalDoses} dose${totalDoses === 1 ? '' : 's'} logged, ${myStacks.length} stack${myStacks.length === 1 ? '' : 's'} active, ${weightPart}.`;
}
