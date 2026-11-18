// Lift swap (tracker w3-lift-swap, Fernando 11-17): the machine's taken, so show the closest
// replacement for the same muscle and a one-line "why it's similar" for the skeptics.
//
// Ranking: same muscle is required. Then same movement (press, row, squat…) first, then a
// different kind of equipment from the one that's taken, then lifts you've already logged (so the
// weight is pre-filled). The movement comes from the lift's name: lib/lifts.ts has no pattern field.
//
// The why lines say only what the movement and equipment are, nothing that needs a study.
import type { LiftExercise, LiftSession } from './lifts';

export type Pattern =
  | 'flat press' | 'incline press' | 'overhead press' | 'fly' | 'dip' | 'push-up'
  | 'row' | 'pulldown' | 'pull-up' | 'curl' | 'triceps extension' | 'raise' | 'face pull' | 'shrug'
  | 'squat' | 'hinge' | 'lunge' | 'leg extension' | 'leg curl' | 'calf raise' | 'hip thrust'
  | 'other';

const RULES: [RegExp, Pattern][] = [
  [/face pull|rear delt|reverse fly|reverse pec/i, 'face pull'],
  [/calf/i, 'calf raise'],
  [/leg ext|sissy/i, 'leg extension'],
  [/leg curl|ham curl|nordic|seated curl|lying curl|single-leg curl/i, 'leg curl'],
  [/hip thrust|glute bridge|bridge/i, 'hip thrust'],
  [/squat|leg press|hack|pendulum|belt sq/i, 'squat'],
  [/deadlift|rdl|good morning|hyperext|back ext|pull-through|swing/i, 'hinge'],
  [/lunge|split sq|step-up|step up/i, 'lunge'],
  [/pull-up|pullup|chin-up|chinup|muscle-up/i, 'pull-up'],
  [/pulldown|pull-down|pullover|straight-arm/i, 'pulldown'],
  [/row/i, 'row'],
  [/shrug/i, 'shrug'],
  [/push-up|pushup/i, 'push-up'],
  [/dip/i, 'dip'],
  [/fly|crossover|pec deck/i, 'fly'],
  [/incline.*(press|bench)|(press|bench).*incline/i, 'incline press'],
  [/overhead|shoulder press|military|ohp|arnold|landmine.*press|push press|handstand|pike/i, 'overhead press'],
  [/raise/i, 'raise'],
  [/pushdown|extension|skull|kickback|french|tate|jm press/i, 'triceps extension'],
  [/curl/i, 'curl'],
  [/press|bench/i, 'flat press'],
];

export function patternOf(ex: Pick<LiftExercise, 'l'>): Pattern {
  for (const [re, p] of RULES) if (re.test(ex.l)) return p;
  return 'other';
}

const EQUIP_NOTE: Record<string, string> = {
  barbell: 'Both arms share one bar, so it usually goes heaviest.',
  dumbbell: 'Each arm works on its own, so start a little lighter.',
  machine: 'The machine guides the path, so it is quick to set up.',
  cable: 'The cable keeps tension through the whole rep.',
  bw: 'Your body is the weight: match it with reps.',
  kb: 'The kettlebell sits differently in the hand, so start lighter.',
};

export type SwapOption = { ex: LiftExercise; why: string; closest: boolean; lastTop?: { weight: number; reps: number } };

export function swapOptions(current: LiftExercise, all: LiftExercise[], sessions: LiftSession[], exclude: string[] = [], max = 3): SwapOption[] {
  const pat = patternOf(current);
  const logged = new Map<string, LiftSession>();
  for (const s of sessions) {
    const was = logged.get(s.exerciseId);
    if (!was || s.date > was.date) logged.set(s.exerciseId, s);
  }
  const ranked = all
    .filter((e) => e.id !== current.id && !exclude.includes(e.id) && e.muscle === current.muscle && e.muscle !== 'Cardio')
    .map((e) => {
      const samePat = patternOf(e) === pat && pat !== 'other';
      const score = (samePat ? 100 : 0) + (e.equip !== current.equip ? 20 : 0) + (logged.has(e.id) ? 10 : 0) + (e.cat === current.cat ? 5 : 0);
      return { e, samePat, score };
    })
    .sort((a, b) => b.score - a.score || a.e.l.localeCompare(b.e.l))
    .slice(0, max);
  return ranked.map(({ e, samePat }, i) => {
    const move = samePat ? `Same ${pat} for the ${current.muscle.toLowerCase()}.` : `Works the ${current.muscle.toLowerCase()} too, with a different movement.`;
    const last = logged.get(e.id);
    const top = last?.sets.reduce<{ weight: number; reps: number } | undefined>((b, x) => (!b || x.weight > b.weight ? x : b), undefined);
    return { ex: e, why: `${move} ${EQUIP_NOTE[e.equip] ?? ''}`.trim(), closest: i === 0 && samePat, lastTop: top };
  });
}
