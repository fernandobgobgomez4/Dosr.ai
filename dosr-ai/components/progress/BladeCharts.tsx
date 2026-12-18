// One chart per blade (Progress tab v2 section pages). Each one is drawn for
// what its data actually is, not a generic line chart:
//   Body        trend + weigh-ins + goal line + 4-week projection
//   Strength    a barbell per lift: 90 days ago → now, each on its own scale
//   Fuel        14 days of protein bars against target + this week's macro split
//   Recovery    weekly feel tiles, compound starts marked
//   Consistency a 28-day pill organizer
//   Health      marker range bars (previous, latest, range) + BP average
import React, { useMemo } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../../lib/ThemeContext';
import { inkOn } from '../nutrition/kit';
import { fonts, MACRO, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP, DARK_PALETTE } from '../../lib/theme';
import { useFoodLogs, usePrefs, useGymSetup } from '../../lib/AppDataContext';
import { useNutrition } from '../../lib/nutritionPlan';
import { LIFT_EXERCISES, sessionBest1RM } from '../../lib/lifts';
import { ALL_MARKERS, judgeMarker } from '../../lib/bloodworkPanels';
import { bpBand, ratePctPerWeek, trendSeries, type ScoreInput } from '../../lib/progress/score';
import { dayOffset } from '../../lib/progress/useProgress';
import { LearnText } from '../learn/LearnText';
import { FEEL_LABEL } from '../../lib/progress/copy';
import { bladeColor, mixHex } from './Shutter';

const LB = 2.20462;
const useW = () => Math.min(useWindowDimensions().width - 32 - 28, 400);
const shortDay = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };

function Empty({ text }: { text: string }) {
  const { colors } = useTheme();
  return <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: SIZE.sm, paddingVertical: SPACE.lg, textAlign: 'center' }}>{text}</Text>;
}
function Legend({ items }: { items: { c: string; l: string; dash?: boolean; hollow?: boolean }[] }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.md, marginTop: SPACE.md }}>
      {items.map((x) => (
        <View key={x.l} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}>
          <View style={{ width: x.dash ? 12 : 8, height: x.dash ? 0 : 8, borderRadius: 4, backgroundColor: x.hollow || x.dash ? 'transparent' : x.c, borderWidth: x.hollow ? 1.5 : x.dash ? 0 : 0, borderColor: x.c, borderTopWidth: x.dash ? 1.5 : x.hollow ? 1.5 : 0, borderStyle: x.dash ? 'dashed' : 'solid' }} />
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.mutedHi, fontFamily: fonts.regular, fontSize: SIZE.xs }}>{x.l}</Text>
        </View>
      ))}
    </View>
  );
}

