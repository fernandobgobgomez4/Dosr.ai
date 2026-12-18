// The shutter (Progress tab v2, lab J2uxcDu3iNVnoMh6omFrrD): six leaves, one per
// part of your health, each opening from the hub to its score. Constant 5px gaps
// with a gentle twist, solid fills that deepen with the score, a bright edge for
// the score, a thin line for last week, an amber edge on the focus blade, a tag
// outside each leaf, and the lens in the middle (overall score ring, aperture
// ticks, dark glass). Taps open that part's page.
import React from 'react';
import Animated, { FadeIn } from 'react-native-reanimated';
import { MOTION } from '../../lib/motion';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, G, Line, Path, RadialGradient, Stop, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../../lib/ThemeContext';
import { useCalmMotion } from '../../lib/useCalmMotion';
import { fonts, MUTED_ACCENT, partAccents, type AccentKey, DARK_PALETTE } from '../../lib/theme';
import { BLADE_ORDER, statusWord, type BladeId, type BladeResult } from '../../lib/progress/score';

export const BLADE_NAME: Record<BladeId, string> = { body: 'Body', strength: 'Strength', fuel: 'Fuel', recovery: 'Recovery', consistency: 'Consistency', health: 'Health' };
/** Muted versions of the domain colours (his call 11-05: "like the accent colours, just more serious"). Since E20 the
 *  domain owns its colour: Strength = lift, Fuel = food, Body = water, and Consistency (doses on time) = dose, so no blade
 *  follows the user's accent and a Violet or any other accent can't collide with one. Recovery keeps Violet. */
export const bladeColor = (id: BladeId, _em: string, accentKey: AccentKey) => {
  const p = partAccents(accentKey);
  return { body: MUTED_ACCENT[p.water], strength: MUTED_ACCENT[p.lift], fuel: MUTED_ACCENT[p.food], recovery: MUTED_ACCENT.violet, consistency: MUTED_ACCENT[p.dose], health: '#b9c0cc' }[id];
};

