// Saving a dose from Log Dose: the dose itself, and — when a site was chosen —
// its entry on the Sites map. One id ties the two (siteLogIdForDose), so the
// Sites page can edit both at once. Shared by Home and the Sites screen so an
// injection is always logged once, as a dose with a site.
import { useCallback } from 'react';
import { useAppData } from './AppDataContext';
import { siteLogForDose } from './sites';
import type { Dose } from './streak';

export function useRecordDose() {
  const { addDose, setSiteLogs } = useAppData();
  return useCallback(
    (dose: Omit<Dose, 'id' | 'site'> & { siteId?: string; id?: number }): number => {
      const { siteId, id: given, ...rest } = dose;
      // The caller's id when it has one: a vial keys the dose it gave by this id (lib/vials.ts doseKey).
      const id = given ?? Date.now();
      // The site rides on the dose too (synced via migration 0014), so it shows
      // in the dose's own History row.
      addDose({ ...rest, id, site: siteId });
      if (siteId) setSiteLogs((prev) => [...prev, siteLogForDose({ ...rest, id, site: siteId })]);
      return id;
    },
    [addDose, setSiteLogs],
  );
}
