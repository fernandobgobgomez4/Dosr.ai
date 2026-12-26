// Gym Mode (lab 1CfX6NX964xFnL4acuPtYA, verified round 7, 11-17). A full-screen layer over the
// running app (never a new screen, so Home never remounts): one lift at a time, the app's own
// loaders in the middle, one tap on Done per set, rest starts by itself, the next set is loaded.
//
// Mounted once in app/_layout.tsx (GymHost). Leaving keeps the workout live: swipe the top bar
// down or tap ⌄, and the floating GymPill (above the tab bar) brings you back.
//
// Every component here is top-level on purpose: a component defined inside another is a new type
// each render, which remounts it and throws away its scroll (Fernando's "it restarts" bug class).
import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MOTION } from '../../lib/motion';
import { AccessibilityInfo, AppState, Image, Keyboard, Modal, ScrollView, Text, View } from 'react-native';
import { AppTextInput } from '../Input';
import Animated, { FadeInDown, FadeOut, SlideInRight, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { SheetGrip, SheetRoot, useSheetDrag } from '../SheetDrag';
import { RestPill } from '../lifts/RestPill';
import { useBottomChromeHidden } from '../Mascot';
import { useKumaWearing } from '../KumaCloset';
import { outfitArt } from '../../lib/kumaArt';
import { Btn, Chip, IconBtn, inkOn, useKit, useOnAccent } from '../nutrition/kit';
import { useTheme, useNeutralTheme, PartScope } from '../../lib/ThemeContext';
import { fonts, partColors, partFill, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useLiftSessions, usePrefs, useGymSetup, useBodyLogs } from '../../lib/AppDataContext';
import { useLocalUserId, scopedKey } from '../../lib/localUserId';
import { LIFT_EQUIP_LABEL, LIFT_EXERCISES, beatsPR, estimate1RM, priorBest1RM, type LiftExercise } from '../../lib/lifts';
import { liftAnim } from '../../lib/liftAnim';
import { routeFor } from '../../lib/liftLoaders';
import { fmtClock, secondsLeft, useRest } from '../../lib/restTimer';
import { dayName, isRestDay, isStarter, liftsFor, nextDay, splitName, starterRests, type DayKey } from '../../lib/gymPlan';
import { swapOptions } from '../../lib/liftSwap';
import {
  closeSummary,
  currentSet,
  doneSets,
  expired,
  flushGym,
  gymState,
  hydrateGym,
  minimizeGym,
  nextOpenLift,
  openGym,
  sameGymBrief,
  selGymBrief,
  totalSets,
  useGym,
  useGymSelector,
  type GymState,
  type GymWorkout,
} from '../../lib/gymSession';
import { GymLoader, LoaderNote, goStepFor } from './GymLoader';
import { roundWeight } from '../../lib/plates';
import { InSheet } from './InSheet';
import { CardioSheet } from '../lifts/CardioSheet';
import { EquipFilter } from '../lifts/EquipFilter';

import { canUndoSet, REPS_MAX, SETS_MAX, UNDO_SET_MS, useGymActions } from './useGymActions';
import { NumberDial } from './NumberDial';
import { SplitSetupSheet } from './SplitSetup';
import { useSheetView } from '../../lib/analytics';

import { TuckAway } from '../TuckAway';
import { KUMA_CLEAR } from '../../lib/kumaCorner';
/** Search words that keep the Cardio row in Add a lift (cardio isn't in the lift list itself). */
const CARDIO_WORDS = ['cardio', 'walk', 'walking', 'run', 'running', 'bike', 'cycling', 'incline', 'treadmill', 'row', 'rowing', 'stairs', 'stairmaster', 'elliptical', 'jog'];

// Built-in lifts by id, built once: the pill reads one name every second (C2 #27).
const BUILTIN_BY_ID = new Map(LIFT_EXERCISES.map((e) => [e.id, e]));

const LB = 2.20462;
/** A fix with no touch this long lets go by itself. */
const FIX_IDLE_MS = 8000;
const POSE = {
  towel: require('../../assets/mascot/bench-towel.png'),
  sip: require('../../assets/mascot/sip.png'),
  overhead: require('../../assets/mascot/overhead.png'),
  proud: require('../../assets/mascot/proud.png'),
  flex: require('../../assets/mascot/flex.png'),
};
type Pose = keyof typeof POSE;

/** Ink on a lift-colour fill, by contrast against that colour (E14), not by its name. */
function useOnLift() {
  const { accentKey } = useTheme();
  return inkOn(partFill(partColors(accentKey).lift)); // D5: lift fills stay #dc2626 (white ink 4.8:1)
}

function useUnits() {
  const { unitSystem } = usePrefs();
  const lb = unitSystem === 'imperial';
  const shown = (kg: number) => roundWeight(lb ? kg * LB : kg, lb ? 'lb' : 'kg');
  return { lb, unit: lb ? 'lb' : 'kg', shown };
}

// ─────────────────────────────────────────────────────────────────────────────
// Host: loads the account's workout, ends it 3 h after the last set, shows the layer.
// The host reads two slices, not the workout: a rep tap wakes only GymScreen (C2 #2).
const selShow = (s: GymState) => s.open && (!!s.workout || !!s.ended);
const selWorkoutId = (s: GymState) => s.workout?.id;
export function GymHost() {
  const { userId, hydrated } = useLocalUserId();
  const show = useGymSelector(selShow);
  const wid = useGymSelector(selWorkoutId);
  const { finish } = useGymActions();
  useEffect(() => {
    if (hydrated) hydrateGym(scopedKey('dosr_gym_workout', userId));
  }, [userId, hydrated]);
  // Edits are written up to 500 ms late; leaving the app (home button, app switcher, lock) writes
  // them now, so a kill from the background loses nothing.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s !== 'active' && flushGym());
    return () => sub.remove();
  }, []);
  // 3 h after the last set the workout wraps itself up (its sets are already saved; the plan moves on),
  // quietly: on a cold start, on coming back to the app, and while it sits open.
  // Only once the saved plan has loaded: finishing writes the plan, and a write before it loads
  // would replace the user's plan with the default (verifier, 11-17).
  const { hydrated: dataReady } = usePrefs();
  useEffect(() => {
    if (!dataReady) return;
    const check = () => {
      const w = gymState().workout;
      if (w && expired(w)) finish(w, true);
    };
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    const t = setInterval(check, 60_000);
    return () => {
      sub.remove();
      clearInterval(t);
    };
  }, [finish, wid, dataReady]);
  if (!show) return null;
  // Gym Mode wears lift red (C47, E20): chips, done sets, swap picks, the PR badge and its buttons.
  return (
    <PartScope part="lift">
      <GymScreen />
    </PartScope>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
type GymSheet = null | 'swap' | 'plan' | 'end' | 'pick' | 'add' | 'split' | 'cardio';
function GymScreen() {
  useSheetView('gym_mode');
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const g = useGym();
  const drag = useSheetDrag(() => (g.ended ? closeSummary() : minimizeGym()));
  // `hop` = this sheet replaced another open one (Plan → Add → back, Swap → Pick my own): it shows
  // in place instead of fading the scrim in and sliding up again (remount audit #4).
  const [{ name: sheet, hop }, setSheetState] = useState<{ name: GymSheet; hop: boolean }>({ name: null, hop: false });
  const setSheet = useCallback((next: GymSheet) => setSheetState((s) => ({ name: next, hop: s.name !== null && next !== null })), []);
  const w = g.workout;
  const openPlan = useCallback(() => setSheet('plan'), [setSheet]);
  const openSwap = useCallback(() => setSheet('swap'), [setSheet]);
  const openEnd = useCallback(() => setSheet('end'), [setSheet]);
  // Android back: an open sheet closes first; then Gym Mode minimises (never ends).
  const back = () => (sheet ? setSheet(sheet === 'pick' ? 'swap' : sheet === 'add' ? 'plan' : sheet === 'cardio' ? 'add' : null) : g.ended ? closeSummary() : minimizeGym());
  return (
    <Modal visible transparent animationType="slide" onRequestClose={back} statusBarTranslucent>
      <SheetRoot>
        <Animated.View style={[{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }, drag.style]}>
          <SheetGrip drag={drag} color={colors.borderHi}>
            {g.ended ? <SummaryTop /> : w ? <TopBar day={w.day} startedAt={w.startedAt} onPlan={openPlan} onEnd={openEnd} /> : null}
          </SheetGrip>
          {g.ended ? <Summary w={g.ended} /> : w ? <SetScreen w={w} onSwap={openSwap} /> : null}
          {w && sheet === 'swap' && <SwapSheet w={w} enter={!hop} onClose={() => setSheet(null)} onPickOwn={() => setSheet('pick')} />}
          {w && sheet === 'pick' && <PickSheet w={w} mode="swap" enter={!hop} onClose={() => setSheet(null)} onBack={() => setSheet('swap')} />}
          {w && sheet === 'add' && <PickSheet w={w} mode="add" enter={!hop} onClose={() => setSheet('plan')} onBack={() => setSheet('plan')} onCardio={() => setSheet('cardio')} />}
          {w && sheet === 'cardio' && <CardioSheet inline enter={!hop} onClose={() => setSheet(null)} onBack={() => setSheet('add')} />}
          {/* Plan stays mounted (hidden) under Add a lift, so it comes back at the same scroll (audit #1). */}
          {w && (sheet === 'plan' || sheet === 'add' || sheet === 'cardio') && <PlanSheet w={w} hidden={sheet !== 'plan'} enter={!hop} onClose={() => setSheet(null)} onEnd={() => setSheet('end')} onAdd={() => setSheet('add')} onSplit={() => setSheet('split')} />}
          {w && sheet === 'end' && <EndSheet w={w} enter={!hop} onClose={() => setSheet(null)} />}
          {sheet === 'split' && <SplitSetupSheet inline enter={!hop} onClose={() => setSheet(null)} />}
        </Animated.View>
      </SheetRoot>
    </Modal>
  );
}

// Memoised on the day and start time: an edit doesn't touch it, only its own clock does.
// End sits on the main screen in the lift colour (Alex 11-30: people couldn't find how to end); it
// opens the same End sheet as the Plan sheet, so one stray tap never ends a workout.
const TopBar = memo(function TopBar({ day, startedAt, onPlan, onEnd }: { day: DayKey; startedAt: number; onPlan: () => void; onEnd: () => void }) {
  const { colors } = useTheme();
  const { gymPlan } = useGymSetup();
  const lift = partColors(useTheme().accentKey).lift;
  const onLift = useOnLift();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const mins = Math.max(0, Math.floor((now - startedAt) / 1000));
  // Measured side widths (first frame: a safe guess, so the title never starts under End).
  const [leftW, setLeftW] = useState(120);
  const [rightW, setRightW] = useState(80);
  const side = Math.max(leftW, rightW);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACE.lg, paddingBottom: SPACE.md, minHeight: 44 + SPACE.md }}>
      {/* The sides keep their own widths; the title sits in a box inset by the wider side on both
          edges, so the clock stays centred and a long day name truncates instead of running under End. */}
      <View onLayout={(e) => setLeftW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
        <IconBtn name="chevD" label="Minimise Gym Mode. Your sets are saved." onPress={minimizeGym} />
        <Btn label="End" size="sm" kind="color" color={partFill(lift)} textColor={onLift} accessibilityLabel="End workout" onPress={onEnd} left={<Icon name="flag" size={14} color={onLift} strokeWidth={2.4} />} />
      </View>
      <View onLayout={(e) => setRightW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Btn label="Plan" size="sm" onPress={onPlan} left={<Icon name="menu" size={15} color={colors.white} strokeWidth={2.4} />} />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: SPACE.md, left: SPACE.lg + side + SPACE.sm, right: SPACE.lg + side + SPACE.sm, alignItems: 'center', justifyContent: 'center' }}>
        <Text numberOfLines={1} maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: lift }]}>{dayName(gymPlan, day)}</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.sm, color: colors.white, marginTop: 2, fontVariant: ['tabular-nums'] }}>{fmtClock(mins)}</Text>
      </View>
    </View>
  );
});

