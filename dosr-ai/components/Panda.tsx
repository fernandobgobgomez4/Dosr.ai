// The red panda (Alex's mascot spec, 10-28): the AI coach's face, replacing the
// jar. He peeks over the tab bar bottom-right, idles (blinks, looks around,
// chews bamboo, falls asleep after 90 s without a touch), and reacts to what
// you log: meals, water, a finished workout, a PR, a protein or calorie goal.
// Every event has a pool of reactions; one is picked at random, never the
// same twice in a row. One plays at a time, two more can wait, the rest drop.
//
// All logic lives here: <PandaProvider> owns the state and the watcher that
// turns data changes into events, triggerMascot(event) is the one API, and
// <PandaFigure> draws him inside MascotCorner. Rules from the spec: never on
// dose or compound logging, no reaction mentions amounts. Missing yesterday
// makes him sulk, on Home only, until anything is logged.
//
// Poses are transparent PNGs in assets/mascot/ (swap a file to change a pose).
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { MOTION } from '../lib/motion';
import { AccessibilityInfo, Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { haptic } from '../lib/haptics';
import { useAppData } from '../lib/AppDataContext';
import { usePersistentState } from '../lib/storage';
import { useLiftSessions, useFoodLogs, useDoses } from '../lib/AppDataContext';
import { useWater } from '../lib/water';
import { useNutrition } from '../lib/nutritionPlan';
import { localDateStr } from '../lib/dates';
import { sessionIsPR } from '../lib/lifts';
import { playSound, setSoundsEnabled, type SoundName } from '../lib/sound';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { useCalmMotion } from '../lib/useCalmMotion';
import { useLiteLiftOpen } from '../lib/liteLift';
import { useGymLive } from '../lib/gymSession';
import { useMascot } from './Mascot';
import { useKumaWearing } from './KumaCloset';
import { REACTION_LINES } from '../lib/kuma';
import { undoLive } from '../lib/dialogs';
import { PEEK_W } from '../lib/kumaCorner';
import { outfitArt } from '../lib/kumaArt';

const IMG = {
  'peek-neutral': require('../assets/mascot/peek-neutral.png'),
  'peek-blink': require('../assets/mascot/peek-blink.png'),
  'peek-look': require('../assets/mascot/peek-look.png'),
  'peek-chew': require('../assets/mascot/peek-chew.png'),
  'peek-sleep': require('../assets/mascot/peek-sleep.png'),
  'peek-sad': require('../assets/mascot/peek-sad.png'),
  'peek-sweatband': require('../assets/mascot/peek-sweatband.png'),
  run: require('../assets/mascot/run.png'),
  eat: require('../assets/mascot/eat.png'),
  flex: require('../assets/mascot/flex.png'),
  jump: require('../assets/mascot/jump.png'),
  overhead: require('../assets/mascot/overhead.png'),
  'squat-strain': require('../assets/mascot/squat-strain.png'),
  'bench-towel': require('../assets/mascot/bench-towel.png'),
  proud: require('../assets/mascot/proud.png'),
  'belly-pat': require('../assets/mascot/belly-pat.png'),
  sip: require('../assets/mascot/sip.png'),
  'flex-sweatband': require('../assets/mascot/flex-sweatband.png'),
  shrug: require('../assets/mascot/shrug.png'),
} as const;
type Pose = keyof typeof IMG;
export const PANDA_IMG = IMG;
export type PandaStep = { pose: Pose; ms: number };

export type MascotEvent = 'meal' | 'workout' | 'pr' | 'goal' | 'water' | 'pro';

// A reaction: 'peek' swaps the peeking face, 'pop' springs the full body up
// from behind the tab bar, 'run' is the first-meal trip across the screen.
// A pop with several steps plays them in order (squat strain → overhead).
type Reaction =
  | { kind: 'peek'; pose: Pose; ms: number }
  | { kind: 'pop'; steps: { pose: Pose; ms: number }[] }
  | { kind: 'run' }
  | { kind: 'none' };

const POOLS: Record<MascotEvent | 'meal-first', Reaction[]> = {
  'meal-first': [{ kind: 'run' }],
  meal: [{ kind: 'peek', pose: 'peek-chew', ms: 1800 }],
  workout: [
    { kind: 'pop', steps: [{ pose: 'bench-towel', ms: 2200 }] },
    { kind: 'pop', steps: [{ pose: 'flex', ms: 1800 }] },
    { kind: 'pop', steps: [{ pose: 'proud', ms: 1800 }] },
  ],
  pr: [
    { kind: 'pop', steps: [{ pose: 'squat-strain', ms: 1100 }, { pose: 'overhead', ms: 1600 }] },
    { kind: 'pop', steps: [{ pose: 'jump', ms: 1800 }] },
    { kind: 'pop', steps: [{ pose: 'flex', ms: 2000 }] },
  ],
  goal: [
    { kind: 'pop', steps: [{ pose: 'jump', ms: 1800 }] },
    { kind: 'pop', steps: [{ pose: 'proud', ms: 1800 }] },
    { kind: 'pop', steps: [{ pose: 'belly-pat', ms: 2000 }] },
  ],
  // Someone just bought Pro (queue #22): he hops up for it.
  pro: [{ kind: 'pop', steps: [{ pose: 'jump', ms: 1800 }, { pose: 'proud', ms: 1600 }] }],
  water: [{ kind: 'pop', steps: [{ pose: 'sip', ms: 1900 }] }],
};

/** A reaction as full-body steps, for the hop onto an open card (KumaHop): the peeking faces have a body there. */
export function reactionSteps(r: Reaction): PandaStep[] | null {
  if (r.kind === 'pop') return r.steps;
  if (r.kind === 'run' || (r.kind === 'peek' && r.pose === 'peek-chew')) return [{ pose: 'eat', ms: 2200 }];
  if (r.kind === 'peek') return [{ pose: 'sip', ms: 1700 }];
  return null;
}

const WATER_GAP_MS = 45 * 1000;
const SLEEP_AFTER_MS = 90 * 1000;
const RUN_MS = 1300;
const EAT_MS = 2000;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

type PandaCtx = {
  /** `firstMeal`: the watcher saw no meal logged today before this one (C2, derived from today's logs). */
  triggerMascot: (event: MascotEvent, opts?: { firstMeal?: boolean }) => void;
  /** He pops up proud, wearing what he just put on (the welcome gift, E30). */
  dress: () => void;
  /** What the figure shows now. */
  playing: Reaction | null;
  playId: number;
  sulking: boolean;
  calm: boolean;
  setCalm: (v: boolean) => void;
  reduced: boolean;
  /** A touch anywhere: wakes him and resets the sleep timer. */
  poke: () => void;
  asleep: boolean;
  done: () => void;
  /** A tap while he sulks: a small shrug, nothing opens. */
  shrug: () => void;
  shrugId: number;
  /** Soft sounds on reactions and logs (Settings, default on). */
  sounds: boolean;
  setSounds: (v: boolean) => void;
};

const Ctx = createContext<PandaCtx | null>(null);
export const usePanda = () => useContext(Ctx);

export function PandaProvider({ children }: { children: React.ReactNode }) {
  // Quiet Kuma (12-26): one switch over his two old ones. Either old one set = quiet, everywhere (his
  // tips check the same pair, components/Mascot.tsx); setCalm writes both, so they never disagree again.
  const { mascotChatter, setMascotChatter } = useAppData();
  const [calmSaved, setCalmSaved] = usePersistentState<boolean>('mascotCalm', false);
  const calm = calmSaved || !mascotChatter;
  const setCalm = useCallback((v: boolean) => {
    setCalmSaved(v);
    setMascotChatter(!v);
  }, [setCalmSaved, setMascotChatter]);
  const [sounds, setSounds] = usePersistentState<boolean>('soundsOn', true);
  useEffect(() => setSoundsEnabled(sounds), [sounds]);
  const [reduced, setReduced] = useState(false);
  const [playing, setPlaying] = useState<Reaction | null>(null);
  const [playId, setPlayId] = useState(0);
  const [asleep, setAsleep] = useState(false);
  const [sulking, setSulking] = useState(false);
  const [shrugId, setShrugId] = useState(0);
  const shrug = useCallback(() => {
    playSound('shrug');
    setShrugId((n) => n + 1);
  }, []);
  const queue = useRef<{ r: Reaction; sound: SoundName }[]>([]);
  const busy = useRef(false);
  const last = useRef<Partial<Record<string, number>>>({});
  const lastWater = useRef(0);
  const lastLine = useRef<Partial<Record<string, number>>>({});
  // E28: he says a line with each reaction (lib/kuma.ts REACTION_LINES), in the corner's bubble.
  // The bubble follows Settings → mascot chatter; a water blink stays silent.
  const { say } = useMascot();
  const sleepTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => sub.remove();
  }, []);

  const armSleep = useCallback(() => {
    if (sleepTimer.current) clearTimeout(sleepTimer.current);
    sleepTimer.current = setTimeout(() => setAsleep(true), SLEEP_AFTER_MS);
  }, []);
  useEffect(() => {
    armSleep();
    return () => {
      if (sleepTimer.current) clearTimeout(sleepTimer.current);
    };
  }, [armSleep]);
  const poke = useCallback(() => {
    setAsleep(false);
    armSleep();
  }, [armSleep]);

  const playNext = useCallback(() => {
    const next = queue.current.shift();
    if (!next) {
      busy.current = false;
      setPlaying(null);
      return;
    }
    busy.current = true;
    setAsleep(false);
    playSound(next.sound);
    setPlaying(next.r);
    setPlayId((n) => n + 1);
  }, []);

  const triggerMascot = useCallback(
    (event: MascotEvent, opts?: { firstMeal?: boolean }) => {
      setSulking(false); // anything logged clears the sulk
      if (calm) return;
      let key: keyof typeof POOLS = event;
      if (event === 'water') {
        if (Date.now() - lastWater.current < WATER_GAP_MS) return;
        lastWater.current = Date.now();
      }
      // The day's first meal, judged from today's logs (not from this run: an app opened at lunch with
      // breakfast logged used to get the "Day's started" run, preview 1.1).
      if (event === 'meal' && opts?.firstMeal) key = 'meal-first';
      const pool = POOLS[key];
      let i = Math.floor(Math.random() * pool.length);
      if (pool.length > 1 && i === last.current[key]) i = (i + 1) % pool.length;
      last.current[key] = i;
      const r = pool[i];
      if (r.kind === 'none') return;
      haptic(event === 'pr' ? 'medium' : 'light');
      if (queue.current.length >= 2) return; // max two waiting; extras drop
      // One notice per tap (D2): while an Undo toast is up it says what was logged, so Kuma reacts
      // without a line. His bubble now sits in the same bottom strip as the toast (E1 + D2 merge).
      if ((r.kind !== 'peek' || event === 'meal') && !undoLive()) {
        const lines = REACTION_LINES[key];
        let j = Math.floor(Math.random() * lines.length);
        if (lines.length > 1 && j === lastLine.current[key]) j = (j + 1) % lines.length;
        lastLine.current[key] = j;
        say(lines[j], { urgent: true, duration: 3200 });
      }
      const sound: SoundName =
        event === 'pr' ? 'pr' : event === 'goal' || event === 'pro' ? 'chime' : event === 'water' ? 'sip' : key === 'meal-first' ? 'patter' : event === 'meal' ? 'munch' : 'pop';
      queue.current.push({ r, sound });
      if (!busy.current) playNext();
    },
    [calm, playNext, say],
  );
  const dress = useCallback(() => {
    if (calm || queue.current.length >= 2) return; // calm: the line still shows, no pop
    queue.current.push({ r: { kind: 'pop', steps: [{ pose: 'proud', ms: 2600 }] }, sound: 'chime' });
    if (!busy.current) playNext();
  }, [calm, playNext]);

  const value = useMemo<PandaCtx>(
    () => ({ triggerMascot, dress, playing, playId, sulking, calm, setCalm, reduced, poke, asleep, done: playNext, shrug, shrugId, sounds, setSounds }),
    [triggerMascot, dress, playing, playId, sulking, calm, setCalm, reduced, poke, asleep, playNext, shrug, shrugId, sounds, setSounds],
  );

  return (
    <Ctx.Provider value={value}>
      {/* Touch events bubble here from anywhere in the app: any touch wakes him. */}
      <View style={{ flex: 1 }} onTouchStart={poke}>
        {children}
      </View>
      <PandaWatcher onEvent={triggerMascot} onSulk={setSulking} />
    </Ctx.Provider>
  );
}

