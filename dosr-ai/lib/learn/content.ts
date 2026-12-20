// Learn content: the lessons bundled with the app, plus the newer copy from
// Supabase once the `lessons` table exists (supabase/migrations/0028_lessons.sql).
//
// The bundled JSON is the floor: the app always has these, offline or not. A
// remote lesson with the same id replaces the bundled one, and a new id adds a
// lesson, so lessons written after this build still reach users with no build
// and no OTA. Everything remote goes through isLesson() first: the player
// trusts the schema, so a malformed row is dropped, never drawn.
//
// Fails quiet like lib/appRelease.ts: no table, no network or a bad row all
// mean "use what we have".
import { useEffect, useMemo } from 'react';
import { usePersistentState } from '../storage';
import { supabase } from '../supabase';
import type { LearnPath, Lesson, LessonCard, Term } from './types';

import pathsJson from '../../content/learn/paths.json';
import termsJson from '../../content/learn/terms.json';
import backToBack from '../../content/learn/lessons/back-to-back.json';
import bracing from '../../content/learn/lessons/bracing.json';
import choosingASplit from '../../content/learn/lessons/choosing-a-split.json';
import compoundVsIsolation from '../../content/learn/lessons/compound-vs-isolation.json';
import deloadWeeks from '../../content/learn/lessons/deload-weeks.json';
import hardSets from '../../content/learn/lessons/hard-sets.json';
import liftChart from '../../content/learn/lessons/lift-chart.json';
import orderYourWorkout from '../../content/learn/lessons/order-your-workout.json';
import progressiveOverload from '../../content/learn/lessons/progressive-overload.json';
import setsRepsRest from '../../content/learn/lessons/sets-reps-rest.json';
import twiceAWeek from '../../content/learn/lessons/twice-a-week.json';
import yourCalorieNumber from '../../content/learn/lessons/your-calorie-number.json';
import proteinPerDay from '../../content/learn/lessons/protein-per-day.json';
import buildAPlate from '../../content/learn/lessons/build-a-plate.json';
import servingSizes from '../../content/learn/lessons/serving-sizes.json';
import howMuchWater from '../../content/learn/lessons/how-much-water.json';
import doesCoffeeCount from '../../content/learn/lessons/does-coffee-count.json';
import whyWaterMatters from '../../content/learn/lessons/why-water-matters.json';
import tooMuchWater from '../../content/learn/lessons/too-much-water.json';
import creatine from '../../content/learn/lessons/creatine.json';
import preWorkoutFuel from '../../content/learn/lessons/pre-workout-fuel.json';
import seedOils from '../../content/learn/lessons/seed-oils.json';
import eatingOnAGlp1 from '../../content/learn/lessons/eating-on-a-glp1.json';
import heartRateZones from '../../content/learn/lessons/heart-rate-zones.json';
import benchSetup from '../../content/learn/lessons/bench-setup.json';
import howToReconstitute from '../../content/learn/lessons/how-to-reconstitute.json';
import howToPin from '../../content/learn/lessons/how-to-pin.json';
import howToPinIm from '../../content/learn/lessons/how-to-pin-im.json';
import anaBloodWork from '../../content/learn/lessons/anabolics-blood-work.json';
import anaThickBlood from '../../content/learn/lessons/anabolics-thick-blood.json';
import anaHeart from '../../content/learn/lessons/anabolics-heart.json';
import anaLiverKidneys from '../../content/learn/lessons/anabolics-liver-kidneys.json';
import anaComingOff from '../../content/learn/lessons/anabolics-coming-off.json';
import anaFertility from '../../content/learn/lessons/anabolics-fertility.json';
import anaMind from '../../content/learn/lessons/anabolics-mind.json';
import introJson from '../../content/learn/intro/how-to-use-dosr-ai.json';
import guideCompoundsJson from '../../content/learn/guides/guide-compounds.json';
import guideHistoryJson from '../../content/learn/guides/guide-history.json';
import guideBloodworkJson from '../../content/learn/guides/guide-bloodwork.json';

// The app's own run-through (D38): the first book on Learn's shelf, wearing the Shutter. It sits
// outside every home and path (so it never counts toward one) and outside the remote list, so a
// lessons-table row can't replace it. New users get it as Today's minute until they've read it.
export const INTRO_ID = 'how-to-use-dosr-ai';
export const INTRO_LESSON = introJson as Lesson;

/** A page's own how-to (C191, 12-20): "New here?" under the page's title opens it. Like the run-through it sits
 *  outside every home, path and shelf, never counts toward one, and no remote row can replace it. */
export const PAGE_GUIDES: Record<string, Lesson> = Object.fromEntries(
  [guideCompoundsJson, guideHistoryJson, guideBloodworkJson].map((j) => [j.id, j as Lesson]),
);

/** The lessons that live outside Learn's shelves: the run-through and the page guides. */
export const OFF_SHELF: Record<string, Lesson> = { [INTRO_ID]: INTRO_LESSON, ...PAGE_GUIDES };
export const isOffShelf = (id: string): boolean => id in OFF_SHELF;

