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
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import Animated, {
  Easing,
  FadeIn,
  FadeInUp,
  FadeOut,
  ZoomIn,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';
import { Mascot } from './Mascot';
import { Sparkles } from './Sparkles';
import { SuccessCheck } from './SuccessCheck';
import { Icon, type IconName } from './Icon';
import { ShutterToast, SHUTTER_LIFETIME } from './ShutterToast';
import { fonts } from '../lib/theme';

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

export function CelebrationProvider({ children }: { children: React.ReactNode }) {
  const { queue, celebrate, dismiss } = useCelebrationQueue();
  const value = useMemo(() => ({ celebrate }), [celebrate]);
  return (
    <CelebrationContext.Provider value={value}>
      <View style={styles.root}>
        {children}
        <CelebrationToast queue={queue} dismiss={dismiss} />
      </View>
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
          gap: 5,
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
  const inlineItems = queue.filter((e) => e.level === 'inline');
  const toastItems = queue.filter((e) => e.level === 'toast');
  const modalItem = queue.find((e) => e.level === 'modal');
  const shutterItem = [...queue].reverse().find((e) => e.level === 'shutter' || e.level === 'ring');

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
      <View style={styles.toastStack} pointerEvents="box-none">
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
                    borderRadius: 10,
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
                <Text style={[styles.toastTitle, { color: colors.white }]}>{e.title}</Text>
                {e.body ? (
                  <Text style={[styles.toastSub, { color: colors.mutedHi }]}>{e.body}</Text>
                ) : null}
              </View>
            </Pressable>
          </Animated.View>
        ))}
      </View>

      {/* Modal — one at a time, blocks input, confetti via Sparkles */}
      {modalItem && (
        <Animated.View entering={FadeIn} style={styles.modalBackdrop}>
          <Animated.View
            entering={ZoomIn}
            style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            {modalItem.confetti !== false && (
              <View style={styles.confettiAnchor} pointerEvents="none">
                <Sparkles
                  count={32}
                  duration={1800}
                  colors={['#fbbf24', '#f97316', colors.em, '#a855f7', '#ffffff']}
                />
              </View>
            )}
            <View style={styles.modalMascot}>
              <Mascot pose="celebrating" size={88} />
            </View>
            <Text style={[styles.modalTitle, { color: colors.white }]}>{modalItem.title}</Text>
            {modalItem.body ? (
              <Text style={[styles.modalBody, { color: colors.mutedHi }]}>{modalItem.body}</Text>
            ) : null}
            {/* TODO: gradient button via expo-linear-gradient — solid accent for now. */}
            <Pressable
              onPress={() => dismiss(modalItem.id)}
              style={[styles.modalButton, { backgroundColor: colors.em }]}
            >
              <Text style={styles.modalButtonText}>{modalItem.dismissLabel || 'Nice'}</Text>
            </Pressable>
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  inline: {
    position: 'absolute',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  inlineText: { fontSize: 16, fontWeight: '800', letterSpacing: -0.3, fontFamily: fonts.extrabold },
  toastStack: {
    position: 'absolute',
    top: 56,
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: 8,
  },
  toast: {
    minWidth: 200,
    maxWidth: 340,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  toastBody: { flex: 1, minWidth: 0 },
  toastTitle: { fontSize: 13, fontWeight: '800', letterSpacing: -0.2, fontFamily: fonts.extrabold },
  toastSub: { fontSize: 11, marginTop: 2, fontFamily: fonts.regular },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCard: {
    width: '82%',
    maxWidth: 320,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 22,
    alignItems: 'center',
  },
  confettiAnchor: { position: 'absolute', left: '50%', top: 50, width: 0, height: 0 },
  modalMascot: { marginBottom: 12 },
  modalTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
    textAlign: 'center',
    marginBottom: 6,
    fontFamily: fonts.extrabold,
  },
  modalBody: { fontSize: 13, lineHeight: 18, textAlign: 'center', marginBottom: 16, fontFamily: fonts.regular },
  modalButton: {
    borderRadius: 11,
    paddingHorizontal: 28,
    paddingVertical: 16,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalButtonText: { color: '#000', fontSize: 15, fontWeight: '800', letterSpacing: -0.1, fontFamily: fonts.extrabold },
});
