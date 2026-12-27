// Kuma walks onboarding (E28; Kuma lab 7zjwped4H1unrti3LVJyN9, his call 1A: he talks on every page).
// The old one-off "Psst" peek on Your level, grown into a guide: he rises from behind Continue's top
// edge the first time a page fits him, then stays, saying that page's line (lib/kuma.ts
// onboardingLine) in a bubble; a new line re-pops the bubble. A page whose answers run under him
// (it scrolls) gets no Kuma: he never covers an answer. On Your
// plan he stands up full body (proud). Drawn inside the footer and clipped at Continue's top edge, so
// he never covers the button, with or without the keyboard.
//
// This is the whole onboarding layer: app/onboarding.tsx only places it in the footer and passes the
// line and whether the page's answers end above him (`fits`). No step's own layout changes.
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Image, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useTheme } from '../../lib/ThemeContext';
import { MOTION } from '../../lib/motion';
import { haptic } from '../../lib/haptics';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import type { KumaPeek } from '../../lib/kuma';

const ART: Record<KumaPeek, number> = {
  neutral: require('../../assets/mascot/peek-neutral.png'),
  look: require('../../assets/mascot/peek-look.png'),
  blink: require('../../assets/mascot/peek-blink.png'),
  chew: require('../../assets/mascot/peek-chew.png'),
  proud: require('../../assets/mascot/proud.png'),
};

// The peek art (300 x 285) is opaque to its last row: paws on a ledge. At rest that edge sits on
// Continue's top edge. The proud pose is full body (384², feet 7 px above the bottom).
export const KUMA_PEEK_H = 99;
const PROUD = 124;
// Headroom for the spring's overshoot, so the ears never clip on the way up.
const OVERSHOOT = 24;
const BUBBLE_LINES = 4;
/** Room to keep free under a page's last answer: the panda or the bubble's top, whichever is taller. */
export const KUMA_ROOM = Math.ceil(
  Math.max(PROUD + 4, KUMA_PEEK_H / 2 + BUBBLE_LINES * 17 * TEXT_SCALE_CAP + SPACE.sm * 2 + 2) - SPACE.sm,
);

/** The welcome's own: he's never full body there and his line is short (two lines, three at the largest text),
 *  so a 320 phone still has room for him. */
export const KUMA_ROOM_INTRO = Math.ceil(
  Math.max(KUMA_PEEK_H + OVERSHOOT, KUMA_PEEK_H / 2 + 3 * 17 * TEXT_SCALE_CAP + SPACE.sm * 2 + 2) - SPACE.sm,
);

/** `leaveAfter` (Your plan): a visit, not a stay. He says his line and ducks away after that many ms,
 *  so he never sits over the plan while it's read. Onboarding keys the visit by step, so it remounts
 *  (and rises fresh) on the way in and on the way back out. */
/** `cue` (E2): the line's identity when its text changes as they type (the name on Welcome): the bubble
 *  pops once per cue, not once per letter. Defaults to the line itself. */