// ─────────────────────────────────────────────────────────────────────────────
function SetScreen({ w, onSwap }: { w: GymWorkout; onSwap: () => void }) {
  const { colors, accentKey } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C2 #8)
  const insets = useSafeAreaInsets();
  const lift = partColors(accentKey).lift;
  const { weights } = useBodyLogs();
  const { machineSetups, customExercises, gymPlan } = useGymSetup();
  const { unitSystem } = usePrefs();
  const { liftSessions } = useLiftSessions();
  const { all, logSet, undoSet, editSet, fixSet, setCount } = useGymActions();
  // Fixing a set already Done, the Log a lift sheet's edit-a-set (11-11): tap it on the ladder, the
  // loader and Reps take its numbers, Done reads "Update set N"; tap it again to let it go. Display units.
  // `at` = the last touch on the loader, Reps or Sets: 8 s with none and the fix lets go by itself, so a
  // stray tap on a ticked set can't turn the next Done into an Update (the Undo row's timer pattern).
  const [fix, setFix] = useState<{ k: number; display: number; reps: number; assist?: number; at: number } | null>(null);
  const fixK = fix?.k;
  const fixAt = fix?.at;
  useEffect(() => {
    if (fixK == null) return;
    const t = setTimeout(() => {
      setFix(null);
      AccessibilityInfo.announceForAccessibility(`Stopped fixing set ${fixK + 1}. Done logs your next set.`);
    }, FIX_IDLE_MS);
    return () => clearTimeout(t);
  }, [fixK, fixAt]);
  // A mistaken Done can be taken back for a few seconds (11-18). The app's Undo toast can't show over
  // this Modal (iOS), so the button lives here, beside the coach line.
  const [undoN, setUndoN] = useState<{ n: number; at: number } | null>(null);
  useEffect(() => {
    if (undoN == null) return;
    const t = setTimeout(() => setUndoN(null), UNDO_SET_MS);
    return () => clearTimeout(t);
  }, [undoN]);
  const { shown, unit } = useUnits();
  const L = w.lifts[w.li];
  const i = currentSet(w);
  const s = i >= 0 ? L.sets[i] : L.sets[L.sets.length - 1];
  const ex = all.find((e) => e.id === L.exerciseId);
  const anim = liftAnim(L.exerciseId);
  const display = fix ? fix.display : shown(s.kg);
  const reps = fix ? fix.reps : s.reps;
  const kgNow = fix ? (unit === 'lb' ? fix.display / LB : fix.display) : s.kg;
  const prior = useMemo(
    () => priorBest1RM(liftSessions, L.exerciseId, [L.sessionId]),
    [liftSessions, L.exerciseId, L.sessionId],
  );
  const pr = beatsPR(prior, estimate1RM(kgNow, reps));
  const lastRef = useMemo(() => {
    const sx = liftSessions.filter((x) => x.exerciseId === L.exerciseId && x.id !== L.sessionId && x.date < w.date).sort((a, b) => b.date.localeCompare(a.date))[0];
    return sx;
  }, [liftSessions, L.exerciseId, L.sessionId, w.date]);
  const lastTopKg = lastRef ? Math.max(...lastRef.sets.map((x) => x.weight)) : null;
  const bw = useMemo(() => {
    const e = weights.slice().sort((a, b) => a.date.localeCompare(b.date)).pop();
    return e ? shown(e.kg) : null;
  }, [weights, shown]);
  const step = goStepFor(L.exerciseId, unitSystem, machineSetups, customExercises);
  const assisted = routeFor(ex, machineSetups[L.exerciseId]?.loader).loader === 'assisted';
  const lastAssist = lastRef ? lastRef.sets.reduce<number | undefined>((b, x) => (x.assist != null && (b == null || x.assist < b) ? x.assist : b), undefined) : undefined;
  // Go ↑ lands on a weight the loader can make (91.9 kg + 2.5 → 92.5, not 94.4).
  const goTo = (from: number) => Math.round((Math.floor(from / step + 1e-6) * step + step) * 100) / 100;
  // "Last time" Load / Go on an assisted lift: straight to the set, as before (no PR-pace line); into the
  // fix when one is open.
  const loadAssist = (a: number) => {
    const d = bw != null ? Math.max(0, Math.round((bw - a) * 10) / 10) : null;
    if (fix) setFix((f) => f && { ...f, assist: a, ...(d != null ? { display: d } : {}), at: Date.now() });
    else {
      editSet({ assist: a });
      if (d != null) editSet({ display: d });
    }
  };
  const isBw = ex?.equip === 'bw';
  const fw = (kg: number) => (isBw ? (kg > 0 ? `+${shown(kg)}` : 'BW') : `${shown(kg)}`);
  // One rule with Done (lib/gymSession nextOpenLift): after this lift, wrapping to the top.
  const nextIdx = nextOpenLift(w);
  const lastLift = nextIdx < 0;
  const lastSet = lastLift && L.sets.filter((x) => !x.done).length === 1;
  const nextLift = nextIdx >= 0 ? w.lifts[nextIdx] : undefined;
  const cues = anim?.cues ?? [];
  const cue = cues.length ? cues[Math.max(0, i) % cues.length] : null;
  const delta = lastTopKg == null ? 'new' : roundWeight(display - shown(lastTopKg), unit);
  const [coach, setCoach] = useState<{ pose: Pose; line: string; key: number } | null>(null);
  // His proud pose wears the chosen outfit (E10: same framing as proud.png); towel, sip, overhead, flex stay plain until their art exists.
  const proudArt = outfitArt(useKumaWearing(), 'proud');
  const rest = useRest();

  // Rest's up: the panda says so once per rest.
  const toldRef = useRef<number | null>(null);
  useEffect(() => {
    if (!rest || gymPlan.coach === false) return;
    const ms = rest.endsAt - Date.now();
    const t = setTimeout(() => {
      if (toldRef.current === rest.endsAt) return;
      toldRef.current = rest.endsAt;
      say('overhead', "Rest's up. Back under the bar.");
    }, Math.max(0, ms));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rest?.endsAt, gymPlan.coach]);
  const say = (pose: Pose, line: string) => {
    if (gymPlan.coach === false) return;
    setCoach({ pose, line, key: Date.now() });
  };
  useEffect(() => {
    // The line's 3.4 s only starts once Undo has given the row back, so a PR line is always seen.
    if (!coach || undoN != null) return;
    const t = setTimeout(() => setCoach(null), 3400);
    return () => clearTimeout(t);
  }, [coach, undoN]);

  // One set per tap: a double-tap (or a bounce) inside 600 ms logs once.
  const doneAt = useRef(0);
  // A new lift slides in at the top, not at the old lift's scroll offset (C2 #26). Scroll only: the
  // screen itself stays mounted.
  const scrollRef = useRef<ScrollView>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [L.exerciseId, w.li]);
  // The assisted box's "commit what's typed", and whether Done was refused for want of a body weight.
  const bwCommit = useRef<(() => number | null) | null>(null);
  const [needBw, setNeedBw] = useState(false);
  // A refused Done on one lift must not leave the red line up on the next.
  useEffect(() => {
    setNeedBw(false);
    setFix(null); // a fix belongs to the lift it was opened on
  }, [L.exerciseId, w.li]);
  const tapDone = () => {
    if (i < 0) return;
    if (Date.now() - doneAt.current < 600) return;
    // Done doesn't blur the body-weight box, so commit what's typed first (C2 #1 verify): logging
    // before that stored this set at 0 and let the late blur edit the next set's load.
    let bwNow: number | undefined;
    if (assisted && bw == null) {
      const d = bwCommit.current?.() ?? null;
      Keyboard.dismiss();
      if (d == null) {
        // No believable body weight: no set. The line above Done says what's missing.
        haptic('error');
        setNeedBw(true);
        return;
      }
      bwNow = unit === 'lb' ? d / LB : d;
    }
    setNeedBw(false);
    doneAt.current = Date.now();
    const name = ex?.l ?? 'Lift';
    const r = logSet(bwNow);
    setUndoN(r.finished ? null : { n: i + 1, at: Date.now() }); // a new object per Done restarts the 5 s
    if (r.finished) return;
    if (r.pr) say('proud', `New best on ${name}.`);
    else if (r.liftDone) {
      const nw = gymState().workout;
      const nx = nw ? all.find((e) => e.id === nw.lifts[nw.li].exerciseId) : undefined;
      say('proud', `${name} done. ${nx?.l ?? 'Next lift'} is up.`);
    } else say(i % 2 ? 'sip' : 'towel', i % 2 ? `Sip some water. Set ${i + 2} is ready.` : `Breathe. ${fw(s.kg)} × ${s.reps} is loaded.`);
  };
  const setWeight = (d: number) => {
    if (fix) {
      setFix((f) => f && { ...f, display: d, at: Date.now() });
      return;
    }
    const wasPr = pr;
    editSet({ display: d });
    if (!wasPr && prior > 0 && estimate1RM(isNaN(d) ? 0 : d / (unit === 'lb' ? LB : 1), s.reps) > prior) say('overhead', 'That beats your best. PR pace.');
  };
  function setAssist(a: number) {
    if (fix) setFix((f) => f && { ...f, assist: a, at: Date.now() });
    else editSet({ assist: a });
  }
  // Reps: the set being fixed, else this set and every set after it (today only, never the plan).
  const bumpReps = (d: number) => {
    haptic('tick');
    if (fix) setFix((f) => f && { ...f, reps: Math.max(1, f.reps + d), at: Date.now() });
    else editSet({ reps: s.reps + d });
  };
  const tapSet = (k: number) => {
    haptic('tick');
    const x = L.sets[k];
    if (fix?.k === k || !x?.done) {
      setFix(null);
      return;
    }
    setFix({ k, display: shown(x.kg), reps: x.reps, ...(x.assist != null ? { assist: shown(x.assist) } : {}), at: Date.now() });
  };
  // The app's toast can't show over this Modal (see Undo), so a refused fix says so above Done.
  const [fixFailed, setFixFailed] = useState<number | null>(null);
  useEffect(() => {
    if (fixFailed == null) return;
    const t = setTimeout(() => setFixFailed(null), 4000);
    return () => clearTimeout(t);
  }, [fixFailed]);
  const bumpSets = (d: 1 | -1) => {
    haptic('tick');
    setCount(w.li, w.day, d, false);
    setFix((f) => f && { ...f, at: Date.now() });
  };
  const saveFix = () => {
    if (!fix) return;
    if (!fixSet(fix.k, fix)) {
      haptic('error');
      setFixFailed(fix.k);
    }
    setFix(null);
  };
  // GymLoader is memoised (C2 #2): it gets callbacks that never change identity and a note that only
  // changes with what it shows, so a rep tap doesn't redraw the plates, pins or dumbbells. The
  // callback always runs this render's setWeight (the ref is refreshed after every render).
  const setWeightRef = useRef(setWeight);
  const setAssistRef = useRef(setAssist);
  useLayoutEffect(() => {
    setWeightRef.current = setWeight;
    setAssistRef.current = setAssist;
  });
  const onLoaderWeight = useCallback((d: number) => setWeightRef.current(d), []);
  const onLoaderAssist = useCallback((a: number) => setAssistRef.current(a), []);
  const loaderNote = useMemo(
    () => <View style={{ alignItems: 'flex-end', gap: SPACE.sm }}><LoaderNote pr={pr} est={0} unit={unit} />{!pr && <DeltaTag delta={delta} unit={unit} />}</View>,
    [pr, unit, delta],
  );

  return (
    <>
      <ScrollView ref={scrollRef} contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingBottom: SPACE.lg, gap: SPACE.md }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <LiftPips pips={w.lifts.map((l, k) => (k === w.li || l.sets.every((x) => x.done) ? '1' : '0')).join('')} li={w.li} set={Math.max(0, i)} sets={L.sets.length} color={lift} />
        <Animated.View key={`${L.exerciseId}:${w.lifts.filter((x, k) => k < w.li && x.exerciseId === L.exerciseId).length}`} entering={SlideInRight.duration(MOTION.duration.nav)} style={{ gap: SPACE.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.md }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: lift }]}>{LIFT_EQUIP_LABEL[ex?.equip ?? ''] ?? ex?.equip}</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, lineHeight: 31, fontFamily: fonts.black, color: colors.white, letterSpacing: -1.1, marginTop: SPACE.xs }}>{ex?.l ?? 'Lift'}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs, marginTop: SPACE.sm }}>
                {(anim?.muscles ?? [ex?.muscle ?? '']).slice(0, 4).map((m) => (
                  <View key={m} style={{ backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, borderRadius: RADIUS.sm, paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, color: colors.emHi }}>{m}</Text>
                  </View>
                ))}
              </View>
            </View>
            <Btn label="Swap" size="sm" onPress={onSwap} style={{ marginTop: SPACE.lg }} left={<Icon name="rotate" size={14} color={colors.white} strokeWidth={2.4} />} />
          </View>

          <SetLadder w={w} lift={lift} fw={fw} fixing={fix?.k ?? null} onTap={tapSet} />

          <GymLoader
            exerciseId={L.exerciseId}
            weight={display}
            assist={fix ? fix.assist : s.assist != null ? shown(s.assist) : undefined}
            bodyWeight={bw}
            note={loaderNote}
            onWeight={onLoaderWeight}
            onAssist={onLoaderAssist}
            bwCommitRef={bwCommit}
          />

          <View style={{ borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: RADIUS.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: SPACE.sm, paddingLeft: SPACE.lg, paddingRight: SPACE.md }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: fix ? colors.em : colors.mutedHi, minWidth: 52 }]}>{fix ? `Set ${fix.k + 1}` : 'Reps'}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.lg }}>
                <IconBtn label={fix ? `One rep fewer on set ${fix.k + 1}` : 'One rep fewer'} onPress={() => bumpReps(-1)}><Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 20 /* own geometry: glyph inside the fixed IconBtn */, fontFamily: fonts.bold, color: colors.white }}>−</Text></IconBtn>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 30 /* own geometry: the reps number, read between sets; 28 shrinks it, 40 outgrows the ± row */, fontFamily: fonts.mono, fontWeight: '800', color: colors.white, minWidth: 44, textAlign: 'center', fontVariant: ['tabular-nums'] }}>{reps}</Text>
                <IconBtn label={fix ? `One rep more on set ${fix.k + 1}` : 'One rep more'} onPress={() => bumpReps(1)}><Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 20 /* own geometry: glyph inside the fixed IconBtn */, fontFamily: fonts.bold, color: colors.white }}>+</Text></IconBtn>
              </View>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi, minWidth: 52, textAlign: 'right' }}>{isBw ? `${reps} reps` : `${Math.round(display * reps).toLocaleString()} ${unit}`}</Text>
            </View>
            {/* Sets on this lift, today only (the plan sheet's ± also changes the plan). */}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: SPACE.sm, paddingLeft: SPACE.lg, paddingRight: SPACE.md, borderTopWidth: 1, borderTopColor: colors.border }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.mutedHi, minWidth: 52 }]}>Sets</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.lg }}>
                <IconBtn label="One set fewer today" onPress={() => bumpSets(-1)}><Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 20 /* own geometry: glyph inside the fixed IconBtn */, fontFamily: fonts.bold, color: colors.white }}>−</Text></IconBtn>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 30 /* own geometry: matches the reps number above */, fontFamily: fonts.mono, fontWeight: '800', color: colors.white, minWidth: 44, textAlign: 'center', fontVariant: ['tabular-nums'] }}>{L.sets.length}</Text>
                <IconBtn label="One set more today" onPress={() => bumpSets(1)}><Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 20 /* own geometry: glyph inside the fixed IconBtn */, fontFamily: fonts.bold, color: colors.white }}>+</Text></IconBtn>
              </View>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi, minWidth: 52, textAlign: 'right' }}>{L.sets.filter((x) => !x.done).length} left</Text>
            </View>
          </View>

          {lastRef && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed', borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingLeft: SPACE.md, paddingRight: SPACE.sm }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.mutedHi }]}>Last time</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, color: colors.text, fontFamily: fonts.mono, marginTop: 1 }}>{lastRef.sets.map((x) => `${fw(x.weight)}×${x.reps}`).join(' · ')}</Text>
              </View>
              <Pressable onPress={() => { haptic('tick'); if (assisted && lastAssist != null) loadAssist(shown(lastAssist)); else setWeight(shown(lastTopKg ?? 0)); }} hitSlop={6} style={{ minHeight: 36, paddingHorizontal: 10 /* own geometry: two-up beside the last-time line */, borderRadius: RADIUS.sm, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, color: colors.text }}>Load {assisted && lastAssist != null ? `−${shown(lastAssist)}` : fw(lastTopKg ?? 0)}</Text>
              </Pressable>
              <Pressable onPress={() => { haptic('tick'); if (assisted && lastAssist != null) loadAssist(Math.max(0, shown(lastAssist) - step)); else setWeight(goTo(shown(lastTopKg ?? 0))); }} hitSlop={6} style={{ minHeight: 36, paddingHorizontal: 10 /* own geometry: two-up beside the last-time line */, borderRadius: RADIUS.sm, backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, justifyContent: 'center' }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.extrabold, color: colors.em }}>Go {assisted && lastAssist != null ? `−${Math.max(0, shown(lastAssist) - step)}` : isBw ? `+${goTo(shown(lastTopKg ?? 0))}` : goTo(shown(lastTopKg ?? 0))} ↑</Text>
              </Pressable>
            </View>
          )}

          {cue && (
            <View style={{ borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.em }]}>Form cue · set {Math.max(0, i) + 1}</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: colors.text, marginTop: SPACE.xs, lineHeight: 18 }}>{cue}</Text>
            </View>
          )}
        </Animated.View>
      </ScrollView>

      <View style={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.md, paddingBottom: Math.max(20, insets.bottom + 8), gap: SPACE.sm, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg }}>
        <RestPill />
        {fixFailed != null && (
          <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi, textAlign: 'center' }}>
            {`Couldn't update set ${fixFailed + 1}. It changed since you logged it.`}
          </Text>
        )}
        {needBw && assisted && bw == null && (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.red, textAlign: 'center' }}>
            Enter your body weight above to log this set.
          </Text>
        )}
        <Btn
          kind="primary"
          size="xl"
          onPress={fix ? saveFix : tapDone}
          accessibilityLabel={fix ? `Update set ${fix.k + 1} to ${fix.display} ${isBw ? '' : unit} times ${fix.reps}` : `Done, set ${i + 1}, ${fw(s.kg)} ${isBw ? '' : unit} times ${s.reps}`}
          style={{ height: 60 }}
          left={<Icon name="check" size={20} color={onAccent} strokeWidth={3} />}
          label={fix ? `Update set ${fix.k + 1}` : lastSet ? `Done · last set` : `Done · set ${i + 1}`}
        />
        <View style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          {/* For 5 s after a Done, Undo takes this row (the coach line waits): it fits a small phone and
              sits under the thumb that just tapped Done. */}
          {undoN != null && canUndoSet() ? (
            <Btn
              label="Undo last set"
              size="sm"
              onPress={() => {
                setUndoN(null);
                setFix(null); // the set being fixed may be the one Undo takes back
                if (undoSet()) setCoach(null);
              }}
              accessibilityLabel={`Undo set ${undoN.n}: take it off and do it again`}
              style={{ height: 44 }}
              left={<Icon name="reply" size={14} color={colors.white} strokeWidth={2.4} />}
            />
          ) : coach ? (
            <Animated.View key={coach.key} entering={FadeInDown.duration(MOTION.duration.nav)} exiting={FadeOut.duration(MOTION.duration.fast)} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
              <View style={{ width: 40, height: 40, borderRadius: RADIUS.pill, overflow: 'hidden', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.borderHi }}>
                <Image source={coach.pose === 'proud' && proudArt ? proudArt : POSE[coach.pose]} style={{ position: 'absolute', left: -9, top: -3, width: 58, height: 58 }} />
              </View>
              <View style={{ backgroundColor: colors.cardHi, borderWidth: 1, borderColor: colors.borderHi, borderRadius: RADIUS.md, borderBottomLeftRadius: 4, paddingVertical: 6 /* own geometry: two lines fit the 44 row */, paddingHorizontal: SPACE.md, maxWidth: 290 }}>
                <Text numberOfLines={2} maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.white }}>{coach.line}</Text>
              </View>
            </Animated.View>
          ) : w.li === 0 && i === 0 && !rest ? (
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontFamily: fonts.regular }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.white, fontFamily: fonts.bold }}>Tap Done</Text> after each set. Rest starts by itself.
            </Text>
          ) : (
            <Text numberOfLines={1} maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi }}>
              {nextLift ? (
                <>Up next · <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.text, fontFamily: fonts.bold }}>{all.find((e) => e.id === nextLift.exerciseId)?.l}</Text> · {nextLift.sets.length}×{nextLift.sets[0]?.reps}</>
              ) : (
                'Last lift · finish after this'
              )}
            </Text>
          )}
        </View>
      </View>
    </>
  );
}

