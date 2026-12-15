// The K card's sheet (lab round 7): today's planned day from your split, Start Gym Mode, or log
// one quick lift with the lite logger as before. The plan can be edited right here, without
// starting the clock.
import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Btn } from '../nutrition/kit';
import { Icon } from '../Icon';
import { LiteSheet } from '../home/LiteSheet';
import { useTheme, PartScope } from '../../lib/ThemeContext';
import { fonts, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useLiftSessions, useGymSetup, usePrefs } from '../../lib/AppDataContext';
import { dayName, lastTop, liftsFor, nextDay, splitName, type DayKey } from '../../lib/gymPlan';
import { LiftPickerList, PlanEditor } from './GymMode';
import { useGymActions } from './useGymActions';
import { SplitSetupSheet } from './SplitSetup';
import { Pressable } from '../Pressable';
import { fmtLiftSet, LIFT_EXERCISES, type LiftSession } from '../../lib/lifts';
import { roundWeight } from '../../lib/plates';
import { localDateStr } from '../../lib/dates';
import { haptic } from '../../lib/haptics';
import { flushPersistentWrites } from '../../lib/storage';
import { track } from '../../lib/analytics';
import { CardioSheet } from '../lifts/CardioSheet';
import { useStepsToday } from '../../lib/health';

/** focus + forDay (E13): a lift tapped on the Lifts page, on the day the page shows (after a workout ended today
 *  that is today's day, not the next one in the split); Start Gym Mode opens on it. */
