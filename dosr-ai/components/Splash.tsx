// Launch splash — animated brand mark shown over the app on cold start,
// fading out once the root layout is ready. Pure on-device animation.
import React, { useEffect, useState } from 'react';
import { MOTION } from '../lib/motion';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { DosrLogo, DosrWordmark } from './Brand';
import { ACCENTS, DARK_PALETTE, DEFAULT_ACCENT, pickableAccent, type AccentKey } from '../lib/theme';
import { usePersistentState } from '../lib/storage';

export function Splash({ onDone }: { onDone: () => void }) {
  // The mark wears the user's accent (D13): it opens over the root, outside ThemeProvider, so it reads the same
  // stored 'accent' key itself (read only) and shows the mark once that key has loaded, never green first.
  const [accentKey, , accentHydrated] = usePersistentState<AccentKey>('accent', DEFAULT_ACCENT);
  const accent = (ACCENTS[pickableAccent(accentKey)] ?? ACCENTS[DEFAULT_ACCENT]).base;
  // A read that never settles can't hold the splash up: after 300 ms the mark goes on with what it has.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 300);
    return () => clearTimeout(t);
  }, []);
  const ready = accentHydrated || waited;
  const scale = useSharedValue(0.6);
  const opacity = useSharedValue(0);

  useEffect(() => {
    // Starts once the accent has loaded, so the mark gets its full 850 ms in the right colour.
    if (!ready) return;
    opacity.value = withTiming(1, { duration: 420 });
    scale.value = withSequence(
      withTiming(1.08, { duration: 520, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 260, easing: Easing.inOut(Easing.ease) }),
    );
    // Leave right after the mark settles (780 ms). It used to hold to 1.8 s on
    // every cold open; Apple says launch screens are not for branding (research 08 P1).
    const timer = setTimeout(onDone, 850);
    return () => clearTimeout(timer);
  }, [ready, onDone, opacity, scale]);

  const markStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={styles.root} exiting={FadeOut.duration(MOTION.duration.base)}>
      <Animated.View style={[styles.center, markStyle]}>
        {ready && (
          <>
            <DosrLogo size={88} accent={accent} />
            <View style={{ height: 14 }} />
            <DosrWordmark size={22} accent={accent} />
          </>
        )}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: DARK_PALETTE.bg, alignItems: 'center', justifyContent: 'center', zIndex: 999 },
  center: { alignItems: 'center' },
});
