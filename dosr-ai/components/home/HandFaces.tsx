// The food and water cards' faces (Fernando 11-18, lab UjoWUB1B3mEtEQfNBKzV1n: "Arcs" + "Rising").
//
//   PlateFace — one plate. Three arcs on the rim, one per macro (protein, carbs, fat), each filling
//     along its own third toward today's target and never past full. The middle names what to eat
//     next: the macro furthest behind (as a share of its target) and the grams left; protein wins a
//     near-tie because it's the one people miss. All three hit = a tick.
//   DropFace — the app's water drop (the J card's own glyph), filling from the bottom.
//
// The number under the card stays what it counts (meals logged, oz), so logging still gets credit.
import React, { useState } from 'react';
import Svg, { Circle, ClipPath, Defs, G, Path, Text as SvgText } from 'react-native-svg';
import Animated, { useAnimatedProps, type SharedValue } from 'react-native-reanimated';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, MACRO, partColors } from '../../lib/theme';

export type Plate = { p: number; c: number; f: number };
export type Behind = { k: 'P' | 'C' | 'F'; g: number } | null;

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

/** Today's plate from eaten vs targets (grams). Null when there are no macro targets to fill. */
export function plateOf(eaten: { p: number; c: number; f: number }, t: { p: number; c: number; f: number }): { plate: Plate; behind: Behind } | null {
  // All three need a target (a 0-carb plan, say, keeps the meal pips instead).
  if (!(t.p > 0 && t.c > 0 && t.f > 0)) return null;
  const plate = { p: clamp01(eaten.p / t.p), c: clamp01(eaten.c / t.c), f: clamp01(eaten.f / t.f) };
  const rows = ([['P', 'p'], ['C', 'c'], ['F', 'f']] as const)
    .map(([k, m]) => ({ k, frac: plate[m], left: t[m] - eaten[m] }))
    .filter((r) => r.left > 0.5);
  if (!rows.length) return { plate, behind: null };
  rows.sort((a, b) => a.frac - b.frac);
  const worst = rows[0];
  const protein = rows.find((r) => r.k === 'P');
  // Protein wins when it's within 10 points of the furthest-behind macro.
  const pick = protein && protein.frac - worst.frac <= 0.1 ? protein : worst;
  return { plate, behind: { k: pick.k, g: Math.round(pick.left) } };
}

