// Tracked lifts — every lift you've logged, with its top-weight trend
// (canvas board 2, 2026-09-24). Reached from the Tracked lifts card on
// Progress › Lifts; each row opens the lift's detail.
import React, { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { Icon } from '../../components/Icon';
import { Backdrop } from '../../components/Backdrop';
import { Sparkline } from '../../components/lifts/Sparkline';
import { useLiftSessions, useGymSetup, usePrefs } from '../../lib/AppDataContext';
import { LIFT_EXERCISES } from '../../lib/lifts';
import { agoLabel, prsWithin, shownValue, summarise } from '../../lib/liftStats';
import { roundWeight } from '../../lib/plates';
import { GymModeCard } from '../../components/gym/GymModeCard';

type Sort = 'recent' | 'improved' | 'az';

export default function TrackedLiftsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { customExercises } = useGymSetup();
  const { unitSystem } = usePrefs();
  const { liftSessions } = useLiftSessions();
  const isImperial = unitSystem === 'imperial';
  const unit = isImperial ? 'lb' : 'kg';
  const toDisplay = (kg: number) => (isImperial ? kg * 2.20462 : kg);
  const [sort, setSort] = useState<Sort>('recent');

  const exercises = useMemo(() => [...LIFT_EXERCISES, ...customExercises], [customExercises]);
  const { rows, sessions, prs } = useMemo(() => {
    const summaries = summarise(liftSessions);
    return {
      rows: [...summaries.values()],
      sessions: [...summaries.values()].reduce((n, s) => n + s.points.length, 0),
      prs: prsWithin(summaries, 30),
    };
  }, [liftSessions]);
  const ex = (id: string) => exercises.find((e) => e.id === id);
  const sorted = [...rows].sort((a, b) =>
    sort === 'improved'
      ? b.delta - a.delta
      : sort === 'az'
        ? (ex(a.exerciseId)?.l ?? '').localeCompare(ex(b.exerciseId)?.l ?? '')
        : b.lastDate.localeCompare(a.lastDate),
  );

  const tile = (label: string, value: string | number, accent = false) => (
    <View style={{ flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, paddingVertical: SPACE.sm, paddingHorizontal: SPACE.sm, alignItems: 'center' }}>
      {/* own geometry: kicker inside the three-up stat tiles; 'PRS · 30D' at 11 crowds a 375pt phone */}
      <Text style={{ fontSize: 9, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.72, textTransform: 'uppercase' }}>{label}</Text>
      <Text style={{ fontSize: SIZE.md, color: accent ? colors.em : colors.white, fontWeight: '800', fontFamily: fonts.mono, marginTop: SPACE.xs }}>{value}</Text>
    </View>
  );

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: SPACE.lg, gap: SPACE.md, paddingBottom: 120 /* own geometry: scroll-end clearance */ }}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={6}
          accessibilityRole="button"
          style={{ alignSelf: 'flex-start', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingLeft: SPACE.md, paddingRight: SPACE.lg, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}
        >
          <Icon name="chevL" size={14} color={colors.em} strokeWidth={2.4} />
          <Text style={{ fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold, color: colors.text }}>Back</Text>
        </Pressable>

        <View style={{ alignItems: 'center', marginTop: 2 }}>
          <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 1.1, textTransform: 'uppercase' }}>Your lifts</Text>
          <Text style={{ fontSize: SIZE.xxl, fontWeight: '800', color: colors.white, fontFamily: fonts.extrabold, letterSpacing: -0.84, lineHeight: 31, marginTop: SPACE.xs }}>Tracked lifts</Text>
        </View>

        {/* Gym Mode: split, settings and the week (11-17). Tracked lifts below are unchanged. */}
        <GymModeCard />

        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          {tile('Lifts', rows.length)}
          {tile('Sessions', sessions)}
          {tile('PRs · 30d', prs, true)}
        </View>

        <View style={{ flexDirection: 'row', gap: SPACE.xs, justifyContent: 'center' }}>
          {(
            [
              ['recent', 'Recent'],
              ['improved', 'Most improved'],
              ['az', 'A–Z'],
            ] as [Sort, string][]
          ).map(([id, label]) => {
            const sel = sort === id;
            return (
              <Pressable
                key={id}
                onPress={() => {
                  haptic('tick');
                  setSort(id);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: sel }}
                style={{ minHeight: 34, paddingHorizontal: SPACE.md, borderRadius: RADIUS.sm, justifyContent: 'center', backgroundColor: sel ? colors.emDim : colors.card, borderWidth: 1, borderColor: sel ? colors.emLine : colors.border }}
              >
                <Text style={{ fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold, color: sel ? colors.em : colors.mutedHi }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        {sorted.length === 0 ? (
          <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed', borderRadius: RADIUS.md, paddingVertical: SPACE.lg, paddingHorizontal: SPACE.lg, alignItems: 'center' }}>
            <Text style={{ fontSize: SIZE.sm, color: colors.text, fontWeight: '600', fontFamily: fonts.semibold, textAlign: 'center' }}>
              Log a lift and it shows up here with its trend.
            </Text>
          </View>
        ) : (
          <View style={{ gap: SPACE.sm }}>
            {sorted.map((s) => {
              const e = ex(s.exerciseId);
              // Top weight, or most reps for a lift only ever done at body weight.
              const v = (x: number) => roundWeight(shownValue(s, x, toDisplay), unit);
              const vUnit = s.metric === 'reps' ? ' reps' : unit;
              return (
                <Pressable
                  key={s.exerciseId}
                  onPress={() => router.push({ pathname: '/more/lift', params: { id: s.exerciseId } })}
                  accessibilityRole="button"
                  accessibilityLabel={`${e?.l ?? s.exerciseId}, best ${v(s.best)}${vUnit === unit ? ` ${unit}` : vUnit}${s.stalling ? ', stalling' : ''}`}
                  style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 64 }}
                >
                  <View style={{ flex: 1, gap: SPACE.xs, minWidth: 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                      <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: SIZE.sm, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -0.2 }}>
                        {e?.l ?? s.exerciseId}
                      </Text>
                      {s.stalling && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', borderRadius: 5, paddingVertical: 2, paddingLeft: 4, paddingRight: SPACE.xs }}>
                          <View style={{ flexDirection: 'row', gap: 2 }}>
                            <View style={{ width: 2, height: 6, borderRadius: 0.5, backgroundColor: '#d4d4d8' }} />
                            <View style={{ width: 2, height: 6, borderRadius: 0.5, backgroundColor: '#d4d4d8' }} />
                          </View>
                          {/* own geometry: the STALLING badge beside the lift name */}
                          <Text style={{ fontSize: 8.5, color: '#d4d4d8', fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: 0.5 }}>STALLING</Text>
                        </View>
                      )}
                    </View>
                    <Text numberOfLines={1} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500' }}>
                      {e?.muscle ?? 'Custom'} · {s.points.length} {s.points.length === 1 ? 'session' : 'sessions'} · {agoLabel(s.lastDate)}
                    </Text>
                  </View>
                  <Sparkline values={s.points.map((p) => p.best)} width={64} height={26} stalling={s.stalling} />
                  <View style={{ alignItems: 'flex-end', minWidth: 58 }}>
                    <Text style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.mono, color: colors.white, letterSpacing: -0.4 }}>
                      {v(s.best)}
                      <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.semibold }}>{vUnit}</Text>
                    </Text>
                    <Text style={{ fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.mono, color: s.stalling ? colors.mutedHi : colors.emHi }}>
                      {s.delta >= 0 ? '+' : '−'}
                      {Math.abs(Math.round((v(s.last) - v(s.first)) * 10) / 10)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        <Text style={{ fontSize: SIZE.xs, color: colors.mutedHi, textAlign: 'center', lineHeight: 16, marginTop: 2, fontFamily: fonts.regular }}>
          Each lift tracks the heaviest weight you moved each session. Tap a lift for the full story.
        </Text>
      </ScrollView>
    </SafeAreaView>
    </View>
  );
}
