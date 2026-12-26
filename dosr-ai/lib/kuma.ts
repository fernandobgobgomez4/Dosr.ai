// Kuma, the red panda (E28, 1.1; lab 7zjwped4H1unrti3LVJyN9, his calls 12-06: 1A 2B 4A, outfits his to tune).
// Everything Kuma SAYS and WEARS lives here, as data, so copy and unlock rules change in one place:
//   onboardingLine() — his line on each onboarding page (call 1A: every page; 2B: on the compounds page
//                      he only says "Optional. Skip it if you like.")
//   REACTION_LINES   — what he says when you log (components/Panda.tsx plays the pose + chirp)
//   OUTFITS          — the suit vault: twelve outfits (six earned, six Pro), each with its rule and art slots
//
// Rules from Alex's mascot spec stay: no line ever mentions an amount, and he never reacts to a dose or
// compound log. Never the headband panda.

import { OUTFIT_COLOR } from './theme';

// ── Onboarding ───────────────────────────────────────────────────────────────
export type KumaPeek = 'neutral' | 'look' | 'blink' | 'chew' | 'proud';
export type OnboardingStep =
  | 'intro' | 'goal' | 'weight' | 'fact' | 'dose' | 'dose-pick' | 'dose-often'
  | 'week' | 'sex' | 'agehgt' | 'name' | 'building' | 'done';
export type KumaDirection = 'fat' | 'muscle' | 'both' | 'maintain';

