// Tracked lifts — every lift you've logged, with its top-weight trend
// (canvas board 2, 2026-09-24). Reached from the Tracked lifts card on
// Progress › Lifts; each row opens the lift's detail.
import React, { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, partColors, RADIUS, SIZE, SPACE, TYPE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { Icon } from '../../components/Icon';
import { Backdrop } from '../../components/Backdrop';
import { Sparkline } from '../../components/lifts/Sparkline';
import { useLiftSessions, useGymSetup, usePrefs } from '../../lib/AppDataContext';
import { LIFT_EXERCISES } from '../../lib/lifts';
import { agoLabel, prsWithin, shownValue, summarise } from '../../lib/liftStats';
import { roundWeight } from '../../lib/plates';
import { noLiftPlan } from '../../lib/gymPlan';
import { GymModeCard } from '../../components/gym/GymModeCard';
import { CardioSheet } from '../../components/lifts/CardioSheet';
import { Btn } from '../../components/nutrition/kit';
import { FirstOpenAsk } from '../../components/FirstOpenAsk';

type Sort = 'recent' | 'improved' | 'az';

export default function TrackedLiftsScreen() {
  const { colors, accentKey } = useTheme();
  // Lift-domain marks (PR count, sort pick, trend line, gain) wear the K card's red, never the accent (C47 A).
  const liftC = partColors(accentKey).lift;
  const [showCardio, setShowCardio] = useState(false);
  const router = useRouter();
  const { customExercises, gymPlan } = useGymSetup();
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
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 9, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.72, textTransform: 'uppercase' }}>{label}</Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, color: accent ? liftC : colors.white, fontWeight: '800', fontFamily: fonts.mono, marginTop: SPACE.xs }}>{value}</Text>
    </View>
  );

  // A sample row drawn exactly like a tracked lift, marked EXAMPLE, so a new user sees what lands here.
  const ghostRow = (name: string, muscle: string, vals: number[], best: number, gain: number) => (
    <View key={name} accessibilityLabel={`Example: ${name}`} style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed', borderRadius: RADIUS.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.md, flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 64 }}>
      <View style={{ flex: 1, gap: SPACE.xs, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ flexShrink: 1, fontSize: SIZE.sm, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -0.2 }}>{name}</Text>
          <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderHi, borderRadius: RADIUS.sm, paddingVertical: 2, paddingHorizontal: SPACE.xs }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 8.5, color: colors.mutedHi, fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: 0.5 }}>EXAMPLE</Text>
          </View>
        </View>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500' }}>{muscle} · {vals.length} sessions · 6 weeks</Text>
      </View>
      <Sparkline values={vals} width={64} height={26} color={liftC} />
      <View style={{ alignItems: 'flex-end', minWidth: 58 }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.mono, color: colors.white, letterSpacing: -0.4 }}>
          {best}<Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.semibold }}>{unit}</Text>
        </Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.mono, color: liftC }}>+{gain}</Text>
      </View>
    </View>
  );
  const bench = isImperial ? [135, 135, 140, 145, 145, 150, 155] : [60, 60, 62.5, 65, 65, 67.5, 70];
  // A new user (nothing logged yet) gets how the page works + an example row, not 0/0/0 tiles (L1 A).
  const fresh = rows.length === 0;
  const steps: [string, string][] = [
    ...(noLiftPlan(gymPlan, false, liftSessions.length)
      ? ([['Log a lift', 'Any lift, any day. No plan needed.'], ['Or set up a split', 'Then each day comes with its lifts.']] as [string, string][])
      : ([['Pick your day', 'Your plan sits above. Tap any day to see its lifts.'], ['Start Gym Mode', 'Log each set with one tap. Kuma times your rest.']] as [string, string][])),
    ['Watch it climb', 'Every lift lands here with its best weight and its trend.'],
  ];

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
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, fontWeight: '700', fontFamily: fonts.bold, color: colors.text }}>Back</Text>
        </Pressable>

        <View style={{ alignItems: 'center', marginTop: 2 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 1.1, textTransform: 'uppercase' }}>Your lifts</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, fontWeight: '800', color: colors.white, fontFamily: fonts.extrabold, letterSpacing: -0.84, lineHeight: 31, marginTop: SPACE.xs }}>Tracked lifts</Text>
        </View>

        {/* E6: setup no longer asks lifting level or gym/home; this page asks once. */}
        <FirstOpenAsk ask="lift" />

        {/* Gym Mode: split, settings and the week (11-17). Tracked lifts below are unchanged. */}
        <GymModeCard />

        {fresh && (
          <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: RADIUS.lg, padding: SPACE.md, gap: SPACE.md }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[TYPE.kicker, { color: colors.mutedHi }]}>How this page works</Text>
            {steps.map(([t, d], i) => (
              <View key={t} style={{ flexDirection: 'row', gap: SPACE.md, alignItems: 'flex-start' }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ width: 22, fontSize: SIZE.lg, fontFamily: fonts.mono, color: liftC, lineHeight: 22 }}>{i + 1}</Text>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontFamily: fonts.extrabold, color: colors.white }}>{t}</Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.regular, color: colors.mutedHi, marginTop: 1, lineHeight: 16 }}>{d}</Text>
                </View>
              </View>
            ))}
            {ghostRow('Bench Press', 'Chest', bench, bench[bench.length - 1], bench[bench.length - 1] - bench[0])}
          </View>
        )}
        {/* Cardio stays one tap away on this page (E19): logging only, the full cardio card comes later. */}
        <Btn label="Log cardio" size="md" onPress={() => { haptic('light'); setShowCardio(true); }} left={<Icon name="plus" size={14} color={colors.white} strokeWidth={2.6} />} />

        {!fresh && <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          {tile('Lifts', rows.length)}
          {tile('Sessions', sessions)}
          {tile('PRs · 30d', prs, true)}
        </View>}

        {!fresh && <View style={{ flexDirection: 'row', gap: SPACE.xs, justifyContent: 'center' }}>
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
                style={{ minHeight: 34, paddingHorizontal: SPACE.md, borderRadius: RADIUS.sm, justifyContent: 'center', backgroundColor: sel ? `${liftC}1f` : colors.card, borderWidth: 1, borderColor: sel ? `${liftC}66` : colors.border }}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.bold, color: sel ? liftC : colors.mutedHi }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>}

        {fresh ? null : sorted.length === 0 ? (
          <View style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed', borderRadius: RADIUS.md, paddingVertical: SPACE.lg, paddingHorizontal: SPACE.lg, alignItems: 'center' }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: colors.text, fontWeight: '600', fontFamily: fonts.semibold, textAlign: 'center' }}>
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
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ flexShrink: 1, fontSize: SIZE.sm, fontWeight: '800', fontFamily: fonts.extrabold, color: colors.white, letterSpacing: -0.2 }}>
                        {e?.l ?? s.exerciseId}
                      </Text>
                      {s.stalling && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', borderRadius: 5, paddingVertical: 2, paddingLeft: 4, paddingRight: SPACE.xs }}>
                          <View style={{ flexDirection: 'row', gap: 2 }}>
                            <View style={{ width: 2, height: 6, borderRadius: 0.5, backgroundColor: '#d4d4d8' }} />
                            <View style={{ width: 2, height: 6, borderRadius: 0.5, backgroundColor: '#d4d4d8' }} />
                          </View>
                          {/* own geometry: the STALLING badge beside the lift name */}
                          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: 8.5, color: '#d4d4d8', fontWeight: '800', fontFamily: fonts.extrabold, letterSpacing: 0.5 }}>STALLING</Text>
                        </View>
                      )}
                    </View>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500' }}>
                      {e?.muscle ?? 'Custom'} · {s.points.length} {s.points.length === 1 ? 'session' : 'sessions'} · {agoLabel(s.lastDate)}
                    </Text>
                  </View>
                  <Sparkline values={s.points.map((p) => p.best)} width={64} height={26} stalling={s.stalling} color={liftC} />
                  <View style={{ alignItems: 'flex-end', minWidth: 58 }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.md, fontWeight: '800', fontFamily: fonts.mono, color: colors.white, letterSpacing: -0.4 }}>
                      {v(s.best)}
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.semibold }}>{vUnit}</Text>
                    </Text>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontWeight: '700', fontFamily: fonts.mono, color: s.stalling ? colors.mutedHi : liftC }}>
                      {s.delta >= 0 ? '+' : '−'}
                      {Math.abs(Math.round((v(s.last) - v(s.first)) * 10) / 10)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        {!fresh && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, textAlign: 'center', lineHeight: 16, marginTop: 2, fontFamily: fonts.regular }}>
          Each lift tracks the heaviest weight you moved each session. Tap a lift for the full story.
        </Text>}
      </ScrollView>
    </SafeAreaView>
    {showCardio && <CardioSheet onClose={() => setShowCardio(false)} />}
    </View>
  );
}
