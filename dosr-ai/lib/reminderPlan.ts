// Reminder planner — what each upcoming day's reminder says, worked out ahead
// of time so the phone can deliver it with the app closed. Ported 11-03 from
// feat/reminder-copy (10-18 notification lab) onto getScheduledOn.
//
// Design notes (from the 10/18 notification lab):
//   - The bold line names what's due. iOS already prints "DOSR-AI" above it, so
//     the app name never goes in the title.
//   - Wording rotates by calendar day, so consecutive days never read the same,
//     and no line opens with "Don't forget", "Reminder", "Time to" or "Hey".
//   - Discreet mode keeps compound names off the lock screen. No line ever shows a dose amount (D37).
//   - One follow-up an hour later, only while something is still unlogged, and
//     never inside quiet hours. A day with nothing scheduled gets no reminder.
// Pure: no notifications API here, so it can be reasoned about (and tested) alone.
import type { Protocol } from './AppDataContext';
import { localDateStr } from './dates';
import { getScheduledOn, type Dose, type ScheduledItem } from './streak';
import { isQuietHour } from './notifyBudget';
import { dayName, isRestDay, liftsFor, nextDay, starterRests, type GymPlan } from './gymPlan';
import { LIFT_EXERCISES, type LiftExercise, type LiftSession } from './lifts';
import { openLessonFor, weekDay as weekDayOf, type PinLesson } from './firstWeek';
import type { Pillar } from './profile';

export type PlannedReminder = {
  id: string;
  at: Date;
  title: string;
  subtitle?: string;
  body: string;
  /** The first open compound it names, so a tap opens Log Dose on it (never shown, so Discreet-safe). */
  compound?: string;
  /** A card reminder (queue #61): the tap plays that card on Home, or opens the lesson. */
  card?: CardKey | 'lesson';
  lesson?: string;
};

/** The Hand cards a reminder can name besides the Ace (doses keep their own plan). */
export type CardKey = 'lift' | 'food' | 'water';

type Copy = { title: string; subtitle?: string; body: string };

/** How far ahead to plan. Two weeks of reminders survive a fortnight without opening the app. */
export const PLAN_DAYS = 14;
const FOLLOW_UP_MIN = 60;

const partOfDay = (hour: number) =>
  hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : hour < 21 ? 'evening' : 'tonight';
const thisPart = (hour: number) => (partOfDay(hour) === 'tonight' ? 'tonight' : `this ${partOfDay(hour)}`);
const clock = (d: Date) => {
  const h = d.getHours() % 12 || 12;
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
};
// "A", "A and B", "A, B and C"
const list = (names: string[]) =>
  names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const dayNumber = (d: Date) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);

// Card language (D37, his 11-09 spec): the dose is the Ace in the Hand, so the reminder says "Your
// Ace is due". No amounts on the lock screen, ever: the dose itself is in the app. Discreet keeps
// compound names off too, and "Ace" already says nothing to anyone else.
function dueCopy(items: ScheduledItem[], at: Date, variant: number, discreet: boolean, anchor: string | null = null): Copy {
  if (anchor) return anchoredCopy(items, variant, discreet, anchor);
  const part = partOfDay(at.getHours());
  const when = thisPart(at.getHours());
  const n = items.length;
  if (discreet) {
    const lines: Copy[] = [
      { title: 'Your Ace is due', body: n === 1 ? `One to log ${when}.` : `${n} to log ${when}.` },
      { title: `Your ${part} Ace`, body: 'Flip it from Home when it\'s done.' },
      { title: `${clock(at)}: your Ace`, body: n === 1 ? 'One thing to log.' : `${n} things to log.` },
    ];
    return lines[variant % lines.length];
  }
  const [first] = items;
  const stack = first.stackName ? ` from ${first.stackName}` : '';
  if (n === 1) {
    const lines: Copy[] = [
      { title: 'Your Ace is due', body: `${first.compound}${stack}, ${when}.` },
      { title: `${first.compound}: your Ace is up`, body: `On your list for ${when}.` },
      { title: `${cap(when)}: flip your Ace`, body: `${first.compound}, whenever you're ready.` },
    ];
    return lines[variant % lines.length];
  }
  const names = items.map((i) => i.compound);
  const lines: Copy[] = [
    { title: `Your Ace: ${n} due`, body: `${list(names)}, ${when}.` },
    { title: 'Your Ace is due', body: `${first.compound} + ${n - 1} more ${when}.` },
    { title: `${cap(part)} Ace: ${n} due`, body: `${list(names)}.` },
  ];
  return lines[variant % lines.length];
}

