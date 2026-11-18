// Tracked lifts — every lift you've logged, with its top-weight trend
// (canvas board 2, 2026-09-24). Reached from the Tracked lifts card on
// Progress › Lifts; each row opens the lift's detail.
import React, { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { Icon } from '../../components/Icon';
import { Sparkline } from '../../components/lifts/Sparkline';
import { useAppData } from '../../lib/AppDataContext';
import { LIFT_EXERCISES } from '../../lib/lifts';
import { agoLabel, prsWithin, shownValue, summarise } from '../../lib/liftStats';
import { GymModeCard } from '../../components/gym/GymModeCard';

type Sort = 'recent' | 'improved' | 'az';

export default function TrackedLiftsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { liftSessions, customExercises, unitSystem } = useAppData();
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
    <View style={{ flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 9, paddingVertical: 9, paddingHorizontal: 8, alignItems: 'center' }}>
      <Text style={{ fontSize: 9, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.72, textTransform: 'uppercase' }}>{label}</Text>
      <Text style={{ fontSize: 15, color: accent ? colors.em : colors.white, fontWeight: '800', fontFamily: fonts.mono, marginTop: 3 }}>{value}</Text>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 11, paddingBottom: 120 }}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={6}
          accessibilityRole="button"
          style={{ alignSelf: 'flex-start', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingVertical: 12, paddingLeft: 10, paddingRight: 14, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5 }}
        >
          <Icon name="chevL" size={14} color={colors.em} strokeWidth={2.4} />
          <Text style={{ fontSize: 13, fontWeight: '700', fontFamily: fonts.bold, color: colors.text }}>Progress</Text>
        </Pressable>

        <View style={{ alignItems: 'center', marginTop: 2 }}>
          <Text style={{ fontSize: 11, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 1.1, textTransform: 'uppercase' }}>Your lifts</Text>
          <Text style={{ fontSize: 28, fontWeight: '800', color: colors.white, fontFamily: fonts.extrabold, letterSpacing: -0.84, lineHeight: 31, marginTop: 3 }}>Tracked lifts</Text>
        </View>

        {/* Gym Mode: split, settings and the week (11-17). Tracked lifts below are unchanged. */}
        <GymModeCard />

        <View style={{ flexDirection: 'row', gap: 6 }}>
          {tile('Lifts', rows.length)}
          {tile('Sessions', sessions)}
          {tile('PRs · 30d', prs, true)}
        </View>

        <View style={{ flexDirection: 'row', gap: 5, justifyContent: 'center' }}>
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
                style={{ minHeight: 34, paddingHorizontal: 12, borderRadius: 8, justifyContent: 'center', backgroundColor: sel ? colors.emDim : colors.card, borderWidth: 1, borderColor: sel ? colors.emLine : colors.border }}
              >
                <Text style={{ fontSize: 10.5, fontWeight: '700', fontFamily: fonts.bold, color: sel ? colors.em : colors.mutedHi }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        {sorted.length === 0 ? (
          <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed', borderRadius: 12, paddingVertical: 18, paddingHorizontal: 16, alignItems: 'center' }}>
            <Text style={{ fontSize: 12, color: colors.text, fontWeight: '600', fontFamily: fonts.semibold, textAlign: 'center' }}>
              Log a lift and it shows up here with its trend.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 6 }}>
            {sorted.map((s) => {
              const e = ex(s.exerciseId);
              // Top weight, or most reps for a lift only ever done at body weight.
              const v = (x: number) => Math.round(shownValue(s, x, toDisplay) * 10) / 10;
              const vUnit = s.metric === 'reps' ? ' reps' : unit;
              return (
                <Pressable
                  key={s.exerciseId}
                  onPress={() => router.push({ pathname: '/more/lift', params: { id: s.exerciseId } })}
                  accessibilityRole="button"
                  accessibilityLabel={`${e?.l ?? s.exerciseId}, best ${v(s.best)}${vUnit === unit ? ` ${unit}` : vUnit}${s.stalling ? ', stalling' : ''}`}
                  style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64 }}
                >
                  <View style={{ flex: 1, gap: 3, minWidth: 0 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 13.5, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -0.2 }}>
                        {e?.l ?? s.exerciseId}
                      </Text>
                      {s.stalling && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', borderRadius: 5, paddingVertical: 2, paddingLeft: 4, paddingRight: 5 }}>
                          <View style={{ flexDirection: 'row', gap: 2 }}>
                            <View style={{ width: 2, height: 6, borderRadius: 0.5, backgroundColor: '#d4d4d8' }} />
                            <View style={{ width: 2, height: 6, borderRadius: 0.5, backgroundColor: '#d4d4d8' }} />
                          </View>
                          <Text style={{ fontSize: 8.5, color: '#d4d4d8', fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: 0.5 }}>STALLING</Text>
                        </View>
                      )}
                    </View>
                    <Text numberOfLines={1} style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500' }}>
                      {e?.muscle ?? 'Custom'} · {s.points.length} {s.points.length === 1 ? 'session' : 'sessions'} · {agoLabel(s.lastDate)}
                    </Text>
                  </View>
                  <Sparkline values={s.points.map((p) => p.best)} width={64} height={26} stalling={s.stalling} />
                  <View style={{ alignItems: 'flex-end', minWidth: 58 }}>
                    <Text style={{ fontSize: 15, fontWeight: '800', fontFamily: fonts.mono, color: colors.white, letterSpacing: -0.4 }}>
                      {v(s.best)}
                      <Text style={{ fontSize: 10, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.semibold }}>{vUnit}</Text>
                    </Text>
                    <Text style={{ fontSize: 10, fontWeight: '700', fontFamily: fonts.mono, color: s.stalling ? colors.mutedHi : colors.emHi }}>
                      {s.delta >= 0 ? '+' : '−'}
                      {Math.abs(Math.round((v(s.last) - v(s.first)) * 10) / 10)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        <Text style={{ fontSize: 10.5, color: colors.mutedHi, textAlign: 'center', lineHeight: 16, marginTop: 2, fontFamily: fonts.regular }}>
          Each lift tracks the heaviest weight you moved each session. Tap a lift for the full story.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
