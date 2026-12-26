// The Lifts page top (12-26): the K card from Home, and the lift that's up next as its own drawing, loaded with
// the weight of last time. The day's other lifts are inside the card, one tap away: this page shows, it doesn't list
// (before the first log, FirstDay lists them below).
import React from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { ArtLift } from '../parts/PartArt';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useGymSetup, useLiftSessions, usePrefs } from '../../lib/AppDataContext';
import type { useGymToday } from '../gym/GymMode';
import { lastTop, liftsFor } from '../../lib/gymPlan';
import { LIFT_EXERCISES } from '../../lib/lifts';
import { plateUnit, roundWeight } from '../../lib/plates';
import { liftDrawing } from '../../lib/progress/gainsMath';
import { localDateStr } from '../../lib/dates';

export function LiftTop({ card, g, onPick }: { card: React.ReactNode; /** The drawing was tapped: open the card on this lift. */ onPick: (id: string) => void; g: ReturnType<typeof useGymToday> }) {
  const { colors } = useTheme();
  const [w, setW] = React.useState(0);
  const { gymPlan, customExercises, machineSetups } = useGymSetup();
  const { unitSystem } = usePrefs();
  const { liftSessions } = useLiftSessions();
  const unit = plateUnit(unitSystem);
  const next = g.lifts.find((id) => !g.doneIds.includes(id)) ?? g.lifts[0];
  const ex = [...LIFT_EXERCISES, ...customExercises].find((e) => e.id === next);
  const last = next ? lastTop(liftSessions, next, localDateStr())?.top : undefined;
  const planned = g.day ? liftsFor(gymPlan, g.day).find((p) => p.exerciseId === next) : undefined;
  const reps = !!last && !(last.weight > 0);
  const v = last ? (reps ? last.reps : roundWeight(unit === 'lb' ? last.weight * 2.20462 : last.weight, unit)) : 0;
  const { art, platesAt } = liftDrawing(ex, next ?? '', next ? machineSetups[next] : undefined, unit, reps);
  // Never done: the bar with one plate a side, and what the plan asks for.
  const plates = v ? platesAt(v) : art.kind === 'bar' || art.kind === 'pile' ? [unit === 'lb' ? 45 : 20] : [];
  const line = last ? (reps ? `${last.reps} reps` : `${v} × ${last.reps}`) : planned ? `${planned.sets} × ${planned.reps}` : '';
  return (
    <View style={{ flexDirection: 'row', gap: SPACE.md, alignItems: 'center' }}>
      {card}
      <View style={{ flex: 1, minWidth: 0 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {next && w > 0 ? (
          <Pressable onPress={() => onPick(next)} feel="dim" accessibilityRole="button" accessibilityLabel={`${ex?.l ?? next}${line ? `, ${line.replace('×', 'for')}` : ''}, start with it`} style={{ alignItems: 'center', gap: SPACE.xs }}>
            <ArtLift w={Math.min(150, Math.round(w * 0.86))} art={art} v={v || (unit === 'lb' ? 40 : 20)} plates={plates} max={v * 1.6 || (unit === 'lb' ? 120 : 60)} unit={unit} />
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontSize: SIZE.lg, fontFamily: fonts.extrabold, color: colors.ink }}>{ex?.l ?? next}</Text>
            {line ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: colors.mutedHi }}>{line}</Text> : null}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
