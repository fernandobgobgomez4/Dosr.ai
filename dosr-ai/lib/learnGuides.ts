// Learn tab content — educational guides only. Pure data, no React.
//
// SCOPE RULE: nothing here is dosing guidance, a protocol, or a recommendation
// about what to take. These guides explain how to use the app well and how to
// think about your own records. Anything clinical defers to a licensed
// provider (see EDUCATIONAL_DISCLAIMER in lib/disclaimers.ts, which the Learn
// screen surfaces alongside this content).
//
// Rendering contract (components/LearnGuides.tsx): each `body` entry is one
// block — a line starting with "•" renders as a bullet, anything else renders
// as a paragraph.

export type LearnCategory = 'Getting Started' | 'Coach' | 'Progress' | 'Safety';

export type LearnGuide = {
  id: string;
  title: string;
  category: LearnCategory;
  summary: string;
  body: string[];
};

// Filter-strip order. Declared explicitly rather than derived from the guides
// so the strip keeps a stable, intentional order as guides are added.
export const LEARN_CATEGORIES: LearnCategory[] = [
  'Getting Started',
  'Coach',
  'Progress',
  'Safety',
];

export const LEARN_GUIDES: LearnGuide[] = [
  {
    id: 'consistency',
    category: 'Getting Started',
    title: 'Build the habit: tracking that sticks',
    summary: 'Consistency is the whole game.',
    body: [
      "The value of DOSR-AI isn't any single log — it's the pattern that emerges when you log every day. A month of honest entries shows you what's working; a scattered week tells you nothing.",
      '• Log at the same moment each day — tie it to something automatic like your morning coffee.',
      '• Use the streak as a nudge, not a judge. A missed day is data, not failure — just pick it back up.',
      '• Log the boring days too. The unremarkable entries are what make your trends trustworthy.',
    ],
  },
  {
    id: 'coach',
    category: 'Coach',
    title: 'Getting the most from your coach',
    summary: 'A knowledgeable sounding board — not a clinician.',
    body: [
      'Your coach helps you understand your own stack, training, nutrition, and recovery.',
      "• Ask specific questions — 'summarize my stack' or 'what did I log this week' beats vague prompts.",
      '• Give it context. The more you log, the more useful its answers, because it can see your real patterns.',
      '• Know its limits. The coach is educational only — not medical advice, and no replacement for a licensed clinician. For anything affecting your health, verify with a professional.',
    ],
  },
  {
    id: 'progress',
    category: 'Progress',
    title: 'Make your data mean something',
    summary: 'Numbers matter once you can see the trend.',
    body: [
      'DOSR-AI turns your daily logs into a picture over time.',
      '• Watch the direction, not the day — one data point is noise, the slope over weeks is signal.',
      "• Pair what you do with how you feel and what your results show; that's what makes data actionable.",
      "• Do a five-minute weekly look-back to catch drift early, while it's still easy to correct.",
    ],
  },
  {
    id: 'responsible',
    category: 'Safety',
    title: 'Track safely and responsibly',
    summary: 'A tracking and education tool — not medical advice.',
    body: [
      "DOSR-AI helps you keep honest records and understand your own patterns. It doesn't tell you what to take.",
      '• Work with a licensed provider. Decisions affecting your health belong with a qualified professional who knows your full picture.',
      "• Keep good records. Consistent logs turn 'I think I've been consistent' into real data you can bring to a provider.",
      '• Educational, not medical. Everything here, including the coach, is for education only — verify anything important with a clinician.',
    ],
  },
  {
    id: 'sites',
    category: 'Safety',
    title: 'Why rotating sites matters',
    summary: 'Protect your tissue over time.',
    body: [
      'If you track injection sites, rotation is about giving tissue time to recover.',
      '• Spread things out — repeatedly using one spot can irritate or damage tissue; rotating lets it rest.',
      '• Keep it clean. Clean hands, clean skin, clean technique is the simplest way to avoid problems.',
      "• Use the body map to see at a glance which areas have rested and which haven't.",
      "• If a site looks or feels off, that's a question for a clinician, not an app.",
    ],
  },
];