function arc(r: number, a0: number, a1: number) {
  const rad = (a: number) => ((a - 90) * Math.PI) / 180;
  const x0 = 32 + r * Math.cos(rad(a0));
  const y0 = 32 + r * Math.sin(rad(a0));
  const x1 = 32 + r * Math.cos(rad(a1));
  const y1 = 32 + r * Math.sin(rad(a1));
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

const SEG = 110; // degrees per macro arc
const GAP = 10;
const R = 25;
const W = 4.6;

export function PlateFace({ size, plate, behind }: { size: number; plate: Plate; behind: Behind }) {
  const { colors } = useTheme();
  const arcs: { v: number; c: string }[] = [
    { v: plate.p, c: MACRO.p },
    { v: plate.c, c: MACRO.c },
    { v: plate.f, c: MACRO.f },
  ];
  // E20: macros are labelled, not coloured; the one you're behind on wears food, the rest step back.
  const food = partColors().food;
  const tint = behind ? food : colors.text;
  // Nothing eaten yet (#92, 12-19): the empty plate still reads as food, like the other cards' empty
  // pips read as theirs (Pip's 0.38 outline), never a gray disc next to three coloured cards.
  const empty = plate.p + plate.c + plate.f < 0.01;
  if (empty) arcs.forEach((a) => { a.c = food; });
  else if (behind) {
    const ix = { P: 0, C: 1, F: 2 }[behind.k];
    arcs.forEach((a, i) => { a.c = i === ix ? food : colors.muted; });
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Circle cx={32} cy={32} r={29.5} fill={colors.surface} stroke={empty ? food : colors.borderHi} strokeOpacity={empty ? 0.38 : 1} strokeWidth={1} />
      <Circle cx={32} cy={32} r={19} fill={colors.bg} stroke={colors.border} strokeWidth={1} />
      {arcs.map((a, i) => { // index key: static list (arcs)
        const a0 = i * (SEG + GAP) + GAP / 2;
        return (
          <G key={i}>
            <Path d={arc(R, a0, a0 + SEG)} fill="none" stroke={a.c} strokeOpacity={empty ? 0.38 : 0.18} strokeWidth={W} strokeLinecap="round" />
            {a.v > 0.01 && <Path d={arc(R, a0, a0 + SEG * a.v)} fill="none" stroke={a.c} strokeWidth={W} strokeLinecap="round" />}
          </G>
        );
      })}
      {behind ? (
        <>
          {/* ~11 / 10 pt on a 375 pt phone (the plate is ~60 px there). Geist Mono is loaded in one
              weight only, so no fontWeight (iOS would swap to the system font to fake it). */}
          <SvgText x={32} y={31} textAnchor="middle" fontFamily={fonts.mono} fontSize={12} fill={tint}>
            {behind.k}
          </SvgText>
          <SvgText x={32} y={42.5} textAnchor="middle" fontFamily={fonts.mono} fontSize={10.5} fill={colors.text}>
            {`${behind.g}g`}
          </SvgText>
        </>
      ) : (
        <Path d="M27 32l3 3 6-6" fill="none" stroke={colors.text} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      )}
    </Svg>
  );
}

let dropSeq = 0;
const DROP = 'M12 2.5c3.6 4.4 6.6 8.1 6.6 11.6a6.6 6.6 0 0 1-13.2 0c0-3.5 3-7.2 6.6-11.6z';

export function DropFace({ width, height, frac, color }: { width: number; height: number; frac: number; color: string }) {
  const f = clamp01(frac);
  // Its own clip id: the card and its played copy can be on screen together.
  const [id] = useState(() => `hand-drop-${++dropSeq}`);
  // The water line: from the drop's bottom (20.7) up to its tip (2.5), with a soft wave.
  const y = 2.5 + 18.2 * (1 - f);
  return (
    <Svg width={width} height={height} viewBox="0 0 24 24">
      <Defs>
        <ClipPath id={id}>
          <Path d={DROP} />
        </ClipPath>
      </Defs>
      <Path d={DROP} fill={color} fillOpacity={0.1} />
      {f > 0 && (
        <G clipPath={`url(#${id})`}>
          <Path d={`M0 ${y.toFixed(2)} q3 -0.9 6 0 t6 0 t6 0 t6 0 V24 H0z`} fill={color} />
        </G>
      )}
      <Path d={DROP} fill="none" stroke={color} strokeOpacity={0.55} strokeWidth={0.8} />
    </Svg>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** DropFace, filling with the Water sheet's pour (M2, 12-03): the same wave, rising in step with
 * the bar and swelling while it pours. `level` is in oz. */
export function DropFaceLive({ width, height, level, amp, goalOz, color }: { width: number; height: number; level: SharedValue<number>; amp: SharedValue<number>; goalOz: number; color: string }) {
  const [id] = useState(() => `hand-drop-${++dropSeq}`);
  const wave = useAnimatedProps(() => {
    const f = goalOz > 0 ? Math.min(1, Math.max(0, level.value / goalOz)) : 0;
    if (f <= 0) return { d: 'M0 24 H24 V24 H0z' };
    const y = 2.5 + 18.2 * (1 - f);
    const a = 0.9 * (1 + 1.5 * Math.abs(amp.value));
    return { d: `M0 ${y.toFixed(2)} q3 ${(-a).toFixed(2)} 6 0 t6 0 t6 0 t6 0 V24 H0z` };
  }, [goalOz]);
  return (
    <Svg width={width} height={height} viewBox="0 0 24 24">
      <Defs>
        <ClipPath id={id}>
          <Path d={DROP} />
        </ClipPath>
      </Defs>
      <Path d={DROP} fill={color} fillOpacity={0.1} />
      <G clipPath={`url(#${id})`}>
        <AnimatedPath animatedProps={wave} fill={color} />
      </G>
      <Path d={DROP} fill="none" stroke={color} strokeOpacity={0.55} strokeWidth={0.8} />
    </Svg>
  );
}
