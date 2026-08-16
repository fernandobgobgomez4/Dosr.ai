// Interactive Tutorial — gated, interactive tour (tour revamp §4, §7 Stage 3).
//
// What changed from the passive 12-step version:
//   - GATED STEPS: a step with `gate` will not advance on a button — it
//     advances when the real app event fires (wheel release, nav arrival,
//     compound open, mascot tap) via lib/tutorialEvents. An idle hint appears
//     after ~8s. "Skip this step" always works, even on gates.
//   - MEASURED TARGETS: steps can halo an arbitrary on-screen rect registered
//     through lib/tutorialTargets (Home sections are user-reorderable, so
//     nothing has a fixed position). If a required target doesn't register
//     within 2s the step degrades to informational (Next appears). If the
//     rect is off-viewport the overlay asks the owning screen to scroll.
//   - WHEEL STEPS: wedge positions come from MoreWheel's exported geometry
//     (SECTORS/SVG_C). While a wheel-gated step is live, a full-screen shield
//     above the wheel swallows stray background taps so they can't reach
//     MoreWheel's close-backdrop and kill the wheel mid-lesson (defect 6);
//     the tab bar strip stays uncovered so the More gesture works.
//   - RESUME: the current step index persists ('tutorialStep'), so quitting
//     mid-tour resumes in place. 'tutorialDone' still marks completed/skipped
//     so existing users are unaffected.
//   - SKIP FLOW: "Skip tour" (top right) opens a confirm sheet; confirming —
//     or finishing the last step — persists done and clears the resume index.
//   - DEFECT FIXES: slot count + halo X come from TabBar's exported TAB_SLOTS
//     (no hardcoded /5; a slot missing under current flags just drops the
//     halo) (1, 2); halo Y is computed per slot type from
//     TAB_ICON_CENTER_FROM_TOP (3); ONE <Mascot> stays mounted for the whole
//     tour — text crossfades and the pose prop animates in place, nothing
//     remounts per step (4); tour navigation uses router.replace and only
//     fires when the pathname actually differs, so history stops growing and
//     heavy screens stop remounting (5).
//
// Standing rules: solid accent only, no glow boxShadows, Geist via lib/theme,
// Reanimated for animation, MOTION tokens for timing.
//
// Wiring (unchanged): <TutorialProvider> wraps the app in app/_layout.tsx and
// <TutorialOverlay /> renders alongside the stack. NOTE: the overlay now calls
// useMoreWheel(), so it must mount INSIDE <MoreWheelProvider> and (for defect
// 6) ABOVE <MoreWheelOverlay> — verify both in app/_layout.tsx during the
// screen-wiring stage. `useTutorial().start()` launches/restarts the tour
// (Profile's "Retake tutorial"). Auto-starts once when `onboarded: true` and
// `tutorialDone: false`, resuming at the persisted step if one exists.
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
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../lib/ThemeContext';
import { usePersistentState } from '../lib/storage';
import { haptic } from '../lib/haptics';
import { fonts } from '../lib/theme';
import { MOTION } from '../lib/motion';
import { TUTORIAL_STEPS, type TutorialStep } from '../lib/tutorialSteps';
import {
  setTutorialEventsActive,
  subscribeTutorialEvents,
} from '../lib/tutorialEvents';
import {
  getTutorialTarget,
  registerTutorialTarget,
  requestTutorialScrollTo,
  subscribeTutorialTargets,
  waitForTutorialTarget,
  type TargetId,
  type TargetRect,
} from '../lib/tutorialTargets';
import { Mascot, type MascotPose } from './Mascot';
import { Icon } from './Icon';
import {
  TAB_BAR_VISUAL_HEIGHT,
  TAB_ICON_CENTER_FROM_TOP,
  TAB_SLOTS,
  TAB_SLOT_COUNT,
} from './TabBar';
import {
  computeWheelLayout,
  SECTORS,
  SVG_C,
  useMoreWheel,
  WHEEL_ITEMS,
} from './MoreWheel';

const STEP_COUNT = TUTORIAL_STEPS.length;