// Their own plan said back to them (habit layer, lib/habit.ts): "After breakfast: your Ace".
// Repeating the cue is the point, so every variant names it; only the wording rotates.
function anchoredCopy(items: ScheduledItem[], variant: number, discreet: boolean, anchor: string): Copy {
  const lead = cap(anchor);
  const n = items.length;
  if (discreet) {
    const lines: Copy[] = [
      { title: `${lead}: your Ace`, body: n === 1 ? 'One thing to log, like you planned.' : `${n} things to log, like you planned.` },
      { title: `Your Ace, ${anchor}`, body: 'Flip it from Home when it\'s done.' },
    ];
    return lines[variant % lines.length];
  }
  const [first] = items;
  if (n === 1) {
    const lines: Copy[] = [
      { title: `${lead}: your Ace`, body: `${first.compound}. Log it when it's done.` },
      { title: `Your Ace, ${anchor}`, body: `${first.compound}, like you planned.` },
    ];
    return lines[variant % lines.length];
  }
  const names = items.map((i) => i.compound);
  const lines: Copy[] = [
    { title: `${lead}: your Ace, ${n} due`, body: `${list(names)}.` },
    { title: `Your Ace, ${anchor}`, body: `Your plan: ${anchor}. ${list(names)}.` },
  ];
  return lines[variant % lines.length];
}

function lateCopy(items: ScheduledItem[], dueAt: Date, variant: number, discreet: boolean): Copy {
  const slot = clock(dueAt);
  if (discreet) {
    const lines: Copy[] = [
      { title: 'Your Ace is still face-down', body: `Open from ${slot}. Late still counts.` },
      { title: `An hour past your ${slot} Ace`, body: "Log it whenever it's done." },
    ];
    return lines[variant % lines.length];
  }
  const name = items.length === 1 ? items[0].compound : `${items[0].compound} + ${items.length - 1} more`;
  const lines: Copy[] = [
    { title: 'Your Ace is still face-down', body: `${name}. Took it already? Log it so the day counts.` },
    { title: `Your ${slot} Ace is waiting`, body: `${name}. Late still counts.` },
    { title: `An hour past ${slot}`, body: `${name} is still open. Flip your Ace when it's done.` },
  ];
  return lines[variant % lines.length];
}

/** What's still unlogged on `day` (scheduled minus logged that day). */
export function openOn(protocols: Protocol[], doses: Dose[], day: Date): ScheduledItem[] {
  const key = localDateStr(day);
  // Counted per compound, like Home: a 2x / 3x daily dose stays open until all are logged.
  const logged = new Map<string, number>();
  for (const d of doses || []) {
    if (d.date !== key) continue;
    const c = (d.peptide || '').toLowerCase().trim();
    logged.set(c, (logged.get(c) ?? 0) + 1);
  }
  return getScheduledOn(protocols, day, doses).filter((item) => (logged.get((item.compound || '').toLowerCase().trim()) ?? 0) < (item.perDay ?? 1));
}

// ── Card reminders (queue #61, day-2 return, option A) ─────────────────────────
// Lifters, food and water users never had a reminder: it was wired to doses only. The one reminder
// they say yes to now names whichever card is still open that day, one per day, never more:
// open doses first (they keep Log it / Snooze), then the cards they came for, in the order they
// picked them. In the first week, a day with nothing due (a lifter's rest day, a weekly
// compound's off day) carries that day's Next up lesson instead. Ids stay `dose-<date>`, so
// cancel, re-plan and sign-out code is untouched. King / Queen / Jack are Discreet-safe as is.

/** What the planner needs to know about the cards, read from the app's data by the caller. */
export type CardPlan = {
  /** The cards they came for, in the order they picked them (doses are always first). */
  order: CardKey[];
  /** A day the King is up (a training weekday; every day when the plan has no rest days). */
  liftOn: (day: Date) => boolean;
  /** Cards already logged today: today's reminder moves on to the next open one. */
  doneToday: Partial<Record<CardKey, boolean>>;
  /** The next session ("Push") and its first lift ("Bench Press"). Named only on the next training day. */
  nextLift: { day: string; first: string | null } | null;
  /** When the King is back after `day` ("tomorrow", "Wednesday"), or null with no rest-day rule. */
  liftBackOn: (day: Date) => string | null;
  /** First-week day number (1-7) of a date, or null outside week 1. */
  weekDay: (day: Date) => number | null;
  /** The lesson Next up carries on a week-1 day (held lessons already swapped out). `quiet`: keep its title off a Discreet lock screen. */
  lessonOn: (weekDay: number) => { id: string; title: string; quiet?: boolean } | null;
};

