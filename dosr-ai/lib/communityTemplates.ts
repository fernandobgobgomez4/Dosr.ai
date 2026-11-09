// Community protocol templates — the seed data behind the Social → Templates
// tab. Ported verbatim from the web build (App.jsx.txt:6122). Pure data.

export type TemplateItem = { compound: string; dose: string; freq: string };

export type CommunityTemplate = {
  id: string;
  name: string;
  cat: string;
  adopters: number;
  items: TemplateItem[];
  desc: string;
  likes?: number;
  mine?: boolean;
};

export const COMMUNITY_TEMPLATES: CommunityTemplate[] = [
  {
    id: 'trt-base',
    name: 'TRT Base',
    cat: 'Hormone replacement',
    adopters: 12847,
    items: [
      { compound: 'Testosterone Cypionate', dose: '', freq: '2x weekly' },
      { compound: 'Anastrozole', dose: '', freq: 'As needed' },
      { compound: 'HCG', dose: '', freq: '2x weekly' },
    ],
    desc: 'Standard TRT framework with E2 control and fertility preservation.',
  },
  {
    id: 'glp1-cut',
    name: 'GLP-1 Weight Loss',
    cat: 'Body composition',
    adopters: 9421,
    items: [
      { compound: 'Semaglutide', dose: '', freq: 'Weekly' },
      { compound: 'Vitamin B12', dose: '', freq: 'Weekly' },
    ],
    desc: 'Standard semaglutide titration schedule with B12 support.',
  },
  {
    id: 'recovery',
    name: 'Recovery Stack',
    cat: 'Recovery',
    adopters: 8132,
    items: [
      { compound: 'BPC-157', dose: '', freq: '2x daily' },
      { compound: 'TB-500', dose: '', freq: '2x weekly' },
    ],
    desc: 'Foundational soft-tissue and gut healing protocol.',
  },
  {
    id: 'gh-pulse',
    name: 'GH Optimization',
    cat: 'Performance',
    adopters: 6904,
    items: [
      { compound: 'Ipamorelin', dose: '', freq: '3x daily' },
      { compound: 'CJC-1295 no DAC', dose: '', freq: '3x daily' },
    ],
    desc: 'Clean pulsatile GH release without IGF-1 spikes.',
  },
  {
    id: 'longevity',
    name: 'Longevity Basics',
    cat: 'Longevity',
    adopters: 5847,
    items: [
      { compound: 'Rapamycin', dose: '', freq: 'Weekly' },
      { compound: 'NMN', dose: '', freq: 'AM daily' },
      { compound: 'Metformin', dose: '', freq: '2x daily' },
    ],
    desc: 'Daily-driver longevity stack.',
  },
  {
    id: 'brain',
    name: 'Brain Boost',
    cat: 'Cognition',
    adopters: 4521,
    items: [
      { compound: 'Selank', dose: '', freq: '2x daily' },
      { compound: 'Semax', dose: '', freq: '2x daily' },
      { compound: 'Alpha GPC', dose: '', freq: 'AM daily' },
    ],
    desc: 'Focus, BDNF, and cognitive resilience.',
  },
  {
    id: 'sleep',
    name: 'Sleep Optimization',
    cat: 'Sleep',
    adopters: 3987,
    items: [
      { compound: 'Apigenin', dose: '', freq: 'PM' },
      { compound: 'Glycine', dose: '', freq: 'PM' },
      { compound: 'Magnesium Glycinate', dose: '', freq: 'PM' },
    ],
    desc: 'Non-hormonal sleep architecture support.',
  },
  {
    id: 'skin-hair',
    name: 'Skin & Hair',
    cat: 'Aesthetic',
    adopters: 3412,
    items: [
      { compound: 'GHK-Cu', dose: '', freq: 'Daily' },
      { compound: 'Biotin', dose: '', freq: 'Daily' },
      { compound: 'Collagen', dose: '', freq: 'Daily' },
    ],
    desc: 'Topical and systemic support for collagen and follicle health.',
  },
  {
    id: 'wolverine',
    name: 'Wolverine',
    cat: 'Recovery',
    adopters: 2841,
    items: [
      { compound: 'BPC-157', dose: '', freq: '2x daily' },
      { compound: 'TB-500', dose: '', freq: '2x weekly' },
      { compound: 'GHK-Cu', dose: '', freq: 'Daily' },
    ],
    desc: 'Aggressive recovery stack for injury rehab.',
  },
  {
    id: 'glow',
    name: 'GLOW Blend',
    cat: 'Aesthetic',
    adopters: 2105,
    items: [
      { compound: 'GHK-Cu', dose: '', freq: 'Daily' },
      { compound: 'BPC-157', dose: '', freq: 'Daily' },
      { compound: 'TB-500', dose: '', freq: '2x weekly' },
    ],
    desc: 'Multi-peptide blend for skin, hair, and connective tissue.',
  },
  {
    id: 'klow',
    name: 'KLOW Blend',
    cat: 'Aesthetic',
    adopters: 1632,
    items: [
      { compound: 'KPV', dose: '', freq: 'Daily' },
      { compound: 'GHK-Cu', dose: '', freq: 'Daily' },
      { compound: 'BPC-157', dose: '', freq: 'Daily' },
      { compound: 'TB-500', dose: '', freq: '2x weekly' },
    ],
    desc: 'Anti-inflammatory variant of GLOW with KPV.',
  },
];
