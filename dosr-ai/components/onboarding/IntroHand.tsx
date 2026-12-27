// components/onboarding/IntroHand.tsx: the welcome screen's four cards (his pick A, 12-27). Home's own Hand,
// two by two with Kuma beside it, or one row where that doesn't fit. The cards turn over one by one, once;
// after that they're for playing with: a tap turns a card, and nothing is logged. Nothing waits for them.
import React, { useEffect, useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context';
import { TodayHand, type HandKey, type HandPart } from '../home/TodayHand';
import { kumaRoom } from '../home/KumaLean';
import { useSplashGone } from '../../lib/splashGone';
import { SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useCalmMotion } from '../../lib/useCalmMotion';

const CARDS: [HandKey, string][] = [['dose', 'Dose'], ['lift', 'Lift'], ['food', 'Eat'], ['water', 'Drink']];
type Up = Record<HandKey, boolean>;
const all = (v: boolean): Up => ({ dose: v, lift: v, food: v, water: v });

/** The first card turns this long after the splash is gone, then one after another. */
const FIRST_MS = 600;
const NEXT_MS = 420;
/** Kuma cheers as the last card lands, for this long. */
const LAND_MS = 450;
const CHEER_MS = 2600;

// The turning has started once this run: back from the first question, the cards are simply there.
let seen = false;

/** The 2x2's own sizes (TodayHand `grid`): a card, and the gap between two. */
const CARD_W = 132;
const CARD_H = 198;
/** "Dose. Lift. Eat. Drink." on one line, at the normal text size (the longer of the two lines). */
const TITLE_W = 272;

/** Do the two rows of cards fit under the words with the buttons in place, with room for Kuma beside them?
 *  Worked out before the first frame, so nothing moves once it's drawn. The numbers are the intro's own
 *  (app/onboarding.tsx `head`, `body`, `foot`, `title`, `sub`). */
export function useIntroGrid(): boolean {
  const { fontScale } = useWindowDimensions();
  const { width, height } = useSafeAreaFrame();
  const insets = useSafeAreaInsets();
  const f = Math.min(Math.max(fontScale, 1), TEXT_SCALE_CAP);
  const lines = TITLE_W * f > width - 2 * SPACE.xl ? 2 : 1;
  const words = SPACE.md + 2 * SPACE.sm + 34 * f * lines + 22 * f * lines + SPACE.xl;
  const cards = SPACE.lg + 2 * CARD_H + SPACE.lg + 2 * SPACE.sm;
  const foot = 2 * SPACE.sm + 54 + 44 + (lines > 1 ? 20 : 0);
  return kumaRoom(width, CARD_W, SPACE.lg) && height - insets.top - insets.bottom - 56 - foot >= words + cards;
}

export function IntroHand({ grid }: { grid: boolean }) {
  const calm = useCalmMotion();
  const gone = useSplashGone();
  const [up, setUp] = useState<Up>(() => all(seen || calm));
  const touched = useRef(new Set<HandKey>());

  useEffect(() => {
    // Low Power Mode is read a moment late: the cards are finished under the splash, not turned all at once in view.
    if (calm) {
      seen = true;
      setUp(all(true));
      return;
    }
    if (!gone || seen) return;
    const t = CARDS.map(([k], i) => setTimeout(() => {
      seen = true;
      if (!touched.current.has(k)) setUp((u) => ({ ...u, [k]: true })); // one they turned themselves stays as they left it
    }, FIRST_MS + i * NEXT_MS));
    return () => t.forEach(clearTimeout);
  }, [gone, calm]);

  // Kuma cheers when the hand is full, and when you tap him.
  const [cheer, setCheer] = useState({ on: false, n: 0 });
  const full = CARDS.every(([k]) => up[k]);
  const wasFull = useRef(full);
  useEffect(() => {
    const landed = full && !wasFull.current;
    wasFull.current = full;
    if (!landed || calm) return;
    const t = setTimeout(() => setCheer((c) => ({ on: true, n: c.n + 1 })), LAND_MS);
    return () => clearTimeout(t);
  }, [full, calm]);
  useEffect(() => {
    if (!cheer.on) return;
    const t = setTimeout(() => setCheer((c) => ({ ...c, on: false })), CHEER_MS);
    return () => clearTimeout(t);
  }, [cheer]);

  const turn = (k: HandKey) => {
    touched.current.add(k);
    setUp((u) => ({ ...u, [k]: !u[k] }));
  };
  const parts: HandPart[] = CARDS.map(([key, label]) => ({
    key, label, n: up[key] ? 1 : 0, goal: 1, done: up[key], pips: 1, filled: up[key] ? 1 : 0,
    face: ' ', // no count on it: these aren't anyone's numbers
    onTap: () => turn(key), onHold: () => turn(key),
  }));
  return (
    // One picture to a screen reader: read once, between the words and the button, with nothing inside to step through.
    <View accessible accessibilityRole="image" accessibilityLabel="Four cards: Dose, Lift, Eat, Drink">
      <View importantForAccessibility="no-hide-descendants">
        <TodayHand
          parts={parts}
          day={0}
          intro
          play
          silent
          grid={grid}
          kuma={grid && gone ? { key: 'lift', happy: cheer.on && !calm, happyN: cheer.n, gift: false, onPress: () => setCheer((c) => ({ on: true, n: c.n + 1 })) } : null}
        />
      </View>
    </View>
  );
}
