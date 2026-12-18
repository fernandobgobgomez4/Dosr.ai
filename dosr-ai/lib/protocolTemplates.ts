// Pre-built protocol templates surfaced in the Stacks screen. Curated set —
// distinct from `communityTemplates.ts` (which carries social metadata for the
// Social → Templates tab). Ported from App.jsx.txt:2143.
//
// No amounts, ever (11-08, Fernando): a template is compounds only. The user enters their own
// dose after adopting it. Never put a dose back in here (the "no prescription-drug doses anywhere" rule).
//
// No schedule set for them either (E8, his C114, App Review 1.4.2): how often and how long are what's
// commonly used, shown as a "Commonly used: …" chip beside an EMPTY field in the preview sheet. The
// user taps it (or picks their own) to fill the field; the app never prefills a when / how long.

export type ProtocolTemplateItem = { compound: string; dose: string; studiedFreq: string };

export type ProtocolTemplate = {
  id: string;
  name: string;
  category: string;
  /** The commonly used length, for the "Commonly used" chip only. null = used ongoing. */
  studiedWeeks: number | null;
  desc: string;
  items: ProtocolTemplateItem[];
};

export const PROTOCOL_TEMPLATES: ProtocolTemplate[] = [
  {
    id: 'trt-base',
    name: 'TRT Base',
    category: 'Hormone replacement',
    studiedWeeks: null,
    desc: 'A commonly discussed TRT layout: testosterone with HCG, and an AI kept on standby.',
    items: [
      { compound: 'Testosterone Cypionate', dose: '', studiedFreq: '2x weekly' },
      { compound: 'HCG', dose: '', studiedFreq: '2x weekly' },
      { compound: 'Anastrozole', dose: '', studiedFreq: 'As needed' },
    ],
  },
  {
    id: 'healing',
    name: 'Peptide Healing Stack',
    category: 'Recovery',
    studiedWeeks: 6,
    desc: 'BPC-157 + TB-500, as commonly discussed for tendon, ligament and gut recovery.',
    items: [
      { compound: 'BPC-157', dose: '', studiedFreq: '2x daily' },
      { compound: 'TB-500', dose: '', studiedFreq: '2x weekly' },
    ],
  },
  {
    id: 'glp1-cut',
    name: 'GLP-1 Weight Loss',
    category: 'Body composition',
    studiedWeeks: null, // ongoing: weight-management use is continuous (STEP 1 ran 68 weeks); 16 was only the titration ramp
    desc: 'Semaglutide on a titrated schedule, as in the STEP trials.',
    items: [
      { compound: 'Semaglutide', dose: '', studiedFreq: 'Weekly (titrated)' },
      { compound: 'Vitamin B12', dose: '', studiedFreq: 'Weekly' },
      { compound: 'Creatine Monohydrate', dose: '', studiedFreq: 'Daily' },
    ],
  },
  {
    id: 'longevity',
    name: 'Longevity Stack',
    category: 'Longevity',
    studiedWeeks: null,
    desc: 'A commonly discussed longevity layout with sleep and mitochondrial support.',
    items: [
      { compound: 'Rapamycin', dose: '', studiedFreq: 'Weekly' },
      { compound: 'Metformin', dose: '', studiedFreq: '2x daily' },
      { compound: 'NMN', dose: '', studiedFreq: 'AM daily' },
      { compound: 'Epithalon', dose: '', studiedFreq: 'Cycled (10 days)' },
    ],
  },
  {
    id: 'gh-pulse',
    name: 'GH Pulse Stack',
    category: 'Performance',
    studiedWeeks: 12,
    desc: 'Ipamorelin + CJC-1295 no DAC, commonly described 3x daily for GH pulses.',
    items: [
      { compound: 'Ipamorelin', dose: '', studiedFreq: '3x daily' },
      { compound: 'CJC-1295 no DAC', dose: '', studiedFreq: '3x daily' },
    ],
  },
  {
    id: 'recomp',
    name: 'Recomp',
    category: 'Body composition',
    studiedWeeks: 8,
    desc: 'A commonly discussed mild SARM/peptide recomposition layout.',
    items: [
      { compound: 'Ostarine (MK-2866)', dose: '', studiedFreq: 'Daily' },
      { compound: 'MK-677', dose: '', studiedFreq: 'Daily' },
    ],
  },
];
