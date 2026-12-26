// useVials — the user's vials (lib/vials.ts), kept on this device per account and
// mirrored to it (components/VialCloudSync.tsx), plus the 7-day restock
// reminders. Every change re-plans the reminders, the same way water nudges are
// re-planned on every log (lib/waterNudges.ts).
import { useCallback } from 'react';
import * as Notifications from 'expo-notifications';
import { updatePersistentValue, usePersistentState } from './storage';
import { PREFIX, scheduleExtra } from './notifyBudget';
import { scopedKey, useLocalUserId } from './localUserId';
import { useDoses, useStack } from './AppDataContext';
import { localDateStr } from './dates';
import { ensureAndroidChannel, hasNotificationPermission, ANDROID_CHANNEL_ID } from './notifications';
import type { Protocol } from './AppDataContext';
import type { Dose } from './streak';
import { RESTOCK_DAYS, newVialId, returnDose, returnLoggedDose, runway, shelfCompounds, takeDose, type Vial } from './vials';
import { useReminderSetting } from './reminderSettings';
import { stampMixes, stampVials, type Mix } from './vialShelf';

/** Every restock reminder id starts with this, so the dose reminder's cancel leaves them alone. */
export const VIAL_ID_PREFIX = PREFIX.vial;
const REMIND_HOUR = 10;

async function cancelRestockReminders() {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      all
        .filter((n) => n.identifier.startsWith(VIAL_ID_PREFIX))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
    );
  } catch {
    // fail-soft
  }
}

