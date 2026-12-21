// Launch splash — animated brand mark shown over the app on cold start,
// fading out once the root layout is ready. Pure on-device animation.
import React, { useEffect, useState } from 'react';
import { MOTION } from '../lib/motion';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { DosrLogo, DosrWordmark, MARK_NEUTRAL } from './Brand';
import { ACCENTS, DARK_PALETTE, DEFAULT_ACCENT, pickableAccent, type AccentKey } from '../lib/theme';
import { usePersistentState } from '../lib/storage';
import { currentAppVersion } from '../lib/appRelease';

/** The mark's size, in pt; app.json's expo-splash-screen imageWidth must match it (D14). */
const MARK = 88;
/** Quick opens (C222): the mark shows only while the app is really still loading, and fades away at this point
 *  (the plain background then still covers until the start gate has routed, so no empty Home flashes). */
export const QUICK_OPEN_MAX_MS = 800;

/** onDone: the animation part is over (the layout still waits for the start gate, at most SPLASH_MAX_MS). */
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
  // C222: the full animation plays on the first launch and on the first launch after an app update (the
  // version this phone last opened with is stored). Every other open is quick: no animation, the mark only
  // while the app really loads, at most QUICK_OPEN_MAX_MS. If the stored version still can't be read by
  // then, the open counts as quick (no wait added) and the version isn't written, so the full one comes next.
  const version = currentAppVersion() ?? 'unknown';
  const [openedVersion, setOpenedVersion, openedHydrated] = usePersistentState<string | null>('openedVersion', null);
  const [full, setFull] = useState<boolean | null>(null);
  const [capped, setCapped] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setCapped(true), QUICK_OPEN_MAX_MS);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (full !== null) return;
    if (openedHydrated) setFull(openedVersion !== version);
    else if (capped) setFull(false);
  }, [full, openedHydrated, openedVersion, version, capped]);
  useEffect(() => {
    if (full) setOpenedVersion(version);
  }, [full, version, setOpenedVersion]);
  // Handoff (D14, C219): the native splash picture is this same mark, all grey, at the same 88 pt in the
  // same spot (app.json imageWidth 88, same background). So the grey mark is on screen from the first frame,
  // then the blade and dot light up in the accent with a small pulse, and the wordmark fades in below.
  const lit = useSharedValue(0);
  const scale = useSharedValue(1);

  // Quick open: the animation part is done at once, so the cover lifts as soon as the start gate routes.
  useEffect(() => {
    if (full === false) onDone();
  }, [full, onDone]);
  // Quick open: the mark just lights up (no pulse, no wordmark) while it is on screen, and fades away at
  // the cap, leaving the plain background if the app is still starting.
  const shown = useSharedValue(1);
  useEffect(() => {
    if (full === false && ready) lit.value = withTiming(1, { duration: 200 });
  }, [full, ready, lit]);
  useEffect(() => {
    if (full === false && capped) shown.value = withTiming(0, { duration: 200 });
  }, [full, capped, shown]);

  useEffect(() => {
    // Full open only. Starts once the accent has loaded, so the mark gets its full 850 ms in the right colour.
    if (!ready || !full) return;
    lit.value = withTiming(1, { duration: 420 });
    scale.value = withSequence(
      withTiming(1.08, { duration: 420, easing: Easing.out(Easing.cubic) }),
      withTiming(1, { duration: 260, easing: Easing.inOut(Easing.ease) }),
    );
    // Leave right after the mark settles. It used to hold to 1.8 s on
    // every cold open; Apple says launch screens are not for branding (research 08 P1).
    const timer = setTimeout(onDone, 850);
    return () => clearTimeout(timer);
  }, [ready, full, onDone, lit, scale]);

  const markStyle = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ scale: scale.value }] }));
  const litStyle = useAnimatedStyle(() => ({ opacity: lit.value }));
  const greyStyle = useAnimatedStyle(() => ({ opacity: 1 - lit.value }));

  return (
    <Animated.View style={styles.root} exiting={FadeOut.duration(MOTION.duration.base)}>
      <Animated.View style={markStyle}>
        {/* The grey mark hands over to the lit one (crossfade, so no grey edge shows round the lit blade). */}
        <Animated.View style={greyStyle}>
          <DosrLogo size={MARK} accent={MARK_NEUTRAL} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, litStyle]}>
          {ready && <DosrLogo size={MARK} accent={accent} />}
        </Animated.View>
      </Animated.View>
      {/* Below the mark, out of the layout, so the mark sits dead centre like the native picture. */}
      <Animated.View style={[styles.word, litStyle]}>
        {ready && full && <DosrWordmark size={22} accent={accent} />}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: DARK_PALETTE.bg, alignItems: 'center', justifyContent: 'center', zIndex: 999 },
  // Mark centre + half the mark + 14 pt gap.
  word: { position: 'absolute', top: '50%', marginTop: MARK / 2 + 14 /* own geometry */ },
});