// Gated step idles this long before the gate's hint appears.
const HINT_DELAY_MS = 8000;
// Gate-completion reaction window: success pose + sparkle + haptic, advance.
const GATE_REACT_MS = 700;
const GATE_SUCCESS_POSE: MascotPose = 'impressed';

const WHEEL_TARGET_PREFIX = 'wheel:';
function wheelRouteOf(target: TargetId | undefined | null): string | null {
  if (!target || !target.startsWith(WHEEL_TARGET_PREFIX)) return null;
  return target.slice(WHEEL_TARGET_PREFIX.length);
}

// ── Context ──────────────────────────────────────────────────────────────────
type TutorialValue = {
  active: boolean;
  step: number; // 1..STEP_COUNT when active, 0 otherwise
  totalSteps: number;
  stepDef: TutorialStep | null;
  // Current step's registered target failed to appear within 2s → the step
  // behaves as informational (halo dropped, Next shown, gate optional).
  degraded: boolean;
  // Gated step has idled long enough that the gate's hint should show.
  hintVisible: boolean;
  // A gate was just satisfied — success pose window before auto-advance.
  reacting: boolean;
  start: () => void;
  next: () => void; // informational advance (no-op while a gate is live)
  skipStep: () => void; // advance without completing the gate — always works
  skip: () => void; // end the tour now; persists done + clears resume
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
  const [degraded, setDegraded] = useState(false);
  const [hintVisible, setHintVisible] = useState(false);
  const [reacting, setReacting] = useState(false);

  const [onboarded, , onboardedHydrated] = usePersistentState<boolean>('onboarded', false);
  const [tutorialDone, setTutorialDone, doneHydrated] = usePersistentState<boolean>(
    'tutorialDone',
    false,
  );
  // Resume support (§4.5): the live step index. 0 = no tour in flight. Kept
  // separate from tutorialDone so existing users (done: true) are unaffected.
  const [resumeStep, setResumeStep, resumeHydrated] = usePersistentState<number>(
    'tutorialStep',
    0,
  );

  const active = step > 0 && step <= STEP_COUNT;

  const autoStartedRef = useRef(false);
  const reactTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Read inside effects that must not re-run when the pathname changes (the
  // tour navigates once per step ENTRY; it never yanks a wandering user back).
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  // Gated steps advance on app events — the emit sites are hard no-ops unless
  // this flag is up, so normal users pay nothing (tour revamp §4.1).
  useEffect(() => {
    setTutorialEventsActive(active);
    return () => setTutorialEventsActive(false);
  }, [active]);

  // Auto-start once after onboarding completes (or resume a tour that was
  // quit mid-way), never again unless re-launched via Profile's "Retake".
  useEffect(() => {
    if (!onboardedHydrated || !doneHydrated || !resumeHydrated) return;
    if (autoStartedRef.current) return;
    if (!onboarded || tutorialDone || step !== 0) return;
    autoStartedRef.current = true;
    const target = resumeStep >= 1 && resumeStep <= STEP_COUNT ? resumeStep : 1;
    // Brief delay so the user lands on Home first.
    const id = setTimeout(() => setStep(target), 450);
    return () => clearTimeout(id);
  }, [
    onboarded,
    tutorialDone,
    onboardedHydrated,
    doneHydrated,
    resumeHydrated,
    resumeStep,
    step,
  ]);

  // Persist the live step so quitting the app mid-tour resumes in place.
  useEffect(() => {
    if (active) setResumeStep(step);
  }, [active, step, setResumeStep]);

  // Navigate when a step OPENS — replace, not push (defect 5), and only when
  // the pathname actually differs. Gated steps usually land the user on the
  // next step's route themselves (the wheel/Stacks navigations), so this
  // no-ops right when the old version would have double-pushed.
  useEffect(() => {
    if (!active) return;
    const route = TUTORIAL_STEPS[step - 1].route;
    if (!route || route === pathnameRef.current) return;
    try {
      router.replace(route as never);
    } catch {
      // Navigation can throw on unmounted segments — overlay still shows.
    }
  }, [active, step, router]);

  const clearReactTimer = useCallback(() => {
    if (reactTimerRef.current) {
      clearTimeout(reactTimerRef.current);
      reactTimerRef.current = null;
    }
  }, []);

  // The one exit. Completing the last step and skipping both land here:
  // persist done, clear the resume index, drop the overlay.
  const endTour = useCallback(
    (completed: boolean) => {
      clearReactTimer();
      setReacting(false);
      setStep(0);
      setTutorialDone(true);
      setResumeStep(0);
      haptic(completed ? 'success' : 'light');
    },
    [clearReactTimer, setTutorialDone, setResumeStep],
  );

  const advance = useCallback(
    (source: 'next' | 'skipStep' | 'gate') => {
      if (!active) return;
      const def = TUTORIAL_STEPS[step - 1];
      // Next is hidden while a gate is live; this guard makes that a hard
      // rule even if some future UI path calls next() anyway.
      if (source === 'next' && def.gate && !degraded) return;
      if (step >= STEP_COUNT) {
        endTour(true);
        return;
      }
      if (source !== 'gate') haptic(source === 'next' ? 'tick' : 'light');
      clearReactTimer();
      setReacting(false);
      setStep(step + 1);
    },
    [active, step, degraded, endTour, clearReactTimer],
  );

  // The per-step lifecycle effect below must re-run ONLY on step change —
  // never because a state flip (degraded/reacting) recreated `advance`.
  // Re-running it would reset the degrade flag and re-arm the 2s watch,
  // flapping the step between gated and informational forever.
  const advanceRef = useRef(advance);
  advanceRef.current = advance;

  // Per-step lifecycle: reset flags, watch the target (2s degrade fallback),
  // arm the idle hint, and subscribe the gate to the event bus.
  useEffect(() => {
    if (!active) return;
    const def = TUTORIAL_STEPS[step - 1];
    setDegraded(false);
    setHintVisible(false);
    setReacting(false);
    let cancelled = false;

    // Degrade watch — registered targets only. Wheel wedge targets are
    // computed while the wheel is open (the user may reasonably take longer
    // than 2s to open it), so they never degrade on a timer.
    if (def.target && !def.target.startsWith(WHEEL_TARGET_PREFIX)) {
      waitForTutorialTarget(def.target).then((rect) => {
        if (!cancelled && rect === null) setDegraded(true);
      });
    }

    let hintTimer: ReturnType<typeof setTimeout> | null = null;
    let unsubscribe: (() => void) | null = null;
    if (def.gate) {
      hintTimer = setTimeout(() => {
        if (!cancelled) setHintVisible(true);
      }, HINT_DELAY_MS);

      let satisfied = false;
      unsubscribe = subscribeTutorialEvents((event, payload) => {
        if (satisfied || cancelled) return;
        const gate = def.gate!;
        if (event !== gate.event) return;
        // `gate` is a per-event discriminated union; `event === gate.event`
        // guarantees the payload shape but TS can't correlate the two locals,
        // hence the cast.
        if (gate.match && !(gate.match as (p: unknown) => boolean)(payload)) return;
        satisfied = true;
        haptic('success');
        setHintVisible(false);
        setReacting(true);
        reactTimerRef.current = setTimeout(() => {
          reactTimerRef.current = null;
          setReacting(false);
          advanceRef.current('gate');
        }, GATE_REACT_MS);
      });
    }

    return () => {
      cancelled = true;
      if (hintTimer) clearTimeout(hintTimer);
      if (unsubscribe) unsubscribe();
      clearReactTimer();
    };
    // Deliberately NOT depending on `advance` — see advanceRef above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, step, clearReactTimer]);

  const start = useCallback(() => {
    haptic('medium');
    autoStartedRef.current = true; // suppress auto-start race after manual launch
    clearReactTimer();
    setReacting(false);
    setStep(1);
  }, [clearReactTimer]);

  const next = useCallback(() => advance('next'), [advance]);
  const skipStep = useCallback(() => advance('skipStep'), [advance]);
  // Guarded: a stray skip() while no tour is running must not stamp
  // tutorialDone (that would suppress the auto-start for a fresh user).
  const skip = useCallback(() => {
    if (active) endTour(false);
  }, [active, endTour]);

  const value = useMemo<TutorialValue>(
    () => ({
      active,
      step,
      totalSteps: STEP_COUNT,
      stepDef: active ? TUTORIAL_STEPS[step - 1] : null,
      degraded,
      hintVisible,
      reacting,
      start,
      next,
      skipStep,
      skip,
    }),
    [active, step, degraded, hintVisible, reacting, start, next, skipStep, skip],
  );

  return <TutorialContext.Provider value={value}>{children}</TutorialContext.Provider>;
}

// ── Halos ────────────────────────────────────────────────────────────────────
// Opacity-only pulse — scale loops on a borderless ring looked jittery on iOS.
// Geometry comes from the parent so these stay purely visual.
function HaloPulse({
  accent,
  left,
  top,
  width,
  height,
  radius,
}: {
  accent: string;
  left: number;
  top: number;
  width: number;
  height: number;
  radius: number;
}) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withRepeat(
      withTiming(0.55, { duration: 800, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [opacity]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left,
          top,
          width,
          height,
          borderRadius: radius,
          borderWidth: 2,
          borderColor: accent,
        },
        pulse,
      ]}
    />
  );
}

// ── Overlay ──────────────────────────────────────────────────────────────────
const SLOT_HALO = 54;
const WEDGE_HALO = 104; // circle over a wheel wedge's icon+label tile
const TARGET_PAD = 8; // breathing room around a measured target rect
// Rough height of the bubble + mascot block, used to place 'near-target'
// anchors before the block has laid out. Stage 5's positional-movement work
// replaces this with real measurement when the pointing arm lands.
const MASCOT_BLOCK_EST = 232;

export function TutorialOverlay() {
  const { colors } = useTheme();
  const tutorial = useTutorial();
  const { active, step, totalSteps, stepDef, degraded, hintVisible, reacting } = tutorial;
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const wheel = useMoreWheel();

  const current = stepDef;
  const gateLive = !!current?.gate && !degraded && !reacting;
  const wheelRoute = wheelRouteOf(current?.target);
  const isWheelStep = current?.gate?.event === 'wheel:released';
  const tabAreaH = TAB_BAR_VISUAL_HEIGHT + insets.bottom;

  const [confirmOpen, setConfirmOpen] = useState(false);
  useEffect(() => {
    if (!active) setConfirmOpen(false);
  }, [active]);

  // ── Measured target tracking ───────────────────────────────────────────────
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const scrollAskedRef = useRef(false);
  useEffect(() => {
    scrollAskedRef.current = false;
    const id = current?.target ?? null;
    setTargetRect(id ? getTutorialTarget(id) : null);
    if (!id) return;
    return subscribeTutorialTargets((tid, rect) => {
      if (tid === id) setTargetRect(rect);
    });
  }, [step, current?.target]);

  // Auto-scroll: a registered rect that sits outside the usable viewport asks
  // the owning screen to bring it into view; re-measurement then updates the
  // rect through the subscription above. Asked once per step.
  useEffect(() => {
    if (!current?.target || !targetRect || scrollAskedRef.current) return;
    if (current.target.startsWith(WHEEL_TARGET_PREFIX)) return;
    const topBound = insets.top;
    const bottomBound = screenH - tabAreaH;
    const offscreen =
      targetRect.y < topBound || targetRect.y + targetRect.height > bottomBound;
    if (offscreen) {
      scrollAskedRef.current = true;
      requestTutorialScrollTo(current.target);
    }
  }, [current?.target, targetRect, insets.top, screenH, tabAreaH]);

  // Wheel wedge targets are computed, not laid out: while a wheel-gated step
  // is live AND the wheel is open, register the wedge's screen rect so the
  // halo (and later the pointing arm) share one source of truth.
  useEffect(() => {
    if (!current?.target || !wheelRoute || !wheel.active) return;
    const idx = WHEEL_ITEMS.findIndex((w) => w.route === wheelRoute);
    if (idx < 0) return;
    const { cx, cy } = computeWheelLayout(screenW, screenH, insets.bottom);
    const x = cx - SVG_C + SECTORS[idx].cpx;
    const y = cy - SVG_C + SECTORS[idx].cpy;
    const id = current.target;
    registerTutorialTarget(id, {
      x: x - WEDGE_HALO / 2,
      y: y - WEDGE_HALO / 2,
      width: WEDGE_HALO,
      height: WEDGE_HALO,
    });
    return () => registerTutorialTarget(id, null);
  }, [current?.target, wheelRoute, wheel.active, screenW, screenH, insets.bottom]);

  // ── Bar-slot halo (defects 1–3) ────────────────────────────────────────────
  const slotHalo = useMemo(() => {
    if (!current?.highlight) return null;
    const idx = TAB_SLOTS.indexOf(current.highlight);
    if (idx < 0) return null; // slot absent under current flags — no halo
    const centerX = (idx + 0.5) * (screenW / TAB_SLOT_COUNT);
    const centerFromTop =
      current.highlight === 'more'
        ? TAB_ICON_CENTER_FROM_TOP.more
        : TAB_ICON_CENTER_FROM_TOP.tab;
    const centerY = screenH - tabAreaH + centerFromTop;
    return { left: centerX - SLOT_HALO / 2, top: centerY - SLOT_HALO / 2 };
  }, [current?.highlight, screenW, screenH, tabAreaH]);

  // ── Mascot block: ONE mounted instance, crossfading text (defect 4) ───────
  const [shownText, setShownText] = useState('');
  const textOpacity = useSharedValue(0);
  const pendingTextRef = useRef('');
  useEffect(() => {
    if (!current) return;
    const nextText = current.text;
    if (nextText === shownText) return;
    pendingTextRef.current = nextText;
    if (shownText === '') {
      // First step of a run — nothing to fade out.
      setShownText(nextText);
      return;
    }
    // Fade out, then swap the text on a timer matched to the fade — one Text
    // node, zero remounts. The fade-in effect below fires on the swap.
    textOpacity.value = withTiming(0, { duration: 120, easing: Easing.in(Easing.quad) });
    const id = setTimeout(() => setShownText(pendingTextRef.current), 120);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.text]);
  useEffect(() => {
    if (shownText === '') return;
    textOpacity.value = 0;
    textOpacity.value = withTiming(1, {
      duration: 220,
      easing: Easing.out(Easing.quad),
    });
  }, [shownText, textOpacity]);
  useEffect(() => {
    if (!active) {
      setShownText('');
      textOpacity.value = 0;
    }
  }, [active, textOpacity]);
  const textStyle = useAnimatedStyle(() => ({ opacity: textOpacity.value }));

  // Anchor position (§4.4 mascotAnchor). 'near-target' places the block just
  // above/below the rect (whichever has room); no rect yet → 'top' until it
  // registers, and the spring carries it over when it does.
  const anchorTopValue = useMemo(() => {
    const topDefault = insets.top + 150;
    if (!current) return topDefault;
    const minTop = insets.top + 64;
    const maxTop = screenH - tabAreaH - MASCOT_BLOCK_EST - 96;
    const clamp = (v: number) => Math.min(Math.max(v, minTop), maxTop);
    const anchor = current.mascotAnchor ?? 'top';
    if (anchor === 'bottom') return clamp(maxTop);
    if (anchor === 'near-target' && targetRect) {
      const above = targetRect.y - MASCOT_BLOCK_EST - 16;
      const below = targetRect.y + targetRect.height + 16;
      return clamp(targetRect.y > screenH * 0.55 ? above : below);
    }
    return topDefault;
  }, [current, targetRect, insets.top, screenH, tabAreaH]);
  const anchorTop = useSharedValue(anchorTopValue);
  useEffect(() => {
    anchorTop.value = withSpring(anchorTopValue, MOTION.spring.soft);
  }, [anchorTopValue, anchorTop]);
  const anchorStyle = useAnimatedStyle(() => ({ top: anchorTop.value }));

  // Eyes and arm track whatever the step anchors on: the measured target
  // rect when one exists, else the bar-slot halo (steps that only carry a
  // `highlight` — the mascot should still aim at the slot it's teaching).
  // Mascot's lookAt offsets the pupils ±1.5px per unit. The block is
  // horizontally centered, so aim from screen centre.
  const aimRect = useMemo<TargetRect | null>(() => {
    if (targetRect) return targetRect;
    if (slotHalo) {
      return { x: slotHalo.left, y: slotHalo.top, width: SLOT_HALO, height: SLOT_HALO };
    }
    return null;
  }, [targetRect, slotHalo]);
  const lookAt = useMemo(() => {
    if (!aimRect) return { x: 0, y: 0 };
    const originX = screenW / 2;
    const originY = anchorTopValue + MASCOT_BLOCK_EST / 2;
    const dx = aimRect.x + aimRect.width / 2 - originX;
    const dy = aimRect.y + aimRect.height / 2 - originY;
    const clampUnit = (v: number) => Math.max(-1, Math.min(1, v / 160));
    return { x: clampUnit(dx), y: clampUnit(dy) };
  }, [aimRect, screenW, anchorTopValue]);

  // Progress fill driven by the live step number.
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
  const showNext = !current.gate || degraded;
  const pose: MascotPose = reacting ? GATE_SUCCESS_POSE : current.pose;
  const targetIsWheel = !!wheelRoute;
  const showTargetHalo = !!targetRect && (!targetIsWheel || wheel.active);

  return (
    // Root: full-screen, pointerEvents="box-none" so empty area lets touches
    // through to the screen underneath (especially the always-visible TabBar).
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
    >
      {/* Backdrop — dim, taps PASS THROUGH so the user can interact with the
          real UI (gated steps depend on it). */}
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

      {/* Wheel-step shield (defect 6): swallows stray taps ABOVE the tab bar
          so they can't fall through to MoreWheel's close-backdrop and kill
          the wheel mid-lesson. The tab bar strip stays uncovered — the More
          hold·drag·release gesture is untouched — and every tour control
          renders after this, so they all stay tappable. */}
      {isWheelStep && (
        <View
          pointerEvents="auto"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: tabAreaH,
          }}
        />
      )}

      {/* Halo over a measured target (box) or a wheel wedge (circle). */}
      {showTargetHalo && targetRect && (
        <HaloPulse
          accent={colors.em}
          left={targetRect.x - (targetIsWheel ? 0 : TARGET_PAD)}
          top={targetRect.y - (targetIsWheel ? 0 : TARGET_PAD)}
          width={targetRect.width + (targetIsWheel ? 0 : TARGET_PAD * 2)}
          height={targetRect.height + (targetIsWheel ? 0 : TARGET_PAD * 2)}
          radius={targetIsWheel ? WEDGE_HALO / 2 : 14}
        />
      )}

      {/* Halo over the real TabBar slot, when the step highlights one. */}
      {slotHalo && (
        <HaloPulse
          accent={colors.em}
          left={slotHalo.left}
          top={slotHalo.top}
          width={SLOT_HALO}
          height={SLOT_HALO}
          radius={14}
        />
      )}

      {/* Top row: step counter (left) + Skip tour (right). */}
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
          onPress={() => {
            haptic('light');
            setConfirmOpen(true);
          }}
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

      {/* Mascot + speech bubble. NOT keyed by step (defect 4): one Mascot
          instance lives for the whole tour, the text crossfades in place, and
          pose changes ride Mascot's own one-shot pop. The whole block springs
          between anchors. */}
      <Animated.View
        pointerEvents="box-none"
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            alignItems: 'center',
            paddingHorizontal: 20,
          },
          anchorStyle,
        ]}
      >
        <View
          style={{
            backgroundColor: colors.em,
            borderRadius: 18,
            paddingVertical: 15,
            paddingHorizontal: 18,
            maxWidth: Math.min(screenW * 0.86, 320),
            minHeight: 50,
            justifyContent: 'center',
          }}
        >
          <Animated.Text
            style={[
              {
                fontSize: 13.5,
                color: '#000',
                fontFamily: fonts.regular,
                fontWeight: '600',
                lineHeight: 20.25,
                letterSpacing: -0.06,
                textAlign: 'left',
              },
              textStyle,
            ]}
          >
            {shownText}
          </Animated.Text>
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
        {/* Mascot below the bubble — eyes track the current target, the arm
            points at it while its rect exists, and the sparkle burst fires on
            gate completion (§5.5). */}
        <View style={{ marginTop: 14 }}>
          <Mascot
            pose={pose}
            size={92}
            lookAt={lookAt}
            pointAt={aimRect ? lookAt : null}
            sparkle={reacting}
          />
        </View>
      </Animated.View>

      {/* Bottom controls — hint pill, progress bar, then the button row,
          pinned ABOVE the TabBar. */}
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: tabAreaH + 16,
        }}
      >
        {/* Idle hint for the live gate (§4.4 gate.hint, ~8s). */}
        {gateLive && hintVisible && current.gate && (
          <Animated.View
            entering={FadeIn.duration(MOTION.duration.fast)}
            exiting={FadeOut.duration(120)}
            style={{
              alignSelf: 'center',
              marginBottom: 12,
              marginHorizontal: 24,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.borderHi,
              borderRadius: 12,
              paddingVertical: 9,
              paddingHorizontal: 14,
            }}
          >
            <Text
              style={{
                fontSize: 12,
                color: colors.text,
                fontFamily: fonts.regular,
                fontWeight: '600',
                lineHeight: 17,
                textAlign: 'center',
              }}
            >
              {current.gate.hint}
            </Text>
          </Animated.View>
        )}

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

        {/* Button row: "Skip this step" always present (§4.6, even on gates);
            Next/Finish only when the step is informational or degraded. */}
        <View
          style={{
            marginTop: 14,
            marginHorizontal: 18,
            flexDirection: 'row',
            gap: 8,
            alignItems: 'center',
          }}
        >
          <Pressable
            onPress={tutorial.skipStep}
            hitSlop={6}
            style={{
              flex: showNext ? undefined : 1,
              backgroundColor: 'rgba(255,255,255,0.1)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.18)',
              borderRadius: 12,
              paddingVertical: 12,
              paddingHorizontal: 18,
              minHeight: 44,
              alignItems: 'center',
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
              Skip this step
            </Text>
          </Pressable>
          {showNext && (
            <Pressable
              onPress={tutorial.next}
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
          )}
        </View>
      </View>

      {/* Skip-tour confirm sheet (§4.6). Rendered last so it sits above every
          other tour element. Solid dark scrim per house modal style. */}
      {confirmOpen && (
        <View
          pointerEvents="auto"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        >
          <Animated.View
            entering={FadeIn.duration(MOTION.duration.fast)}
            exiting={FadeOut.duration(120)}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(0,0,0,0.85)',
            }}
          >
            <Pressable
              style={{ flex: 1 }}
              onPress={() => setConfirmOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Keep touring"
            />
          </Animated.View>
          <Animated.View
            entering={SlideInDown.springify().damping(18).mass(0.9)}
            style={{
              position: 'absolute',
              left: 12,
              right: 12,
              bottom: insets.bottom + 12,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.borderHi,
              borderRadius: 20,
              padding: 20,
            }}
          >
            <Text
              style={{
                fontSize: 20,
                fontWeight: '800',
                fontFamily: fonts.bold,
                letterSpacing: -0.5,
                color: colors.text,
              }}
            >
              Skip the tour?
            </Text>
            <Text
              style={{
                marginTop: 6,
                fontSize: 12.5,
                lineHeight: 19.5,
                fontFamily: fonts.regular,
                color: colors.mutedHi,
              }}
            >
              You can start it again anytime from Profile.
            </Text>
            <View style={{ marginTop: 16, flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={() => setConfirmOpen(false)}
                style={{
                  flex: 1,
                  backgroundColor: 'rgba(255,255,255,0.08)',
                  borderWidth: 1,
                  borderColor: 'rgba(255,255,255,0.16)',
                  borderRadius: 12,
                  paddingVertical: 14,
                  minHeight: 48,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  style={{
                    fontSize: 14,
                    color: colors.text,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                  }}
                >
                  No
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setConfirmOpen(false);
                  tutorial.skip();
                }}
                style={{
                  flex: 1,
                  backgroundColor: colors.em,
                  borderRadius: 12,
                  paddingVertical: 14,
                  minHeight: 48,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  style={{
                    fontSize: 14,
                    color: '#000',
                    fontWeight: '800',
                    fontFamily: fonts.bold,
                  }}
                >
                  Yes, skip
                </Text>
              </Pressable>
            </View>
          </Animated.View>
        </View>
      )}
    </View>
  );
}
