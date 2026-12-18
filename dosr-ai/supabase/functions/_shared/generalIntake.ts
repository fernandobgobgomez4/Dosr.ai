// Everyday intake ceilings for the food nutrients Kuma's dose check knows (E1, 12-18, queue #81).
// Hand-kept, not generated. Every number is copied from the source beside it; add a row only with
// its source. An amount from 0 up to the ceiling is ordinary intake ("400 mg magnesium a day"),
// so the dose check lets it through even when no "What studies used" row covers it.
// Ceiling = the adult Tolerable Upper Intake Level (UL) where one exists; where the UL counts only
// supplements and sits below the RDA (magnesium), the highest adult RDA, which counts every source,
// with the supplement UL as supplementMax: the ceiling when a verb doses the amount ("take 400 mg").
// Units as in studyDoseRanges.ts: mass in µg, vitamin D also in IU.
import type { DoseRange } from './studyDoseRanges.ts';

export type IntakeCeiling = DoseRange & { source: string; supplementMax?: number };

const ODS = (sheet: string) => `https://ods.od.nih.gov/factsheets/${sheet}-HealthProfessional/`;

/** Keyed by catalogue name, like STUDY_DOSE_RANGES. Only NUTRIENT_COMPOUNDS belong here. */
export const GENERAL_INTAKE: Record<string, IntakeCeiling[]> = {
  // EFSA, cited by ODS: combined EPA + DHA supplements up to about 5 g/day appear safe (FDA: same 5 g/day).
  'Omega-3 (EPA/DHA)': [{ dim: 'mass', min: 0, max: 5e6, source: ODS('Omega3FattyAcids') }],
  // RDA 310–420 mg for adults (420 mg = men 31+), all sources; the 350 mg UL counts supplements only.
  'Magnesium Glycinate': [{ dim: 'mass', min: 0, max: 420e3, supplementMax: 350e3, source: ODS('Magnesium') }],
  // RDA 8 mg (women) / 11 mg (men); UL 40 mg for adults, food and supplements together.
  'Zinc Picolinate': [{ dim: 'mass', min: 0, max: 40e3, source: ODS('Zinc') }],
  // RDA 15–20 mcg (600–800 IU); UL 100 mcg (4,000 IU) for adults, all sources.
  'Vitamin D3': [
    { dim: 'mass', min: 0, max: 100, source: ODS('VitaminD') },
    { dim: 'iu', min: 0, max: 4000, source: ODS('VitaminD') },
  ],
};

/** FDA: "For most adults, the FDA has cited 400 milligrams a day" of caffeine (in µg, like mass above). */
export const CAFFEINE_DAY_MAX = { max: 400e3, source: 'https://www.fda.gov/consumers/consumer-updates/spilling-beans-how-much-caffeine-too-much' };