// Memoised on plain values (one '1'/'0' per lift): a rep or weight edit leaves it alone.
const LiftPips = memo(function LiftPips({ pips, li, set, sets, color }: { pips: string; li: number; set: number; sets: number; color: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
      <View style={{ flexDirection: 'row', gap: 5 /* own geometry: tight pip row */ }}>
        {pips.split('').map((p, k) => {
          const on = p === '1';
          return (
            <View key={k} style={{ width: 18, height: 10, justifyContent: 'center' }}>
              <View style={{ height: 4, borderRadius: 2, backgroundColor: on ? color : colors.border }} />
            </View>
          );
        })}
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ marginLeft: 'auto', fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>
        lift {li + 1} of {pips.length} · set {set + 1} of {sets}
      </Text>
    </View>
  );
});

// A set already Done is a button: tap it to fix what was really done (`fixing` = the one open).
function SetLadder({ w, lift, fw, fixing, onTap }: { w: GymWorkout; lift: string; fw: (kg: number) => string; fixing: number | null; onTap: (k: number) => void }) {
  const { colors } = useTheme();
  // Done sets wear the user's accent so they stand apart from the lift-red NOW set (E20).
  const done = useNeutralTheme().colors;
  const L = w.lifts[w.li];
  const i = currentSet(w);
  // Past 4 sets the ladder wraps to two rows, so "102.5×10" isn't cut to "102.…" (C2 #10). The last
  // row is padded with blanks so every cell keeps the same width.
  const per = L.sets.length > 4 ? Math.ceil(L.sets.length / 2) : Math.max(1, L.sets.length);
  const rows: number[][] = [];
  for (let k = 0; k < L.sets.length; k += per) rows.push(Array.from({ length: Math.min(per, L.sets.length - k) }, (_, j) => k + j));
  return (
    <View style={{ gap: 6 /* own geometry: tight row of set cells */ }}>
      {rows.map((row, r) => (
      <View key={r} style={{ flexDirection: 'row', gap: 6 /* own geometry: tight row of set cells */ }}>
        {row.map((k) => {
          const x = L.sets[k];
          const now = k === i && fixing == null;
          const fix = k === fixing;
          return (
            <Pressable
              key={k}
              onPress={() => onTap(k)}
              disabled={!x.done && fixing == null}
              accessibilityRole="button"
              accessibilityLabel={`Set ${k + 1}, ${fw(x.kg)} times ${x.reps}${x.done ? ', done' : ''}`}
              accessibilityHint={fix ? 'Stops fixing this set' : x.done ? 'Fix this set' : undefined}
              accessibilityState={{ selected: fix }}
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 44,
                borderRadius: RADIUS.md,
                borderWidth: 1,
                paddingVertical: SPACE.sm,
                paddingHorizontal: 9, // own geometry: one cell per set, up to six across
                backgroundColor: x.done ? done.emDim : now ? `${lift}24` : colors.card,
                borderColor: fix ? done.em : x.done ? done.emLine : now ? lift : colors.border,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 9.5 /* own geometry: one cell per set */, fontFamily: fonts.bold, letterSpacing: 1, color: x.done ? done.emHi : now ? lift : colors.muted }}>SET {k + 1}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 9.5 /* own geometry: one cell per set */, fontFamily: fonts.bold, letterSpacing: 1, color: fix ? done.em : x.done ? done.emHi : lift }}>{fix ? 'FIX' : x.done ? '✓' : now ? 'NOW' : ''}</Text>
              </View>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 13.5 /* own geometry: one cell per set, read between sets */, fontFamily: fonts.mono, fontWeight: '800', color: x.done || now ? colors.white : colors.mutedHi, marginTop: 3 /* own geometry: set cell */ }}>
                {fw(x.kg)}×{x.reps}
              </Text>
            </Pressable>
          );
        })}
        {Array.from({ length: per - row.length }, (_, j) => <View key={`pad${j}`} style={{ flex: 1 }} />)}
      </View>
      ))}
    </View>
  );
}

