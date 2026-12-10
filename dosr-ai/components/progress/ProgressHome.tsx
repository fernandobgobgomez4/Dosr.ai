// Progress tab v2 landing (lab J2uxcDu3iNVnoMh6omFrrD): the shutter, this week's
// focus, the weekly check-in, six metric cards, four signals, and doors to the
// stack timeline, photos and share card. Everything reads from useProgress().
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { useRouter, type Href } from 'expo-router';
import { Pressable } from '../Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useAppData } from '../../lib/AppDataContext';
import { useProgress } from '../../lib/progress/useProgress';
import { BLADE_ORDER, statusWord, type BladeId, type BladeResult } from '../../lib/progress/score';
import { FOCUS_TIP, RATE_ZONE, SIGNAL_INFO, type SignalId } from '../../lib/progress/copy';
import { BladeGlyph, BLADE_NAME, Shutter, bladeColor } from './Shutter';
import { CheckInSheet, ExplainSheet, SignalSheet } from './Sheets';

const LB = 2.20462;

export function ProgressHome() {
  const { colors } = useTheme();
  const router = useRouter();
  const { unitSystem } = useAppData();
  const P = useProgress();
  const { width } = useWindowDimensions();
  // Until check-ins load, hold the shutter's space empty: no flash of "0/6 CLOSED" and
  // Getting started on a cold start or an account switch (C6 #27).
  const ready = P.hydrated;
  const [sheet, setSheet] = useState<null | 'checkin' | 'explain' | { signal: SignalId; value: string | null }>(null);
  const imp = unitSystem === 'imperial';
  const blades = P.now.blades;
  const focus = P.now.focus;
  const focusBlade = focus ? blades.find((b) => b.id === focus)! : null;
  const openBlade = (id: BladeId) => { haptic('light'); router.push(`/more/blade?id=${id}` as Href); };
  const lastCheck = P.checkins[P.checkins.length - 1];

  // Signals: value text + gauge position (0–1) + zone (0–1 span), or locked.
  const sg = P.signals;
  const g = P.goal;
  const rateV = sg.rate == null ? null : g === 'fat' ? -sg.rate : sg.rate;
  const rateRange: [number, number] = g === 'fat' ? [-0.5, 1.5] : g === 'muscle' ? [-0.5, 1] : [-1, 1];
  const proteinV = sg.proteinPerKg == null ? null : imp ? sg.proteinPerKg / LB : sg.proteinPerKg;
  const rateZone: [number, number] = g === 'fat' ? [0.5, 1] : g === 'muscle' ? [0.25, 0.5] : [-0.15, 0.15];
  const signals: { id: SignalId; value: string | null; sub: string; v: number | null; range: [number, number]; zone: [number, number] }[] = [
    { id: 'rate', value: rateV == null ? null : `${Math.abs(sg.rate!).toFixed(2)}%`, sub: sg.rate == null ? 'per week' : `${sg.rate < 0 ? 'down' : 'up'} per week`, v: rateV, range: rateRange, zone: rateZone },
    { id: 'whtr', value: sg.whtr == null ? null : sg.whtr.toFixed(2), sub: 'waist ÷ height', v: sg.whtr, range: [0.35, 0.65], zone: [0.35, 0.5] },
    // g per lb for imperial, g per kg for metric; same zone (0.7–1.0 g/lb = 1.6–2.2 g/kg).
    { id: 'protein', value: proteinV == null ? null : `${proteinV.toFixed(imp ? 2 : 1)} g`, sub: `per ${imp ? 'lb' : 'kg'} ${sg.proteinRef === 'goal' ? 'goal' : sg.proteinRef === 'healthy' ? 'reference' : 'body'} weight`, v: proteinV, range: imp ? [0.3, 1.3] : [0.7, 2.9], zone: imp ? [0.7, 1.0] : [1.6, 2.2] },
    {
      id: 'muscle',
      value: sg.muscle == null ? null : `${sg.muscle.liftKg >= 0 ? '+' : '−'}${Math.abs(imp ? sg.muscle.liftKg * LB : sg.muscle.liftKg).toFixed(0)} ${imp ? 'lb' : 'kg'}`,
      sub: sg.muscle == null ? 'lift vs weight' : `lift · body ${sg.muscle.weightKg >= 0 ? '+' : '−'}${Math.abs(imp ? sg.muscle.weightKg * LB : sg.muscle.weightKg).toFixed(1)}`,
      v: sg.muscle?.liftKg ?? null, range: [-10, 10], zone: [0, 10],
    },
  ];

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: SPACE.lg, paddingTop: SPACE.md, paddingBottom: 172 /* own geometry: clears the tab bar */, gap: SPACE.md }} showsVerticalScrollIndicator={false}>
        <View style={st.head}>
          <View>
            <Text style={[st.kicker, { color: colors.mutedHi }]}>LAST 4 WEEKS</Text>
            <Text style={[st.title, { color: colors.white }]}>Progress</Text>
          </View>
          <Pressable onPress={() => setSheet('explain')} hitSlop={8} style={[st.pill, { borderColor: colors.border, backgroundColor: colors.card }]} accessibilityRole="button" accessibilityLabel="How your score works">
            <Text style={{ color: colors.mutedHi, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>How it works</Text>
          </Pressable>
        </View>

        {ready ? (
          <Shutter blades={blades} change={P.blades} focus={focus} overall={P.now.overall} open={P.now.open} onPress={openBlade} />
        ) : (
          <View style={{ height: (Math.min(width - 32, 420) * 330) / 440 }} />
        )}
        {ready && P.overall != null && P.overall !== 0 && (
          <Text style={[st.center, { color: P.overall > 0 ? colors.em : colors.mutedHi }]}>
            {P.overall > 0 ? '▲' : '▼'} {Math.abs(P.overall)} since last week
          </Text>
        )}

        {/* this week's focus */}
        {!ready ? null : focusBlade ? (
          <Pressable onPress={() => openBlade(focusBlade.id)} style={[st.card, { backgroundColor: colors.card, borderColor: colors.amberLine }]}>
            <View style={st.rowBetween}>
              <Text style={[st.kicker, { color: colors.amber }]}>THIS WEEK’S FOCUS</Text>
              <Text style={{ color: colors.mutedHi, fontFamily: fonts.mono, fontSize: SIZE.xs }}>{Math.round(focusBlade.score!)}/100 ›</Text>
            </View>
            <Text style={[st.h2, { color: colors.white }]}>{BLADE_NAME[focusBlade.id]}</Text>
            <Text style={[st.body, { color: colors.text }]}>{FOCUS_TIP[focusBlade.id]}</Text>
          </Pressable>
        ) : (
          <View style={[st.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[st.kicker, { color: colors.mutedHi }]}>GETTING STARTED</Text>
            <Text style={[st.body, { color: colors.text }]}>Your score opens once two parts have data. Start with a check-in below, then keep logging as usual. Each log moves its blade.</Text>
          </View>
        )}

        {/* weekly check-in */}
        {ready && (
        <Pressable onPress={() => { haptic('light'); setSheet('checkin'); }} style={[st.card, st.rowBetween, { backgroundColor: P.checkedInThisWeek ? colors.card : colors.emDim, borderColor: P.checkedInThisWeek ? colors.border : colors.emLine }]}>
          <View style={{ flex: 1 }}>
            <Text style={[st.kicker, { color: P.checkedInThisWeek ? colors.mutedHi : colors.emHi }]}>{P.checkedInThisWeek ? 'CHECKED IN THIS WEEK' : 'WEEKLY CHECK-IN · 30 SEC'}</Text>
            <Text style={[st.body, { color: colors.text, marginTop: 4 }]}>
              {P.checkedInThisWeek ? `Last on ${fmtDay(lastCheck.date)}. Tap to update it.` : 'Weight, waist, a photo, and how the week felt.'}
            </Text>
          </View>
          <Text style={{ color: P.checkedInThisWeek ? colors.mutedHi : colors.emHi, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>{P.checkedInThisWeek ? 'Edit' : 'Start ›'}</Text>
        </Pressable>
        )}

        {/* six metric cards and the signals wait for check-ins too: no cold-start "Not tracked" flash */}
        {ready && (
        <>
        <Text style={[st.section, { color: colors.mutedHi }]}>THE SIX PARTS</Text>
        <View style={st.grid}>
          {BLADE_ORDER.map((id) => (
            <MetricCard key={id} b={blades.find((x) => x.id === id)!} delta={P.blades[id]} focus={focus === id} onPress={() => openBlade(id)} />
          ))}
        </View>

        {/* signals */}
        <Text style={[st.section, { color: colors.mutedHi }]}>SIGNALS</Text>
        <View style={st.grid}>
          {signals.map((x) => (
            <Pressable key={x.id} onPress={() => { haptic('light'); setSheet({ signal: x.id, value: x.value }); }} style={[st.half, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[st.kicker, { color: colors.mutedHi }]} numberOfLines={1}>{SIGNAL_INFO[x.id].title.toUpperCase()}</Text>
              <ArcGauge v={x.v} range={x.range} zone={x.zone} />
              <Text style={[st.sigVal, { color: x.value ? colors.white : colors.muted }]} numberOfLines={1}>{x.value ?? 'Locked'}</Text>
              <Text style={{ color: colors.mutedHi, fontFamily: fonts.regular, fontSize: SIZE.xs, textAlign: 'center' }} numberOfLines={1}>{x.value ? x.sub : 'tap to unlock'}</Text>
            </Pressable>
          ))}
        </View>

        </>
        )}

        {/* doors */}
        <Text style={[st.section, { color: colors.mutedHi }]}>MORE</Text>
        {[
          { label: 'Stack timeline', sub: 'What changed after each dose change', go: () => router.push('/more/progress-timeline' as Href) },
          { label: 'Photos', sub: 'Your time-lapse, week by week', go: () => router.push('/more/progress-photos' as Href) },
          { label: 'Share my week', sub: 'A clean card, no numbers you don’t pick', go: () => router.push('/more/progress-share' as Href) },
        ].map((d) => (
          <Pressable key={d.label} onPress={() => { haptic('light'); d.go(); }} style={[st.card, st.rowBetween, { backgroundColor: colors.card, borderColor: colors.border, paddingVertical: SPACE.lg }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.white, fontFamily: fonts.semibold, fontSize: SIZE.md }}>{d.label}</Text>
              <Text style={{ color: colors.mutedHi, fontFamily: fonts.regular, fontSize: SIZE.sm, marginTop: 2 }}>{d.sub}</Text>
            </View>
            <Text style={{ color: colors.mutedHi, fontSize: SIZE.lg }}>›</Text>
          </Pressable>
        ))}
        <Text style={[st.center, { color: colors.muted, fontSize: SIZE.xs }]}>A guide to your habits, not a medical assessment.</Text>
      </ScrollView>

      {sheet === 'checkin' && <CheckInSheet last={lastCheck} editing={P.checkedInThisWeek ? lastCheck : undefined} onSave={P.saveCheckIn} onClose={() => setSheet(null)} />}
      {sheet === 'explain' && <ExplainSheet onClose={() => setSheet(null)} />}
      {sheet && typeof sheet === 'object' && <SignalSheet id={sheet.signal} value={sheet.value} zone={sheet.signal === 'rate' ? RATE_ZONE[P.goal] : undefined} onClose={() => setSheet(null)} />}
    </SafeAreaView>
  );
}

function MetricCard({ b, delta, focus, onPress }: { b: BladeResult; delta: number | null | undefined; focus: boolean; onPress: () => void }) {
  const { colors, accentKey } = useTheme();
  const on = b.state !== 'off' && b.score != null;
  const c = bladeColor(b.id, colors.em, accentKey);
  const word = !on ? 'Not tracked' : b.state === 'stale' ? 'Out of date' : statusWord(b.score!);
  return (
    <Pressable onPress={onPress} style={[st.half, { backgroundColor: colors.card, borderColor: focus ? colors.amberLine : colors.border, alignItems: 'stretch', opacity: on ? 1 : 0.75 }]}>
      <View style={st.rowBetween}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
          <BladeGlyph id={b.id} score={on ? b.score : null} size={20} />
          <Text numberOfLines={1} style={{ flexShrink: 1, color: c, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>{BLADE_NAME[b.id]}</Text>
        </View>
        {on && delta != null && delta !== 0 && (
          <Text style={{ color: delta > 0 ? colors.em : colors.mutedHi, fontFamily: fonts.mono, fontSize: SIZE.xs }}>{delta > 0 ? '+' : '−'}{Math.abs(Math.round(delta))}</Text>
        )}
      </View>
      {/* One line, never wraps: a wrapped "NOT / TRACKED" put the dash between the words (11-08).
          Off blades show the word alone, no dash. The word takes the blade's hue. */}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm, marginTop: SPACE.md, minHeight: 30 }}>
        {on && <Text style={{ color: colors.white, fontFamily: fonts.mono, fontSize: SIZE.xl, fontWeight: '700' }}>{Math.round(b.score!)}</Text>}
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          style={{ flexShrink: 1, color: b.state === 'stale' || focus ? colors.amber : c, fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 0.6, alignSelf: on ? 'auto' : 'center' }}
        >
          {word.toUpperCase()}
        </Text>
      </View>
      <View style={[st.bar, { backgroundColor: colors.sub }]}>
        {on && <View style={{ width: `${Math.max(2, b.score!)}%`, height: '100%', borderRadius: 2, backgroundColor: c }} />}
      </View>
      <Text style={{ color: colors.mutedHi, fontFamily: fonts.regular, fontSize: SIZE.xs, marginTop: SPACE.sm }} numberOfLines={2}>
        {on ? b.note ?? topPart(b) : b.invite ?? 'Log to light this up'}
      </Text>
    </Pressable>
  );
}

/** The part dragging the blade down most, in plain words. */
function topPart(b: BladeResult) {
  if (!b.parts.length) return '';
  const low = [...b.parts].sort((x, y) => x.score * x.weight - y.score * y.weight)[0];
  return low.score >= 85 ? 'Every part on track' : `Weakest: ${low.label.toLowerCase()}`;
}

/** A 200° arc with the healthy zone in the accent and a marker for you. */
function ArcGauge({ v, range, zone }: { v: number | null; range: [number, number]; zone: [number, number] }) {
  const { colors } = useTheme();
  const W = 120, H = 66, cx = 60, cy = 58, r = 46, A0 = -100, A1 = 100;
  const t = (x: number) => Math.max(0, Math.min(1, (x - range[0]) / (range[1] - range[0])));
  const ang = (k: number) => A0 + (A1 - A0) * k;
  const P = (a: number) => { const q = ((a - 90) * Math.PI) / 180; return [cx + r * Math.cos(q), cy + r * Math.sin(q)]; };
  const arc = (a: number, b: number) => { const p = P(a), q = P(b); return `M${p[0].toFixed(2)},${p[1].toFixed(2)} A${r},${r} 0 ${b - a > 180 ? 1 : 0} 1 ${q[0].toFixed(2)},${q[1].toFixed(2)}`; };
  const inZone = v != null && v >= zone[0] && v <= zone[1];
  const m = v != null ? P(ang(t(v))) : null;
  return (
    <Svg width={W} height={H} style={{ alignSelf: 'center', marginTop: 6 /* own geometry: pairs with sigVal's -8 */ }}>
      <Path d={arc(A0, A1)} stroke={colors.sub} strokeWidth={6} fill="none" strokeLinecap="round" />
      <Path d={arc(ang(t(zone[0])), ang(t(zone[1])))} stroke={v == null ? colors.borderHi : colors.emLine} strokeWidth={6} fill="none" />
      {m && <Circle cx={m[0]} cy={m[1]} r={5.5} fill={inZone ? colors.em : colors.amber} stroke={colors.card} strokeWidth={2.5} />}
    </Svg>
  );
}

function fmtDay(d?: string) {
  if (!d) return '—';
  const [y, m, dd] = d.split('-').map(Number);
  return new Date(y, m - 1, dd).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  kicker: { fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 1.1 },
  title: { fontFamily: fonts.extrabold, fontSize: SIZE.xxl, letterSpacing: -0.6, marginTop: 2 },
  pill: { borderWidth: 1, borderRadius: RADIUS.pill, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm },
  center: { textAlign: 'center', fontFamily: fonts.mono, fontSize: SIZE.xs, marginTop: -SPACE.xs },
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.lg },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.md },
  h2: { fontFamily: fonts.bold, fontSize: SIZE.lg, marginTop: SPACE.sm },
  body: { fontFamily: fonts.regular, fontSize: SIZE.sm, lineHeight: 19, marginTop: SPACE.xs },
  section: { fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 1.2, marginTop: SPACE.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 /* own geometry: two 48.4% cards leave 11 px, so 12 would wrap */ },
  half: { width: '48.4%', borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE.md, alignItems: 'center' },
  bar: { height: 4, borderRadius: 2, marginTop: SPACE.md, overflow: 'hidden' },
  sigVal: { fontFamily: fonts.mono, fontSize: SIZE.lg, fontWeight: '700', marginTop: -8 }, // marginTop: own geometry, tucks under the arc
});
