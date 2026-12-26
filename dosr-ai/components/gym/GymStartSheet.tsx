// The K card's sheet (lab round 7): today's planned day from your split, Start Gym Mode, or log
// one quick lift with the lite logger as before. The plan can be edited right here, without
// starting the clock.
import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Btn } from '../nutrition/kit';
import { Icon } from '../Icon';
import { QuadCard } from '../home/QuadCard';
import { useTheme, PartScope } from '../../lib/ThemeContext';
import { fonts, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useLiftSessions, useGymSetup } from '../../lib/AppDataContext';
import { dayName, lastTop, liftsFor, nextDay, repeatSession, type DayKey } from '../../lib/gymPlan';
import { LiftPickerList, PlanEditor } from './GymMode';
import { useGymActions } from './useGymActions';
import { SplitSetupSheet } from './SplitSetup';
import { Pressable } from '../Pressable';
import { LIFT_EXERCISES } from '../../lib/lifts';
import { daysBetween, localDateStr, parseLocalDate } from '../../lib/dates';
import { haptic } from '../../lib/haptics';
import { flushPersistentWrites } from '../../lib/storage';
import { track } from '../../lib/analytics';
import { CardioSheet } from '../lifts/CardioSheet';

/** focus + forDay (E13): a lift tapped on the Lifts page, on the day the page shows (after a workout ended today
 *  that is today's day, not the next one in the split); Start Gym Mode opens on it. */
