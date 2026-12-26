// components/TourOverlay.tsx — wires scrim + card into the spotlight tour
// (TOUR_SPEC_V2 §1, §2, §6 stage 4). Replaces InteractiveTutorial.tsx.
//
// Exactly three things render (spec §1): the scrim with its hole, the caption
// card docked to one edge, and the chrome inside that card. The overlap rules
// v1 broke are enforced structurally here:
//   - the card's dock edge is DERIVED from the hole (§1.2): hole in the top
//     half → card bottom, hole in the bottom half → card top; no hole → bottom;
//     wheel steps force top. Card and hole can't share an edge, so they can't
//     collide.
//   - a hole that crowds both edges docks the card bottom and shrinks the
//     hole padding instead of letting them touch (§1.2).
//   - no hole renders before its target registers a measured rect (§2.4);
//     2s without one degrades the step to informational — card only, Next
//     enabled, gate waived (§2.6).
//   - off-screen / edge-hugging targets are scrolled into view first (§2.5).
//   - wheel-gate steps (3 + 5) never block touches — the scrim is visual
//     only for the ENTIRE step, so the More hold·drag·release always reaches
//     the real screen; while the wheel is up the scrim additionally fades
//     out and the top-docked card holds the hint (§4).
//
// One mascot on screen, ever (§2.1): lib/tourFlags.ts tells MascotCorner and
// the Home empty-state to hide while the tour runs; on the corner-mascot step
// the corner stays and the CARD's jar hides instead.
//
// Resume: the live step persists ('tourStep', per account); quitting mid-tour resumes at
// the same step. 'tourDone' marks completion; Profile's "Retake tutorial"
// calls useTour().start() to run it again.
//
// Auto-start (his 11-28 call, the 3-step tour): Home calls autoStart() once a
// first-week user is on Home with nothing on top of it (no sheet, no paywall,
// no workout). Never by itself from here: only Home knows its own sheets.

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { View, useWindowDimensions } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import TourScrim from './TourScrim';
import TourCard from './TourCard';
import { usePersistentState } from '../lib/storage';
import { goTab, isTabPath } from '../lib/navigation';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { haptic } from '../lib/haptics';
import { setTourEventsActive, subscribeTourEvents } from '../lib/tourEvents';
import {
  registerTourTarget,
  requestTourRemeasure,
  requestTourScrollTo,
  subscribeTourTarget,
  TOUR_SCROLL_EDGE_PT,
  TOUR_TARGET_TIMEOUT_MS,
  type TargetRect,
} from '../lib/tourTargets';
import { setTourFlags } from '../lib/tourFlags';
import { TOUR_STEPS, TOUR_STEP_COUNT, type TourStep } from '../lib/tourSteps';

// Staleness canary: shows up in the Metro terminal the moment a device runs
// THIS bundle. Bump the tag when chasing "did my phone actually update?".
if (__DEV__) console.log('[tour] bundle marker: v7-dockdata-settleholes');

// Crowding rule (§1.2): a hole this close to BOTH edges forces dock-bottom
// with shrunken padding rather than letting the card overlap it.
const CROWD_EDGE_PT = 170;

// No hole renders until this long after step entry — the screen has to stop
// moving before any measurement is worth painting, and validating samples
// (paired rects, stability windows) kept losing to layouts that are
// stable-but-wrong while content above the target is still settling. Routed
// steps get the longer window (navigation transition + screen settle). The
// scrim stays SOLID, no hole, until the deadline. A slightly late hole is
// fine; a wrong hole is not.
const HOLE_SETTLE_MS = 450;
const HOLE_SETTLE_ROUTED_MS = 800;

type TourValue = {
  active: boolean;
  step: number; // 1..TOUR_STEP_COUNT while active, 0 otherwise
  totalSteps: number;
  start: () => void;
  /** Home's first-week auto-start: runs (or resumes) the tour once, unless it's done. */
  /** `logged`: their first log is already in (made on onboarding's Your plan, E3), so step 1, which
   *  points them at the card marked LOG THIS, is left out. */
  autoStart: (logged?: boolean) => void;
  next: () => void;
  skipStep: () => void;
  skip: () => void; // immediate end (no confirm) — confirm lives in the card
};

const TourContext = createContext<TourValue | null>(null);

export function useTour(): TourValue {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error('useTour must be used within <TourProvider>');
  return ctx;
}

