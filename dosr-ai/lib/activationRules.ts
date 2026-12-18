// The activation rules (D7), pure so lib/activation.check.ts can run them in node:
// `npx sucrase-node lib/activation.check.ts`. The hook that feeds them is lib/activation.ts.
import { localDateStr } from './dates';

export type ActivationEvent = 'activated_two_day' | 'activated_setup' | 'activated_3of7';

const DAY_MS = 86_400_000;
/** Each event's window in calendar days from the install day (day 0), inclusive. */
const WINDOW: Record<Exclude<ActivationEvent, 'activated_setup'>, number> = { activated_two_day: 2, activated_3of7: 6 };
/** A late check (the app not opened on the last day of a window) can still send it this many days after. */
const GRACE_DAYS = 1;
export const SETUP_MS = DAY_MS;

/** Whole calendar days from a to b (YYYY-MM-DD, local). */
export const dayGap = (a: string, b: string) =>
  Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / DAY_MS);

export const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s);

export type ActivationInput = {
  /** Install moment, ms. */
  installAt: number;
  /** Local YYYY-MM-DD days with at least one log. */
  logDays: string[];
  /** When a reminder was first seen on, ms (null = not yet). */
  reminderAt: number | null;
  now: number;
  fired: Partial<Record<ActivationEvent, true>>;
};

/** Which events are due now. Pure, so lib/activation.check.ts can pin it. */
export function dueActivations({ installAt, logDays, reminderAt, now, fired }: ActivationInput): ActivationEvent[] {
  const d0 = localDateStr(new Date(installAt));
  const today = localDateStr(new Date(now));
  const age = dayGap(d0, today);
  const days = [...new Set(logDays.filter(isDay).map((d) => d.slice(0, 10)))].filter((d) => dayGap(d0, d) >= 0);
  const within = (n: number) => days.filter((d) => dayGap(d0, d) <= n).length;
  const out: ActivationEvent[] = [];
  for (const ev of ['activated_two_day', 'activated_3of7'] as const) {
    const need = ev === 'activated_two_day' ? 2 : 3;
    if (!fired[ev] && age <= WINDOW[ev] + GRACE_DAYS && within(WINDOW[ev]) >= need) out.push(ev);
  }
  if (!fired.activated_setup && reminderAt != null && reminderAt - installAt <= SETUP_MS) {
    // The first log's day must fall inside the 24 hours (logs carry a date, not a time).
    const lastDay = localDateStr(new Date(installAt + SETUP_MS));
    if (days.some((d) => d <= lastDay) && age <= 1 + GRACE_DAYS) out.push('activated_setup');
  }
  return out;
}


/**
 * The install moment: the earliest of the account's creation, onboarding's open date and the first time
 * this phone saw the account. Never a log's date: Log Dose can back-date, which would drag day 0 back.
 */
export function installAtOf(firstSeen: number, createdAt: number, openedAt: number): number {
  return Math.min(...[firstSeen, createdAt, openedAt].filter(Number.isFinite));
}

/** The local day a log was MADE: the 13-digit ms stamp in its id when it has one, else the day it is filed under. */
export function madeDay(id: string | number, date: string): string {
  const ms = Number(/\d{13}/.exec(String(id))?.[0] ?? 0);
  return ms ? localDateStr(new Date(ms)) : date.slice(0, 10);
}
