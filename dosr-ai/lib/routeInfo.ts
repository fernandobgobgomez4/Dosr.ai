// Into the muscle or under the skin? (Alex 1.0.5: adding testosterone should say IM, and
// whether either works.) Harm reduction and labels only: where it goes, never how much.
// Sources: FDA labels (Xyosted, Depo-Testosterone, Delatestryl, Aveed, Pregnyl, Novarel,
// Ovidrel, Humatrope); MedlinePlus subcutaneous / intramuscular injection pages.
import { LIBRARY } from './compounds';

export type RouteKind = 'IM' | 'SubQ' | 'either';
export type RouteInfo = {
  kind: RouteKind;
  /** Short chip text. */
  chip: string;
  /** One line about this compound. */
  line: string;
  /** Lessons to open: under the skin, into the muscle, or both. */
  lessons: ('how-to-pin' | 'how-to-pin-im')[];
};

/** Compounds where the label (or an approved product) allows both, or where a route has a rule of its own. */
const SPECIAL: { test: RegExp; info: Omit<RouteInfo, 'chip' | 'lessons'> }[] = [
  {
    test: /testosterone undecanoate|aveed|nebido/i,
    info: { kind: 'IM', line: 'Deep into the glute muscle only, given in a clinic: its label warns oil can reach the lungs, so you are watched for 30 minutes after.' },
  },
  {
    test: /testosterone enanthate/i,
    info: { kind: 'either', line: 'Into the muscle on most labels. An under-the-skin version (Xyosted) is FDA-approved too.' },
  },
  {
    test: /testosterone cypionate/i,
    info: { kind: 'either', line: 'Into the muscle on its label. Under the skin is also used and studied, with steady levels for many people. Ask whoever prescribes it.' },
  },
  {
    test: /\bhcg\b|pregnyl|novarel|ovidrel/i,
    info: { kind: 'either', line: 'Both are on labels: Pregnyl and Novarel go into the muscle, Ovidrel under the skin.' },
  },
  {
    test: /\bhgh\b|somatropin/i,
    info: { kind: 'either', line: 'Under the skin is standard. Some brands’ labels also allow the muscle.' },
  },
  {
    test: /insulin/i,
    info: { kind: 'SubQ', line: 'Under the skin. Into the muscle it acts faster and can drop blood sugar suddenly.' },
  },
];

const DEFAULT_LINE: Record<'IM' | 'SubQ', string> = {
  IM: 'Into the muscle. It’s an oil, and the muscle is what takes the volume.',
  SubQ: 'Under the skin, into the fat. A short, thin needle.',
};

/** The difference, in four lines. */
export const ROUTE_DIFF: { title: string; skin: string; muscle: string }[] = [
  { title: 'Where', skin: 'The fat just under the skin: belly, thigh, back of the arm', muscle: 'Past the fat, into a muscle: outer thigh, side of the hip, shoulder' },
  { title: 'Needle', skin: 'Short and thin (insulin-style)', muscle: 'Longer, to reach the muscle' },
  { title: 'Amount', skin: 'Small volumes, about 1 mL or less', muscle: 'Takes more volume, and thick oils' },
  { title: 'After', skin: 'Little soreness; rotate spots so lumps don’t form', muscle: 'Sore for a day or two is common' },
];

const LESSONS: Record<RouteKind, RouteInfo['lessons']> = { SubQ: ['how-to-pin'], IM: ['how-to-pin-im'], either: ['how-to-pin-im', 'how-to-pin'] };
const CHIP: Record<RouteKind, string> = { SubQ: 'Under the skin', IM: 'Into the muscle', either: 'Muscle or skin' };

/** Route info for an injected compound; null for oral, nasal, topical and the like. */
export function routeInfo(name: string, custom: { name: string; route?: string }[] = []): RouteInfo | null {
  const special = SPECIAL.find((s) => s.test.test(name));
  const lib = [...(LIBRARY as { name: string; route?: string }[]), ...custom].find((c) => c.name.toLowerCase().trim() === name.toLowerCase().trim());
  const route = lib?.route;
  if (!special && route !== 'IM' && route !== 'SubQ') return null;
  const base = special?.info ?? { kind: route as 'IM' | 'SubQ', line: DEFAULT_LINE[route as 'IM' | 'SubQ'] };
  return { ...base, chip: CHIP[base.kind], lessons: LESSONS[base.kind] };
}