function GymStartSheetInner({ above, onClose, onLogOne, focus, forDay }: { above?: React.ReactNode; onClose: () => void; onLogOne: () => void; focus?: string; forDay?: DayKey | null }) {
  const { colors, accentKey } = useTheme();
  const { gymPlan, setGymPlan, customExercises } = useGymSetup();
  const { setLiftSessions, liftSessions } = useLiftSessions();
  const lastRepeatAt = useRef(0);
  const { start, addLift } = useGymActions();
  const [editing, setEditing] = useState(false);
  const [swapAt, setSwapAt] = useState<number | null>(null);
  const [openLift, setOpenLift] = useState<string | null>(null);
  const [dayRepeat, setDayRepeat] = useState<string[]>([]); // the sessions Repeat wrote, so it can undo them
  const [adding, setAdding] = useState(false);
  const [split, setSplit] = useState(false);
  // D19: Log cardio swaps this sheet for the cardio one (like the split setup); a log closes both.
  const [cardio, setCardio] = useState(false);
  const day = forDay ?? nextDay(gymPlan);
  if (split) return <SplitSetupSheet onClose={() => setSplit(false)} />;
  if (cardio) return <CardioSheet onClose={() => setCardio(false)} onDone={onClose} />;
  if (!day) return null;
  const lifts = liftsFor(gymPlan, day);
  const today = localDateStr();
  const nameOf = (id: string) => [...LIFT_EXERCISES, ...customExercises].find((e) => e.id === id)?.l ?? id;
  const lead = focus && lifts.some((p) => p.exerciseId === focus) ? focus : undefined;
  const liftColor = partColors(accentKey).lift;
  // Today's lifts. Drag to reorder, tap one to pick sets and reps, Repeat logs last time's sets.
  const at = swapAt != null ? lifts[swapAt] : undefined;
  const picking = adding || !!at;
  const back = () => { setAdding(false); setSwapAt(null); };
  const isDone = (id: string) => liftSessions.some((x) => x.exerciseId === id && x.date === today && x.sets.length > 0);
  // Repeat is for the whole day: every lift you haven't logged today, with last time's sets, in one tap.
  const again = lifts.filter((p, i) => lifts.findIndex((x) => x.exerciseId === p.exerciseId) === i && !isDone(p.exerciseId) && lastTop(liftSessions, p.exerciseId, today));
  const lastDay = lifts.map((p) => lastTop(liftSessions, p.exerciseId, today)?.session.date ?? '').sort().pop();
  const repeatDay = () => {
    if (Date.now() - lastRepeatAt.current < 700) return; // a double tap logs once
    lastRepeatAt.current = Date.now();
    if (dayRepeat.length) {
      haptic('light');
      setLiftSessions((prev) => prev.filter((x) => !dayRepeat.includes(x.id)));
      setDayRepeat([]);
    } else {
      // repeatSession names rows by the clock; several in one tap need their own names.
      const rowsNew = again.flatMap((p, i) => { const row = repeatSession(liftSessions, p.exerciseId, today); return row ? [{ ...row, id: `${row.id}_${i}` }] : []; });
      if (!rowsNew.length) return;
      haptic('success');
      setLiftSessions((prev) => [...prev, ...rowsNew].sort((x, y) => x.date.localeCompare(y.date)));
      setDayRepeat(rowsNew.map((x) => x.id));
      rowsNew.forEach(() => track('log_added', { kind: 'lift' }));
    }
    flushPersistentWrites();
  };
  const undo = dayRepeat.length > 0;
  const repeatRow = undo || again.length ? (
    <Pressable onPress={repeatDay} feel="dim" accessibilityRole="button" accessibilityLabel={undo ? `Logged ${dayRepeat.length} lifts. Undo` : `Repeat last ${dayName(gymPlan, day)} day: logs ${again.length} lifts`} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 52, paddingLeft: SPACE.md, paddingRight: SPACE.sm, borderRadius: RADIUS.lg, backgroundColor: undo ? 'transparent' : colors.emDim, borderWidth: 1, borderColor: colors.emLine }}>
      <Icon name={undo ? 'check' : 'rotate'} size={18} color={liftColor} strokeWidth={2.6} />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ flex: 1, fontSize: SIZE.md, fontFamily: fonts.extrabold, color: colors.ink }}>{undo ? `${dayRepeat.length} ${dayRepeat.length === 1 ? 'lift' : 'lifts'} logged` : `Repeat last ${dayName(gymPlan, day)} day`}</Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ paddingHorizontal: SPACE.sm, fontSize: SIZE.sm, fontFamily: undo ? fonts.extrabold : fonts.mono, color: undo ? colors.ink : colors.mutedHi }}>{undo ? 'Undo' : lastDay ? parseLocalDate(lastDay).toLocaleDateString(undefined, daysBetween(parseLocalDate(lastDay), new Date()) < 7 ? { weekday: 'long' } : { month: 'short', day: 'numeric' }) : ''}</Text>
    </Pressable>
  ) : null;
  const swapTo = (id: string) => {
    const i = swapAt!;
    setGymPlan((plan) => ({ ...plan, lifts: { ...plan.lifts, [day]: liftsFor(plan, day).map((p, j) => (j === i ? { ...p, exerciseId: id } : p)) }, updatedAt: new Date().toISOString() }));
    haptic('success');
    setOpenLift(null);
    back();
  };
  return (
    <QuadCard
      card="lift"
      title={at ? `Swap ${nameOf(at.exerciseId)}` : adding ? 'Add a lift' : `${dayName(gymPlan, day)} day`}
      onTitle={picking ? undefined : () => setEditing((e) => !e)}
      titleOpen={editing}
      above={above}
      onClose={picking ? back : onClose}
      onLeave={onClose}
      footer={
        picking ? (
          <Btn label={adding ? 'Done adding' : 'Back'} size="xl" onPress={back} />
        ) : openLift && !editing ? (
          <Btn kind="primary" size="xl" label="Done" onPress={() => { haptic('light'); setOpenLift(null); }} />
        ) : (
          <>
            <Btn kind="primary" size="xl" label="Start" style={{ height: 56 }} onPress={() => { onClose(); start(day, lead); }} />
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              <Btn label="One lift" size="md" flex={1} onPress={onLogOne} left={<Icon name="plus" size={14} color={colors.ink} strokeWidth={2.6} />} />
              <Btn label="Cardio" size="md" flex={1} onPress={() => setCardio(true)} left={<Icon name="plus" size={14} color={colors.ink} strokeWidth={2.6} />} />
            </View>
          </>
        )
      }
    >
      {picking ? (
        <LiftPickerList exclude={lifts.map((p) => p.exerciseId)} prefer={at ? [...LIFT_EXERCISES, ...customExercises].find((e) => e.id === at.exerciseId)?.muscle : undefined} like={at ? nameOf(at.exerciseId) : undefined} actionLabel={at ? 'Swap' : 'Add'} onPick={(e) => (at ? swapTo(e.id) : addLift(e.id))} />
      ) : editing ? (
        <PlanEditor day={day} onAdd={() => setAdding(true)} onSplit={() => setSplit(true)} />
      ) : (
        <>
          {openLift ? null : repeatRow}
          <PlanEditor day={day} onAdd={() => setAdding(true)} quad={{ open: openLift, setOpen: setOpenLift, done: isDone, onSwap: setSwapAt }} />
        </>
      )}
    </QuadCard>
  );
}

/** The start sheet wears lift red (C47, E20). */
export function GymStartSheet(props: React.ComponentProps<typeof GymStartSheetInner>) {
  return (
    <PartScope part="lift">
      <GymStartSheetInner {...props} />
    </PartScope>
  );
}
