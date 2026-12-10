// Notification rules in one place (queue #40, 11-03). Every local notification
// in the app belongs to one feature, and each feature's ids start with its own
// prefix, so cancelling one feature never touches another's:
//
//   dose-        the dose reminder plan (lib/reminderPlan.ts) and its follow-ups
//   dose-snooze  the reminder's Snooze button (kept when the plan re-plans)
//   water-       water nudges (lib/waterNudges.ts)
//   vial-        7-day restock reminders (lib/useVials.ts)
//   bp-          the weekly blood-pressure reminder (Settings, anyone can turn it on)
//   royal-       the evening "one card from a Royal hand" nudge (components/home/HandNudges.tsx)
//
// Quiet hours and the daily budget live here too, so features don't each
// invent their own. The dose reminder itself fires at the time the user picked,
// even inside quiet hours (they chose it); anything extra the app adds (follow-
// ups, nudges) stays out of quiet hours and inside the budget.
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Every notification wears the user's accent (11-10). Android tints the small icon and the app name
// with `color`; iOS always shows the app icon, which already follows the accent (lib/appIcon.ts).
// ThemeContext keeps this in step with the accent; anything scheduled after a change picks it up.
let accentHex = '#34d399';
export const setNotifyAccent = (hex: string) => {
  accentHex = hex;
};
export const notifyAccent = () => accentHex;
export const look = <T extends Notifications.NotificationContentInput>(content: T): T => ({ ...content, color: accentHex });

export const PREFIX = { dose: 'dose-', snooze: 'dose-snooze', water: 'water-', vial: 'vial-', bp: 'bp-', trial: 'trial-', streak: 'streak-', rest: 'rest-', royal: 'royal-' } as const;

/** App-wide quiet hours: 22:00 → 07:00. Water has its own (user-set) window on top. */
export const QUIET_FROM = 22;
export const QUIET_TO = 7;
export const isQuietHour = (at: Date) => {
  const h = at.getHours() + at.getMinutes() / 60;
  return QUIET_FROM < QUIET_TO ? h >= QUIET_FROM && h < QUIET_TO : h >= QUIET_FROM || h < QUIET_TO;
};

/** At most this many water nudges in a day, however far behind pace. */
// 2 (11-09): the whole day only has 2 extras (EXTRAS_PER_DAY below), so pick 2 spread out
// (morning + afternoon) rather than 4 where only the first 2 would get a slot.
export const WATER_NUDGES_PER_DAY = 2;

/** Keep `max` of the given slots, spread across the day instead of bunched at the start. */
export function spread<T>(slots: T[], max: number): T[] {
  if (slots.length <= max) return slots;
  if (max <= 0) return [];
  if (max === 1) return [slots[0]];
  const step = (slots.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => slots[Math.round(i * step)]);
}

// ── The daily budget for extras (11-09, his call: "two extras a day, I
// wouldn't want more than that") ──────────────────────────────────────────
// Extras = anything the app adds on its own: the streak saver, vial restock,
// water nudges. The dose reminder and its follow-up, the weekly BP check and
// the trial-ending notice are never counted (they asked for them, or it's
// about their money). Every extra's id carries its local date (YYYY-MM-DD) so
// the phone's own scheduled list can be counted per day. When a day is full,
// a more useful extra bumps a less useful one: restock > streak > Royal > water.
// Never stacked (D37): two extras never land within EXTRA_GAP_MS of each other; the same rank
// rule decides which one keeps the time.
export const EXTRAS_PER_DAY = 2;
export const EXTRA_GAP_MS = 60 * 60_000;
const EXTRA_RANK: Record<string, number> = { [PREFIX.vial]: 4, [PREFIX.streak]: 3, [PREFIX.royal]: 2, [PREFIX.water]: 1 };
const extraPrefix = (id: string) => Object.keys(EXTRA_RANK).find((p) => id.startsWith(p));
const dayOfId = (id: string) => /\d{4}-\d{2}-\d{2}/.exec(id)?.[0] ?? null;

// One at a time: two features planning at once must not both see a free slot.
let queue: Promise<unknown> = Promise.resolve();

// ── The ledger (C9 #4) ─────────────────────────────────────────────────────────
// The phone's scheduled list only shows extras still PENDING. Two water nudges that already fired
// were invisible to it, so the next water log re-planned two more (4-5 extras in a day). The
// ledger remembers every extra scheduled for a day, with its fire time. A day's count is the ones
// already fired (fire time passed) plus the ones still pending. An entry whose time hasn't come
// and is no longer pending was cancelled by a re-plan, so it is dropped and frees its slot.
// (One cancelled after its time passed would still count: that errs toward fewer, never more.)
type LedgerEntry = { id: string; at: number };
type Ledger = Record<string, LedgerEntry[]>;
const LEDGER_KEY = 'dosr_extrasLedger';
let ledger: Ledger | null = null;

