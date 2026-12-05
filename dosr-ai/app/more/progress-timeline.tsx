// Stack timeline (Progress tab v2): one lane per compound, a diamond at every
// start and dose change, and a before/after table for the change you pick:
// the 4 weeks before it next to the 4 weeks after. It shows what happened
// around a change, not what caused it.
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { Pressable } from '../../components/Pressable';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, RADIUS, SIZE, SPACE } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { haptic } from '../../lib/haptics';
import { useProgress, dayOffset } from '../../lib/progress/useProgress';
import { trendSeries, type ScoreInput } from '../../lib/progress/score';

type Ev = { date: string; compound: string; kind: 'Started' | 'Changed' | 'Stopped'; label: string };
const dnum = (d: string) => { const [y, m, dd] = d.slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, dd) / 864e5; };
const short = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
const amt = (d: { amount?: string; unit?: string; dose?: string }) => (d.amount ? `${d.amount}${d.unit ? ` ${d.unit}` : ''}` : d.dose || '').trim();

/** What a window of days looked like. */
function windowStats(i: ScoreInput, from: string, to: string) {
  const inW = (d: string) => d.slice(0, 10) > from && d.slice(0, 10) <= to;
  const days = Math.max(1, dnum(to) - dnum(from));
  const tr = trendSeries(i.weights, dayOffset(from, -14), to);
  const a = tr[from], b = tr[to];
  const nW = i.weights.filter((w) => inW(w.date)).length;
  const fuel = i.fuel.filter((f) => inW(f.date));
  const feels = i.checkins.filter((c) => inW(c.date) && c.feel).map((c) => c.feel!);
  return {
    rate: a != null && b != null && nW >= 3 ? (((b - a) / a) * 100) / (days / 7) : null,
    protein: fuel.length >= 3 ? fuel.reduce((t, f) => t + f.protein, 0) / fuel.length : null,
    feel: feels.length ? feels.reduce((t, f) => t + f, 0) / feels.length : null,
    lifts: i.lifts.filter((s) => inW(s.date)).length / (days / 7),
    logged: new Set(i.anyLogDays.filter(inW)).size / days,
    days,
  };
}

