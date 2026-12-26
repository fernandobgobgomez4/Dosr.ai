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
    nav: 230, // longer UI transitions (screen changes use MOTION.arrive since E5)
    base: 320, // standard transitions, entrances
    slow: 520, // deliberate reveals
    count: 600, // number count-ups
    page: 380, // one page sliding to the next inside a flow (Pro welcome)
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
  // Character springs (Fernando 11-18, "one spring for the whole app"): every everyday UI motion
  // uses the three above. These are the moments with a personality of their own, in designs he
  // picked in a lab (onboarding v5, the habit dial + flame 11-07, The Hand 11-09, Gym Mode's
  // loaders, the panda). They keep the exact values they shipped with, named here so nothing
  // inlines a new one. Adding to this list is a design decision, not a shortcut.
  character: {
    stamp: { damping: 7, stiffness: 220 }, // onboarding DAY 1 stamp slam
    hop: { damping: 8 }, // onboarding coach hop; habit flame settle
    // onboarding panda peek. Stiffness + mass pinned to the values damping 11 was tuned on (Reanimated 3's
    // defaults): Reanimated 4 fills them as 900 / 4, which bounced the panda ~89 pt over Continue (12-07).
    peek: { damping: 11, stiffness: 100, mass: 1 },
    watermark: { damping: 14, stiffness: 90 }, // onboarding shutter turning a blade per step
    pillar: { damping: 9, stiffness: 160 }, // onboarding pillar art lighting up
    dialSwing: { damping: 7, stiffness: 160 }, // habit dial needle ("rev and die")
    wobble: { damping: 6 }, // habit dial + flame overshoot
    flameGrow: { damping: 7, stiffness: 120 }, // habit flame growing in
    mascot: { damping: 6, stiffness: 220, mass: 0.5 }, // mascot + streak flame bounce
    panda: { damping: 11, stiffness: 160 }, // panda settle
    handSettle: { damping: 12 }, // The Hand: a card landing after its lift
    handDeal: { damping: 9 }, // The Hand: a card dealt / flipped
    handBanner: { damping: 10, stiffness: 140 }, // The Hand: day-done banner
    handRise: { damping: 13, stiffness: 160 }, // The Hand: rising in
    // The four-quadrant Hand: a card opening to its logger. ~2% past, then settles.
    // Kuma leaning out from behind a card (12-26): a soft overshoot, and a quick grab at its edge.
    kumaLean: { damping: 13, stiffness: 130, mass: 0.9 },
    kumaGrip: { damping: 12, stiffness: 320, mass: 0.6 },
    // Kuma jumping up onto an open card, and landing in his own.
    kumaJump: { damping: 11, stiffness: 190, mass: 0.8 },
    quadOpen: { damping: 21, stiffness: 240, mass: 0.9 },
    plate: { damping: 9, stiffness: 170, mass: 0.7 }, // dumbbell loader weight swap
    pin: { damping: 11, stiffness: 260, mass: 0.6 }, // machine stack pin lift
    wheelPop: { damping: 12, stiffness: 260, mass: 0.5 }, // shutter More wheel: items popping out (lab 10-28)
    wheelOpen: { damping: 16, stiffness: 340, mass: 0.6 }, // shutter More wheel opening
    wheelClose: { damping: 22, stiffness: 300, mass: 0.55 }, // shutter More wheel closing
    sheetSnap: { damping: 20, stiffness: 240 }, // a sheet springing back after a short drag (SheetDrag)
    // Water "pour and settle" (lab G6E2evRHENbqe6hJxn4nLL M2, his pick 12-03). A tween, not a spring:
    // the level pours for ms + msPerOz × the drink (cup 404, bottle 692), leading with the J card's
    // wave, then sloshes once on handSettle. Undo drains over duration.base.
    pour: { ms: 260, msPerOz: 18 },
  },
  // Screen arrival (E5 "Fill", his pick C135, lab Fmg8ME37dAKRC2sX1xNWng): a screen's content fades
  // and rises in on our own layer while the native stack stays on 'none' (components/ScreenArrival).
  // Movement rides spring.snappy; these are the distances and the fade lengths.
  arrive: {
    tabRise: 10, // pt the content rises on a tab change
    pushRise: 16, // pt it rises on a push into a /more tool
    backSlide: 12, // pt it slides in from the left on "back"
    tabFadeMs: 180,
    pushFadeMs: 220,
    reducedMs: 150, // Reduce Motion: fade only (Reanimated's system rule makes it instant)
    fillMs: 460, // the flood filling the screen out from a point (lib/flood), out-cubic
    drainMs: 320, // and draining back into one, in-cubic
    // A sheet rising (kit Sheet, LiteSheet): ~2% settle, then its top edge's liquid surface calms.
    sheet: { damping: 24, stiffness: 260, mass: 0.9 },
    surfaceMs: 760,
    surfaceAmp: 10, // pt the surface sloshes above the sheet's edge at its start
    /** Library: a row grows into its compound page, and back shrinks it into the row. */
    morphMs: 420,
    morphOutMs: 300,
  },
  // Stagger step (ms) for entrance reveals; cap total so screens never feel slow.
  stagger: 55,
  staggerCap: 6,
} as const;