// ── Watcher: data changes → events ──────────────────────────────────────────
// Waits a few seconds after launch so loading or syncing stored data never
// reads as "you just logged this". Doses are watched only to decide whether
// yesterday had any log at all; a dose never triggers a reaction.
const SETTLE_MS = 4000;

function PandaWatcher({ onEvent, onSulk }: { onEvent: (e: MascotEvent, opts?: { firstMeal?: boolean }) => void; onSulk: (v: boolean) => void }) {
  const { doses } = useDoses();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const water = useWater();
  const nutrition = useNutrition();
  const [settled, setSettled] = useState(false);
  const liteLift = useLiteLiftOpen();
  // A live Gym Mode workout saves each set as it goes: the reaction waits for the workout to end (Home audit 11-21).
  const gymLive = useGymLive(); // start/end only, not every Gym Mode tap (C2 #2)
  // Rows saved during a held workout all land at once when it ends: judge them as one log, not a sync.
  const heldGym = useRef(false);
  const seenLifts = useRef<Set<string>>(new Set());
  const seenFood = useRef<Set<string>>(new Set());
  const waterCount = useRef(0);
  const goalDay = useRef<Record<string, string>>({});
  const lastWorkout = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(t);
  }, []);

  // Pro: a free account turning paid while the app is open is a purchase (or a
  // restore), never the launch-time entitlement load, which happens before `settled`.
  const { isPaid, entitlementsKnown } = useRevenueCat();
  const wasPaid = useRef<boolean | null>(null);
  useEffect(() => {
    if (!entitlementsKnown) return;
    if (settled && wasPaid.current === false && isPaid) onEvent('pro');
    wasPaid.current = isPaid;
  }, [isPaid, entitlementsKnown, settled, onEvent]);

  const today = localDateStr();

  // Lifts: a new session today is a finished workout (once per 45 min), or a
  // PR when it beats the best estimated 1RM already logged for that lift.
  useEffect(() => {
    if (!settled) {
      seenLifts.current = new Set(liftSessions.map((s) => s.id));
      return;
    }
    if (liteLift || gymLive) {
      if (gymLive) heldGym.current = true;
      return; // still adding sets (quick logger or Gym Mode): judge the rows once it's over
    }
    const fresh = liftSessions.filter((s) => !seenLifts.current.has(s.id));
    for (const s of fresh) seenLifts.current.add(s.id);
    const todays = fresh.filter((s) => s.date === today);
    const fromWorkout = heldGym.current;
    heldGym.current = false;
    if (!todays.length || (!fromWorkout && fresh.length > 3)) return; // a sync, not a log
    // The one PR rule (lib/lifts sessionIsPR): every fresh row is left out of the bar; a lift's first session counts.
    const freshIds = fresh.map((x) => x.id);
    // The account's very first lift is the first workout, not a PR (MilestoneMoments has the one big moment).
    const firstEver = !liftSessions.some((s) => !freshIds.includes(s.id) && s.sets.length > 0);
    const isPr = !firstEver && todays.some((s) => sessionIsPR(liftSessions, s.exerciseId, s.sets, freshIds));
    if (isPr) onEvent('pr');
    else if (Date.now() - lastWorkout.current > 45 * 60 * 1000) {
      lastWorkout.current = Date.now();
      onEvent('workout');
    }
  }, [liftSessions, settled, today, onEvent, liteLift, gymLive]);

  // Meals.
  useEffect(() => {
    if (!settled) {
      seenFood.current = new Set(nutritionLogs.map((l) => l.id));
      return;
    }
    const fresh = nutritionLogs.filter((l) => !seenFood.current.has(l.id));
    for (const l of fresh) seenFood.current.add(l.id);
    if (fresh.length && fresh.length <= 6 && fresh.some((l) => l.date === today)) {
      const freshIds = new Set(fresh.map((l) => l.id));
      const firstMeal = !nutritionLogs.some((l) => l.date === today && !freshIds.has(l.id));
      onEvent('meal', { firstMeal });
    }
  }, [nutritionLogs, settled, today, onEvent]);

  // Water.
  useEffect(() => {
    const n = water.entries.length;
    if (settled && n > waterCount.current) onEvent('water');
    waterCount.current = n;
  }, [water.entries.length, settled, onEvent]);

  // Protein or calorie goal reached today, once each.
  const { eaten, targets, hasTargets } = nutrition;
  useEffect(() => {
    for (const k of ['cal', 'p'] as const) {
      const hit = hasTargets && targets[k] > 0 && eaten[k] >= targets[k];
      if (!hit) continue;
      if (!settled) {
        goalDay.current[k] = today; // already met before launch: not news
        continue;
      }
      if (goalDay.current[k] !== today) {
        goalDay.current[k] = today;
        onEvent('goal');
      }
    }
  }, [eaten, targets, hasTargets, settled, today, onEvent]);

  // Missed yesterday: they've used the app before, logged nothing at all
  // yesterday, and nothing yet today.
  useEffect(() => {
    if (!settled) return;
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const yesterday = localDateStr(d);
    const days = new Set<string>([
      ...nutritionLogs.map((l) => l.date),
      ...liftSessions.map((s) => s.date),
      ...doses.map((x) => x.date),
      ...Object.keys(water.history).filter((k) => (water.history[k] ?? 0) > 0),
    ]);
    if (water.entries.length) days.add(today);
    const usedBefore = [...days].some((x) => x < yesterday);
    onSulk(usedBefore && !days.has(yesterday) && !days.has(today));
    // Only the settle moment and today's own logs decide this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled]);

  return null;
}

// ── The figure ──────────────────────────────────────────────────────────────
// E3: the strip his corner peek takes above the tab bar (his peek is PEEK_W x 0.95). Home's scroll
// stops above it, so on Home he never sits on a control, in any state or at any scroll position.
export const KUMA_LANE = Math.ceil(PEEK_W * 0.95);
const POP_H = 128;

export function PandaFigure({ home, sweatband }: { home: boolean; sweatband: boolean }) {
  const p = usePanda();
  const { width } = useWindowDimensions();
  const [idle, setIdle] = useState<{ pose: Pose; flip: boolean }>({ pose: 'peek-neutral', flip: false });

  const playing = p?.playing ?? null;
  const calm = p?.calm ?? false;
  const reduced = p?.reduced ?? false;
  // Low Power Mode / Reduce Motion: no idle blinking or looking around (reactions still play).
  const still = useCalmMotion();
  const asleep = p?.asleep ?? false;
  const sulk = home && (p?.sulking ?? false);
  const base: Pose = sulk ? 'peek-sad' : asleep ? 'peek-sleep' : sweatband ? 'peek-sweatband' : 'peek-neutral';

  // Idle life: blink every 4–6 s, look around every 10–20 s, chew every 2–3 min.
  useEffect(() => {
    if (calm || still || playing || asleep || sulk) {
      setIdle({ pose: base, flip: false });
      return;
    }
    setIdle({ pose: base, flip: false });
    const timers: ReturnType<typeof setTimeout>[] = [];
    const after = (ms: number, f: () => void) => timers.push(setTimeout(f, ms));
    const blink = () =>
      after(rand(4000, 6000), () => {
        setIdle({ pose: 'peek-blink', flip: false });
        after(160, () => setIdle({ pose: base, flip: false }));
        blink();
      });
    const look = () =>
      after(rand(10000, 20000), () => {
        setIdle({ pose: 'peek-look', flip: Math.random() < 0.5 });
        after(1400, () => setIdle({ pose: base, flip: false }));
        look();
      });
    const chew = () =>
      after(rand(120000, 180000), () => {
        setIdle({ pose: 'peek-chew', flip: false });
        after(3500, () => setIdle({ pose: base, flip: false }));
        chew();
      });
    blink();
    look();
    chew();
    return () => timers.forEach(clearTimeout);
  }, [calm, still, playing, asleep, sulk, base]);

  // A shrug pop when a sulking panda is tapped (until it finishes).
  const shrugId = p?.shrugId ?? 0;
  const [shrugDone, setShrugDone] = useState(0);

  const peekPose: Pose = playing?.kind === 'peek' ? playing.pose : idle.pose;
  // The peek wears the outfit on every screen (E10; E9 had it on Home only): with an outfit on, his resting
  // faces (neutral, blink, look) are the dressed peek, one image until per-pose art exists (E9: the
  // crop's eyes are the happy closed ones, so a blink changes nothing, and a look doesn't mirror him:
  // the outfits' props are one-sided and Caped Kuma's head sits off-centre for his cape). The
  // chew (the meal reaction), sad, asleep and the workout sweatband stay the plain panda, so those
  // reactions still read. `home` still decides the sulk (Home only).
  const peekArt = outfitArt(useKumaWearing(), 'peek');
  const dressed = peekArt && (peekPose === 'peek-neutral' || peekPose === 'peek-blink' || peekPose === 'peek-look');
  const hidePeek = playing?.kind === 'pop' || playing?.kind === 'run';

  return (
    <View style={styles.home} pointerEvents="box-none">
      <Animated.View style={{ opacity: hidePeek ? 0 : 1 }}>
        <Image
          source={dressed ? peekArt : IMG[sweatband && peekPose === 'peek-neutral' ? 'peek-sweatband' : peekPose]}
          style={[styles.peek, idle.flip && !playing && !dressed ? { transform: [{ scaleX: -1 }] } : null]}
          resizeMode="contain"
        />
      </Animated.View>
      {playing?.kind === 'pop' && <Pop key={p!.playId} steps={playing.steps} reduced={reduced} onDone={p!.done} />}
      {playing?.kind === 'peek' && <PeekTimer key={p!.playId} ms={playing.ms} onDone={p!.done} />}
      {playing?.kind === 'run' && <Run key={p!.playId} width={width} reduced={reduced} onDone={p!.done} />}
      {shrugId > shrugDone && !playing && (
        <Pop key={`s${shrugId}`} steps={[{ pose: 'shrug', ms: 1100 }]} reduced={reduced} onDone={() => setShrugDone(shrugId)} />
      )}
    </View>
  );
}

function PeekTimer({ ms, onDone }: { ms: number; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, ms);
    return () => clearTimeout(t);
  }, [ms, onDone]);
  return null;
}