export function TourProvider({ children }: { children: React.ReactNode }) {
  const [step, setStep] = useState(0);

  // Per account, like the other first-run flags: a second account on the phone gets its own
  // tour, and a half-finished one never carries over to another account.
  const { userId, hydrated: userHydrated } = useLocalUserId();
  const [tourDone, setTourDone, doneHydrated] = usePersistentState<boolean>(scopedKey('tourDone', userId), false);
  const [resumeStep, setResumeStep, resumeHydrated] = usePersistentState<number>(scopedKey('tourStep', userId), 0);

  const active = step > 0 && step <= TOUR_STEP_COUNT;
  const autoStartedRef = useRef(false);

  // Another account: whatever tour was running or started belonged to the last one.
  useEffect(() => {
    autoStartedRef.current = false;
    setStep(0);
  }, [userId]);

  // Emit sites are hard no-ops unless this flag is up.
  useEffect(() => {
    setTourEventsActive(active);
    return () => setTourEventsActive(false);
  }, [active]);

  // One-mascot rule + wheel-nav suppression: surfaces read these flags.
  useEffect(() => {
    const stepNow = active ? TOUR_STEPS[step - 1] : undefined;
    const cornerStep = active && stepNow?.target === 'mascot:corner';
    const suppressWheelNav = active && !!stepNow?.suppressWheelNav;
    setTourFlags({ active, cornerStep, suppressWheelNav });
    return () => setTourFlags({ active: false, cornerStep: false, suppressWheelNav: false });
  }, [active, step]);

  // Persist the live step so quitting the app mid-tour resumes in place.
  useEffect(() => {
    if (active) setResumeStep(step);
  }, [active, step, setResumeStep]);

  const finish = useCallback(() => {
    setTourDone(true);
    setResumeStep(0);
    setStep(0);
  }, [setTourDone, setResumeStep]);

  const value = useMemo<TourValue>(
    () => ({
      active,
      step,
      totalSteps: TOUR_STEP_COUNT,
      start: () => {
        autoStartedRef.current = true;
        setStep(1);
      },
      autoStart: (logged?: boolean) => {
        if (!userHydrated || !doneHydrated || !resumeHydrated || tourDone || autoStartedRef.current || step !== 0) return;
        autoStartedRef.current = true;
        const from = resumeStep >= 1 && resumeStep <= TOUR_STEP_COUNT ? resumeStep : 1;
        setStep(logged && from === 1 ? Math.min(2, TOUR_STEP_COUNT) : from);
      },
      next: () => setStep((s) => (s >= TOUR_STEP_COUNT ? (finish(), 0) : s + 1)),
      skipStep: () => setStep((s) => (s >= TOUR_STEP_COUNT ? (finish(), 0) : s + 1)),
      skip: finish,
    }),
    [active, step, finish, userHydrated, doneHydrated, resumeHydrated, tourDone, resumeStep],
  );

  return <TourContext.Provider value={value}>{children}</TourContext.Provider>;
}

// ── The overlay ──────────────────────────────────────────────────────────────

