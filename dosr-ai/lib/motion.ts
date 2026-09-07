// Motion language — ONE set of timing + spring tokens so every animation in the
// app feels like the same crisp system instead of a dozen slightly-different
// hand-tuned values. Tuned "a bit more than subtle, premium": fast, snappy,
// minimal overshoot. Import these everywhere instead of inlining magic numbers.
//
// Easing functions live in react-native-reanimated (Easing.*) and can't be
// pre-bundled here without importing reanimated into a data module, so use
// Easing.out(Easing.cubic) at call sites with these DURATIONS.

export const MOTION = {
  // Tween durations (ms).
  duration: {
    fast: 160, // press states, quick fades
    nav: 230, // screen-viewport slides (tab switches) — short enough that rapid taps rarely interrupt mid-flight
    base: 320, // standard transitions, entrances
    slow: 520, // deliberate reveals
    count: 600, // number count-ups
  },
  // Springs.
  spring: {
    // General press / settle — snappy, almost no overshoot.
    snappy: { damping: 18, stiffness: 380, mass: 0.6 },
    // Celebratory pop — a little overshoot for "pop" moments (select, react).
    pop: { damping: 9, stiffness: 260, mass: 0.5 },
    // Gentle settle — for soft, slow-moving elements.
    soft: { damping: 20, stiffness: 180, mass: 0.8 },
  },
  // Stagger step (ms) for entrance reveals; cap total so screens never feel slow.
  stagger: 55,
  staggerCap: 6,
} as const;
