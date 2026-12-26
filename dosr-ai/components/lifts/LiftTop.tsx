// The Lifts page top (12-26): the K card from Home, and the day it opens on beside it. A tap on either opens the
// same lift logger, in place. It took over from the big K panel (D6 K1) and the Log a lift / Log cardio buttons:
// all of that is inside the card.
import React from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { fromCard } from '../home/TodayHand';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, partColors, SIZE, SPACE, TEXT_SCALE_CAP, TYPE } from '../../lib/theme';
import { useGymSetup, useLiftSessions, usePrefs } from '../../lib/AppDataContext';
import type { useGymToday } from '../gym/GymMode';
import { dayName, lastTop, liftsFor } from '../../lib/gymPlan';
import { LIFT_EXERCISES } from '../../lib/lifts';
import { roundWeight } from '../../lib/plates';
import { localDateStr } from '../../lib/dates';

const SHOWN = 5;

export function LiftTop({ card, g }: { card: React.ReactNode; g: ReturnType<typeof useGymToday> }) {
  'use no memo'; // partColors reads the live theme, which the compiler can't see: cached, it kept Dark's colour on Paper
  const { colors, accentKey } = useTheme();
  const color = partColors(accentKey).lift;
  const { gymPlan, customExercises } = useGymSetup();
  const { unitSystem } = usePrefs();
  const { liftSessions } = useLiftSessions();
  const nameOf = (id: string) => [...LIFT_EXERCISES, ...customExercises].find((e) => e.id === id)?.l ?? id;
  const planned = g.day ? liftsFor(gymPlan, g.day) : [];
  const next = g.lifts.find((id) => !g.doneIds.includes(id));
  const last = next ? lastTop(liftSessions, next, localDateStr())?.top : undefined;
  const unit = unitSystem === 'imperial' ? 'lb' : 'kg';
  const lastLine = last ? `Last ${last.weight > 0 ? `${roundWeight(unit === 'lb' ? last.weight * 2.20462 : last.weight, unit)} ${unit}` : 'body'} × ${last.reps}` : null;
  const day = g.day ? `${dayName(gymPlan, g.day)} day` : 'Lift';
  const more = g.lifts.length - SHOWN;
  return (
    <View style={{ flexDirection: 'row', gap: SPACE.lg }}>
      {card}
      <Pressable
        onPress={() => fromCard('lift', () => {})}
        feel="dim"
        accessibilityRole="button"
        accessibilityLabel={`${g.rest ? `Rest day, next ${day}` : day}: ${g.lifts.map(nameOf).join(', ')}. Open`}
        style={{ flex: 1, minWidth: 0, justifyContent: 'center', gap: SPACE.xs, paddingTop: SPACE.sm }}
      >
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={[TYPE.kicker, { color, marginBottom: SPACE.xs }]}>{g.rest ? `Rest · next ${day}` : day}</Text>
        {g.lifts.slice(0, SHOWN).map((id, i) => {
          const done = g.doneIds.includes(id);
          const p = planned.find((x) => x.exerciseId === id);
          const lead = id === next;
          return (
            <View key={`${id}${i}`}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, minHeight: 22 }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ flex: 1, fontSize: lead ? SIZE.md : SIZE.sm, fontFamily: lead ? fonts.extrabold : fonts.semibold, color: lead ? colors.ink : colors.mutedHi }}>{nameOf(id)}</Text>
                {done ? <Icon name="check" size={13} color={color} strokeWidth={3} /> : p ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.mono, color: lead ? colors.ink : colors.mutedHi }}>{p.sets}×{p.reps}</Text> : null}
              </View>
              {lead && lastLine ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>{lastLine}</Text> : null}
            </View>
          );
        })}
        {more > 0 ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.semibold, color: colors.mutedHi }}>+{more} more</Text> : null}
      </Pressable>
    </View>
  );
}
