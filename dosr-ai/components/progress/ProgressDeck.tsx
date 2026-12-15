// Progress (E27, his picks 12-10: P1, the deck; cards confirmed C18). A rework, not a cleanup: "six blades
// is overkill, four at most; one centrepiece you get at a glance; tap a part to open a window; a few
// things below, not much."
//
// The centrepiece is a deck of four cards stacked edge-on (a deck you hold, not the Hand's fan). Each card
// is one area with its own drawing, native to what it measures:
//   Strength (K colour)  weekly sets stacked as plates, 5 weeks; PRs this month
//   Body     (J colour)  the weight trend line, 5 weeks; the latest photo pinned on the card
//   Fuel     (Q colour)  protein per day against the target line, 7 days; water days as drops
//   Stack    (A colour)  a 14-day pill organiser of dose days; on-schedule share; the latest blood work
// The deck turns itself, slowly (pauses on touch, never with Reduce Motion), and now and then a fifth card
// asks for a progress photo until one is taken. Under it: the photo strip, the check-in, three doors.
// Scores still come from the engine (lib/progress/score.ts); Recovery and the old shutter are gone here.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useIsFocused } from '@react-navigation/native';
import { useRouter, type Href } from 'expo-router';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { SignedImage } from '../SignedImage';
import { A, BOLD, Btn, Sheet, SheetTitle, useKit } from '../nutrition/kit';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, partColors, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useCalmMotion } from '../../lib/useCalmMotion';
import { listLayout } from '../../lib/motionAnims';
import { localDateStr, parseLocalDate } from '../../lib/dates';
import { useStack, useBodyLogs, usePrefs } from '../../lib/AppDataContext';
import { useWater } from '../../lib/water';
import { useProgress } from '../../lib/progress/useProgress';
import { DOSES_PART, dosesOnSchedule, statusWord, trendSeries, type BladeId, type BladeResult } from '../../lib/progress/score';
import { BLADE_BLURB } from '../../lib/progress/copy';
import { prsWithin, summarise } from '../../lib/liftStats';
import { CheckInSheet, KeepsFlame, PhotoSheet } from './Sheets';
import { photoAddedDay } from '../../lib/lifts';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { useSession } from '../../lib/SessionContext';
import { useProgressGrace } from '../../lib/progressGrace';

const LB = 2.20462;
type Prog = ReturnType<typeof useProgress>;
export type Area = 'strength' | 'body' | 'fuel' | 'stack';
type Slot = Area | 'photo';
const AREAS: Area[] = ['strength', 'body', 'fuel', 'stack'];
export const NAME: Record<Area, string> = { strength: 'Strength', body: 'Body', fuel: 'Fuel', stack: 'Stack' };
const STACK_BLURB = 'Doses taken on schedule over the last four weeks, and your latest blood work.';
/** The deck turns every TURN ms; a touch holds it for HOLD ms. */
const TURN = 9000;
const HOLD = 30000;
// The photo sheet slides away before the paywall comes up (two modals at once drop the second on iOS).
const MODAL_HANDOFF_MS = 450;
/** The photo card stays out of the deck for this many days after a photo. */
const PHOTO_REST_DAYS = 10;

