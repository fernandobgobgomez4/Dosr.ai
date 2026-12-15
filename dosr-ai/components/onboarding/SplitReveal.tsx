// D29 (12-10, his pick A from the L1 lab): "Your split", its own beat after Your lifting in onboarding.
// The pick is the headline (name, the week strip filled in, one reason built from the answers, the
// answers as quiet tags), with the other good fit one tap away. People who know their split pick it
// themselves (SplitChooser); DOSR recommends only for those who don't.
import React from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Pip, handColors } from '../home/TodayHand';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { DAY_SHORT } from '../../lib/gymPlan';
import { GOAL_NAME, LEVEL_NAME, SPLIT_NAME, strip, type Goal, type SplitRec } from '../../lib/splitRec';

const L = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export type Inputs = { days: number[]; level: number | undefined; goal: Goal | null; at: 'gym' | 'home' | 'both' | null };
const times = (x: number) => (x === Math.floor(x) ? `${x}×` : `${x.toFixed(1)}×`);

/** D4's seven columns. No `labels` = the days screen: a picked day says Lift, never which session. */
export function DayStrip({ days, onDay, labels, height = 132 }: { days: number[]; onDay?: (i: number) => void; labels?: string[]; height?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 6 /* own geometry: 7 columns across */ }}>
      {L.map((d, i) => {
        const on = days.includes(i);
        const word = on ? (labels ? DAY_SHORT[labels[i]] ?? 'Lift' : 'Lift') : 'Rest';
        const body = (
          <>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: on ? colors.white : colors.mutedHi }}>{d}</Text>
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ width: 96, textAlign: 'center', transform: [{ rotate: '-90deg' }], fontSize: SIZE.sm, fontFamily: on ? fonts.extrabold : fonts.medium, letterSpacing: 0.4, color: on ? colors.em : colors.muted }}>
                {word}
              </Text>
            </View>
            <View style={{ alignSelf: 'stretch', height: 4, backgroundColor: on ? colors.em : 'transparent' }} />
          </>
        );
        const st = { flex: 1, height, borderRadius: RADIUS.md, borderWidth: 1, borderColor: on ? colors.emLine : colors.border, backgroundColor: on ? colors.cardHi : colors.card, alignItems: 'center' as const, paddingTop: SPACE.sm, overflow: 'hidden' as const };
        return onDay ? (
          <Pressable key={i} onPress={() => onDay(i)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={NAMES[i]} style={st}>{body}</Pressable>
        ) : (
          <View key={i} style={st}>{body}</View>
        );
      })}
    </View>
  );
}

/** What the pick was built from, as quiet tiles: the four answers, in the order they were asked. */
function Built({ inp }: { inp: Inputs }) {
  const { colors } = useTheme();
  const bits = [
    inp.goal ? GOAL_NAME[inp.goal] : null,
    inp.level != null ? LEVEL_NAME[inp.level] : null,
    `${inp.days.length} days`,
    inp.at === 'home' ? 'Home' : inp.at === 'both' ? 'Gym + home' : 'Gym',
  ].filter(Boolean) as string[];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs }}>
      {bits.map((b) => (
        <View key={b} style={{ paddingVertical: SPACE.xs, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>{b}</Text>
        </View>
      ))}
    </View>
  );
}

/** The reveal. `showing` = which of the two is on the card. */
export function SplitReveal({ rec, inp, showing, onSwap }: { rec: SplitRec; inp: Inputs; showing: 'pick' | 'alt'; onSwap: () => void }) {
  const { colors, accentKey } = useTheme();
  const K = handColors(accentKey).lift;
  const on = showing === 'alt' && rec.alt ? rec.alt : rec.pick;
  const other = showing === 'alt' ? rec.pick : rec.alt;
  const ours = showing === 'pick';
  return (
    <View style={{ gap: SPACE.md }}>
      <View style={{ borderRadius: RADIUS.lg, borderWidth: 1, borderColor: ours ? colors.emLine : colors.borderHi, backgroundColor: colors.card, padding: SPACE.lg, gap: SPACE.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: ours ? colors.em : colors.mutedHi }}>{ours ? 'DOSR pick' : 'Your pick'}</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: colors.mutedHi }}>{`${on.days.length} days · each muscle ${times(on.perMuscle)}`}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
          <Pip k="lift" size={22} filled color={K} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -0.8 }} numberOfLines={1} adjustsFontSizeToFit>{SPLIT_NAME(on.key)}</Text>
        </View>
        <DayStrip days={on.days} labels={strip(on.key, on.days)} height={92} />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.body, color: colors.text }}>{on.why}</Text>
        <Built inp={inp} />
      </View>
      {other && (
        <Pressable onPress={onSwap} accessibilityRole="button" accessibilityLabel={`Use ${SPLIT_NAME(other.key)} instead`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 56, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
          <View style={{ flex: 1 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.kicker, color: colors.mutedHi }}>{ours ? 'Also fits' : 'Back to DOSR pick'}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowTitle, color: colors.white, marginTop: 2 }}>{SPLIT_NAME(other.key)}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ ...TYPE.rowSub, color: colors.mutedHi, marginTop: 2 }}>{ours ? `${rec.altNote} · ${times(other.perMuscle)} a week` : `${times(other.perMuscle)} a week · ${other.days.length} days`}</Text>
          </View>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: colors.em }}>{ours ? 'Use' : 'Switch back'}</Text>
        </Pressable>
      )}
    </View>
  );
}

