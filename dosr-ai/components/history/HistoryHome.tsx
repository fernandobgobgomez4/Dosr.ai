// History (E27; the art and opened cards 1.1.2, his pick 12-26). Four cards, one per part of the Hand: its
// deck drawing, the last 30 days, and five weeks of days as the card's own pips. A tap opens the card: its
// banner, a button per month, and every day with a picture on every log.
import React, { memo, useCallback, useMemo, useState } from 'react';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import Svg, { G, Line, Path, Rect } from 'react-native-svg';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { useHideMascotCorner } from '../Mascot';
import { useIsFocused } from '@react-navigation/native';
import { ICON as PIP, Pip } from '../home/TodayHand';
import { DropFace } from '../home/HandFaces';
import { Sticker, stickerFor } from '../nutrition/plate';
import { Sheet, useKit, useSheetHandle } from '../nutrition/kit';
import { ArtBar, ArtBottle, artGround, ArtLift, ArtPlate, ArtVial } from '../parts/PartArt';
import { VialGlyph } from '../VialGlyph';
import { PartScope, useTheme } from '../../lib/ThemeContext';
import { DARK_PALETTE, fonts, mixColor, PART_ART, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { useTextScale } from '../../lib/useTextScale';
import { haptic } from '../../lib/haptics';
import { localDateStr, parseLocalDate, shiftDays } from '../../lib/dates';
import { fmt as fmtWater } from '../../lib/water';
import { fmtLiftSet, LIFT_EXERCISES } from '../../lib/lifts';
import { plateSpec, plateUnit, roundWeight, splitBarbell, splitPerSide } from '../../lib/plates';
import { rememberedBar, routeFor } from '../../lib/liftLoaders';
import { useGymSetup } from '../../lib/AppDataContext';
import { cardioLine, cardioName } from '../../lib/cardio';
import { INJECTION_SITES } from '../../lib/sites';
import { useHistory } from '../../lib/useHistory';
import { compoundsOf, foodTotals, HISTORY_PARTS, liftTotals, mealsOf, PART_RANK, type HistoryDay, type HistoryPart } from '../../lib/history';

type H = ReturnType<typeof useHistory>;
const LB = 2.20462;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const PART_NAME: Record<HistoryPart, string> = { dose: 'Doses', lift: 'Training', food: 'Food', water: 'Water' };

const shortDay = (date: string) => {
  if (date === localDateStr()) return 'Today';
  if (date === shiftDays(-1)) return 'Yesterday';
  return parseLocalDate(date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};

// ── What a part adds up to ───────────────────────────────────────────────────
type Stat = { days: Set<string>; n: number; unit: string; sum: string; last: { date: string; main: string } | null };

/** One part's headline for a day: the main point and its number. */
function headline(p: HistoryPart, d: HistoryDay, h: H): { main: string; num: string } {
  if (p === 'dose') return { main: compoundsOf(d.dose).join(' · '), num: `${d.dose.length} ${d.dose.length === 1 ? 'dose' : 'doses'}` };
  if (p === 'lift') {
    const t = liftTotals(d.lift);
    const names = d.lift.map((s) => (s.cardio ? cardioName(s.cardio.kind) : h.exerciseName(s.exerciseId)));
    return { main: names.join(' · '), num: t.lifts ? `${t.sets} sets` : `${t.cardioMin} min` };
  }
  if (p === 'food') {
    const t = foodTotals(d.food);
    return { main: `${Math.round(t.p)} g protein · ${mealsOf(d.food).map(cap).join(', ')}`, num: `${t.kcal.toLocaleString()} kcal` };
  }
  const goal = h.waterGoalFor(d.date);
  return { main: goal ? `${Math.round((d.water!.oz / goal) * 100)}% of the day's goal` : 'Water', num: fmtWater(d.water!.oz, h.waterUnits) };
}

/** The opened Water card's day: "52 oz · 65% of goal". */
const waterLine = (d: HistoryDay, h: H) => { const { main, num } = headline('water', d, h); return main === 'Water' ? num : `${num} · ${main.replace(" the day's", '')}`; };

function partStats(h: H): Record<HistoryPart, Stat> {
  const from = shiftDays(-29);
  const out = {} as Record<HistoryPart, Stat>;
  for (const p of HISTORY_PARTS) {
    const all = h.days.filter((d) => d.parts.includes(p));
    const ds = all.filter((d) => d.date >= from);
    let n = 0, unit = '', sum = 'Nothing in the last 30 days';
    if (p === 'dose') {
      n = ds.reduce((s, d) => s + d.dose.length, 0); unit = n === 1 ? 'dose' : 'doses';
      const c = new Set(ds.flatMap((d) => d.dose.map((x) => x.compound)));
      if (ds.length) sum = `${c.size} ${c.size === 1 ? 'compound' : 'compounds'} · ${ds.length} ${ds.length === 1 ? 'day' : 'days'}`;
    }
    if (p === 'lift') {
      n = ds.length; unit = n === 1 ? 'session' : 'sessions';
      const t = ds.reduce((s, d) => { const x = liftTotals(d.lift); return { sets: s.sets + x.sets, min: s.min + x.cardioMin }; }, { sets: 0, min: 0 });
      if (ds.length) sum = [t.sets ? `${t.sets} sets` : null, t.min ? `${t.min} min cardio` : null].filter(Boolean).join(' · ');
    }
    if (p === 'food') {
      n = ds.reduce((s, d) => s + mealsOf(d.food).length, 0); unit = n === 1 ? 'meal' : 'meals';
      if (ds.length) sum = `${Math.round(ds.reduce((s, d) => s + foodTotals(d.food).p, 0) / ds.length)} g protein a day · ${ds.length} ${ds.length === 1 ? 'day' : 'days'}`;
    }
    if (p === 'water') {
      n = ds.length; unit = n === 1 ? 'day' : 'days';
      const hit = ds.filter((d) => { const g = h.waterGoalFor(d.date); return !!g && d.water!.oz >= g; }).length;
      if (ds.length) sum = `Goal hit on ${hit} of ${ds.length} ${ds.length === 1 ? 'day' : 'days'}`;
    }
    const top = all[0];
    out[p] = { days: new Set(all.map((d) => d.date)), n, unit, sum, last: top ? { date: top.date, main: headline(p, top, h).main } : null };
  }
  return out;
}

// Monday-first weeks, oldest on top
function weeksGrid(today: string): string[][] {
  const t = parseLocalDate(today);
  const start = new Date(t);
  start.setDate(t.getDate() - ((t.getDay() + 6) % 7) - 28);
  return Array.from({ length: 5 }, (_, w) => Array.from({ length: 7 }, (_, d) => { const x = new Date(start); x.setDate(start.getDate() + w * 7 + d); return localDateStr(x); }));
}

const time12 = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  if (Number.isNaN(h)) return t;
  return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

const cap1 = { maxFontSizeMultiplier: TEXT_SCALE_CAP };
const tnum = { fontVariant: ['tabular-nums' as const] };

/** The days as the card's own pips: a small vial, dumbbell, plate or drop for each day logged. One drawing,
 *  not 35. `dark` = on the opened card's banner, which is dark on every look. */
const PipGrid = memo(function PipGrid({ p, days, color, size, gap, dark }: { p: HistoryPart; days: Set<string>; color: string; size: number; gap: number; dark?: boolean }) {
  const kit = useKit();
  const ink = dark ? DARK_PALETTE.ink : kit.white;
  const today = localDateStr();
  const grid = useMemo(() => weeksGrid(today), [today]);
  const at = size + gap, w = 7 * at - gap, h = 5 * at - gap + 4;
  return (
    <View accessible accessibilityLabel={`${grid.flat().filter((d) => days.has(d)).length} days logged in the last 5 weeks`}>
      <Svg width={w} height={h}>
        {grid.map((wk, y) => wk.map((d, x) => d <= today && (
          <G key={d} transform={`translate(${x * at} ${y * at}) scale(${size / 24})`}>
            <Path d={PIP[p].d} fillRule={PIP[p].evenOdd ? 'evenodd' : 'nonzero'} fill={days.has(d) ? color : ink} opacity={days.has(d) ? 1 : 0.16} />
            {d === today && <Rect x={12 - (4 * 24) / size} y={24 + 24 / size} width={(8 * 24) / size} height={(2 * 24) / size} rx={24 / size} fill={ink} />}
          </G>
        )))}
      </Svg>
    </View>
  );
});

/** The card's picture: its deck art, standing in the panel and running off the bottom edge. */
function Art({ p, w, imperial, empty }: { p: HistoryPart; w: number; imperial: boolean; empty: boolean }) {
  if (empty) return <View style={{ opacity: 0.4 }}><Art p={p} w={w} imperial={imperial} empty={false} /></View>;
  if (p === 'dose') return <ArtVial w={w} f={0.62} />;
  if (p === 'water') return <ArtBottle w={w} f={0.66} />;
  if (p === 'food') return <ArtPlate w={w} f={1} />;
  return <ArtBar w={w} plates={imperial ? BAR_LB : BAR_KG} unit={imperial ? 'lb' : 'kg'} view={BAR_VIEW} />;
}
const BAR_LB = [45, 45, 45, 45], BAR_KG = [25, 25, 25, 25], BAR_VIEW: [number, number, number, number] = [148, 118, 212, 250];
const PANEL = 104;
/** The opened banner's left column: the count, its unit, the five weeks. */
const COUNT_W = 168;
const ART: Record<HistoryPart, { w: number; left: number; top: number }> = { dose: { w: 70, left: 28, top: 16 }, lift: { w: 108, left: 18, top: 12 }, food: { w: 108, left: 26, top: 22 }, water: { w: 58, left: 32, top: 12 } };

const BinderCard = memo(function BinderCard({ p, s, imperial, onPress }: { p: HistoryPart; s: Stat; imperial: boolean; onPress: (p: HistoryPart) => void }) {
  const kit = useKit();
  const { colors, accentKey } = useTheme();
  const color = partColors(accentKey)[p];
  const a = ART[p];
  const narrow = useWindowDimensions().width < 350;
  return (
    <Pressable
      onPress={() => { haptic('light'); onPress(p); }}
      accessibilityRole="button"
      accessibilityLabel={`${PART_NAME[p]}: ${s.n} ${s.unit} in 30 days, ${s.sum}. Open`}
      style={{ flexDirection: 'row', minHeight: 120, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: `${color}66`, backgroundColor: mixColor(colors.card, color, 0.07), overflow: 'hidden' }}
    >
      <View style={{ width: narrow ? PANEL - 24 : PANEL, backgroundColor: artGround(p, 0.24), overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: a.left, top: a.top }}><Art p={p} w={a.w} imperial={imperial} empty={!s.last} /></View>
        <View style={{ position: 'absolute', left: SPACE.sm, top: SPACE.sm, alignItems: 'center', gap: 2 }}>
          <Text maxFontSizeMultiplier={1} style={{ fontFamily: fonts.black, fontSize: SIZE.xl, lineHeight: 23, color: PART_ART[p] }}>{PART_RANK[p]}</Text>
          <Pip k={p} size={12} filled color={PART_ART[p]} />
        </View>
      </View>
      <View style={{ flex: 1, paddingHorizontal: SPACE.md, paddingTop: SPACE.sm }}>
        <View style={{ flexDirection: 'row', flex: 1 }}>
          <View style={{ flex: 1 }}>
            <Text {...cap1} style={{ fontSize: SIZE.md, fontFamily: fonts.bold, color: kit.white, letterSpacing: -0.2 }} numberOfLines={1}>{PART_NAME[p]}</Text>
            <Text {...cap1} style={{ fontSize: 34 /* own geometry: the card's count */, lineHeight: 36, fontFamily: fonts.extrabold, color: kit.white, letterSpacing: -1.6, ...tnum }}>{s.n}</Text>
            <Text {...cap1} style={{ fontSize: SIZE.xs, fontFamily: fonts.medium, color: colors.mutedHi }}>{s.unit} in 30 days</Text>
          </View>
          <PipGrid p={p} days={s.days} color={color} size={narrow ? 10 : 12} gap={3} />
        </View>
        <View style={{ minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderTopWidth: 1, borderTopColor: `${color}33` }}>
          <Text {...cap1} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color }}>{s.last ? shortDay(s.last.date) : 'Nothing yet'}</Text>
          <Text {...cap1} style={{ flex: 1, fontSize: SIZE.sm, color: kit.text, fontFamily: fonts.regular }} numberOfLines={1}>{s.last?.main}</Text>
          <Icon name="chevR" size={14} color={color} strokeWidth={2.4} />
        </View>
      </View>
    </Pressable>
  );
});

