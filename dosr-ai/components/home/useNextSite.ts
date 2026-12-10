// The site Log Dose would suggest for a compound. Lived in the retired Home
// NextDoseCard; the Home screen still uses it to prefill Log Dose.
import { useMemo } from 'react';
import { useSitePositions } from '../BodyMap';
import { useDoses, useFoodSetup } from '../../lib/AppDataContext';
import { allSiteStatuses, nextSite, type InjectionSite } from '../../lib/sites';
import { rotationNext, rotationSites, useSiteRotation } from '../../lib/siteRotation';

/** The site Log Dose would suggest for this compound (saved rotation first, then the ranked pick). */
export function useNextSite(compound: string | undefined, route = 'SubQ') {
  const { siteLogs, restPeriods } = useDoses();
  const { demographics } = useFoodSetup();
  const gender: 'male' | 'female' = demographics?.gender === 'female' ? 'female' : 'male';
  const { sites } = useSitePositions(gender);
  const { rotation } = useSiteRotation();
  const statuses = useMemo(() => allSiteStatuses(siteLogs, restPeriods), [siteLogs, restPeriods]);
  const site = useMemo<InjectionSite | null>(() => {
    if (!compound) return null;
    const routeSites = sites.filter((s) => s.route === route);
    if (rotation) {
      const r = rotationNext(rotationSites(rotation), siteLogs);
      if (r && r.route === route && statuses[r.id]?.state !== 'today') return sites.find((s) => s.id === r.id) ?? r;
    }
    return nextSite(routeSites, statuses, compound);
  }, [compound, route, sites, rotation, siteLogs, statuses]);
  return { site, statuses, sites, gender };
}