export function TourOverlay() {
  const { active, step, next, skipStep, skip } = useTour();
  const router = useRouter();
  const pathname = usePathname();
  const { width: winW, height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const stepDef: TourStep | null = active ? TOUR_STEPS[step - 1] : null;

  // Coordinate-space anchor. Targets register measureInWindow rects, and
  // "window" does not reliably share an origin with this overlay on every
  // platform (Android's window can exclude the status bar; edge-to-edge and
  // soft-nav setups shift it again). The overlay measures ITSELF with the
  // same API and renders every rect relative to its own origin — whatever
  // global offset exists cancels out. Web: origin is (0,0) and this is a
  // no-op. Falls back to window dims until the first measure lands.
  const rootRef = useRef<View>(null);
  const [origin, setOrigin] = useState({ x: 0, y: 0, w: winW, h: winH });
  const measureOrigin = useCallback(() => {
    rootRef.current?.measureInWindow((x, y, w, h) => {
      if (!Number.isFinite(x) || !Number.isFinite(y) || w <= 0 || h <= 0) return;
      setOrigin((prev) =>
        Math.abs(prev.x - x) < 0.5 &&
        Math.abs(prev.y - y) < 0.5 &&
        Math.abs(prev.w - w) < 0.5 &&
        Math.abs(prev.h - h) < 0.5
          ? prev
          : { x, y, w, h },
      );
    });
  }, []);
  const screenW = origin.w;
  const screenH = origin.h;

  const [holeWin, setHoleWin] = useState<TargetRect | null>(null);
  // The rect everything downstream consumes — overlay-local space.
  const hole: TargetRect | null = holeWin
    ? { x: holeWin.x - origin.x, y: holeWin.y - origin.y, width: holeWin.width, height: holeWin.height, radius: holeWin.radius }
    : null;
  const [degraded, setDegraded] = useState(false);
  const [wheelUp, setWheelUp] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  // One scroll request per step — a rect that stays edge-bound after its own
  // screen scrolled it is as good as it gets; don't loop.
  const scrolledRef = useRef(false);

  // ── Step entry: reset, navigate, watch the target ──────────────────────────
  useEffect(() => {
    if (!stepDef) return;
    setHoleWin(null);
    setDegraded(false);
    setConfirming(false);
    setWheelUp(false);
    scrolledRef.current = false;
    measureOrigin();

    const navigated = !!stepDef.route && pathnameRef.current !== stepDef.route;
    if (navigated && stepDef.route) {
      // Never replace (it stacked a second copy of the app). goTab: a tab switch inside the tabs,
      // dismissTo from a screen above them (Profile's Retake tutorial). Every step is a tab route.
      if (isTabPath(stepDef.route)) goTab(stepDef.route);
      else router.push(stepDef.route as never);
    }

    const targetId = stepDef.target;
    if (!targetId) return;

    // LATE HOLES, NEVER WRONG ONES. No validation of samples — the screen
    // is simply given a fixed settle window after step entry (longer when
    // the step navigated), during which the scrim renders solid with no
    // hole. At the deadline the freshest post-entry rect wins; if none has
    // arrived yet, the first one after the deadline renders immediately.
    // The registry cache is never consulted. After the first accepted rect,
    // samples apply as they come (live scroll/layout tracking corrects any
    // late shift).
    let gotFresh = false;
    let accepted = false;
    let pendingRect: TargetRect | null = null;
    let deadlinePassed = false;
    const acceptRect = (rect: TargetRect) => {
      accepted = true;
      pendingRect = null;
      setHoleWin(rect);
      setDegraded(false);
    };
    const unsub = subscribeTourTarget(targetId, (rect) => {
      if (!rect) {
        // Target left the tree — drop the hole and wait out a fresh one.
        accepted = false;
        pendingRect = null;
        setHoleWin(null);
        return;
      }
      gotFresh = true;
      if (accepted) {
        setHoleWin(rect);
        return;
      }
      if (deadlinePassed) {
        acceptRect(rect);
        return;
      }
      pendingRect = rect;
    });
    const settleTimer = setTimeout(
      () => {
        deadlinePassed = true;
        if (pendingRect) acceptRect(pendingRect);
        // The screen may have settled after the last sample arrived —
        // measure once more at the deadline; the accepted-passthrough
        // corrects within a frame if anything moved.
        requestTourRemeasure(targetId);
      },
      navigated ? HOLE_SETTLE_ROUTED_MS : HOLE_SETTLE_MS,
    );
    // Layout may have shifted since the last onLayout (banner collapse,
    // async content above the target) — ask the owning surface to re-measure
    // now and again as entry navigation/transitions settle. Device layouts
    // settle slower than web, hence the second, late retry.
    requestTourRemeasure(targetId);
    const remeasureTimer = setTimeout(() => requestTourRemeasure(targetId), 400);
    // Mid retry pairs with the 400ms one so a post-transition rect gets its
    // confirming twin quickly (accept at ~700ms instead of waiting out the
    // stability window).
    const remeasureTimerMid = setTimeout(() => requestTourRemeasure(targetId), 700);
    const remeasureTimerLate = setTimeout(() => requestTourRemeasure(targetId), 1300);
    // §2.6 — no FRESH measurement in 2s → drop the hole, keep the card,
    // allow normal advance. Checks the fresh flag, not the cache: a stale
    // cache entry must not keep a gated step armed with no visible hole.
    // (A later registration un-degrades via the subscription.)
    const timer = setTimeout(() => {
      if (!gotFresh) setDegraded(true);
    }, TOUR_TARGET_TIMEOUT_MS);

    return () => {
      unsub();
      clearTimeout(settleTimer);
      clearTimeout(timer);
      clearTimeout(remeasureTimer);
      clearTimeout(remeasureTimerMid);
      clearTimeout(remeasureTimerLate);
    };
    // step identity is the real dependency; stepDef derives from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, active]);

  // ── §2.5 auto-scroll: rect off-screen or within 80pt of an edge ────────────
  useEffect(() => {
    if (!stepDef?.target || !hole || scrolledRef.current) return;
    const offTop = hole.y < insets.top + TOUR_SCROLL_EDGE_PT;
    const offBottom = hole.y + hole.height > screenH - TOUR_SCROLL_EDGE_PT;
    const offScreen = hole.y + hole.height < 0 || hole.y > screenH;
    // Tab-bar and corner targets live at fixed screen positions — "near the
    // bottom edge" is their home, not a reason to scroll.
    const scrollable = stepDef.target.startsWith('home:');
    if (!scrollable) return;
    if (offScreen || offTop || offBottom) {
      scrolledRef.current = true;
      requestTourScrollTo(stepDef.target);
    }
  }, [hole, stepDef, insets.top, screenH]);

  // ── Gate + wheel events ─────────────────────────────────────────────────────
  // A satisfied gate advances IMMEDIATELY — no stamp ceremony. The old 1.1s
  // linger held the card (and the outgoing step's hole) on screen after the
  // user had already done the thing.
  useEffect(() => {
    if (!stepDef) return;
    const gate = stepDef.gate;
    let satisfied = false;
    return subscribeTourEvents((event, payload) => {
      if (event === 'wheel:opened') setWheelUp(true);
      if (event === 'wheel:closed') setWheelUp(false);
      if (!gate || satisfied || degraded) return;
      if (event !== gate.event) return;
      if (gate.match && !gate.match(payload as never)) return;
      satisfied = true;
      haptic('success');
      next();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, degraded]);

  if (!active || !stepDef) return null;

  // ── Dock rule (§1.2) — declared per step; derived only as fallback ─────────
  // Every targeted step carries dockOverride (target positions are known a
  // priori), so the card paints at its final dock on the step's FIRST frame
  // and never re-docks when the measured rect lands. The derived branch
  // below remains for no-target and degraded renders.
  const showHole = !!stepDef.target && !!hole && !degraded;
  let pad = 8;
  let dock: 'top' | 'bottom';
  if (stepDef.dockOverride) {
    dock = stepDef.dockOverride;
  } else if (!showHole) {
    dock = 'bottom';
  } else {
    const crowdTop = hole!.y < CROWD_EDGE_PT;
    const crowdBottom = hole!.y + hole!.height > screenH - CROWD_EDGE_PT;
    if (crowdTop && crowdBottom) {
      dock = 'bottom';
      pad = 4;
    } else {
      const holeCenterY = hole!.y + hole!.height / 2;
      dock = holeCenterY > screenH / 2 ? 'top' : 'bottom';
    }
  }

  // Arm aim: from the card's jar toward the hole (stage 6 wiring).
  const cornerStep = stepDef.target === 'mascot:corner';
  let pointAt: { x: number; y: number } | null = null;
  if (showHole && !cornerStep) {
    const jarX = 16 + 26;
    const jarY = dock === 'top' ? insets.top + 110 : screenH - Math.max(insets.bottom, 10) - 120;
    const dx = hole!.x + hole!.width / 2 - jarX;
    const dy = hole!.y + hole!.height / 2 - jarY;
    const mag = Math.hypot(dx, dy) || 1;
    pointAt = { x: dx / mag, y: dy / mag };
  }

  const gated = !!stepDef.gate && !degraded;
  // Wheel-gate steps (none in the 3-step tour; kept for gates): the scrim must never block touches — not
  // merely once the wheel opens. The gate needs a hold·drag·release starting
  // on the real More button; any pre-open blocker (worst case: the
  // full-screen one while tab:more hasn't registered) deadlocks the step.
  const wheelGateStep = stepDef.gate?.event === 'wheel:released';

  return (
    <View
      ref={rootRef}
      onLayout={measureOrigin}
      collapsable={false}
      style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 1000 }}
      pointerEvents="box-none"
    >
      <TourScrim
        hole={showHole ? hole : null}
        // A target that reports its own corner (the lit card) gets a hole of the same shape: its
        // radius plus the padding, so the cut stays concentric with the card.
        holeRadius={showHole && hole?.radius != null ? hole.radius + pad : (stepDef.holeRadius ?? 14)}
        pad={pad}
        suppressed={wheelUp}
        blockTouches={!wheelGateStep}
        onSeated={() => haptic('tick')}
        width={screenW}
        height={screenH}
      />
      <TourCard
        // No key: the card's own [dock] effect re-runs the extrude animation
        // on dock flips. Re-keying remounted the whole card per flip — more
        // removed subtrees for new-arch to reparent into ghost buttons (see
        // the content note in TourCard).
        dock={dock}
        stepIndex={step - 1}
        stepCount={TOUR_STEP_COUNT}
        body={confirming ? 'End the tour here? You can retake it anytime from Settings.' : stepDef.body}
        pose={confirming ? 'worried' : stepDef.pose}
        pointAt={pointAt}
        gated={gated}
        hint={stepDef.gate?.hint ?? null}
        hideMascot={cornerStep && !confirming}
        confirming={confirming}
        onConfirmEnd={skip}
        onCancelEnd={() => setConfirming(false)}
        onNext={() => {
          haptic('light');
          next();
        }}
        onSkipStep={() => {
          haptic('light');
          skipStep();
        }}
        onSkipTour={() => {
          haptic('light');
          setConfirming(true);
        }}
      />
    </View>
  );
}

// Dev-only escape hatch used by the test harness: clears a stuck target so
// degraded-path behaviour can be exercised deliberately.
export function __clearTourTargetForTest(id: Parameters<typeof registerTourTarget>[0]) {
  if (__DEV__) registerTourTarget(id, null);
}
