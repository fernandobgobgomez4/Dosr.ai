// The top of Progress › Lifts (canvas board 1): the "This week" hero — weight
// moved, the 12-week training calendar, the weekly streak and the latest PR —
// and the Tracked lifts card that previews your three most recent lifts and
// opens the full list. Everything comes from the logged sessions.
import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from '../Pressable';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../../lib/ThemeContext';
import { heroGlow } from '../../lib/depth';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, TYPE } from '../../lib/theme';
import { Icon } from '../Icon';
import { Sparkline } from './Sparkline';
import { roundWeight } from '../../lib/plates';
import type { LiftExercise, LiftSession } from '../../lib/lifts';
import {
  agoLabel,
  latestPr,
  prsWithin,
  shownValue,
  summarise,
  thisWeek,
  trainingGrid,
  weekStreak,
} from '../../lib/liftStats';

const num = (n: number) => Math.round(n).toLocaleString('en-US');
// Lift weights keep their half plates: 202.5, not 203.
const fmt1 = (n: number, unit: string) => String(roundWeight(n, unit));

export function ThisWeekHero({
  sessions,
  exercises,
  toDisplay,
  unit,
  onOpenLift,
}: {
  sessions: LiftSession[];
  exercises: LiftExercise[];
  toDisplay: (kg: number) => number;
  unit: string;
  onOpenLift: (exerciseId: string) => void;
}) {
  const { colors } = useTheme();
  const { week, streak, grid, pr } = useMemo(() => {
    const summaries = summarise(sessions);
    return { week: thisWeek(sessions), streak: weekStreak(sessions), grid: trainingGrid(sessions, 12), pr: latestPr(summaries, 14) };
  }, [sessions]);
  const prEx = pr ? exercises.find((e) => e.id === pr.exerciseId) : undefined;
  // A body-weight-only lift's PR is reps, not weight.
  const prReps = pr?.metric === 'reps';
  const prVal = (v: number) => (prReps ? num(v) : fmt1(toDisplay(v), unit));
  const shade = (level: number) =>
    level < 0 ? 'transparent' : level === 0 ? colors.border : level === 1 ? `${colors.em}52` : level === 2 ? `${colors.em}9e` : colors.em;
  const kicker = { ...TYPE.kicker, color: colors.mutedHi };

  return (
    <View style={{ backgroundColor: colors.cardHi, borderWidth: 1, borderColor: colors.emLine, ...heroGlow(colors.em), borderRadius: RADIUS.lg, padding: SPACE.lg, gap: SPACE.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: SPACE.md }}>
        <View style={{ flexShrink: 1 }}>
          <Text style={kicker}>This week</Text>
          {/* D10: at 375 pt the 12-week grid leaves ~147 pt here, so "lb moved" wraps under a big total instead of
              running into the grid; the total itself stays one line and shrinks if it still can't fit. */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: SPACE.xs, marginTop: SPACE.sm }}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 34 /* own geometry: shares the row with the fixed 12-week grid */, lineHeight: 38, color: colors.ink, fontWeight: '800', fontFamily: fonts.mono, letterSpacing: -1.2 }}>
              {num(toDisplay(week.volume))}
            </Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>{unit} moved</Text>
          </View>
          <Text style={{ fontSize: SIZE.xs, color: colors.text, marginTop: SPACE.xs, fontFamily: fonts.regular }}>
            {week.days === 0
              ? 'Nothing logged yet this week'
              : `${week.lifts} ${week.lifts === 1 ? 'lift' : 'lifts'} across ${week.days} ${week.days === 1 ? 'day' : 'days'}`}
          </Text>
          {streak > 0 && (
            <View
              style={{
                alignSelf: 'flex-start',
                flexDirection: 'row',
                alignItems: 'center',
                gap: SPACE.xs,
                marginTop: SPACE.md,
                backgroundColor: colors.emDim,
                borderWidth: 1,
                borderColor: colors.emLine,
                borderRadius: RADIUS.pill,
                paddingVertical: SPACE.xs,
                paddingLeft: SPACE.sm,
                paddingRight: SPACE.sm,
              }}
            >
              <Svg width={12} height={12} viewBox="0 0 24 24">
                <Path d="M12 2c1 3.5 5 6 5 11a5 5 0 0 1-10 0c0-2 .8-3.6 2-5 .3 1.8 1.2 3 2.5 3.2C10.8 8.4 11 5 12 2z" fill={colors.em} />
              </Svg>
              <Text style={{ fontSize: SIZE.xs, color: colors.emHi, fontWeight: '700', fontFamily: fonts.mono }}>
                {streak}-week streak
              </Text>
            </View>
          )}
        </View>
        {/* Training calendar: a column per week, Mon-Sun; brighter = moved more */}
        <View style={{ alignItems: 'flex-end', gap: SPACE.xs }}>
          <View
            accessible
            accessibilityLabel={`Training days, last 12 weeks: ${grid.flat().filter((c) => c.level > 0).length} days trained`}
            style={{ flexDirection: 'row', gap: SPACE.xs }}
          >
            {grid.map((col, w) => (
              <View key={w} style={{ gap: SPACE.xs }}>
                {col.map((c) => (
                  <View
                    key={c.date}
                    style={{
                      width: 9,
                      height: 9,
                      borderRadius: 2.5,
                      backgroundColor: shade(c.level),
                      borderWidth: c.today ? 1.5 : c.level < 0 ? 1 : 0,
                      borderColor: c.today ? colors.white : colors.border,
                    }}
                  />
                ))}
              </View>
            ))}
          </View>
          <Text style={{ fontSize: 9 /* own geometry: caption under the fixed 12-week grid */, color: colors.muted, fontFamily: fonts.mono, fontWeight: '600' }}>12 wks · today ▪</Text>
        </View>
      </View>

      {pr && (
        <Pressable
          onPress={() => onOpenLift(pr.exerciseId)}
          accessibilityRole="button"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.md,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.emLine,
            borderRadius: RADIUS.md,
            paddingVertical: SPACE.md,
            paddingHorizontal: SPACE.md,
            minHeight: 52,
          }}
        >
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: RADIUS.md,
              backgroundColor: colors.emDim,
              borderWidth: 1,
              borderColor: colors.emLine,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
              <Path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z" stroke={colors.em} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              <Path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" stroke={colors.em} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: SIZE.xs, color: colors.emHi, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: 0.8, textTransform: 'uppercase' }}>
              New PR · {agoLabel(pr.point.session.date)}
            </Text>
            <Text style={{ fontSize: SIZE.sm, color: colors.white, fontWeight: '800', fontFamily: fonts.extrabold, marginTop: 1 }}>
              {prEx?.l ?? pr.exerciseId}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontSize: SIZE.lg, color: colors.white, fontWeight: '800', fontFamily: fonts.mono, letterSpacing: -0.4 }}>
              {prVal(pr.point.best)}
              <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular }}>{prReps ? ' reps' : unit}</Text>
            </Text>
            {/* A reps PR at the same weight has no weight gain to show */}
            {pr.point.prev != null && pr.point.best > pr.point.prev && (
              <Text style={{ fontSize: SIZE.xs, color: colors.emHi, fontWeight: '700', fontFamily: fonts.mono }}>
                +{prVal(pr.point.best - pr.point.prev)} vs last
              </Text>
            )}
          </View>
        </Pressable>
      )}
    </View>
  );
}

