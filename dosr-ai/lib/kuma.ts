// Kuma, the red panda (E28, 1.1; lab 7zjwped4H1unrti3LVJyN9, his calls 12-06: 1A 2B 4A, outfits his to tune).
// Everything Kuma SAYS and WEARS lives here, as data, so copy and unlock rules change in one place:
//   onboardingLine() — his line on each onboarding page (call 1A: every page; 2B: on the compounds page
//                      he only says "Optional. Skip it if you like.")
//   REACTION_LINES   — what he says when you log (components/Panda.tsx plays the pose + chirp)
//   OUTFITS          — the closet: six items, each with its unlock rule and an art slot
//
// Rules from Alex's mascot spec stay: no line ever mentions an amount, and he never reacts to a dose or
// compound log. Never the headband panda.

import type { IconName } from '../components/Icon';

// ── Onboarding ───────────────────────────────────────────────────────────────
export type KumaPeek = 'neutral' | 'look' | 'blink' | 'chew' | 'proud';
export type OnboardingStep = 'welcome' | 'goal' | 'level' | 'body' | 'dose' | 'done';
export type KumaDirection = 'fat' | 'muscle' | 'both' | 'maintain';

export function onboardingLine(x: {
  step: OnboardingStep;
  name: string;
  direction: KumaDirection | null;
  /** The pick on this Your level screen (0 = newest), or null before one. */
  level: 0 | 1 | 2 | null | undefined;
}): { line: string; pose: KumaPeek } {
  const n = x.name.trim();
  switch (x.step) {
    case 'welcome':
      return n ? { line: `Nice to meet you, ${n}.`, pose: 'blink' } : { line: "Oh, hey. I'm Kuma. I'll walk you through this.", pose: 'neutral' };
    case 'goal': {
      const by: Record<KumaDirection, { line: string; pose: KumaPeek }> = {
        fat: { line: 'Lose fat, keep the muscle. Food leads.', pose: 'chew' },
        muscle: { line: "All right, all right. Let's build.", pose: 'neutral' },
        both: { line: 'Both? Slower, but it works.', pose: 'look' },
        maintain: { line: 'Hold the line. I like it.', pose: 'blink' },
      };
      return x.direction ? by[x.direction] : { line: `What are we chasing${n ? `, ${n}` : ''}?`, pose: 'look' };
    }
    case 'level':
      if (x.level === 0) return { line: 'Everyone starts somewhere.', pose: 'blink' };
      if (x.level === 2) return { line: 'Oh, you know your way around.', pose: 'neutral' };
      return { line: 'No wrong answer here.', pose: 'look' };
    case 'body':
      return { line: 'Asked once. I promise.', pose: 'look' };
    case 'dose':
      return { line: 'Optional. Skip it if you like.', pose: 'neutral' };
    case 'done':
      return { line: `${n || 'Okay'}, here's what we're doing.`, pose: 'proud' };
  }
}

// ── Reactions to logs ────────────────────────────────────────────────────────
// One is picked at random, never the same twice in a row (Panda.tsx). No amounts, no doses.
export type KumaReaction = 'meal-first' | 'meal' | 'workout' | 'pr' | 'goal' | 'water' | 'pro';
export const REACTION_LINES: Record<KumaReaction, string[]> = {
  'meal-first': ['First meal in. We’re rolling.', 'There it is. Day’s started.'],
  meal: ['Logged. Keep it coming.', 'Good pick.', 'Noted. Protein first, always.'],
  workout: ['All right, all right. Work done.', 'That’s a session. Rest up.', 'Logged. Same energy next time.'],
  pr: ['New best. I saw that.', 'PR! Look at you.', 'That’s a new record.'],
  goal: ['Target hit for today.', 'Goal reached. Easy, right?'],
  water: ['Sip logged.', 'Hydrated panda, happy panda.'],
  pro: ['Welcome to Pro. Let’s get to work.'],
};

// ── The closet ───────────────────────────────────────────────────────────────
// Six items (art prompts: vault WIKI/Dosr-AI/labs/kuma/Art-Prompts-12-10.md). Unlocks are earned and
// stay earned: a broken streak never takes an outfit back. Fernando may change the rules: edit `need`.
//
// ART SLOTS: each outfit's full-body PNG is `assets/mascot/kuma-<id>.png` (transparent, 1024²).
// Until a file lands, `art` is null and the closet shows the proud pose with the item's icon as the
// stand-in. To add one: drop the file in, then set `art: require('../assets/mascot/kuma-<id>.png')`.
export type OutfitId = 'belt' | 'apron' | 'medal' | 'bottle' | 'glasses' | 'hoodie';
/** `streak` is today's streak: once it reaches a rule, the item stays unlocked (the closet stores it). */
export type KumaStats = { streak: number; meals: number; prs: number; waterDays: number; lessons: number };
export type Outfit = {
  id: OutfitId;
  name: string;
  /** How to earn it, shown under a locked item. */
  how: string;
  /** Progress toward it: [have, need]. */
  need: (s: KumaStats) => [number, number];
  /** Icon (components/Icon) on the stand-in until the art lands. */
  icon: IconName;
  art: number | null;
};

export const OUTFITS: Outfit[] = [
  { id: 'belt', name: 'Lifting belt', how: 'Keep a 7-day streak', need: (s) => [s.streak, 7], icon: 'flame', art: null },
  { id: 'apron', name: 'Apron', how: 'Log 10 meals', need: (s) => [s.meals, 10], icon: 'heart', art: null },
  { id: 'medal', name: 'PR medal', how: 'Set your first PR', need: (s) => [s.prs, 1], icon: 'badge', art: null },
  { id: 'bottle', name: 'Bottle sling', how: 'Log water on 7 days', need: (s) => [s.waterDays, 7], icon: 'droplet', art: null },
  { id: 'glasses', name: 'Reading glasses', how: 'Finish 5 lessons', need: (s) => [s.lessons, 5], icon: 'book', art: null },
  { id: 'hoodie', name: 'Hoodie', how: 'Keep a 30-day streak', need: (s) => [s.streak, 30], icon: 'flame', art: null },
];

/** Items earned now (by the numbers), whether or not they were earned before. */
export function earnedNow(s: KumaStats): OutfitId[] {
  return OUTFITS.filter((o) => { const [have, need] = o.need(s); return have >= need; }).map((o) => o.id);
}

export type Closet = { unlocked: OutfitId[]; wearing: OutfitId | null };
export const EMPTY_CLOSET: Closet = { unlocked: [], wearing: null };

/** Fold today's numbers into the stored closet: new unlocks are added, none are ever removed. */
export function withUnlocks(c: Closet, s: KumaStats): { closet: Closet; fresh: OutfitId[] } {
  const fresh = earnedNow(s).filter((id) => !c.unlocked.includes(id));
  return { closet: fresh.length ? { ...c, unlocked: [...c.unlocked, ...fresh] } : c, fresh };
}