function DeltaTag({ delta, unit }: { delta: number | 'new'; unit: string }) {
  const { colors } = useTheme();
  const up = typeof delta === 'number' && delta > 0;
  const text = delta === 'new' ? 'New to you · set your weight' : delta === 0 ? 'Same as last time' : delta > 0 ? `+${delta} ${unit} on last time` : `${delta} ${unit} vs last time`;
  return (
    <View style={{ borderRadius: RADIUS.sm, borderWidth: 1, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm, backgroundColor: up ? colors.emDim : colors.bg, borderColor: up ? colors.emLine : colors.border }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.extrabold, color: up ? colors.emHi : colors.mutedHi }}>{text}</Text>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
function SwapSheet({ w, enter, onClose, onPickOwn }: { w: GymWorkout; enter: boolean; onClose: () => void; onPickOwn: () => void }) {
  const { colors } = useTheme();
  const k = useKit();
  const { liftSessions } = useLiftSessions();
  const { all, swap } = useGymActions();
  const { shown, unit } = useUnits();
  const L = w.lifts[w.li];
  const ex = all.find((e) => e.id === L.exerciseId);
  const left = L.sets.filter((s) => !s.done).length;
  const opts = ex ? swapOptions(ex, all, liftSessions, w.lifts.map((l) => l.exerciseId)) : [];
  return (
    <InSheet title={`Swap ${ex?.l ?? 'lift'}`} sub={`Taken or too busy? Same muscle, same movement. Your ${left} ${left === 1 ? 'set stays' : 'sets stay'}.`} enter={enter} onClose={onClose}>
      {opts.map((o, i) => (
        <Pressable
          key={o.ex.id}
          onPress={() => { haptic('light'); swap(o.ex.id); onClose(); }}
          accessibilityRole="button"
          style={{ gap: SPACE.sm, borderRadius: RADIUS.lg, borderWidth: 2, borderBottomWidth: 4, borderColor: o.closest ? colors.em : k.line, borderBottomColor: o.closest ? k.accentEdge : k.line, backgroundColor: colors.card, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACE.sm }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.md, fontFamily: fonts.extrabold, color: colors.white }}>{o.ex.l}</Text>
            <View style={{ borderRadius: RADIUS.sm, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm, backgroundColor: o.closest ? colors.em : colors.bg, borderWidth: 1, borderColor: o.closest ? colors.em : colors.border }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.extrabold, letterSpacing: 0.6, color: o.closest ? k.onAccent : colors.mutedHi }}>{o.closest ? 'CLOSEST' : (LIFT_EQUIP_LABEL[o.ex.equip] ?? o.ex.equip).toUpperCase()}</Text>
            </View>
          </View>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 18, color: colors.text }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.mutedHi, fontFamily: fonts.bold }}>Why it&apos;s similar: </Text>
            {o.why}
          </Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>{o.lastTop ? `last time ${shown(o.lastTop.weight)} ${unit} × ${o.lastTop.reps}` : 'new to you'}</Text>
        </Pressable>
      ))}
      {!opts.length && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi }}>No close match for this muscle. Pick your own below.</Text>}
      <Pressable onPress={onPickOwn} accessibilityRole="button" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: SPACE.lg, borderRadius: RADIUS.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderHi }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.extrabold, color: colors.em }}>Pick my own lift</Text>
        <Icon name="chevR" size={14} color={colors.em} />
      </Pressable>
    </InSheet>
  );
}