// ── Body ─────────────────────────────────────────────────────────────────
export function BodyChart({ input, goalKg }: { input: ScoreInput; goalKg: number | null }) {
  const { colors, accentKey } = useTheme();
  const { unitSystem } = usePrefs();
  const imp = unitSystem === 'imperial';
  const W = useW(), H = 170, pl = 34, pr = 8, pt = 10, pb = 20;
  const today = input.today!;
  const from = dayOffset(today, -90), projTo = dayOffset(today, 28);
  const data = useMemo(() => {
    const tr = trendSeries(input.weights, from, today);
    const pts = Object.entries(tr).sort(([a], [b]) => (a < b ? -1 : 1));
    const raw = input.weights.filter((w) => w.date.slice(0, 10) >= from);
    const rate = ratePctPerWeek(input.weights, today);
    const last = pts.length ? pts[pts.length - 1][1] : null;
    const proj = last != null && rate != null ? last * (1 + (rate / 100) * 4) : null;
    return { pts, raw, proj, last };
  }, [input.weights, from, today]);
  if (data.raw.length < 2) return <Empty text="Two weigh-ins and your trend line appears here." />;
  const vals = [...data.raw.map((w) => w.kg), ...data.pts.map((p) => p[1]), ...(data.proj ? [data.proj] : []), ...(goalKg ? [goalKg] : [])];
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = Math.max(0.6, (hi - lo) * 0.12); lo -= pad; hi += pad;
  const days = (d: string) => { const [y, m, dd] = d.slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, dd) / 864e5; };
  const d0 = days(from), d1 = days(projTo);
  const x = (d: string) => pl + ((days(d) - d0) / (d1 - d0)) * (W - pl - pr);
  const y = (kg: number) => pt + (1 - (kg - lo) / (hi - lo)) * (H - pt - pb);
  const c = partColors(accentKey).water; // the Body card's colour (E15)
  const line = data.pts.map(([d, v], i) => `${i ? 'L' : 'M'}${x(d).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  // A flat 1-2 kg range read "80 · 80 · 81": one decimal when the shown span is under 3 units (C6 #35).
  const show = (kg: number) => (imp ? kg * LB : kg).toFixed((imp ? (hi - lo) * LB : hi - lo) < 3 ? 1 : 0);
  const ticks = [lo + (hi - lo) * 0.2, lo + (hi - lo) * 0.5, lo + (hi - lo) * 0.8];
  return (
    <View>
      <Svg width={W} height={H}>
        {ticks.map((t) => (
          <React.Fragment key={t}>
            <Line x1={pl} x2={W - pr} y1={y(t)} y2={y(t)} stroke={colors.border} strokeWidth={1} />
            <SvgText x={pl - 6} y={y(t) + 3.5} textAnchor="end" fontFamily={fonts.mono} fontSize={9.5} fill={colors.muted}>{show(t)}</SvgText>
          </React.Fragment>
        ))}
        <Line x1={x(today)} x2={x(today)} y1={pt} y2={H - pb} stroke={colors.borderHi} strokeWidth={1} strokeDasharray="2 3" />
        {goalKg != null && goalKg > lo && goalKg < hi && (
          <>
            <Line x1={pl} x2={W - pr} y1={y(goalKg)} y2={y(goalKg)} stroke={colors.em} strokeOpacity={0.6} strokeWidth={1} strokeDasharray="5 4" />
            <SvgText x={W - pr} y={y(goalKg) - 5} textAnchor="end" fontFamily={fonts.mono} fontSize={9.5} fill={colors.em}>GOAL {show(goalKg)}</SvgText>
          </>
        )}
        {data.raw.map((w) => <Circle key={w.date} cx={x(w.date)} cy={y(w.kg)} r={2.2} fill={colors.mutedHi} opacity={0.55} />)}
        <Path d={line} stroke={c} strokeWidth={2.4} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        {data.proj != null && data.last != null && (
          <Line x1={x(today)} y1={y(data.last)} x2={x(projTo)} y2={y(data.proj)} stroke={c} strokeOpacity={0.6} strokeWidth={2} strokeDasharray="4 4" />
        )}
        {data.last != null && <Circle cx={x(today)} cy={y(data.last)} r={4} fill={c} stroke={colors.card} strokeWidth={2} />}
        <SvgText x={pl} y={H - 5} fontFamily={fonts.mono} fontSize={9.5} fill={colors.muted}>{shortDay(from)}</SvgText>
        <SvgText x={x(today)} y={H - 5} textAnchor="middle" fontFamily={fonts.mono} fontSize={9.5} fill={colors.mutedHi}>TODAY</SvgText>
        <SvgText x={W - pr} y={H - 5} textAnchor="end" fontFamily={fonts.mono} fontSize={9.5} fill={colors.muted}>+4 WK</SvgText>
      </Svg>
      <Legend items={[{ c, l: 'Trend weight' }, { c: colors.mutedHi, l: 'Weigh-ins' }, { c, l: 'Projection', dash: true }, ...(goalKg ? [{ c: colors.em, l: 'Goal', dash: true }] : [])]} />
    </View>
  );
}

// ── Strength ─────────────────────────────────────────────────────────────
export function StrengthChart({ input }: { input: ScoreInput }) {
  const { colors, accentKey } = useTheme();
  const { customExercises } = useGymSetup();
  const { unitSystem } = usePrefs();
  const imp = unitSystem === 'imperial';
  const c = partColors(accentKey).lift; // the Strength card's colour (E15)
  const today = input.today!;
  const rows = useMemo(() => {
    const counts = new Map<string, number>();
    input.lifts.forEach((s) => counts.set(s.exerciseId, (counts.get(s.exerciseId) || 0) + 1));
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id]) => id);
    const best = (id: string, fromD: number, toD: number) => {
      const xs = input.lifts.filter((s) => s.exerciseId === id && s.date.slice(0, 10) > dayOffset(today, -toD) && s.date.slice(0, 10) <= dayOffset(today, -fromD)).map((s) => sessionBest1RM(s.sets));
      return xs.length ? Math.max(...xs) : null;
    };
    const all = [...LIFT_EXERCISES, ...customExercises];
    return top.map((id) => ({ id, name: all.find((e) => e.id === id)?.l ?? 'Lift', then: best(id, 60, 120), now: best(id, 0, 28) ?? best(id, 0, 60) }));
  }, [input.lifts, customExercises, today]);
  if (!rows.length) return <Empty text="Log a lift twice and its barbell shows here." />;
  const show = (kg: number) => Math.round(imp ? kg * LB : kg);
  return (
    <View style={{ gap: SPACE.lg }}>
      {rows.map((r) => {
        const vals = [r.then, r.now].filter((v): v is number => v != null && v > 0);
        const lo = Math.min(...vals) * 0.9, hi = Math.max(...vals) * 1.06;
        const pos = (v: number) => `${((v - lo) / (hi - lo || 1)) * 100}%` as const;
        const ch = r.then && r.now ? ((r.now - r.then) / r.then) * 100 : null;
        return (
          <View key={r.id}>
            <View style={cs.rowBetween}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.ink, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>{r.name}</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: ch == null ? colors.muted : ch >= 0 ? colors.em : colors.amber, fontFamily: fonts.mono, fontSize: SIZE.xs }}>
                {ch == null ? 'new' : `${ch >= 0 ? '+' : '−'}${Math.abs(ch).toFixed(1)}%`}
              </Text>
            </View>
            <View style={{ height: 22, justifyContent: 'center', marginTop: SPACE.xs }}>
              <View style={{ height: 3, borderRadius: 2, backgroundColor: colors.sub }} />
              {r.then != null && r.now != null && (
                <View style={{ position: 'absolute', height: 3, backgroundColor: c, opacity: 0.55, left: pos(Math.min(r.then, r.now)), width: `${(Math.abs(r.now - r.then) / (hi - lo || 1)) * 100}%` }} />
              )}
              {r.then != null && <View style={[cs.plate, { left: pos(r.then), borderColor: colors.mutedHi, backgroundColor: colors.card }]} />}
              {r.now != null && <View style={[cs.plate, { left: pos(r.now), borderColor: c, backgroundColor: c }]} />}
            </View>
            <View style={cs.rowBetween}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={cs.mono(colors.muted)}>{r.then ? `${show(r.then)} · 3 mo ago` : 'no data 3 mo ago'}</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={cs.mono(colors.mutedHi)}>{r.now ? `now ${show(r.now)} ${imp ? 'lb' : 'kg'}` : '—'}</Text>
            </View>
          </View>
        );
      })}
      <LearnText style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: SIZE.xs }}>
        {'Estimated [[one-rep max|1RM]]. Each lift sits on its own scale, so small lifts aren’t dwarfed by big ones.'}
      </LearnText>
    </View>
  );
}

// ── Fuel ─────────────────────────────────────────────────────────────────
export function FuelChart({ input }: { input: ScoreInput }) {
  const { colors, accentKey } = useTheme();
  const { nutritionLogs } = useFoodLogs();
  const { findFood } = useNutrition();
  const W = useW(), H = 130, pb = 18, pt = 12;
  const today = input.today!;
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => dayOffset(today, i - 13)), [today]);
  const byDay = useMemo(() => new Map(input.fuel.map((f) => [f.date, f])), [input.fuel]);
  // No target line or "hit" colouring until the targets are theirs (11-18).
  const showTarget = !input.defaultTargets;
  const target = input.targets.protein;
  const max = Math.max(showTarget ? target * 1.3 : 1, ...input.fuel.filter((f) => days.includes(f.date)).map((f) => f.protein));
  const bw = (W - 13 * 5) / 14;
  const y = (g: number) => pt + (1 - g / max) * (H - pt - pb);
  const c = partColors(accentKey).food; // the Fuel card's colour (E15)
  const split = useMemo(() => {
    let p = 0, cb = 0, f = 0;
    (nutritionLogs || []).forEach((l) => {
      if ((l.date || '').slice(0, 10) <= dayOffset(today, -7)) return;
      const food = findFood(l.foodId); if (!food) return;
      const s = l.servings || 1; p += food.p * s * 4; cb += food.c * s * 4; f += food.f * s * 9;
    });
    const t = p + cb + f;
    return t ? { p: p / t, c: cb / t, f: f / t } : null;
  }, [nutritionLogs, findFood, today]);
  if (!input.fuel.length) return <Empty text="Log meals and your daily protein bars show here." />;
  return (
    <View>
      <Svg width={W} height={H}>
        {days.map((d, i) => {
          const f = byDay.get(d), x = i * (bw + 5);
          if (!f) return <Rect key={d} x={x} y={H - pb - 3} width={bw} height={3} rx={1.5} fill={colors.sub} />;
          const hit = showTarget && f.protein >= target * 0.9;
          return <Rect key={d} x={x} y={y(f.protein)} width={bw} height={H - pb - y(f.protein)} rx={3} fill={hit ? c : colors.borderHi} />;
        })}
        {showTarget && <Line x1={0} x2={W} y1={y(target)} y2={y(target)} stroke={colors.ink} strokeOpacity={0.45} strokeWidth={1} strokeDasharray="4 4" />}
        {showTarget && <SvgText x={W} y={y(target) - 4} textAnchor="end" fontFamily={fonts.mono} fontSize={9.5} fill={colors.mutedHi}>{Math.round(target)} g</SvgText>}
        <SvgText x={0} y={H - 4} fontFamily={fonts.mono} fontSize={9.5} fill={colors.muted}>{shortDay(days[0])}</SvgText>
        <SvgText x={W} y={H - 4} textAnchor="end" fontFamily={fonts.mono} fontSize={9.5} fill={colors.mutedHi}>TODAY</SvgText>
      </Svg>
      {showTarget ? <Legend items={[{ c, l: 'Hit 90% of protein' }, { c: colors.borderHi, l: 'Under' }, { c: colors.ink, l: 'Target', dash: true }]} /> : <Legend items={[{ c: colors.borderHi, l: 'Protein eaten · build your plan for a target' }]} />}
      {split && (
        <View style={{ marginTop: SPACE.lg }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={cs.mono(colors.mutedHi)}>THIS WEEK’S CALORIES BY MACRO</Text>
          <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', marginTop: SPACE.sm, gap: 2 }}>
            <View style={{ flex: split.p, backgroundColor: MACRO.p }} />
            <View style={{ flex: split.c, backgroundColor: MACRO.c }} />
            <View style={{ flex: split.f, backgroundColor: MACRO.f }} />
          </View>
          <View style={[cs.rowBetween, { marginTop: SPACE.sm }]}>
            {([['Protein', split.p, MACRO.p], ['Carbs', split.c, MACRO.c], ['Fat', split.f, MACRO.f]] as const).map(([l, v, col]) => (
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} key={l} style={{ color: col, fontFamily: fonts.mono, fontSize: SIZE.xs }}>{l} {Math.round(v * 100)}%</Text>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

/** Dark ink on a light tile (the Light theme's pale low weeks), white on a dark one. */
function tileInk(hex: string) {
  const n = parseInt(hex.replace('#', ''), 16);
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return DARK_PALETTE.ink; // on-fill pick: the same two inks on every look
  const lum = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  return lum > 0.55 ? DARK_PALETTE.bg : DARK_PALETTE.ink;
}

// ── Recovery ─────────────────────────────────────────────────────────────
export function RecoveryChart({ input }: { input: ScoreInput }) {
  const { colors, accentKey } = useTheme();
  const c = bladeColor('recovery', colors.em, accentKey);
  const today = input.today!;
  // 8 weeks, oldest first; each week = the check-in inside it (latest wins). Memoised, and each
  // compound's first dose found once instead of per compound per week (C6 #33).
  const weeks = useMemo(() => {
    const firsts: string[] = [];
    const seen = new Map<string, string>();
    input.doses.forEach((d) => { const k = d.date.slice(0, 10), f = seen.get(d.peptide); if (!f || k < f) seen.set(d.peptide, k); });
    seen.forEach((f) => firsts.push(f));
    return Array.from({ length: 8 }, (_, i) => {
      const end = dayOffset(today, -7 * (7 - i)), start = dayOffset(end, -6);
      const ck = [...input.checkins].reverse().find((x) => x.date >= start && x.date <= end && x.feel);
      const starts = firsts.filter((first) => first >= start && first <= end);
      const trained = new Set(input.lifts.filter((s) => s.date.slice(0, 10) >= start && s.date.slice(0, 10) <= end).map((s) => s.date.slice(0, 10))).size;
      return { start, feel: ck?.feel ?? null, starts, trained };
    });
  }, [input.checkins, input.doses, input.lifts, today]);
  if (!weeks.some((w) => w.feel)) return <Empty text="Your weekly check-ins fill these tiles." />;
  return (
    <View>
      {/* Eight week tiles share the row; the 9 px labels under them are kept. */}
      <View style={{ flexDirection: 'row', gap: 5 /* own geometry: eight week tiles share the row */ }}>
        {weeks.map((w) => {
          const fill = w.feel ? mixHex(c, colors.card, 0.25 + 0.75 * (w.feel / 5)) : colors.sub;
          return (
          <View key={w.start} style={{ flex: 1, alignItems: 'center' }}>
            <View style={{ height: 14, justifyContent: 'flex-end' }}>
              {w.starts.length > 0 && <View style={{ width: 0, height: 0, borderLeftWidth: 4, borderRightWidth: 4, borderTopWidth: 6, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: colors.amber }} />}
            </View>
            {/* The depth is in the fill only, so the numeral stays full strength on low weeks (C6 #30). */}
            <View style={{ width: '100%', aspectRatio: 0.7, borderRadius: RADIUS.sm, marginTop: SPACE.xs, backgroundColor: fill, alignItems: 'center', justifyContent: 'center' }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: w.feel ? tileInk(fill) : colors.muted, fontFamily: fonts.mono, fontSize: SIZE.sm, fontWeight: '700' }}>{w.feel ?? '·'}</Text>
            </View>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[cs.mono(colors.muted), { fontSize: 9, marginTop: SPACE.xs }]}>{shortDay(w.start).split(' ')[1] ?? ''}</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={[cs.mono(w.trained >= 7 ? colors.amber : colors.muted), { fontSize: 9 }]}>{w.trained}d</Text>
          </View>
          );
        })}
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: SIZE.xs, marginTop: SPACE.md }}>
        Each tile is a week’s check-in, 1 {FEEL_LABEL[0]} to 5 {FEEL_LABEL[4]}. Below it: days trained. An amber mark is a week you started a compound.
      </Text>
    </View>
  );
}

// ── Consistency ──────────────────────────────────────────────────────────
/** `dosesOnly` (Doses on time, E15): dose days only, in the Stack card's colour; no logged-something days or check-ins. */
export function ConsistencyChart({ input, dosesOnly = false }: { input: ScoreInput; dosesOnly?: boolean }) {
  const { colors, accentKey } = useTheme();
  const today = input.today!;
  const doseDays = new Set(input.doses.map((d) => d.date.slice(0, 10)));
  const anyDays = new Set(input.anyLogDays);
  const ckDays = new Set(input.checkins.map((c) => c.date));
  const start = dayOffset(today, -27);
  const hasStack = input.protocols.some((p) => (p.items || []).length > 0);
  const weeks = Array.from({ length: 4 }, (_, w) => Array.from({ length: 7 }, (_, d) => dayOffset(start, w * 7 + d)));
  // Dose days wear dose green, the same as the Consistency blade (E20), not the user's accent.
  const em = partColors(accentKey).dose;
  return (
    <View>
      {weeks.map((wk, wi) => ( // index key: static list (week rows)
        <View key={wi} style={{ flexDirection: 'row', gap: 5 /* own geometry: seven day pills per row, gaps kept */, marginBottom: 5 /* own geometry: matches the pill gap */ }}>
          {wk.map((d) => {
            const dose = doseDays.has(d), any = !dosesOnly && anyDays.has(d), ck = !dosesOnly && ckDays.has(d);
            return (
              <View key={d} style={{ flex: 1, height: 30, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: dose ? em : any ? colors.emLine : colors.border, backgroundColor: dose ? em : any ? colors.emDim : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: dose ? inkOn(em) : any ? colors.emHi : colors.muted, fontFamily: fonts.mono, fontSize: 10 /* own geometry: fixed 30 px pill */, fontWeight: dose ? '700' : '400' }}>{Number(d.slice(8))}</Text>
                {ck && <View style={{ position: 'absolute', top: 3, right: 5, width: 4, height: 4, borderRadius: 2, backgroundColor: colors.amber }} />}
              </View>
            );
          })}
        </View>
      ))}
      <Legend items={dosesOnly ? [{ c: em, l: 'Dose taken' }, { c: colors.border, l: 'No dose', hollow: true }] : [...(hasStack ? [{ c: em, l: 'Dose taken' }] : []), { c: colors.emLine, l: 'Logged something' }, { c: colors.border, l: 'Nothing', hollow: true }, { c: colors.amber, l: 'Check-in' }]} />
    </View>
  );
}

// ── Health ───────────────────────────────────────────────────────────────
export function HealthChart({ input }: { input: ScoreInput }) {
  const { colors, accentKey } = useTheme();
  const okColor = partColors(accentKey).dose; // Blood work sits on the Stack card: its colour (E15)
  const draws = [...input.draws].sort((a, b) => (a.date < b.date ? 1 : -1));
  const [latest, prev] = draws;
  const bp28 = input.bp.filter((b) => b.date.slice(0, 10) > dayOffset(input.today!, -28));
  const rows = latest
    ? Object.entries(latest.values)
        .flatMap(([id, v]) => {
          const m = ALL_MARKERS.find((x) => x.id === id);
          return m && typeof v === 'number' ? [{ m, v, pv: prev?.values[id] as number | undefined }] : [];
        })
        .sort((a, b) => Number(!!b.m.priority) - Number(!!a.m.priority))
        .slice(0, 8)
    : [];
  if (!rows.length && bp28.length < 3) return <Empty text="Add bloodwork or 3 blood-pressure readings to see this." />;
  return (
    <View style={{ gap: SPACE.md }}>
      {latest && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={cs.mono(colors.mutedHi)}>LATEST DRAW · {shortDay(latest.date).toUpperCase()}{prev ? ` · VS ${shortDay(prev.date).toUpperCase()}` : ''}</Text>}
      {rows.map(({ m, v, pv }) => {
        // The range that judged it (E10): the lab's when the sheet printed one, else typical for the user's sex.
        const j = judgeMarker(m, v, input.labSex, latest?.meta?.[m.id]);
        const a = j.low ?? m.range[0], b = j.high ?? m.range[1], span = b - a;
        const lo = Math.min(a - span * 0.5, v, pv ?? v), hi = Math.max(b + span * 0.5, v, pv ?? v);
        const pos = (x: number) => `${((x - lo) / (hi - lo)) * 100}%` as const;
        const st = j.status;
        const ok = !st || st === 'ok' || st.startsWith('borderline');
        // No range to judge it against: no band, a neutral dot (never green, never amber).
        const dot = !st ? colors.mutedHi : ok ? okColor : colors.amber;
        return (
          <View key={m.id}>
            <View style={cs.rowBetween}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.text, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>{m.name}</Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: ok ? colors.mutedHi : colors.amber, fontFamily: fonts.mono, fontSize: SIZE.xs }}>{v} {m.unit}</Text>
            </View>
            <View style={{ height: 16, justifyContent: 'center', marginTop: SPACE.xs }}>
              <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.sub }} />
              {!!j.kind && <View style={{ position: 'absolute', height: 4, borderRadius: 2, left: pos(a), width: `${(span / (hi - lo)) * 100}%`, backgroundColor: colors.emLine }} />}
              {pv != null && <View style={[cs.dot, { left: pos(pv), borderColor: colors.mutedHi, backgroundColor: colors.card }]} />}
              <View style={[cs.dot, { left: pos(v), borderColor: dot, backgroundColor: dot }]} />
            </View>
          </View>
        );
      })}
      {rows.length > 0 && <Legend items={[{ c: colors.emLine, l: 'Range (lab or typical)' }, { c: okColor, l: 'Latest' }, ...(prev ? [{ c: colors.mutedHi, l: 'Previous', hollow: true }] : [])]} />}
      {bp28.length >= 3 && (() => {
        const sys = Math.round(bp28.reduce((t, b) => t + b.sys, 0) / bp28.length), dia = Math.round(bp28.reduce((t, b) => t + b.dia, 0) / bp28.length);
        const band = bpBand(sys, dia);
        return (
          <View style={[cs.rowBetween, { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingTop: SPACE.md }]}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: colors.text, fontFamily: fonts.semibold, fontSize: SIZE.sm }}>Blood pressure · 28-day average</Text>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ color: band.score >= 75 ? colors.mutedHi : colors.amber, fontFamily: fonts.mono, fontSize: SIZE.xs }}>{sys}/{dia} · {band.label}</Text>
          </View>
        );
      })()}
    </View>
  );
}

const cs = {
  rowBetween: { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const },
  plate: { position: 'absolute' as const, width: 8, height: 20, marginLeft: -4, borderRadius: 2, borderWidth: 1.5 },
  dot: { position: 'absolute' as const, width: 10, height: 10, marginLeft: -5 /* own geometry: centres the 10 px dot */, borderRadius: 5, borderWidth: 1.5 },
  mono: (c: string) => ({ color: c, fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 0.4 }),
};
