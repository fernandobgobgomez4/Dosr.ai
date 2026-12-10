// Gym Mode's weight picker: the app's own loaders (Fernando 11-17: "keep the original
// characteristics"), routed exactly like the Log a lift sheet (lib/liftLoaders routeFor):
// plates on the bar, the dumbbell rack, the pin stack, plate-loaded horns, the assisted
// counterweight. Bodyweight lifts get a belt: tap a plate to add it, 0 = just you.
//
// Controlled by weight: the set screen owns the set's weight (display unit) and, for assisted
// lifts, the counterweight. This keeps each loader's own drawing state (which plates, which pin)
// and re-derives it when the weight changes from outside (Load, Go ↑, the next set).
import React, { memo, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useBodyLogs, useGymSetup, usePrefs } from '../../lib/AppDataContext';
import { LIFT_EXERCISES } from '../../lib/lifts';
import { rememberedBar, routeFor } from '../../lib/liftLoaders';
import { PLATES, barbellTotal, barsFor, plateUnit, splitBarbell, splitPerSide } from '../../lib/plates';
import { BarbellLoader, type LoadedPlate } from '../lifts/BarbellLoader';
import { DumbbellLoader } from '../lifts/DumbbellLoader';
import { StackLoader, STACK_STEPS, stackCount, stackFor } from '../lifts/StackLoader';
import { localDateStr } from '../../lib/dates';
import { HornLoader } from '../lifts/HornLoader';
import { AssistLoader, ASSIST_STEPS, snapAssist } from '../lifts/AssistLoader';
import { MachineDrawing } from '../lifts/MachineDrawing';
import { LoaderHeader, LoaderPanel, PanelActions, PanelDivider, PlateTiles, panelPad } from '../lifts/LoaderPanel';
import { Btn, useOnAccent } from '../nutrition/kit';

const r2 = (n: number) => Math.round(n * 100) / 100;

