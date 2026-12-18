// Screen arrival (E5, "Fill", Fernando's pick C135; lab Fmg8ME37dAKRC2sX1xNWng).
//
// Screens used to POP: tabs and every /more tool run animation 'none' since 11-08
// (the SDK 54 / RN 0.81 react-native-screens freeze, expo/expo #39587), and the JS
// slide that replaced it started the screen at 50% opacity, so the screen
// underneath showed through. This moves the motion onto our own layer instead:
// the native stack stays on 'none', the screen's own opaque background is there
// from frame 1, and only its CONTENT fades + rises in on top of it. Nothing
// underneath can show through, because nothing underneath is ever uncovered.
//
//   tab change   content 0 → 1 over 180 ms, rising 10 → 0 on MOTION.spring.snappy
//   push (More)  content 0 → 1 over 220 ms, rising 16 → 0 on MOTION.spring.snappy
//   back (More)  content 0 → 1 over 180 ms, sliding in from 12 pt left (snappy)
//   Reduce Motion: no movement. The fade follows Reanimated's system rule (instant).
//
// A screen is reset to its start pose only when it is LEFT inside its own
// navigator (a tab switch, a push in More): then it is hidden or covered, so the
// reset is never seen. When its whole group is covered instead (a Learn lesson
// sliding natively over the tabs), it may still be on screen, so it is left
// alone and does not replay when that cover goes.
import React, { useEffect, useRef } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { MOTION } from '../lib/motion';

type Nav = {
  isFocused: () => boolean;
  getState: () => { index: number; routes: { key: string }[] } | undefined;
  getParent: () => { isFocused: () => boolean; getState: () => { index: number; routes: { name: string }[] } | undefined } | undefined;
  addListener: (type: 'focus' | 'blur', cb: () => void) => () => void;
};

type Kind = 'tab' | 'stack';

const A = MOTION.arrive;
const ease = Easing.out(Easing.cubic);

export function ScreenArrival({
  kind,
  navigation,
  routeKey,
  instantCovers,
  children,
}: {
  kind: Kind;
  navigation: Nav;
  routeKey: string;
  /** Parent routes that cover this whole group at once and opaquely (animation 'none'): coming back
   *  from one is an arrival too. Covers that slide natively (Learn) leave the screen visible. */
  instantCovers?: readonly string[];
  children: React.ReactNode;
}) {
  const reduced = useReducedMotion();
  const rise = kind === 'tab' ? A.tabRise : A.pushRise;
  // A screen that mounts as its navigator's current screen (a push, a tab's first visit) starts in
  // its start pose. Checked against its own navigator only: on the first render of a freshly pushed
  // group (tabs → /more/x) the parent does not report focused yet, so isFocused() said "no" and the
  // screen popped in.
  const startHidden = useRef(isTop(navigation, routeKey)).current;
  const o = useSharedValue(startHidden ? 0 : 1);
  const y = useSharedValue(startHidden && !reduced ? rise : 0);
  const x = useSharedValue(0);

  useEffect(() => {
    let armed = startHidden;
    let shown = !startHidden; // JS-side: has an arrival been started since the last reset?
    const play = (back: boolean) => {
      shown = true;
      if (reduced) {
        y.value = 0;
        x.value = 0;
        o.value = withTiming(1, { duration: A.reducedMs, easing: ease });
        return;
      }
      o.value = withTiming(1, { duration: back || kind === 'tab' ? A.tabFadeMs : A.pushFadeMs, easing: ease });
      if (back) x.value = withSpring(0, MOTION.spring.snappy);
      y.value = withSpring(0, MOTION.spring.snappy);
    };
    if (armed) {
      armed = false;
      play(false);
    }
    const offBlur = navigation.addListener('blur', () => {
      const parent = navigation.getParent();
      if (parent && !parent.isFocused()) {
        // The whole group was covered. Only an instant, opaque cover hides it; anything else may still
        // show it (a native slide over it, a swipe back), so leave it as it is.
        const ps = parent.getState();
        const cover = ps?.routes[ps.index]?.name;
        if (!cover || !instantCovers?.includes(cover)) return;
        armed = true;
        shown = false;
        o.value = 0;
        if (!reduced) y.value = rise;
        return;
      }
      armed = true;
      shown = false;
      o.value = 0;
      if (reduced) return;
      if (kind === 'tab') y.value = rise;
      else x.value = -A.backSlide; // a More screen is only left by a push; it comes back by "back"
    });
    const offFocus = navigation.addListener('focus', () => {
      // The first focus event lands just after a mount's own arrival started: leave that one running.
      if (!armed && shown) return;
      armed = false;
      play(kind === 'stack');
    });
    return () => {
      offBlur();
      offFocus();
    };
    // navigation is stable per route; reduced flips rarely and only changes the next arrival
  }, [navigation, reduced, kind, rise, startHidden, instantCovers, o, x, y]);

  const style = useAnimatedStyle(() => ({
    opacity: o.value,
    transform: [{ translateX: x.value }, { translateY: y.value }],
  }));

  return <Animated.View style={[{ flex: 1 }, style]}>{children}</Animated.View>;
}

function isTop(navigation: Nav, key: string): boolean {
  const s = navigation.getState();
  return !!s && s.routes[s.index]?.key === key;
}