// Full body springs up from behind the bar, plays its steps, drops back.
function Pop({ steps, reduced, onDone }: { steps: { pose: Pose; ms: number }[]; reduced: boolean; onDone: () => void }) {
  const [i, setI] = useState(0);
  const y = useSharedValue(reduced ? 0 : POP_H);
  const o = useSharedValue(reduced ? 0 : 1);
  const total = steps.reduce((s, x) => s + x.ms, 0);
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    let at = 0;
    steps.forEach((s, k) => {
      if (k > 0) timers.push(setTimeout(() => setI(k), at));
      at += s.ms;
    });
    if (reduced) {
      o.value = withSequence(withTiming(1, { duration: 200 }), withDelay(total - 400, withTiming(0, { duration: 200 }, (f) => f && runOnJS(onDone)())));
    } else {
      y.value = withSequence(
        withSpring(0, MOTION.character.panda),
        withDelay(total - 500, withTiming(POP_H, { duration: 260, easing: Easing.in(Easing.quad) }, (f) => f && runOnJS(onDone)())),
      );
    }
    return () => timers.forEach(clearTimeout);
    // One run per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }], opacity: o.value }));
  // The proud pop is a hero spot: he wears his outfit there, once its art exists (lib/kuma.ts art slots).
  const proudArt = outfitArt(useKumaWearing(), 'proud');
  const src = steps[i].pose === 'proud' && proudArt ? proudArt : IMG[steps[i].pose];
  return (
    <View style={styles.popClip} pointerEvents="none">
      <Animated.View style={st}>
        <Image source={src} style={styles.pop} resizeMode="contain" />
      </Animated.View>
    </View>
  );
}