export function TrackedPreviewCard({
  sessions,
  exercises,
  toDisplay,
  unit,
  onOpenList,
}: {
  sessions: LiftSession[];
  exercises: LiftExercise[];
  toDisplay: (kg: number) => number;
  unit: string;
  onOpenList: () => void;
}) {
  const { colors } = useTheme();
  const { list, prs } = useMemo(() => {
    const summaries = summarise(sessions);
    const all = [...summaries.values()].sort((a, b) => b.lastDate.localeCompare(a.lastDate));
    return { list: all, prs: prsWithin(summaries, 30) };
  }, [sessions]);
  const name = (id: string) => exercises.find((e) => e.id === id)?.l ?? id;
  const n = list.length;

  return (
    <Pressable
      onPress={onOpenList}
      accessibilityRole="button"
      accessibilityLabel={`Tracked lifts, ${n} lifts`}
      style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, paddingTop: SPACE.md, paddingHorizontal: SPACE.lg, paddingBottom: SPACE.md, gap: SPACE.xs }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md, minHeight: 32 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: RADIUS.sm,
              backgroundColor: colors.emDim,
              borderWidth: 1,
              borderColor: colors.emLine,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="trend" size={15} color={colors.em} strokeWidth={2} />
          </View>
          <View>
            <Text style={{ fontSize: SIZE.sm, color: colors.white, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.125 }}>Tracked lifts</Text>
            <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500', marginTop: 1 }}>
              {n === 0 ? 'Log a lift and it shows up here' : `${n} ${n === 1 ? 'lift' : 'lifts'} · ${prs} ${prs === 1 ? 'PR' : 'PRs'} this month`}
            </Text>
          </View>
        </View>
        <Icon name="chevR" size={13} color={colors.mutedHi} />
      </View>
      {list.slice(0, 3).map((s) => (
        <View key={s.exerciseId} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, paddingVertical: SPACE.sm, borderTopWidth: 1, borderTopColor: colors.border }}>
          <Text numberOfLines={1} style={{ flex: 1, fontSize: SIZE.sm, color: colors.text, fontWeight: '700', fontFamily: fonts.bold }}>
            {name(s.exerciseId)}
          </Text>
          <Sparkline values={s.points.map((p) => p.best)} width={54} height={18} stalling={s.stalling} />
          <Text style={{ width: 50, textAlign: 'right', fontSize: 12.5 /* own geometry: fixed 50 wide cell */, color: colors.white, fontWeight: '800', fontFamily: fonts.mono }}>
            {fmt1(shownValue(s, s.best, toDisplay), unit)}
          </Text>
          <Text style={{ width: 38, textAlign: 'right', fontSize: 10 /* own geometry: fixed 38 wide cell */, color: s.stalling ? colors.mutedHi : colors.emHi, fontWeight: '700', fontFamily: fonts.mono }}>
            {s.delta >= 0 ? '+' : '−'}
            {fmt1(Math.abs(shownValue(s, s.delta, toDisplay)), unit)}
          </Text>
        </View>
      ))}
      {n > 0 && (
        <Text style={{ fontSize: SIZE.xs, color: colors.emHi, fontWeight: '700', fontFamily: fonts.bold, textAlign: 'center', paddingTop: SPACE.sm, borderTopWidth: 1, borderTopColor: colors.border }}>
          See all {n} {n === 1 ? 'lift' : 'lifts'}
        </Text>
      )}
    </Pressable>
  );
}
