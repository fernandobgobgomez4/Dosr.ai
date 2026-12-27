// components/TourOverlay.tsx: the tour. One small note at the top of Home, three of them, a few words each
// (lib/tourSteps.ts). Rebuilt 12-27 on Fernando's 12-20 notes: too much text, and don't dim the screen.
//
// It never gets in the way: nothing is dimmed, nothing is blocked. A card, the Dial, Kuma and Next up all
// work while a note is up. Doing what the note says counts as reading it, and anything opened on top (a
// card, a sheet, another tab) puts the tour away until Home is clear again (Home calls pause / autoStart).
// Left alone, a note goes by itself, so whatever waits for the tour is never held up by someone ignoring it.
//
// The place in it is kept per account ('tourStep'), so quitting halfway carries on there. 'tourDone' ends it
// for good; Settings' "Retake tutorial" runs it again.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Text, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from './Pressable';
import { Icon } from './Icon';
import { Btn } from './nutrition/kit';
import { useMoreWheel } from './MoreWheel';
import { track } from '../lib/analytics';
import { haptic } from '../lib/haptics';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { MOTION } from '../lib/motion';
import { goTab } from '../lib/navigation';
import { usePersistentState } from '../lib/storage';
import { RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, fonts } from '../lib/theme';
import { useTheme } from '../lib/ThemeContext';
import { setTouring } from '../lib/tourFlags';
import { TOUR_STEPS, TOUR_STEP_COUNT, type TourDid } from '../lib/tourSteps';
import { getTourTarget, requestTourRemeasure, subscribeTourTargets, type TargetRect } from '../lib/tourTargets';

/** A note nobody touches leaves after this long. */
const IDLE_MS = 20000;
/** The ring lands once its target has held still this long (Home scrolling, cards dealing in). */
const STILL_MS = 180;
const RING_PAD = 4;

type TourValue = {
  active: boolean;
  /** 1..TOUR_STEP_COUNT while a note is up, else 0. */
  step: number;
  /** Put away because something opened on top; it carries on when Home is clear. */
  paused: boolean;
  /** Settings' "Retake tutorial". */
  start: () => void;
  /** How many times that was tapped this run. */
  runs: number;
  /** Home is clear: start it (once per account) or carry on. `logged` = a log is already in, so the note about
   *  logging is left out. */
  autoStart: (logged?: boolean) => void;
  /** Something opened over Home. `did` = the thing a note asks for, if that's what opened. */
  pause: (did?: TourDid | null) => void;
  next: () => void;
  skip: (how: 'close' | 'idle') => void;
};

const TourContext = createContext<TourValue | null>(null);

export function useTour(): TourValue {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error('useTour must be used within <TourProvider>');
  return ctx;
}

