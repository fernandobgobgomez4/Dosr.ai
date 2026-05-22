// Sample community creators — seed data for the Social → Discover / Messages
// tabs and the creator profile sheet. The web build shipped this empty
// (SAMPLE_CREATORS = []) pending a friend backend; these personas make the
// social system usable end-to-end. `featured` ids reference COMMUNITY_TEMPLATES.

export type Creator = {
  id: string;
  name: string;
  initials: string;
  color: string;
  handle: string;
  bio: string;
  followers: number; // raw count — displayed as followers/1000 "k"
  protocols: number;
  featured: string[]; // COMMUNITY_TEMPLATES ids
};

export const SAMPLE_CREATORS: Creator[] = [
  {
    id: 'mara-voss',
    name: 'Dr. Mara Voss',
    initials: 'MV',
    color: '#a78bfa',
    handle: '@maravoss',
    bio: 'Endocrinologist. Demystifying hormone optimization and TRT — evidence first, hype never.',
    followers: 48200,
    protocols: 14,
    featured: ['trt-base', 'gh-pulse', 'longevity'],
  },
  {
    id: 'caleb-hart',
    name: 'Caleb Hart',
    initials: 'CH',
    color: '#22d3ee',
    handle: '@calebhart',
    bio: 'Soft-tissue recovery nerd. Back from two surgeries — sharing what actually moved the needle.',
    followers: 31400,
    protocols: 9,
    featured: ['recovery', 'wolverine'],
  },
  {
    id: 'nova-quinn',
    name: 'Nova Quinn',
    initials: 'NQ',
    color: '#fb7185',
    handle: '@novaquinn',
    bio: 'GLP-1 coach. Down 60 lbs and keeping it off. Titration schedules, side-effect playbooks.',
    followers: 67800,
    protocols: 11,
    featured: ['glp1-cut', 'longevity'],
  },
  {
    id: 'jin-park',
    name: 'Jin Park',
    initials: 'JP',
    color: '#fbbf24',
    handle: '@jinpark',
    bio: 'Nootropics + sleep architecture. Chasing clean focus without the crash.',
    followers: 22900,
    protocols: 7,
    featured: ['brain', 'sleep'],
  },
  {
    id: 'sera-lindqvist',
    name: 'Sera Lindqvist',
    initials: 'SL',
    color: '#34d399',
    handle: '@seralindqvist',
    bio: 'Aesthetics-focused. Skin, hair, collagen — the long game on looking like yourself, longer.',
    followers: 39100,
    protocols: 12,
    featured: ['skin-hair', 'glow', 'klow'],
  },
  {
    id: 'marcus-reyes',
    name: 'Marcus Reyes',
    initials: 'MR',
    color: '#60a5fa',
    handle: '@marcusreyes',
    bio: 'Performance coach. GH optimization and strength — pulsatile, patient, sustainable.',
    followers: 54300,
    protocols: 16,
    featured: ['gh-pulse', 'trt-base'],
  },
  {
    id: 'tess-okafor',
    name: 'Tess Okafor',
    initials: 'TO',
    color: '#f472b6',
    handle: '@tessokafor',
    bio: 'Longevity researcher. Healthspan over lifespan — small daily inputs, compounded.',
    followers: 28600,
    protocols: 8,
    featured: ['longevity', 'sleep', 'brain'],
  },
];
