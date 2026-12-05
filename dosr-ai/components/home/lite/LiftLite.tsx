// Log a lift, lite — components/lifts/LogLiftSheet.tsx cut down to one lift
// from your split: the exercise row (Change opens the full sheet), the
// BarbellLoader for bar lifts (tap a plate and a pair slides on) or the weight
// stepper for the rest, Last time with Load and Go ↑, centred reps, PR pace,
// Add set and the set list. Saves the same LiftSession the full sheet does.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../../Pressable';
import { BarbellLoader, type LoadedPlate } from '../../lifts/BarbellLoader';
import { LiteSheet } from '../LiteSheet';
import { FamilyLessonRow } from '../../learn/FamilyLessonRow';
import { useWinFeedback } from '../../winFeedback';
import { useTheme } from '../../../lib/ThemeContext';
import { RADIUS, SIZE, SPACE, fonts, TEXT_SCALE_CAP } from '../../../lib/theme';
import { haptic } from '../../../lib/haptics';
import { startRest } from '../../../lib/restTimer';
import { RestPill } from '../../lifts/RestPill';
import { useAppData } from '../../../lib/AppDataContext';
import { localDateStr } from '../../../lib/dates';
import { LIFT_EQUIP_LABEL, LIFT_EXERCISES, estimate1RM, type LiftSession } from '../../../lib/lifts';
import { summarise } from '../../../lib/liftStats';
import { barbellTotal, barsFor, plateUnit, roundWeight, splitBarbell } from '../../../lib/plates';
import { rememberedBar, routeFor } from '../../../lib/liftLoaders';
import { parseNum } from '../../../lib/numericField';
import { setLiteLiftOpen } from '../../../lib/liteLift';
import { flushPersistentWrites } from '../../../lib/storage';

const lbToKg = (lb: number) => lb / 2.20462;
const kgToLb = (kg: number) => kg * 2.20462;

