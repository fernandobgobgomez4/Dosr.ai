// Celebration system — escalating tiers fired from anywhere via context:
//   - inline:  a floating "+1" badge that rises off an anchor point
//   - shutter: the log confirmation — the logo builds itself (ShutterToast)
//   - ring:    the milestone confirmation — a ring fills, then the logo bursts open
//   - toast:   a plain top banner (kept for non-log messages)
//   - modal:   a full-screen card with the mascot + confetti
// Only the newest shutter/ring shows: a fresh log replaces the last one rather
// than stacking.
// Ported from the web build (App.jsx.txt:3744+). Mount <CelebrationProvider>
// once near the root; descendants call useCelebrate()(event).
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { MOTION } from '../lib/motion';
import { sprung } from '../lib/motionAnims';
import { BackHandler, Image, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import Animated, {
  Easing,
  FadeIn,
  FadeInUp,
  FadeOut,
  ZoomIn,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { ConfettiCannons } from './ConfettiCannons';
import { useTheme } from '../lib/ThemeContext';
import { Mascot } from './Mascot';
import { Sparkles } from './Sparkles';
import { SuccessCheck } from './SuccessCheck';
import { Icon, type IconName } from './Icon';
import { ShutterToast, SHUTTER_LIFETIME } from './ShutterToast';
import { useOnAccent } from './nutrition/kit';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ACCENTS, RADIUS, SIZE, SPACE, fonts } from '../lib/theme';

export type CelebrationLevel = 'inline' | 'shutter' | 'ring' | 'toast' | 'modal';

export type CelebrationEvent = {
  level: CelebrationLevel;
  title?: string;
  body?: string;
  // Icon glyph shown with the win (replaces the old emoji strings — UI chrome
  // uses the app's symbol set, not emoji).
  icon?: IconName;
  anchor?: { x: number; y: number };
  confetti?: boolean;
  dismissLabel?: string;
  duration?: number;
  /** The big milestone card (11-05): bigger panda in a pose of its own, a kicker, the number that earned it, confetti cannons. */
  big?: boolean;
  art?: MomentArt;
  kicker?: string;
  stat?: string;
};

export type MomentArt = 'jump' | 'flex' | 'eat' | 'belly-pat';
const MOMENT_ART: Record<MomentArt, number> = {
  jump: require('../assets/mascot/jump.png'),
  flex: require('../assets/mascot/flex.png'),
  eat: require('../assets/mascot/eat.png'),
  'belly-pat': require('../assets/mascot/belly-pat.png'),
};

type QueuedEvent = CelebrationEvent & { id: string; lifetime: number };

const CELEBRATION_LIFETIME: Record<CelebrationLevel, number> = {
  inline: 1200,
  shutter: SHUTTER_LIFETIME.shutter,
  ring: SHUTTER_LIFETIME.ring,
  toast: 3000,
  modal: 4500,
};

// ─── HOOK ────────────────────────────────────────────────────────────────────
function useCelebrationQueue() {
  const [queue, setQueue] = useState<QueuedEvent[]>([]);

  const celebrate = useCallback((event: CelebrationEvent) => {
    const id = `cel_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const lifetime = event.duration || CELEBRATION_LIFETIME[event.level] || 2000;
    setQueue((prev) => [...prev, { ...event, id, lifetime }]);
    // A modal card waits for its button (C9 #21): it used to vanish after 4.5 s while showing
    // "Onward", so a slow reader lost it mid-sentence. Everything else times out as before.
    if (event.level === 'modal' && !event.duration) return;
    setTimeout(() => {
      setQueue((prev) => prev.filter((e) => e.id !== id));
    }, lifetime);
  }, []);

  const dismiss = useCallback((id: string) => {
    setQueue((prev) => prev.filter((e) => e.id !== id));
  }, []);

  return { queue, celebrate, dismiss };
}

// ─── CONTEXT ─────────────────────────────────────────────────────────────────
type CelebrationContextValue = { celebrate: (event: CelebrationEvent) => void };
const CelebrationContext = createContext<CelebrationContextValue>({ celebrate: () => {} });

/** Returns the `celebrate` function — call it with a CelebrationEvent. */
export const useCelebrate = () => useContext(CelebrationContext).celebrate;

/** A log's toast or a big moment is on screen (the tour's note uses the same strip, so it waits). */
const CelebrationUpContext = createContext(false);
export const useCelebrationUp = () => useContext(CelebrationUpContext);

export function CelebrationProvider({ children }: { children: React.ReactNode }) {
  const { queue, celebrate, dismiss } = useCelebrationQueue();
  const value = useMemo(() => ({ celebrate }), [celebrate]);
  return (
    <CelebrationContext.Provider value={value}>
      <CelebrationUpContext.Provider value={queue.some((e) => e.level !== 'inline')}>
        <View style={styles.root}>
          {children}
          <CelebrationToast queue={queue} dismiss={dismiss} />
        </View>
      </CelebrationUpContext.Provider>
    </CelebrationContext.Provider>
  );
}

// ─── INLINE BADGE ────────────────────────────────────────────────────────────
function InlineBadge({ event }: { event: QueuedEvent }) {
  const { colors } = useTheme();
  const progress = useSharedValue(0);
  const startedRef = useRef(false);
  if (!startedRef.current) {
    startedRef.current = true;
    progress.value = withTiming(1, { duration: event.lifetime, easing: Easing.out(Easing.cubic) });
  }
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.2, 1], [0, 1, 0]),
    transform: [{ translateY: interpolate(progress.value, [0, 1], [0, -44]) }],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.inline,
        {
          left: event.anchor?.x ?? '50%',
          top: event.anchor?.y ?? '50%',
          backgroundColor: colors.emDim,
          borderColor: colors.emLine,
          flexDirection: 'row',
          alignItems: 'center',
          gap: SPACE.xs,
        },
        animatedStyle,
      ]}
    >
      {/* A satisfying drawn check leads every inline win; an optional icon
          glyph tags the win type. */}
      <SuccessCheck size={13} color={colors.em} strokeWidth={3} />
      {event.icon ? <Icon name={event.icon} size={12} color={colors.em} strokeWidth={2.2} /> : null}
      <Text style={[styles.inlineText, { color: colors.em }]}>{event.title || '+1'}</Text>
    </Animated.View>
  );
}

// ─── TOAST + MODAL LAYER ─────────────────────────────────────────────────────
function CelebrationToast({
  queue,
  dismiss,
}: {
  queue: QueuedEvent[];
  dismiss: (id: string) => void;
}) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on the accent button: white on Crimson (C9 #20)
  // Below the status bar / Dynamic Island, like ShutterToast (C9 #22; it was a fixed top: 56).
  const insets = useSafeAreaInsets();
  const inlineItems = queue.filter((e) => e.level === 'inline');
  const toastItems = queue.filter((e) => e.level === 'toast');
  const modalItem = queue.find((e) => e.level === 'modal');
  const shutterItem = [...queue].reverse().find((e) => e.level === 'shutter' || e.level === 'ring');

  // Android back closes the card instead of navigating the screen underneath it (C9 #21).
  const modalId = modalItem?.id;
  useEffect(() => {
    if (!modalId) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss(modalId);
      return true;
    });
    return () => sub.remove();
  }, [modalId, dismiss]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Inline "+1" badges */}
      {inlineItems.map((e) => (
        <InlineBadge key={e.id} event={e} />
      ))}

      {/* Log confirmation — keyed by id so each new log replays from the start */}
      {shutterItem && (
        <ShutterToast
          key={shutterItem.id}
          variant={shutterItem.level === 'ring' ? 'ring' : 'shutter'}
          title={shutterItem.title || 'Logged'}
          body={shutterItem.body}
        />
      )}

      {/* Top toast stack */}
      <View style={[styles.toastStack, { top: insets.top + SPACE.sm }]} pointerEvents="box-none">
        {toastItems.map((e) => (
          <Animated.View key={e.id} entering={FadeInUp} exiting={FadeOut}>
            <Pressable
              onPress={() => dismiss(e.id)}
              style={[styles.toast, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              {e.icon ? (
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: RADIUS.md,
                    backgroundColor: colors.emDim,
                    borderWidth: 1,
                    borderColor: colors.emLine,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name={e.icon} size={16} color={colors.em} strokeWidth={2.2} />
                </View>
              ) : null}
              <View style={styles.toastBody}>
                <Text style={[styles.toastTitle, { color: colors.ink }]}>{e.title}</Text>
                {e.body ? (
                  <Text style={[styles.toastSub, { color: colors.mutedHi }]}>{e.body}</Text>
                ) : null}
              </View>
            </Pressable>
          </Animated.View>
        ))}
      </View>

      {/* Modal — one at a time, blocks input, confetti via Sparkles */}
      {modalItem?.big && <BigMoment key={modalItem.id} item={modalItem} onDone={() => dismiss(modalItem.id)} />}
      {modalItem && !modalItem.big && (
        <Animated.View entering={FadeIn} style={[styles.modalBackdrop, { backgroundColor: colors.scrim }]}>
          <Animated.View
            entering={ZoomIn}
            style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            {modalItem.confetti !== false && (
              <View style={styles.confettiAnchor} pointerEvents="none">
                <Sparkles
                  count={32}
                  duration={1800}
                  colors={[ACCENTS.amber.hi, colors.amber, colors.em, colors.violet, colors.ink]}
                />
              </View>
            )}
            <View style={styles.modalMascot}>
              <Mascot pose="celebrating" size={88} />
            </View>
            <Text style={[styles.modalTitle, { color: colors.ink }]}>{modalItem.title}</Text>
            {modalItem.body ? (
              <Text style={[styles.modalBody, { color: colors.mutedHi }]}>{modalItem.body}</Text>
            ) : null}
            {/* TODO: gradient button via expo-linear-gradient — solid accent for now. */}
            <Pressable
              onPress={() => dismiss(modalItem.id)}
              style={[styles.modalButton, { backgroundColor: colors.em }]}
            >
              <Text style={[styles.modalButtonText, { color: onAccent }]}>{modalItem.dismissLabel || 'Nice'}</Text>
            </Pressable>
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

// The big milestone card. Everything about it says "this one counts": a kicker
// pill, the panda springing up in his own pose with a ring of heat behind him,
// the title popping a beat later, the user's own number, and paper confetti
// across the whole screen on top of the burst.
function BigMoment({ item, onDone }: { item: QueuedEvent; onDone: () => void }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on the accent button: white on Crimson (C9 #20)
  const reduced = useReducedMotion();
  const rise = useSharedValue(reduced ? 1 : 0);
  const title = useSharedValue(reduced ? 1 : 0);
  const ring = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    rise.value = withSpring(1, MOTION.spring.pop);
    title.value = withDelay(180, withSpring(1, MOTION.spring.pop));
    ring.value = withDelay(260, withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [reduced, rise, title, ring]);
  const pandaStyle = useAnimatedStyle(() => ({
    opacity: interpolate(rise.value, [0, 0.4], [0, 1], 'clamp'),
    transform: [{ translateY: interpolate(rise.value, [0, 1], [70, 0]) }, { scale: interpolate(rise.value, [0, 1], [0.6, 1]) }],
  }));
  const titleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(title.value, [0, 0.4], [0, 1], 'clamp'),
    transform: [{ scale: interpolate(title.value, [0, 1], [0.6, 1]) }],
  }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: ring.value > 0 && ring.value < 1 ? 0.6 * (1 - ring.value) : 0,
    transform: [{ scale: 0.6 + ring.value }],
  }));
  const confetti = [ACCENTS.amber.hi, colors.amber, colors.em, colors.violet, colors.ink, ACCENTS.rose.hi];
  return (
    <Animated.View entering={FadeIn} style={[styles.modalBackdrop, { backgroundColor: colors.scrim }]}>
      <Animated.View
        entering={reduced ? FadeIn : sprung(ZoomIn.springify(), MOTION.spring.pop)}
        style={[styles.bigCard, { backgroundColor: colors.surface, borderColor: colors.emLine }]}
      >
        <View style={styles.confettiAnchor} pointerEvents="none">
          <Sparkles count={40} duration={1800} colors={confetti} />
        </View>
        {!!item.kicker && (
          <View style={[styles.kicker, { backgroundColor: colors.emDim, borderColor: colors.emLine }]}>
            <Text style={[styles.kickerText, { color: colors.em }]}>{item.kicker}</Text>
          </View>
        )}
        <View style={styles.bigArt}>
          <Animated.View style={[styles.ring, { borderColor: colors.em }, ringStyle]} />
          <Animated.View style={pandaStyle}>
            <Image source={MOMENT_ART[item.art ?? 'jump']} style={{ width: 124, height: 124 }} resizeMode="contain" />
          </Animated.View>
        </View>
        <Animated.Text style={[styles.bigTitle, { color: colors.ink }, titleStyle]}>{item.title}</Animated.Text>
        {!!item.stat && (
          <View style={[styles.stat, { backgroundColor: colors.emDim, borderColor: colors.emLine }]}>
            <Text style={[styles.statText, { color: colors.ink }]}>{item.stat}</Text>
          </View>
        )}
        {item.body ? <Text style={[styles.bigBody, { color: colors.mutedHi }]}>{item.body}</Text> : null}
        <Pressable onPress={onDone} accessibilityRole="button" style={[styles.bigButton, { backgroundColor: colors.em }]}>
          <Text style={[styles.modalButtonText, { color: onAccent }]}>{item.dismissLabel || "Let's go"}</Text>
        </Pressable>
      </Animated.View>
      <ConfettiCannons colors={confetti} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bigCard: {
    width: '88%',
    maxWidth: 340,
    borderWidth: 1.5,
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.xl,
    paddingBottom: SPACE.xl,
    alignItems: 'center',
  },
  kicker: { borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: SPACE.md, paddingVertical: SPACE.xs, marginBottom: SPACE.sm },
  kickerText: { fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 1.3, textTransform: 'uppercase' },
  bigArt: { width: 150, height: 136, alignItems: 'center', justifyContent: 'center', marginBottom: SPACE.sm },
  ring: { position: 'absolute', width: 120, height: 120, borderRadius: 60, borderWidth: 2 },
  bigTitle: { fontSize: SIZE.xxl, lineHeight: 34, letterSpacing: -0.8, textAlign: 'center', fontFamily: fonts.extrabold, fontWeight: '800', marginBottom: SPACE.md },
  stat: { borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm, marginBottom: SPACE.md },
  statText: { fontSize: SIZE.md, fontFamily: fonts.bold, fontWeight: '700', letterSpacing: -0.2, textAlign: 'center' },
  bigBody: { fontSize: SIZE.md, lineHeight: 21, textAlign: 'center', marginBottom: SPACE.lg, fontFamily: fonts.regular },
  bigButton: { alignSelf: 'stretch', borderRadius: RADIUS.lg, minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  root: { flex: 1 },
  inline: {
    position: 'absolute',
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.xs,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  inlineText: { fontSize: 16, fontWeight: '800', letterSpacing: -0.3, fontFamily: fonts.extrabold }, // own geometry: the floating +1 pill
  toastStack: {
    position: 'absolute',
    top: 56,
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: SPACE.sm,
  },
  toast: {
    minWidth: 200,
    maxWidth: 340,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.md,
  },
  toastBody: { flex: 1, minWidth: 0 },
  toastTitle: { fontSize: SIZE.sm, fontWeight: '800', letterSpacing: -0.2, fontFamily: fonts.extrabold },
  toastSub: { fontSize: SIZE.xs, marginTop: 2, fontFamily: fonts.regular },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center', // + colors.scrim where it renders (E9)
    justifyContent: 'center',
  },
  modalCard: {
    width: '82%',
    maxWidth: 320,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACE.xl,
    paddingTop: 28, // own geometry: above the scale
    paddingBottom: SPACE.xl,
    alignItems: 'center',
  },
  confettiAnchor: { position: 'absolute', left: '50%', top: 50, width: 0, height: 0 },
  modalMascot: { marginBottom: SPACE.md },
  modalTitle: {
    fontSize: SIZE.xl,
    fontWeight: '800',
    letterSpacing: -0.4,
    textAlign: 'center',
    marginBottom: SPACE.sm,
    fontFamily: fonts.extrabold,
  },
  modalBody: { fontSize: SIZE.sm, lineHeight: 18, textAlign: 'center', marginBottom: SPACE.lg, fontFamily: fonts.regular },
  modalButton: {
    borderRadius: RADIUS.md,
    paddingHorizontal: 28, // own geometry: above the scale
    paddingVertical: SPACE.lg,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalButtonText: { color: '#000', fontSize: SIZE.md, fontWeight: '800', letterSpacing: -0.1, fontFamily: fonts.extrabold },
});
