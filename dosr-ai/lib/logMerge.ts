// Pure merges for carrying the signed-out first log onto an account (lib/signedOutLogs.ts, E3).
// No storage here, so lib/logMerge.check.ts runs in node: `npx tsx lib/logMerge.check.ts`.
import type { WaterDay } from './water';

type WithId = { id: string | number };

/** `into` plus every row of `from` whose id it doesn't have yet, in their original order. */
export function mergeById<T extends WithId>(into: T[], from: T[]): T[] {
  const have = new Set(into.map((r) => String(r.id)));
  const add = from.filter((r) => !have.has(String(r.id)));
  return add.length ? [...into, ...add] : into;
}

/** Today's water entries from both, one per timestamp. Another day's entries never cross over. */
export function mergeWaterDay(into: WaterDay, from: WaterDay, today: string): WaterDay {
  if (from.date !== today || !from.entries.length) return into;
  const base = into.date === today ? into.entries : [];
  const have = new Set(base.map((e) => e.t));
  const add = from.entries.filter((e) => !have.has(e.t));
  if (into.date === today && !add.length) return into;
  return { date: today, entries: [...base, ...add].sort((a, b) => a.t - b.t) };
}
