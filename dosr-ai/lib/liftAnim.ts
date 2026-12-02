// What the 3D side knows about each app lift (content/lifts/anim.json, written by
// Documents/DOSR-AI-3D/scripts/app_anim_json.mjs after every export): the
// animation id, its phase names, primary muscles, three cues and the common
// mistake. A lift missing from the file has no animation yet; its page shows
// the muscle view instead, lit from the lift's muscle group below.
import animJson from '../content/lifts/anim.json';
import { LIFT_PLAYER_URL } from '../components/LiftPlayer';
import { liftsFor, nextDay, type GymPlan } from './gymPlan';

export type LiftAnim = { a: string; phases: string[]; muscles: string[]; cues: string[]; mistake: string };

const ANIM = animJson as Record<string, LiftAnim>;

export const liftAnim = (id: string): LiftAnim | null => ANIM[id] ?? null;

/** The poster frame (first frame, app background baked) for a lift's list row. */
export const liftPoster = (id: string, body: 'm' | 'f' = 'm'): string | null => {
  const a = ANIM[id]?.a;
  return a ? `${LIFT_PLAYER_URL}thumbs/${a}_${body}.jpg` : null;
};

// lib/lifts.ts muscle group → the player's muscle names, for the muscle view.
const GROUP_MUSCLES: Record<string, string[]> = {
  Back: ['Lats', 'Upper back', 'Rear delts'],
  Biceps: ['Biceps', 'Forearms'],
  Calves: ['Calves'],
  Cardio: ['Quads', 'Glutes', 'Hamstrings', 'Calves'],
  Chest: ['Chest', 'Front delts', 'Triceps'],
  Core: ['Abs', 'Obliques'],
  Forearms: ['Forearms'],
  Glutes: ['Glutes', 'Hamstrings'],
  Hamstrings: ['Hamstrings', 'Glutes'],
  Quads: ['Quads', 'Glutes'],
  Shoulders: ['Front delts', 'Side delts', 'Rear delts'],
  Triceps: ['Triceps'],
};

/** Muscles to light for a lift: the animation's own list, else its group's. */
export const liftMuscles = (id: string, group: string): string[] => ANIM[id]?.muscles ?? GROUP_MUSCLES[group] ?? [];

/** The plan's first lift with a 3D guide (next training day, in order), else Air Squat. One
 *  answer for onboarding's first step, The Deal and Home's first-week card, so they agree. */
export function firstPlanLift(plan: GymPlan): string {
  const day = nextDay(plan);
  return (day ? liftsFor(plan, day) : []).find((l) => liftAnim(l.exerciseId))?.exerciseId ?? 'airsq';
}
