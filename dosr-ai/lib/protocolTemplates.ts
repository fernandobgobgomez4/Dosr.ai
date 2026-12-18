// Pre-built protocol templates surfaced in the Stacks screen. Curated set —
// distinct from `communityTemplates.ts` (which carries social metadata for the
// Social → Templates tab). Ported from App.jsx.txt:2143.
//
// No amounts, ever (11-08, Fernando): a template is compounds + schedule only.
// The user enters their own dose after adopting it. Never put a dose back in
// here, it is the "no prescription-drug doses anywhere" rule.

export type ProtocolTemplateItem = { compound: string; dose: string; freq: string };

export type ProtocolTemplate = {
  id: string;
  name: string;
  category: string;
  weeks: number | null; // null = ongoing
  desc: string;
  items: ProtocolTemplateItem[];
};

export const PROTOCOL_TEMPLATES: ProtocolTemplate[] = [
  {
    id: 'trt-base',
    name: 'TRT Base',
    category: 'Hormone replacement',
    weeks: null,
    desc: 'A commonly discussed TRT layout: testosterone with HCG, and an AI kept on standby.',
    items: [
      { compound: 'Testosterone Cypionate', dose: '', freq: '2x weekly' },
      { compound: 'HCG', dose: '', freq: '2x weekly' },
      { compound: 'Anastrozole', dose: '', freq: 'As needed' },
    ],
  },
  {
    id: 'healing',
    name: 'Peptide Healing Stack',
    category: 'Recovery',
    weeks: 6,
    desc: 'BPC-157 + TB-500, as commonly discussed for tendon, ligament and gut recovery.',
    items: [
      { compound: 'BPC-157', dose: '', freq: '2x daily' },
      { compound: 'TB-500', dose: '', freq: '2x weekly' },
    ],
  },
  {
    id: 'glp1-cut',
    name: 'GLP-1 Weight Loss',
    category: 'Body composition',
    weeks: 16,
    desc: 'Semaglutide on a titrated schedule, as in the STEP trials.',
    items: [
      { compound: 'Semaglutide', dose: '', freq: 'Weekly (titrated)' },
      { compound: 'Vitamin B12', dose: '', freq: 'Weekly' },
      { compound: 'Creatine Monohydrate', dose: '', freq: 'Daily' },
    ],
  },
  {
    id: 'longevity',
    name: 'Longevity Stack',
    category: 'Longevity',
    weeks: null,
    desc: 'A commonly discussed longevity layout with sleep and mitochondrial support.',
    items: [
      { compound: 'Rapamycin', dose: '', freq: 'Weekly' },
      { compound: 'Metformin', dose: '', freq: '2x daily' },
      { compound: 'NMN', dose: '', freq: 'AM daily' },
      { compound: 'Epithalon', dose: '', freq: 'Cycled (10 days)' },
    ],
  },
  {
    id: 'gh-pulse',
    name: 'GH Pulse Stack',
    category: 'Performance',
    weeks: 12,
    desc: 'Ipamorelin + CJC-1295 no DAC, commonly described 3x daily for GH pulses.',
    items: [
      { compound: 'Ipamorelin', dose: '', freq: '3x daily' },
      { compound: 'CJC-1295 no DAC', dose: '', freq: '3x daily' },
    ],
  },
  {
    id: 'recomp',
    name: 'Recomp',
    category: 'Body composition',
    weeks: 8,
    desc: 'A commonly discussed mild SARM/peptide recomposition layout.',
    items: [
      { compound: 'Ostarine (MK-2866)', dose: '', freq: 'Daily' },
      { compound: 'MK-677', dose: '', freq: 'Daily' },
    ],
  },
];