let generation = 0;
export async function planRestockReminders(vials: Vial[], protocols: Protocol[], doses: Dose[], discreet = false) {
  const mine = ++generation;
  await cancelRestockReminders();
  if (!(await hasNotificationPermission()) || mine !== generation) return;
  try {
    await ensureAndroidChannel();
    for (const c of shelfCompounds(vials)) {
      const r = runway(vials, c, protocols, doses);
      if (!r.out || r.left === 0) continue;
      const [y, m, d] = r.out.split('-').map(Number);
      const at = new Date(y, m - 1, d - RESTOCK_DAYS, REMIND_HOUR, 0, 0);
      if (at.getTime() <= Date.now() || mine !== generation) continue;
      // Counts toward that day's 2 extras; restock outranks streak and water (lib/notifyBudget.ts).
      const day = localDateStr(at);
      await scheduleExtra(day, {
        identifier: `${VIAL_ID_PREFIX}${day}-${c.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        // Discreet mode (Settings › Reminders) keeps compound names off the lock screen (11-09).
        content: discreet
          ? { title: 'A vial is running low', body: `${r.left} dose${r.left === 1 ? '' : 's'} left, about ${RESTOCK_DAYS} days.` }
          : { title: `Restock ${c}`, body: `${r.left} dose${r.left === 1 ? '' : 's'} left. You run out in ${RESTOCK_DAYS} days.` },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: ANDROID_CHANNEL_ID },
      });
    }
  } catch {
    // fail-soft
  }
}

function noteGone(userId: string, went: Record<string, number>, back: string[]) {
  if (!Object.keys(went).length && !back.length) return;
  updatePersistentValue<Record<string, number>>(
    scopedKey('vialsGone', userId),
    (g) => {
      const out = { ...(g ?? {}), ...went };
      for (const id of back) delete out[id];
      return out;
    },
    {},
  );
}
/** Every change passes here: it stamps the vials that changed, and notes the ones that left or came back. */
function settle(userId: string, prev: Vial[], next: Vial[]): Vial[] {
  const s = stampVials(prev, next);
  noteGone(userId, s.left, s.back);
  return s.vials;
}
/** The same for the calculator's saved mixes. */
export function settleMixes<M extends Mix>(userId: string, prev: M[], next: M[]): M[] {
  const s = stampMixes(prev, next);
  noteGone(userId, s.left, s.back);
  return s.mixes as M[];
}

export function useVials() {
  const { userId } = useLocalUserId();
  const { doses } = useDoses();
  const { protocols } = useStack();
  const [all, setAll] = usePersistentState<Vial[]>(scopedKey('vials', userId), []);
  const [discreet] = useReminderSetting('reminderDiscreet', userId);

  const commit = useCallback(
    (fn: (v: Vial[]) => Vial[]) => {
      setAll((prev) => {
        const next = settle(userId, prev, fn(prev));
        planRestockReminders(next, protocols || [], doses || [], discreet);
        return next;
      });
    },
    [setAll, userId, protocols, doses, discreet],
  );

  /** Save a vial plus `spares` sealed copies of it. The first one counts as mixed today. */
  const add = useCallback(
    (v: Omit<Vial, 'id' | 'taken' | 'opened' | 'createdAt'>, spares: number) => {
      const now = Date.now();
      const made: Vial[] = Array.from({ length: 1 + Math.max(0, spares) }, (_, i) => ({
        ...v,
        id: newVialId(),
        taken: 0,
        opened: i === 0 ? localDateStr() : null,
        createdAt: now + i,
      }));
      commit((p) => [...p, ...made]);
    },
    [commit],
  );

  const take = useCallback((compound: string, key?: string) => commit((p) => takeDose(p, compound, localDateStr(), key)), [commit]);
  /** take() for a save that can land after Log Dose has closed: writes the live list (like restore). */
  const takeLive = useCallback(
    (compound: string, key?: string, n = 1) =>
      updatePersistentValue<Vial[]>(
        scopedKey('vials', userId),
        (p) => {
          const next = settle(userId, p, takeDose(p, compound, localDateStr(), key, n));
          planRestockReminders(next, protocols || [], doses || [], discreet);
          return next;
        },
        [],
      ),
    [userId, protocols, doses, discreet],
  );
  const giveBackDose = useCallback(
    (dose: Parameters<typeof returnLoggedDose>[1]) => commit((p) => returnLoggedDose(p, dose)),
    [commit],
  );
  const giveBack = useCallback((compound: string) => commit((p) => returnDose(p, compound)), [commit]);
  /**
   * Undo of a dose delete (History): the draw goes back into the vial it came from. Live list, like
   * restore(), because Undo can land after the screen has closed. A no-op if that draw is already there.
   */
  const retakeDraw = useCallback(
    (vialId: string, key: string, emptied?: Vial['emptied'], count = 1) =>
      updatePersistentValue<Vial[]>(
        scopedKey('vials', userId),
        (p) => {
          const n = Math.max(1, count);
          const next = settle(userId, p, p.map((x) =>
            x.id === vialId && !x.drew?.includes(key)
              ? { ...x, taken: x.taken + n, drew: [...(x.drew ?? []), ...Array(n).fill(key)], emptied: emptied ?? x.emptied }
              : x,
          ));
          planRestockReminders(next, protocols || [], doses || [], discreet);
          return next;
        },
        [],
      ),
    [userId, protocols, doses, discreet],
  );
  const remove = useCallback((id: string) => commit((p) => p.filter((v) => v.id !== id)), [commit]);
  /**
   * Undo a remove: the same vial back in its place (vials are kept in the order they were made).
   * Works on the live list, not this hook's copy: Undo can land after the screen has closed and
   * a dose has taken from another vial since (lib/storage.ts updatePersistentValue).
   */
  const restore = useCallback(
    (v: Vial) =>
      updatePersistentValue<Vial[]>(
        scopedKey('vials', userId),
        (p) => {
          if (p.some((x) => x.id === v.id)) return p;
          const next = settle(userId, p, [...p, v].sort((a, b) => a.createdAt - b.createdAt));
          // Same as commit(): its restock reminder comes back with it.
          planRestockReminders(next, protocols || [], doses || [], discreet);
          return next;
        },
        [],
      ),
    [userId, protocols, doses, discreet],
  );
  const update = useCallback(
    (id: string, patch: Partial<Vial>) => commit((p) => p.map((v) => (v.id === id ? { ...v, ...patch } : v))),
    [commit],
  );
  const clearUsed = useCallback(() => commit((p) => p.filter((v) => !v.emptied)), [commit]);

  return {
    vials: all.filter((v) => !v.emptied),
    used: all.filter((v) => !!v.emptied),
    all,
    add,
    take,
    takeLive,
    giveBack,
    giveBackDose,
    retakeDraw,
    remove,
    restore,
    update,
    clearUsed,
  };
}
