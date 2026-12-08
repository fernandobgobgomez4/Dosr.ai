// Learn's four homes, one per Hand card (lab LYKKjTaKaaqDZcWgHntrL6, his picks 12-05):
// A Dose, K Lift, Q Eat, J Water / Recover. Each home opens on a short guided path
// (content/learn/families.json), then a shelf with the rest of its lessons.
//
// A lesson's home is its own `family`; an older remote row without one keeps the
// bundled copy's home, then falls back to its path's. Lessons in a held path stay out.
// Pure: no React.
import familiesJson from '../../content/learn/families.json';
import { BUNDLED_LESSONS, PATHS } from './content';
import type { LessonState } from './progress';
import type { Family, LearnFamily, Lesson } from './types';

export const FAMILIES = familiesJson as LearnFamily[];
export const FAMILY_IDS: Family[] = FAMILIES.map((f) => f.id);

const isFamily = (v: unknown): v is Family => typeof v === 'string' && (FAMILY_IDS as string[]).includes(v);
const BUNDLED_FAMILY = new Map(BUNDLED_LESSONS.map((l) => [l.id, l.family]));

export function familyById(id: string | undefined): LearnFamily | undefined {
  return FAMILIES.find((f) => f.id === id);
}

export function familyOf(l: Lesson): Family {
  if (isFamily(l.family)) return l.family;
  const bundled = BUNDLED_FAMILY.get(l.id);
  if (isFamily(bundled)) return bundled;
  return PATHS.find((p) => p.id === l.path)?.family ?? 'lift';
}

const open = (l: Lesson) => !PATHS.find((p) => p.id === l.path)?.held;

/** Every open lesson in a home, the guided ones first in their order, then the shelf by path. */
export function familyLessons(lessons: Lesson[], f: LearnFamily): { guided: Lesson[]; shelf: Lesson[]; all: Lesson[] } {
  const mine = lessons.filter((l) => open(l) && familyOf(l) === f.id);
  const guided = f.guided.map((id) => mine.find((l) => l.id === id)).filter((l): l is Lesson => !!l);
  const rank = (l: Lesson) => PATHS.findIndex((p) => p.id === l.path);
  const shelf = mine.filter((l) => !guided.includes(l)).sort((a, b) => rank(a) - rank(b) || a.order - b.order);
  return { guided, shelf, all: [...guided, ...shelf] };
}

/** The next unfinished lesson on a home's guided path (the path screen's lit one); undefined once it's finished. */
export function nextGuided(lessons: Lesson[], f: LearnFamily, stateOf: (l: Lesson) => LessonState): Lesson | undefined {
  return familyLessons(lessons, f).guided.find((l) => stateOf(l) !== 'done');
}

/** A lesson whose path is held (still being re-checked). */
export const isHeld = (l: Lesson): boolean => !open(l);

/**
 * The trail on a compound's Library page (tunneling lab, part B): the Dose home's guided path,
 * then any Dose lesson whose path is held, kept on the trail and flagged rather than hidden.
 */
export function doseTrail(lessons: Lesson[]): Lesson[] {
  const f = familyById('dose');
  if (!f) return [];
  const guided = f.guided.map((id) => lessons.find((l) => l.id === id)).filter((l): l is Lesson => !!l);
  const held = lessons
    .filter((l) => isHeld(l) && familyOf(l) === 'dose' && !guided.includes(l))
    .sort((a, b) => a.path.localeCompare(b.path) || a.order - b.order);
  return [...guided, ...held];
}
