// The Lifts page top: the K card opened up (D6 lab K1, his pick 12-09), the way DayTop opens
// the Q card on Food and WaterJack the J. Same drawing: rounded card in the lift colour, the
// inner frame inset 7, rank over its pip in the corner and turned in the far corner, a mono
// hero (today's lifts done over planned, the Home card's own number), the K's dumbbell pips,
// a hairline, then today's lifts with the next one leading big. No fill bars, no glow.
import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { Pip } from '../home/TodayHand';
import { A, BOLD, useKit } from '../nutrition/kit';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, partColors, RADIUS, SIZE, SPACE, TYPE } from '../../lib/theme';
import { useLiftSessions, useGymSetup, usePrefs } from '../../lib/AppDataContext';
import { useGymToday } from '../gym/GymMode';
import { dayName, lastTop, liftsFor, noLiftPlan, type DayKey } from '../../lib/gymPlan';
import { LIFT_EXERCISES } from '../../lib/lifts';
import { roundWeight } from '../../lib/plates';
import { localDateStr } from '../../lib/dates';
import { Pressable } from '../Pressable';

function Corner({ color, turned }: { color: string; turned?: boolean }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', alignItems: 'center', ...(turned ? { right: SPACE.lg, bottom: SPACE.lg, transform: [{ rotate: '180deg' }] } : { left: SPACE.lg, top: SPACE.lg }) }}>
      <Text style={{ fontSize: SIZE.xxl, lineHeight: 30, fontFamily: fonts.extrabold, color }}>K</Text>
      <Pip k="lift" size={14} filled color={color} />
    </View>
  );
}

/** Renders nothing without a plan (no day to open up); the page below still has everything.
 *  onLift (E13): a lift not yet done is a button, starting Gym Mode on it (the page decides how). */
export function KingTop({ onLift }: { onLift?: (exerciseId: string, day: DayKey | null) => void }) {
  const kit = useKit();
  const { accentKey } = useTheme();
  const lift = partColors(accentKey).lift;
  const g = useGymToday();
  const { gymPlan, customExercises } = useGymSetup();
  const { unitSystem } = usePrefs();
  const { liftSessions } = useLiftSessions();
  const imp = unitSystem === 'imperial';
  const u = imp ? 'lb' : 'kg';
  const exs = useMemo(() => [...LIFT_EXERCISES, ...customExercises], [customExercises]);
  // Today's lifts as Home's K card counts them (useGymToday: a live or ended workout's own list,
  // swaps and adds included), with sets x reps from the plan, else 3x10.
  const planned = g.day ? liftsFor(gymPlan, g.day) : [];
  const plan = g.lifts.map((id) => {
    const p = planned.find((x) => x.exerciseId === id);
    return { exerciseId: id, sets: p?.sets ?? 3, reps: p?.reps ?? 10 };
  });
  if (!plan.length || noLiftPlan(gymPlan, g.live, liftSessions.length)) return null;

  const nameOf = (id: string) => exs.find((e) => e.id === id)?.l ?? id;
  const sets = g.live ? g.totalSets : plan.reduce((n, p) => n + p.sets, 0); // live: Gym Mode's own count (swaps, added sets)
  const done = g.doneIds.length;
  const dn = g.day ? dayName(gymPlan, g.day) : 'Lift';
  const next = plan.find((p) => !g.doneIds.includes(p.exerciseId));
  const lastOf = (id: string) => {
    // Last time = before today, with the app's one top-set rule.
    const l = lastTop(liftSessions, id, localDateStr());
    if (!l) return null;
    return `${roundWeight(imp ? l.top.weight * 2.20462 : l.top.weight, u)}×${l.top.reps}`;
  };

  return (
    <View
      style={{ borderRadius: RADIUS.lg, borderWidth: 1.5, borderColor: lift, backgroundColor: kit.card, paddingVertical: SPACE.xl, paddingHorizontal: 44 /* own geometry: clears the corner indices */ }}
    >
      <View pointerEvents="none" style={{ position: 'absolute', left: 7, top: 7, right: 7, bottom: 7, borderWidth: 1, borderColor: `${lift}4d`, borderRadius: RADIUS.md }} />
      <Corner color={lift} />
      <Corner color={lift} turned />

      {/* The summary reads as one item; the lift rows below are their own buttons (E13). */}
      <View accessible accessibilityLabel={`${g.rest ? `Rest day, next ${dn}` : `${dn} day`}: ${done} of ${plan.length} lifts done, ${sets} sets.${next ? ` Next: ${nameOf(next.exerciseId)}, ${next.sets} by ${next.reps}.` : ''}`}>
      <View style={{ alignItems: 'center', gap: SPACE.xs }}>
        <Text style={{ ...TYPE.kicker, color: lift }} numberOfLines={1}>{g.rest ? `Rest day · next ${dn}` : `${dn} day`}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.mono, fontSize: 56, lineHeight: 64, color: kit.white, letterSpacing: -2 }}>
          {done}
          <Text style={{ fontSize: SIZE.xl, letterSpacing: 0, color: A.muted }}>/{plan.length}</Text>
        </Text>
        <Text style={{ ...TYPE.kicker, fontSize: SIZE.sm, letterSpacing: 1.6, color: lift }} numberOfLines={1}>
          {g.rest ? `Lift · ${sets} sets next time` : `Lift · ${sets} sets today`}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: SPACE.sm, marginTop: SPACE.md }}>
        {plan.map((p) => <Pip key={p.exerciseId} k="lift" size={20} filled={g.doneIds.includes(p.exerciseId)} color={lift} />)}
      </View>
      </View>

      <View style={{ height: 1, backgroundColor: `${lift}40`, marginVertical: SPACE.lg }} />

      <View>
        {plan.map((p) => {
          const big = p.exerciseId === next?.exerciseId;
          const isDone = g.doneIds.includes(p.exerciseId);
          const last = lastOf(p.exerciseId);
          // Live: Gym Mode jumps to any lift of it. Otherwise only a lift of this day's plan (an ended workout's
          // swap or add has no plan row to start from).
          const tap = !!onLift && !isDone && (g.live || planned.some((x) => x.exerciseId === p.exerciseId));
          return (
            <Pressable
              key={p.exerciseId}
              disabled={!tap}
              onPress={tap ? () => onLift!(p.exerciseId, g.day ?? null) : undefined}
              feel="dim"
              accessibilityRole={tap ? 'button' : undefined}
              accessibilityLabel={`${nameOf(p.exerciseId)}, ${p.sets} by ${p.reps}${last ? `, last ${last}` : ', new'}${isDone ? ', done' : tap ? '. Start Gym Mode here' : ''}`}
              style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm, paddingVertical: SPACE.sm, opacity: isDone ? 0.45 : 1 }}
            >
              <Text style={{ fontFamily: fonts.mono, fontSize: big ? 30 : SIZE.lg, color: lift, letterSpacing: big ? -1 : -0.5, minWidth: big ? 64 : 44 }}>
                {p.sets}×{p.reps}
              </Text>
              <Text style={{ flex: 1, fontSize: big ? SIZE.lg : SIZE.md, ...BOLD, color: big ? kit.white : A.muted }} numberOfLines={1}>{nameOf(p.exerciseId)}</Text>
              <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.sm, color: A.muted }}>{last ?? 'new'}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
