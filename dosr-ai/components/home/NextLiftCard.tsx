// Next lift — Home's lift card (quick-log lab round 3, approved 11-03). It takes
// the old This week organizer's place. The next day in your split, each lift
// one tap from the real Log-a-lift sheet with last time already set.
//
// The app has no saved split yet, so the split is read from history: each lift
// day is push, pull, legs or core (its lifts' majority), and the next day is the
// one that has most often followed the last one. A day already started today
// stays on the card (the lifts you've logged tick off) instead of jumping ahead.
// When the lift planner exists it should feed `planned` here instead.
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { LogLiftSheet } from '../lifts/LogLiftSheet';
import { useWinFeedback } from '../winFeedback';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useDepth } from '../../lib/depth';
import { haptic } from '../../lib/haptics';
import { useAppData } from '../../lib/AppDataContext';
import { localDateStr, parseLocalDate } from '../../lib/dates';
import { LIFT_EXERCISES, sessionBest1RM, type LiftSession } from '../../lib/lifts';
import { planNext } from '../../lib/nextLift';
import { summarise } from '../../lib/liftStats';

const DAY_NAME: Record<string, string> = { push: 'Push', pull: 'Pull', legs: 'Legs', core: 'Core' };
export function NextLiftCard() {
  const { colors, accentKey } = useTheme();
  const onAccent = accentKey === 'rose' ? '#fff' : '#000';
  const depth = useDepth();
  const win = useWinFeedback();
  const { liftSessions, setLiftSessions, customExercises, setCustomExercises, unitSystem } = useAppData();
  const [logging, setLogging] = useState<{ start?: string } | null>(null);
  const today = localDateStr();
  const all = useMemo(() => [...LIFT_EXERCISES, ...customExercises], [customExercises]);
  const plan = useMemo(() => planNext(liftSessions, all, today), [liftSessions, all, today]);
  const isImperial = unitSystem === 'imperial';
  const show = (kg: number) => Math.round(isImperial ? kg * 2.20462 : kg);
  const unit = isImperial ? 'lb' : 'kg';
  const weekday = (d: string) => parseLocalDate(d).toLocaleDateString(undefined, { weekday: 'short' });

  const save = (session: Omit<LiftSession, 'id'>) => {
    const priorBest = summarise(liftSessions).get(session.exerciseId)?.best1RM ?? 0;
    const newBest = sessionBest1RM(session.sets);
    setLiftSessions((prev) => [...prev, { id: `ls_${Date.now()}`, ...session }].sort((a, b) => a.date.localeCompare(b.date)));
    setLogging(null);
    const name = all.find((e) => e.id === session.exerciseId)?.l ?? 'Lift';
    if (priorBest > 0 && newBest > priorBest) win.milestone({ title: 'New PR', body: `${name} · est. 1RM ${show(newBest)} ${unit}`, pose: 'celebrating' });
    else win.small({ title: 'Lift logged', body: `${name} · ${session.sets.length} ${session.sets.length === 1 ? 'set' : 'sets'}` });
  };
  const open = (start?: string) => {
    haptic('light');
    setLogging({ start });
  };

  return (
    <View style={[styles.card, depth.card, { borderColor: colors.border }]}>
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.em }]}>{plan?.after === null ? 'Lift · today' : 'Lift · next in your split'}</Text>
        {plan?.after && (
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.mono, { color: colors.mutedHi }]}>
            after {DAY_NAME[plan.after.cat] ?? plan.after.cat} · {weekday(plan.after.date)}
          </Text>
        )}
      </View>

      {!plan ? (
        <>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.big, { color: colors.white }]}>Log your first lift</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.sub, { color: colors.mutedHi }]}>Your split shows up here once you&apos;ve logged a few days</Text>
          <Pressable onPress={() => open()} style={[styles.first, { backgroundColor: colors.em }]}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.firstText, { color: onAccent }]}>Log a lift</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.big, { color: colors.white }]}>{DAY_NAME[plan.cat] ?? plan.cat} day</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.sub, { color: colors.mutedHi }]}>
            {plan.from ? `last ${(DAY_NAME[plan.cat] ?? plan.cat).toLowerCase()} day: ${weekday(plan.from)} · ${plan.lifts.length} ${plan.lifts.length === 1 ? 'lift' : 'lifts'}` : 'pick your lifts'}
          </Text>
          <View style={styles.rows}>
            {plan.lifts.map((l) => (
              <Pressable
                key={l.ex.id}
                onPress={() => open(l.ex.id)}
                accessibilityRole="button"
                accessibilityLabel={`Log ${l.ex.l}`}
                style={[
                  styles.row,
                  l.doneToday ? { backgroundColor: colors.emDim, borderColor: colors.emLine } : { backgroundColor: colors.cardHi, borderColor: colors.borderHi },
                ]}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.name, { color: colors.white }]} numberOfLines={1}>
                    {l.ex.l}
                  </Text>
                  {l.last && (
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.last, { color: colors.mutedHi }]} numberOfLines={1}>
                      last time: {l.last.weight > 0 ? `${show(l.last.weight)} ${unit}` : 'body'} × {l.last.reps} · {l.sets} {l.sets === 1 ? 'set' : 'sets'}
                    </Text>
                  )}
                </View>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.go, { color: l.doneToday ? colors.emHi : colors.em }]}>{l.doneToday ? '✓ Logged' : 'Log ›'}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={() => open()} hitSlop={8} style={{ alignSelf: 'flex-start', marginTop: SPACE.md }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[styles.link, { color: colors.em }]}>Pick another lift ›</Text>
          </Pressable>
        </>
      )}

      {logging && (
        <LogLiftSheet
          unitSystem={unitSystem}
          customExercises={customExercises}
          addCustomExercise={(ex) => setCustomExercises((prev) => [...prev, ex])}
          sessions={liftSessions}
          startExerciseId={logging.start}
          onClose={() => setLogging(null)}
          onSave={save}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.lg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.sm },
  mono: { fontSize: SIZE.xs, fontFamily: fonts.mono },
  big: { fontSize: SIZE.xl, fontFamily: fonts.extrabold, letterSpacing: -0.8, marginTop: SPACE.sm },
  sub: { fontSize: SIZE.xs, fontFamily: fonts.mono, marginTop: SPACE.xs },
  rows: { gap: SPACE.sm, marginTop: SPACE.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderWidth: 1, borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md },
  name: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  last: { fontSize: SIZE.xs, fontFamily: fonts.mono, marginTop: 2 },
  go: { fontSize: SIZE.sm, fontFamily: fonts.extrabold },
  link: { fontSize: SIZE.sm, fontFamily: fonts.bold },
  first: { height: 46, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center', marginTop: SPACE.lg },
  firstText: { fontSize: SIZE.md, fontFamily: fonts.black, color: '#000' },
});