// Geometry in a 440×330 box (scaled to the screen width). 440 wide, not 400:
// the side tags ran off the edge ("Consistency", "12 OUT OF DATE", 11-09).
const VW = 440, VH = 330, CX = 220, CY = 168, R0 = 46, R1 = 108, SKEW = 14, GAP_PX = 5, RL = 128;
const pt = (a: number, r: number): [number, number] => { const t = ((a - 90) * Math.PI) / 180; return [CX + r * Math.cos(t), CY + r * Math.sin(t)]; };
const sk = (r: number) => (SKEW * (R1 - r)) / (R1 - R0);
const gd = (r: number) => ((GAP_PX / 2) / r) * (180 / Math.PI);
const f2 = (p: [number, number]) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
function leaf(b0: number, b1: number, rOut: number) {
  const L = (r: number) => b0 + sk(r) + gd(r), Rt = (r: number) => b1 + sk(r) - gd(r), steps = 8;
  let d = `M${f2(pt(L(rOut), rOut))} A${rOut},${rOut} 0 0 1 ${f2(pt(Rt(rOut), rOut))}`;
  for (let i = 1; i <= steps; i++) { const r = rOut - ((rOut - R0) * i) / steps; d += ` L${f2(pt(Rt(r), r))}`; }
  d += ` A${R0},${R0} 0 0 0 ${f2(pt(L(R0), R0))}`;
  for (let i = steps - 1; i >= 0; i--) { const r = rOut - ((rOut - R0) * i) / steps; d += ` L${f2(pt(L(r), r))}`; }
  return d + ' Z';
}
const arc = (b0: number, b1: number, r: number) => `M${f2(pt(b0 + sk(r) + gd(r), r))} A${r},${r} 0 0 1 ${f2(pt(b1 + sk(r) - gd(r), r))}`;
/** Opaque mix so leaves are crisp solids, not translucent haze. */
export function mixHex(c: string, base: string, t: number) {
  const h = (x: string) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  if (!/^#[0-9a-f]{6}$/i.test(c)) return c;
  const A = h(c), B = h(base);
  return '#' + A.map((v, i) => Math.round(B[i] + (v - B[i]) * t).toString(16).padStart(2, '0')).join('');
}

export function Shutter({
  blades,
  change,
  focus,
  overall,
  open,
  onPress,
  size,
  still,
  card,
}: {
  blades: BladeResult[];
  change: Partial<Record<BladeId, number | null>>;
  focus: BladeId | null;
  overall: number | null;
  open: number;
  onPress: (id: BladeId) => void;
  /** Fixed width (share card); default fills the screen. */
  size?: number;
  /** Skip the opening animation (share card capture). */
  still?: boolean;
  /** Share card: always dark, and tags hidden unless asked for. */
  card?: { tags: boolean };
}) {
  const { colors, themeKey, accentKey } = useTheme();
  const light = (themeKey === 'light' || themeKey === 'paper') && !card; // E9: Paper takes the light lens
  const ink = light ? colors.text : '#fff', base = light ? '#ffffff' : '#0b0b0e';
  const { width } = useWindowDimensions();
  const w = size ?? Math.min(width - 32, 420), h = (w * VH) / VW;
  // Opening: one fade-and-settle on mount, run on the UI thread (C6 #19). It used to re-render the
  // whole SVG from JS ~60 times while the tab mounted. Held still for Reduce Motion / Low Power.
  const calm = useCalmMotion();
  const entering = still || calm ? undefined : FadeIn.duration(MOTION.duration.slow);

  const rr = R0 - 6;
  const ov = overall == null ? 0 : overall;
  const ringEnd = (() => { const t = ((Math.min(99.9, ov) * 3.6 - 90) * Math.PI) / 180; return [CX + rr * Math.cos(t), CY + rr * Math.sin(t)]; })();

  return (
    <Animated.View entering={entering} style={{ width: w, height: h, alignSelf: 'center' }}>
      <Svg width={w} height={h} viewBox={`0 0 ${VW} ${VH}`}>
        <Defs>
          <RadialGradient id="lens" cx="50%" cy="38%" r="65%">
            <Stop offset="0" stopColor={light ? '#ffffff' : '#1c1c23'} />
            <Stop offset="0.7" stopColor={light ? '#f2f2f4' : '#0b0b0e'} />
            <Stop offset="1" stopColor={light ? '#e7e7ea' : '#060608'} />
          </RadialGradient>
        </Defs>
        <Circle cx={CX} cy={CY} r={R1 + 7} fill="none" stroke={colors.sub} strokeWidth={1} />
        {BLADE_ORDER.map((id, k) => {
          const b = blades.find((x) => x.id === id)!;
          const a0 = k * 60, a1 = (k + 1) * 60, c = bladeColor(id, colors.em, accentKey);
          const on = b.state !== 'off' && b.score != null;
          const s = on ? b.score! : 0;
          const rf = R0 + (R1 - R0) * (s / 100);
          const d = change[id];
          const rp = on && d != null && d !== 0 ? R0 + (R1 - R0) * ((b.score! - d) / 100) : null;
          return (
            <G key={id} onPress={() => onPress(id)} opacity={b.state === 'stale' ? 0.55 : 1}>
              <Path d={leaf(a0, a1, R1)} fill={light ? '#ececef' : '#111115'} stroke={colors.border} strokeWidth={1} />
              {rf > R0 + 1 && <Path d={leaf(a0, a1, rf)} fill={mixHex(c, base, 0.22 + 0.3 * (b.score! / 100))} stroke={c} strokeOpacity={0.45} strokeWidth={1} />}
              {rf > R0 + 1 && <Path d={arc(a0, a1, rf)} fill="none" stroke={c} strokeWidth={2.2} />}
              {rp != null && <Path d={arc(a0 + 8, a1 - 8, rp)} fill="none" stroke={ink} strokeOpacity={0.5} strokeWidth={1} />}
              {focus === id && <Path d={arc(a0, a1, R1 + 7)} fill="none" stroke={colors.amber} strokeWidth={2} strokeLinecap="round" />}
            </G>
          );
        })}
        {/* the lens */}
        <Circle cx={CX} cy={CY} r={R0 - 1} fill={card ? '#0b0b0e' : colors.bg} stroke={colors.border} />
        <Circle cx={CX} cy={CY} r={rr} fill="none" stroke={colors.sub} strokeWidth={3} />
        {ov > 0.5 && <Path d={`M${CX},${CY - rr} A${rr},${rr} 0 ${ov > 50 ? 1 : 0} 1 ${ringEnd[0].toFixed(2)},${ringEnd[1].toFixed(2)}`} fill="none" stroke={colors.em} strokeWidth={3} strokeLinecap="round" />}
        {Array.from({ length: 48 }, (_, i) => { // index key: static list (ticks)
          const t = (i * 7.5 * Math.PI) / 180, r1 = rr - 5, r2 = rr - (i % 4 === 0 ? 9 : 7);
          return <Line key={i} x1={CX + r1 * Math.sin(t)} y1={CY - r1 * Math.cos(t)} x2={CX + r2 * Math.sin(t)} y2={CY - r2 * Math.cos(t)} stroke={ink} strokeOpacity={i % 4 === 0 ? 0.22 : 0.09} strokeWidth={1} />;
        })}
        <Circle cx={CX} cy={CY} r={rr - 11} fill="url(#lens)" stroke={ink} strokeOpacity={0.06} />
        {/* tags */}
        {(!card || card.tags) && BLADE_ORDER.map((id, k) => {
          const b = blades.find((x) => x.id === id)!;
          const [lx, ly] = pt(k * 60 + 30, RL);
          const anchor = lx > CX + 12 ? 'start' : lx < CX - 12 ? 'end' : 'middle';
          const yName = ly < CY - 20 ? ly - 14 : ly > CY + 20 ? ly + 8 : ly - 3;
          const on = b.state !== 'off' && b.score != null;
          const word = !on ? (b.state === 'off' ? 'NOT TRACKED' : '') : focus === id ? 'FOCUS' : b.state === 'stale' ? 'OUT OF DATE' : statusWord(b.score!).toUpperCase();
          const wordColor = !on ? colors.muted : focus === id || b.state === 'stale' ? colors.amber : b.score! >= 70 ? colors.em : colors.mutedHi;
          return (
            <G key={id} onPress={() => onPress(id)}>
              <SvgText x={lx} y={yName} textAnchor={anchor} fontFamily={fonts.semibold} fontSize={11.5} fill={card ? '#dcdce0' : colors.text}>{BLADE_NAME[id]}</SvgText>
              {/* Number and word as two texts placed by hand: a TSpan dx under an
                  end anchor is laid out wrong on device, and the word ran into the
                  number (11-09). Mono glyphs are 0.6 em, so widths are exact. */}
              {(() => {
                const num = on ? String(Math.round(b.score!)) : '—';
                const numW = num.length * 14 * 0.6, wordW = word.length * 9 * 0.6, gap = word ? 5 : 0;
                const total = numW + gap + wordW;
                const x0 = anchor === 'start' ? lx : anchor === 'end' ? lx - total : lx - total / 2;
                return (
                  <>
                    <SvgText x={x0} y={yName + 16} textAnchor="start" fontFamily={fonts.mono} fontSize={14} fontWeight="700" fill={ink}>{num}</SvgText>
                    {!!word && <SvgText x={x0 + numW + gap} y={yName + 16} textAnchor="start" fontFamily={fonts.mono} fontSize={9} fill={wordColor}>{word}</SvgText>}
                  </>
                );
              })()}
            </G>
          );
        })}
      </Svg>
      <View style={[styles.center, { top: (h * CY) / VH }]} pointerEvents="none">
        {overall != null ? (
          <>
            <Text style={[styles.num, { color: ink }]}>{overall}<Text style={[styles.sup, { color: card ? DARK_PALETTE.mutedHi : colors.mutedHi }]}>/100</Text></Text>
            <Text style={[styles.word, { color: colors.em }]}>{statusWord(overall).toUpperCase()}</Text>
          </>
        ) : (
          <>
            <Text style={[styles.num, { fontSize: 20 /* own geometry: inside the lens */, color: ink }]}>{open}/6</Text>
            <Text style={[styles.word, { color: colors.mutedHi }]}>{open ? 'OPENING' : 'CLOSED'}</Text>
          </>
        )}
      </View>
    </Animated.View>
  );
}

/** A mini shutter with one leaf lit to its score: each metric's own icon. */
/** `card`: drawn on the always-dark share card, so it reads the static dark palette C, not the theme (C6 #23). */
export function BladeGlyph({ id, score, size = 22, card }: { id: BladeId; score: number | null; size?: number; card?: boolean }) {
  const { colors: theme, accentKey } = useTheme();
  const colors = card ? { ...theme, card: DARK_PALETTE.card, sub: DARK_PALETTE.sub } : theme;
  const k = BLADE_ORDER.indexOf(id), c = bladeColor(id, colors.em, accentKey);
  const P = (a: number, r: number): [number, number] => { const t = ((a - 90) * Math.PI) / 180; return [50 + r * Math.cos(t), 50 + r * Math.sin(t)]; };
  const r0 = 15, r1 = 47, skw = 16, gp = 5;
  const sk2 = (r: number) => (skw * (r1 - r)) / (r1 - r0);
  const path = (a0: number, a1: number, ro: number) => { const o0 = P(a0 + sk2(ro), ro), o1 = P(a1 + sk2(ro), ro), i1 = P(a1 + skw, r0), i0 = P(a0 + skw, r0); return `M${f2(o0)} A${ro},${ro} 0 0 1 ${f2(o1)} L${f2(i1)} A${r0},${r0} 0 0 0 ${f2(i0)} Z`; };
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {[0, 1, 2, 3, 4, 5].map((j) => {
        const a0 = j * 60 + gp, a1 = (j + 1) * 60 - gp;
        return (
          <G key={j}>
            <Path d={path(a0, a1, r1)} fill={j === k ? colors.card : colors.sub} stroke={j === k ? c : 'none'} strokeOpacity={0.55} strokeWidth={2} />
            {j === k && score != null && score > 0 && <Path d={path(a0, a1, r0 + ((r1 - r0) * score) / 100)} fill={c} />}
          </G>
        );
      })}
    </Svg>
  );
}

// num, sup and word sit inside the lens (R0 in the 440-wide viewBox), so their sizes are own geometry.
const styles = StyleSheet.create({
  center: { position: 'absolute', left: 0, right: 0, alignItems: 'center', transform: [{ translateY: -20 }] },
  num: { fontFamily: fonts.mono, fontSize: 25, fontWeight: '700', letterSpacing: -1 }, // colour: `ink` where it renders
  sup: { fontFamily: fonts.mono, fontSize: 9, fontWeight: '500', letterSpacing: 0 }, // colour: mutedHi where it renders (E9)
  word: { fontFamily: fonts.mono, fontSize: 9.5, letterSpacing: 0.8, marginTop: 2 },
});