/** Search every lift: swap the one on screen, or add to today. */
/** onCardio (D19): a Cardio row on top that opens the cardio logger. Cardio stays out of the lift list itself:
 *  it is minutes, not sets, so it can't run as a Gym Mode lift. */
export function LiftPickerList({ exclude, prefer, like, actionLabel, onPick, onCardio, filters }: { /** The equipment row, as One lift > Change has it (E3). */ filters?: boolean; exclude: string[]; prefer?: string; /** The lift being swapped out: the same kind (another Row, another Press) comes first. */ like?: string; actionLabel: string; onPick: (ex: LiftExercise) => void; onCardio?: () => void }) {
  const { colors } = useTheme();
  const { customExercises } = useGymSetup();
  const { liftSessions } = useLiftSessions();
  const { all } = useGymActions();
  const [q, setQ] = useState('');
  const [equip, setEquip] = useState('all');
  const logged = useMemo(() => new Set(liftSessions.map((s) => s.exerciseId)), [liftSessions]);
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    const kind = like?.replace(/ \(.*\)$/, '').split(' ').pop()?.toLowerCase();
    const same = (e: LiftExercise) => Number(!!kind && e.muscle === prefer && e.l.toLowerCase().includes(kind));
    return all
      .filter((e) => !exclude.includes(e.id) && e.muscle !== 'Cardio' && (equip === 'all' || e.equip === equip) && (!n || e.l.toLowerCase().includes(n) || e.muscle.toLowerCase().includes(n)))
      .sort((a, b) => same(b) - same(a) || Number(b.muscle === prefer) - Number(a.muscle === prefer) || Number(logged.has(b.id)) - Number(logged.has(a.id)) || a.l.localeCompare(b.l))
      .slice(0, 30);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, equip, exclude, prefer, like, logged, customExercises]);
  return (
    <>
      <AppTextInput
        value={q}
        onChangeText={(t) => setQ(t.slice(0, 40))}
        placeholder={`Search ${all.length} lifts`}
        autoCorrect={false}
        returnKeyType="search"
        style={{ height: 44, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, color: colors.white, paddingHorizontal: SPACE.lg, fontSize: SIZE.md, fontFamily: fonts.medium }}
      />
      {filters && <EquipFilter value={equip} onChange={setEquip} />}
      {onCardio && (!q.trim() || CARDIO_WORDS.some((x) => x.startsWith(q.trim().toLowerCase()))) && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 /* own geometry: tight list row */, paddingVertical: 10 /* own geometry: tight list row */, paddingHorizontal: SPACE.md, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, backgroundColor: colors.card }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: colors.white }}>Cardio</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi, marginTop: 1 }}>Walk, run, bike, row, stairs · minutes</Text>
          </View>
          <Btn label="Log" size="sm" onPress={onCardio} />
        </View>
      )}
      <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, overflow: 'hidden', backgroundColor: colors.card }}>
        {list.map((e, k) => (
          <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 /* own geometry: tight list row */, paddingVertical: 10 /* own geometry: tight list row */, paddingHorizontal: SPACE.md, borderTopWidth: k ? 1 : 0, borderTopColor: colors.border }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: colors.white }}>{e.l}</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi, marginTop: 1 }}>{e.muscle} · {LIFT_EQUIP_LABEL[e.equip] ?? e.equip}{logged.has(e.id) ? ' · logged' : ''}</Text>
            </View>
            <Btn label={actionLabel} size="sm" onPress={() => onPick(e)} />
          </View>
        ))}
        {!list.length && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ padding: SPACE.lg, fontSize: SIZE.sm, color: colors.mutedHi }}>{filters ? 'No lifts match.' : 'No lift by that name.'}</Text>}
      </View>
    </>
  );
}

function PickSheet({ w, mode, enter, onClose, onBack, onCardio }: { w: GymWorkout; mode: 'swap' | 'add'; enter: boolean; onClose: () => void; onBack: () => void; onCardio?: () => void }) {
  const { swap, addLift, all } = useGymActions();
  const L = w.lifts[w.li];
  const ex = all.find((e) => e.id === L.exerciseId);
  return (
    <InSheet title={mode === 'swap' ? 'Pick my own lift' : 'Add a lift'} sub={mode === 'swap' ? `Replaces ${ex?.l ?? 'this lift'} for the sets left today` : 'It comes in with 3 sets at your last weight'} enter={enter} onClose={onClose} onBack={onBack}>
      <LiftPickerList
        exclude={w.lifts.map((l) => l.exerciseId)}
        prefer={ex?.muscle}
        actionLabel={mode === 'swap' ? 'Use' : 'Add'}
        onCardio={mode === 'add' ? onCardio : undefined}
        onPick={(e) => {
          haptic('light');
          if (mode === 'swap') swap(e.id);
          else addLift(e.id);
          onClose();
        }}
      />
    </InSheet>
  );
}

function PlanSheet({ w, hidden, enter, onClose, onEnd, onAdd, onSplit }: { w: GymWorkout; hidden: boolean; enter: boolean; onClose: () => void; onEnd: () => void; onAdd: () => void; onSplit: () => void }) {
  const { gymPlan } = useGymSetup();
  const lift = partColors(useTheme().accentKey).lift;
  const onLift = useOnLift();
  // The safe button wears the user's accent, never red, so it can't be mistaken for End workout (E20).
  const safe = useNeutralTheme().colors.em;
  return (
    <InSheet
      title="Today's plan"
      sub={`${dayName(gymPlan, w.day)} day · saved to your account`}
      enter={enter}
      hidden={hidden}
      onClose={onClose}
      footer={
        <>
          <Btn kind="color" color={safe} textColor={inkOn(safe)} size="xl" label="Back to my set" onPress={onClose} />
          <Btn size="md" kind="color" color={partFill(lift)} textColor={onLift} label="End workout" onPress={onEnd} left={<Icon name="flag" size={14} color={onLift} strokeWidth={2.4} />} />
        </>
      }
    >
      <PlanEditor day={w.day} live={w} onAdd={onAdd} onSplit={onSplit} />
    </InSheet>
  );
}

/** A day's lifts: drag the ≡ grip to reorder, step sets and reps in the row, remove, add (E19, C45).
 *  Always editable, no Edit mode. Live = today's workout (its done sets are kept). */