// A new bundled lesson is one import above and one entry here.
const BUNDLED_RAW: unknown[] = [
  setsRepsRest,
  liftChart,
  progressiveOverload,
  compoundVsIsolation,
  hardSets,
  orderYourWorkout,
  bracing,
  deloadWeeks,
  benchSetup,
  howToReconstitute,
  howToPin,
  howToPinIm,
  twiceAWeek,
  choosingASplit,
  backToBack,
  yourCalorieNumber,
  proteinPerDay,
  buildAPlate,
  servingSizes,
  creatine,
  preWorkoutFuel,
  seedOils,
  whyWaterMatters,
  howMuchWater,
  tooMuchWater,
  doesCoffeeCount,
  heartRateZones,
  anaBloodWork,
  anaThickBlood,
  anaHeart,
  anaLiverKidneys,
  anaComingOff,
  anaFertility,
  anaMind,
  eatingOnAGlp1,
];

const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function isCard(c: unknown): c is LessonCard {
  const x = c as Record<string, unknown>;
  if (!x || typeof x !== 'object') return false;
  switch (x.type) {
    case 'text':
      return isStr(x.body) && (x.panda === undefined || isStr(x.panda));
    case 'slider':
      return (
        isStr(x.title) &&
        isNum(x.min) &&
        isNum(x.max) &&
        isNum(x.start) &&
        (x.max as number) > (x.min as number) &&
        Array.isArray(x.zones) &&
        x.zones.length > 0 &&
        x.zones.every((z) => z && isNum(z.upTo) && isStr(z.title) && isStr(z.body) && isStr(z.label))
      );
    case 'scale':
      return (
        isStr(x.title) &&
        Array.isArray(x.options) &&
        x.options.length >= 2 &&
        x.options.every((o) => o && isStr(o.label) && isStr(o.title) && isStr(o.body))
      );
    default:
      // Unknown types (e.g. 'figure') pass so newer lessons keep their slot;
      // the player skips them.
      return isStr(x.type);
  }
}

export function isLesson(l: unknown): l is Lesson {
  const x = l as Record<string, unknown>;
  if (!x || typeof x !== 'object') return false;
  if (!isStr(x.id) || !isStr(x.path) || !isStr(x.title) || !isStr(x.source)) return false;
  if (!isNum(x.order) || !isNum(x.minutes)) return false;
  if (x.evidence !== 'Strong' && x.evidence !== 'Mixed' && x.evidence !== 'Early') return false;
  if (!Array.isArray(x.cards) || x.cards.length === 0 || !x.cards.every(isCard)) return false;
  if (x.action != null) {
    const a = x.action as Record<string, unknown>;
    // Routes stay inside the app: a remote row can't send anyone to a website.
    if (a.kind !== 'open' || !isStr(a.label) || !isStr(a.route) || !(a.route as string).startsWith('/')) return false;
  }
  return true;
}

export const BUNDLED_LESSONS: Lesson[] = BUNDLED_RAW.filter(isLesson);
export const PATHS = pathsJson as LearnPath[];
export const TERMS = termsJson as Record<string, Term>;

const byOrder = (a: Lesson, b: Lesson) => a.path.localeCompare(b.path) || a.order - b.order;

// One successful fetch per launch, however many screens read lessons. Marked only
// once it lands (C5 #23): opening Learn offline no longer blocks new lessons for the
// rest of the launch, the next screen that reads lessons tries again.
let fetchedThisLaunch = false;
let fetching = false;

// Remote rows are cached on the phone, so the newest lessons are there on the
// next cold start even with no signal.
export function useLessons(): Lesson[] {
  return useLessonsCache().lessons;
}

/** The lessons plus whether the phone's cache has loaded (C5 #22): a remote-only lesson isn't "not found" before then. */
export function useLessonsCache(): { lessons: Lesson[]; hydrated: boolean } {
  const [remote, setRemote, hydrated] = usePersistentState<Lesson[]>('learnLessonsCache', []);

  useEffect(() => {
    if (fetchedThisLaunch || fetching) return;
    fetching = true;
    let active = true;
    (async () => {
      try {
        const { data, error } = await supabase.from('lessons').select('body').eq('published', true);
        if (!active || error || !data) return;
        fetchedThisLaunch = true;
        setRemote(data.map((r: { body: unknown }) => r.body).filter(isLesson));
      } catch {
        // Offline or no table yet: keep the cache.
      } finally {
        fetching = false;
      }
    })();
    return () => {
      active = false;
    };
  }, [setRemote]);

  const lessons = useMemo(() => {
    const merged = new Map<string, Lesson>();
    for (const l of BUNDLED_LESSONS) merged.set(l.id, l);
    for (const l of remote) if (isLesson(l)) merged.set(l.id, l);
    return [...merged.values()].sort(byOrder);
  }, [remote]);
  return useMemo(() => ({ lessons, hydrated }), [lessons, hydrated]);
}

export function lessonsInPath(lessons: Lesson[], pathId: string): Lesson[] {
  return lessons.filter((l) => l.path === pathId).sort((a, b) => a.order - b.order);
}
