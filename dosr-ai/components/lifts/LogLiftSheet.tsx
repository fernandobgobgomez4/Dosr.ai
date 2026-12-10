// Log a lift — the bottom sheet for logging or editing one lift session, plus
// the custom-exercise sheet it opens. Moved out of app/more/progress.tsx
// (2026-09-24). The picker leads with Recent; sets are built one at a time
// (weight, centred reps, Add set) with Last time, Go ↑ and live PR pace.
// One lift logger (12-06, lab "One logger per pillar"): `compact` is Home's quick layout (what
// LiftLite was) on this same sheet and state; "More" opens the full sheet in place, scrolled to
// the sets. A new log saves each set the moment it's added (as Gym Mode does), so closing the app
// never loses one; Done just finishes the row. PRs follow lib/lifts priorBest1RM + beatsPR.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  Modal,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Pressable } from '../Pressable';
import Animated from 'react-native-reanimated';
import { SheetGrip, SheetRoot, SheetScroll, useSheetDrag } from '../SheetDrag';
import { KeyboardRoom, SheetKeyboard } from '../SheetKeyboard';
import { LiteSheet } from '../home/LiteSheet';
import { useTheme } from '../../lib/ThemeContext';
import { useOnAccent } from '../nutrition/kit';
import { CARD_DEPTH } from '../../lib/depth';
import { haptic } from '../../lib/haptics';
import { fonts, RADIUS, SCRIM, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { Icon } from '../Icon';
import { DatePickerField } from '../DatePickerField';
import { Bounce } from '../Bounce';
import {
  LIFT_EXERCISES,
  LIFT_EQUIP_LABEL,
  beatsPR,
  sessionIsPR,
  estimate1RM,
  fmtLiftSet,
  priorBest1RM,
  sessionVolume,
  sessionBest1RM,
  topSetOf,
  type CustomExercise,
  type LiftSession,
  type LiftSet,
} from '../../lib/lifts';
import { localDateStr } from '../../lib/dates';
import { useBodyLogs, useGymSetup, useLiftSessions } from '../../lib/AppDataContext';
import { rememberedBar, routeFor, setupFieldsFor, type LoaderKind } from '../../lib/liftLoaders';
import { barsFor, barbellTotal, plateUnit, roundWeight, splitBarbell, splitPerSide } from '../../lib/plates';
import { AssistLoader, ASSIST_STEPS, snapAssist } from './AssistLoader';
import { MachineSetupCard } from './MachineSetupCard';
import { BarbellLoader, type LoadedPlate } from './BarbellLoader';
import { DumbbellLoader } from './DumbbellLoader';
import { HornLoader } from './HornLoader';
import { MachineDrawing } from './MachineDrawing';
import { FamilyLessonRow } from '../learn/FamilyLessonRow';
import { StackLoader, STACK_STEPS, stackFor } from './StackLoader';
import { parseNum } from '../../lib/numericField';
import { startRest } from '../../lib/restTimer';
import { RestPill } from './RestPill';
import { setLiteLiftOpen } from '../../lib/liteLift';
import { flushPersistentWrites } from '../../lib/storage';

import { AppTextInput, fieldStyle, fieldLabel } from '../Input';
const kgToLb = (kg: number) => kg * 2.20462;
const lbToKg = (lb: number) => lb / 2.20462;
const todayStr = () => localDateStr();

// ── Custom exercise bottom sheet ─────────────────────────────────────────────
const MUSCLES = [
  'Chest', 'Shoulders', 'Triceps', 'Back', 'Biceps', 'Forearms', 'Quads',
  'Hamstrings', 'Glutes', 'Calves', 'Core', 'Cardio', 'Other',
];
const EQUIPS = [
  { id: 'barbell', l: 'Barbell' },
  { id: 'dumbbell', l: 'Dumbbell' },
  { id: 'machine', l: 'Machine' },
  { id: 'cable', l: 'Cable' },
  { id: 'bw', l: 'Bodyweight' },
];

function CustomExerciseSheet({
  onClose,
  onSave,
}: {
  onClose: () => void;
  onSave: (ex: CustomExercise) => void;
}) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C2 #8)
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState('Chest');
  const [equip, setEquip] = useState('barbell');
  const valid = name.trim().length >= 2;

  const muscleToCat = (m: string) =>
    ['Chest', 'Shoulders', 'Triceps'].includes(m)
      ? 'push'
      : ['Back', 'Biceps', 'Forearms'].includes(m)
        ? 'pull'
        : ['Quads', 'Hamstrings', 'Glutes', 'Calves'].includes(m)
          ? 'legs'
          : 'core';

  const save = () => {
    if (!valid) return;
    haptic('medium');
    onSave({
      id: `cu_${Date.now()}`,
      l: name.trim(),
      cat: muscleToCat(muscle),
      muscle,
      equip,
    });
  };

  const labelStyle = fieldLabel(colors);

  // Drawn inside Log Lift's own Modal as a full-cover layer, not as a second
  // <Modal>: iOS won't present a modal on top of an already-presented one, and
  // a half-presented one swallows taps (the "stuck panel" bug, 11-06).
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 20 }}>
      <SheetKeyboard>
        <View style={{ flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <KeyboardRoom
            closedMax="85%"
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: RADIUS.sheet,
              borderTopRightRadius: RADIUS.sheet,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: SPACE.xl, paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 28 /* own geometry: scroll-end clearance */ }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={{
                  width: 40,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: colors.border,
                  alignSelf: 'center',
                  marginBottom: SPACE.lg,
                }}
              />
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: SPACE.lg,
                }}
              >
                <View>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.xs,
                      color: colors.mutedHi,
                      fontWeight: '600',
                      fontFamily: fonts.semibold,
                      letterSpacing: 1.1,
                      textTransform: 'uppercase',
                    }}
                  >
                    Custom
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.xl,
                      fontWeight: '800',
                      color: colors.white,
                      fontFamily: fonts.extrabold,
                      letterSpacing: -0.55,
                      marginTop: 2,
                    }}
                  >
                    Add exercise
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  hitSlop={6}
                  style={{
                    backgroundColor: colors.sub,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: RADIUS.md,
                    width: 36,
                    height: 36,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="x" size={14} color={colors.muted} />
                </Pressable>
              </View>

              <View style={{ marginBottom: SPACE.lg }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={labelStyle}>Exercise name</Text>
                <AppTextInput
                  maxLength={80}
                  value={name}
                  onChangeText={setName}
                  placeholder="e.g. Cable Pullover, Trap Bar Carry"
                  placeholderTextColor={colors.muted}
                  autoFocus
                  style={{
                    backgroundColor: colors.bg,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: RADIUS.md,
                    paddingVertical: SPACE.md,
                    paddingHorizontal: SPACE.md,
                    color: colors.white,
                    fontSize: SIZE.sm,
                    fontFamily: fonts.medium,
                    fontWeight: '500',
                  }}
                />
              </View>

              <View style={{ marginBottom: SPACE.lg }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={labelStyle}>Muscle group</Text>
                <View style={{ flexDirection: 'row', gap: 5 /* own geometry: tight chip row */, flexWrap: 'wrap' }}>
                  {MUSCLES.map((m) => {
                    const sel = muscle === m;
                    return (
                      <Pressable
                        key={m}
                        onPress={() => setMuscle(m)}
                        hitSlop={6}
                        style={{
                          backgroundColor: sel ? colors.emDim : colors.card,
                          borderWidth: 1,
                          borderColor: sel ? colors.emLine : colors.border,
                          borderRadius: RADIUS.sm,
                          paddingVertical: SPACE.sm,
                          paddingHorizontal: SPACE.md,
                        }}
                      >
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                          style={{
                            fontSize: SIZE.xs,
                            fontWeight: '700',
                            fontFamily: fonts.bold,
                            color: sel ? colors.em : colors.text,
                          }}
                        >
                          {m}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={{ marginBottom: SPACE.lg }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={labelStyle}>Equipment</Text>
                <View style={{ flexDirection: 'row', gap: 5 /* own geometry: five equal buttons across */ }}>
                  {EQUIPS.map((eq) => {
                    const sel = equip === eq.id;
                    return (
                      <Pressable
                        key={eq.id}
                        onPress={() => setEquip(eq.id)}
                        hitSlop={6}
                        style={{
                          flex: 1,
                          backgroundColor: sel ? colors.emDim : colors.card,
                          borderWidth: 1,
                          borderColor: sel ? colors.emLine : colors.border,
                          borderRadius: RADIUS.sm,
                          paddingVertical: SPACE.md,
                          paddingHorizontal: 2,
                          alignItems: 'center',
                        }}
                      >
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                          style={{
                            fontSize: 10.5, // own geometry: five equal buttons across ("Bodyweight")
                            fontWeight: '700',
                            fontFamily: fonts.bold,
                            color: sel ? colors.em : colors.text,
                          }}
                        >
                          {eq.l}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <Bounce
                onPress={save}
                disabled={!valid}
                haptic={null}
                style={{
                  backgroundColor: valid ? colors.em : colors.sub,
                  paddingVertical: SPACE.lg,
                  minHeight: 52,
                  borderRadius: RADIUS.md,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: SPACE.sm,
                }}
              >
                {valid && <Icon name="check" size={15} color={onAccent} strokeWidth={3} />}
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{
                    fontSize: SIZE.md,
                    fontWeight: '800',
                    fontFamily: fonts.extrabold,
                    color: valid ? onAccent : colors.muted,
                    letterSpacing: -0.13,
                  }}
                >
                  Save exercise
                </Text>
              </Bounce>
            </ScrollView>
          </KeyboardRoom>
        </View>
      </SheetKeyboard>
    </View>
  );
}

// ── Log lift bottom sheet ────────────────────────────────────────────────────
const EQUIP_FILTERS = [
  { id: 'all', l: 'All' },
  { id: 'barbell', l: 'Barbell' },
  { id: 'dumbbell', l: 'Dumbbell' },
  { id: 'machine', l: 'Machine' },
  { id: 'cable', l: 'Cable' },
  { id: 'bw', l: 'Bodyweight' },
];

const byNewest = (a: LiftSession, b: LiftSession) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id);

export function LogLiftSheet({
  unitSystem,
  customExercises,
  addCustomExercise,
  sessions,
  initial,
  startExerciseId,
  onClose,
  onSave,
  onDelete,
  compact,
  subtitle,
  above,
}: {
  unitSystem: string;
  customExercises: CustomExercise[];
  addCustomExercise: (ex: CustomExercise) => void;
  // Every logged session, for Recent, Last time, "n× logged" and PR checks.
  sessions: LiftSession[];
  initial?: LiftSession;
  // Open straight on this lift (the lift detail's "Log <lift>" button).
  startExerciseId?: string;
  onClose: () => void;
  // A new log is already in the list when this fires (saved set by set): the caller only confirms it.
  // An edit (`initial`) is the caller's to write. `pr` uses the one PR rule (lib/lifts beatsPR).
  // `prior` is the best it had to beat (0 = the first session of this lift).
  onSave: (session: Omit<LiftSession, 'id'>, done: { pr: boolean; best1RM: number; prior: number }) => void;
  // Editing only: offers "Delete session" under Save (the caller confirms).
  onDelete?: () => void;
  // Home's quick layout (the K card's "Log one lift"): one lift, 1-2 taps, "More" for the rest.
  compact?: boolean;
  subtitle?: string;
  // Home's played card, drawn lifted over the shade (compact only).
  above?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C2 #8)
  const { weights, setWeights } = useBodyLogs();
  const { machineSetups, setMachineSetups } = useGymSetup();
  const { setLiftSessions } = useLiftSessions();
  // Swipe down closes (Alex 1.0.5), from the log and the exercise picker alike.
  // Sets added here are never thrown away by a stray tap, a swipe or Android back: closing a new
  // log that has sets saves it (same rule as Gym Mode and the Home quick logger). Edits still cancel.
  const dismissRef = useRef(onClose);
  const drag = useSheetDrag(() => dismissRef.current());
  const isImperial = unitSystem === 'imperial';
  const unitP = plateUnit(unitSystem);
  const weightUnit = isImperial ? 'lb' : 'kg';
  // One tap of the weight stepper and "Go ↑": the smallest pair of plates.
  const step = isImperial ? 5 : 2.5;
  const toDisplay = (kg: number) => (isImperial ? kgToLb(kg) : kg);
  const toKg = (display: number) => (isImperial ? lbToKg(display) : display);
  const shown = (kg: number) => roundWeight(toDisplay(kg), unitP);

  // Sessions other than the one being edited: what "before" means.
  // Worked out once per change to the logged sessions, not on every stepper tap or keystroke
  // (B2 #3, 11-26): this sheet re-renders constantly mid-workout and the history only grows.
  const editingId = initial?.id;
  // A new log's own row (written set by set): never part of "before", so it can't be its own PR bar.
  const [ownId] = useState(() => `ls_${Date.now()}`);
  const history = useMemo(() => sessions.filter((s) => s.id !== editingId && s.id !== ownId), [sessions, editingId, ownId]);
  // Celebrations and the panda wait while a new log is open: its row changes with every set
  // (the same hold Gym Mode gets, lib/liteLift.ts).
  useEffect(() => {
    if (initial) return;
    setLiteLiftOpen(true);
    return () => setLiteLiftOpen(false);
  }, [initial]);
  const newest = useMemo(() => history.slice().sort(byNewest), [history]);
  const lastById = useMemo(() => {
    const m = new Map<string, LiftSession>();
    for (const s of newest) if (!m.has(s.exerciseId)) m.set(s.exerciseId, s);
    return m;
  }, [newest]);
  const lastSessionOf = (id: string) => lastById.get(id);
  // The set that best shows the session: its heaviest.
  const topSet = (s: LiftSession | undefined) => (s ? topSetOf(s.sets) : undefined);
  // An assisted set reads by its counterweight ("−60×8"): that's the number
  // you set on the machine.
  const fmtSet = (x: LiftSet) => fmtLiftSet(x, shown);

  const [exerciseId, setExerciseId] = useState(initial?.exerciseId ?? startExerciseId ?? newest[0]?.exerciseId ?? 'bench');
  const [date, setDate] = useState(initial?.date ?? todayStr());
  // Committed sets, in display units.
  const [sets, setSets] = useState<{ weight: number; reps: number; assist?: number }[]>(
    initial ? initial.sets.map((x) => ({ weight: shown(x.weight), reps: x.reps, ...(x.assist != null ? { assist: shown(x.assist) } : {}) })) : [],
  );
  // The set being built. Starts from the last set logged, or last time's top set.
  const seed = (id: string) => {
    const t = topSet(lastSessionOf(id));
    return { weight: t && t.weight > 0 ? String(shown(t.weight)) : '', reps: t?.reps ?? 8 };
  };
  const firstSeed = initial?.sets.length
    ? { weight: String(shown(initial.sets[initial.sets.length - 1].weight) || ''), reps: initial.sets[initial.sets.length - 1].reps }
    : seed(initial?.exerciseId ?? exerciseId);
  const [weightText, setWeightText] = useState(firstSeed.weight === '0' ? '' : firstSeed.weight);
  const [reps, setReps] = useState(firstSeed.reps);

  // ── Loaders ────────────────────────────────────────────────────────────────
  // Which loader an exercise opens (lib/liftLoaders). Barbell and Smith lifts
  // load plates on a drawn bar; the rest keep the weight field until their
  // loaders land.
  const exById = (id: string) =>
    LIFT_EXERCISES.find((e) => e.id === id) ?? customExercises.find((e) => e.id === id);
  const loaderFor = (id: string) => routeFor(exById(id), machineSetups[id]?.loader).loader;
  const barOptionsFor = (id: string) => barsFor(id, unitP);
  // The bar this exercise used last time (a chip or a custom weight), if it
  // was saved in this unit.
  const barFor = (id: string) => rememberedBar(id, unitP, machineSetups[id]);
  const plateId = useRef(1);
  // A total as plates on `bar`, or null when real plates can't make it exactly.
  const asPlates = (total: number, b: number): LoadedPlate[] | null => {
    if (!(total >= b)) return null;
    const { plates: p, remainder } = splitBarbell(unitP, total, b);
    return remainder > 0.001 ? null : p.map((w) => ({ id: plateId.current++, w }));
  };
  // A rebuilt plate list keeps the id of every plate that stays (matched by weight, in order), so
  // only the plates that are actually new slide on (remount audit #8, same as GymLoader's keepIds).
  const keepIds = (prev: LoadedPlate[], next: LoadedPlate[]): LoadedPlate[] => {
    const pool = [...prev];
    return next.map((p) => {
      const k = pool.findIndex((q) => q.w === p.w);
      return k >= 0 ? pool.splice(k, 1)[0] : p;
    });
  };
  const startEx = initial?.exerciseId ?? exerciseId;
  const startW = parseNum(firstSeed.weight) || 0;
  const [bar, setBar] = useState(() => barFor(startEx));
  const [plates, setPlates] = useState<LoadedPlate[]>(
    () => (startW > 0 ? asPlates(startW, barFor(startEx)) : null) ?? [],
  );
  const [newestPlate, setNewestPlate] = useState<number | null>(null);
  // "Type it": an odd weight, or a preference, switches the bar off for this set.
  // Pin stacks (cables, selectorised machines): the plate size is remembered
  // per machine; a total becomes a pin position plus add-ons.
  const stepFor = (id: string) => {
    const saved = machineSetups[id]?.stackStep;
    return STACK_STEPS[unitP].some((x) => x.step === saved) ? (saved as number) : STACK_STEPS[unitP][0].step;
  };
  const asStack = (total: number, step: number) => stackFor(unitP, total, step);
  const [stack, setStack] = useState(() => {
    const st = stepFor(startEx);
    return (startW > 0 ? asStack(startW, st) : null) ?? { pin: 1, step: st, addon: 0 };
  });
  // Plate-loaded machines: plates on one horn (the other matches), plus an
  // optional sled weight shown in the live total. The sled never counts: the set
  // is saved as plates only, so PRs, charts and Gym Mode all read plates (C2 #23).
  const SLED = unitP === 'lb' ? 100 : 45;
  const asHorn = (total: number): LoadedPlate[] | null => {
    if (!(total > 0)) return null;
    const { plates: p, remainder } = splitPerSide(unitP, total / 2);
    return remainder > 0.001 ? null : p.map((w) => ({ id: plateId.current++, w }));
  };
  const [horn, setHorn] = useState<LoadedPlate[]>(
    () => (startW > 0 && loaderFor(startEx) === 'plates' ? asHorn(startW) : null) ?? [],
  );
  const [sledOn, setSledOn] = useState(false);
  // Assisted machines: the counterweight (display unit). Editing restores the
  // last set's; a new log starts from last time's, else half the stack.
  const assistSeed = (id: string) => {
    const t = topSet(lastSessionOf(id));
    return t?.assist != null ? snapAssist(unitP, shown(t.assist)) : ASSIST_STEPS[unitP].step * 6;
  };
  const [assist, setAssist] = useState(() => {
    const last = initial?.sets[initial.sets.length - 1];
    return last?.assist != null ? snapAssist(unitP, shown(last.assist)) : assistSeed(startEx);
  });
  // Body weight for the session: the latest entry on or before the date, else
  // the latest there is, else what gets typed into the loader (and logged).
  const [bwTyped, setBwTyped] = useState<number | null>(null);
  // The assisted box's "commit what's typed now", and whether it holds uncommitted text. Add set and
  // Save don't blur the box, so they commit it first (C2 #1 verify).
  const bwCommit = useRef<(() => number | null) | null>(null);
  const [bwPending, setBwPending] = useState(false);
  const weightsByDate = useMemo(() => weights.slice().sort((a, b) => a.date.localeCompare(b.date)), [weights]);
  const bwEntry = useMemo(
    () => weightsByDate.filter((w) => w.date <= date).pop() ?? weightsByDate[weightsByDate.length - 1],
    [weightsByDate, date],
  );
  const bodyWeight = bwTyped ?? (bwEntry ? shown(bwEntry.kg) : null);
  const bodyWeightDate = bwTyped == null && bwEntry ? bwEntry.date.slice(5).replace('-', '/') : undefined;
  // Can the current loader make this total exactly?
  const canMake = (id: string, w: number, b = bar) =>
    loaderFor(id) === 'barbell'
      ? asPlates(w, b) !== null
      : loaderFor(id) === 'stack'
        ? asStack(w, stepFor(id)) !== null
        : loaderFor(id) === 'plates'
          ? asHorn(w) !== null
          : true;
  const [typed, setTyped] = useState(() => startW > 0 && !canMake(startEx, startW, barFor(startEx)));
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [search, setSearch] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [equipFilter, setEquipFilter] = useState('all');
  const [showCustom, setShowCustom] = useState(false);

  // Memoised so a re-render of this sheet (a rep tap, a plate) doesn't rebuild ~230 rows' data,
  // and a keystroke in search rebuilds only the filter (C2 #6).
  const allExercises = useMemo(
    () => [...LIFT_EXERCISES, ...customExercises.map((e) => ({ ...e, custom: true }))],
    [customExercises],
  );
  const exercise = allExercises.find((e) => e.id === exerciseId);
  const { filteredExercises, recent } = useMemo(() => {
    const matches = (e: { l: string; muscle: string; equip: string }) => {
      if (equipFilter !== 'all' && e.equip !== equipFilter) return false;
      if (!search) return true;
      const q = search.toLowerCase();
      return (
        e.l.toLowerCase().includes(q) ||
        e.muscle.toLowerCase().includes(q) ||
        (LIFT_EQUIP_LABEL[e.equip] || '').toLowerCase().includes(q)
      );
    };
    // Recent: the latest session per exercise, newest first, top four — so a lift
    // you do every week is one tap away without searching or scrolling.
    const rec: { ex: (typeof allExercises)[number]; last: LiftSession }[] = [];
    for (const s of newest) {
      if (rec.length >= 4) break;
      if (rec.some((r) => r.ex.id === s.exerciseId)) continue;
      const ex = allExercises.find((e) => e.id === s.exerciseId);
      if (ex && matches(ex)) rec.push({ ex, last: s });
    }
    return { filteredExercises: allExercises.filter(matches), recent: rec };
  }, [allExercises, search, equipFilter, newest]);
  const loggedCount = useMemo(
    () =>
      history.reduce<Record<string, number>>((acc, s) => {
        acc[s.exerciseId] = (acc[s.exerciseId] ?? 0) + 1;
        return acc;
      }, {}),
    [history],
  );

  const ago = (d: string) => {
    if (!/^\d{4}-\d{2}-\d{2}/.test(d)) return '';
    const days = Math.round(
      (new Date(`${todayStr()}T00:00:00`).getTime() - new Date(`${d}T00:00:00`).getTime()) / 86400000,
    );
    return days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 7 ? `${days}d ago` : d.slice(5).replace('-', '/');
  };

  const pickExercise = (id: string) => {
    setExerciseId(id);
    setPickerOpen(false);
    setSearch('');
    // A new log starts the builder from this lift's last top set.
    const b = barFor(id);
    setBar(b);
    if (!initial && sets.length === 0) {
      const s = seed(id);
      setReps(s.reps);
      applyWeight(parseNum(s.weight) || 0, id, b);
    } else {
      applyWeight(onBar ? barbellTotal(bar, plates.map((p) => p.w)) : parseNum(weightText) || 0, id, b);
    }
    // Sets already saved move with the lift they're now on.
    if (sets.length) persist(sets, id);
  };

  const isBodyweight = exercise?.equip === 'bw';
  const loader = loaderFor(exerciseId);
  const onBar = loader === 'barbell' && !typed;
  const onStack = loader === 'stack' && !typed;
  const onRack = loader === 'dumbbell';
  const onHorn = loader === 'plates' && !typed;
  const onAssist = loader === 'assisted';
  const hornPlates = horn.reduce((sum, p) => sum + p.w, 0) * 2;
  const family = routeFor(exById(exerciseId), machineSetups[exerciseId]?.loader).family;
  const builderWeight = onBar
    ? barbellTotal(bar, plates.map((p) => p.w))
    : onStack
      ? stack.pin * stack.step + stack.addon
      : onHorn
        ? hornPlates
        : onAssist
          ? bodyWeight != null
            ? Math.max(0, Math.round((bodyWeight - assist) * 100) / 100)
            : NaN
          : parseNum(weightText);
  const builderOk =
    reps > 0 &&
    (onBar || onStack || onHorn || onAssist ? builderWeight > 0 : isBodyweight ? weightText.trim() === '' || !isNaN(builderWeight) : builderWeight > 0);
  const builderSet = { weight: isNaN(builderWeight) ? 0 : builderWeight, reps, ...(onAssist ? { assist } : {}) };
  // Assisted, no body weight yet, but one is typed and not committed: the buttons stay live and
  // commit it on press. A press with an unbelievable number commits nothing and logs nothing.
  const bwWaiting = onAssist && bodyWeight == null && bwPending && reps > 0;
  const flushBw = (): number | null => {
    const d = bwCommit.current?.() ?? null;
    Keyboard.dismiss();
    return d;
  };
  const assistedSet = (bwDisplay: number) => ({ weight: Math.max(0, Math.round((bwDisplay - assist) * 100) / 100), reps, assist });

  // PRs are judged against every other session of this exercise.
  const priorBestKg = useMemo(() => priorBest1RM(history, exerciseId), [history, exerciseId]);
  const est = (x: { weight: number; reps: number }) => estimate1RM(toKg(x.weight), x.reps);
  const builderEst = builderOk ? est(builderSet) : 0;
  // Plate-loaded sets are already plates only (the sled never counts), so the pace reads the set.
  const prEst = builderEst;
  const prPace = beatsPR(priorBestKg, prEst);

  const lastTime = lastSessionOf(exerciseId);
  const lastTop = topSet(lastTime);
  // Sets the builder's weight for the current (or given) lift: as plates when
  // the lift is on a bar and real plates make it, otherwise as a typed number.
  function applyWeight(w: number, id = exerciseId, b = bar) {
    setWeightText(w > 0 ? String(w) : '');
    setNewestPlate(null);
    const kind = loaderFor(id);
    if (kind === 'barbell') {
      const p = w > 0 ? asPlates(w, b) : [];
      if (p) setPlates((prev) => keepIds(prev, p));
      setTyped(!p);
    } else if (kind === 'stack') {
      const st = stepFor(id);
      const next = w > 0 ? asStack(w, st) : { pin: 1, step: st, addon: 0 };
      if (next) setStack(next);
      setTyped(!next);
    } else if (kind === 'plates') {
      const h = w > 0 ? asHorn(w) : [];
      if (h) setHorn((prev) => keepIds(prev, h));
      setSledOn(false);
      setTyped(!h);
    } else if (kind === 'assisted') {
      // The load is body weight minus the counterweight: back out the assist.
      if (bodyWeight != null && w > 0) setAssist(snapAssist(unitP, bodyWeight - w));
      setTyped(false);
    } else {
      setTyped(false);
    }
  }
  // `a` is an assisted set's counterweight (display unit), which beats `w`.
  const load = (w: number, r: number, a?: number) => {
    haptic('tick');
    if (a != null && loaderFor(exerciseId) === 'assisted') setAssist(snapAssist(unitP, a));
    else applyWeight(w);
    setReps(r);
  };
  const nudgeWeight = (dir: 1 | -1) => {
    haptic('tick');
    const next = Math.max(0, Math.round(((isNaN(builderWeight) ? 0 : builderWeight) + dir * step) * 100) / 100);
    setWeightText(next > 0 ? String(next) : '');
  };
  // Tapping a set opens it for editing: the builder loads it, the button turns
  // into "Update set N", and tapping the same set again lets it go.
  const [editing, setEditing] = useState<number | null>(null);
  const addSet = () => {
    let set = builderSet;
    if (!builderOk) {
      const d = bwWaiting ? flushBw() : null;
      if (d == null) return;
      set = assistedSet(d);
      // Assist at or above body weight: the weigh-in is kept, but there is no load to log.
      if (set.weight <= 0) return;
    }
    haptic('light');
    if (editing != null && editing < sets.length) {
      const at = editing;
      commitSets(sets.map((x, idx) => (idx === at ? set : x)));
      setEditing(null);
      return;
    }
    commitSets([...sets, set]);
    // Rest starts by itself (lib/restTimer.ts), only when logging today, not when editing an old session.
    if (!initial && date === todayStr()) startRest(exerciseId, sets.length + 2, customExercises);
  };
  const removeSet = (i: number) => {
    commitSets(sets.filter((_, idx) => idx !== i));
    setEditing((e) => (e == null || e === i ? null : e > i ? e - 1 : e));
  };
  const tapSet = (i: number) => {
    if (editing === i) {
      haptic('tick');
      setEditing(null);
      return;
    }
    const x = sets[i];
    if (!x) return;
    load(x.weight, x.reps, x.assist);
    setEditing(i);
  };

  // Repeat last session (tunneling D, 12-08): one tap drops all of last time's sets in, and since a
  // new log saves as it goes, they're saved already. Beside Load / Go ↑, never instead of them; only
  // on a new log with nothing added yet, so it never overwrites sets.
  const repeatN = !initial && !sets.length && lastTime ? lastTime.sets.length : 0;
  const repeatLast = () => {
    if (!lastTime || sets.length) return;
    haptic('light');
    setEditing(null);
    commitSets(lastTime.sets.map((x) => ({ weight: shown(x.weight), reps: x.reps, ...(x.assist != null ? { assist: shown(x.assist) } : {}) })));
  };
  const repeatBtn = repeatN > 0 ? (
    <Pressable
      onPress={repeatLast}
      accessibilityRole="button"
      accessibilityLabel={`Repeat last session: ${repeatN} set${repeatN === 1 ? '' : 's'}, saved as they go in`}
      style={{ minHeight: 44, borderRadius: RADIUS.md, backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE.md }}
    >
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.extrabold, color: colors.em }}>
        Repeat {repeatN} set{repeatN === 1 ? '' : 's'}
      </Text>
    </Pressable>
  ) : null;

  // Saving with nothing added but a valid set in the builder logs that set, so
  // "Save" never silently drops what's on screen.
  const toSave = sets.length > 0 ? sets : builderOk ? [builderSet] : [];
  const toStored = (x: { weight: number; reps: number; assist?: number }): LiftSet => ({
    weight: parseNum(toKg(x.weight).toFixed(2)),
    reps: x.reps,
    ...(x.assist != null ? { assist: parseNum(toKg(x.assist).toFixed(2)) } : {}),
  });
  const validSets: LiftSet[] = toSave.map(toStored);
  const canSave = validSets.length > 0;
  const saveLive = canSave || bwWaiting; // a typed body weight makes the builder's set saveable on press
  const previewBest = sessionBest1RM(validSets);
  const previewVol = sessionVolume(validSets);
  // A PR tag on each committed set that beats everything before it.
  let running = priorBestKg;
  const setRows = sets.map((x) => {
    const e = est(x);
    const pr = priorBestKg > 0 && e > running;
    running = Math.max(running, e);
    return { ...x, pr };
  });

  // A new log saves as it goes (port of LiftLite's persist, the same thing Gym Mode's Done does):
  // the row is created on the first set, rewritten on every change, removed when the last set goes.
  // An edit (`initial`) still saves only on Save, so closing it cancels.
  const wrote = useRef(false);
  const saved = useRef(false);
  type Built = { weight: number; reps: number; assist?: number };
  // The row in place when it's there on the same date (no re-sort of the whole history per set);
  // a sort only when it's new or its date moved.
  const upsertOwn = (prev: LiftSession[], row: LiftSession) => {
    const at = prev.findIndex((x) => x.id === row.id);
    if (at >= 0 && prev[at].date === row.date) return prev.map((x, i) => (i === at ? row : x));
    return [...prev.filter((x) => x.id !== row.id), row].sort((a, b) => a.date.localeCompare(b.date));
  };
  function persist(next: Built[], id = exerciseId, d = date) {
    if (initial || saved.current) return;
    if (!next.length) {
      if (wrote.current) setLiftSessions((prev) => prev.filter((x) => x.id !== ownId));
      wrote.current = false;
      return;
    }
    const row: LiftSession = { id: ownId, date: d, exerciseId: id, sets: next.map(toStored), ...(notes ? { notes } : {}) };
    wrote.current = true;
    setLiftSessions((prev) => upsertOwn(prev, row));
    flushPersistentWrites(); // an app kill right after the tap still keeps the set (as Gym Mode's Done)
  }
  function commitSets(next: Built[]) {
    setSets(next);
    persist(next);
  }
  const pickDate = (d: string) => {
    setDate(d);
    if (sets.length) persist(sets, exerciseId, d);
  };

  // A new log's button: its sets are already in, so it only finishes.
  const doneLabel = `Done · ${sets.length} set${sets.length === 1 ? '' : 's'} saved`;
  const save = () => {
    if (saved.current) return;
    // A body weight still in the box: commit it now (the press didn't blur it). With no set on the
    // list, it also makes the builder's assisted set loggable.
    let out = validSets;
    let bwSave = bwTyped;
    if (bwWaiting) {
      const d = flushBw();
      if (d != null) {
        bwSave = d;
        // No load when the assist is at or above body weight: keep the weigh-in, log no set.
        if (!sets.length && assistedSet(d).weight > 0) out = [toStored(assistedSet(d))];
      }
    }
    if (!out.length) return;
    haptic('success');
    // Remember the bar for next time when it isn't the standard one (a lighter
    // or custom bar, or a Smith machine's).
    if (loader === 'barbell' && (bar !== barOptionsFor(exerciseId)[0] || machineSetups[exerciseId]?.bar != null)) {
      setMachineSetups((prev) => ({
        ...prev,
        [exerciseId]: { ...prev[exerciseId], settings: prev[exerciseId]?.settings ?? {}, bar, barUnit: unitP, updatedAt: new Date().toISOString() },
      }));
    }
    if (loader === 'stack' && (stack.step !== STACK_STEPS[unitP][0].step || machineSetups[exerciseId]?.stackStep != null)) {
      setMachineSetups((prev) => ({
        ...prev,
        [exerciseId]: { ...prev[exerciseId], settings: prev[exerciseId]?.settings ?? {}, stackStep: stack.step, updatedAt: new Date().toISOString() },
      }));
    }
    // A body weight typed into the assisted loader is a real reading: it goes
    // into the Body log for the session's date (one entry per day).
    if (onAssist && bwSave != null) {
      const kg = parseNum(toKg(bwSave).toFixed(2));
      setWeights((prev) => [...prev.filter((w) => w.date !== date), { date, kg }].sort((a, b) => a.date.localeCompare(b.date)));
    }
    const session = { date, exerciseId, sets: out, notes };
    const best1RM = sessionBest1RM(out);
    if (!initial) {
      // The row is already there set by set; this writes its final form (notes, or the builder's one set).
      const row: LiftSession = { id: ownId, ...session };
      setLiftSessions((prev) => upsertOwn(prev, row));
      flushPersistentWrites();
      saved.current = true;
    }
    // At Done: the one session rule (a lift's first session ever counts too); per-set tags stay beatsPR.
    // The account's very first lift log is not a PR: MilestoneMoments' "First workout" is its one celebration,
    // so every caller shows its plain "Lift logged" toast then.
    const firstEver = !sessions.some((x) => x.id !== ownId && x.sets.length > 0);
    onSave(session, { pr: !initial && !firstEver && sessionIsPR(sessions, exerciseId, out, [ownId]), best1RM, prior: priorBestKg });
  };

  const dismiss = () => {
    if (!initial && sets.length > 0 && canSave) save();
    else onClose();
  };
  dismissRef.current = dismiss;

  // The machine's own card: named settings, and the type switch for gyms
  // whose version differs. Both save straight away; they're preferences.
  const setupFields = setupFieldsFor(family);
  const saveSettings = (settings: Record<string, number | string>) =>
    setMachineSetups((prev) => ({
      ...prev,
      [exerciseId]: { ...prev[exerciseId], settings, updatedAt: new Date().toISOString() },
    }));
  const switchLoader = (kind: LoaderKind) => {
    if (kind === loader) return;
    haptic('tick');
    setMachineSetups((prev) => ({
      ...prev,
      [exerciseId]: { ...prev[exerciseId], settings: prev[exerciseId]?.settings ?? {}, loader: kind, updatedAt: new Date().toISOString() },
    }));
    // Carry the weight over so the other loader opens on the same number.
    const w = isNaN(builderWeight) ? 0 : builderWeight;
    setWeightText(w > 0 ? String(w) : '');
    setTyped(false);
    if (kind === 'barbell') {
      const p = w > 0 ? asPlates(w, bar) : [];
      if (p) setPlates(p);
      else setTyped(true);
    } else if (kind === 'stack') {
      const next = w > 0 ? asStack(w, stepFor(exerciseId)) : { pin: 1, step: stepFor(exerciseId), addon: 0 };
      if (next) setStack(next);
      else setTyped(true);
    } else if (kind === 'plates') {
      const h = w > 0 ? asHorn(w) : [];
      if (h) setHorn(h);
      else setTyped(true);
      setSledOn(false);
    }
  };

  // Top right of every loader panel: PR pace when the set would beat your
  // best, otherwise the set's estimated 1RM.
  // One real step up on the loader in use: the next plate on a pin stack,
  // otherwise the smallest pair of plates (5 lb / 2.5 kg).
  const goStep = loader === 'stack' ? stack.step : loader === 'assisted' ? ASSIST_STEPS[unitP].step : step;
  const noteEl = prPace ? (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: SPACE.xs,
        backgroundColor: colors.em,
        borderRadius: RADIUS.pill,
        paddingVertical: SPACE.xs,
        paddingHorizontal: SPACE.sm,
      }}
    >
      <Icon name="star" size={10} color={onAccent} strokeWidth={2.6} />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 10 /* own geometry: small pill in the loader header */, fontWeight: '800', fontFamily: fonts.extrabold, color: onAccent }}>PR pace</Text>
    </View>
  ) : builderEst > 0 ? (
    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '700' }}>
      est. 1RM {Math.round(toDisplay(builderEst))} {weightUnit}
    </Text>
  ) : null;
  const inPanel = onBar || onStack || onHorn || onRack || onAssist;
  const drawingEl = family ? <MachineDrawing family={family} name={exercise?.l ?? ''} caption={false} /> : null;

  const IS = { ...fieldStyle(colors) };
  const LS = fieldLabel(colors);
  const stepBtn = {
    width: 52,
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: colors.card,
    ...CARD_DEPTH,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };
  const stepTxt = { fontSize: SIZE.xl, color: colors.white, fontFamily: fonts.bold, fontWeight: '700' as const };

  const content = pickerOpen ? (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: SPACE.sm }}>
                    <Pressable
                      onPress={() => {
                        setPickerOpen(false);
                        setSearch('');
                      }}
                      hitSlop={6}
                      style={{
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: RADIUS.sm,
                        paddingVertical: SPACE.md,
                        paddingHorizontal: SPACE.lg,
                        minHeight: 44,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: SPACE.sm,
                      }}
                    >
                      <Icon name="chevL" size={11} color={colors.mutedHi} />
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontWeight: '700', fontFamily: fonts.bold, color: colors.mutedHi }}>
                        Back
                      </Text>
                    </Pressable>
                    <AppTextInput
                      maxLength={80}
                      value={search}
                      onChangeText={setSearch}
                      placeholder="Search exercises, muscle, equipment…"
                      placeholderTextColor={colors.muted}
                      style={[IS, { flex: 1, paddingVertical: SPACE.sm }]}
                    />
                  </View>

                  {/* Equipment filters: an even 3 × 2 grid */}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 /* own geometry: 3 x 2 grid */, marginBottom: SPACE.md }}>
                    {EQUIP_FILTERS.map((f) => {
                      const sel = equipFilter === f.id;
                      return (
                        <Pressable
                          key={f.id}
                          onPress={() => setEquipFilter(f.id)}
                          style={{
                            flexBasis: '31%',
                            flexGrow: 1,
                            minHeight: 40,
                            backgroundColor: sel ? colors.em : colors.card,
                            borderWidth: 1,
                            borderColor: sel ? colors.em : colors.border,
                            borderRadius: RADIUS.sm,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                            style={{
                              fontSize: SIZE.sm,
                              fontWeight: '700',
                              fontFamily: fonts.bold,
                              color: sel ? onAccent : colors.mutedHi,
                            }}
                          >
                            {f.l}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {/* Recent: the lifts you actually do, first */}
                  {recent.length > 0 && (
                    <View style={{ marginBottom: SPACE.md }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, marginBottom: SPACE.sm }}>
                        <Icon name="clock" size={11} color={colors.em} strokeWidth={2.4} />
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[LS, { color: colors.em, marginBottom: 0 }]}>Recent</Text>
                      </View>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 /* own geometry: 2-column grid */ }}>
                        {recent.map(({ ex, last }, i) => {
                          const t = topSet(last);
                          return (
                            <Pressable
                              key={ex.id}
                              onPress={() => pickExercise(ex.id)}
                              style={{
                                flexBasis: '47%',
                                flexGrow: 1,
                                minHeight: 72,
                                backgroundColor: colors.card,
                                ...CARD_DEPTH,
                                borderWidth: 1,
                                borderColor: i === 0 && !search && equipFilter === 'all' ? colors.emLine : colors.border,
                                borderRadius: RADIUS.md,
                                paddingVertical: SPACE.md,
                                paddingHorizontal: SPACE.md,
                                justifyContent: 'space-between',
                                gap: SPACE.sm,
                              }}
                            >
                              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                                numberOfLines={2}
                                style={{ fontSize: SIZE.sm, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.white }}
                              >
                                {ex.l}
                              </Text>
                              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                                {t ? (
                                  <View
                                    style={{
                                      backgroundColor: colors.surface,
                                      borderWidth: 1,
                                      borderColor: colors.border,
                                      borderRadius: 5,
                                      paddingVertical: 2,
                                      paddingHorizontal: SPACE.sm,
                                    }}
                                  >
                                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, fontWeight: '700', color: colors.text }}>
                                      {fmtSet(t)}
                                    </Text>
                                  </View>
                                ) : (
                                  <View />
                                )}
                                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>
                                  {ago(last.date)}
                                </Text>
                              </View>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  )}

                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>
                    {equipFilter === 'all' ? 'All exercises' : EQUIP_FILTERS.find((f) => f.id === equipFilter)?.l}
                  </Text>
                  <View style={{ gap: SPACE.xs }}>
                    <Pressable
                      onPress={() => setShowCustom(true)}
                      style={{
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderStyle: 'dashed',
                        borderRadius: RADIUS.md,
                        paddingVertical: SPACE.md,
                        paddingHorizontal: SPACE.lg,
                        minHeight: 44,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: SPACE.sm,
                      }}
                    >
                      <Icon name="plus" size={13} color={colors.em} strokeWidth={2.5} />
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>
                        Add custom exercise
                      </Text>
                    </Pressable>
                    {filteredExercises.map((e) => {
                      const isSel = e.id === exerciseId;
                      const n = loggedCount[e.id] ?? 0;
                      return (
                        <Pressable
                          key={e.id}
                          onPress={() => pickExercise(e.id)}
                          style={{
                            backgroundColor: colors.card,
                            borderWidth: 1,
                            borderColor: isSel ? colors.emLine : colors.border,
                            borderRadius: RADIUS.md,
                            paddingVertical: SPACE.sm,
                            paddingHorizontal: SPACE.md,
                            minHeight: 44,
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: SPACE.sm,
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                                style={{
                                  fontSize: SIZE.sm,
                                  color: colors.white,
                                  fontWeight: '700',
                                  fontFamily: fonts.bold,
                                  letterSpacing: -0.06,
                                }}
                              >
                                {e.l}
                              </Text>
                              {e.custom && (
                                <View
                                  style={{
                                    backgroundColor: 'rgba(167,139,250,0.15)',
                                    borderWidth: 1,
                                    borderColor: 'rgba(167,139,250,0.35)',
                                    paddingVertical: 1,
                                    paddingHorizontal: SPACE.xs,
                                    borderRadius: 3,
                                  }}
                                >
                                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                                    style={{
                                      fontSize: 8, // own geometry: tiny CUSTOM badge
                                      color: colors.violet,
                                      fontWeight: '700',
                                      fontFamily: fonts.bold,
                                      letterSpacing: 0.48,
                                    }}
                                  >
                                    CUSTOM
                                  </Text>
                                </View>
                              )}
                            </View>
                            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                              style={{
                                fontSize: SIZE.xs,
                                color: colors.mutedHi,
                                fontFamily: fonts.mono,
                                marginTop: 1,
                                fontWeight: '500',
                              }}
                            >
                              {e.muscle} · {LIFT_EQUIP_LABEL[e.equip] || e.equip}
                            </Text>
                          </View>
                          {n > 0 && (
                            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.em, fontFamily: fonts.mono, fontWeight: '700' }}>
                              {n}× logged
                            </Text>
                          )}
                          {isSel && <Icon name="check" size={13} color={colors.em} strokeWidth={2.5} />}
                        </Pressable>
                      );
                    })}
                    {filteredExercises.length === 0 && (
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                        style={{
                          fontSize: SIZE.xs,
                          color: colors.mutedHi,
                          textAlign: 'center',
                          paddingVertical: SPACE.xl,
                          fontFamily: fonts.regular,
                        }}
                      >
                        No exercises match &quot;{search}&quot;
                      </Text>
                    )}
                  </View>
                </>
              ) : (
                <View style={{ gap: SPACE.md }}>
                  <Pressable
                    onPress={() => setPickerOpen(true)}
                    style={{
                      backgroundColor: colors.cardHi,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: RADIUS.md,
                      paddingVertical: SPACE.md,
                      paddingHorizontal: SPACE.md,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: SPACE.md,
                    }}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                        style={{
                          fontWeight: '800',
                          color: colors.white,
                          fontSize: SIZE.md,
                          fontFamily: fonts.extrabold,
                          letterSpacing: -0.2,
                        }}
                      >
                        {exercise?.l || 'Pick exercise'}
                      </Text>
                      {exercise && (
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500', marginTop: 1 }}>
                          {exercise.muscle} · {LIFT_EQUIP_LABEL[exercise.equip] || exercise.equip}
                        </Text>
                      )}
                    </View>
                    <View
                      style={{
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderRadius: RADIUS.sm,
                        minHeight: 34,
                        paddingHorizontal: SPACE.md,
                        justifyContent: 'center',
                      }}
                    >
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>
                        Change
                      </Text>
                    </View>
                  </Pressable>

                  <View>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Date</Text>
                    <DatePickerField value={date} onChange={pickDate} />
                  </View>

                  {/* The set being built. Barbell, dumbbell, pin-stack and
                      plate-loaded lifts get their loader's own panel (boards
                      6-9); anything else keeps the plain weight card. */}
                  {inPanel ? (
                    <View style={{ gap: SPACE.sm }}>
                      {onBar ? (
                        <BarbellLoader
                          unit={unitP}
                          plates={plates}
                          bar={bar}
                          barOptions={barOptionsFor(exerciseId)}
                          newestId={newestPlate}
                          note={noteEl}
                          onChange={(next, added) => {
                            setPlates(next);
                            setNewestPlate(added);
                          }}
                          onBar={setBar}
                        />
                      ) : onStack ? (
                        <StackLoader
                          unit={unitP}
                          pin={stack.pin}
                          step={stack.step}
                          addon={stack.addon}
                          drawing={drawingEl}
                          note={noteEl}
                          onChange={setStack}
                        />
                      ) : onHorn ? (
                        <HornLoader
                          unit={unitP}
                          plates={horn}
                          newestId={newestPlate}
                          sled={SLED}
                          sledOn={sledOn}
                          drawing={drawingEl}
                          note={noteEl}
                          onChange={(next, added) => {
                            setHorn(next);
                            setNewestPlate(added);
                          }}
                          onSled={setSledOn}
                        />
                      ) : onAssist ? (
                        <AssistLoader
                          unit={unitP}
                          assist={assist}
                          bodyWeight={bodyWeight}
                          bodyWeightDate={bodyWeightDate}
                          drawing={drawingEl}
                          note={noteEl}
                          onChange={setAssist}
                          onBodyWeight={(d) => setBwTyped(d)}
                          commitRef={bwCommit}
                          onTyping={setBwPending}
                        />
                      ) : (
                        <DumbbellLoader
                          unit={unitP}
                          weight={parseNum(weightText) || 0}
                          note={noteEl}
                          onChange={(w) => setWeightText(w > 0 ? String(w) : '')}
                        />
                      )}
                      {(loader === 'barbell' || loader === 'stack' || loader === 'plates') && (
                        <Pressable
                          onPress={() => {
                            haptic('tick');
                            if (onBar || onStack || onHorn) {
                              setWeightText(String(builderWeight));
                              setTyped(true);
                            } else {
                              applyWeight(parseNum(weightText) || 0);
                            }
                          }}
                          hitSlop={8}
                          accessibilityRole="button"
                          style={{ alignSelf: 'center', minHeight: 32, justifyContent: 'center' }}
                        >
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.bold, fontWeight: '700' }}>
                            {onBar || onStack || onHorn
                              ? 'Type the weight instead'
                              : builderWeight > 0 && !canMake(exerciseId, builderWeight)
                                ? `${builderWeight} ${weightUnit} can't be made ${loader === 'stack' ? 'on this stack' : 'from plates'}, so it's typed`
                                : loader === 'stack'
                                  ? 'Set it on the stack'
                                  : loader === 'plates'
                                    ? 'Load it on the horns'
                                    : 'Load it on the bar'}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  ) : (
                    <View
                      style={{
                        backgroundColor: colors.card,
                        ...CARD_DEPTH,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: RADIUS.lg,
                        paddingVertical: SPACE.md,
                        paddingHorizontal: SPACE.md,
                        gap: SPACE.md,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[LS, { marginBottom: 0 }]}>{isBodyweight ? 'Added weight' : 'Weight'}</Text>
                        {noteEl}
                      </View>
                      {family && <MachineDrawing family={family} name={exercise?.l ?? ''} />}
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.md }}>
                        <Pressable onPress={() => nudgeWeight(-1)} accessibilityLabel={`${step} ${weightUnit} lighter`} style={stepBtn}>
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={stepTxt}>−</Text>
                        </Pressable>
                        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.xs }}>
                          <AppTextInput
                            maxLength={8}
                            value={weightText}
                            onChangeText={setWeightText}
                            keyboardType="decimal-pad"
                            placeholder={isBodyweight ? 'bw' : '0'}
                            placeholderTextColor={colors.muted}
                            accessibilityLabel={`Weight in ${weightUnit}`}
                            style={{
                              minWidth: 90,
                              textAlign: 'center',
                              fontSize: 34, // own geometry: the weight stepper's number
                              fontWeight: '800',
                              fontFamily: fonts.mono,
                              color: colors.white,
                              paddingVertical: 0,
                            }}
                          />
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                            {weightUnit}
                          </Text>
                        </View>
                        <Pressable onPress={() => nudgeWeight(1)} accessibilityLabel={`${step} ${weightUnit} heavier`} style={stepBtn}>
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={stepTxt}>+</Text>
                        </Pressable>
                      </View>
                      {(loader === 'barbell' || loader === 'stack' || loader === 'plates') && (
                        <Pressable
                          onPress={() => {
                            haptic('tick');
                            if (onBar || onStack || onHorn) {
                              setWeightText(String(builderWeight));
                              setTyped(true);
                            } else {
                              applyWeight(parseNum(weightText) || 0);
                            }
                          }}
                          hitSlop={8}
                          accessibilityRole="button"
                          style={{ alignSelf: 'center', minHeight: 32, justifyContent: 'center' }}
                        >
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.bold, fontWeight: '700' }}>
                            {onBar || onStack || onHorn
                              ? 'Type the weight instead'
                              : builderWeight > 0 && !canMake(exerciseId, builderWeight)
                                ? `${builderWeight} ${weightUnit} can't be made ${loader === 'stack' ? 'on this stack' : 'from plates'}, so it's typed`
                                : loader === 'stack'
                                  ? 'Set it on the stack'
                                  : loader === 'plates'
                                    ? 'Load it on the horns'
                                    : 'Load it on the bar'}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  )}

                  {/* The machine's named settings, and the type switch */}
                  {(family || exercise?.equip === 'machine') && (
                    <MachineSetupCard
                      title={`${exercise?.l ?? 'Machine'} setup`}
                      fields={setupFields}
                      setup={machineSetups[exerciseId]}
                      loader={loader}
                      showType={loader === 'plates' || loader === 'stack' || (loader === 'barbell' && exercise?.equip === 'machine')}
                      onSettings={saveSettings}
                      onLoader={switchLoader}
                    />
                  )}

                  {/* Last time — repeat it, or go one step up */}
                  {lastTime && lastTop && (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: SPACE.sm,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderStyle: 'dashed',
                        borderRadius: RADIUS.md,
                        paddingVertical: SPACE.sm,
                        paddingLeft: SPACE.md,
                        paddingRight: SPACE.sm,
                      }}
                    >
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[LS, { marginBottom: 1 }]}>Last time · {ago(lastTime.date)}</Text>
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, color: colors.text, fontFamily: fonts.mono, fontWeight: '600' }}>
                          {lastTime.sets.map(fmtSet).join(' · ')}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => load(shown(lastTop.weight), lastTop.reps, lastTop.assist != null ? shown(lastTop.assist) : undefined)}
                        style={{
                          minHeight: 36,
                          paddingHorizontal: 10, // own geometry: buttons share the Last time row
                          borderRadius: RADIUS.sm,
                          backgroundColor: colors.card,
                          borderWidth: 1,
                          borderColor: colors.border,
                          justifyContent: 'center',
                        }}
                      >
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold, color: colors.text }}>
                          {lastTop.assist != null ? `Load −${shown(lastTop.assist)}` : lastTop.weight > 0 ? `Load ${shown(lastTop.weight)}` : `Load ×${lastTop.reps}`}
                        </Text>
                      </Pressable>
                      {/* Assisted: a step up is LESS counterweight */}
                      {lastTop.assist != null && onAssist ? (
                        <Pressable
                          onPress={() => load(0, lastTop.reps, Math.max(0, shown(lastTop.assist!) - goStep))}
                          style={{
                            minHeight: 36,
                            paddingHorizontal: 10, // own geometry: buttons share the Last time row
                            borderRadius: RADIUS.sm,
                            backgroundColor: colors.emDim,
                            borderWidth: 1,
                            borderColor: colors.emLine,
                            justifyContent: 'center',
                          }}
                        >
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.em }}>
                            Go −{Math.max(0, shown(lastTop.assist!) - goStep)} ↑
                          </Text>
                        </Pressable>
                      ) : lastTop.weight > 0 && lastTop.assist == null && (
                        <Pressable
                          onPress={() => load(Math.round((shown(lastTop.weight) + goStep) * 100) / 100, lastTop.reps)}
                          style={{
                            minHeight: 36,
                            paddingHorizontal: 10, // own geometry: buttons share the Last time row
                            borderRadius: RADIUS.sm,
                            backgroundColor: colors.emDim,
                            borderWidth: 1,
                            borderColor: colors.emLine,
                            justifyContent: 'center',
                          }}
                        >
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.em }}>
                            Go {Math.round((shown(lastTop.weight) + goStep) * 100) / 100} ↑
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  )}
                  {repeatBtn}

                  {/* Reps: label centred above a centred stepper */}
                  <View style={{ alignItems: 'center', gap: SPACE.sm }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[LS, { marginBottom: 0 }]}>Reps</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
                      <Pressable
                        onPress={() => {
                          haptic('tick');
                          setReps((r) => Math.max(1, r - 1));
                        }}
                        accessibilityLabel="One less rep"
                        style={stepBtn}
                      >
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={stepTxt}>−</Text>
                      </Pressable>
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                        style={{
                          width: 84,
                          textAlign: 'center',
                          fontSize: 34, // own geometry: fixed 84 wide reps number
                          fontWeight: '800',
                          fontFamily: fonts.mono,
                          color: colors.white,
                        }}
                      >
                        {reps}
                      </Text>
                      <Pressable
                        onPress={() => {
                          haptic('tick');
                          setReps((r) => Math.min(100, r + 1));
                        }}
                        accessibilityLabel="One more rep"
                        style={stepBtn}
                      >
                        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={stepTxt}>+</Text>
                      </Pressable>
                    </View>
                  </View>

                  <RestPill />

                  <Pressable
                    onPress={addSet}
                    onLayout={(e) => {
                      if (!scrollToSets.current) return;
                      scrollToSets.current = false;
                      const y = Math.max(0, bodyY.current + e.nativeEvent.layout.y - SPACE.xl);
                      requestAnimationFrame(() => scrollRef.current?.scrollTo({ y, animated: true }));
                    }}
                    disabled={!builderOk && !bwWaiting}
                    style={{
                      minHeight: 48,
                      borderRadius: RADIUS.md,
                      borderWidth: 1.5,
                      borderColor: builderOk || bwWaiting ? colors.em : colors.border,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: SPACE.sm,
                    }}
                  >
                    <Icon name="plus" size={13} color={builderOk || bwWaiting ? colors.em : colors.muted} strokeWidth={2.6} />
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      style={{
                        fontSize: SIZE.md,
                        fontWeight: '800',
                        fontFamily: fonts.extrabold,
                        color: builderOk || bwWaiting ? colors.em : colors.muted,
                      }}
                    >
                      {builderOk || bwWaiting
                        ? `${editing != null ? `Update set ${editing + 1}` : 'Add set'} · ${onAssist ? `−${assist} assist` : builderSet.weight > 0 ? builderSet.weight : 'bw'} × ${reps}`
                        : isBodyweight
                          ? 'Add set'
                          : onAssist
                            ? 'Enter your body weight above'
                            : `Enter a weight in ${weightUnit}`}
                    </Text>
                  </Pressable>

                  {setRows.length > 0 && (
                    <View style={{ gap: SPACE.xs }}>
                      {setRows.map((x, i) => (
                        <Pressable
                          key={i}
                          onPress={() => tapSet(i)}
                          accessibilityHint={editing === i ? 'Stops editing this set' : 'Edit this set'}
                          accessibilityState={{ selected: editing === i }}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: SPACE.sm,
                            minHeight: 42,
                            backgroundColor: editing === i ? colors.emDim : colors.card,
                            ...CARD_DEPTH,
                            borderWidth: 1,
                            borderColor: editing === i ? colors.em : colors.border,
                            borderRadius: RADIUS.md,
                            paddingLeft: SPACE.md,
                            paddingRight: SPACE.xs,
                          }}
                        >
                          <View
                            style={{
                              width: 22,
                              height: 22,
                              borderRadius: RADIUS.pill,
                              backgroundColor: colors.emDim,
                              borderWidth: 1,
                              borderColor: colors.emLine,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 10 /* own geometry: fixed 22 circle */, color: colors.em, fontFamily: fonts.mono, fontWeight: '800' }}>
                              {i + 1}
                            </Text>
                          </View>
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.sm, color: colors.white, fontFamily: fonts.mono, fontWeight: '800' }}>
                            {x.assist != null ? `−${x.assist} assist` : x.weight > 0 ? x.weight : 'bw'} × {x.reps}
                            {x.assist != null && (
                              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.semibold }}>  lifts {x.weight}</Text>
                            )}
                          </Text>
                          {x.pr && (
                            <View
                              style={{
                                backgroundColor: colors.emDim,
                                borderWidth: 1,
                                borderColor: colors.emLine,
                                borderRadius: 4,
                                paddingVertical: 1,
                                paddingHorizontal: SPACE.xs,
                              }}
                            >
                              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 8.5 /* own geometry: tiny PR badge */, color: colors.em, fontFamily: fonts.extrabold, fontWeight: '800' }}>PR</Text>
                            </View>
                          )}
                          <Pressable
                            onPress={() => removeSet(i)}
                            hitSlop={6}
                            accessibilityLabel={`Remove set ${i + 1}`}
                            style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
                          >
                            <Icon name="x" size={11} color={colors.muted} />
                          </Pressable>
                        </Pressable>
                      ))}
                    </View>
                  )}

                  {validSets.length > 0 && (
                    <View style={{ flexDirection: 'row', gap: 6 /* own geometry: three tiles across */ }}>
                      {[
                        { l: '1RM est.', v: `${Math.round(toDisplay(previewBest))} ${weightUnit}`, c: colors.em },
                        { l: 'Volume', v: `${Math.round(toDisplay(previewVol))} ${weightUnit}`, c: colors.white },
                        { l: 'Sets', v: String(validSets.length), c: colors.white },
                      ].map((t) => (
                        <View
                          key={t.l}
                          style={{
                            flex: 1,
                            backgroundColor: colors.card,
                            borderWidth: 1,
                            borderColor: colors.border,
                            borderRadius: RADIUS.md,
                            paddingVertical: SPACE.sm,
                            paddingHorizontal: SPACE.sm,
                            alignItems: 'center',
                          }}
                        >
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                            style={{
                              fontSize: SIZE.xs,
                              color: colors.mutedHi,
                              fontWeight: '700',
                              fontFamily: fonts.bold,
                              letterSpacing: 0.72,
                              textTransform: 'uppercase',
                            }}
                          >
                            {t.l}
                          </Text>
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 14 /* own geometry: three tiles across, "12,345 lb" has to fit */, color: t.c, fontWeight: '800', fontFamily: fonts.mono, marginTop: 3 /* own geometry: three tiles across, "12,345 lb" has to fit */ }}>
                            {t.v}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}

                  <View>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={LS}>Notes (optional)</Text>
                    <AppTextInput
                      maxLength={1000}
                      value={notes}
                      onChangeText={setNotes}
                      placeholder="How did it feel? RPE, form notes…"
                      placeholderTextColor={colors.muted}
                      multiline
                      style={[IS, { minHeight: 56, textAlignVertical: 'top' }]}
                    />
                  </View>

                  <Bounce
                    onPress={save}
                    disabled={!saveLive}
                    haptic={null}
                    style={{
                      backgroundColor: saveLive ? colors.em : colors.card,
                      borderWidth: saveLive ? 0 : 1,
                      borderColor: colors.border,
                      paddingVertical: SPACE.lg,
                      minHeight: 52,
                      borderRadius: RADIUS.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      style={{
                        fontSize: SIZE.md,
                        fontWeight: '800',
                        fontFamily: fonts.extrabold,
                        color: saveLive ? onAccent : colors.mutedHi,
                        letterSpacing: -0.13,
                      }}
                    >
                      {!initial && sets.length > 0
                        ? doneLabel
                        : saveLive
                          ? `Save session · ${Math.max(1, validSets.length)} ${validSets.length > 1 ? 'sets' : 'set'}`
                          : 'Add at least one set'}
                    </Text>
                  </Bounce>
                  {initial && onDelete && (
                    <Pressable
                      onPress={onDelete}
                      hitSlop={8}
                      accessibilityRole="button"
                      style={{ alignSelf: 'center', minHeight: 36, paddingHorizontal: SPACE.md, justifyContent: 'center' }}
                    >
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi, fontFamily: fonts.bold, fontWeight: '700' }}>Delete session</Text>
                    </Pressable>
                  )}
                  {/* The Lift home's next lesson, last and quiet (Learn families B, 12-05). New logs only. */}
                  {!initial ? <FamilyLessonRow family="lift" onLeave={dismiss} /> : null}
                </View>
              );
  const customEl = showCustom && (
        <CustomExerciseSheet
          onClose={() => setShowCustom(false)}
          onSave={(ex) => {
            addCustomExercise(ex);
            setShowCustom(false);
            pickExercise(ex.id);
          }}
        />
      );
  // ── Compact: Home's quick layout (was components/home/lite/LiftLite.tsx), on this sheet's state ──
  const [more, setMore] = useState(false);
  const scrollRef = useRef<Animated.ScrollView>(null);
  // "More": the full sheet opens in place (same sets), scrolled down to Add set and the sets,
  // once the full body has laid out (Add set's onLayout).
  const bodyY = useRef(0);
  const scrollToSets = useRef(false);
  // Assisted lifts need the body-weight box, which only the full sheet has.
  const showCompact = !!compact && !more && !pickerOpen && loader !== 'assisted';
  const cw = isNaN(builderWeight) ? 0 : builderWeight;
  const nudgeCompact = (dir: 1 | -1) => {
    haptic('tick');
    applyWeight(Math.max(0, Math.round((cw + dir * goStep) * 100) / 100));
  };
  const cStep = { width: 46, height: 46, borderRadius: RADIUS.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center' as const, justifyContent: 'center' as const };
  const cStepTxt = { fontSize: SIZE.xl, fontFamily: fonts.extrabold, color: colors.white };
  const cLS = { fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.bold, letterSpacing: 1, textTransform: 'uppercase' as const };
  const prTag = prPace ? noteEl : undefined;
  const compactEl = (
    <>
      <Pressable
        onPress={() => setPickerOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Pick another lift"
        style={{ backgroundColor: colors.cardHi, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.white, fontSize: SIZE.md, fontFamily: fonts.extrabold, letterSpacing: -0.2 }}>{exercise?.l ?? 'Lift'}</Text>
          {exercise && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 1 }}>{exercise.muscle} · {LIFT_EQUIP_LABEL[exercise.equip] || exercise.equip}</Text>}
        </View>
        <View style={{ backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, borderRadius: RADIUS.sm, minHeight: 34, paddingHorizontal: SPACE.md, justifyContent: 'center' }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, color: colors.em }}>Change</Text>
        </View>
      </Pressable>

      {onBar ? (
        <BarbellLoader
          unit={unitP}
          plates={plates}
          bar={bar}
          barOptions={barOptionsFor(exerciseId)}
          newestId={newestPlate}
          note={prTag}
          onChange={(next, added) => {
            setPlates(next);
            setNewestPlate(added);
          }}
          onBar={setBar}
        />
      ) : (
        <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, padding: SPACE.md, gap: SPACE.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={cLS}>{isBodyweight ? 'Added weight' : 'Weight'}</Text>
            {prTag}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.lg }}>
            <Pressable onPress={() => nudgeCompact(-1)} accessibilityLabel={`${goStep} ${weightUnit} lighter`} style={cStep}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={cStepTxt}>−</Text>
            </Pressable>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ minWidth: 90, textAlign: 'center', fontSize: SIZE.display, fontWeight: '800', fontFamily: fonts.mono, color: colors.white }}>
              {cw || (isBodyweight ? 'bw' : 0)}
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.mutedHi }}> {weightUnit}</Text>
            </Text>
            <Pressable onPress={() => nudgeCompact(1)} accessibilityLabel={`${goStep} ${weightUnit} heavier`} style={cStep}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={cStepTxt}>+</Text>
            </Pressable>
          </View>
        </View>
      )}

      {lastTime && lastTop && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed', borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingLeft: SPACE.md, paddingRight: SPACE.sm }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[cLS, { marginBottom: 1 }]}>Last time</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, color: colors.text, fontFamily: fonts.mono, fontWeight: '600' }}>{lastTime.sets.map(fmtSet).join(' · ')}</Text>
          </View>
          <Pressable onPress={() => load(shown(lastTop.weight), lastTop.reps)} style={{ minHeight: 44, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, color: colors.text }}>{lastTop.weight > 0 ? `Load ${shown(lastTop.weight)}` : `Load ×${lastTop.reps}`}</Text>
          </Pressable>
          {lastTop.weight > 0 && (
            <Pressable onPress={() => load(Math.round((shown(lastTop.weight) + goStep) * 100) / 100, lastTop.reps)} style={{ minHeight: 44, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, justifyContent: 'center' }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.extrabold, color: colors.em }}>Go {Math.round((shown(lastTop.weight) + goStep) * 100) / 100} ↑</Text>
            </Pressable>
          )}
        </View>
      )}
      {repeatBtn}

      <View style={{ alignItems: 'center', gap: SPACE.sm }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={cLS}>Reps</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.lg }}>
          <Pressable onPress={() => { haptic('tick'); setReps((r) => Math.max(1, r - 1)); }} accessibilityLabel="One rep fewer" style={cStep}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={cStepTxt}>−</Text>
          </Pressable>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.display, fontWeight: '800', fontFamily: fonts.mono, color: colors.white, minWidth: 50, textAlign: 'center' }}>{reps}</Text>
          <Pressable onPress={() => { haptic('tick'); setReps((r) => Math.min(100, r + 1)); }} accessibilityLabel="One rep more" style={cStep}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={cStepTxt}>+</Text>
          </Pressable>
        </View>
      </View>

      {/* Rest counts down here while the sheet is up (the floating pill sits under this Modal). */}
      <RestPill />
      <Pressable
        onPress={addSet}
        disabled={!builderOk}
        accessibilityRole="button"
        style={{ height: 48, borderRadius: RADIUS.md, backgroundColor: colors.emDim, borderWidth: 1, borderColor: builderOk ? colors.emLine : colors.border, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: builderOk ? colors.em : colors.muted }}>
          {builderOk ? `${editing != null ? `Update set ${editing + 1}` : 'Add set'} · ${builderSet.weight > 0 ? builderSet.weight : 'bw'} × ${reps}` : `Enter a weight in ${weightUnit}`}
        </Text>
      </Pressable>

      {setRows.length > 0 && (
        <View style={{ gap: SPACE.sm }}>
          {setRows.map((x, i) => { // index key: items have no identity (sets; editing tracks the position)
            const on = editing === i;
            return (
              <Pressable
                key={i}
                onPress={() => tapSet(i)}
                accessibilityRole="button"
                accessibilityHint={on ? 'Stops editing this set' : 'Edit this set'}
                accessibilityState={{ selected: on }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, backgroundColor: on ? colors.emDim : colors.card, borderWidth: 1, borderColor: on ? colors.em : colors.border, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md }}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.muted, width: 14 }}>{i + 1}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.mono, color: colors.white }}>{x.weight > 0 ? x.weight : 'bw'}×{x.reps}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>est. 1RM {Math.round(toDisplay(est(x)))}</Text>
                {x.pr && (
                  <View style={{ backgroundColor: colors.em, borderRadius: RADIUS.sm, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.extrabold, color: onAccent }}>PR</Text>
                  </View>
                )}
                <Pressable onPress={() => removeSet(i)} hitSlop={12} accessibilityLabel={`Remove set ${i + 1}`}>
                  <Icon name="x" size={11} color={colors.muted} />
                </Pressable>
              </Pressable>
            );
          })}
        </View>
      )}
      {/* The Lift home's next lesson, last and quiet (Learn families B, 12-05) */}
      <FamilyLessonRow family="lift" onLeave={dismiss} />
    </>
  );

  if (compact) {
    return (
      <LiteSheet
        title={pickerOpen ? 'Choose exercise' : 'Log a lift'}
        sub={pickerOpen ? undefined : subtitle}
        onClose={showCustom ? () => setShowCustom(false) : dismiss}
        above={above}
        scrollRef={scrollRef}
        overlay={customEl}
        footer={
          showCompact ? (
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              <Pressable
                onPress={() => {
                  haptic('tick');
                  scrollToSets.current = true;
                  setMore(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="More: date, machine setup, notes"
                style={{ height: 52, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.bold, color: colors.text }}>More</Text>
                <Icon name="chevU" size={12} color={colors.mutedHi} strokeWidth={2.4} />
              </Pressable>
              <Pressable
                onPress={save}
                disabled={!saveLive}
                accessibilityRole="button"
                style={{ flex: 1, height: 52, borderRadius: RADIUS.lg, backgroundColor: saveLive ? colors.em : colors.card, borderWidth: saveLive ? 0 : 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.md, fontFamily: fonts.black, color: saveLive ? onAccent : colors.mutedHi }}>
                  {sets.length ? doneLabel : saveLive ? `Save lift · ${builderSet.weight > 0 ? builderSet.weight : 'bw'} × ${reps}` : 'Add at least one set'}
                </Text>
              </Pressable>
            </View>
          ) : undefined
        }
      >
        {showCompact ? compactEl : <View onLayout={(e) => { bodyY.current = e.nativeEvent.layout.y; }}>{content}</View>}
      </LiteSheet>
    );
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={showCustom ? () => setShowCustom(false) : dismiss}>
      <SheetRoot>
      <SheetKeyboard>
        <View style={{ flex: 1, backgroundColor: SCRIM, justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={dismiss} />
          <KeyboardRoom
            closedMax="92%"
            style={[{
              backgroundColor: colors.surface,
              borderTopLeftRadius: RADIUS.sheet,
              borderTopRightRadius: RADIUS.sheet,
              borderWidth: 1,
              borderColor: colors.border,
            }, drag.style]}
          >
            <SheetGrip drag={drag} color={colors.border} />
            <SheetScroll
              drag={drag}
              contentContainerStyle={{ paddingTop: SPACE.sm, paddingHorizontal: 20 /* own geometry: screen gutter */, paddingBottom: 28 /* own geometry: scroll-end clearance */ }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  marginBottom: SPACE.md,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.xs,
                      color: colors.mutedHi,
                      fontWeight: '600',
                      fontFamily: fonts.semibold,
                      letterSpacing: 1.1,
                      textTransform: 'uppercase',
                    }}
                  >
                    {initial ? 'Edit lift' : 'Log lift'}
                  </Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.lg,
                      fontWeight: '800',
                      color: colors.white,
                      fontFamily: fonts.extrabold,
                      letterSpacing: -0.475,
                      marginTop: 2,
                    }}
                  >
                    {pickerOpen ? 'Choose exercise' : exercise?.l || 'Pick an exercise'}
                  </Text>
                </View>
                <Pressable
                  onPress={dismiss}
                  hitSlop={6}
                  accessibilityLabel="Close"
                  style={{
                    backgroundColor: colors.sub,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: RADIUS.md,
                    width: 36,
                    height: 36,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="x" size={13} color={colors.muted} />
                </Pressable>
              </View>

              {content}
            </SheetScroll>
          </KeyboardRoom>
        </View>
      </SheetKeyboard>
      </SheetRoot>

      {customEl}
    </Modal>
  );
}