// First meal of the day: runs left along the bottom leaving paw prints, eats,
// runs back home.
function Run({ width, reduced, onDone }: { width: number; reduced: boolean; onDone: () => void }) {
  const far = -(width - PEEK_W - 40);
  const x = useSharedValue(0);
  const [phase, setPhase] = useState<'out' | 'eat' | 'back'>('out');
  const [prints, setPrints] = useState<{ id: number; x: number }[]>([]);
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (reduced) {
      setPhase('eat');
      timers.push(setTimeout(onDone, EAT_MS + 400));
      return () => timers.forEach(clearTimeout);
    }
    x.value = withSequence(
      withTiming(far, { duration: RUN_MS, easing: Easing.inOut(Easing.quad) }),
      withDelay(EAT_MS, withTiming(0, { duration: RUN_MS, easing: Easing.inOut(Easing.quad) }, (f) => f && runOnJS(onDone)())),
    );
    for (let k = 1; k <= 6; k++) timers.push(setTimeout(() => setPrints((ps) => [...ps, { id: k, x: (far * k) / 7 }]), (RUN_MS * k) / 7));
    timers.push(
      setTimeout(() => {
        setPhase('eat');
        playSound('munch');
      }, RUN_MS),
    );
    timers.push(setTimeout(() => setPhase('back'), RUN_MS + EAT_MS));
    return () => timers.forEach(clearTimeout);
    // One run per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View style={styles.runLane} pointerEvents="none">
      {prints.map((pp) => (
        <Animated.View key={pp.id} entering={FadeIn.duration(MOTION.duration.fast)} exiting={FadeOut} style={[styles.print, { right: PEEK_W / 2 - pp.x, bottom: 4 + (pp.id % 2) * 7 }]}>
          <Paw />
        </Animated.View>
      ))}
      <Animated.View style={[styles.runner, st]}>
        <Image
          source={IMG[phase === 'eat' ? 'eat' : 'run']}
          style={[styles.runImg, phase === 'out' ? { transform: [{ scaleX: -1 }] } : null]}
          resizeMode="contain"
        />
      </Animated.View>
      <PrintFade prints={prints} clear={() => setPrints([])} />
    </View>
  );
}