async function loadLedger(): Promise<Ledger> {
  if (ledger) return ledger;
  try {
    const raw = await AsyncStorage.getItem(LEDGER_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    ledger = parsed && typeof parsed === 'object' ? (parsed as Ledger) : {};
  } catch {
    ledger = {};
  }
  return ledger;
}

async function saveLedger(l: Ledger) {
  // Keep only today onward and a day back (enough for every date the planners use).
  const cutoff = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
  for (const day of Object.keys(l)) if (day < cutoff) delete l[day];
  try {
    await AsyncStorage.setItem(LEDGER_KEY, JSON.stringify(l));
  } catch {
    // in memory still counts for this session
  }
}

const fireTime = (request: Notifications.NotificationRequestInput): number | null => {
  const t = request.trigger as { date?: Date | number } | null;
  if (!t || t.date == null) return null;
  const ms = t.date instanceof Date ? t.date.getTime() : Number(t.date);
  return Number.isFinite(ms) ? ms : null;
};

/** The evening Royal nudge's hour (components/home/HandNudges.tsx). */
export const ROYAL_NUDGE_HOUR = 19;

/** A snooze landing within the gap of tonight's Royal nudge cancels it: never stacked (D37). */
export async function cancelRoyalNear(at: Date) {
  const royal = new Date(at);
  royal.setHours(ROYAL_NUDGE_HOUR, 0, 0, 0);
  if (Math.abs(at.getTime() - royal.getTime()) >= EXTRA_GAP_MS) return;
  const day = `${royal.getFullYear()}-${String(royal.getMonth() + 1).padStart(2, '0')}-${String(royal.getDate()).padStart(2, '0')}`;
  try {
    await Notifications.cancelScheduledNotificationAsync(`${PREFIX.royal}${day}`);
  } catch {
    // fail-soft
  }
}

/** Sign-out / delete account: everything was cancelled, so the ledger starts over. */
export async function clearExtrasLedger() {
  ledger = {};
  try {
    await AsyncStorage.removeItem(LEDGER_KEY);
  } catch {
    // fail-soft
  }
}

/**
 * Schedule an extra if its day has room (or it outranks one already there,
 * which is then cancelled). `day` is the local date it fires (YYYY-MM-DD) and
 * must also appear in `request.identifier`. Returns whether it was scheduled.
 * Fail-soft: any error means it isn't scheduled.
 */
export function scheduleExtra(day: string, request: Notifications.NotificationRequestInput): Promise<boolean> {
  const run = async () => {
    try {
      const id = request.identifier ?? '';
      const mine = extraPrefix(id);
      if (!mine || dayOfId(id) !== day) return false;
      const at = fireTime(request);
      const now = Date.now();
      const all = await Notifications.getAllScheduledNotificationsAsync();
      const pendingIds = new Set(all.map((n) => n.identifier));
      const l = await loadLedger();
      // Fired (time passed) or still pending; a future one that's gone was cancelled.
      const kept = (l[day] ?? []).filter((e) => e.at <= now || pendingIds.has(e.id));
      // Pending extras for this day the ledger never saw (scheduled by an older build): count them too.
      for (const n of all) {
        if (extraPrefix(n.identifier) && dayOfId(n.identifier) === day && !kept.some((e) => e.id === n.identifier)) {
          kept.push({ id: n.identifier, at: Number.MAX_SAFE_INTEGER });
        }
      }
      // Ids repeat across re-plans (water-<day>-0), so one that already fired still counts.
      const others = kept.filter((e) => e.id !== id || e.at <= now);
      // Never stacked: an extra within the gap of this one's time keeps it if it ranks the same or
      // higher. A weaker one gives the time up: cancelled if still pending; if it already fired it
      // stays counted, but doesn't block the stronger one (a fired water nudge never costs the
      // streak saver its slot).
      // Across features only: two restocks for different vials (both at 10:00) are two separate
      // facts and both go out, and one feature's own slots are spaced by its planner.
      const near = at == null ? [] : others.filter((e) => extraPrefix(e.id) !== mine && e.at !== Number.MAX_SAFE_INTEGER && Math.abs(e.at - at) < EXTRA_GAP_MS);
      if (near.some((e) => EXTRA_RANK[extraPrefix(e.id)!] >= EXTRA_RANK[mine])) {
        l[day] = kept;
        await saveLedger(l);
        return false;
      }
      for (const e of near) {
        if (e.at <= now || !pendingIds.has(e.id)) continue;
        await Notifications.cancelScheduledNotificationAsync(e.id);
        others.splice(others.indexOf(e), 1);
      }
      if (others.length >= EXTRAS_PER_DAY) {
        // Only a still-pending extra can be bumped; one that already fired has been seen.
        const bumpable = others.filter((e) => e.at > now && pendingIds.has(e.id));
        const weakest = bumpable.sort((a, b) => EXTRA_RANK[extraPrefix(a.id)!] - EXTRA_RANK[extraPrefix(b.id)!])[0];
        if (!weakest || others.length - 1 >= EXTRAS_PER_DAY || EXTRA_RANK[extraPrefix(weakest.id)!] >= EXTRA_RANK[mine]) {
          l[day] = kept;
          await saveLedger(l);
          return false;
        }
        await Notifications.cancelScheduledNotificationAsync(weakest.id);
        others.splice(others.indexOf(weakest), 1);
      }
      await Notifications.scheduleNotificationAsync({ ...request, content: look(request.content) });
      l[day] = [...others, { id, at: at ?? Number.MAX_SAFE_INTEGER }];
      await saveLedger(l);
      return true;
    } catch {
      return false;
    }
  };
  const p = queue.then(run, run);
  queue = p.catch(() => undefined);
  return p;
}
