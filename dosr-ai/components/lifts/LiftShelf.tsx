// Below the K card on Lifts (12-26, "I don't want a user to read a lot"): the last 12 weeks as one wide picture,
// and your lifts as their own drawings with the best weight on each. Totals, trends and records live one tap in.
import React, { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { ArtLift, artGround } from '../parts/PartArt';
import { useTheme } from '../../lib/ThemeContext';
import { DARK_PALETTE, fonts, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, onPartInk } from '../../lib/theme';
import { useGymSetup, useLiftSessions, usePrefs } from '../../lib/AppDataContext';
import { latestPr, summarise, trainingGrid, weekStreak } from '../../lib/liftStats';
import { liftGains } from '../../lib/progress/gainsMath';
import { plateUnit } from '../../lib/plates';
import { localDateStr } from '../../lib/dates';

const WEEKS = 12;
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** A column per week, a row per day; brighter = more moved. */
export function TrainingWall() {
  'use no memo'; // partColors reads the live theme, which the compiler can't see: cached, it kept Dark's colour on Paper
  const { colors, accentKey } = useTheme();
  const red = partColors(accentKey).lift;
  const { liftSessions } = useLiftSessions();
  const { grid, streak } = useMemo(() => ({ grid: trainingGrid(liftSessions, WEEKS), streak: weekStreak(liftSessions) }), [liftSessions]);
  const shade = (l: number) => (l <= 0 ? colors.cardHi : l === 1 ? `${red}66` : l === 2 ? `${red}b3` : red);
  return (
    <View style={{ gap: SPACE.md }}>
      {streak > 1 ? <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.extrabold, color: colors.ink }}>{streak} weeks in a row</Text> : null}
      <View accessible accessibilityLabel={`Last 12 weeks: ${grid.flat().filter((c) => c.level > 0).length} days trained`} style={{ flexDirection: 'row', gap: SPACE.xs }}>
        <View style={{ width: 12, gap: SPACE.xs }}>
          {DAYS.map((d, i) => <View key={i} style={{ flex: 1, justifyContent: 'center' }}><Text maxFontSizeMultiplier={1} style={{ fontSize: 10 /* own geometry: beside the squares */, fontFamily: fonts.semibold, color: colors.mutedHi }}>{d}</Text></View>)}
        </View>
        {grid.map((col, w) => (
          <View key={w} style={{ flex: 1, gap: SPACE.xs }}>
            {col.map((c) => <View key={c.date} style={{ aspectRatio: 1, borderRadius: 6, backgroundColor: c.level < 0 ? 'transparent' : shade(c.level), borderWidth: c.today ? 2 : 0, borderColor: colors.ink }} />)}
          </View>
        ))}
      </View>
    </View>
  );
}

/** The lifts trained most, drawn; the newest record wears a tag. */
export function LiftShelf({ onOpen, onAll }: { onOpen: (id: string) => void; onAll: () => void }) {
  'use no memo';
  const { colors, accentKey } = useTheme();
  const red = partColors(accentKey).lift;
  const gym = useGymSetup();
  const { unitSystem } = usePrefs();
  const { liftSessions } = useLiftSessions();
  const unit = plateUnit(unitSystem);
  const [w, setW] = useState(0);
  const { lifts, pr } = useMemo(() => {
    const best = latestPr(summarise(liftSessions))?.exerciseId;
    return { lifts: liftGains(liftSessions, gym, unit, localDateStr(), best), pr: best };
  }, [liftSessions, gym, unit]);
  if (!lifts.length) return null;
  const tile = Math.floor((w - 2 * SPACE.sm) / (lifts.length > 2 ? 2.6 : 2));
  const sorted = [...lifts].sort((a, b) => Number(b.id === pr) - Number(a.id === pr));
  return (
    <View style={{ gap: SPACE.sm }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Pressable onPress={onAll} feel="dim" accessibilityRole="button" accessibilityLabel="Your lifts, see all" style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, fontFamily: fonts.extrabold, color: colors.ink }}>Your lifts</Text>
        <Icon name="chevR" size={16} color={colors.mutedHi} />
      </Pressable>
      {w > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -SPACE.lg }} contentContainerStyle={{ gap: SPACE.sm, paddingHorizontal: SPACE.lg }}>
          {sorted.map((l) => {
            const r = l.now ?? l.then;
            return (
              <Pressable key={l.id} onPress={() => onOpen(l.id)} feel="dim" accessibilityRole="button" accessibilityLabel={`${l.name}, ${r.v} ${l.unit}${l.id === pr ? ', new best' : ''}`}
                style={{ width: tile, borderRadius: RADIUS.lg, backgroundColor: artGround('lift'), padding: SPACE.md, alignItems: 'center', gap: SPACE.xs }}>
                <ArtLift w={Math.round(tile * 0.62)} art={l.art} v={r.v} plates={r.plates} max={l.max} unit={unit} />
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xl, fontFamily: fonts.extrabold, color: DARK_PALETTE.ink, marginTop: SPACE.xs }}>{r.v}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: DARK_PALETTE.text }}>{l.name}</Text>
                {l.id === pr ? <View style={{ position: 'absolute', top: SPACE.sm, left: SPACE.sm, backgroundColor: red, borderRadius: RADIUS.sm, paddingHorizontal: SPACE.sm, paddingVertical: 2 }}><Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.extrabold, color: onPartInk(red) }}>New best</Text></View> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}
