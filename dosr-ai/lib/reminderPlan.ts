// Reminder planner — what each upcoming day's reminder says, worked out ahead
// of time so the phone can deliver it with the app closed. Ported 11-03 from
// feat/reminder-copy (10-18 notification lab) onto getScheduledOn.
//
// Design notes (from the 10/18 notification lab):
//   - The bold line names what's due. iOS already prints "DOSR-AI" above it, so
//     the app name never goes in the title.
//   - Wording rotates by calendar day, so consecutive days never read the same,
//     and no line opens with "Don't forget", "Reminder", "Time to" or "Hey".
//   - Discreet mode keeps compound names off the lock screen.
//   - One follow-up an hour later, only while something is still unlogged, and
//     never inside quiet hours. A day with nothing scheduled gets no reminder.
// Pure: no notifications API here, so it can be reasoned about (and tested) alone.
import type { Protocol } from './AppDataContext';
import { localDateStr } from './dates';
import { getScheduledOn, type Dose, type ScheduledItem } from './streak';
import { isQuietHour } from './notifyBudget';

export type PlannedReminder = {
  id: string;
  at: Date;
  title: string;
  subtitle?: string;
  body: string;
  /** The first open compound it names, so a tap opens Log Dose on it (never shown, so Discreet-safe). */
  compound?: string;
};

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

function dueCopy(items: ScheduledItem[], at: Date, variant: number, discreet: boolean, anchor: string | null = null): Copy {
  if (anchor) return anchoredCopy(items, variant, discreet, anchor);
  const part = partOfDay(at.getHours());
  const when = thisPart(at.getHours());
  const n = items.length;
  if (discreet) {
    const lines: Copy[] = [
      { title: `Your ${part} check-in`, body: n === 1 ? "One item on today's list." : `${n} items on today's list.` },
      { title: `${cap(part)} check-in`, body: 'Your list is ready in DOSR-AI.' },
      { title: `${clock(at)} check-in`, body: n === 1 ? 'One thing to log.' : `${n} things to log.` },
    ];
    return lines[variant % lines.length];
  }
  const [first] = items;
  const stack = first.stackName ? ` from ${first.stackName}` : '';
  if (n === 1) {
    const dose = first.dose ? ` · ${first.dose}` : '';
    const lines: Copy[] = [
      { title: `${first.compound}${dose}`, body: `On your list for ${when}.` },
      { title: `${first.compound} is due`, body: `${first.dose ? `${first.dose}${stack}` : `Due${stack}`}.` },
      { title: `${cap(when)}: ${first.compound}`, body: first.dose ? `${first.dose}, whenever you're ready.` : "Whenever you're ready." },
    ];
    return lines[variant % lines.length];
  }
  const names = items.map((i) => i.compound);
  const lines: Copy[] = [
    { title: `${n} on ${when === 'tonight' ? "tonight's" : `this ${part}'s`} list`, body: `${list(names)}.` },
    { title: `${first.compound} + ${n - 1} more`, body: `${list(names.slice(1))} ${n - 1 === 1 ? 'is' : 'are'} due ${when} too.` },
    { title: `${cap(part)} stack: ${n} due`, body: `${list(names)}.` },
  ];
  return lines[variant % lines.length];
}

// Their own plan said back to them (habit layer, lib/habit.ts): "After breakfast: BPC-157".
// Repeating the cue is the point, so every variant names it; only the wording rotates.
function anchoredCopy(items: ScheduledItem[], variant: number, discreet: boolean, anchor: string): Copy {
  const lead = cap(anchor);
  const n = items.length;
  if (discreet) {
    const lines: Copy[] = [
      { title: `${lead}: your check-in`, body: n === 1 ? 'One thing to log, like you planned.' : `${n} things to log, like you planned.` },
      { title: `Your check-in, ${anchor}`, body: 'Your list is ready in DOSR-AI.' },
    ];
    return lines[variant % lines.length];
  }
  const [first] = items;
  if (n === 1) {
    const lines: Copy[] = [
      { title: `${lead}: ${first.compound}`, body: `Your plan: ${anchor}. Log it when it's done.` },
      { title: `${first.compound}, ${anchor}`, body: first.dose ? `${first.dose}, like you planned.` : 'Like you planned.' },
    ];
    return lines[variant % lines.length];
  }
  const names = items.map((i) => i.compound);
  const lines: Copy[] = [
    { title: `${lead}: ${n} due`, body: `${list(names)}.` },
    { title: `${first.compound} + ${n - 1} more, ${anchor}`, body: `Your plan: ${anchor}. ${list(names)}.` },
  ];
  return lines[variant % lines.length];
}

function lateCopy(items: ScheduledItem[], dueAt: Date, variant: number, discreet: boolean): Copy {
  const slot = clock(dueAt);
  if (discreet) {
    const lines: Copy[] = [
      { title: `Still open from ${slot}`, body: "Log it whenever it's done." },
      { title: `An hour past your ${slot} slot`, body: 'Late still counts.' },
    ];
    return lines[variant % lines.length];
  }
  const name = items.length === 1 ? items[0].compound : `${items[0].compound} + ${items.length - 1} more`;
  const lines: Copy[] = [
    { title: `Still open: ${name}`, body: 'Took it already? Log it so the day counts.' },
    { title: `Your ${slot} dose is waiting`, body: `${name}. Late still counts.` },
    { title: `An hour past ${slot}`, body: `${name} is still open. Log it when it's done.` },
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

/**
 * Every reminder for the next PLAN_DAYS days at the user's reminder time. Only
 * what's still unlogged that day goes in the wording; a day that's fully
 * logged, or has nothing scheduled, gets nothing. Times already past are skipped.
 */
export function planReminders(
  protocols: Protocol[],
  doses: Dose[],
  opts: { hour: number; minute: number; discreet: boolean; anchor?: string | null; now?: Date; days?: number },
): PlannedReminder[] {
  const now = opts.now ?? new Date();
  const out: PlannedReminder[] = [];
  for (let i = 0; i < (opts.days ?? PLAN_DAYS); i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, opts.hour, opts.minute);
    const key = localDateStr(at);
    const open = openOn(protocols, doses, at);
    if (!open.length) continue;
    const variant = dayNumber(at);
    if (at > now) out.push({ id: `dose-${key}`, at, compound: open[0].compound, ...dueCopy(open, at, variant, opts.discreet, opts.anchor ?? null) });
    const late = new Date(at.getTime() + FOLLOW_UP_MIN * 60000);
    // The follow-up is a nudge, not the reminder they asked for: it respects quiet hours.
    if (late > now && !isQuietHour(late)) out.push({ id: `dose-late-${key}`, at: late, compound: open[0].compound, ...lateCopy(open, at, variant, opts.discreet) });
  }
  return out;
}

/** The one reminder for someone with no stacks yet: nothing specific to name. */
export const NO_STACK_COPY: Copy = { title: "Today's check-in", body: 'Add any doses you took today.' };