const dayMinus = (date: string, n: number) => { const d = parseLocalDate(date); d.setDate(d.getDate() - n); return localDateStr(d); };
const pct = (v: number | null) => (v == null ? null : Math.round(v * 100));
/** "▲ 3 this week" / "Even this week": the deck's change line; the part page uses it too (E15). */
export const arrow = (d: number | null, unit = '') => (d == null || d === 0 ? 'Even this week' : `${d > 0 ? '▲' : '▼'} ${Math.abs(d)}${unit} this week`);
const shortDate = (d: string) => parseLocalDate(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

// ── Each card's numbers ──────────────────────────────────────────────────────
export type CardData = {
  id: Area;
  color: string;
  score: number | null;
  /** '/100' for a scored area; Stack reads as a share of doses on time. */
  pctScore: boolean;
  delta: number | null;
  status: string | null;
  blade: BladeResult | null;
  /** Stack only: the Health blade (blood work, blood pressure). */
  extra: BladeResult | null;
  /** Strength only: sets per week, oldest first (5 weeks), and PRs in 30 days. */
  weeks: number[];
  prs: number;
};

/** The four areas' numbers; also read by Share my week (E12). */
export function useDeck() {
  const P = useProgress();
  const { accentKey } = useTheme();
  const today = P.input.today || localDateStr();
  const pc = partColors(accentKey);
  const blade = (id: BladeId) => P.now.blades.find((b) => b.id === id) ?? null;
  const sched = useMemo(() => pct(dosesOnSchedule(P.input.doses, P.input.protocols, today)), [P.input.doses, P.input.protocols, today]);
  const weekAgo = dayMinus(today, 7);
  const schedBefore = useMemo(
    () => pct(dosesOnSchedule(P.input.doses.filter((d) => (d.date || '').slice(0, 10) <= weekAgo), P.input.protocols, weekAgo)),
    [P.input.doses, P.input.protocols, weekAgo],
  );
  const scored = (id: 'strength' | 'body' | 'fuel', part: 'lift' | 'water' | 'food'): CardData => {
    const b = blade(id);
    const s = b?.score ?? null;
    return { id, color: pc[part], score: s == null ? null : Math.round(s), pctScore: false, delta: P.blades[id], status: s == null ? null : b?.state === 'stale' ? 'Out of date' : statusWord(s), blade: b, extra: null, weeks: [], prs: 0 };
  };
  const lifts = P.input.lifts;
  const weeks = useMemo(() => Array.from({ length: 5 }, (_, k) => {
    const to = dayMinus(today, 7 * (4 - k)), from = dayMinus(to, 6);
    return lifts.filter((s) => { const d = (s.date || '').slice(0, 10); return !s.cardio && d >= from && d <= to; }).reduce((n, s) => n + (s.sets?.length || 0), 0);
  }), [lifts, today]);
  const prs = useMemo(() => prsWithin(summarise(lifts), 30, today), [lifts, today]);
  const cards: CardData[] = [
    { ...scored('strength', 'lift'), weeks, prs },
    scored('body', 'water'),
    scored('fuel', 'food'),
    {
      id: 'stack', color: pc.dose, score: sched, pctScore: true,
      delta: sched != null && schedBefore != null ? sched - schedBefore : null,
      status: sched == null ? null : sched >= 90 ? 'On schedule' : sched >= 70 ? 'Mostly' : 'Slipping',
      blade: blade('consistency'), extra: blade('health'), weeks: [], prs: 0,
    },
  ];
  return { P, today, cards };
}

// ── The drawings ─────────────────────────────────────────────────────────────
// Strength: each week's sets as a stack of plates (one plate = 8 sets), five weeks, this week lit.
function PlatesChart({ color, w, weeks }: { color: string; w: number; weeks: number[] }) {
  const kit = useKit();
  const H = 86, plate = 9, gap = 3, col = (w - 8 * 4) / 5;
  return (
    <View>
      <Svg width={w} height={H}>
        {weeks.map((sets, k) => {
          const n = Math.min(Math.ceil(sets / 8), Math.floor(H / (plate + gap)));
          const x = k * (col + 8);
          return (
            <React.Fragment key={k}>
              <Rect x={x + col / 2 - 1.5} y={0} width={3} height={H} rx={1.5} fill={kit.white} opacity={0.06} />
              {Array.from({ length: n }, (_, i) => (
                <Rect key={i} x={x} y={H - (i + 1) * (plate + gap) + gap} width={col} height={plate} rx={3} fill={color} opacity={k === 4 ? 1 : 0.42} />
              ))}
            </React.Fragment>
          );
        })}
      </Svg>
      <View style={{ flexDirection: 'row', marginTop: SPACE.xs }}>
        {weeks.map((sets, k) => (
          <Text key={k} maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ width: col + (k < 4 ? 8 : 0), fontFamily: fonts.mono, fontSize: SIZE.xs, color: k === 4 ? A.white : A.muted }}>{sets}</Text>
        ))}
      </View>
    </View>
  );
}