export default function StackTimeline() {
  const { colors } = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const P = useProgress();
  const today = P.input.today!;
  const W = width - 32 - 28;

  const { lanes, events, from } = useMemo(() => {
    const since = dayOffset(today, -180);
    const ds = [...P.input.doses].filter((d) => d.date.slice(0, 10) > since).sort((a, b) => a.date.localeCompare(b.date));
    // One lane per compound ignoring case and spaces, like the Consistency score ("BPC-157" and
    // "bpc-157" were two lanes); it shows the most recent spelling (C6 #36).
    const key = (name: string) => (name || '').toLowerCase().trim();
    const keys = [...new Set(ds.map((d) => key(d.peptide)))];
    const shown = new Map(keys.map((k) => [k, ds.filter((d) => key(d.peptide) === k).pop()!.peptide]));
    const names = keys.map((k) => shown.get(k)!);
    const evs: Ev[] = [];
    keys.forEach((k) => {
      const n = shown.get(k)!;
      const mine = ds.filter((d) => key(d.peptide) === k);
      const everFirst = P.input.doses.filter((d) => key(d.peptide) === k).map((d) => d.date.slice(0, 10)).sort()[0];
      if (everFirst > since) evs.push({ date: everFirst, compound: n, kind: 'Started', label: amt(mine[0]) });
      mine.forEach((d, k) => { if (k && amt(d) && amt(mine[k - 1]) && amt(d) !== amt(mine[k - 1])) evs.push({ date: d.date.slice(0, 10), compound: n, kind: 'Changed', label: `${amt(mine[k - 1])} → ${amt(d)}` }); });
      const last = mine[mine.length - 1].date.slice(0, 10);
      if (dnum(today) - dnum(last) > 14) evs.push({ date: last, compound: n, kind: 'Stopped', label: 'Last dose' });
    });
    const first = ds[0]?.date.slice(0, 10) ?? today;
    return { lanes: keys.map((k, i) => ({ name: names[i], days: ds.filter((d) => key(d.peptide) === k).map((d) => d.date.slice(0, 10)) })), events: evs.sort((a, b) => a.date.localeCompare(b.date)), from: dayOffset(first, -7) };
  }, [P.input.doses, today]);

  const [sel, setSel] = useState(Math.max(0, events.length - 1));
  const ev = events[sel];
  const x = (d: string) => ((dnum(d) - dnum(from)) / Math.max(1, dnum(today) - dnum(from))) * W;
  const laneH = 34, top = 6, H = top + lanes.length * laneH + 20;

  const before = ev ? windowStats(P.input, dayOffset(ev.date, -28), ev.date) : null;
  const afterEnd = ev ? (dnum(today) - dnum(ev.date) > 28 ? dayOffset(ev.date, 28) : today) : today;
  const after = ev && dnum(today) - dnum(ev.date) >= 7 ? windowStats(P.input, ev.date, afterEnd) : null;

  const rows: { l: string; f: (s: NonNullable<typeof before>) => string | null; v: (s: NonNullable<typeof before>) => number | null }[] = [
    { l: 'Weight trend', v: (s) => s.rate, f: (s) => (s.rate == null ? null : `${s.rate > 0 ? '+' : '−'}${Math.abs(s.rate).toFixed(2)}%/wk`) },
    { l: 'Protein a day', v: (s) => s.protein, f: (s) => (s.protein == null ? null : `${Math.round(s.protein)} g`) },
    { l: 'How weeks felt', v: (s) => s.feel, f: (s) => (s.feel == null ? null : `${s.feel.toFixed(1)} / 5`) },
    { l: 'Lift sessions', v: (s) => s.lifts, f: (s) => `${s.lifts.toFixed(1)}/wk` },
    { l: 'Days logged', v: (s) => s.logged, f: (s) => `${Math.round(s.logged * 100)}%` },
  ];

  return (
    // colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the ScrollView.
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: SPACE.lg, paddingBottom: 120 /* own geometry: scroll-end clearance */, gap: SPACE.md }} showsVerticalScrollIndicator={false}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={{ alignSelf: 'flex-start', paddingVertical: SPACE.xs }} accessibilityRole="button" accessibilityLabel="Back">
          <Text style={{ color: colors.mutedHi, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>‹ Progress</Text>
        </Pressable>
        <Text style={{ color: colors.white, fontFamily: fonts.extrabold, fontSize: SIZE.xxl, letterSpacing: -0.5 }}>Stack timeline</Text>
        <Text style={[st.body, { color: colors.mutedHi }]}>Every start and dose change, with the four weeks before and after it side by side.</Text>

        {lanes.length === 0 ? (
          <View style={[st.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={{ color: colors.text, fontFamily: fonts.semibold, fontSize: SIZE.md }}>No doses in the last 6 months</Text>
            <Text style={[st.body, { color: colors.mutedHi }]}>Log doses and each compound gets its own lane here.</Text>
          </View>
        ) : (
          <>
            <View style={[st.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Svg width={W} height={H}>
                {ev && <Line x1={x(ev.date)} x2={x(ev.date)} y1={0} y2={H - 16} stroke={colors.amber} strokeWidth={1} strokeDasharray="3 3" />}
                {lanes.map((ln, k) => {
                  const lit = ev?.compound === ln.name;
                  const y = top + k * laneH;
                  return (
                    <React.Fragment key={ln.name}>
                      {/* own geometry: SVG lane label */}
                      <SvgText x={0} y={y + 9} fontFamily={fonts.semibold} fontSize={10.5} fill={lit ? colors.white : colors.mutedHi}>{ln.name}</SvgText>
                      <Rect x={0} y={y + 15} width={W} height={8} rx={4} fill={colors.sub} />
                      {ln.days.map((d) => <Rect key={d} x={x(d) - 1} y={y + 15} width={2.2} height={8} fill={lit ? colors.em : colors.borderHi} />)}
                      {events.map((e, j) => e.compound === ln.name && ( // index key: chart marks, read-only; the index is also the selection id
                        <G key={j} onPress={() => { haptic('tick'); setSel(j); }}>
                          {/* an invisible 34 px target behind the 10 px diamond (C6 #29); capped at the 34 px lane gap so it never reaches the next lane */}
                          <Circle cx={x(e.date)} cy={y + 19} r={17} fill="#000" fillOpacity={0.001} />
                          <Path d={`M${x(e.date)},${y + 12} l5,7 l-5,7 l-5,-7 Z`} fill={j === sel ? colors.amber : lit ? colors.em : colors.mutedHi} stroke={colors.card} strokeWidth={1.5} />
                        </G>
                      ))}
                    </React.Fragment>
                  );
                })}
                {/* own geometry: SVG axis labels */}
                <SvgText x={0} y={H - 3} fontFamily={fonts.mono} fontSize={9.5} fill={colors.muted}>{short(from)}</SvgText>
                <SvgText x={W} y={H - 3} textAnchor="end" fontFamily={fonts.mono} fontSize={9.5} fill={colors.mutedHi}>TODAY</SvgText>
              </Svg>
            </View>

            {events.length > 0 && ev && (
              <View style={[st.scrub, { backgroundColor: colors.card, borderColor: colors.amberLine }]}>
                <Pressable onPress={() => { haptic('tick'); setSel((s) => Math.max(0, s - 1)); }} disabled={sel === 0} hitSlop={8} style={[st.arrow, { opacity: sel === 0 ? 0.3 : 1 }]} accessibilityLabel="Previous change">
                  {/* own geometry: glyph in the fixed 40 px arrow */}
                  <Text style={{ color: colors.text, fontSize: 20 }}>‹</Text>
                </Pressable>
                <View style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={{ color: colors.amber, fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 0.8 }}>{ev.kind.toUpperCase()} · {short(ev.date).toUpperCase()}</Text>
                  <Text style={{ color: colors.white, fontFamily: fonts.semibold, fontSize: SIZE.md, marginTop: 2 }} numberOfLines={1}>{ev.compound}</Text>
                  {ev.label ? <Text style={{ color: colors.mutedHi, fontFamily: fonts.mono, fontSize: 11.5 /* own geometry: dose label, never shrinks, one line */ }} numberOfLines={1}>{ev.label}</Text> : null}
                </View>
                <Pressable onPress={() => { haptic('tick'); setSel((s) => Math.min(events.length - 1, s + 1)); }} disabled={sel === events.length - 1} hitSlop={8} style={[st.arrow, { opacity: sel === events.length - 1 ? 0.3 : 1 }]} accessibilityLabel="Next change">
                  {/* own geometry: glyph in the fixed 40 px arrow */}
                  <Text style={{ color: colors.text, fontSize: 20 }}>›</Text>
                </Pressable>
              </View>
            )}

            {before && (
              <View style={[st.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={st.tr}>
                  <Text style={[st.th, { color: colors.mutedHi, flex: 1.3 }]}>4 WEEKS</Text>
                  <Text style={[st.th, { color: colors.mutedHi }]}>BEFORE</Text>
                  <Text style={[st.th, { color: colors.mutedHi }]}>AFTER</Text>
                </View>
                {rows.map((r) => {
                  const bv = r.f(before), av = after ? r.f(after) : null;
                  return (
                    <View key={r.l} style={[st.tr, { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}>
                      <Text style={{ flex: 1.3, color: colors.text, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>{r.l}</Text>
                      <Text style={[st.td, { color: bv ? colors.mutedHi : colors.muted }]}>{bv ?? '—'}</Text>
                      <Text style={[st.td, { color: av ? colors.white : colors.muted }]}>{av ?? '—'}</Text>
                    </View>
                  );
                })}
                <Text style={[st.body, { color: colors.muted, fontSize: SIZE.xs, marginTop: SPACE.md }]}>
                  {after ? (after.days < 28 ? `After = the ${after.days} days since. ` : '') : 'After fills in a week past the change. '}
                  This shows what happened around a change, not what caused it. Many things move at once.
                </Text>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
    </View>
  );
}

const st = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: RADIUS.lg, padding: 14 /* own geometry: pairs with the chart width math (width - 32 - 28) */ },
  body: { fontFamily: fonts.regular, fontSize: SIZE.sm, lineHeight: 19 },
  scrub: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: RADIUS.lg, paddingVertical: SPACE.md, paddingHorizontal: SPACE.sm },
  arrow: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: SPACE.sm },
  th: { flex: 1, fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 0.8, textAlign: 'right' },
  td: { flex: 1, fontFamily: fonts.mono, fontSize: SIZE.xs, textAlign: 'right' },
});
