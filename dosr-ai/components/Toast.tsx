// Confirmation toast — one shared component + hook fired after every log
// action (dose, lift, meal, bloodwork). Deliberately separate from
// components/Celebration.tsx's 'toast' tier: that system is an emotional-win
// escalation ladder (streaks, milestones, mascot reactions) that only fires
// conditionally. This one's job is simpler and unconditional — confirm the
// tap registered, every time, with no queue and no Mascot dependency.
//
// Modal note: every current call site (LogModal, food.tsx's add-food sheet,
// LogLiftSheet, BloodworkUploadSheet) presents its own RN <Modal>. This repo
// already learned the hard way (see the consent-panel comment in
// components/BloodworkUploadSheet.tsx) that a second, sibling <Modal> does
// not reliably present on top of one that's already up on iOS. So this toast
// is a plain in-tree overlay, NOT its own <Modal> — the same approach
// Celebration.tsx's toast tier uses. Every call site already closes its own
// sheet (setShowX(false)) synchronously in the same handler that fires the
// toast, so by the time the closing native modal's dismiss animation
// finishes, this overlay is already sitting in the now-revealed view
// hierarchy underneath it.
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';
import { fonts } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { Icon, type IconName } from './Icon';

export type ToastOptions = {
  message: string;
  icon?: IconName;
};

type ToastState = ToastOptions & { id: number };

// Auto-dismiss window. Short and unobtrusive per the brief — long enough to
// read a short phrase, gone before it overstays.
const DISMISS_AFTER = 2000;

type ToastContextValue = { toast: (opts: ToastOptions) => void };
const ToastContext = createContext<ToastContextValue>({ toast: () => {} });

/**
 * Fire a confirmation toast: `toast({ message: 'Dose logged', icon: 'pill' })`.
 * A second call replaces whatever toast is currently showing rather than
 * stacking. Auto-dismisses after ~2s; tap dismisses early.
 */
export const useToast = () => useContext(ToastContext).toast;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [current, setCurrent] = useState<ToastState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idRef = useRef(0);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const dismiss = useCallback(() => {
    clearTimer();
    setCurrent(null);
  }, [clearTimer]);

  const toast = useCallback(
    (opts: ToastOptions) => {
      clearTimer();
      idRef.current += 1;
      haptic('success');
      setCurrent({ ...opts, id: idRef.current });
      timerRef.current = setTimeout(() => setCurrent(null), DISMISS_AFTER);
    },
    [clearTimer],
  );

  useEffect(() => clearTimer, [clearTimer]);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ConfirmationToast toast={current} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

// Plain in-tree overlay — see the Modal note above for why this isn't its own
// <Modal>. pointerEvents="box-none" on every wrapping layer so it never eats
// touches on the screen underneath it except its own bubble, and it's
// positioned off the safe-area top inset so it never covers a header.
function ConfirmationToast({
  toast,
  onDismiss,
}: {
  toast: ToastState | null;
  onDismiss: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.host, { top: insets.top + 8 }]}>
      {toast ? <ToastBubble key={toast.id} toast={toast} onDismiss={onDismiss} /> : null}
    </View>
  );
}

function ToastBubble({ toast, onDismiss }: { toast: ToastState; onDismiss: () => void }) {
  const { colors } = useTheme();
  const progress = useSharedValue(0);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => mounted && setReduceMotion(v))
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    progress.value = withTiming(1, {
      duration: reduceMotion ? 1 : 220,
      easing: Easing.out(Easing.cubic),
    });
    return () => cancelAnimation(progress);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduceMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * -10 }],
  }));

  return (
    <Animated.View style={[styles.wrap, animatedStyle]} pointerEvents="box-none">
      <Pressable
        onPress={onDismiss}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={toast.message}
        style={[styles.toast, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        {toast.icon ? (
          <View
            style={[styles.iconWrap, { backgroundColor: colors.emDim, borderColor: colors.emLine }]}
          >
            <Icon name={toast.icon} size={14} color={colors.em} strokeWidth={2.2} />
          </View>
        ) : null}
        <Text style={[styles.text, { color: colors.white }]} numberOfLines={2}>
          {toast.message}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 1000,
    elevation: 1000,
  },
  wrap: { paddingHorizontal: 16 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: 340,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  iconWrap: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: fonts.bold,
    letterSpacing: -0.1,
    flexShrink: 1,
  },
});