function cardCopy(card: CardKey, variant: number, day2: boolean, named: CardPlan['nextLift']): Copy {
  if (card === 'lift') {
    const session = named ? `${named.day} day` : null;
    if (day2) return { title: 'Day 2. Your King is up.', body: session ? `${session}. ${named?.first ? `${named.first} first.` : 'Weights start from last time.'}` : 'Weights start from last time.' };
    const lines: Copy[] = session
      ? [
          { title: 'Your King is up', body: `${session}. Weights start from last time.` },
          { title: cap(session), body: 'Your King picks up where you left it.' },
        ]
      : [
          { title: 'Your King is up', body: 'Weights start from last time.' },
          { title: 'Training day', body: 'Your King picks up where you left it.' },
        ];
    return lines[variant % lines.length];
  }
  if (card === 'food') {
    if (day2) return { title: "Day 2. Your Queen's open.", body: 'One meal in keeps day 2 going.' };
    const lines: Copy[] = [
      { title: "Your Queen's open", body: 'Type it like a text. Plain words work.' },
      { title: 'Nothing on your plate yet', body: "Log what you ate, whenever you're ready." },
    ];
    return lines[variant % lines.length];
  }
  if (day2) return { title: "Day 2. Your Jack's empty.", body: 'One bottle starts it.' };
  const lines: Copy[] = [
    { title: "Your Jack's at 0", body: 'Two taps from Home.' },
    { title: "Your Jack's empty", body: 'One bottle starts it.' },
  ];
  return lines[variant % lines.length];
}

// A week-1 day with nothing due. `rest`: a lifter's off day. No lesson to carry: plain copy.
function lessonCopy(lesson: ReturnType<CardPlan['lessonOn']>, rest: boolean, back: string | null, discreet: boolean): Copy {
  const body = rest && back ? `Your King's back ${back}.` : lesson ? 'One minute in Learn.' : 'Any log today keeps your streak going.';
  if (!lesson) return { title: rest ? 'Rest day' : 'Nothing due today', body };
  const lead = rest ? 'Rest day.' : 'Nothing due today.';
  if (discreet && lesson.quiet) return { title: `${lead} Today's minute is ready`, body };
  return { title: `${lead} Today's minute: ${lesson.title}`, body };
}

/**
 * Every reminder for the next PLAN_DAYS days at the user's reminder time, one a day. Open doses
 * come first (with their follow-up); with none, the first open card they run (`cards`); a week-1
 * day with nothing due carries the day's lesson. A day that's fully logged gets nothing. Times
 * already past are skipped.
 */