// ── The opened card ──────────────────────────────────────────────────────────
/** One log: its picture, its name, its figure. */
function Row({ art, left, right, sub, children }: { art: React.ReactNode; left: string; right?: string; sub?: string; children?: React.ReactNode }) {
  const kit = useKit();
  const { colors, accent } = useTheme(); // the part's colour, from PartScope
  const tint = mixColor(DARK_PALETTE.card, accent.base, 0.2); // the pictures' own dark ground, on every look
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.sm, minHeight: 64 }}>
      <View style={{ width: 66, height: 52, borderRadius: RADIUS.md, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>{art}</View>
      <View style={{ flex: 1, gap: SPACE.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm }}>
          <Text {...cap1} style={{ flex: 1, fontSize: SIZE.md, fontFamily: fonts.bold, letterSpacing: -0.2, color: kit.white }} numberOfLines={2}>{left}</Text>
          {!!right && <Text {...cap1} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: kit.text, ...tnum }}>{right}</Text>}
        </View>
        {!!sub && <Text {...cap1} style={{ fontSize: SIZE.sm, fontFamily: fonts.regular, color: colors.mutedHi }} numberOfLines={2}>{sub}</Text>}
        {children}
      </View>
    </View>
  );
}

/** BarbellLoader's bar at row size, wearing the plates of that day's top set. */
function BarMini({ plates, unit, color }: { plates: number[]; unit: 'lb' | 'kg'; color: string }) {
  let d = 0;
  const laid = plates.map((w) => { const sp = plateSpec(unit, w) ?? { thickness: 5, halfHeight: 20 }; const at = d; d += sp.thickness + 1.5; return { at, t: sp.thickness, R: sp.halfHeight }; });
  const x0 = Math.min(104, 133 - d - 8), wide = 358 - 2 * x0; // the whole bar, however much is on it
  return (
    <Svg width={60} height={46} viewBox={`${x0} 0 ${wide} 118`}>
      <Rect x={x0} y={53} width={wide} height={12} rx={3} fill={DARK_PALETTE.muted} />
      {[140, 146, 152, 158, 200, 206, 212, 218].map((x) => <Line key={x} x1={x} y1={53} x2={x} y2={65} stroke={DARK_PALETTE.borderHi} strokeWidth={1.6} />)}
      {[0, 1].map((side) => (
        <G key={side} transform={side ? 'translate(358 0) scale(-1 1)' : undefined}>
          <Rect x={134} y={44} width={6} height={30} rx={2} fill={DARK_PALETTE.mutedHi} />
          {laid.map((p, i) => <G key={i}><Rect x={133 - p.at - p.t} y={59 - p.R} width={p.t} height={p.R * 2} rx={4} fill={DARK_PALETTE.borderHi} stroke={DARK_PALETTE.muted} strokeWidth={1.6} /><Rect x={133 - p.at - p.t / 2 - 1.6} y={59 - p.R + 7} width={3.2} height={p.R * 2 - 14} rx={1.6} fill={color} /></G>)}
        </G>
      ))}
    </Svg>
  );
}

