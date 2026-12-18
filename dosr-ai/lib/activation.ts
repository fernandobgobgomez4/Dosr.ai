// Activation events (D7, his C119, 12-17). The funnel's middle: did a new person make DOSR-AI a habit?
// Worked out on the phone from the phone's own logs, so guest accounts count too. Each event is sent
// once per account, with days_since_install (0 = the install day). Never a value, only that it happened.
//
//   activated_two_day  a log on 2 different calendar days within the first 3 days (THE number)
//   activated_setup    a first log AND a reminder on, both within 24 hours of install
//   activated_3of7     logs on 3 of the first 7 days
//
// "Install" = the earliest of: when this account was created, onboarding's open date, the first log,
// and the first time this tracker saw the account on this phone. The account's own date wins on a
// reinstall, so an old account never fires again; an account first seen by an older app version
// (its windows long closed) never fires at all.
// "A log" = a dose, a lift or cardio session, a meal, or water (water keeps only today's count, so
// a water day counts once the tracker sees it).
import { useEffect, useMemo, useRef } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { track, type NotificationKind } from './analytics';
import { ACTION_LOG, ACTION_SNOOZE } from './notifications';
import { localDateStr } from './dates';
import { usePersistentState } from './storage';
import { scopedKey, useLocalUserId } from './localUserId';
import { useProfile } from './profile';
import { useSession } from './SessionContext';
import { useDoses, useFoodLogs, useLiftSessions, usePrefs, useWaterCount } from './AppDataContext';
import { PREFIX } from './notifyBudget';

import { SETUP_MS, dayGap, dueActivations, isDay, type ActivationEvent } from './activationRules';

type Stored = { firstSeen: number; reminderAt: number | null; fired: Partial<Record<ActivationEvent, true>> };

// Logs pulled down from the account land a moment after launch; wait them out before judging.
const SETTLE_MS = 5000;

/** A reminder this app scheduled (not the rest timer, which is a stopwatch, not a reminder). */
async function reminderOn(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return false;
    const all = await Notifications.getAllScheduledNotificationsAsync();
    return all.some((n) => !n.identifier.startsWith(PREFIX.rest));
  } catch {
    return false;
  }
}

function useActivation() {
  const { userId, hydrated: idReady } = useLocalUserId();
  const [stored, setStored, storeReady] = usePersistentState<Stored | null>(scopedKey('activation_v1', userId), null);
  const [profile] = useProfile();
  const { session } = useSession();
  const { doses } = useDoses();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const { hydrated } = usePrefs();
  const { water, waterDate } = useWaterCount();
  const settled = useRef(false);
  const waterDays = useRef(new Set<string>());

  useEffect(() => {
    const t = setTimeout(() => (settled.current = true), SETTLE_MS);
    return () => clearTimeout(t);
  }, []);

  if (water > 0 && isDay(waterDate)) waterDays.current.add(waterDate.slice(0, 10));

  const logDays = useMemo(
    () => [...doses.map((d) => d.date), ...liftSessions.map((s) => s.date), ...nutritionLogs.map((l) => l.date)],
    [doses, liftSessions, nutritionLogs],
  );

  const ready = idReady && !!userId && storeReady && hydrated;
  useEffect(() => {
    if (ready && !stored) setStored({ firstSeen: Date.now(), reminderAt: null, fired: {} });
  }, [ready, stored, setStored]);

  const createdAt = session?.user?.created_at ? Date.parse(session.user.created_at) : NaN;
  const openedAt = profile.openedAt ? Date.parse(profile.openedAt) : NaN;

  useEffect(() => {
    if (!ready || !stored) return;
    let live = true;
    const run = async () => {
      if (!settled.current) return;
      const days = [...logDays, ...waterDays.current];
      const firstLog = days.filter(isDay).sort()[0];
      const firstLogAt = firstLog ? new Date(`${firstLog.slice(0, 10)}T00:00:00`).getTime() : NaN;
      const installAt = Math.min(...[stored.firstSeen, createdAt, openedAt, firstLogAt].filter(Number.isFinite));
      let reminderAt = stored.reminderAt;
      if (reminderAt == null && Date.now() - installAt <= SETUP_MS && (await reminderOn())) reminderAt = Date.now();
      if (!live) return;
      const due = dueActivations({ installAt, logDays: days, reminderAt, now: Date.now(), fired: stored.fired });
      if (!due.length && reminderAt === stored.reminderAt) return;
      const sinceInstall = dayGap(localDateStr(new Date(installAt)), localDateStr());
      for (const ev of due) track(ev, { days_since_install: sinceInstall });
      setStored((s) => (s ? { ...s, reminderAt, fired: { ...s.fired, ...Object.fromEntries(due.map((e) => [e, true])) } } : s));
    };
    // Once the settle wait is over, and again whenever a log lands.
    const t = setTimeout(run, settled.current ? 0 : SETTLE_MS + 100);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [ready, stored, setStored, logDays, createdAt, openedAt, water]);
}

/** Mounted once in the root layout, inside AppDataProvider. Renders nothing. */
export function ActivationEvents() {
  useActivation();
  return null;
}

// ── notification_opened (D7) ─────────────────────────────────────────────────
// Which notification brought them back. Home acts on the tap (app/(tabs)/index.tsx); this only counts
// it, from the same response, so the two never disagree. A cold-start tap comes back as the last
// response on launch; a warm one through the listener. One count per notification.

/** A notification's kind from its id prefix (lib/notifyBudget PREFIX) and data. Pure. */
export function notificationKind(id: string, data: Record<string, unknown> | null | undefined, fromPush: boolean): NotificationKind {
  if (data?.kind === 'update_nudge') return 'update_nudge';
  if (fromPush) return 'push';
  if (data?.card === 'lesson') return 'lesson';
  if (data?.card === 'lift') return 'card_lift';
  if (data?.card === 'food') return 'card_food';
  if (data?.card === 'water') return 'card_water';
  // Longest prefix first: 'dose-snooze' is also a 'dose-'.
  const order: [string, NotificationKind][] = [
    [PREFIX.snooze, 'dose_snooze'], [PREFIX.dose, 'dose'], [PREFIX.water, 'water'], [PREFIX.vial, 'vial'],
    [PREFIX.bp, 'bp'], [PREFIX.trial, 'trial'], [PREFIX.streak, 'streak'], [PREFIX.rest, 'rest'], [PREFIX.royal, 'royal'],
  ];
  for (const [p, k] of order) if (id.startsWith(p)) return k;
  return 'other';
}

const openedSent = new Set<string>();
function countTap(r: Notifications.NotificationResponse | null | undefined) {
  if (!r) return;
  const n = r.notification;
  const key = `${n.request.identifier}@${n.date}`;
  if (openedSent.has(key)) return;
  openedSent.add(key);
  const fromPush = (n.request.trigger as { type?: string } | null)?.type === 'push';
  const kind = notificationKind(n.request.identifier, n.request.content.data as Record<string, unknown> | null, fromPush);
  const a = r.actionIdentifier;
  const action = a === Notifications.DEFAULT_ACTION_IDENTIFIER ? 'open' : a === ACTION_LOG ? 'log' : a === ACTION_SNOOZE ? 'snooze' : 'other';
  track('notification_opened', { kind, action });
}

/** Mounted once in the root layout. Renders nothing. */
export function NotificationOpens() {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    Notifications.getLastNotificationResponseAsync().then(countTap).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(countTap);
    return () => sub.remove();
  }, []);
  return null;
}
