// Learn — the lesson schema. Lessons are DATA (content/learn/lessons/*.json,
// and later the Supabase `lessons` table); the player in components/learn only
// knows these shapes. A new lesson needs no code, build or OTA as long as it
// fits them. Pure types, no React.
//
// Text fields may mark a glossary term as [[term]] (see content/learn/terms.json);
// the player draws it as a tappable underline until the user has learned it.
//
// SCOPE RULE (same as lib/learnGuides.ts): no dosing, no amounts, no protocols,
// no bloodwork interpretation. A path stays `held` until every line has been
// reviewed (bloodwork still is; Compound literacy opened 12-02, Fernando's call).

export type Evidence = 'Strong' | 'Mixed' | 'Early';

/** `panda`: an optional line the panda says under the card (calm, not jokey). */
export type TextCard = { type: 'text'; title?: string; body: string; panda?: string };

/** One band of a slider: applies while the value is <= upTo. */
export type SliderZone = { upTo: number; label: string; title: string; body: string };
export type SliderCard = {
  type: 'slider';
  title: string;
  min: number;
  max: number;
  step?: number;
  start: number;
  unit: string;
  zones: SliderZone[];
};

export type ScaleOption = { label: string; title: string; body: string; sweet?: boolean };
export type ScaleCard = {
  type: 'scale';
  title: string;
  intro?: string;
  hint?: string;
  options: ScaleOption[];
};

// Reserved for the 3D figure (decision 05: it ships once the figures exist).
// The player skips a card type it doesn't know, so lessons can carry it early.
export type FigureCard = { type: 'figure'; title: string; highlight: string[] };

export type LessonCard = TextCard | SliderCard | ScaleCard | FigureCard;

/** The lesson's last step: a real button. Only `open` exists so far. */
export type LessonAction = { kind: 'open'; label: string; route: string; done: string };

// Conditions over the user's own data. `trigger` decides when a lesson "finds
// you"; `doneWhen` lets a lesson count as done when the user already did the
// thing on their own, without pressing its button.
export type Condition =
  | { kind: 'sessions'; atLeast: number }
  | { kind: 'pr'; withinDays: number }
  | { kind: 'noPr'; weeks: number };
export type Trigger = Condition & { why: string };

/** The four homes, one per Hand card (lab LYKKjTaKaaqDZcWgHntrL6, his picks 12-05). */
export type Family = 'dose' | 'lift' | 'food' | 'water';

export type Lesson = {
  id: string;
  path: string;
  /** Its home. Missing on an older remote row: lib/learn/families.ts falls back to the bundled copy, then the path. */
  family?: Family;
  order: number;
  title: string;
  summary: string;
  minutes: number;
  evidence: Evidence;
  cards: LessonCard[];
  action?: LessonAction;
  trigger?: Trigger;
  doneWhen?: Condition;
  source: string;
};

export type LearnPath = {
  id: string;
  title: string;
  icon: string;
  blurb: string;
  /** Set when the path isn't open yet: shown dashed, with this line. */
  held?: string;
  /** The home its lessons live in unless a lesson says otherwise. */
  family: Family;
};

/** A home (content/learn/families.json): its Hand rank, and the guided path it opens on. */
export type LearnFamily = {
  id: Family;
  rank: 'A' | 'K' | 'Q' | 'J';
  title: string;
  blurb: string;
  /** Lesson ids in teaching order. Every other lesson in the home sits on its shelf. */
  guided: string[];
};

/** A glossary term (E12: one list for the whole app). `source` names where the meaning comes from when no lesson
 *  backs it: a FACT_SOURCE key (ODS, DGA, FDA) or the reference itself. Sourced definitions only. */
export type Term = { meaning: string; lesson?: string; source?: string };
