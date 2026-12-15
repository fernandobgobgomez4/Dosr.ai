// "What studies used" (D20, C53 = A). The compound page's dosing section is a sourced
// record of what published studies, approved labels and the NIH gave, and to whom.
// It is never a dose to take. DOSR-AI is a logger, not advice.
//
// Rules for every row (Alex's rule: PubMed is the source of truth):
// - The figure is confirmed against the paper's own abstract or methods (or the label /
//   NIH page itself), never against a summary of it. If it can't be confirmed, the row
//   is left out.
// - Plain factual wording: what was given, to whom, for how long, what was measured.
//   No imperative or protocol words (cycle, stack, run, blast, titrate up to…).
//   scripts/check-study-dosing.mjs enforces both.
// - A compound with no confirmed human study gets humanStudy: false. Its page says
//   "No published human dosing study", plus any confirmed animal or lab row, marked so.

export type StudySource =
  | { kind: 'pubmed'; pmid: string; year: number; cite: string }  // cite: "Bhasin · Am J Physiol Endocrinol Metab"
  | { kind: 'label'; name: string; year: number; url: string }    // FDA label on DailyMed
  | { kind: 'nih'; name: string; url: string }                    // NIH Office of Dietary Supplements
  | { kind: 'cfr'; name: string; url: string };                   // US federal regulation (veterinary approvals)

export type StudyRow = {
  dose: string;      // "3 mg"
  per?: string;      // "daily"
  who: string;       // "120 men over 60 and postmenopausal women"
  length?: string;   // "12 weeks"
  result?: string;   // "lean mass +1.3 kg vs placebo"
  model?: 'animal' | 'lab';  // set when the row is not a human study
  source: StudySource;
};

export type StudyDosing = {
  humanStudy: boolean;  // false: "No published human dosing study"
  rows: StudyRow[];     // 0-3, human rows first
};

export const STUDY_DOSING: Record<string, StudyDosing> = {
  'Testosterone Cypionate': {
    humanStudy: true,
    rows: [
      {
        dose: '25–600 mg', per: 'weekly (enanthate)', who: '61 healthy young men, own testosterone switched off',
        length: '20 weeks', result: 'lean mass +3.4 kg at 125 mg, +7.9 kg at 600 mg',
        source: { kind: 'pubmed', pmid: '11701431', year: 2001, cite: 'Bhasin · Am J Physiol Endocrinol Metab' },
      },
    ],
  },
  'Trenbolone Acetate': {
    humanStudy: false,
    rows: [
      {
        dose: '140–200 mg', per: 'per ear implant', who: 'Feedlot steers and heifers', model: 'animal',
        source: { kind: 'cfr', name: '21 CFR 522.2476 · FDA', url: 'https://www.ecfr.gov/current/title-21/section-522.2476' },
      },
    ],
  },
  'Vitamin D3': {
    humanStudy: true,
    rows: [
      {
        dose: '600 IU', per: '15 mcg a day', who: 'Adults 19–70 (800 IU over 70)', result: 'The daily intake that covers almost everyone',
        source: { kind: 'nih', name: 'NIH Office of Dietary Supplements', url: 'https://ods.od.nih.gov/factsheets/VitaminD-HealthProfessional/' },
      },
    ],
  },
};

export function getStudyDosing(name: string): StudyDosing | undefined {
  return STUDY_DOSING[name];
}

export function sourceLabel(s: StudySource): string {
  switch (s.kind) {
    case 'pubmed': return `${s.cite} · ${s.year} · PMID ${s.pmid}`;
    case 'label': return `${s.name} · ${s.year}`;
    default: return s.name;
  }
}

export function sourceUrl(s: StudySource): string {
  return s.kind === 'pubmed' ? `https://pubmed.ncbi.nlm.nih.gov/${s.pmid}/` : s.url;
}
