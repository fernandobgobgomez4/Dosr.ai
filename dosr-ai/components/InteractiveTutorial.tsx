// Interactive Tutorial — guided multi-step tour with a mascot speech bubble,
// optional auto-navigation to the relevant screen, and an optional halo over
// the actual bottom-tab slot the step is teaching.
//
// Standing rules:
//   - solid accent only (no gradients on bubble / button / progress)
//   - no glow boxShadows
//   - Geist fonts via lib/theme tokens
//   - Reanimated for entry animations
//
// Layout choices vs the older version:
//   - NOT a <Modal>. The overlay is rendered at root level (mounted in
//     app/_layout.tsx as a sibling of RootStack) inside a pointerEvents="box-none"
//     full-screen <View>. That keeps the real TabBar visible underneath so the
//     halo can sit over the real slot and the user can see the page being
//     demonstrated.
//   - Backdrop is rgba(0,0,0,0.35), not 0.78 — the user must SEE the screen.
//   - Mascot + bubble anchored near the TOP of the screen so it doesn't cover
//     the bottom-of-screen feature being highlighted.
//   - Halo position is computed from window width + safe-area insets so it sits
//     directly over the real TabBar slot (5-slot bar, idx 0..4).
//   - Bottom controls (progress bar + Back/Next) sit ABOVE the real TabBar.
//
// Wiring:
//   <TutorialProvider> wraps the app (in app/_layout.tsx).
//   <TutorialOverlay /> is rendered alongside the stack.
//   Anywhere in the tree, call `useTutorial().start()` to launch the tour.
//   The provider auto-starts the tour once when `onboarded: true` flips and
//   `tutorialDone: false`.
import React, {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../lib/ThemeContext';
import { usePersistentState } from '../lib/storage';
import { haptic } from '../lib/haptics';
import { fonts } from '../lib/theme';
import { TUTORIAL_STEPS, type TutorialHighlight } from '../lib/tutorialSteps';
import { Mascot } from './Mascot';
import { Icon } from './Icon';
import { TAB_BAR_VISUAL_HEIGHT } from './TabBar';

// ── Context ──────────────────────────────────────────────────────────────────
type TutorialValue = {
  active: boolean;
  step: number; // 1..TUTORIAL_STEPS.length when active, 0 otherwise
  start: () => void;
  next: () => void;
  prev: () => void;
  skip: () => void;
};

const TutorialContext = createContext<TutorialValue | null>(null);

export function useTutorial(): TutorialValue {
  const ctx = React.useContext(TutorialContext);
  if (!ctx) throw new Error('useTutorial must be used within <TutorialProvider>');
  return ctx;
}

export function TutorialProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [step, setStep] = useState(0);
  const [onboarded, , onboardedHydrated] = usePersistentState<boolean>('onboarded', false);
  const [tutorialDone, setTutorialDone, doneHydrated] = usePersistentState<boolean>(
    'tutorialDone',
    false,
  );

  // Auto-start once after onboarding completes, never again unless re-launched
  // via the Profile screen's "Retake tutorial" button.
  const autoStartedRef = useRef(false);
  useEffect(() => {
    if (!onboardedHydrated || !doneHydrated) return;
    if (autoStartedRef.current) return;
    if (onboarded && !tutorialDone && step === 0) {
      autoStartedRef.current = true;
      // Brief delay so the user lands on Home first.
      const id = setTimeout(() => setStep(1), 450);
      return () => clearTimeout(id);
    }
  }, [onboarded, tutorialDone, onboardedHydrated, doneHydrated, step]);

  // Navigate when a step opens — but only if the target route differs from the
  // route we're already on AND from the route we last pushed. Pushing the same
  // route repeatedly causes unnecessary stack churn and re-mounts.
  const lastNavigatedRouteRef = useRef<string | null>(null);
  useEffect(() => {
    if (step <= 0 || step > TUTORIAL_STEPS.length) return;
    const route = TUTORIAL_STEPS[step - 1].route;
    if (!route) return;
    if (route === pathname) return;
    if (route === lastNavigatedRouteRef.current) return;
    lastNavigatedRouteRef.current = route;
    try {
      router.push(route as Parameters<typeof router.push>[0]);
    } catch {
      // Navigation can throw on unmounted segments — overlay still shows.
    }
  }, [step, router, pathname]);

  // Drop the redundant setTutorialDone(true) here — the step→0 effect below
  // owns persistence. Otherwise a manual launch via Profile would double-fire.
  const finish = useCallback(() => {
    setStep(0);
  }, []);

  const start = useCallback(() => {
    haptic('medium');
    autoStartedRef.current = true; // suppress auto-start race after manual launch
    lastNavigatedRouteRef.current = null; // allow the first step to navigate
    setStep(1);
  }, []);
  const next = useCallback(() => {
    haptic('tick');
    setStep((s) => {
      if (s <= 0) return s;
      if (s >= TUTORIAL_STEPS.length) {
        haptic('success');
        return 0;
      }
      return s + 1;
    });
  }, []);
  const prev = useCallback(() => {
    haptic('tick');
    setStep((s) => (s > 1 ? s - 1 : s));
  }, []);
  const skip = useCallback(() => {
    haptic('light');
    finish();
  }, [finish]);

  // When the tour returns to step 0 *after* having been active, persist done.
  useEffect(() => {
    if (step === 0 && autoStartedRef.current) {
      setTutorialDone(true);
    }
  }, [step, setTutorialDone]);

  const value = useMemo<TutorialValue>(
    () => ({
      active: step > 0 && step <= TUTORIAL_STEPS.length,
      step,
      start,
      next,
      prev,
      skip,
    }),
    [step, start, next, prev, skip],
  );

  return <TutorialContext.Provider value={value}>{children}</TutorialContext.Provider>;
}