export function LiftLite({ exerciseId, subtitle, onClose, onFull, above }: { exerciseId: string; subtitle?: string; onClose: () => void; onFull: () => void; above?: React.ReactNode }) {
  const { colors, accentKey } = useTheme();
  const onAccent = accentKey === 'rose' ? '#fff' : '#000';
  const win = useWinFeedback();
  const { liftSessions, setLiftSessions, customExercises, unitSystem, machineSetups } = useAppData();
  const isImperial = unitSystem === 'imperial';
  const unitP = plateUnit(unitSystem);
  const unit = isImperial ? 'lb' : 'kg';
  const toKg = (d: number) => (isImperial ? lbToKg(d) : d);
  const shown = (kg: number) => roundWeight(isImperial ? kgToLb(kg) : kg, unitP);
  const goStep = isImperial ? 5 : 2.5;

  const ex = [...LIFT_EXERCISES, ...customExercises].find((e) => e.id === exerciseId);
  const onBarLift = routeFor(ex, machineSetups[exerciseId]?.loader).loader === 'barbell';
  const today = localDateStr();
  const lastTime = useMemo(
    () => [...liftSessions].filter((s) => s.exerciseId === exerciseId && s.date !== today && s.sets.length).sort((a, b) => a.date.localeCompare(b.date)).pop(),
    [liftSessions, exerciseId, today],
  );
  const lastTop = lastTime ? lastTime.sets.reduce((t, s) => (s.weight > t.weight ? s : t), lastTime.sets[0]) : undefined;
  // Sets are saved as they're added (like Gym Mode's Done), so a stray tap, a swipe or an app kill
  // never loses them. This sheet's own row is left out of "best" so it can still be beaten.
  const sid = useRef<string | null>(null);
  useEffect(() => {
    setLiteLiftOpen(true);
    return () => setLiteLiftOpen(false);
  }, []);
  const best = useMemo(() => summarise(liftSessions.filter((s) => s.id !== sid.current)).get(exerciseId)?.best1RM ?? 0, [liftSessions, exerciseId]);

  // The weight being built: plates on a bar, or a plain number.
  const plateId = useRef(1);
  const asPlates = (total: number, bar: number): LoadedPlate[] => splitBarbell(unitP, total, bar).plates.map((w) => ({ id: plateId.current++, w }));
  const [bar, setBar] = useState(() => rememberedBar(exerciseId, unitP, machineSetups[exerciseId]));
  const startW = lastTop ? shown(lastTop.weight) : 0;
  const [plates, setPlates] = useState<LoadedPlate[]>(() => (onBarLift && startW > 0 ? asPlates(startW, bar) : []));
  const [newest, setNewest] = useState<number | null>(null);
  const [plain, setPlain] = useState(startW);
  const [reps, setReps] = useState(lastTop?.reps ?? 8);
  const [sets, setSets] = useState<{ weight: number; reps: number }[]>([]);
  // Tapping a set opens it for editing: the bar loads it, the button turns into
  // "Update set N", and tapping the same set again lets it go.
  const [editing, setEditing] = useState<number | null>(null);

  const weight = onBarLift ? barbellTotal(bar, plates.map((p) => p.w)) : plain;
  const prPace = best > 0 && estimate1RM(toKg(weight), reps) > best;
  const load = (w: number, r: number) => {
    haptic('tick');
    if (onBarLift) {
      const next = asPlates(w, bar);
      setPlates(next);
      setNewest(next.length ? next[next.length - 1].id : null);
    } else setPlain(w);
    setReps(r);
  };
  const fmtSet = (s: { weight: number; reps: number }) => `${shown(s.weight)}×${s.reps}`;

  const toStored = (all: { weight: number; reps: number }[]) => all.map((s) => ({ weight: parseNum(toKg(s.weight).toFixed(2)), reps: s.reps }));
  /** Write this sheet's sets to its session row now (created on the first set, removed when the last one goes). */
  const persist = (next: { weight: number; reps: number }[]) => {
    if (saved.current) return;
    if (!next.length) {
      const gone = sid.current;
      sid.current = null;
      if (gone) setLiftSessions((prev) => prev.filter((x) => x.id !== gone));
      return;
    }
    if (!sid.current) sid.current = `ls_${Date.now()}`;
    const row: LiftSession = { id: sid.current, date: today, exerciseId, sets: toStored(next) };
    setLiftSessions((prev) =>
      prev.some((x) => x.id === row.id) ? prev.map((x) => (x.id === row.id ? row : x)) : [...prev, row].sort((a, b) => a.date.localeCompare(b.date)),
    );
    flushPersistentWrites(); // an app kill right after the tap still keeps the set (as Gym Mode's Done)
  };
  const commitSets = (next: { weight: number; reps: number }[]) => {
    setSets(next);
    persist(next);
  };

  const saved = useRef(false);
  const save = () => {
    const all = sets.length ? sets : weight > 0 || reps > 0 ? [{ weight, reps }] : [];
    if (!all.length || saved.current) return;
    const session: Omit<LiftSession, 'id'> = { date: today, exerciseId, sets: toStored(all) };
    const newBest = Math.max(0, ...session.sets.map((s) => estimate1RM(s.weight, s.reps)));
    if (sets.length) persist(sets); // already saved set by set; this just makes sure the row is current
    else setLiftSessions((prev) => [...prev, { id: `ls_${Date.now()}`, ...session }].sort((a, b) => a.date.localeCompare(b.date)));
    saved.current = true;
    onClose();
    const name = ex?.l ?? 'Lift';
    if (best > 0 && newBest > best) win.milestone({ title: 'New PR', body: `${name} · est. 1RM ${shown(newBest)} ${unit}`, pose: 'celebrating' });
    else win.small({ title: 'Lift logged', body: `${name} · ${session.sets.length} ${session.sets.length === 1 ? 'set' : 'sets'}` });
  };

  const prTag = prPace ? (
    <View style={{ backgroundColor: colors.em, borderRadius: RADIUS.sm, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm }}>
      <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.extrabold, color: '#000' }}>PR pace</Text>
    </View>
  ) : undefined;
  const stepBtn = { width: 46, height: 46, borderRadius: RADIUS.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center' as const, justifyContent: 'center' as const };
  const stepTxt = { fontSize: SIZE.xl, fontFamily: fonts.extrabold, color: colors.white };
  const LS = { fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.bold, letterSpacing: 1, textTransform: 'uppercase' as const };

  return (
    <LiteSheet
      title="Log a lift"
      sub={subtitle}
      onClose={onClose}
      above={above}
      footer={
        <Pressable
          onPress={save}
          accessibilityRole="button"
          style={{ height: 52, borderRadius: RADIUS.lg, backgroundColor: colors.em, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.black, color: onAccent }}>
            {sets.length ? `Save lift · ${sets.length} set${sets.length === 1 ? '' : 's'}` : `Save lift · ${shown(toKg(weight))} × ${reps}`}
          </Text>
        </Pressable>
      }
    >
      <Pressable
        onPress={onFull}
        accessibilityRole="button"
        accessibilityLabel="Pick another lift"
        style={{ backgroundColor: colors.cardHi, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: colors.white, fontSize: SIZE.md, fontFamily: fonts.extrabold, letterSpacing: -0.2 }}>{ex?.l ?? 'Lift'}</Text>
          {ex && <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 1 }}>{ex.muscle} · {LIFT_EQUIP_LABEL[ex.equip] || ex.equip}</Text>}
        </View>
        <View style={{ backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, borderRadius: RADIUS.sm, minHeight: 34, paddingHorizontal: SPACE.md, justifyContent: 'center' }}>
          <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, color: colors.em }}>Change</Text>
        </View>
      </Pressable>

      {onBarLift ? (
        <BarbellLoader
          unit={unitP}
          plates={plates}
          bar={bar}
          barOptions={barsFor(exerciseId, unitP)}
          newestId={newest}
          note={prTag}
          onChange={(next, added) => {
            setPlates(next);
            setNewest(added);
          }}
          onBar={setBar}
        />
      ) : (
        <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, padding: SPACE.md, gap: SPACE.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={LS}>Weight</Text>
            {prTag}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.lg }}>
            <Pressable onPress={() => { haptic('tick'); setPlain((w) => Math.max(0, w - goStep)); }} accessibilityLabel={`${goStep} ${unit} lighter`} style={stepBtn}>
              <Text style={stepTxt}>−</Text>
            </Pressable>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ minWidth: 90, textAlign: 'center', fontSize: SIZE.display, fontWeight: '800', fontFamily: fonts.mono, color: colors.white }}>
              {plain || 'bw'}
              <Text style={{ fontSize: SIZE.sm, color: colors.mutedHi }}> {unit}</Text>
            </Text>
            <Pressable onPress={() => { haptic('tick'); setPlain((w) => w + goStep); }} accessibilityLabel={`${goStep} ${unit} heavier`} style={stepBtn}>
              <Text style={stepTxt}>+</Text>
            </Pressable>
          </View>
        </View>
      )}

      {lastTime && lastTop && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed', borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingLeft: SPACE.md, paddingRight: SPACE.sm }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[LS, { marginBottom: 1 }]}>Last time</Text>
            <Text numberOfLines={1} style={{ fontSize: SIZE.xs, color: colors.text, fontFamily: fonts.mono, fontWeight: '600' }}>{lastTime.sets.map((s) => `${shown(s.weight)}×${s.reps}`).join(' · ')}</Text>
          </View>
          <Pressable onPress={() => load(shown(lastTop.weight), lastTop.reps)} style={{ minHeight: 44, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' }}>
            <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, color: colors.text }}>Load {shown(lastTop.weight)}</Text>
          </Pressable>
          {lastTop.weight > 0 && (
            <Pressable onPress={() => load(Math.round((shown(lastTop.weight) + goStep) * 100) / 100, lastTop.reps)} style={{ minHeight: 44, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, justifyContent: 'center' }}>
              <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.extrabold, color: colors.em }}>Go {Math.round((shown(lastTop.weight) + goStep) * 100) / 100} ↑</Text>
            </Pressable>
          )}
        </View>
      )}

      <View style={{ alignItems: 'center', gap: SPACE.sm }}>
        <Text style={LS}>Reps</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.lg }}>
          <Pressable onPress={() => { haptic('tick'); setReps((r) => Math.max(1, r - 1)); }} accessibilityLabel="One rep fewer" style={stepBtn}>
            <Text style={stepTxt}>−</Text>
          </Pressable>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.display, fontWeight: '800', fontFamily: fonts.mono, color: colors.white, minWidth: 50, textAlign: 'center' }}>{reps}</Text>
          <Pressable onPress={() => { haptic('tick'); setReps((r) => Math.min(100, r + 1)); }} accessibilityLabel="One rep more" style={stepBtn}>
            <Text style={stepTxt}>+</Text>
          </Pressable>
        </View>
      </View>

      {/* Rest counts down here while the sheet is up (the floating pill sits under this Modal). */}
      <RestPill />
      <Pressable
        onPress={() => {
          haptic('light');
          if (editing != null && editing < sets.length) {
            const at = editing;
            commitSets(sets.map((x, j) => (j === at ? { weight, reps } : x)));
            setEditing(null);
          } else {
            commitSets([...sets, { weight, reps }]);
            // Same rest timer Gym Mode starts: counts down to the next set (lib/restTimer).
            startRest(exerciseId, sets.length + 2, customExercises);
          }
          setNewest(null);
        }}
        accessibilityRole="button"
        style={{ height: 48, borderRadius: RADIUS.md, backgroundColor: colors.emDim, borderWidth: 1, borderColor: colors.emLine, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: colors.em }}>{editing != null ? `Update set ${editing + 1}` : 'Add set'} · {weight || 'bw'} × {reps}</Text>
      </Pressable>

      {sets.length > 0 && (
        <View style={{ gap: SPACE.sm }}>
          {sets.map((s, i) => { // index key: items have no identity (sets; editing tracks the position)
            const e = estimate1RM(toKg(s.weight), s.reps);
            const on = editing === i;
            return (
              <Pressable
                key={i}
                onPress={() => {
                  if (on) {
                    haptic('tick');
                    setEditing(null);
                    return;
                  }
                  load(s.weight, s.reps);
                  setEditing(i);
                }}
                accessibilityRole="button"
                accessibilityHint={on ? 'Stops editing this set' : 'Edit this set'}
                accessibilityState={{ selected: on }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, backgroundColor: on ? colors.emDim : colors.card, borderWidth: 1, borderColor: on ? colors.em : colors.border, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.md }}
              >
                <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.muted, width: 14 }}>{i + 1}</Text>
                <Text style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.mono, color: colors.white }}>{fmtSet({ weight: toKg(s.weight), reps: s.reps })}</Text>
                <Text style={{ flex: 1, fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>est. 1RM {Math.round(shown(e))}</Text>
                {best > 0 && e > best && (
                  <View style={{ backgroundColor: colors.em, borderRadius: RADIUS.sm, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm }}>
                    <Text style={{ fontSize: SIZE.xs, fontFamily: fonts.extrabold, color: '#000' }}>PR</Text>
                  </View>
                )}
                <Pressable
                  onPress={() => {
                    commitSets(sets.filter((_, j) => j !== i));
                    setEditing((e) => (e == null || e === i ? null : e > i ? e - 1 : e));
                  }}
                  hitSlop={12}
                  accessibilityLabel="Remove set"
                >
                  <Text style={{ fontSize: SIZE.sm, color: colors.muted }}>✕</Text>
                </Pressable>
              </Pressable>
            );
          })}
        </View>
      )}
      {/* The Lift home's next lesson, last and quiet (Learn families B, 12-05) */}
      <FamilyLessonRow family="lift" onLeave={onClose} />
    </LiteSheet>
  );
}