export function planReminders(
  protocols: Protocol[],
  doses: Dose[],
  opts: { hour: number; minute: number; discreet: boolean; anchor?: string | null; now?: Date; days?: number; cards?: CardPlan | null },
): PlannedReminder[] {
  const now = opts.now ?? new Date();
  const cards = opts.cards ?? null;
  const out: PlannedReminder[] = [];
  // Only the next training day can name its session; past it, the plan can't say which day it is.
  let liftNamed = false;
  for (let i = 0; i < (opts.days ?? PLAN_DAYS); i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, opts.hour, opts.minute);
    const key = localDateStr(at);
    const variant = dayNumber(at);
    const open = openOn(protocols, doses, at);
    if (open.length) {
      if (at > now) out.push({ id: `dose-${key}`, at, compound: open[0].compound, ...dueCopy(open, at, variant, opts.discreet, opts.anchor ?? null) });
      const late = new Date(at.getTime() + FOLLOW_UP_MIN * 60000);
      // The follow-up is a nudge, not the reminder they asked for: it respects quiet hours.
      if (late > now && !isQuietHour(late)) out.push({ id: `dose-late-${key}`, at: late, compound: open[0].compound, ...lateCopy(open, at, variant, opts.discreet) });
      continue;
    }
    if (!cards) continue;
    const due = cards.order.filter((c) => c !== 'lift' || cards.liftOn(at));
    const openCards = i === 0 ? due.filter((c) => !cards.doneToday[c]) : due;
    if (at <= now) continue;
    // The first training day ahead that's still open names its session; later ones don't. Today's
    // session missed after its time is still the next one served, so a past reminder never uses it up.
    const namesLift = !liftNamed && openCards.includes('lift');
    if (namesLift) liftNamed = true;
    const wk = cards.weekDay(at);
    if (openCards.length) {
      const card = openCards[0];
      out.push({ id: `dose-${key}`, at, card, ...cardCopy(card, variant, wk === 2, card === 'lift' && namesLift ? cards.nextLift : null) });
      continue;
    }
    // Something was due and it's all logged: nothing to say. Nothing was due at all: in week 1,
    // the day's lesson (a doses-only day that's fully logged had something due, so it's skipped too).
    if (due.length || getScheduledOn(protocols, at, doses).length || wk == null || wk < 2 || wk > 6) continue;
    const lesson = cards.lessonOn(wk);
    const rest = cards.order.includes('lift');
    out.push({ id: `dose-${key}`, at, ...(lesson ? { card: 'lesson' as const, lesson: lesson.id } : {}), ...lessonCopy(lesson, rest, rest ? cards.liftBackOn(at) : null, opts.discreet) });
  }
  return out;
}

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * The cards a plan names, in order: what they came for, in the order they picked it (water rides
 * with food, as on Today's plan). An account from before onboarding asked (no picks): whatever it
 * already logs. ReminderAsk words its promise from this too, so the two never disagree.
 */
export function cardOrder(focus: Pillar[], has: Record<CardKey, boolean>): CardKey[] {
  const order: CardKey[] = [];
  const add = (c: CardKey) => {
    if (!order.includes(c)) order.push(c);
  };
  for (const p of focus) {
    if (p === 'lift') add('lift');
    if (p === 'food') {
      add('food');
      add('water');
    }
  }
  if (!focus.length) (['lift', 'food', 'water'] as CardKey[]).forEach((c) => has[c] && add(c));
  return order;
}

/** Their stack has a dose due in the next PLAN_DAYS days (the dose half of the plan isn't empty). */
export function hasDosePlan(protocols: Protocol[], doses: Dose[], now = new Date()): boolean {
  for (let i = 0; i < PLAN_DAYS; i++) {
    if (getScheduledOn(protocols, new Date(now.getFullYear(), now.getMonth(), now.getDate() + i), doses).length) return true;
  }
  return false;
}

/** Builds the planner's CardPlan from the app's data (pure, so it can be tested alone). */
export function cardPlanFrom(input: {
  focus: Pillar[];
  openedAt: string | null;
  gymPlan: GymPlan;
  /** The starter day rests the day after it was trained. */
  liftSessions: LiftSession[];
  has: Record<CardKey, boolean>;
  doneToday: Record<CardKey, boolean>;
  customExercises?: Pick<LiftExercise, 'id' | 'l'>[];
  lessons: { id: string; title: string; path: string }[];
  heldPaths: string[];
  /** The stack's pin lesson (SubQ or IM), as Home's Next up picks it (da5196c). */
  pin?: PinLesson;
}): CardPlan {
  const order = cardOrder(input.focus, input.has);
  const plan = input.gymPlan;
  // The same one rule as the K card and Today's plan (12-03): no rest days in the plan = every day, the
  // starter's day off aside.
  const liftOn = (d: Date) => !isRestDay(plan, d) && !starterRests(plan, input.liftSessions, d);
  const day = nextDay(plan);
  const firstId = day ? liftsFor(plan, day)[0]?.exerciseId : undefined;
  const first = firstId ? ([...LIFT_EXERCISES, ...(input.customExercises ?? [])].find((e) => e.id === firstId)?.l ?? null) : null;
  const lessonById = new Map(input.lessons.map((l) => [l.id, l]));
  const held = (id: string) => {
    const l = lessonById.get(id);
    return !l || input.heldPaths.includes(l.path);
  };
  return {
    order,
    liftOn,
    doneToday: input.doneToday,
    nextLift: day ? { day: dayName(plan, day), first } : null,
    liftBackOn: (d) => {
      for (let n = 1; n <= 7; n++) {
        const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
        if (liftOn(next)) return n === 1 ? 'tomorrow' : WEEKDAY[next.getDay()];
      }
      return null;
    },
    weekDay: (d) => weekDayOf(input.openedAt, localDateStr(d)),
    lessonOn: (wk) => {
      const id = openLessonFor(wk, input.focus, held, input.pin);
      const l = id ? lessonById.get(id) : undefined;
      // Compound lessons name compounds: Discreet keeps the title off the lock screen.
      return l ? { id: l.id, title: l.title, quiet: l.path === 'peptides' } : null;
    },
  };
}

/** The one reminder for someone with a stack but nothing scheduled yet: nothing specific to name. */
export const NO_STACK_COPY: Copy = { title: "Today's check-in", body: 'Add any doses you took today.' };
/** The same, for someone with no stack: never asks a lifter or a food logger about doses. */
export const CHECK_IN_COPY: Copy = { title: "Today's check-in", body: 'One log from Home keeps the day going.' };
