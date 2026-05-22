// Interactive Tutorial — guided multi-step tour with a mascot speech bubble,
// optional auto-navigation to the relevant screen, and an optional halo over
// the bottom-tab slot the step is teaching. Ported from the web build's
// InteractiveTutorial (App.jsx:15405).
//
// Standing rules:
//   - solid accent only (no gradients on bubble / button / progress)
//   - no glow boxShadows
//   - Geist fonts via lib/theme tokens
//   - Reanimated for entry animations
//
// Wiring:
//   <TutorialProvider> wraps the app (in app/_layout.tsx).
//   <TutorialOverlay /> is rendered alongside the stack — Modal-based so it
//   floats above every screen.
//   Anywhere in the tree, call `useTutorial().start()` to launch the tour.
//   The provider auto-starts the tour once when `onboarded: true` flips and
//   `tutorialDone: false`.
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Dimensions, Modal, Pressable, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { useTheme } from '../lib/ThemeContext';
import { usePersistentState } from '../lib/storage';
import { haptic } from '../lib/haptics';
import { fonts } from '../lib/theme';
import { TUTORIAL_STEPS, type TutorialHighlight } from '../lib/tutorialSteps';
import { Mascot } from './Mascot';
import { Icon } from './Icon';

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
  const ctx = useContext(TutorialContext);
  if (!ctx) throw new Error('useTutorial must be used within <TutorialProvider>');
  return ctx;
}

export function TutorialProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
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

  // Navigate when a step opens. Pulls the route off the step record.
  useEffect(() => {
    if (step <= 0 || step > TUTORIAL_STEPS.length) return;
    const route = TUTORIAL_STEPS[step - 1].route;
    if (route) {
      try {
        router.push(route as Parameters<typeof router.push>[0]);
      } catch {
        // Navigation can throw on unmounted segments — overlay still shows.
      }
    }
  }, [step, router]);

  const finish = useCallback(() => {
    setStep(0);
    setTutorialDone(true);
  }, [setTutorialDone]);

  const start = useCallback(() => {
    haptic('medium');
    autoStartedRef.current = true; // suppress auto-start race after manual launch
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

  // When `next()` rolls past the last step it sets step → 0. That's the moment
  // to flip `tutorialDone`.
  useEffect(() => {
    if (step === 0 && autoStartedRef.current) {
      // Only persist once the tour actually advanced past at least one step,
      // and only when it lands at 0 *after* being active.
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

// ── Overlay ──────────────────────────────────────────────────────────────────
// 5-tab order matches the custom bottom bar in components/TabBar.tsx:
// Home / Social / More (raised) / Library / Profile.
const TAB_ORDER: TutorialHighlight[] = ['home', 'social', 'more', 'lib', 'prof'];

// Pulsing halo ring used to draw the user's eye to a specific bottom tab.
function HaloRing({ accent }: { accent: string }) {
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  useEffect(() => {
    scale.value = withRepeat(
      withTiming(1.12, { duration: 800, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
    opacity.value = withRepeat(
      withTiming(0.55, { duration: 800, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [scale, opacity]);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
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

export function TutorialOverlay() {
  const { colors } = useTheme();
  const tutorial = useTutorial();
  const { active, step, next, prev, skip } = tutorial;
  const totalSteps = TUTORIAL_STEPS.length;
  const current = active ? TUTORIAL_STEPS[step - 1] : null;

  // Width / progress fill driven by the live step number. We let Reanimated
  // tween width to keep the bar smooth on each Next tap.
  const progressW = useSharedValue(0);
  useEffect(() => {
    progressW.value = withTiming((step / totalSteps) * 100, {
      duration: 380,
      easing: Easing.out(Easing.exp),
    });
  }, [step, totalSteps, progressW]);
  const progressStyle = useAnimatedStyle(() => ({ width: `${progressW.value}%` }));

  if (!active || !current) return null;

  const isLast = step >= totalSteps;
  const screenW = Dimensions.get('window').width;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={skip}>
      {/* Solid dark backdrop — taps absorbed (no dismiss-on-tap). */}
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.78)',
          position: 'relative',
        }}
      >
        {/* Step counter pill — top center */}
        <View
          style={{
            position: 'absolute',
            top: 56,
            alignSelf: 'center',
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

        {/* Skip — top right */}
        <Pressable
          onPress={skip}
          hitSlop={6}
          style={{
            position: 'absolute',
            top: 52,
            right: 14,
            backgroundColor: 'rgba(255,255,255,0.1)',
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.18)',
            borderRadius: 10,
            paddingVertical: 7,
            paddingHorizontal: 13,
          }}
        >
          <Text
            style={{
              fontSize: 11.5,
              color: colors.text,
              fontWeight: '700',
              fontFamily: fonts.bold,
              letterSpacing: -0.06,
            }}
          >
            Skip tour
          </Text>
        </Pressable>

        {/* Mascot + speech bubble. Keyed on step so Reanimated FadeIn re-fires
            on each advance. */}
        <Animated.View
          key={step}
          entering={FadeIn.duration(220)}
          exiting={FadeOut.duration(120)}
          style={{
            position: 'absolute',
            top: '34%',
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
          {/* Mascot below the bubble — matches the web layout. */}
          <View style={{ marginTop: 14 }}>
            <Mascot pose={current.pose} size={92} />
          </View>
        </Animated.View>

        {/* Highlight halo over the targeted bottom-nav slot. The TabBar in
            the actual screen is hidden behind the modal, but the halo sits
            where that tab would appear so the user's eye is guided. */}
        {current.highlight && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              bottom: 18,
              left: 0,
              right: 0,
              height: 64,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-around',
              paddingHorizontal: 8,
            }}
          >
            {TAB_ORDER.map((id) => (
              <View
                key={id}
                style={{
                  flex: 1,
                  height: '100%',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {id === current.highlight && <HaloRing accent={colors.em} />}
              </View>
            ))}
          </View>
        )}

        {/* Progress bar */}
        <View
          style={{
            position: 'absolute',
            bottom: 110,
            left: 24,
            right: 24,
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

        {/* Back / Next controls */}
        <View
          style={{
            position: 'absolute',
            bottom: 96,
            left: 18,
            right: 18,
            flexDirection: 'row',
            gap: 8,
            alignItems: 'center',
          }}
        >
          {step > 1 ? (
            <Pressable
              onPress={prev}
              style={{
                backgroundColor: 'rgba(255,255,255,0.1)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.18)',
                borderRadius: 12,
                paddingVertical: 12,
                paddingHorizontal: 18,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <Icon name="chevL" size={13} color={colors.text} strokeWidth={2.4} />
              <Text
                style={{
                  fontSize: 13,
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
              paddingVertical: 12,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <Text
              style={{
                fontSize: 14,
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
    </Modal>
  );
}
