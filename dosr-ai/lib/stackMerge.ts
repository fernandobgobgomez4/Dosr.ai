// How a stack on the phone and its cloud copy become one. No app imports, so the gate can run it.
import type { Protocol, ProtocolItem } from './AppDataContext';

/** Before migration 0044 (or from an older app) the cloud copy lacks these: it never wipes this phone's. */
const PHONE_ONLY = ['startDate', 'endDate', 'titration'] as const;

export function withLocal(local: Protocol, cloud: Protocol): Protocol {
  const left = [...(Array.isArray(local.items) ? local.items : [])];
  const items = cloud.items.map((item): ProtocolItem => {
    const at = left.findIndex((x) => x.compound === item.compound);
    if (at < 0) return item;
    const [mine] = left.splice(at, 1);
    const out: ProtocolItem = { ...item };
    for (const k of PHONE_ONLY) if (out[k] === undefined && mine[k] !== undefined) out[k] = mine[k];
    return out;
  });
  return { ...local, ...cloud, items };
}

/** After a pull: does this phone hold a compound's dates or dose steps the cloud's row lacks? */
export function planBehind(merged: Protocol[], cloud: Protocol[]): boolean {
  const byId = new Map(cloud.map((p) => [p.id, p]));
  return merged.some((p) => {
    const c = byId.get(p.id);
    return !!c && c !== p && p.items.some((x, i) => c.items[i]?.compound === x.compound && PHONE_ONLY.some((k) => x[k] !== undefined && c.items[i][k] === undefined));
  });
}

/** A stack edited here: this phone's, with any date or dose steps it never knew taken from the cloud. */
export function withCloudPlan(local: Protocol, cloud: Protocol): Protocol {
  const left = [...cloud.items];
  let filled = false;
  const items = (Array.isArray(local.items) ? local.items : []).map((item): ProtocolItem => {
    const at = left.findIndex((x) => x.compound === item.compound);
    if (at < 0) return item;
    const [theirs] = left.splice(at, 1);
    const out: ProtocolItem = { ...item };
    for (const k of PHONE_ONLY) {
      if (out[k] !== undefined || theirs[k] === undefined) continue;
      out[k] = theirs[k];
      filled = true;
    }
    return out;
  });
  return filled ? { ...local, items } : local;
}

/** The stack from onboarding, waiting for the account's own stacks to arrive (D10 item 5). */
export const HELD_STACK_KEY = 'setupStack';
/** `joined`: made signed out, then an account landed (the claim). */
export type HeldStack = Omit<Protocol, 'id'> & { id: number; joined?: boolean };

/** Put it in once they have. A Stack 1 with compounds is never touched or doubled, and an account that
 *  already had stacks when the plan was claimed keeps its own (his 12-06 call: the existing account wins).
 *  A stack made since then doesn't count: ids are the time they were made (a row from before ids gets a
 *  much larger one, lib/stacksSync.ts). */
export function placeHeldStack(protocols: Protocol[], held: HeldStack): Protocol[] {
  const full = protocols.filter((p) => p.items?.length > 0);
  if (full.some((p) => p.id === held.id || p.name === held.name)) return protocols;
  if (held.joined && full.some((p) => p.id < held.id || p.id > 1e14)) return protocols;
  const { joined: _joined, ...stack } = held;
  return [...protocols.filter((p) => p.name !== held.name), stack as Protocol];
}