export function TourProvider({ children }: { children: React.ReactNode }) {
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [runs, setRuns] = useState(0);
  const { userId, hydrated: userHydrated } = useLocalUserId();
  const [tourDone, setTourDone, doneHydrated] = usePersistentState<boolean>(scopedKey('tourDone', userId), false);
  const [resumeStep, setResumeStep, resumeHydrated] = usePersistentState<number>(scopedKey('tourStep', userId), 0);
  const active = step > 0;

  // Another account: whatever was running belonged to the last one.
  useEffect(() => {
    setStep(0);
    setPaused(false);
  }, [userId]);

  useEffect(() => {
    setTouring(active);
    return () => setTouring(false);
  }, [active]);

  useEffect(() => {
    if (step) setResumeStep(step);
  }, [step, setResumeStep]);

  const end = useCallback(() => {
    setTourDone(true);
    setResumeStep(0);
    setPaused(false);
    setStep(0);
  }, [setTourDone, setResumeStep]);

  const next = useCallback(() => {
    if (!step) return;
    if (step < TOUR_STEP_COUNT) return setStep(step + 1);
    track('tour_done');
    end();
  }, [step, end]);

  // Opening the Dial is the Dial's note: it moves on once the wheel is away.
  const { active: wheelUp } = useMoreWheel();
  const usedDial = useRef(false);
  useEffect(() => {
    if (wheelUp) usedDial.current = !!step && TOUR_STEPS[step - 1].did === 'dial';
    else if (usedDial.current) {
      usedDial.current = false;
      next();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the wheel coming and going matters
  }, [wheelUp]);

  const value = useMemo<TourValue>(
    () => ({
      active,
      step,
      paused,
      runs,
      start: () => {
        track('tour_started', { from: 'settings' });
        setPaused(false);
        setStep(1);
        setRuns((n) => n + 1);
        goTab('/');
      },
      autoStart: (logged) => {
        if (!userHydrated || !doneHydrated || !resumeHydrated || step || (tourDone && !paused)) return;
        const from = resumeStep >= 1 && resumeStep <= TOUR_STEP_COUNT ? resumeStep : 1;
        if (!resumeStep) track('tour_started', { from: 'auto' });
        setPaused(false);
        setStep(logged && from === 1 ? 2 : from);
      },
      pause: (did) => {
        if (!step) return;
        const done = did ?? (usedDial.current ? 'dial' : null); // a tool picked on the Dial opened its page
        usedDial.current = false;
        const to = TOUR_STEPS[step - 1].did === done ? step + 1 : step;
        if (to > TOUR_STEP_COUNT) return next();
        setResumeStep(to);
        setPaused(true);
        setStep(0);
      },
      next,
      skip: (how) => {
        if (!step) return;
        track('tour_skipped', { step, how });
        end();
      },
    }),
    [active, step, paused, runs, next, end, userHydrated, doneHydrated, resumeHydrated, tourDone, resumeStep, setResumeStep],
  );

  return <TourContext.Provider value={value}>{children}</TourContext.Provider>;
}

export function TourOverlay() {
  const { step, skip, next } = useTour();
  const { active: wheelUp } = useMoreWheel();
  // The wheel is the only thing to look at while it's open.
  if (!step || wheelUp) return null;
  return <Note step={step} onNext={next} onSkip={skip} />;
}

function Note({ step, onNext, onSkip }: { step: number; onNext: () => void; onSkip: (how: 'close' | 'idle') => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { body } = TOUR_STEPS[step - 1];

  // It drops in once; the words change in place.
  const inn = useSharedValue(0);
  useEffect(() => {
    inn.value = withSpring(1, MOTION.spring.soft);
  }, [inn]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, inn.value), transform: [{ translateY: (1 - inn.value) * -16 }] }));

  const idle = useRef(onSkip);
  idle.current = onSkip;
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(body);
    let t: ReturnType<typeof setTimeout> | null = null;
    let live = true;
    let reading = true;
    const wait = () => {
      if (t) clearTimeout(t);
      t = setTimeout(() => idle.current('idle'), IDLE_MS);
    };
    // With a screen reader on it stays until it's answered: reading the page takes longer.
    void AccessibilityInfo.isScreenReaderEnabled()
      .catch(() => false)
      .then((reader) => {
        if (!live || reader) return;
        reading = false;
        if (AppState.currentState !== 'background') wait();
      });
    // Away from the app isn't ignoring it: the wait starts over when they're back.
    const app = AppState.addEventListener('change', (s) => {
      if (reading) return;
      if (s === 'active') wait();
      else if (s === 'background' && t) clearTimeout(t);
    });
    return () => {
      live = false;
      app.remove();
      if (t) clearTimeout(t);
    };
  }, [body]);

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
      <Ring step={step} />
      <Animated.View
        style={[
          {
            // Over Home's logo row, so the headline, the Hand and Next up all stay in view.
            position: 'absolute', left: SPACE.lg, right: SPACE.lg, top: insets.top + SPACE.xs,
            minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm,
            paddingLeft: SPACE.lg, paddingRight: SPACE.xs, paddingVertical: SPACE.sm,
            backgroundColor: colors.cardHi, borderWidth: 1, borderColor: colors.borderHi, borderRadius: RADIUS.lg,
          },
          style,
        ]}
      >
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.md, fontFamily: fonts.bold, color: colors.ink }}>{body}</Text>
        <Btn kind="primary" size="sm" lines={1} label={step === TOUR_STEP_COUNT ? 'Done' : 'Next'} onPress={onNext} />
        <Pressable
          onPress={() => {
            haptic('light');
            onSkip('close');
          }}
          accessibilityRole="button"
          accessibilityLabel="Close the tour"
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="x" size={16} color={colors.mutedHi} strokeWidth={2.4} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

/** A thin accent ring round what the note is about. It only draws: taps go through to the thing itself. */
function Ring({ step }: { step: number }) {
  const { colors } = useTheme();
  const { targets, radius } = TOUR_STEPS[step - 1];
  const root = useRef<View>(null);
  const { width: winW } = useWindowDimensions();
  const [rect, setRect] = useState<TargetRect | null>(null);
  const shown = useSharedValue(0);

  useEffect(() => {
    let still: ReturnType<typeof setTimeout> | null = null;
    const place = () => {
      const at = targets.map(getTourTarget).find(Boolean);
      // Android's window can start below the status bar: this layer measures itself the same way.
      if (at) root.current?.measureInWindow((x, y) => {
        setRect({ ...at, x: at.x - (x || 0), y: at.y - (y || 0) });
        shown.value = withTiming(1, { duration: MOTION.duration.base });
      });
    };
    const moved = () => {
      shown.value = withTiming(0, { duration: MOTION.duration.fast });
      if (still) clearTimeout(still);
      still = setTimeout(place, STILL_MS);
    };
    moved();
    const unsub = subscribeTourTargets(moved);
    // Measured now, and again as the screen settles.
    const asks = [0, 450, 1300].map((ms) => setTimeout(() => targets.forEach(requestTourRemeasure), ms));
    return () => {
      unsub();
      asks.forEach(clearTimeout);
      if (still) clearTimeout(still);
    };
  }, [targets, shown]);

  const style = useAnimatedStyle(() => ({ opacity: shown.value }));
  // Kuma stands at the screen's edge: the ring stays on the screen.
  const left = rect ? Math.max(2, rect.x - RING_PAD) : 0;
  const right = rect ? Math.min(winW - 2, rect.x + rect.width + RING_PAD) : 0;
  return (
    <View ref={root} collapsable={false} pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
      {rect && (
        <Animated.View
          style={[
            {
              position: 'absolute', left, top: rect.y - RING_PAD, width: right - left, height: rect.height + 2 * RING_PAD,
              borderRadius: radius, borderWidth: 2, borderColor: colors.em,
            },
            style,
          ]}
        />
      )}
    </View>
  );
}