// `table` (E26, L7 "Ledger", the Lifts page's Edit day): one line per lift with Sets and Reps as numbers in
// columns; tap a number and one control docks under the list (quick picks + − and +). Same drag, remove,
// add and live-workout rules as the stepper rows Gym Mode's Plan keeps.
/** quad: the Hand's K card. One line a lift (grip, name, sets × reps); tapped, it opens in place to pick sets and reps. */
export type QuadPlan = { open: string | null; setOpen: (k: string | null) => void; done: (id: string) => boolean; onSwap: (index: number) => void };
/** onSwap (E3, the K card's edit view): order, swap, add and remove only. Sets and reps are changed by tapping a lift in the day view. */
export function PlanEditor({ day, live, onAdd, onSplit, table, quad, onSwap }: { day: DayKey; live?: GymWorkout | null; onAdd: () => void; onSplit?: () => void; table?: boolean; quad?: QuadPlan; onSwap?: (index: number) => void }) {
  const { colors, accentKey } = useTheme();
  const lift = partColors(accentKey).lift;
  const { gymPlan } = useGymSetup();
  const { all, removeLift, setCount, setReps, setTo, moveLift } = useGymActions();
  const { shown, unit } = useUnits();
  // Drag to reorder from the grip on the left. Live workout = today only; planner = the plan.
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const openRow = quad?.open ?? null;
  const setOpenRow = (k: string | null) => quad?.setOpen(k);
  const dy = useSharedValue(0);
  // Each row's measured height (rows differ: a finished row has no steppers, steppers can wrap), and
  // the dragged row's height, which is how far its neighbours slide (E19).
  const heights = useSharedValue<number[]>([]);
  // The JS copy is the truth: each onLayout sets its slot here, then sends the WHOLE array to the UI
  // thread, so writes that land out of order can't drop each other's heights.
  const heightsJs = useRef<number[]>([]);
  const dragH = useSharedValue(0);
  // On a drop every row snaps to translate 0 with no spring, in the same frame the list re-orders, so
  // nothing slides twice.
  const settling = useSharedValue(0);
  // E28: the drop lands at once. The dragged row glides the last few points into its new slot on the UI
  // thread and the others hold their make-room shift, while the reorder is saved; when the list comes
  // back re-ordered (the layout effect below), every row snaps to 0 in that same render. Before, the rows
  // snapped back to their old slots at release and sat there until the save re-rendered: the pause.
  const dropping = useRef(false);
  // Bumped on every drop, so the snap below also fires when the order string can't change (two rows of the
  // same lift swapped); the safety timer is cleared on unmount.
  const [dropN, setDropN] = useState(0);
  const dropTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (dropTimer.current) clearTimeout(dropTimer.current); }, []);
  const clearDrag = () => {
    settling.value = 1;
    setDrag(null);
    requestAnimationFrame(() => requestAnimationFrame(() => { settling.value = 0; }));
  };
  const dropAt = (from: number, to: number) => {
    haptic(from !== to ? 'soft' : 'tick'); // drop: felt either way
    if (from === to) { clearDrag(); return; }
    const h = (j: number) => heightsJs.current[j] ?? 84;
    let off = 0;
    if (to > from) for (let j = from + 1; j <= to; j++) off += h(j);
    else for (let j = to; j < from; j++) off -= h(j);
    dy.value = withTiming(off, { duration: MOTION.duration.fast });
    dropping.current = true;
    moveLift(from, to, day, live ? 'today' : 'plan');
    setDropN((n) => n + 1);
    // Safety: if the save never re-orders the list (a no-op move), let go anyway.
    if (dropTimer.current) clearTimeout(dropTimer.current);
    dropTimer.current = setTimeout(() => { dropTimer.current = null; if (dropping.current) { dropping.current = false; clearDrag(); } }, 600);
  };
  // Live: removing the last open lift ends the workout, so that row has no x (E19).
  const openLeft = live ? live.lifts.filter((l) => l.sets.some((x) => !x.done)).length : Infinity;
  // The number the docked control moves, by row key (survives a reorder; gone when its lift is removed).
  const [focus, setFocus] = useState<{ key: string; what: 'sets' | 'reps' } | null>(null);
  const rows = live
    ? live.lifts.map((l, k) => ({ id: l.exerciseId, sets: l.sets.length, reps: l.sets.find((x) => !x.done)?.reps ?? l.sets[0]?.reps ?? 0, kg: l.sets[0]?.kg ?? 0, done: l.sets.filter((x) => x.done).length, now: k === live.li }))
    : liftsFor(gymPlan, day).map((p) => ({ id: p.exerciseId, sets: p.sets, reps: p.reps, kg: null as number | null, done: 0, now: false }));
  // The list came back re-ordered after a drop: snap every row to 0 in this same render (E28).
  const order = rows.map((r) => r.id).join('|');
  useLayoutEffect(() => {
    if (!dropping.current) return;
    dropping.current = false;
    clearDrag();
    // Only the new order matters; clearDrag touches refs, shared values and a stable setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order, dropN]);
  return (
    <>
      {onSplit && (
        <Pressable onPress={onSplit} accessibilityRole="button" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.text }}>Split</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>{splitName(gymPlan)}{gymPlan.pending ? ' · new split next time' : ''} · Edit ›</Text>
        </Pressable>
      )}
      {!quad && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.mutedHi }]}>{rows.length} lifts · {rows.reduce((t, r) => t + r.sets, 0)} sets · drag ≡ to reorder</Text>}
      <View style={quad ? { flex: 1 } : { borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, overflow: 'hidden', backgroundColor: colors.card }}>
        {table && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingVertical: SPACE.sm, paddingRight: SPACE.sm, paddingLeft: 48 /* own geometry: past the grip column */, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { flex: 1, color: colors.muted }]}>Lift</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { width: 52, textAlign: 'center', color: colors.muted }]}>Sets</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { width: 52, textAlign: 'center', color: colors.muted }]}>Reps</Text>
            <View style={{ width: 28 }} />
          </View>
        )}
        {rows.map((r, k) => {
          const ex = all.find((e) => e.id === r.id);
          const finished = r.done > 0 && r.done === r.sets;
          // While a row is dragged, the rows it passes slide one slot to make room.
          const shift = !drag || k === drag.from ? 0 : drag.from < drag.to && k > drag.from && k <= drag.to ? -1 : drag.from > drag.to && k >= drag.to && k < drag.from ? 1 : 0;
          const name = ex?.l ?? r.id;
          const rowKey = `${r.id}:${rows.slice(0, k).filter((x) => x.id === r.id).length}`;
          const removable = r.done === 0 && rows.length > 1 && openLeft !== 1;
          const grip = rows.length > 1 ? (
            <DragHandle
              index={k}
              count={rows.length}
              dy={dy}
              heights={heights}
              dragH={dragH}
              label={`Move ${name}`}
              onStart={(at) => { haptic('tick'); setDrag({ from: at, to: at }); }}
              onTarget={(t) => { haptic('tick'); setDrag((d) => (d && d.to !== t ? { ...d, to: t } : d)); }}
              onDrop={dropAt}
            />
          ) : (
            <View style={{ width: 34, marginLeft: 2 }} />
          );
          if (quad) {
            const isOpen = openRow === rowKey;
            const dial = (what: 'sets' | 'reps') => (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ width: 40, fontSize: SIZE.md, fontFamily: fonts.bold, color: colors.text }}>{what === 'sets' ? 'Sets' : 'Reps'}</Text>
                <NumberDial value={r[what]} min={1} max={what === 'sets' ? SETS_MAX : REPS_MAX} color={lift} bg={colors.cardHi} label={`${name}: ${what}`} onChange={(v) => setTo(k, day, what, v)} />
              </View>
            );
            return (
              <DragRow key={rowKey} active={drag?.from === k} shift={shift} dy={dy} dragH={dragH} settling={settling} onLayoutH={(h) => { heightsJs.current[k] = h; heights.value = heightsJs.current.slice(0, rows.length); }} style={{ flexGrow: 1, justifyContent: 'center' /* the rows share the spare height, so the drag's measured heights add up */, borderRadius: RADIUS.md, backgroundColor: drag?.from === k || isOpen ? colors.cardHi : 'transparent', paddingRight: SPACE.sm, paddingBottom: isOpen ? SPACE.sm : 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
                  {grip}
                  <Pressable onPress={() => { haptic('tick'); setOpenRow(isOpen ? null : rowKey); }} accessibilityRole="button" accessibilityLabel={`${name}, ${r.sets} sets of ${r.reps}. Change`} accessibilityState={{ expanded: isOpen }} feel="dim" style={{ flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ flex: 1, fontSize: SIZE.lg, fontFamily: fonts.bold, color: colors.ink, letterSpacing: -0.3 }}>{name}</Text>
                    {quad.done(r.id) ? <Icon name="check" size={16} color={lift} strokeWidth={3} /> : null}
                    {/* Sets × reps as numbers: 3 or 12 sets read the same way (his 12-25). */}
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ minWidth: 74, textAlign: 'right', fontSize: SIZE.lg, fontFamily: fonts.mono, fontWeight: '700', color: colors.ink }}><Text style={{ color: lift }}>{r.sets}</Text><Text style={{ color: colors.mutedHi }}> × </Text>{r.reps}</Text>
                  </Pressable>
                </View>
                {isOpen ? (
                  <View style={{ gap: SPACE.sm, paddingLeft: SPACE.md, paddingVertical: SPACE.xs }}>
                    {dial('sets')}
                    {dial('reps')}
                    <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
                      <Btn label="Swap" size="md" flex={1} onPress={() => quad.onSwap(k)} />
                      {removable ? <Btn label="Remove" size="md" flex={1} onPress={() => { haptic('tick'); setOpenRow(null); removeLift(k, day); }} /> : null}
                    </View>
                  </View>
                ) : null}
              </DragRow>
            );
          }
          if (table) {
            const on = (what: 'sets' | 'reps') => focus?.key === rowKey && focus.what === what;
            return (
              <DragRow key={rowKey} active={drag?.from === k} shift={shift} dy={dy} dragH={dragH} settling={settling} onLayoutH={(h) => { heightsJs.current[k] = h; heights.value = heightsJs.current.slice(0, rows.length); }} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingVertical: SPACE.sm, paddingRight: SPACE.sm, paddingLeft: SPACE.xs, borderTopWidth: k ? 1 : 0, borderTopColor: colors.border, backgroundColor: drag?.from === k ? colors.cardHi : focus?.key === rowKey ? colors.cardHi : finished ? `${lift}14` : colors.card }}>
                {grip}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: colors.white }}>{r.now && !finished ? '▸ ' : ''}{name}</Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: finished ? lift : colors.mutedHi, marginTop: 1 }}>
                    {finished ? 'Done' : r.done > 0 ? `${r.done} of ${r.sets} done` : `${ex?.muscle ?? ''}${r.kg != null && r.kg > 0 ? ` · ${shown(r.kg)} ${unit}` : ''}`}
                  </Text>
                </View>
                <NumBox v={r.sets} on={on('sets')} lift={lift} disabled={finished} label={`${name}: ${r.sets} sets. Change`} onPress={() => setFocus({ key: rowKey, what: 'sets' })} />
                <NumBox v={r.reps} on={on('reps')} lift={lift} disabled={finished} label={`${name}: ${r.reps} reps. Change`} onPress={() => setFocus({ key: rowKey, what: 'reps' })} />
                {removable ? (
                  <Pressable onPress={() => { haptic('tick'); removeLift(k, day); }} hitSlop={10} accessibilityLabel={`Remove ${name}`} style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="x" size={13} color={colors.mutedHi} strokeWidth={2.4} />
                  </Pressable>
                ) : (
                  <View style={{ width: 28 }} />
                )}
              </DragRow>
            );
          }
          if (onSwap) {
            return (
              <DragRow key={rowKey} active={drag?.from === k} shift={shift} dy={dy} dragH={dragH} settling={settling} onLayoutH={(h) => { heightsJs.current[k] = h; heights.value = heightsJs.current.slice(0, rows.length); }} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingVertical: SPACE.sm, paddingRight: SPACE.sm, paddingLeft: SPACE.xs, borderTopWidth: k ? 1 : 0, borderTopColor: colors.border, backgroundColor: drag?.from === k ? colors.cardHi : colors.card }}>
                {grip}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={2} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: colors.ink }}>{name}</Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi, marginTop: 1 }}>{r.sets} × {r.reps}</Text>
                </View>
                <Btn label="Swap" size="sm" onPress={() => onSwap(k)} />
                {removable ? (
                  <Pressable onPress={() => { haptic('tick'); removeLift(k, day); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove ${name}`} style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="x" size={13} color={colors.mutedHi} strokeWidth={2.4} />
                  </Pressable>
                ) : (
                  <View style={{ width: 28 }} />
                )}
              </DragRow>
            );
          }
          return (
            <DragRow key={rowKey} active={drag?.from === k} shift={shift} dy={dy} dragH={dragH} settling={settling} onLayoutH={(h) => { heightsJs.current[k] = h; heights.value = heightsJs.current.slice(0, rows.length); }} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.sm, paddingVertical: SPACE.md, paddingRight: SPACE.md, paddingLeft: SPACE.xs, borderTopWidth: k ? 1 : 0, borderTopColor: colors.border, backgroundColor: drag?.from === k ? colors.cardHi : finished ? `${lift}14` : colors.card }}>
              {grip}
              <View style={{ flex: 1, minWidth: 0, gap: SPACE.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: colors.white }}>{r.now && !finished ? '▸ ' : ''}{name}</Text>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: finished ? lift : colors.mutedHi, marginTop: 1 }}>
                      {finished ? 'Done' : r.done > 0 ? `${r.done} of ${r.sets} done` : `${ex?.muscle ?? ''}${r.kg != null && r.kg > 0 ? ` · ${shown(r.kg)} ${unit}` : ''}`}
                    </Text>
                  </View>
                  {removable && (
                    <Pressable onPress={() => { haptic('tick'); removeLift(k, day); }} hitSlop={10} accessibilityLabel={`Remove ${name}`} style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="x" size={13} color={colors.mutedHi} strokeWidth={2.4} />
                    </Pressable>
                  )}
                </View>
                {/* Every row keeps the stepper line's height (a finished row shows a blank one), so the drag's
                    one measured row height fits them all. Wraps on a narrow phone or large text. */}
                {finished ? (
                  <View style={{ height: 34 }} />
                ) : (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: SPACE.md, rowGap: SPACE.xs }}>
                    <Stepper label="Sets" value={r.sets} onDown={() => setCount(k, day, -1)} onUp={() => setCount(k, day, 1)} />
                    <Stepper label="Reps" value={r.reps} onDown={() => setReps(k, day, -1)} onUp={() => setReps(k, day, 1)} />
                  </View>
                )}
              </View>
            </DragRow>
          );
        })}
      </View>
      {table && <DockedPick rows={rows} focus={focus} rowKeys={rows.map((r, k) => `${r.id}:${rows.slice(0, k).filter((x) => x.id === r.id).length}`)} names={rows.map((r) => all.find((e) => e.id === r.id)?.l ?? r.id)} lift={lift}
        onStep={(k, what, d) => (what === 'sets' ? setCount(k, day, d) : setReps(k, day, d))} onTo={(k, what, v) => setTo(k, day, what, v)} />}
      {!quad && <Btn label="Add a lift" onPress={onAdd} left={<Icon name="plus" size={14} color={colors.ink} strokeWidth={2.6} />} />}
    </>
  );
}

const SET_PICKS = [2, 3, 4, 5];
const REP_PICKS = [5, 6, 8, 10, 12, 15];

/** A number in a sunken box (E26): tapped = the one the docked control moves. */
function NumBox({ v, on, lift, disabled, label, onPress }: { v: number; on: boolean; lift: string; disabled?: boolean; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={() => { haptic('tick'); onPress(); }} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on, disabled: !!disabled }} hitSlop={{ top: 2, bottom: 2 }}
      style={{ width: 52, height: 40, borderRadius: RADIUS.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? `${lift}1f` : colors.bg, borderWidth: on ? 2 : 1, borderColor: on ? lift : colors.border, opacity: disabled ? 0.5 : 1 }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.mono, fontWeight: '700', color: colors.white }}>{v}</Text>
    </Pressable>
  );
}

/** The one control under the table (E26): quick picks set the number in one tap, − and + nudge it. */
function DockedPick({ rows, rowKeys, names, focus, lift, onStep, onTo }: { rows: { sets: number; reps: number; done: number }[]; rowKeys: string[]; names: string[]; focus: { key: string; what: 'sets' | 'reps' } | null; lift: string; onStep: (k: number, what: 'sets' | 'reps', d: 1 | -1) => void; onTo: (k: number, what: 'sets' | 'reps', v: number) => void }) {
  const { colors } = useTheme();
  const k = focus ? rowKeys.indexOf(focus.key) : -1;
  if (!focus || k < 0 || (rows[k].done > 0 && rows[k].done === rows[k].sets)) {
    return <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, textAlign: 'center' }}>Tap a number to change it.</Text>;
  }
  const what = focus.what;
  const cur = rows[k][what];
  const vals = what === 'sets' ? SET_PICKS : REP_PICKS;
  return (
    <View style={{ borderWidth: 1, borderColor: colors.borderHi, borderRadius: RADIUS.lg, backgroundColor: colors.card, padding: SPACE.md, gap: SPACE.sm }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.white }}>{names[k]} · <Text style={{ color: lift }}>{what}</Text></Text>
      {/* Picks on their own line(s), − n + on the next, so Sets and Reps lay out the same on a small phone. */}
      <View style={{ flexDirection: 'row', gap: SPACE.xs, flexWrap: 'wrap' }}>
        {vals.map((v) => <Chip key={v} label={String(v)} on={v === cur} color="white" height={44} onPress={() => { haptic('tick'); onTo(k, what, v); }} style={{ minWidth: 44, justifyContent: 'center' }} />)}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: SPACE.sm }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>Now {cur}</Text>
        <MiniBtn label={`${names[k]} ${what}: one fewer`} text="−" onPress={() => onStep(k, what, -1)} />
        <MiniBtn label={`${names[k]} ${what}: one more`} text="+" onPress={() => onStep(k, what, 1)} />
      </View>
    </View>
  );
}

/** Sets or reps in a row: − n + (E19). */
function Stepper({ label, value, onDown, onUp }: { label: string; value: number; onDown: () => void; onUp: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.muted, marginRight: 2 }]}>{label}</Text>
      <MiniBtn label={`${label}: one fewer`} text="−" onPress={onDown} />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ minWidth: 24, textAlign: 'center', fontSize: SIZE.sm, fontFamily: fonts.mono, fontWeight: '700', color: colors.white }}>{value}</Text>
      <MiniBtn label={`${label}: one more`} text="+" onPress={onUp} />
    </View>
  );
}

/** A plan row that lifts and follows the finger while dragged; the others glide aside by one slot. */
function DragRow({ active, shift, dy, dragH, settling, onLayoutH, style, children }: { active: boolean; shift: number; dy: SharedValue<number>; dragH: SharedValue<number>; settling: SharedValue<number>; onLayoutH?: (h: number) => void; style: object; children: React.ReactNode }) {
  const a = useAnimatedStyle(() => ({
    transform: [
      { translateY: settling.value ? 0 : active ? dy.value : withSpring(shift * dragH.value, MOTION.spring.snappy) },
      { scale: settling.value ? 1 : withTiming(active ? 1.02 : 1, { duration: MOTION.duration.fast }) },
    ],
    zIndex: active && !settling.value ? 2 : 0,
    shadowOpacity: active && !settling.value ? 0.35 : 0,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: active && !settling.value ? 6 : 0,
  }));
  return (
    <Animated.View onLayout={onLayoutH ? (e) => onLayoutH(e.nativeEvent.layout.height) : undefined} style={[style, a]}>
      {children}
    </Animated.View>
  );
}

/** The grip on an editing row: drag it up or down to move the lift. */
function DragHandle({ index, count, dy, heights, dragH, label, onStart, onTarget, onDrop }: { index: number; count: number; dy: SharedValue<number>; heights: SharedValue<number[]>; dragH: SharedValue<number>; label: string; onStart: (i: number) => void; onTarget: (t: number) => void; onDrop: (from: number, to: number) => void }) {
  const { colors } = useTheme();
  const target = useSharedValue(index);
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .hitSlop({ top: 10, bottom: 10, left: 6, right: 10 })
        .minDistance(2)
        .onStart(() => {
          target.value = index;
          dy.value = 0;
          dragH.value = heights.value[index] ?? 84;
          runOnJS(onStart)(index);
        })
        .onUpdate((e) => {
          dy.value = e.translationY;
          // Where the dragged row's centre is, against every other row's real middle.
          const hs = heights.value;
          const h = (j: number) => hs[j] ?? 84;
          let top = 0;
          const tops: number[] = [];
          for (let j = 0; j < count; j++) { tops.push(top); top += h(j); }
          const c = tops[index] + h(index) / 2 + e.translationY;
          let t = index;
          for (let j = index + 1; j < count; j++) if (c > tops[j] + h(j) / 2) t = j;
          for (let j = index - 1; j >= 0; j--) if (c < tops[j] + h(j) / 2) t = j;
          if (t !== target.value) {
            target.value = t;
            runOnJS(onTarget)(t);
          }
        })
        .onEnd((_e, success) => {
          // Only a finished drag moves the lift; an interrupted one is handled in onFinalize.
          if (success) runOnJS(onDrop)(index, target.value);
        })
        .onFinalize((_e, success) => {
          // Cancelled (interrupted, sheet closed): put the row back and clear the drag.
          if (!success) {
            dy.value = 0;
            runOnJS(onDrop)(index, index);
          }
        }),
    [index, count, dy, heights, dragH, target, onStart, onTarget, onDrop],
  );
  return (
    <GestureDetector gesture={pan}>
      <View accessible accessibilityLabel={label} accessibilityHint="Drag up or down to change the order" hitSlop={{ top: 10, bottom: 10, left: 6, right: 10 }} style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center', marginLeft: 2 }}>
        <Icon name="menu" size={16} color={colors.mutedHi} strokeWidth={2.4} />
      </View>
    </GestureDetector>
  );
}

function MiniBtn({ label, text, onPress }: { label: string; text: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={() => { haptic('tick'); onPress(); }} accessibilityLabel={label} hitSlop={6} style={{ width: 34, height: 34, borderRadius: RADIUS.md, backgroundColor: colors.cardHi, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center' }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 16 /* own geometry: glyph in the fixed 34 button */, fontFamily: fonts.bold, color: colors.white }}>{text}</Text>
    </Pressable>
  );
}

function EndSheet({ w, enter, onClose }: { w: GymWorkout; enter: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  const { finish } = useGymActions();
  const n = doneSets(w);
  return (
    <InSheet
      title="End today's workout?"
      sub={n ? `${n} of ${totalSets(w)} sets logged. They're already saved.` : 'Nothing logged yet.'}
      enter={enter}
      onClose={onClose}
      footer={
        <>
          <Btn kind="primary" size="xl" label="End workout" onPress={() => { haptic('medium'); finish(); onClose(); }} />
          <Btn size="md" label="Keep going" onPress={onClose} />
        </>
      }
    >
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 19, color: colors.mutedHi }}>
        {n ? "Lifts you didn't get to stay in the plan for next time." : 'Nothing changes: no sets, no day used up.'} If you forget, Gym Mode wraps up on its own 3 hours after your last set.
      </Text>
    </InSheet>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
function SummaryTop() {
  return <View style={{ height: 8 }} />;
}

function Summary({ w }: { w: GymWorkout }) {
  const { colors, accentKey } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C2 #8)
  const insets = useSafeAreaInsets();
  const { gymPlan } = useGymSetup();
  const { all } = useGymActions();
  const { shown, unit } = useUnits();
  const lift = partColors(accentKey).lift;
  const done = w.lifts.filter((l) => l.sets.some((s) => s.done));
  const full = w.lifts.every((l) => l.sets.every((s) => s.done));
  const vol = done.reduce((t, l) => t + l.sets.filter((s) => s.done).reduce((a, s) => a + shown(s.kg) * s.reps, 0), 0);
  const mins = Math.max(1, Math.round(((w.lastSetAt ?? Date.now()) - w.startedAt) / 60000));
  return (
    <>
      <ScrollView contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingBottom: SPACE.lg, gap: SPACE.md, alignItems: 'stretch' }}>
        <Image source={POSE.flex} style={{ width: 150, height: 150, alignSelf: 'center', marginBottom: -6 /* own geometry: tucks the pose onto the card below */ }} accessibilityIgnoresInvertColors />
        <View style={{ alignItems: 'center' }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: lift }]}>Gym Mode</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, fontFamily: fonts.black, color: colors.white, letterSpacing: -1.3, marginTop: SPACE.xs }}>{full ? `${dayName(gymPlan, w.day)} day done.` : 'Workout saved.'}</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi, marginTop: 2 }}>Every set was saved the moment you tapped Done.</Text>
        </View>
        <View style={{ flexDirection: 'row', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: RADIUS.lg, overflow: 'hidden' }}>
          {[['Sets', String(doneSets(w))], [`${unit} moved`, Math.round(vol).toLocaleString()], ['Time', `${mins}m`]].map(([l, v], k) => (
            <View key={l} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderLeftWidth: k ? 1 : 0, borderLeftColor: colors.border }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.mutedHi }]}>{l}</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.mono, fontWeight: '800', color: colors.white, marginTop: SPACE.xs }}>{v}</Text>
            </View>
          ))}
        </View>
        {w.prs.map((id) => (
          <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: colors.emLine, backgroundColor: colors.emDim, padding: SPACE.md }}>
            <View style={{ backgroundColor: colors.em, borderRadius: RADIUS.sm, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.extrabold, color: onAccent }}>PR</Text>
            </View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.md, fontFamily: fonts.extrabold, color: colors.white }}>{all.find((e) => e.id === id)?.l}</Text>
          </View>
        ))}
        <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, overflow: 'hidden', backgroundColor: colors.card }}>
          {done.map((l, k) => (
            <View key={`${l.exerciseId}${k}`} style={{ flexDirection: 'row', gap: 10 /* own geometry: tight list row */, paddingVertical: 11 /* own geometry: tight list row */, paddingHorizontal: SPACE.md, borderTopWidth: k ? 1 : 0, borderTopColor: colors.border }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ width: 18, color: colors.emHi, fontFamily: fonts.bold }}>✓</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: colors.white }}>{all.find((e) => e.id === l.exerciseId)?.l}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi, marginTop: 1 }}>{l.sets.filter((s) => s.done).map((s) => `${all.find((e) => e.id === l.exerciseId)?.equip === 'bw' ? (s.kg > 0 ? `+${shown(s.kg)}` : 'BW') : shown(s.kg)}×${s.reps}`).join(' · ')}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.md, paddingBottom: Math.max(20, insets.bottom + 8), borderTopWidth: 1, borderTopColor: colors.border }}>
        <Btn kind="primary" size="xl" label="Done" style={{ height: 60 }} onPress={closeSummary} />
      </View>
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// The pill above the tab bar while a workout is live and you're elsewhere. It stands in for the
// floating rest pill (one pill, never two) and reopens Gym Mode.
// While Gym Mode is open the pill reads null, so edits inside it don't wake the pill (C2 #2).
const selPillWorkout = (s: GymState) => (s.open ? null : s.workout);
export function GymPill() {
  const w = useGymSelector(selPillWorkout);
  const hidden = useBottomChromeHidden();
  if (!w || hidden) return null;
  return <GymPillLive w={w} />;
}