export function KumaGuide({ line, pose, fits, reduced, leaveAfter, cue }: { line: string; pose: KumaPeek; fits: boolean; reduced: boolean; leaveAfter?: number; cue?: string }) {
  const popKey = cue ?? line;
  const { colors } = useTheme();
  const proud = pose === 'proud';
  const h = proud ? PROUD : KUMA_PEEK_H;
  const y = useSharedValue(h + 20);
  const say = useSharedValue(0);
  const up = useRef(false);
  // Set by a rise, read (and cleared) by the bubble effect: on a rise the bubble waits for him.
  const rising = useRef(false);
  // A new page reports "doesn't fit" for one render while it's measured; a short hold keeps him up
  // through that instead of ducking and re-rising on every page.
  const [settled, setSettled] = useState(fits);
  useEffect(() => {
    if (fits) { setSettled(true); return; }
    const t = setTimeout(() => setSettled(false), 180);
    return () => clearTimeout(t);
  }, [fits]);
  // Whether the bubble is readable now (screen readers skip it otherwise).
  const [shown, setShown] = useState(false);
  // A blink now and then while he stands there (peek poses only).
  const [blink, setBlink] = useState(false);

  useEffect(() => {
    if (!settled) {
      up.current = false;
      y.value = withTiming(h + 20, { duration: 240 });
      say.value = withTiming(0, { duration: 160 });
      setShown(false);
      return;
    }
    if (up.current) return;
    up.current = true;
    rising.current = true;
    haptic('soft');
    if (leaveAfter) {
      y.value = withDelay(350, withSequence(withSpring(0, MOTION.character.peek), withDelay(leaveAfter, withTiming(h + 20, { duration: 380 }))));
      say.value = withDelay(700, withSequence(withTiming(1, { duration: 260 }), withDelay(leaveAfter - 300, withTiming(0, { duration: 240 }))));
      setShown(true);
      const t = setTimeout(() => setShown(false), 700 + leaveAfter);
      return () => clearTimeout(t);
    }
    y.value = withDelay(350, withSpring(0, MOTION.character.peek));
  }, [settled, h, y, say, leaveAfter]);

  // Every new line (or coming back up) pops the bubble again.
  useEffect(() => {
    if (leaveAfter) return; // a visit pops its bubble once, above
    if (!settled || !popKey) {
      say.value = withTiming(0, { duration: 160 });
      setShown(false);
      return;
    }
    const delay = rising.current ? 700 : 120;
    rising.current = false;
    say.value = withSequence(withTiming(0, { duration: 90 }), withDelay(delay, withTiming(1, { duration: 260 })));
    setShown(true);
  }, [popKey, settled, say, leaveAfter]);

  // iOS has no live regions: announce each line, only once the page really fits him. A cued line
  // changes as they type (their name, E2): never announced, so VoiceOver doesn't talk over every letter;
  // the bubble's label still carries the whole line for a swipe.
  useEffect(() => {
    if (fits && line && !cue) AccessibilityInfo.announceForAccessibility(`Kuma says: ${line}`);
  }, [line, fits, cue]);

  useEffect(() => {
    if (proud || !settled) return;
    const id = setInterval(() => {
      setBlink(true);
      setTimeout(() => setBlink(false), 150);
    }, 4200);
    return () => clearInterval(id);
  }, [proud, settled]);

  const body = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const bubble = useAnimatedStyle(() => ({ opacity: say.value, transform: [{ translateY: 6 * (1 - say.value) }] }));
  if (reduced) {
    // Reduce Motion: no rising panda, the line still reads as his, above Continue. It follows the same
    // `shown` as the animated bubble (E2): off a page that doesn't fit him, gone after a visit's leaveAfter.
    return line && shown ? (
      <View pointerEvents="none" style={st.wrap}>
        <View style={[st.bubble, { bottom: SPACE.xs, right: 0, backgroundColor: colors.cardHi, borderColor: colors.borderHi }]}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={BUBBLE_LINES} style={[st.text, { color: colors.text }]}>Kuma: {line}</Text>
        </View>
      </View>
    ) : null;
  }
  return (
    <View pointerEvents="none" style={st.wrap}>
      <Animated.View
        accessible={shown}
        accessibilityElementsHidden={!shown}
        importantForAccessibility={shown ? 'yes' : 'no-hide-descendants'}
        accessibilityLabel={line ? `Kuma says: ${line}` : undefined}
        style={[st.bubble, { bottom: h / 2, backgroundColor: colors.cardHi, borderColor: colors.borderHi }, bubble]}
      >
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={BUBBLE_LINES} style={[st.text, { color: colors.text }]}>{line}</Text>
      </Animated.View>
      <View style={[st.clip, { height: h + OVERSHOOT }]}>
        <Animated.View style={[st.peek, body]}>
          <Image source={ART[!proud && blink ? 'blink' : pose]} style={{ width: proud ? PROUD : 104, height: h }} resizeMode="contain" />
        </Animated.View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, top: SPACE.sm /* the footer's top padding */, height: 0, zIndex: 2 },
  clip: { position: 'absolute', left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  peek: { position: 'absolute', right: 18, bottom: 0 },
  bubble: { position: 'absolute', right: 112, maxWidth: 180, borderWidth: 1, borderRadius: RADIUS.lg, borderBottomRightRadius: 4, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md },
  text: { fontSize: SIZE.sm, lineHeight: 17, fontFamily: fonts.regular },
});