/** His line on each onboarding v2 screen (E6, 12-17): one per screen, so no screen is silent (D4). */
export function onboardingLine(x: {
  step: OnboardingStep;
  name: string;
  direction: KumaDirection | null;
  /** Lift days a week picked on Your week. */
  days: number;
  doses: boolean;
  sex: 'male' | 'female' | null;
}): { line: string; pose: KumaPeek; cue?: string } {
  const n = x.name.trim();
  switch (x.step) {
    case 'intro':
      return { line: "Oh, hey. I'm Kuma. I'll walk you through this.", pose: 'neutral' };
    case 'goal': {
      const by: Record<KumaDirection, { line: string; pose: KumaPeek }> = {
        fat: { line: 'Lose fat, keep the muscle. Food leads.', pose: 'chew' },
        muscle: { line: "All right, all right. Let's build.", pose: 'neutral' },
        both: { line: 'Both? Slower, but it works.', pose: 'look' },
        maintain: { line: 'Hold the line. I like it.', pose: 'blink' },
      };
      return x.direction ? by[x.direction] : { line: 'What are we chasing?', pose: 'look' };
    }
    case 'weight':
      return { line: 'Just a starting point. No judging.', pose: 'blink' };
    case 'fact':
      return x.direction === 'muscle'
        ? { line: "That's why we don't dirty-bulk.", pose: 'look' }
        : { line: "That's why we don't crash-diet.", pose: 'look' };
    case 'dose':
      return { line: 'Optional. Skip it if you like.', pose: 'neutral' };
    case 'dose-pick':
    case 'dose-often':
      return { line: 'Private to you. Always.', pose: 'look' };
    case 'week':
      if (x.days >= 6) return { line: 'Six days? Rest counts too.', pose: 'look' };
      if (x.days >= 3) return { line: `${x.days} days. That's a real plan.`, pose: 'neutral' };
      if (x.days > 0) return { line: 'A couple of days works. Really.', pose: 'blink' };
      return { line: 'Your days, not your best week.', pose: 'look' };
    case 'sex':
      return { line: 'Asked once. I promise.', pose: 'look' };
    case 'agehgt':
      return { line: 'Almost there.', pose: 'blink' };
    case 'name':
      // `cue`: the line's identity while the name is typed in it, so the bubble doesn't re-pop per letter (E2).
      return n ? { line: `Nice to meet you, ${n}.`, pose: 'blink', cue: 'name:named' } : { line: 'What do I call you?', pose: 'look' };
    case 'building':
      return { line: 'Doing the math…', pose: 'chew' };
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

// ── The suit vault ───────────────────────────────────────────────────────────
// Twelve full outfits (E35; Night Shift and Caped Kuma added E8 12-14, lab L4 QKyxNFEWL1VXxFtPuVTaXJ option A; names, art lines and stand-in colours
// in vault WIKI/Dosr-AI/labs/kuma/Outfit-Concepts-12-10.md):
//   - six EARNED free, each by one rule (`UNLOCKS`); six PRO, opened by a paid subscription;
//   - a paid subscription opens all twelve; earned stays earned (a broken streak or an ended
//     subscription never takes one back: the closet stores them);
//   - the rules are data: swap a rule here and nothing else changes.
// The E30 ids (hoodie, bottle…) never shipped in a store build; `closetOf` still maps them, so a
// test phone that had them keeps what it earned.
/** His own colour, for his card (12-26): the orange of his fur, clear of the four part colours. */
export const KUMA_COLOR = '#f2702a';
/** The stage in his card: a deep burnt orange, so his dark body and every suit stand clear of it. */
export const KUMA_STAGE = { bg: '#8f2f12', word: '#a83c18', ink: '#fff1e6', shadow: '#2e0b03' };
export type OutfitId = 'rookie' | 'field' | 'coach' | 'photo' | 'iron' | 'podium' | 'lab' | 'midnight' | 'dojo' | 'astro' | 'nightshift' | 'caped';
/** What the vault counts. `joined` = the welcome gift was opened (1 once, for good). */
export type KumaStats = { joined: number; logs: number; plan: number; photos: number; streak: number; prs: number };
export type UnlockId = 'join' | 'firstLog' | 'plan' | 'firstPhoto' | 'flame7' | 'firstPr';
/** Each unlock: the line under a locked pod ("Earned by …") and progress toward it, [have, need]. */
export const UNLOCKS: Record<UnlockId, { how: string; need: (s: KumaStats) => [number, number] }> = {
  join: { how: 'joining DOSR-AI', need: (s) => [s.joined, 1] },
  firstLog: { how: 'your first log, of anything', need: (s) => [Math.min(s.logs, 1), 1] },
  plan: { how: 'setting up a plan', need: (s) => [s.plan, 1] },
  firstPhoto: { how: 'your first progress photo', need: (s) => [Math.min(s.photos, 1), 1] },
  flame7: { how: 'a 7-day flame', need: (s) => [Math.min(s.streak, 7), 7] },
  firstPr: { how: 'your first PR', need: (s) => [Math.min(s.prs, 1), 1] },
};

// ART SLOTS: the outfit shows wherever a pose has outfit art (E10: everywhere he's drawn, not just
// hero spots); a pose with none (jump, flex, chew, sad, sleep, run...) is the plain panda.
//   proud    the vault pod, the platform, his proud pop, the reminder ask, Gym Mode's proud coach line
//   peek     the tab-bar peek on every screen (same 300 x 285 frame as peek-neutral), Welcome back, and
//            every <Mascot> resting or looking pose (empty states, lesson cards, the coach's thinking)
//   avatar   the coach screen's header
// E8 (12-14): one full-body image per outfit, assets/mascot/kuma-<id>.webp, 690 px (the closet stage's
// 230 pt at 3x; same framing as proud.png), fills proud and avatar. E9: each outfit also has
// a head-and-shoulders peek crop (kuma-<id>-peek.webp, 300 x 285, made by peek_crop.py beside the art).
// Originals (1024 PNG) in vault WIKI/Dosr-AI/labs/kuma/art/. The image imports live in lib/kumaArt.ts
// (outfitArt), so this file stays plain data the node checks can load.
// A missing file = null = the plain pose (proud.png stands in, lit in the outfit's colour).
export type ArtSlot = 'proud' | 'peek' | 'avatar';
export type Outfit = {
  id: OutfitId;
  name: string;
  /** How it opens: an earn rule, or a paid subscription ('pro'). */
  rule: UnlockId | 'pro';
  /** One line for the vault's detail card. */
  line: string;
  /** The pod's backlight and the platform's ring: the outfit reads before its art lands. */
  color: string;
};

export const OUTFITS: Outfit[] = [
  { id: 'rookie', name: 'Rookie', rule: 'join', line: 'Team-issue welcome kit: hoodie, joggers, white trainers.', color: OUTFIT_COLOR.rookie },
  { id: 'field', name: 'Field Notes', rule: 'firstLog', line: 'Utility vest, pocket notebook, bottle sling.', color: OUTFIT_COLOR.field },
  { id: 'coach', name: 'Head Coach', rule: 'plan', line: 'Polo, cap, whistle, clipboard.', color: OUTFIT_COLOR.coach },
  { id: 'photo', name: 'Photo Day', rule: 'firstPhoto', line: 'Tank, shorts, camera strap.', color: OUTFIT_COLOR.photo },
  { id: 'iron', name: 'Iron Week', rule: 'flame7', line: 'Singlet, lifting belt, knee sleeves, chalk.', color: OUTFIT_COLOR.iron },
  { id: 'podium', name: 'Podium', rule: 'firstPr', line: 'Track jacket and a gold medal.', color: OUTFIT_COLOR.podium },
  { id: 'lab', name: 'Lab Coat', rule: 'pro', line: 'White coat and goggles. For the vial-math crowd.', color: OUTFIT_COLOR.lab },
  { id: 'midnight', name: 'Midnight Runner', rule: 'pro', line: 'Reflective running kit for the dark-mile people.', color: OUTFIT_COLOR.midnight },
  { id: 'dojo', name: 'Dojo', rule: 'pro', line: 'Indigo gi, black belt, straw kasa. Kuma is Japanese for bear.', color: OUTFIT_COLOR.dojo },
  { id: 'astro', name: 'Astronaut', rule: 'pro', line: 'Flight suit and mission patch. The long-game outfit.', color: OUTFIT_COLOR.astro },
  { id: 'nightshift', name: 'Night Shift', rule: 'pro', line: 'Armored plates, teal piping, a short cape. For the 5 a.m. crowd.', color: OUTFIT_COLOR.nightshift },
  { id: 'caped', name: 'Caped Kuma', rule: 'pro', line: 'Navy suit, cyan cape, hands on hips. Every rep counts.', color: OUTFIT_COLOR.caped },
];
/** Who KEEPS all twelve (stored for good). 'paid' = a bought subscription only (12-10, option b). The
 *  free trial now borrows the six Pro outfits instead (C33, 12-23): see closetNow. 'pro' = the trial keeps them too. */
export const ALL_OUTFITS_FOR: 'paid' | 'pro' = 'paid';

export const PRO_FITS: OutfitId[] = OUTFITS.filter((o) => o.rule === 'pro').map((o) => o.id);

/** The closet as he can use it right now (C33, 12-23). `loan` (the free trial): the six Pro outfits show
 *  open and wearable, but are never stored. No loan (the trial ended without a purchase): a borrowed
 *  outfit he's still wearing comes off, back to Rookie (or no outfit before the welcome gift). The stored
 *  closet keeps his pick, so it comes back if he subscribes. `known` false (entitlements still loading):
 *  the stored closet as is, so nothing blinks off at launch. */
export function closetNow(c: Closet, loan: boolean, known = true): Closet {
  if (!known) return c;
  if (loan) {
    const add = PRO_FITS.filter((id) => !c.unlocked.includes(id));
    return add.length ? { ...c, unlocked: [...c.unlocked, ...add] } : c;
  }
  if (c.wearing && !c.unlocked.includes(c.wearing)) return { ...c, wearing: c.unlocked.includes(WELCOME_FIT) ? WELCOME_FIT : null };
  return c;
}

/** The welcome gift is the outfit earned by joining. */
export const WELCOME_FIT: OutfitId = OUTFITS.find((o) => o.rule === 'join')!.id;


/** Earned outfits whose rule is met now (Pro ones never open by numbers). */
export function earnedNow(s: KumaStats): OutfitId[] {
  return OUTFITS.filter((o) => {
    if (o.rule === 'pro') return false;
    const [have, need] = UNLOCKS[o.rule].need(s);
    return have >= need;
  }).map((o) => o.id);
}

/** `welcomed`: the welcome gift was opened (one time only, C20). */
export type Closet = { unlocked: OutfitId[]; wearing: OutfitId | null; welcomed?: boolean };
export const EMPTY_CLOSET: Closet = { unlocked: [], wearing: null };

// E30's item ids (test builds only) → the outfit that took each one's rule.
const OLD_IDS: Record<string, OutfitId> = { hoodie: 'rookie', bottle: 'field', apron: 'coach', glasses: 'photo', belt: 'iron', medal: 'podium' };
const KNOWN = new Set<string>(OUTFITS.map((o) => o.id));
const idOf = (x: unknown): OutfitId | null => (typeof x === 'string' ? (KNOWN.has(x) ? (x as OutfitId) : OLD_IDS[x] ?? null) : null);
/** A stored closet, read safely: old ids mapped, unknown ones dropped. Returns the same object when
 *  nothing needed fixing, so a stable stored value stays stable. */
export function closetOf(c: Closet | null | undefined): Closet {
  if (!c) return EMPTY_CLOSET;
  const list = Array.isArray(c.unlocked) ? c.unlocked : [];
  const unlocked = [...new Set(list.map(idOf).filter((x): x is OutfitId => !!x))];
  const wearing = idOf(c.wearing);
  if (unlocked.length === list.length && unlocked.every((x, i) => x === list[i]) && wearing === (c.wearing ?? null)) return c;
  return { ...c, unlocked, wearing };
}

/** Fold today's numbers into the stored closet: new unlocks are added, none are ever removed.
 *  `paid`: all twelve, kept (stored) if the subscription ends. */
export function withUnlocks(c: Closet, s: KumaStats, paid = false): { closet: Closet; fresh: OutfitId[] } {
  const earned = paid ? OUTFITS.map((o) => o.id) : earnedNow(s);
  const fresh = earned.filter((id) => !c.unlocked.includes(id));
  return { closet: fresh.length ? { ...c, unlocked: [...c.unlocked, ...fresh] } : c, fresh };
}

/** Opening the welcome gift: the fit is his, and he puts it on. `quiet` (accounts older than their first
 *  week when 1.1 lands): the fit is added, nothing is shown and what he wears doesn't change. */
export function openWelcome(c: Closet, quiet = false): Closet {
  const unlocked = c.unlocked.includes(WELCOME_FIT) ? c.unlocked : [...c.unlocked, WELCOME_FIT];
  return { ...c, welcomed: true, unlocked, wearing: quiet ? c.wearing : WELCOME_FIT };
}