// ── Halo ─────────────────────────────────────────────────────────────────────
// Opacity-only pulse — we degraded from scale + opacity earlier because the
// scale loop on a borderless ring looked jittery on iOS. Positioning props
// come from the parent so this stays purely visual.
function HaloRing({
  accent,
  left,
  bottom,
}: {
  accent: string;
  left: number;
  bottom: number;
}) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withRepeat(
      withTiming(0.55, { duration: 800, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [opacity]);
  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left,
          bottom,
          width: 54,
          height: 54,
          borderRadius: 14,
          borderWidth: 2,
          borderColor: accent,
        },
        style,
      ]}
    />
  );
}

// ── Overlay ──────────────────────────────────────────────────────────────────
// 5-tab order matches the custom bottom bar in components/TabBar.tsx:
// Home (0) / Social (1) / More (2, raised) / Library (3) / Profile (4).
const TAB_SLOT_INDEX: Record<TutorialHighlight, number> = {
  home: 0,
  social: 1,
  more: 2,
  lib: 3,
  prof: 4,
};

export function TutorialOverlay() {
  const { colors } = useTheme();
  const tutorial = useTutorial();
  const { active, step, next, prev, skip } = tutorial;
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const totalSteps = TUTORIAL_STEPS.length;
  const current = active ? TUTORIAL_STEPS[step - 1] : null;

  // Progress fill driven by the live step number.
  const progressW = useSharedValue(0);
  useEffect(() => {
    progressW.value = withTiming((step / totalSteps) * 100, {
      duration: 380,
      easing: Easing.out(Easing.exp),
    });
  }, [step, totalSteps, progressW]);
  const progressStyle = useAnimatedStyle(() => ({ width: `${progressW.value}%` }));

  // Halo position over the real TabBar slot.
  const haloPos = useMemo(() => {
    if (!current?.highlight) return null;
    const idx = TAB_SLOT_INDEX[current.highlight];
    const slotCenterX = (idx + 0.5) * (screenW / 5);
    return {
      left: slotCenterX - 27,
      // The real TabBar's BAR is 58 tall; the icons sit ~24pt above the bar's
      // bottom. The halo is 54×54, so bottom = insets.bottom + 4 lands the
      // ring around the icon, not below it.
      bottom: insets.bottom + 4,
    };
  }, [current, screenW, insets.bottom]);

  if (!active || !current) return null;

  const isLast = step >= totalSteps;

  return (
    // Root: full-screen, pointerEvents="box-none" so empty area lets touches
    // through to the screen underneath (especially the always-visible TabBar).
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
      }}
    >
      {/* Backdrop — dim, taps PASS THROUGH (pointerEvents="none") so the user
          can still see the page being demonstrated. They drive the tour with
          the Back/Next/Skip controls. */}
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.35)',
        }}
      />

      {/* Top row: step counter (left) + Skip (right) */}
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          top: insets.top + 52,
          left: 14,
          right: 14,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <View
          style={{
            backgroundColor: 'rgba(255,255,255,0.08)',
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.16)',
            borderRadius: 999,
            paddingVertical: 5,
            paddingHorizontal: 14,
          }}
        >
          <Text
            style={{
              fontSize: 10.5,
              color: colors.text,
              fontFamily: fonts.mono,
              fontWeight: '700',
              letterSpacing: 0.84,
              textTransform: 'uppercase',
            }}
          >
            Step {step} of {totalSteps}
          </Text>
        </View>
        <Pressable
          onPress={skip}
          hitSlop={6}
          style={{
            backgroundColor: 'rgba(255,255,255,0.1)',
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.18)',
            borderRadius: 10,
            paddingVertical: 12,
            paddingHorizontal: 16,
            minHeight: 44,
            justifyContent: 'center',
          }}
        >
          <Text
            style={{
              fontSize: 14,
              color: colors.text,
              fontWeight: '700',
              fontFamily: fonts.bold,
              letterSpacing: -0.06,
            }}
          >
            Skip tour
          </Text>
        </Pressable>
      </View>

      {/* Mascot + speech bubble — anchored near TOP so it doesn't cover the
          bottom feature being demonstrated. Keyed on step so Reanimated FadeIn
          re-fires on each advance. */}
      <Animated.View
        key={step}
        entering={FadeIn.duration(220)}
        exiting={FadeOut.duration(120)}
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          top: insets.top + 150,
          left: 0,
          right: 0,
          alignItems: 'center',
          paddingHorizontal: 20,
        }}
      >
        <View
          style={{
            backgroundColor: colors.em,
            borderRadius: 18,
            paddingVertical: 15,
            paddingHorizontal: 18,
            maxWidth: Math.min(screenW * 0.86, 320),
          }}
        >
          <Text
            style={{
              fontSize: 13.5,
              color: '#000',
              fontFamily: fonts.regular,
              fontWeight: '600',
              lineHeight: 20.25,
              letterSpacing: -0.06,
              textAlign: 'left',
            }}
          >
            {current.text}
          </Text>
          {/* Speech-tail triangle — 14×14 rotated 45° pointing down */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              bottom: -6,
              alignSelf: 'center',
              width: 14,
              height: 14,
              backgroundColor: colors.em,
              transform: [{ rotate: '45deg' }],
            }}
          />
        </View>
        {/* Mascot below the bubble. */}
        <View style={{ marginTop: 14 }}>
          <Mascot pose={current.pose} size={92} />
        </View>
      </Animated.View>

      {/* Halo over the real TabBar slot, when the step targets one. */}
      {current.highlight && haloPos && (
        <HaloRing accent={colors.em} left={haloPos.left} bottom={haloPos.bottom} />
      )}

      {/* Bottom controls — progress bar + Back/Next pinned ABOVE the TabBar. */}
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: TAB_BAR_VISUAL_HEIGHT + insets.bottom + 16,
        }}
      >
        {/* Progress bar */}
        <View
          style={{
            marginHorizontal: 24,
            height: 4,
            backgroundColor: 'rgba(255,255,255,0.1)',
            borderRadius: 3,
            overflow: 'hidden',
          }}
        >
          <Animated.View
            style={[
              { height: '100%', backgroundColor: colors.em, borderRadius: 3 },
              progressStyle,
            ]}
          />
        </View>

        {/* Back / Next row */}
        <View
          style={{
            marginTop: 14,
            marginHorizontal: 18,
            flexDirection: 'row',
            gap: 8,
            alignItems: 'center',
          }}
        >
          {step > 1 ? (
            <Pressable
              onPress={prev}
              hitSlop={6}
              style={{
                backgroundColor: 'rgba(255,255,255,0.1)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.18)',
                borderRadius: 12,
                paddingVertical: 12,
                paddingHorizontal: 18,
                minHeight: 44,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <Icon name="chevL" size={13} color={colors.text} strokeWidth={2.4} />
              <Text
                style={{
                  fontSize: 14,
                  color: colors.text,
                  fontWeight: '700',
                  fontFamily: fonts.bold,
                  letterSpacing: -0.06,
                }}
              >
                Back
              </Text>
            </Pressable>
          ) : (
            <View />
          )}
          <Pressable
            onPress={next}
            style={{
              flex: 1,
              backgroundColor: colors.em,
              borderRadius: 12,
              paddingVertical: 16,
              minHeight: 52,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <Text
              style={{
                fontSize: 15,
                color: '#000',
                fontWeight: '800',
                fontFamily: fonts.bold,
                letterSpacing: -0.14,
              }}
            >
              {isLast ? 'Finish' : 'Next'}
            </Text>
            {!isLast && <Icon name="chevR" size={14} color="#000" strokeWidth={2.5} />}
          </Pressable>
        </View>
      </View>
    </View>
  );
}