function PrintFade({ prints, clear }: { prints: unknown[]; clear: () => void }) {
  useEffect(() => {
    if (!prints.length) return;
    const t = setTimeout(clear, 1600);
    return () => clearTimeout(t);
  }, [prints.length, clear, prints]);
  return null;
}

function Paw() {
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', gap: 2, marginBottom: 1 }}>
        {[0, 1, 2].map((k) => (
          <View key={k} style={styles.toe} />
        ))}
      </View>
      <View style={styles.pad} />
    </View>
  );
}

const styles = StyleSheet.create({
  home: { alignItems: 'flex-end', justifyContent: 'flex-end' },
  peek: { width: PEEK_W, height: PEEK_W * 0.95 },
  popClip: { position: 'absolute', right: 0, bottom: 0, width: POP_H, height: POP_H + 8, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end' },
  pop: { width: POP_H, height: POP_H },
  runLane: { position: 'absolute', right: 0, bottom: 0, height: 110, width: 2000 },
  runner: { position: 'absolute', right: 0, bottom: 0 },
  runImg: { width: 104, height: 92 },
  print: { position: 'absolute' },
  toe: { width: 3, height: 3, borderRadius: 2, backgroundColor: 'rgba(240,120,50,0.45)' },
  pad: { width: 8, height: 6, borderRadius: 4, backgroundColor: 'rgba(240,120,50,0.45)' },
});
