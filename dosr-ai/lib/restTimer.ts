// Rest timer (option C, lab 11-15: "a pill that follows you"). One rest at a time, app-wide:
// it starts by itself when a set is added in the log sheet, lives here (not in the sheet) so it
// keeps running when the sheet closes, and the floating pill (components/lifts/RestPill.tsx)
// draws it on every screen.
//
// Defaults (sources checked 11-15, see the lab's "why" note): multi-joint lifts 2:00, single-joint
// 1:30. Singer et al. 2024 (meta-analysis) saw a small size benefit from resting past 60 s and no
// difference past 90 s; Schoenfeld et al. 2016 had 3 min beat 1 min for strength in trained men;
// ACSM 2009 says 1-2 min for 6-12 rep work. The compound/isolation split itself is coaching
// practice, not a direct study finding. -15 / +15 on the pill is remembered per lift.
//
// At 0: one success haptic + the chime (both follow the Vibration / Sounds switches), the pill turns
// red and counts the overtime. If the app is in the background, a local notification fires at 0
// instead ("Time Sensitive" on iOS, so it shows through Focus on a locked phone).
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { AppState, Platform } from 'react-native';
import { useSyncExternalStore } from 'react';
import { haptic } from './haptics';
import { playSound } from './sound';
import { LIFT_EXERCISES, type LiftExercise } from './lifts';
import { requestNotificationPermission } from './notifications';
import { PREFIX, look, notifyAccent } from './notifyBudget';
import { endRestActivity, startRestActivity } from '../modules/rest-activity';

export type Rest = {
  exerciseId: string;
  liftName: string;
  nextSet: number;
  total: number; // seconds this rest was set to
  endsAt: number; // ms epoch
};

const COMPOUND_REST = 120;
const ISOLATION_REST = 90;
const MIN_REST = 15;
const MAX_REST = 600;
// After this much overtime the pill lets go on its own.
const OVERTIME_LIMIT = 5 * 60_000;
// PREFIX.rest keeps the dose-reminder replan (cancelDailyReminder) from wiping it, and lets the
// tap handler on Home skip the dose flow.
const NOTIF_ID = `${PREFIX.rest}timer`;
const CHANNEL = 'rest-timer';
const KEY = 'dosr_rest_by_lift';

// Single-joint by name; arms, calves, forearms and core are single-joint by muscle. Everything
// else (presses, rows, squats, pulls, hinges) is multi-joint. Cardio gets no timer.
const SINGLE_JOINT_NAME =
  /fly|crossover|raise|curl|extension|ext\.?$|pushdown|kickback|pullover|face pull|crunch|rotation|abduct|adduct|shrug|straight-arm|skullcrusher|tate press|french press|frog pump|sissy/i;
const SINGLE_JOINT_MUSCLE = new Set(['Biceps', 'Calves', 'Forearms', 'Core']);

export function defaultRestFor(ex: Pick<LiftExercise, 'l' | 'muscle'>): number | null {
  if (ex.muscle === 'Cardio') return null;
  if (SINGLE_JOINT_MUSCLE.has(ex.muscle) || SINGLE_JOINT_NAME.test(ex.l)) return ISOLATION_REST;
  return COMPOUND_REST;
}

// A cold start has no rest in memory: clear a lock-screen pill left over from a killed app.
endRestActivity();

// ── per-lift memory ──
let byLift: Record<string, number> = {};
AsyncStorage.getItem(KEY)
  .then((v) => {
    if (v) byLift = JSON.parse(v) ?? {};
  })
  .catch(() => {});
function remember(exerciseId: string, seconds: number) {
  byLift = { ...byLift, [exerciseId]: seconds };
  AsyncStorage.setItem(KEY, JSON.stringify(byLift)).catch(() => {});
}
export function restFor(ex: Pick<LiftExercise, 'id' | 'l' | 'muscle'>): number | null {
  const base = defaultRestFor(ex);
  if (base == null) return null;
  return byLift[ex.id] ?? base;
}

// ── store ──
let rest: Rest | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let doneTimer: ReturnType<typeof setTimeout> | null = null;
let clearTimer: ReturnType<typeof setTimeout> | null = null;

export const currentRest = () => rest;
export function useRest(): Rest | null {
  return useSyncExternalStore((l) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, currentRest);
}

function set(next: Rest | null) {
  rest = next;
  if (doneTimer) clearTimeout(doneTimer);
  if (clearTimer) clearTimeout(clearTimer);
  doneTimer = clearTimer = null;
  cancelNotice();
  // Lock screen + Dynamic Island (iOS 1.0.6+; does nothing elsewhere).
  if (next) startRestActivity(next.liftName, notifyAccent(), next.endsAt, next.total, next.nextSet);
  else endRestActivity();
  if (next) {
    const ms = next.endsAt - Date.now();
    if (ms > 0) {
      doneTimer = setTimeout(onDone, ms);
      scheduleNotice(next);
    }
    clearTimer = setTimeout(() => set(null), Math.max(0, ms) + OVERTIME_LIMIT);
  }
  emit();
}

function onDone() {
  // In the background the notification does the job; a buzz nobody feels is wasted. JS timers pause
  // in the background, so a late fire on return to the app would chime long after 0: skip it too.
  if (AppState.currentState !== 'active' || !rest || Date.now() - rest.endsAt > 2000) return;
  haptic('success');
  playSound('chime');
  emit();
}

/** A set was just added: start (or restart) the rest for this lift. */
export function startRest(exerciseId: string, nextSet: number, custom?: LiftExercise[]) {
  const ex = [...LIFT_EXERCISES, ...(custom ?? [])].find((e) => e.id === exerciseId);
  if (!ex) return;
  const total = restFor(ex);
  if (total == null) return;
  set({ exerciseId, liftName: ex.l, nextSet, total, endsAt: Date.now() + total * 1000 });
  askOnce();
}

/** -15 / +15. The new length is remembered for this lift. */
export function nudgeRest(delta: number) {
  if (!rest) return;
  const total = Math.min(MAX_REST, Math.max(MIN_REST, rest.total + delta));
  const applied = total - rest.total;
  if (applied === 0) return;
  remember(rest.exerciseId, total);
  set({ ...rest, total, endsAt: rest.endsAt + applied * 1000 });
}

export function endRest() {
  if (rest) set(null);
}

// ── lock-screen notice ──
// Asked for once, the first time a rest starts: that's the moment the reason is obvious.
let asked = false;
function askOnce() {
  if (asked) return;
  asked = true;
  requestNotificationPermission().catch(() => {});
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function scheduleNotice(r: Rest) {
  const at = new Date(r.endsAt);
  (async () => {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL, {
        name: 'Rest timer',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    await Notifications.scheduleNotificationAsync({
      identifier: NOTIF_ID,
      // look(): the accent on Android's icon + app name, like every other notification (iOS shows
      // the app icon, which already follows the accent).
      content: look({
        title: 'Rest is up',
        body: `${r.liftName} · set ${r.nextSet} · you rested ${fmt(r.total)}`,
        sound: true,
        interruptionLevel: 'timeSensitive',
        ...(Platform.OS === 'android' ? { priority: Notifications.AndroidNotificationPriority.HIGH } : {}),
      }),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
    });
  })().catch(() => {});
}

function cancelNotice() {
  Notifications.cancelScheduledNotificationAsync(NOTIF_ID).catch(() => {});
}

/** Seconds left (negative = overtime). */
export const secondsLeft = (r: Rest, now = Date.now()) => Math.ceil((r.endsAt - now) / 1000);
export const fmtClock = (s: number) => (s < 0 ? `+${fmt(-s)}` : fmt(s));
