// The Home "Not synced" rule (E33), pure so lib/syncHealth.check.ts can run it without React Native.
// A table counts once it has failed 3+ pushes in a row; an offline (network) one only after its oldest
// unsent change has waited 12 h. The reason the person can act on wins: sign-in, then ours, then the connection.
export type FailKind = 'network' | 'auth' | 'server';
/** `pending` = some change is still unsent (failing quietly, e.g. offline under 12 h): the chip only says
 *  "Synced" when it's false. `gen` changes on sign-out / account switch, which is never a "Synced". */
export type SyncNotice = { show: false; pending: boolean; gen: number } | { show: true; reason: FailKind; tags: string[]; since: number; gen: number };
export const TROUBLE_AFTER = 3;
export const OFFLINE_NOTICE_MS = 12 * 60 * 60 * 1000;

/** `streak` = failures in a row of the table's current kind (a kind change restarts it, so 2 offline
 *  failures then one 5xx is 1 server failure, not 3); `since` = its oldest unsent change, kept across kinds. */
export function noticeFrom(streak: Map<string, number>, kinds: Map<string, FailKind>, since: Map<string, number>, now: number, gen = 0): SyncNotice {
  const tags = [...streak]
    .filter(([tag, n]) => n >= TROUBLE_AFTER && (kinds.get(tag) !== 'network' || now - (since.get(tag) ?? now) >= OFFLINE_NOTICE_MS))
    .map(([tag]) => tag)
    .sort();
  if (!tags.length) return { show: false, pending: [...streak.values()].some((n) => n > 0), gen };
  const ks = tags.map((t) => kinds.get(t));
  const reason: FailKind = ks.includes('auth') ? 'auth' : ks.includes('server') ? 'server' : 'network';
  return { show: true, reason, tags, since: Math.min(...tags.map((t) => since.get(t) ?? now)), gen };
}