function LiftRow({ s, h, color }: { s: HistoryDay['lift'][number]; h: H; color: string }) {
  const kit = useKit();
  const { customExercises, machineSetups } = useGymSetup();
  if (s.cardio) return <Row left={cardioName(s.cardio.kind)} sub={cardioLine(s.cardio, h.imperial)} art={<Icon name="flame" size={24} color={color} strokeWidth={2} />} />;
  const unit = plateUnit(h.imperial ? 'imperial' : 'metric');
  const show = (kg: number) => roundWeight(h.imperial ? kg * LB : kg, unit);
  const top = show(Math.max(0, ...s.sets.map((x) => x.weight)));
  const reps = Math.max(0, ...s.sets.map((x) => x.reps));
  const setup = machineSetups[s.exerciseId];
  const loader = routeFor([...LIFT_EXERCISES, ...customExercises].find((e) => e.id === s.exerciseId), setup?.loader).loader;
  // Only a barbell lift is a loaded bar; the rest wear their own kit, and body weight counts its reps.
  const art = !top ? <ArtLift w={36} art={REPS} v={reps} plates={NONE} max={reps} unit={unit} />
    : loader === 'barbell' ? <BarMini plates={splitBarbell(unit, top, rememberedBar(s.exerciseId, unit, setup)).plates} unit={unit} color={color} />
    : loader === 'dumbbell' ? <ArtLift w={40} art={PAIR} v={top} plates={NONE} max={top} unit={unit} />
    : loader === 'stack' ? <ArtLift w={38} art={STACK} v={top} plates={NONE} max={Math.max(top, unit === 'lb' ? 80 : 40)} unit={unit} />
    : loader === 'assisted' ? <Pip k="lift" size={30} filled color={color} />
    : <ArtLift w={40} art={PILE} v={top} plates={splitPerSide(unit, loader === 'plates' ? top / 2 : top).plates} max={top} unit={unit} />;
  return (
    <Row left={h.exerciseName(s.exerciseId)} right={top ? `${top} ${unit}` : `${reps} ${reps === 1 ? 'rep' : 'reps'}`} art={art}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs }}>
        {s.sets.map((x, i) => ( // index key: sets have no id, and their order is the record
          <View key={i} style={{ borderRadius: RADIUS.sm, backgroundColor: `${color}24`, paddingHorizontal: SPACE.sm, paddingVertical: 2 }}>
            <Text {...cap1} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: kit.text, ...tnum }}>{fmtLiftSet(x, show)}</Text>
          </View>
        ))}
      </View>
    </Row>
  );
}
const REPS = { kind: 'reps' } as const, PAIR = { kind: 'pair' } as const, STACK = { kind: 'stack' } as const, PILE = { kind: 'pile' } as const, NONE: number[] = [];