// Body: the weight trend over 5 weeks.
function WeightLine({ P, color, w, imperial }: { P: Prog; color: string; w: number; imperial: boolean }) {
  const kit = useKit();
  const today = P.input.today || localDateStr();
  const trend = useMemo(() => trendSeries(P.input.weights, dayMinus(today, 34), today), [P.input.weights, today]);
  const keys = Object.keys(trend).sort();
  const H = 86;
  if (keys.length < 2) return <Text style={{ height: H, fontSize: SIZE.sm, color: A.muted, fontFamily: fonts.regular, paddingTop: SPACE.lg }}>Weigh in a few mornings and your trend line draws here.</Text>;
  const vs = keys.map((k) => trend[k]);
  const lo = Math.min(...vs), hi = Math.max(...vs), span = Math.max(1, hi - lo);
  const X = (i: number) => 4 + (i * (w - 8)) / (keys.length - 1);
  const Y = (v: number) => 8 + (1 - (v - lo) / span) * (H - 16);
  const d = keys.map((k, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(trend[k]).toFixed(1)}`).join(' ');
  const shown = (kg: number) => (imperial ? kg * LB : kg).toFixed(1);
  return (
    <View>
      <Svg width={w} height={H}>
        <Line x1={0} x2={w} y1={Y(lo)} y2={Y(lo)} stroke={kit.white} strokeOpacity={0.06} />
        <Line x1={0} x2={w} y1={Y(hi)} y2={Y(hi)} stroke={kit.white} strokeOpacity={0.06} />
        <Path d={`${d} L${X(keys.length - 1)} ${H} L${X(0)} ${H} Z`} fill={color} opacity={0.1} />
        <Path d={d} stroke={color} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        <Circle cx={X(keys.length - 1)} cy={Y(vs[vs.length - 1])} r={5} fill={color} stroke={kit.bg} strokeWidth={2} />
      </Svg>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: SPACE.xs }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: A.muted }}>{shown(vs[0])} {imperial ? 'LB' : 'KG'} · 5 WK AGO</Text>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: A.white }}>{shown(vs[vs.length - 1])} NOW</Text>
      </View>
    </View>
  );
}

// Fuel: protein per day against the target line (7 days), water days as drops under it.
function ProteinBars({ P, color, w }: { P: Prog; color: string; w: number }) {
  const kit = useKit();
  const water = useWater();
  const { accentKey } = useTheme();
  const waterColor = partColors(accentKey).water;
  const today = P.input.today || localDateStr();
  const target = P.input.targets.protein;
  const days = Array.from({ length: 7 }, (_, k) => dayMinus(today, 6 - k));
  const byDay = new Map(P.input.fuel.map((f) => [f.date, f.protein]));
  const H = 70, col = (w - 6 * 6) / 7;
  const top = Math.max(target * 1.25, ...days.map((d) => byDay.get(d) || 0));
  const Y = (g: number) => H - (g / top) * H;
  return (
    <View>
      <Svg width={w} height={H}>
        {days.map((d, k) => {
          const g = byDay.get(d) || 0;
          return <Rect key={d} x={k * (col + 6)} y={Y(g)} width={col} height={Math.max(2, H - Y(g))} rx={4} fill={color} opacity={g >= target ? 1 : 0.45} />;
        })}
        <Line x1={0} x2={w} y1={Y(target)} y2={Y(target)} stroke={kit.white} strokeOpacity={0.55} strokeDasharray="4 4" />
      </Svg>
      <View style={{ flexDirection: 'row', gap: SPACE.sm, marginTop: SPACE.sm }}>
        {days.map((d) => {
          const oz = d === water.today ? water.totalOz : water.history[d] || 0;
          const goal = water.goalFor(d);
          return (
            <View key={d} style={{ width: col, alignItems: 'center' }}>
              <Icon name="droplet" size={12} color={goal && oz >= goal ? waterColor : kit.line} strokeWidth={2.2} />
            </View>
          );
        })}
      </View>
    </View>
  );
}

// Stack: a pill organiser, two rows of seven days, a lit compartment for each day a dose was taken.
function PillOrganiser({ P, color, w }: { P: Prog; color: string; w: number }) {
  const kit = useKit();
  const today = P.input.today || localDateStr();
  const dosed = useMemo(() => new Set(P.input.doses.map((d) => (d.date || '').slice(0, 10))), [P.input.doses]);
  const days = Array.from({ length: 14 }, (_, k) => dayMinus(today, 13 - k));
  const col = (w - 6 * 6) / 7;
  const compounds = [...new Set((P.input.protocols || []).flatMap((p) => (p.items || []).map((it) => it.compound)).filter(Boolean))].slice(0, 4);
  return (
    <View style={{ gap: SPACE.sm }}>
      {[0, 1].map((r) => (
        <View key={r} style={{ flexDirection: 'row', gap: SPACE.sm }}>
          {days.slice(r * 7, r * 7 + 7).map((d) => {
            const on = dosed.has(d);
            return (
              <View key={d} style={{ width: col, height: 28, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: on ? color : kit.line, backgroundColor: on ? `${color}33` : kit.bg, alignItems: 'center', justifyContent: 'center' }}>
                {on && <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: color }} />}
                {d === today && <View style={{ position: 'absolute', bottom: 2, width: 4, height: 4, borderRadius: 2, backgroundColor: kit.white }} />}
              </View>
            );
          })}
        </View>
      ))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm, marginTop: SPACE.xs }}>
        {compounds.length ? compounds.map((c) => (
          <View key={c} style={{ borderRadius: RADIUS.sm, borderWidth: 1, borderColor: `${color}55`, paddingHorizontal: SPACE.sm, paddingVertical: 2 /* own geometry: chip */ }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: kit.text }}>{c}</Text>
          </View>
        )) : <Text style={{ fontSize: SIZE.xs, color: A.muted, fontFamily: fonts.regular }}>No stack yet. Add one and this tracks your schedule.</Text>}
      </View>
    </View>
  );
}

// ── One card's face ──────────────────────────────────────────────────────────
function CardFace({ P, c, w }: { P: Prog; c: CardData; w: number }) {
  const kit = useKit();
  const { bloodworkDraws } = useStack();
  const { progressPhotos } = useBodyLogs();
  const { unitSystem } = usePrefs();
  const inner = w - 2 * SPACE.lg - 3;
  const photo = c.id === 'body' ? [...(progressPhotos || [])].sort((a, b) => (a.date < b.date ? 1 : -1))[0] : null;
  const draw = c.id === 'stack' ? [...(bloodworkDraws || [])].sort((a, b) => (a.date < b.date ? 1 : -1))[0] : null;
  const foot =
    c.id === 'strength' ? (c.prs ? `${c.prs} ${c.prs === 1 ? 'PR' : 'PRs'} in the last 30 days · one plate = 8 sets` : 'Sets per week · one plate = 8 sets') :
    c.id === 'body' ? (photo ? `Latest photo ${shortDate(photo.date)}` : 'Weight trend, last 5 weeks') :
    c.id === 'fuel' ? `Protein, 7 days · line = ${P.input.targets.protein} g · drops = water goal` :
    draw ? `Blood work ${shortDate(draw.date)}${c.extra?.score != null ? ` · ${statusWord(c.extra.score)}` : ''}` : 'Dose days, last 2 weeks';
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.color }} />
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 1.2, color: kit.white }}>{NAME[c.id].toUpperCase()}</Text>
        {!!c.status && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: c.color }}>{c.status.toUpperCase()}</Text>}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: SPACE.sm, marginTop: SPACE.sm }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: 56 /* own geometry: the card's score, its one hero */, lineHeight: 60, ...BOLD, color: c.score == null ? A.muted : kit.white, letterSpacing: -2 }}>{c.score == null ? '—' : c.score}</Text>
        <View style={{ paddingBottom: 8, flex: 1 }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.sm, color: A.muted }}>{c.score == null ? 'not tracked yet' : c.pctScore ? '% on time' : '/100'}</Text>
          {c.score != null && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: c.delta && c.delta > 0 ? c.color : A.muted }}>{arrow(c.delta, c.pctScore ? ' pts' : '')}</Text>}
        </View>
        {photo && (
          // The latest photo, pinned to the Body card like a print.
          <View style={{ width: 54, height: 68, borderRadius: RADIUS.sm, borderWidth: 2, borderColor: kit.white, overflow: 'hidden', transform: [{ rotate: '4deg' }], marginBottom: SPACE.sm }}>
            <SignedImage path={photo.dataUrl} style={{ width: '100%', height: '100%' }} contentFit="cover" />
          </View>
        )}
      </View>
      <View style={{ marginTop: SPACE.md }}>
        {c.id === 'strength' && <PlatesChart color={c.color} w={inner} weeks={c.weeks} />}
        {c.id === 'body' && <WeightLine P={P} color={c.color} w={inner} imperial={unitSystem === 'imperial'} />}
        {c.id === 'fuel' && <ProteinBars P={P} color={c.color} w={inner} />}
        {c.id === 'stack' && <PillOrganiser P={P} color={c.color} w={inner} />}
      </View>
      <View style={{ flex: 1 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, borderTopWidth: 1, borderTopColor: kit.line2, paddingTop: SPACE.sm }}>
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.xs, color: kit.text, fontFamily: fonts.regular }} numberOfLines={1}>{foot}</Text>
        <Icon name="chevR" size={14} color={A.muted} strokeWidth={2.2} />
      </View>
    </View>
  );
}

function PhotoFace() {
  const kit = useKit();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACE.md, paddingHorizontal: SPACE.md }}>
      <View style={{ width: 64, height: 64, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: kit.line, backgroundColor: kit.tile, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="camera" size={28} color={kit.white} strokeWidth={2} />
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, ...BOLD, color: kit.white, textAlign: 'center' }}>Take pictures to track your progress</Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: kit.text, fontFamily: fonts.regular, textAlign: 'center' }}>Same spot, same light, once a week. A photo shows what the scale misses.</Text>
      <KeepsFlame />
    </View>
  );
}

// ── The deck ─────────────────────────────────────────────────────────────────
const TAB = 44; // tap-sized (44 pt): how much of each card behind shows above the one in front
const FACE = 300;

function Deck({ P, cards, photoDue, paused, locked, onOpen, onPhoto }: { P: Prog; cards: CardData[]; photoDue: boolean; paused: boolean; locked?: boolean; onOpen: (id: Area) => void; onPhoto: () => void }) {
  const kit = useKit();
  const { width } = useWindowDimensions();
  const W = Math.min(width, 480) - 32;
  const calm = useCalmMotion();
  const focused = useIsFocused();
  const slots: Slot[] = useMemo(() => (photoDue ? [...AREAS, 'photo'] : AREAS), [photoDue]);
  const [order, setOrder] = useState<Slot[]>(slots);
  // The photo card comes and goes with photoDue; the rest keep their order.
  useEffect(() => {
    setOrder((o) => {
      const kept = o.filter((s) => slots.includes(s));
      return [...kept, ...slots.filter((s) => !kept.includes(s))];
    });
  }, [slots]);
  const heldUntil = useRef(0);
  const hold = () => { heldUntil.current = Date.now() + HOLD; };
  // The slow turn: every TURN ms, unless touched lately, off screen, or Reduce Motion is on.
  useEffect(() => {
    if (calm || !focused || paused) return;
    const id = setInterval(() => { if (Date.now() >= heldUntil.current) setOrder((o) => [...o.slice(1), o[0]]); }, TURN);
    return () => clearInterval(id);
  }, [calm, focused, paused]);
  const toFront = (s: Slot) => { hold(); haptic('tick'); setOrder((o) => [s, ...o.filter((k) => k !== s)]); };
  const x = useSharedValue(0);
  const swiped = () => { hold(); haptic('tick'); setOrder((o) => [...o.slice(1), o[0]]); };
  const swipe = Gesture.Pan()
    .activeOffsetX([-14, 14])
    .failOffsetY([-10, 10]) // a scroll stays a scroll
    .onBegin(() => { runOnJS(hold)(); })
    .onUpdate((e) => { x.value = e.translationX; })
    .onEnd((e) => {
      if (Math.abs(e.translationX) > 70) x.value = withTiming(Math.sign(e.translationX) * W, { duration: 160 }, () => { runOnJS(swiped)(); });
      else x.value = withSpring(0);
    });
  const topStyle = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, Math.abs(x.value) / W), transform: [{ translateX: x.value }, { rotate: `${x.value / 60}deg` }] }));
  const byId = (id: Area) => cards.find((c) => c.id === id)!;
  const behind = order.slice(1, 4).reverse(); // at most three tabs show, farthest first
  const top = order[0];
  // The flung card has faded out; the new front card comes in centred once it has mounted (no snap-back flash).
  useEffect(() => { x.value = 0; }, [top, x]);
  const layout = calm ? undefined : listLayout();
  const color = (s: Slot) => (s === 'photo' ? kit.line : byId(s).color);
  return (
    <View style={{ height: FACE + TAB * 3 }}>
      {behind.map((s, k) => {
        const depth = behind.length - k; // 3 = farthest
        const c = s === 'photo' ? null : byId(s);
        return (
          <Animated.View key={s} layout={layout} style={{ position: 'absolute', left: depth * 8, right: depth * 8, top: (3 - depth) * TAB, height: FACE }}>
            <Pressable
              onPress={() => toFront(s)}
              feel="dim"
              accessibilityRole="button"
              accessibilityLabel={c ? `${NAME[c.id]} ${c.score ?? 'not tracked'}. Bring to front` : 'Progress photo. Bring to front'}
              style={{ flex: 1, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: s === 'photo' ? kit.line : `${color(s)}66`, backgroundColor: kit.card, paddingHorizontal: SPACE.lg }}
            >
              <View style={{ height: TAB, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                {c ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.color }} /> : <Icon name="camera" size={12} color={kit.white} strokeWidth={2.2} />}
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 1, color: kit.text }}>{c ? NAME[c.id].toUpperCase() : 'TAKE A PHOTO'}</Text>
                {c && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.sm, ...BOLD, color: c.score == null ? A.muted : kit.white }}>{c.score ?? '—'}{c.pctScore && c.score != null ? '%' : ''}</Text>}
              </View>
            </Pressable>
          </Animated.View>
        );
      })}
      <GestureDetector gesture={swipe}>
        <Animated.View key={top} layout={layout} style={[{ position: 'absolute', left: 0, right: 0, top: TAB * 3, height: FACE }, topStyle]}>
          <Pressable
            onPress={() => { hold(); haptic('light'); if (top === 'photo') onPhoto(); else onOpen(top); }}
            accessibilityRole="button"
            accessibilityHint="Swipe sideways for the next card"
            accessibilityLabel={top === 'photo' ? 'Take pictures to track your progress' : `${NAME[top]}: ${byId(top).score ?? 'not tracked yet'}${byId(top).score == null ? '' : byId(top).pctScore ? ' percent on time' : ' of 100'}. ${locked ? 'Opening it is part of Pro' : 'Open'}`}
            style={{ flex: 1, borderRadius: RADIUS.lg, borderWidth: 1.5, borderColor: color(top), backgroundColor: kit.card, padding: SPACE.lg }}
          >
            {top === 'photo' ? <PhotoFace /> : <CardFace P={P} c={byId(top)} w={W} />}
          </Pressable>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

// ── The window: one area, opened ─────────────────────────────────────────────
function AreaWindow({ c, onClose }: { c: CardData; onClose: () => void }) {
  const kit = useKit();
  const router = useRouter();
  // Stack is doses: of the consistency blend it shows only the doses part (the card's own number), then
  // the blood-work parts; days logged and check-ins aren't doses (E15).
  const parts = c.id === 'stack'
    ? [...(c.blade?.parts ?? []).filter((p) => p.label === DOSES_PART), ...(c.extra?.parts ?? [])]
    : (c.blade?.parts ?? []);
  const go = (id: BladeId) => { onClose(); router.push(`/more/blade?id=${id}` as Href); };
  return (
    <Sheet onClose={onClose} top="half">
      <SheetTitle title={NAME[c.id]} sub={c.score == null ? 'Not tracked yet' : `${c.score}${c.pctScore ? '% on time' : '/100'} · ${c.status} · ${arrow(c.delta, c.pctScore ? ' pts' : '')}`} onClose={onClose} />
      <Text style={{ fontSize: SIZE.sm, color: kit.text, fontFamily: fonts.regular, lineHeight: 19 }}>{c.id === 'stack' ? STACK_BLURB : BLADE_BLURB[c.id]}</Text>
      {parts.map((p) => (
        <View key={p.label} style={{ gap: SPACE.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: SIZE.sm, ...BOLD, color: kit.white }}>{p.label}</Text>
            <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.sm, color: kit.white }}>{Math.round(p.score)}</Text>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: kit.tile, overflow: 'hidden' }}>
            <View style={{ width: `${Math.max(2, Math.min(100, p.score))}%`, height: 8, borderRadius: 4, backgroundColor: c.color }} />
          </View>
        </View>
      ))}
      {c.score == null && !!(c.blade?.invite || c.extra?.invite) && <Text style={{ fontSize: SIZE.sm, ...BOLD, color: c.color }}>{c.blade?.invite || c.extra?.invite}</Text>}
      {!!c.blade?.note && <Text style={{ fontSize: SIZE.xs, color: A.muted, fontFamily: fonts.regular }}>{c.blade.note}</Text>}
      {c.id === 'stack' ? (
        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          <Btn kind="secondary" size="md" flex={1} label="Doses on time" onPress={() => go('consistency')} />
          <Btn kind="secondary" size="md" flex={1} label="Blood work" onPress={() => go('health')} />
        </View>
      ) : (
        <Btn kind="secondary" size="md" label="Open the full page" onPress={() => go(c.id as BladeId)} />
      )}
    </Sheet>
  );
}

// ── Under the deck: the photo strip ──────────────────────────────────────────
function Shot({ path, label }: { path: string; label: string }) {
  const kit = useKit();
  return (
    <View style={{ flex: 1, gap: SPACE.sm }}>
      <SignedImage path={path} style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: RADIUS.md, backgroundColor: kit.tile }} contentFit="cover" />
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: A.muted }}>{label}</Text>
    </View>
  );
}

function PhotoStrip({ onAdd }: { onAdd: () => void }) {
  const kit = useKit();
  const { progressPhotos } = useBodyLogs();
  const photos = useMemo(() => [...(progressPhotos || [])].sort((a, b) => (a.date < b.date ? -1 : 1)), [progressPhotos]);
  const last = photos[photos.length - 1];
  if (!last)
    return (
      <Pressable onPress={() => { haptic('light'); onAdd(); }} accessibilityRole="button" accessibilityLabel="Take your first progress photo" style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: kit.line, borderStyle: 'dashed', backgroundColor: kit.card, padding: SPACE.md }}>
        <View style={{ width: 52, height: 64, borderRadius: RADIUS.md, backgroundColor: kit.tile, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="camera" size={20} color={kit.white} strokeWidth={2} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: SIZE.md, ...BOLD, color: kit.white }}>Take your first photo</Text>
          <Text style={{ fontSize: SIZE.xs, color: kit.text, fontFamily: fonts.regular }}>{"In four weeks it's the one you compare against."}</Text>
          <KeepsFlame style={{ justifyContent: 'flex-start', marginTop: SPACE.xs }} />
        </View>
      </Pressable>
    );
  // "Then": the photo nearest four weeks before the latest (never the latest itself).
  const aim = parseLocalDate(last.date).getTime() - 28 * 864e5;
  const then = photos.filter((p) => p.id !== last.id).sort((a, b) => Math.abs(parseLocalDate(a.date).getTime() - aim) - Math.abs(parseLocalDate(b.date).getTime() - aim))[0];
  return (
    <Pressable onPress={() => { haptic('light'); onAdd(); }} accessibilityRole="button" accessibilityLabel="Your photos, then and now. Open" style={{ borderRadius: RADIUS.lg, borderWidth: 1, borderColor: kit.line2, backgroundColor: kit.card, padding: SPACE.md, gap: SPACE.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={{ flex: 1, fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 1, color: A.muted }}>{then ? 'THEN AND NOW' : 'YOUR FIRST PHOTO'}</Text>
        <Icon name="chevR" size={14} color={A.muted} strokeWidth={2.2} />
      </View>
      <View style={{ flexDirection: 'row', gap: SPACE.md }}>
        {then ? <Shot path={then.dataUrl} label={`THEN · ${shortDate(then.date).toUpperCase()}`} /> : (
          <View style={{ flex: 1, aspectRatio: 3 / 4, borderRadius: RADIUS.md, borderWidth: 1, borderStyle: 'dashed', borderColor: kit.line, alignItems: 'center', justifyContent: 'center', padding: SPACE.md }}>
            <Text style={{ fontSize: SIZE.xs, color: A.muted, fontFamily: fonts.regular, textAlign: 'center' }}>Your next one lands here, next to the first.</Text>
          </View>
        )}
        <Shot path={last.dataUrl} label={`NOW · ${shortDate(last.date).toUpperCase()}`} />
      </View>
    </Pressable>
  );
}

// ── Free account (E3, his call C7, 12-12): "we don't tell them it's locked; when they click on it they
// find out." No lock on the tab. Opened, the header and the deck show their own data; under the deck one
// plain Pro card (the Labs › Bloodwork locked card, in this screen's kit) says what Pro adds and opens the
// shared paywall, where the price is. The rest of the page sits dimmed under it, untouchable, so they see
// what they'd get. Logs stay free (History); a photo from the deck's photo card still works, and the
// weekly check-in stays free above this card (E7, his C10/C11).
function ProgressLocked({ onUnlock }: { onUnlock: () => void }) {
  const kit = useKit();
  return (
    <View style={{ alignItems: 'center', borderRadius: RADIUS.lg, borderWidth: 1, borderColor: kit.line2, backgroundColor: kit.card, paddingTop: SPACE.xl, paddingHorizontal: SPACE.lg, paddingBottom: SPACE.lg }}>
      <View style={{ width: 44, height: 44, borderRadius: RADIUS.md, backgroundColor: `${kit.accent}14`, borderWidth: 1, borderColor: `${kit.accent}66`, alignItems: 'center', justifyContent: 'center', marginBottom: SPACE.md }}>
        <Icon name="lock" size={SIZE.lg} color={kit.accent} />
      </View>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 1.1, color: kit.accent }}>PRO</Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.lg, ...BOLD, color: kit.white, letterSpacing: -0.3, textAlign: 'center', marginTop: SPACE.xs }}>Progress is part of Pro</Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: kit.text, fontFamily: fonts.regular, lineHeight: 19, textAlign: 'center', marginTop: SPACE.sm, maxWidth: 300 }}>
        Each area opened up with what moved this week. Compare your photos then and now.
      </Text>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: A.muted, fontFamily: fonts.regular, textAlign: 'center', marginTop: SPACE.sm }}>
        Everything you log stays free in History.
      </Text>
      <Btn kind="primary" size="lg" label="Unlock with Pro" onPress={onUnlock} style={{ alignSelf: 'stretch', marginTop: SPACE.lg }} />
    </View>
  );
}

// ── The screen ───────────────────────────────────────────────────────────────
export function ProgressHome() {
  const kit = useKit();
  const router = useRouter();
  // Free = known and not Pro (past the 7-day trial, no subscription). While the entitlement is still
  // loading the full page shows, so a subscriber never sees the Pro card flash on a cold start.
  // No session = an email sign-up still waiting on its link (day 0, trial not started yet): never locked
  // (same guard as onboarding's Pro rows).
  const { isPro, entitlementsKnown, presentPaywall } = useRevenueCat();
  const { session } = useSession();
  // A 1.0.x account (Progress was free there) keeps it open 7 more days from its first 1.1 open (C12).
  const grace = useProgressGrace();
  const locked = entitlementsKnown && !isPro && !!session && !grace.active;
  const unlock = () => presentPaywall('default', { placement: 'progress' });
  const unlockFromCard = () => presentPaywall('default', { placement: 'progress_card' });
  const { progressPhotos } = useBodyLogs();
  const { P, today, cards } = useDeck();
  const [win, setWin] = useState<Area | null>(null);
  const [checkin, setCheckin] = useState(false);
  // Free: the photo card takes and saves a photo; the time-lapse (then and now) is Pro (D10, C21).
  const [photoSheet, setPhotoSheet] = useState(false);
  // Compare waits for the sheet to slide away; decided when it fires (a purchase mid-sheet opens the time-lapse).
  const handoff = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lockedNow = useRef(false);
  useEffect(() => { lockedNow.current = locked; }, [locked]);
  useEffect(() => () => { if (handoff.current) clearTimeout(handoff.current); }, []);
  const lastCheck = P.checkins[P.checkins.length - 1];
  // The photo card rests from the day the last photo was ADDED (C25), not the day in it.
  const lastPhoto = (progressPhotos || []).reduce((m, p) => { const d = photoAddedDay(p); return d > m ? d : m; }, '');
  const photoDue = !lastPhoto || lastPhoto < dayMinus(today, PHOTO_REST_DAYS);
  const photos = () => router.push('/more/progress-photos' as Href);
  // The weekly check-in is free (C10): for a free account it sits above the Pro card, not dimmed under it.
  const checkInRow = (
    <Pressable onPress={() => { haptic('light'); setCheckin(true); }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: P.checkedInThisWeek ? kit.line2 : `${kit.accent}66`, backgroundColor: P.checkedInThisWeek ? kit.card : `${kit.accent}14`, padding: SPACE.md }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 1, color: P.checkedInThisWeek ? A.muted : kit.accent }}>{P.checkedInThisWeek ? 'CHECKED IN THIS WEEK' : 'WEEKLY CHECK-IN · 30 SEC'}</Text>
        <Text style={{ fontSize: SIZE.sm, color: kit.text, fontFamily: fonts.regular, marginTop: 2 }}>{P.checkedInThisWeek ? 'Tap to update it.' : 'Weight, waist, a photo, how the week felt.'}</Text>
      </View>
      <Text style={{ fontSize: SIZE.sm, ...BOLD, color: P.checkedInThisWeek ? A.muted : kit.accent }}>{P.checkedInThisWeek ? 'Edit' : 'Start ›'}</Text>
    </Pressable>
  );
  const doors: { l: string; icon: React.ComponentProps<typeof Icon>['name']; go: Href }[] = [
    { l: 'Timeline', icon: 'clock', go: '/more/progress-timeline' as Href },
    { l: 'Photos', icon: 'camera', go: '/more/progress-photos' as Href },
    { l: 'Share', icon: 'share', go: '/more/progress-share' as Href },
  ];
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: SPACE.md, paddingBottom: 172 /* own geometry: clears the tab bar */, gap: SPACE.lg }} showsVerticalScrollIndicator={false}>
        <View>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 1.1, color: A.muted }}>{"HOW YOU'RE IMPROVING"}</Text>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, ...BOLD, color: kit.white, letterSpacing: -0.8 }}>Progress</Text>
        </View>

        {/* Free: a tap on an area card is the "click on it": the paywall, not the window. */}
        {P.hydrated ? <Deck P={P} cards={cards} photoDue={photoDue} paused={!!win || checkin || photoSheet} locked={locked} onOpen={locked ? unlockFromCard : setWin} onPhoto={locked ? () => { if (handoff.current) clearTimeout(handoff.current); setPhotoSheet(true); } : photos} /> : <View style={{ height: FACE + TAB * 3 }} />}

        {locked && checkInRow}

        {locked && <ProgressLocked onUnlock={unlock} />}

        {/* Free: what Pro adds, dimmed. Its own rows take no taps and are hidden from screen readers; a tap
            anywhere on it opens the paywall ("when they click on it they find out"). Always mounted, so the
            lock flipping (a purchase, the trial ending) never resets the scroll. */}
        <Pressable onPress={unlock} disabled={!locked} feel="none" accessible={false}>
          <View
            pointerEvents={locked ? 'none' : 'auto'}
            accessibilityElementsHidden={locked}
            importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'}
            style={{ gap: SPACE.lg, opacity: locked ? 0.28 : 1 }}
          >
          <PhotoStrip onAdd={photos} />

          {!locked && checkInRow}

        <View style={{ flexDirection: 'row', gap: SPACE.sm }}>
          {doors.map((d) => (
            <Pressable key={d.l} onPress={() => { haptic('light'); router.push(d.go); }} accessibilityRole="button" style={{ flex: 1, alignItems: 'center', gap: SPACE.sm, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: kit.line2, backgroundColor: kit.card, paddingVertical: SPACE.md }}>
              <Icon name={d.icon} size={18} color={kit.white} strokeWidth={2} />
              <Text style={{ fontSize: SIZE.xs, ...BOLD, color: kit.text }}>{d.l}</Text>
            </Pressable>
          ))}
        </View>
        </View>
        </Pressable>
      </ScrollView>

      {win && <AreaWindow c={cards.find((c) => c.id === win)!} onClose={() => setWin(null)} />}
      {checkin && (
        <CheckInSheet
          last={lastCheck}
          editing={P.checkedInThisWeek ? lastCheck : undefined}
          onSave={(c) => { P.saveCheckIn(c); setCheckin(false); }}
          onClose={() => setCheckin(false)}
        />
      )}
      {photoSheet && <PhotoSheet onCompare={() => { if (handoff.current) clearTimeout(handoff.current); handoff.current = setTimeout(() => (lockedNow.current ? unlock() : photos()), MODAL_HANDOFF_MS); }} onClose={() => setPhotoSheet(false)} />}
    </SafeAreaView>
  );
}
