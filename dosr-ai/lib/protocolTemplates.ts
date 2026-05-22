// Pre-built protocol templates surfaced in the Stacks screen. Curated set —
// distinct from `communityTemplates.ts` (which carries social metadata for the
// Social → Templates tab). Ported verbatim from App.jsx.txt:2143.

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
    desc: 'Standard testosterone replacement with HCG and AI safety net.',
    items: [
      { compound: 'Testosterone Cypionate', dose: '100mg', freq: '2x weekly' },
      { compound: 'HCG', dose: '500 IU', freq: '2x weekly' },
      { compound: 'Anastrozole', dose: '0.25mg', freq: 'As needed' },
    ],
  },
  {
    id: 'healing',
    name: 'Peptide Healing Stack',
    category: 'Recovery',
    weeks: 6,
    desc: 'BPC-157 + TB-500 protocol for tendon, ligament, and gut healing.',
    items: [
      { compound: 'BPC-157', dose: '250mcg', freq: '2x daily' },
      { compound: 'TB-500', dose: '2mg', freq: '2x weekly' },
    ],
  },
  {
    id: 'glp1-cut',
    name: 'GLP-1 Weight Loss',
    category: 'Body composition',
    weeks: 16,
    desc: 'Standard semaglutide titration for fat loss.',
    items: [
      { compound: 'Semaglutide', dose: '0.25→2.4mg', freq: 'Weekly (titrated)' },
      { compound: 'Vitamin B12', dose: '1000mcg', freq: 'Weekly' },
      { compound: 'Creatine Monohydrate', dose: '5g', freq: 'Daily' },
    ],
  },
  {
    id: 'longevity',
    name: 'Longevity Stack',
    category: 'Longevity',
    weeks: null,
    desc: 'Daily-driver longevity protocol with sleep and mitochondrial support.',
    items: [
      { compound: 'Rapamycin', dose: '6mg', freq: 'Weekly' },
      { compound: 'Metformin', dose: '500mg', freq: '2x daily' },
      { compound: 'NMN', dose: '500mg', freq: 'AM daily' },
      { compound: 'Epithalon', dose: '10mg', freq: 'Cycled (10 days)' },
    ],
  },
  {
    id: 'gh-pulse',
    name: 'GH Pulse Stack',
    category: 'Performance',
    weeks: 12,
    desc: 'Ipamorelin + CJC-1295 no DAC for clean GH pulses 3x daily.',
    items: [
      { compound: 'Ipamorelin', dose: '200mcg', freq: '3x daily' },
      { compound: 'CJC-1295 no DAC', dose: '100mcg', freq: '3x daily' },
    ],
  },
  {
    id: 'recomp',
    name: 'Recomp',
    category: 'Body composition',
    weeks: 8,
    desc: 'Mild SARM/peptide recomposition stack.',
    items: [
      { compound: 'Ostarine (MK-2866)', dose: '15mg', freq: 'Daily' },
      { compound: 'MK-677', dose: '10mg', freq: 'Daily' },
      { compound: 'Cardarine (GW-501516)', dose: '10mg', freq: 'Daily' },
    ],
  },
];
