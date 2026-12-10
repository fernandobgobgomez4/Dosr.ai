// AI Coach reply generator — ported from the web AssistantScreen's buildReply
// (App.jsx:17895). Grounded in real user state from AppDataContext + the
// various persisted stores. Keyword-driven, returns one-sentence-to-paragraph
// responses using actual numbers when available.
//
// Swap-in path: replace `buildCoachReply` with an async call to the Anthropic
// API later — same signature (string, context) → string. The assistant
// screen treats this as a black box.
//
// ⚠️⚠️⚠️ CONSENT GATE REQUIRED BEFORE ANTHROPIC SWAP-IN ⚠️⚠️⚠️
// -----------------------------------------------------------------------------
// As of now this function runs 100% ON-DEVICE — it sends NOTHING to Anthropic or
// any third party. The reply is computed locally from `ctx`.
//
// BEFORE you replace this with a real Anthropic API call, an AI-CONSENT MODAL is
// REQUIRED. Apple mandates explicit user consent that NAMES the AI provider
// (Anthropic) before any user data is sent to a third party. Shipping the API
// call without the consent gate is an App Store rejection AND a privacy breach.
//
// The data this call would transmit is sensitive and extensive — ALL of it must
// be honestly disclosed in the consent copy:
//   • the user's message text          • username
//   • protocols (compounds/doses)      • dose logs
//   • body weights                     • lift sessions
//   • nutrition logs + goals           • streak
//   • demographics (age / sex / weight / body stats)
//   • conversation history
//
// DO NOT wire the Anthropic call without the consent gate in place first.
// (Consent gate belongs at the top of `send()` in app/more/assistant.tsx,
// before any data leaves the device. See the v-next AI-consent task.)
// -----------------------------------------------------------------------------

import type { Dose } from './streak';
import type { Protocol } from './AppDataContext';
import type { FoodLog, Goals } from './foods';
import { FOOD_DB } from './foods';
import { LIFT_EXERCISES, type LiftExercise, type LiftSession } from './lifts';
import type { Demographics } from './demographics';
import { localDateStr, shiftDays } from './dates';

export type WeightEntry = { date: string; kg: number };

export type CoachContext = {
  userName: string;
  protocols: Protocol[];
  doses: Dose[];
  weights: WeightEntry[];
  liftSessions: LiftSession[];
  // The user's own lifts. Optional so older callers still typecheck; without
  // it a custom lift is named by its raw `cu_<timestamp>` id.
  customExercises?: LiftExercise[];
  nutritionLogs: FoodLog[];
  nutritionGoals: Goals | null;
  streak: number;
  demographics: Demographics | null;
  unitSystem: string;
};

export function coachGreeting(userName: string): string {
  return `Hey ${userName || 'there'}, I'm Kuma. I'm here to help with your stack, training, nutrition, and recovery. Ask me anything, or try one of the suggestions below.`;
}

export type CoachSuggestion = { l: string; icon: string };

// Suggestion chips above the input bar, personalised to what the user has
// actually logged. A brand-new user (no stacks, doses, weights, nutrition
// goals, or lifts) gets a shared default set everyone in that state sees —
// and those defaults map to the engine's "you don't have X yet, here's how to
// start" guidance, so they're useful from the very first session.
export function buildCoachSuggestions(ctx: CoachContext): CoachSuggestion[] {
  const compounds = Array.from(
    new Set((ctx.protocols || []).flatMap((s) => (s.items || []).map((i) => i.compound))),
  ).filter(Boolean);
  const out: CoachSuggestion[] = [];

  if ((ctx.doses || []).length > 0 || ctx.streak > 0) {
    out.push({ l: "What's my streak?", icon: 'flame' });
  }
  if ((ctx.protocols || []).length > 0) {
    out.push({ l: 'Summarize my stack', icon: 'vial' });
    if (compounds[0]) out.push({ l: `When should I take ${compounds[0]}?`, icon: 'clock' });
  }
  if ((ctx.weights || []).length > 0) {
    out.push({ l: "How's my weight trending?", icon: 'trend' });
  }
  if (ctx.nutritionGoals?.cal) {
    out.push({ l: 'Am I hitting my calories?', icon: 'check' });
  }
  if ((ctx.liftSessions || []).length > 0) {
    out.push({ l: 'Help me plan a deload', icon: 'spark' });
  }

  // Nothing logged yet → the shared default set for empty accounts.
  if (out.length === 0) {
    return [
      { l: 'What can you help me with?', icon: 'spark' },
      { l: "What's my streak?", icon: 'flame' },
      { l: 'Summarize my stack', icon: 'vial' },
      { l: 'Am I hitting my calories?', icon: 'check' },
    ];
  }

  // Always keep a generic catch-all in the mix, capped to a tidy row.
  out.push({ l: 'What can you help me with?', icon: 'spark' });
  return out.slice(0, 6);
}

export function buildCoachReply(text: string, ctx: CoachContext): string {
  // ⚠️ CONSENT GATE REQUIRED BEFORE ANTHROPIC SWAP-IN — see file header.
  // This body is the exact spot a real Anthropic API call would replace. It runs
  // 100% on-device today (no third-party transmission). Do NOT introduce the
  // network call here without first shipping the AI-consent modal that names
  // Anthropic and discloses the data sent (message, username, protocols, doses,
  // weights, lifts, nutrition, streak, demographics, conversation history).
  const lc = text.toLowerCase();

  const isImperial = ctx.unitSystem === 'imperial';
  const wUnit = isImperial ? 'lb' : 'kg';
  const wDisp = (kg: number) => (isImperial ? (kg * 2.20462).toFixed(1) : kg.toFixed(1));

  const todayStr = localDateStr();
  const now = Date.now();

  // Lexical compare on local day-keys — `new Date(d.date)` reads a stored day as
  // UTC midnight, which drops/keeps the wrong doses at the window edge.
  const weekAgoStr = shiftDays(-6);
  const last7 = ctx.doses.filter((d) => (d.date || '') >= weekAgoStr);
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
    ctx.liftSessions.some((s) => s.sets.length > 0)
      ? [...ctx.liftSessions].filter((s) => s.sets.length > 0).sort((a, b) => b.date.localeCompare(a.date))[0] // strength only, not cardio (D19)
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
    const ex = [...LIFT_EXERCISES, ...(ctx.customExercises || [])].find(
      (e) => e.id === lastLift.exerciseId,
    );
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
    return "Snap a photo or screenshot of your lab report on the Bloodwork screen and I'll walk through each flagged marker — what it means, what tends to drive it, and what to do about it. Without numbers I can't give you anything useful.";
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
