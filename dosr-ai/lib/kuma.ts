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
// Six items (art prompts: vault WIKI/Dosr-AI/labs/kuma/Art-Prompts-12-10.md). E30, his calls 12-10:
//   - every item is earnable FREE (no Pro tags); Pro unlocks all six at once;
//   - earned stays earned: a broken streak or an ended trial never takes one back (the closet stores them);
//   - the rules are data (`UNLOCKS` and each outfit's `rule`): swap a rule here and nothing else changes.
// He confirmed 1-3 (joining, first log, a plan); 4-6 (first photo, 7-day flame, first PR) are Command's
// proposal, pending his swap.
export type OutfitId = 'belt' | 'apron' | 'medal' | 'bottle' | 'glasses' | 'hoodie';
/** What the closet counts. `joined` = the welcome gift was opened (1 once, for good). */
export type KumaStats = { joined: number; logs: number; plan: number; photos: number; streak: number; prs: number };
export type UnlockId = 'join' | 'firstLog' | 'plan' | 'firstPhoto' | 'flame7' | 'firstPr';
/** Each unlock: the line under a locked item ("Earned by …") and progress toward it, [have, need]. */
export const UNLOCKS: Record<UnlockId, { how: string; need: (s: KumaStats) => [number, number] }> = {
  join: { how: 'joining DOSR-AI', need: (s) => [s.joined, 1] },
  firstLog: { how: 'your first log, of anything', need: (s) => [Math.min(s.logs, 1), 1] },
  plan: { how: 'setting up a plan', need: (s) => [s.plan, 1] },
  firstPhoto: { how: 'your first progress photo', need: (s) => [Math.min(s.photos, 1), 1] },
  flame7: { how: 'a 7-day flame', need: (s) => [Math.min(s.streak, 7), 7] },
  firstPr: { how: 'your first PR', need: (s) => [Math.min(s.prs, 1), 1] },
};

// ART SLOTS (C22, one full image per outfit for 1.1): the outfit shows only in his HERO spots; every
// other pose is the plain panda. Per outfit, three files in assets/mascot/ (transparent PNG):
//   kuma-<id>-proud.png   the closet tile, and his proud pop on Home (the welcome gift, Pro, a PR…)
//   kuma-<id>-peek.png    peeking over the tab bar, bottom right (same 300 x 285 frame as peek-neutral)
//   kuma-<id>-avatar.png  the coach screen's header
// A missing file = null = the plain pose. To add one: drop the file in and set its require() below.
export type ArtSlot = 'proud' | 'peek' | 'avatar';
export type Outfit = {
  id: OutfitId;
  name: string;
  rule: UnlockId;
  /** Icon (components/Icon) on the closet's stand-in until the proud art lands. */
  icon: IconName;
  art: Record<ArtSlot, number | null>;
};
const NO_ART = { proud: null, peek: null, avatar: null };

export const OUTFITS: Outfit[] = [
  { id: 'hoodie', name: 'Hoodie', rule: 'join', icon: 'heart', art: NO_ART },
  { id: 'bottle', name: 'Bottle sling', rule: 'firstLog', icon: 'droplet', art: NO_ART },
  { id: 'apron', name: 'Apron', rule: 'plan', icon: 'cal', art: NO_ART },
  { id: 'glasses', name: 'Reading glasses', rule: 'firstPhoto', icon: 'camera', art: NO_ART },
  { id: 'belt', name: 'Lifting belt', rule: 'flame7', icon: 'flame', art: NO_ART },
  { id: 'medal', name: 'PR medal', rule: 'firstPr', icon: 'badge', art: NO_ART },
];
/** Who gets all six at once (C21). 'paid' = a bought subscription only: the 7-day trial does NOT
 *  unlock outfits, so free and trial users see the earning ladder (Command's call 12-10, option b).
 *  'pro' = the trial counts too (option a): flip this one line. Either way, unlocks are kept. */
export const ALL_OUTFITS_FOR: 'paid' | 'pro' = 'paid';

/** The welcome gift is the outfit earned by joining. */
export const WELCOME_FIT: OutfitId = OUTFITS.find((o) => o.rule === 'join')!.id;

/** An outfit's art for one hero slot, or null (plain pose) when nothing is worn or the file isn't in. */
export function outfitArt(id: OutfitId | null | undefined, slot: ArtSlot): number | null {
  return (id && OUTFITS.find((o) => o.id === id)?.art[slot]) || null;
}

/** Items earned now (by the numbers), whether or not they were earned before. */
export function earnedNow(s: KumaStats): OutfitId[] {
  return OUTFITS.filter((o) => { const [have, need] = UNLOCKS[o.rule].need(s); return have >= need; }).map((o) => o.id);
}

/** `welcomed`: the welcome gift was opened (one time only, C20). */
export type Closet = { unlocked: OutfitId[]; wearing: OutfitId | null; welcomed?: boolean };
export const EMPTY_CLOSET: Closet = { unlocked: [], wearing: null };

/** Fold today's numbers into the stored closet: new unlocks are added, none are ever removed.
 *  `pro`: a Pro user gets all six, and keeps them (stored) if Pro or a trial ends. */
export function withUnlocks(c: Closet, s: KumaStats, pro = false): { closet: Closet; fresh: OutfitId[] } {
  const earned = pro ? OUTFITS.map((o) => o.id) : earnedNow(s);
  const fresh = earned.filter((id) => !c.unlocked.includes(id));
  return { closet: fresh.length ? { ...c, unlocked: [...c.unlocked, ...fresh] } : c, fresh };
}

/** Opening the welcome gift: the fit is his, and he puts it on. `quiet` (accounts older than their first
 *  week when 1.1 lands): the fit is added, nothing is shown and what he wears doesn't change. */
export function openWelcome(c: Closet, quiet = false): Closet {
  const unlocked = c.unlocked.includes(WELCOME_FIT) ? c.unlocked : [...c.unlocked, WELCOME_FIT];
  return { ...c, welcomed: true, unlocked, wearing: quiet ? c.wearing : WELCOME_FIT };
}
