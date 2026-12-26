// The Hand's K, Q and J cards, worked out in one place: Home, the Lifts page and the Nutrition page show the
// same card (what's done, out of how many) for the same day.
import type { HandPart } from './TodayHand';
import type { useGymToday } from '../gym/GymMode';
import { cardioMinutesOn } from '../../lib/cardio';
import { liftCount } from '../../lib/gymPlan';
import type { LiftExercise, LiftSession } from '../../lib/lifts';
import { planNext } from '../../lib/nextLift';
import { mealLogged, type MealState } from '../../lib/nutritionPlan';
import { toUnit } from '../../lib/water';
import { plateOf } from './HandFaces';

type Face = Omit<HandPart, 'onTap' | 'onHold'>;
type GymDay = ReturnType<typeof useGymToday>;

/** The K card asks for lifts: a workout is running, or they came to lift, or they train their own split. The
 *  starter alone never asks: someone who came for food can log one lift and be done. */
export const liftAsks = (g: GymDay, focus: string[], sessions: LiftSession[]) => g.live || focus.includes('lift') || (!g.starter && sessions.length > 0);

/** `asks`: the card has something to finish (liftAsks). Without it the card is
 *  there to tap, and a log fills it: goal 0, like the Ace on a rest day, neither counts nor blocks a royal hand. */
export function liftFace(g: GymDay, sessions: LiftSession[], today: string, { asks, rest = g.rest }: { asks: boolean; rest?: boolean }): Face {
  const lifted = sessions.some((x) => x.date === today && !x.cardio);
  const cardio = cardioMinutesOn(sessions, today) > 0;
  const card = (label: string, done: number, goal: number): Face => ({ key: 'lift', label, n: done, goal, pips: Math.max(1, Math.min(goal, 8)), filled: Math.min(done, 8), live: g.live });
  // A rest day (an off weekday in their plan) reads "Rest"; a tap still opens it. A lift or cardio logged on it
  // fills it, so no log leaves the card empty (D19).
  if (rest) return lifted ? card('Lift', 1, 1) : cardio ? card('Cardio', 1, 1) : card('Rest', 0, 0);
  return card('Lift', ...liftCount({ starter: g.starter, live: g.live, done: g.doneIds.length, total: g.lifts.length, lifted, asks }));
}

/** The lift "One lift" opens on: the day's next one. The starter isn't their list, so there their own history goes first. */
export function oneLift(g: GymDay, sessions: LiftSession[], all: LiftExercise[], today: string): LiftExercise | undefined {
  const plan = planNext(sessions, all, today);
  const theirs = plan?.lifts.find((l) => !l.doneToday)?.ex;
  const id = g.lifts.find((x) => !g.doneIds.includes(x));
  const planned = id ? all.find((e) => e.id === id) : undefined;
  return (g.starter ? theirs : undefined) ?? planned ?? theirs ?? plan?.lifts[0]?.ex;
}

/** Meals logged over meals today. The plate fills by macros, only on THEIR targets. */
export function foodFace(meals: MealState[], eaten: Parameters<typeof plateOf>[0], targets: Parameters<typeof plateOf>[1], hasTargets: boolean): Face {
  const ate = meals.filter(mealLogged).length;
  return { key: 'food', label: 'Food', n: ate, goal: meals.length, pips: Math.max(1, Math.min(meals.length, 8)), filled: Math.min(ate, 8), plate: hasTargets ? plateOf(eaten, targets) ?? undefined : undefined };
}

/** oz as is; ml as litres to one decimal, so the number fits a card (1.9/3.0, not 1893/2957). */
const cardWater = (oz: number, units: 'oz' | 'ml') => (units === 'ml' ? Math.round(toUnit(oz, 'ml') / 100) / 10 : Math.round(oz));
/** One drop filling. Done on the real ounces, not the rounded card number (audit 11-18 #10: 63.5 of 64 oz flipped it). */
export function waterFace(total: number, goal: number, units: 'oz' | 'ml', step: number): Face {
  const pips = Math.max(1, Math.min(12, Math.ceil(goal / step)));
  const done = total >= goal;
  return { key: 'water', label: 'Water', n: cardWater(total, units), goal: cardWater(goal, units), done, pips, filled: done ? pips : Math.min(pips - 1, Math.floor((total / goal) * pips)), drop: goal > 0 ? total / goal : undefined };
}
