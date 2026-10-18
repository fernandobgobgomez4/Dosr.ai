// A saved site rotation: the sites a user injects in turn, in order. Set up
// from the Pro welcome ("Set it up" on the done screen) and read by Log Dose,
// which then suggests the next site in the rotation instead of the ranked
// pick. Stored per account, like the rest of the account's data.
//
// The rotation is a plain ordered list of site ids; "next" is the site after
// the most recently logged one in the list (first, if none has been used).
// Rest days still come from lib/sites (DEFAULT_REST per route, or the user's
// own rest periods) — the rotation is the order, not the rule.
import { useCallback } from 'react';
import { usePersistentState } from './storage';
import { scopedKey, useLocalUserId } from './localUserId';
import { INJECTION_SITES, type InjectionSite, type SiteLog } from './sites';

export type SiteRotation = { siteIds: string[]; savedAt: string };

// The six front-view sites for each route, left/right in turn, the order the
// Pro Lab's rotation screen shows them.
const DEFAULT_IDS: Record<string, string[]> = {
  SubQ: ['shoulder-l', 'shoulder-r', 'abd-ul', 'abd-ur', 'thigh-l', 'thigh-r'],
  IM: ['delt-l', 'delt-r', 'vl-l', 'vl-r', 'glute-l', 'glute-r'],
};

export function defaultRotation(route: string | undefined): InjectionSite[] {
  const ids = DEFAULT_IDS[route ?? 'SubQ'] ?? DEFAULT_IDS.SubQ;
  return ids.map((id) => INJECTION_SITES.find((s) => s.id === id)!).filter(Boolean);
}

export function rotationSites(rotation: SiteRotation): InjectionSite[] {
  return rotation.siteIds
    .map((id) => INJECTION_SITES.find((s) => s.id === id))
    .filter((s): s is InjectionSite => !!s);
}

// Index of the rotation site used most recently, or -1.
function lastUsedIndex(sites: InjectionSite[], logs: SiteLog[]): number {
  let best = -1;
  let bestDate = '';
  sites.forEach((s, i) => {
    logs.forEach((l) => {
      if (l.siteId === s.id && l.date > bestDate) {
        bestDate = l.date;
        best = i;
      }
    });
  });
  return best;
}

// The next `count` sites in turn, starting after the last one used.
export function rotationPlan(sites: InjectionSite[], logs: SiteLog[], count = 6): InjectionSite[] {
  if (!sites.length) return [];
  const last = lastUsedIndex(sites, logs);
  return Array.from({ length: count }, (_, n) => sites[(last + 1 + n) % sites.length]);
}

export const rotationNext = (sites: InjectionSite[], logs: SiteLog[]): InjectionSite | null =>
  rotationPlan(sites, logs, 1)[0] ?? null;

export function useSiteRotation() {
  const { userId } = useLocalUserId();
  const [rotation, setRotation, hydrated] = usePersistentState<SiteRotation | null>(
    scopedKey('siteRotation', userId),
    null,
  );
  const save = useCallback(
    (sites: InjectionSite[]) =>
      setRotation({ siteIds: sites.map((s) => s.id), savedAt: new Date().toISOString() }),
    [setRotation],
  );
  const clear = useCallback(() => setRotation(null), [setRotation]);
  return { rotation, save, clear, hydrated };
}
