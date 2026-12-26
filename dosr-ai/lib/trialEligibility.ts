// Can this Apple account still get the free trial? Asked as soon as the plans load, so the Pro sheet already
// knows when it opens and never promises a trial first and takes it back. Unknown = no trial wording.
import { Platform } from 'react-native';
import Purchases from 'react-native-purchases';

let known: Record<string, boolean> = {};
export const knownTrialEligibility = () => known;

/** Asks the store and remembers the answer. A failed ask counts as no. iOS only (Play's offer already accounts for it). */
export async function askTrialEligibility(ids: string[]): Promise<Record<string, boolean>> {
  if (Platform.OS !== 'ios' || !ids.length) return known;
  try {
    const r = await Purchases.checkTrialOrIntroductoryPriceEligibility(ids);
    known = Object.fromEntries(ids.map((id) => [id, r[id]?.status === Purchases.INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE]));
  } catch {
    known = Object.fromEntries(ids.map((id) => [id, false]));
  }
  return known;
}