function GymStartSheetInner({ above, onClose, onLogOne, focus, forDay }: { above?: React.ReactNode; onClose: () => void; onLogOne: () => void; focus?: string; forDay?: DayKey | null }) {
  const { colors, accentKey } = useTheme();
  const { gymPlan, customExercises } = useGymSetup();
  const { unitSystem } = usePrefs();
  const { setLiftSessions, liftSessions } = useLiftSessions();
  // E11 (his D7 pick D1): the session "Repeat last" wrote, so the same line can undo it.
  const [repeated, setRepeated] = useState<LiftSession | null>(null);
  const lastRepeatAt = useRef(0);
  const { start, addLift } = useGymActions();
  const steps = useStepsToday(); // E24: today's steps, when Apple Health / Health Connect is connected
  const [adding, setAdding] = useState(false);
  const [split, setSplit] = useState(false);
  // D19: Log cardio swaps this sheet for the cardio one (like the split setup); a log closes both.
  const [cardio, setCardio] = useState(false);
  const day = forDay ?? nextDay(gymPlan);
  if (split) return <SplitSetupSheet onClose={() => setSplit(false)} />;
  if (cardio) return <CardioSheet onClose={() => setCardio(false)} onDone={onClose} />;
  if (!day) return null;
  const lifts = liftsFor(gymPlan, day);
  const sets = lifts.reduce((t, p) => t + p.sets, 0);
  // "Repeat last <lift>": the day's first lift, last time's sets, logged today in one tap. Hidden once that lift
  // already has today's sets from somewhere else (a second copy would double the day).
  const first = lifts[0];
  const today = localDateStr();
  const last = first ? lastTop(liftSessions, first.exerciseId, today) : undefined;
  const doneToday = !!first && liftSessions.some((x) => x.exerciseId === first.exerciseId && x.date === today && x.sets.length > 0 && x.id !== repeated?.id);
  const imp = unitSystem === 'imperial';
  const show = (kg: number) => roundWeight(imp ? kg * 2.20462 : kg, imp ? 'lb' : 'kg');
  const nameOf = (id: string) => [...LIFT_EXERCISES, ...customExercises].find((e) => e.id === id)?.l ?? id;
  const liftName = first ? nameOf(first.exerciseId) : '';
  const lead = focus && lifts.some((p) => p.exerciseId === focus) ? focus : undefined;
  const setsLine = last ? last.session.sets.map((x) => fmtLiftSet(x, show)).join(' · ') : '';
  const liftColor = partColors(accentKey).lift;
  const repeat = () => {
    if (!last || !first) return;
    // A double tap must not log and then undo straight away: Undo waits 1.5 s after the log.
    if (Date.now() - lastRepeatAt.current < 1500) return;
    lastRepeatAt.current = Date.now();
    if (repeated) {
      const id = repeated.id;
      haptic('light');
      setLiftSessions((prev) => prev.filter((x) => x.id !== id));
      flushPersistentWrites();
      setRepeated(null);
      return;
    }
    const row: LiftSession = { id: `ls_${Date.now()}`, date: today, exerciseId: first.exerciseId, sets: last.session.sets.map((x) => ({ ...x })) };
    haptic('success');
    setLiftSessions((prev) => [...prev, row].sort((a, b) => a.date.localeCompare(b.date)));
    flushPersistentWrites();
    track('log_added', { kind: 'lift' });
    setRepeated(row);
  };
  return (
    <LiteSheet
      title={adding ? 'Add a lift' : `${dayName(gymPlan, day)} day`}
      sub={adding ? `Adds to your ${dayName(gymPlan, day)} day` : `${lead ? `Starts with ${nameOf(lead)}` : `Next in your ${splitName(gymPlan)} plan`} · ${sets} sets · about ${Math.max(10, Math.round(sets * 3.5))} min${steps ? ` · ${steps.toLocaleString()} steps today` : ''}`}
      above={adding ? undefined : above}
      onClose={adding ? () => setAdding(false) : onClose}
      footer={
        adding ? (
          <Btn label="Done adding" size="xl" onPress={() => setAdding(false)} />
        ) : (
          <>
            <Btn kind="primary" size="xl" label="Start Gym Mode" style={{ height: 56 }} onPress={() => { onClose(); start(day, lead); }} />
            <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
              <Btn label="Log one lift" size="md" flex={1} onPress={onLogOne} left={<Icon name="plus" size={14} color={colors.white} strokeWidth={2.6} />} />
              <Btn label="Log cardio" size="md" flex={1} onPress={() => setCardio(true)} left={<Icon name="plus" size={14} color={colors.white} strokeWidth={2.6} />} />
            </View>
          </>
        )
      }
    >
      {adding ? (
        <LiftPickerList exclude={lifts.map((p) => p.exerciseId)} actionLabel="Add" onPick={(e) => addLift(e.id)} />
      ) : (
        <>
          {last && !doneToday && (!lead || lead === first?.exerciseId) && (
            <Pressable
              onPress={repeat}
              accessibilityRole="button"
              accessibilityLabel={repeated ? `Logged ${repeated.sets.length} sets of ${liftName}. Undo` : `Repeat last ${liftName}: ${setsLine}`}
              feel="dim"
              style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 64, paddingHorizontal: SPACE.lg, borderRadius: RADIUS.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: repeated ? colors.emLine : colors.border }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, fontFamily: fonts.bold, letterSpacing: 1.2, textTransform: 'uppercase', color: repeated ? colors.em : liftColor }}>
                  {repeated ? `Logged · ${repeated.sets.length} ${repeated.sets.length === 1 ? 'set' : 'sets'}` : `Repeat last ${liftName}`}
                </Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.sm, fontFamily: fonts.mono, color: colors.white }}>
                  {setsLine}
                </Text>
              </View>
              <View style={{ minHeight: 40, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', backgroundColor: repeated ? 'transparent' : colors.emDim, borderWidth: 1, borderColor: colors.emLine }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.extrabold, color: colors.em }}>{repeated ? 'Undo' : 'Repeat'}</Text>
              </View>
            </Pressable>
          )}
          <PlanEditor day={day} onAdd={() => setAdding(true)} onSplit={() => setSplit(true)} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi, textAlign: 'center' }}>
            Weights start from your last time · saved to your account
          </Text>
        </>
      )}
      <View />
    </LiteSheet>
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