function DayRows({ p, d, h, color }: { p: HistoryPart; d: HistoryDay; h: H; color: string }) {
  if (p === 'dose')
    return <>{d.dose.map((x) => (
      <Row key={x.id} left={x.compound} right={x.time ? time12(x.time) : undefined} sub={[x.amount ? `${x.amount} ${x.unit ?? ''}`.trim() : null, x.route, x.site && INJECTION_SITES.find((s) => s.id === x.site)?.name].filter(Boolean).join(' · ')}
        art={<VialGlyph height={44} vial={{ id: `h${x.id}`, compound: x.compound, form: 'liquid', label: '', dose: '', doseUnit: 'mcg', ml: 0, per: 10, taken: 3, opened: null, everyDays: 1, locked: true, createdAt: 0 }} />} />
    ))}</>;
  if (p === 'lift') return <>{d.lift.map((s) => <LiftRow key={s.id} s={s} h={h} color={color} />)}</>;
  if (p === 'food')
    return <>{mealsOf(d.food).map((m) => {
      const items = d.food.filter((f) => f.meal === m); const t = foodTotals(items);
      const st = [...new Set(items.map((f) => stickerFor(f.name)))].slice(0, 2);
      return <Row key={m} left={cap(m)} right={`${t.kcal.toLocaleString()} kcal`} sub={`${Math.round(t.p)} g protein · ${items.map((f) => f.name.replace(/\s*\(.*?\)/g, '')).join(', ')}`}
        art={<View style={{ flexDirection: 'row' }}>{st.map((id, i) => <View key={id} style={{ marginLeft: i ? -12 : 0 }}><Sticker id={id} size={st.length > 1 ? 36 : 44} /></View>)}</View>} />;
    })}</>;
  const w = d.water!; const goal = h.waterGoalFor(d.date) || 0;
  return w.entries.length ? (
    <>{w.entries.map((e) => <Row key={String(e.t)} left={fmtWater(e.oz, h.waterUnits)} sub={e.kind === 'coffee' ? 'Coffee' : undefined} right={new Date(e.t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} art={<DropFace width={40} height={40} frac={goal ? e.oz / goal : 1} color={color} />} />)}</>
  ) : <Row left={fmtWater(w.oz, h.waterUnits)} right={goal ? `goal ${fmtWater(goal, h.waterUnits)}` : undefined} art={<DropFace width={44} height={44} frac={goal ? w.oz / goal : 1} color={color} />} />;
}

/** Days drawn at once: two years never mount together. */
const PAGE = 8;
const monthKey = (d: string) => d.slice(0, 7);
const monthName = (k: string, today: string) => parseLocalDate(`${k}-01`).toLocaleDateString('en-US', k.slice(0, 4) === today.slice(0, 4) ? { month: 'short' } : { month: 'short', year: '2-digit' }).replace(' ', " '");

function PartWindow({ p, s, h, onClose }: { p: HistoryPart; s: Stat; h: H; onClose: () => void }) {
  const kit = useKit();
  const sheetH = useSheetHandle();
  const { colors, accentKey } = useTheme();
  const color = partColors(accentKey)[p];
  const all = useMemo(() => h.days.filter((d) => d.parts.includes(p)), [h.days, p]);
  const today = localDateStr();
  const months = useMemo(() => [...new Set(all.map((d) => monthKey(d.date)))], [all]);
  const [month, setMonth] = useState<string | null>(null);
  const [count, setCount] = useState(PAGE);
  const list = useMemo(() => (month ? all.filter((d) => monthKey(d.date) === month) : all), [all, month]);
  const T = DARK_PALETTE; // the banner is dark on every look, like the card's panel
  const { width } = useWindowDimensions();
  // The drawing stands on the banner's floor, clear of the count on its left and the X on its right.
  const art = { dose: { w: 112, right: 66, bottom: -12 }, lift: { w: 184, right: 44, bottom: -11 }, food: { w: 150, right: 62, bottom: 30 }, water: { w: 96, right: 78, bottom: -27 } }[p];
  const artW = Math.min(art.w, width - COUNT_W - 44), artLeft = Math.max(COUNT_W, width - art.right - artW);
  return (
    <Sheet onClose={onClose} top="full" handle={sheetH} surface={mixColor(colors.card, color, 0.05)}>
      <View style={{ marginHorizontal: -SPACE.lg, marginTop: -SPACE.sm, minHeight: 208, backgroundColor: artGround(p, 0.24), overflow: 'hidden', borderBottomWidth: 1.5, borderBottomColor: color }}>
        <View style={{ position: 'absolute', left: artLeft, bottom: art.bottom }}><Art p={p} w={artW} imperial={h.imperial} empty={!s.last} /></View>
        <View style={{ padding: SPACE.lg }}>
          <Text {...cap1} style={{ fontSize: SIZE.lg, fontFamily: fonts.bold, letterSpacing: -0.3, color: T.ink }}>{PART_NAME[p]}<Text style={{ fontSize: SIZE.sm, letterSpacing: 0, fontFamily: fonts.semibold, color: T.mutedHi }}>{'  '}30 days</Text></Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm }}>
            <Text maxFontSizeMultiplier={1.1} style={{ fontSize: 56 /* own geometry: the card's number, opened up */, lineHeight: 62, fontFamily: fonts.extrabold, letterSpacing: -2.4, color: T.ink, ...tnum }}>{s.n}</Text>
            <Text maxFontSizeMultiplier={1.1} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: T.text }}>{s.unit}</Text>
          </View>
          <View style={{ marginTop: SPACE.xs }}><PipGrid p={p} days={s.days} color={PART_ART[p]} size={14} gap={4} dark /></View>
        </View>
        <Pressable onPress={() => sheetH.drop(onClose)} accessibilityRole="button" accessibilityLabel="Close" hitSlop={6} style={{ position: 'absolute', right: SPACE.md, top: SPACE.md, width: 38, height: 38, borderRadius: RADIUS.md, backgroundColor: T.surface, borderWidth: 1, borderColor: T.borderHi, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="x" size={14} color={T.ink} strokeWidth={3} />
        </Pressable>
      </View>
      {/* Two years in: jump to a month instead of "Show more" over and over. */}
      {months.length > 2 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -SPACE.lg }} contentContainerStyle={{ gap: SPACE.sm, paddingHorizontal: SPACE.lg }}>
          {[null, ...months].map((m) => { const on = m === month; return (
            <Pressable key={m ?? 'latest'} onPress={() => { haptic('tick'); setMonth(m); setCount(PAGE); }} accessibilityRole="button" accessibilityLabel={m ? parseLocalDate(`${m}-01`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : 'Latest'} accessibilityState={{ selected: on }} hitSlop={4} style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, borderWidth: 1, borderColor: on ? color : kit.line, backgroundColor: on ? mixColor(colors.card, color, 0.24) : 'transparent' }}>
              <Text {...cap1} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color: on ? kit.white : colors.mutedHi }}>{m ? monthName(m, today) : 'Latest'}</Text>
            </Pressable>); })}
        </ScrollView>
      )}
      {!all.length && <Text {...cap1} style={{ fontSize: SIZE.md, fontFamily: fonts.regular, color: colors.mutedHi }}>Nothing here yet. Log {PART_NAME[p].toLowerCase()} and it lands on this card.</Text>}
      {list.slice(0, count).map((d) => (
        <View key={d.date} style={{ borderRadius: RADIUS.lg, borderWidth: 1, borderColor: `${color}30`, backgroundColor: kit.card, paddingHorizontal: SPACE.md, paddingBottom: SPACE.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 38, borderBottomWidth: 1, borderBottomColor: `${color}26` }}>
            <Text {...cap1} style={{ flex: 1, fontSize: SIZE.sm, fontFamily: fonts.bold, color }}>{shortDay(d.date)}</Text>
            <Text {...cap1} style={{ fontSize: SIZE.sm, fontFamily: fonts.semibold, color: colors.mutedHi, ...tnum }}>{p === 'water' ? waterLine(d, h) : headline(p, d, h).num}</Text>
          </View>
          <DayRows p={p} d={d} h={h} color={color} />
        </View>
      ))}
      {list.length > count && (
        <Pressable onPress={() => { haptic('tick'); setCount((n) => n + PAGE); }} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', alignItems: 'center' }}>
          <Text {...cap1} style={{ fontSize: SIZE.sm, fontFamily: fonts.bold, color }}>Show {Math.min(PAGE, list.length - count)} more days</Text>
        </Pressable>
      )}
    </Sheet>
  );
}

export function HistoryHome() {
  const h = useHistory();
  // useHistory hands back a fresh object each render; its parts are stable.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stats = useMemo(() => partStats(h), [h.days, h.exerciseName, h.waterGoalFor, h.waterUnits]);
  const [win, setWin] = useState<HistoryPart | null>(null);
  // On a short phone, or with large text, the last card runs under Kuma's corner: he steps out, as on Progress.
  const focused = useIsFocused();
  const scale = useTextScale();
  useHideMascotCorner(useWindowDimensions().height / scale < 700 && focused);
  const open = useCallback((p: HistoryPart) => setWin(p), []);
  return (
    <View style={{ gap: SPACE.md }}>
      {HISTORY_PARTS.map((p) => <BinderCard key={p} p={p} s={stats[p]} imperial={h.imperial} onPress={open} />)}
      {win && <PartScope part={win}><PartWindow p={win} s={stats[win]} h={h} onClose={() => setWin(null)} /></PartScope>}
    </View>
  );
}
