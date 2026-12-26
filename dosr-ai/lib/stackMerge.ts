// How a stack on the phone and its cloud copy become one. No app imports, so the gate can run it.
import type { Protocol, ProtocolItem } from './AppDataContext';

/** The cloud has no column for these: they live on this phone, so a cloud copy never wipes them. */
const PHONE_ONLY = ['startDate', 'endDate', 'titration'] as const;

function withLocal(local: Protocol, cloud: Protocol): Protocol {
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

/** Merge a pull into the phone's stacks. The cloud wins on overlap, keeping what only the phone knows.
 *  `pending` = a change on this phone never reached the cloud: then the phone's copy is the newer one.
 *  `toSend` = the phone holds something the cloud doesn't, so the next push must run. */
export function mergeStacks(local: Protocol[], cloud: Protocol[], pending: boolean): { merged: Protocol[]; toSend: boolean } {
  const byId = new Map(cloud.map((p) => [p.id, p]));
  const mine = new Set(local.map((p) => p.id));
  const merged = local.map((p) => {
    const c = byId.get(p.id);
    return !c || pending ? p : withLocal(p, c);
  });
  for (const c of cloud) if (!mine.has(c.id)) merged.push(c);
  return { merged, toSend: pending || local.some((p) => !byId.has(p.id)) };
}