// Memoised (C2 #2): the set screen re-renders on every rep tap; the loader only when its weight,
// counterweight, note or lift changes. Keep its callbacks stable (useCallback) or this does nothing.
export const GymLoader = memo(function GymLoader({
  exerciseId,
  weight,
  assist,
  bodyWeight,
  note,
  onWeight,
  onAssist,
  bwCommitRef,
}: {
  exerciseId: string;
  weight: number; // display unit
  assist?: number; // display unit, assisted lifts only
  bodyWeight: number | null; // display unit
  note?: React.ReactNode;
  onWeight: (w: number) => void;
  onAssist?: (a: number) => void;
  bwCommitRef?: React.MutableRefObject<(() => number | null) | null>; // the assisted box's commit-now
}) {
  const { setWeights } = useBodyLogs();
  const { customExercises, machineSetups, setMachineSetups } = useGymSetup();
  const { unitSystem } = usePrefs();
  const unit = plateUnit(unitSystem);
  const ex = [...LIFT_EXERCISES, ...customExercises].find((e) => e.id === exerciseId);
  const { loader, family } = routeFor(ex, machineSetups[exerciseId]?.loader);
  const ids = useRef(1);
  // Rebuilt plate lists keep the id of every plate that stays (matched by weight, in order), so only
  // the plates that are actually new slide on; plates are keyed by id (remount audit #3).
  const keepIds = (prev: LoadedPlate[], ws: number[]): LoadedPlate[] => {
    const pool = [...prev];
    return ws.map((w) => {
      const k = pool.findIndex((p) => p.w === w);
      return k >= 0 ? pool.splice(k, 1)[0] : { id: ids.current++, w };
    });
  };
  const drawing = family ? <MachineDrawing family={family} name={ex?.l ?? ''} caption={false} /> : null;

  // ── barbell ──
  const [bar, setBar] = useState(() => rememberedBar(exerciseId, unit, machineSetups[exerciseId]));
  // Pure: the plate weights for a total, or null if the plates can't make it. Mints no ids.
  const barWeights = (total: number, b: number): number[] | null => {
    if (!(total >= b)) return total === 0 ? [] : null;
    const { plates, remainder } = splitBarbell(unit, total, b);
    return remainder > 0.001 ? null : plates;
  };
  const [plates, setPlates] = useState<LoadedPlate[]>(() => keepIds([], barWeights(weight, bar) ?? []));
  // ── pin stack ──
  const stepFor = () => {
    const saved = machineSetups[exerciseId]?.stackStep;
    return STACK_STEPS[unit].some((x) => x.step === saved) ? (saved as number) : STACK_STEPS[unit][0].step;
  };
  const [stack, setStack] = useState(() => stackFor(unit, weight, stepFor()) ?? { pin: 1, step: stepFor(), addon: 0 });
  // ── plate-loaded horns ──
  const SLED = unit === 'lb' ? 100 : 45; // shown only; never in the set's weight (C2 #23)
  const hornWeights = (total: number): number[] | null => {
    if (!(total > 0)) return [];
    const { plates: p, remainder } = splitPerSide(unit, total / 2);
    return remainder > 0.001 ? null : p;
  };
  const [horn, setHorn] = useState<LoadedPlate[]>(() => keepIds([], hornWeights(weight) ?? []));
  const [sledOn, setSledOn] = useState(false);
  const [newest, setNewest] = useState<number | null>(null);

  // What this loader currently shows as a total; when the set's weight moves away from it
  // (Load, Go ↑, next set), rebuild the drawing from the new weight.
  const shown =
    loader === 'barbell' ? barbellTotal(bar, plates.map((p) => p.w))
      : loader === 'stack' ? r2(stack.pin * stack.step + stack.addon)
        : loader === 'plates' ? r2(horn.reduce((s, p) => s + p.w, 0) * 2)
          : weight;
  useEffect(() => {
    if (Math.abs(shown - weight) < 0.01) return;
    if (loader === 'barbell') {
      const p = barWeights(weight, bar);
      if (p) setPlates(keepIds(plates, p));
    } else if (loader === 'stack') {
      const s = stackFor(unit, weight, stack.step);
      if (s) setStack(s);
    } else if (loader === 'plates') {
      const h = hornWeights(weight);
      if (h) setHorn(keepIds(horn, h));
    }
    setNewest(null);
    // Only an outside weight change rebuilds; the loader's own taps already match.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weight, exerciseId]);

  // A weight the plates or the stack can't make (last time's 202.5 on 2.5 lb plates): typed, like
  // the log sheet, with one tap to round it to something you can load.
  const makeable =
    loader === 'barbell' ? barWeights(weight, bar) !== null
      : loader === 'stack' ? stackFor(unit, weight, stack.step) !== null
        : loader === 'plates' ? hornWeights(weight) !== null
          : true;
  if (!makeable && weight > 0) {
    const inc = unit === 'lb' ? 5 : 2.5;
    const base = loader === 'barbell' ? bar : 0;
    const stepOf = loader === 'stack' ? stack.step : inc;
    // Round down to something this loader can make; a stack can't go past its last plate.
    const ceiling = loader === 'stack' ? stack.step * stackCount(unit, stack.step) : Infinity;
    const down = Math.min(ceiling, Math.max(base, base + Math.floor((weight - base) / stepOf) * stepOf));
    const where = loader === 'stack' ? 'on the stack' : loader === 'plates' ? 'on the machine' : 'on the bar';
    return (
      <LoaderPanel>
        <LoaderHeader
          label="Weight"
          value={String(weight)}
          unit={unit}
          detail={`${weight} ${unit} can't be made ${loader === 'stack' ? 'on this stack' : 'from plates'}, so it's typed`}
          right={note}
        />
        <View style={{ height: 12 }} />
        <PanelDivider />
        <View style={panelPad}>
          <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
            {[-stepOf, stepOf].map((d) => (
              <Btn key={d} flex={1} size="md" label={`${d > 0 ? '+' : '−'}${Math.abs(d)} ${unit}`} onPress={() => { haptic('tick'); onWeight(r2(Math.max(0, weight + d))); }} />
            ))}
          </View>
          <Btn kind="primary" size="md" label={`Load ${down} ${where}`} onPress={() => { haptic('tick'); onWeight(down); }} />
        </View>
      </LoaderPanel>
    );
  }

  if (loader === 'barbell') {
    return (
      <BarbellLoader
        unit={unit}
        plates={plates}
        bar={bar}
        barOptions={barsFor(exerciseId, unit)}
        newestId={newest}
        note={note}
        onChange={(next, added) => {
          setPlates(next);
          setNewest(added);
          onWeight(barbellTotal(bar, next.map((p) => p.w)));
        }}
        onBar={(b) => {
          setBar(b);
          onWeight(barbellTotal(b, plates.map((p) => p.w)));
          // Remember a non-standard bar for this lift, as the log sheet does on save.
          setMachineSetups((prev) => ({
            ...prev,
            [exerciseId]: { ...prev[exerciseId], settings: prev[exerciseId]?.settings ?? {}, bar: b, barUnit: unit, updatedAt: new Date().toISOString() },
          }));
        }}
      />
    );
  }
  if (loader === 'stack') {
    return (
      <StackLoader
        unit={unit}
        pin={stack.pin}
        step={stack.step}
        addon={stack.addon}
        drawing={drawing}
        note={note}
        onChange={(next) => {
          setStack(next);
          onWeight(r2(next.pin * next.step + next.addon));
          if (next.step !== stack.step) {
            setMachineSetups((prev) => ({
              ...prev,
              [exerciseId]: { ...prev[exerciseId], settings: prev[exerciseId]?.settings ?? {}, stackStep: next.step, updatedAt: new Date().toISOString() },
            }));
          }
        }}
      />
    );
  }
  if (loader === 'plates') {
    return (
      <HornLoader
        unit={unit}
        plates={horn}
        newestId={newest}
        sled={SLED}
        sledOn={sledOn}
        drawing={drawing}
        note={note}
        onChange={(next, added) => {
          setHorn(next);
          setNewest(added);
          onWeight(r2(next.reduce((s, p) => s + p.w, 0) * 2));
        }}
        // The sled shows in the loader's total but never counts: the set is plates only, the same
        // rule as the Log a lift sheet (C2 #23).
        onSled={setSledOn}
      />
    );
  }
  if (loader === 'assisted') {
    const a = assist ?? ASSIST_STEPS[unit].step * 6;
    return (
      <AssistLoader
        unit={unit}
        assist={a}
        bodyWeight={bodyWeight}
        drawing={drawing}
        note={note}
        onChange={(next) => {
          const s = snapAssist(unit, next);
          onAssist?.(s);
          if (bodyWeight != null) onWeight(Math.max(0, r2(bodyWeight - s)));
        }}
        commitRef={bwCommitRef}
        onBodyWeight={(d, applyLoad = true) => {
          // A body weight typed here is a real reading: it goes into the Body log for today.
          const kg = Math.round((unit === 'lb' ? d / 2.20462 : d) * 100) / 100;
          const date = localDateStr();
          setWeights((prev) => [...prev.filter((x) => x.date !== date), { date, kg }].sort((a, b) => a.date.localeCompare(b.date)));
          // Not when the box is unmounting on a lift change: the current set is then another lift's.
          if (applyLoad) onWeight(Math.max(0, r2(d - a)));
        }}
      />
    );
  }
  if (loader === 'dumbbell') {
    return <DumbbellLoader unit={unit} weight={weight} note={note} onChange={onWeight} />;
  }

  // Bodyweight and anything without a loader: a belt. 0 = just you; tap a plate to add it.
  const small = PLATES[unit].slice(-5).map((p) => ({ weight: p.weight, halfHeight: p.halfHeight }));
  return (
    <LoaderPanel>
      <LoaderHeader
        label={ex?.equip === 'bw' ? 'Bodyweight' : 'Weight'}
        value={weight > 0 ? (ex?.equip === 'bw' ? `+${weight}` : String(weight)) : ex?.equip === 'bw' ? 'BW' : '0'}
        unit={weight > 0 ? unit : ''}
        detail={ex?.equip === 'bw' ? (weight > 0 ? 'your body plus the belt' : 'just you · add a plate to the belt for more') : 'tap a plate to add it'}
        right={note}
      />
      <View style={{ height: 12 }} />
      <PanelDivider />
      <View style={panelPad}>
        <PlateTiles plates={small} unit={unit} label={(w) => `Add ${w}`} onAdd={(w) => { haptic('tick'); onWeight(r2(weight + w)); }} />
        <PanelActions
          actions={[{ label: ex?.equip === 'bw' ? 'Bodyweight only' : 'Clear', onPress: () => onWeight(0), disabled: weight === 0 }]}
        />
      </View>
    </LoaderPanel>
  );
});

/** One real step up on this lift's loader: the next pin, else the smallest pair of plates. */
export function goStepFor(exerciseId: string, unitSystem: string, setups: ReturnType<typeof useGymSetup>['machineSetups'], custom: { id: string; equip: string }[]): number {
  const unit = plateUnit(unitSystem);
  const ex = [...LIFT_EXERCISES, ...custom].find((e) => e.id === exerciseId);
  const { loader } = routeFor(ex, setups[exerciseId]?.loader);
  if (loader === 'stack') {
    const saved = setups[exerciseId]?.stackStep;
    return STACK_STEPS[unit].some((x) => x.step === saved) ? (saved as number) : STACK_STEPS[unit][0].step;
  }
  if (loader === 'assisted') return ASSIST_STEPS[unit].step;
  return unit === 'lb' ? 5 : 2.5;
}

/** Small "est. 1RM" / PR note for a loader's top-right corner. */
export function LoaderNote({ pr, est, unit }: { pr: boolean; est: number; unit: string }) {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills: white on Crimson (C2 #8)
  if (pr) {
    return (
      <View style={{ backgroundColor: colors.em, borderRadius: RADIUS.pill, paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.extrabold, color: onAccent }}>PR pace ↑</Text>
      </View>
    );
  }
  if (!est) return null;
  return <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '700' }}>est. 1RM {Math.round(est)} {unit}</Text>;
}