function GymPillLive({ w }: { w: GymWorkout }) {
  const { colors, accentKey } = useTheme();
  const lift = partColors(accentKey).lift;
  const rest = useRest();
  const { customExercises } = useGymSetup();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const i = currentSet(w);
  const L = w.lifts[w.li];
  const id = L?.exerciseId ?? '';
  const name = (BUILTIN_BY_ID.get(id) ?? customExercises.find((e) => e.id === id))?.l ?? 'Lift';
  const left = rest ? secondsLeft(rest) : null;
  return (
    <TuckAway style={{ position: 'absolute', left: 12, right: KUMA_CLEAR, bottom: 10 }}>
      <Pressable
        onPress={() => { haptic('light'); openGym(); }}
        accessibilityRole="button"
        accessibilityLabel={`Back to Gym Mode, ${name}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10 /* own geometry: the fixed 60-high pill */, height: 60, paddingLeft: 14 /* own geometry: the fixed 60-high pill */, paddingRight: SPACE.sm, borderRadius: RADIUS.pill, backgroundColor: colors.card, borderWidth: 1, borderColor: `${lift}66`, shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 16, shadowOffset: { width: 0, height: 12 }, elevation: 12 }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 /* own geometry: dot beside the pill title */ }}>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: lift }} />
            <Text numberOfLines={1} maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.sm, fontFamily: fonts.extrabold, color: colors.white }}>Gym Mode · {name}</Text>
          </View>
          <Text numberOfLines={1} maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 11.5 /* own geometry: the fixed 60-high pill */, fontFamily: fonts.mono, color: left != null && left <= 0 ? colors.red : colors.mutedHi, marginTop: 2 }}>
            {left != null ? (left > 0 ? `rest ${fmtClock(left)} · set ${i + 1} next` : `rest's up · set ${i + 1}`) : `set ${i + 1} of ${L?.sets.length ?? 0}`}
          </Text>
        </View>
        <View style={{ width: 44, height: 44, borderRadius: RADIUS.pill, backgroundColor: partFill(lift), alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="chevU" size={18} color="#fff" strokeWidth={2.6} />
        </View>
      </Pressable>
    </TuckAway>
  );
}

/** Today's day for the Home card: the live workout's, else the next one in order; `rest` on an off weekday. */
export function useGymToday() {
  const { gymPlan } = useGymSetup();
  const { liftSessions } = useLiftSessions();
  const w = useGymSelector(selGymBrief, sameGymBrief);
  const ds0 = (() => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; })();
  const ended = !w && gymPlan.lastWorkout?.date === ds0 ? gymPlan.lastWorkout : null;
  const day = w?.day ?? ended?.day ?? nextDay(gymPlan);
  const today = new Date();
  const ds = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const lifts = w ? w.lifts : ended ? ended.lifts : day ? liftsFor(gymPlan, day).map((p) => p.exerciseId) : [];
  const doneIds = w
    ? w.doneIds
    : ended
      ? ended.done
      : lifts.filter((id) => liftSessions.some((s) => s.date === ds && s.exerciseId === id));
  // An off weekday is a rest day (Fernando 12-03), unless a workout runs or ran today. One lift logged on it
  // is a bonus and the day stays a rest day (Home's K card shows it 1 of 1, as Your plan does). `day` stays
  // the next one in order, so Gym Mode can still start it from the K card.
  const rest = !w && !ended && (isRestDay(gymPlan, today) || starterRests(gymPlan, liftSessions, today));
  return { day, starter: isStarter(gymPlan), rest, live: !!w, endedToday: !!ended, lifts, doneIds, currentLift: w?.currentLift, currentSet: w ? w.currentSet : -1, setsOf: w?.setsOf ?? 0, doneSets: w?.doneSets ?? 0, totalSets: w?.totalSets ?? 0 };
}

