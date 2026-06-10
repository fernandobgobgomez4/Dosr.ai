// Compound-mechanism illustrations. Ported from the web build's MechanismAnim
// (App.jsx.txt:2985) — 21 self-contained SVG diagrams, one per mechanism class.
// The web variants loop via CSS @keyframes; React Native has no CSS keyframes,
// so each diagram is animated with Reanimated instead. Every type gets its own
// bespoke motion (a traveling ligand, a pulsing pituitary, knitting stitches,
// a dropping cortisol marker, …) — never a generic uniform pulse.
//
// Crispness rule: we only animate vector geometry + opacity (cx/cy/r, x2/y2,
// strokeDashoffset, opacity). We deliberately avoid `scale`/transform tweens on
// the SVG, which rasterize once and then stretch the bitmap (pixelation).
import React, { useEffect } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';

// Maps a compound to its mechanism-diagram type. Ported from App.jsx.txt:12950
// (compoundMechType). Catalogued compounds always resolve to a diagram; for a
// user's CUSTOM compound whose free-text class matches nothing, we return null
// instead of the generic fallback so the Library doesn't invent a mechanism the
// user never described.
export function compoundMechType(p: { cls: string; cat: string; custom?: boolean }): string | null {
  if (
    p.cls === 'GHRP' || p.cls === 'GHRH analogue' || p.cls === 'GH secretagogue' ||
    p.cls === 'Growth hormone' || p.cls === 'GH fragment' || p.cls === 'Growth factor' ||
    p.cls === 'Gonadotropin' || p.cls === 'CNP analogue'
  ) return 'gh';
  if (p.cat === 'glp1' || p.cls === 'Amylin analogue') return 'glp1';
  if (p.cls === 'SERM' || p.cls === 'Estrogen' || p.cls === 'Progestin') return 'serm';
  if (p.cls === 'Aromatase inhibitor') return 'ai';
  if (p.cat === 'steroid' || p.cls === 'Adrenal hormone') return 'aas';
  if (p.cat === 'sarm' && p.cls === 'PPARδ agonist') return 'fatox';
  if (p.cat === 'sarm') return 'sarm';
  if (p.cls === 'FGFR inhibitor' || p.cls === 'FGFR1-3 inhibitor' || p.cls === 'Irreversible FGFR') return 'sarm';
  if (p.cls === '5α-reductase') return 'fivealpha';
  if (
    p.cls === 'Stable peptide' || p.cls === 'Thymosin β4 frag' || p.cls === 'Copper peptide' ||
    p.cls === 'Antimicrobial' || p.cls === 'Immunomodulator' || p.cls === 'Tetrapeptide' ||
    p.cls === 'Anti-angiogenic' || p.cls === 'Bile acid'
  ) return 'healing';
  if (
    p.cls === 'Anxiolytic' || p.cls === 'Nootropic' || p.cls === 'Neuropeptide' ||
    p.cls === 'Neurosteroid' || p.cls === 'Choline source' || p.cls === 'Amino acid' ||
    p.cls === 'Hormone'
  ) return 'nootropic';
  if (p.cls === 'Melanocortin' || p.cls === 'α-MSH fragment') return 'melanocortin';
  if (p.cls === 'Dopamine agonist') return 'dopamine';
  if (p.cls === 'mTOR inhibitor' || p.cls === 'Polyamine') return 'mtor';
  if (
    p.cls === 'Biguanide' || p.cls === 'Alkaloid' || p.cls === 'Rapid insulin' ||
    p.cls === 'Regular insulin' || p.cls === 'α-glucosidase inhibitor' ||
    p.cls === 'NNMT inhibitor' || p.cls === 'Vasopressin analogue' || p.cls === 'Pseudovitamin'
  ) return 'insulin';
  if (
    p.cls === 'PDE5 inhibitor' || p.cls === 'Vasodilator' ||
    p.cls === 'ACE inhibitor' || p.cls === 'ARB / PPARγ partial agonist'
  ) return 'pde5';
  if (p.cls === 'Wakefulness agent') return 'wakefulness';
  if (
    p.cls === 'NAD+ precursor' || p.cls === 'Performance' ||
    p.cls === 'Mitochondrial' || p.cls === 'Antioxidant' || p.cls === 'Thyroid hormone'
  ) return 'mitochondria';
  if (
    p.cls === 'Fat-soluble vitamin' || p.cls === 'Water-soluble vitamin' ||
    p.cls === 'Mineral' || p.cls === 'Trace mineral'
  ) return 'vitamin';
  if (p.cls === 'Adaptogen' || p.cls === 'Flavonoid') return 'adaptogen';
  if (p.cls === 'Essential fatty acid') return 'omega';
  if (p.cls === 'Botanical' || p.cls === 'Ecdysteroid') return 'botanical';
  // Catch-all: catalogued compounds get the generic energy diagram; custom ones
  // with an unrecognised class get nothing (no fabricated mechanism).
  return p.custom ? null : 'mitochondria';
}

const MUTED = '#52525b';

const ACircle = Animated.createAnimatedComponent(Circle);
const ALine = Animated.createAnimatedComponent(Line);
const AG = Animated.createAnimatedComponent(G);
const AText = Animated.createAnimatedComponent(SvgText);

// ── Looping driver ───────────────────────────────────────────────────────────
// Returns a shared value that ramps 0→1 forever. `pingpong` reverses each cycle
// (0→1→0) for breathing motions; otherwise it's a sawtooth (0→1, snap, repeat)
// used for traveling particles whose opacity envelope hides the snap.
function useLoop(period: number, delay = 0, pingpong = false) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(
      delay,
      withRepeat(
        withTiming(1, {
          duration: period,
          easing: pingpong ? Easing.inOut(Easing.quad) : Easing.linear,
        }),
        -1,
        pingpong,
      ),
    );
    return () => cancelAnimation(v);
  }, [period, delay, pingpong, v]);
  return v;
}

// A particle that travels (x0,y0)→(x1,y1) on a loop, fading in at the start and
// out at the end so the sawtooth reset is invisible.
function FlowDot({
  x0, y0, x1, y1, r = 2.4, color, period, delay = 0, peak = 1,
}: {
  x0: number; y0: number; x1: number; y1: number; r?: number;
  color: string; period: number; delay?: number; peak?: number;
}) {
  const t = useLoop(period, delay, false);
  const props = useAnimatedProps(() => ({
    cx: x0 + (x1 - x0) * t.value,
    cy: y0 + (y1 - y0) * t.value,
    opacity: interpolate(t.value, [0, 0.18, 0.82, 1], [0, peak, peak, 0]),
  }));
  return <ACircle animatedProps={props} r={r} fill={color} />;
}

// A circle that eases between two radii / opacities and back (breathing pulse,
// or a shrinking globule when r1 < r0).
function BreatheCircle({
  cx, cy, r0, r1, o0, o1, color, stroke, sw, period, delay = 0,
}: {
  cx: number; cy: number; r0: number; r1: number; o0: number; o1: number;
  color?: string; stroke?: string; sw?: number; period: number; delay?: number;
}) {
  const t = useLoop(period, delay, true);
  const props = useAnimatedProps(() => ({
    r: r0 + (r1 - r0) * t.value,
    opacity: o0 + (o1 - o0) * t.value,
  }));
  return (
    <ACircle
      animatedProps={props}
      cx={cx}
      cy={cy}
      fill={color ?? 'none'}
      stroke={stroke}
      strokeWidth={sw}
    />
  );
}

// An expanding ring that grows r0→r1 while fading to zero — a radiating pulse.
function Ripple({
  cx, cy, r0, r1, color, sw = 1.4, period, delay = 0,
}: {
  cx: number; cy: number; r0: number; r1: number; color: string;
  sw?: number; period: number; delay?: number;
}) {
  const t = useLoop(period, delay, false);
  const props = useAnimatedProps(() => ({
    r: r0 + (r1 - r0) * t.value,
    opacity: interpolate(t.value, [0, 0.08, 1], [0, 0.55, 0]),
  }));
  return <ACircle animatedProps={props} cx={cx} cy={cy} fill="none" stroke={color} strokeWidth={sw} />;
}

// Fades a group's opacity between two values and back. Stagger the `delay` to
// make a row of elements blink in sequence.
function FadeG({
  o0, o1, period, delay = 0, children,
}: {
  o0: number; o1: number; period: number; delay?: number; children: React.ReactNode;
}) {
  const t = useLoop(period, delay, true);
  const props = useAnimatedProps(() => ({ opacity: o0 + (o1 - o0) * t.value }));
  return <AG animatedProps={props}>{children}</AG>;
}

// A line whose end point grows/retracts (fiber growth, endurance bars).
function GrowLine({
  x1, y1, x2a, x2b, y2, color, sw = 3, period, delay = 0,
}: {
  x1: number; y1: number; x2a: number; x2b: number; y2: number;
  color: string; sw?: number; period: number; delay?: number;
}) {
  const t = useLoop(period, delay, true);
  const props = useAnimatedProps(() => ({ x2: x2a + (x2b - x2a) * t.value }));
  return (
    <ALine animatedProps={props} x1={x1} y1={y1} y2={y2} stroke={color} strokeWidth={sw} strokeLinecap="round" />
  );
}

// A horizontal marker line that slides yA→yB on a loop (a dropping level meter).
function SlideLine({
  x1, x2, yA, yB, color, sw = 2.4, period, delay = 0,
}: {
  x1: number; x2: number; yA: number; yB: number; color: string;
  sw?: number; period: number; delay?: number;
}) {
  const t = useLoop(period, delay, false);
  const props = useAnimatedProps(() => {
    const y = yA + (yB - yA) * t.value;
    return { y1: y, y2: y, opacity: interpolate(t.value, [0, 0.12, 0.88, 1], [0, 1, 1, 0]) };
  });
  return <ALine animatedProps={props} x1={x1} x2={x2} stroke={color} strokeWidth={sw} strokeLinecap="round" />;
}

// Text that drifts y0→y1 while fading in then out — a rising "LH ↑" / "ATP".
function RiseText({
  x, y0, y1, text, color, size = 10, weight = '800', family = 'Geist-Bold',
  anchor = 'middle', period, delay = 0,
}: {
  x: number; y0: number; y1: number; text: string; color: string; size?: number;
  weight?: string; family?: string; anchor?: 'start' | 'middle' | 'end';
  period: number; delay?: number;
}) {
  const t = useLoop(period, delay, false);
  const props = useAnimatedProps(() => ({
    y: y0 + (y1 - y0) * t.value,
    opacity: interpolate(t.value, [0, 0.2, 0.8, 1], [0, 1, 1, 0]),
  }));
  return (
    <AText
      animatedProps={props}
      x={x}
      textAnchor={anchor}
      fontSize={size}
      fontWeight={weight}
      fill={color}
      fontFamily={family}
    >
      {text}
    </AText>
  );
}

// Each diagram is a component returning the SVG children for a 240×88 viewBox.
const DIAGRAMS: Record<string, React.FC<{ a: string }>> = {
  glp1: ({ a }) => (
    <>
      <Line x1={6} y1={62} x2={118} y2={62} stroke={a} strokeWidth={1.2} opacity={0.5} />
      <G transform="translate(48 36)">
        <Path d="M0 26 L0 14 M0 14 L-8 4 M0 14 L8 4" stroke={a} strokeWidth={3} strokeLinecap="round" fill="none" />
        <Circle cx={0} cy={26} r={2.5} fill={a} />
      </G>
      {/* ligand docking into the receptor */}
      <FlowDot x0={10} y0={60} x1={44} y1={58} r={3} color={a} period={1500} />
      <G transform="translate(170 44)">
        <Path
          d="M-28 -18 Q-28 -22 -22 -22 L18 -22 Q26 -22 26 -14 Q28 -6 22 4 Q22 22 -10 22 Q-30 22 -28 4 Z"
          fill="none" stroke={a} strokeWidth={1.4} opacity={0.7} strokeLinejoin="round"
        />
        <Circle cx={-8} cy={-10} r={2} fill={a} opacity={0.85} />
        <Circle cx={6} cy={-14} r={1.6} fill={a} opacity={0.7} />
        <Circle cx={-2} cy={-6} r={1.4} fill={a} opacity={0.6} />
        <Circle cx={14} cy={-12} r={1.8} fill={a} opacity={0.75} />
      </G>
      {/* a single morsel drifting down slowly = slower gastric emptying */}
      <FlowDot x0={160} y0={36} x1={182} y1={54} r={1.8} color={a} period={2900} peak={0.8} />
      <SvgText x={48} y={80} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">RECEPTOR</SvgText>
      <SvgText x={170} y={80} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">SLOWER EMPTYING</SvgText>
    </>
  ),

  aas: ({ a }) => (
    <>
      {/* muscle fibers lengthening = growth */}
      {[14, 28, 42, 56, 70].map((y, i) => (
        <GrowLine key={y} x1={20} y1={y} x2a={196} x2b={222} y2={y} color="#fb7185" sw={3} period={1500} delay={i * 130} />
      ))}
      <SvgText x={120} y={84} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">FIBER GROWTH</SvgText>
    </>
  ),

  sarm: ({ a }) => (
    <>
      {/* only the "lit" receptors blink — tissue-selective binding */}
      {[
        { x: 30, lit: true }, { x: 60, lit: false }, { x: 90, lit: true }, { x: 120, lit: false },
        { x: 150, lit: true }, { x: 180, lit: false }, { x: 210, lit: true },
      ].map((rc, i) =>
        rc.lit ? (
          <FadeG key={rc.x} o0={1} o1={0.25} period={1400} delay={i * 90}>
            <Circle cx={rc.x} cy={14} r={3} fill={a} stroke={a} strokeWidth={1.2} />
          </FadeG>
        ) : (
          <Circle key={rc.x} cx={rc.x} cy={14} r={3} fill="transparent" stroke={a} strokeWidth={1.2} />
        ),
      )}
      {[34, 46, 58].map((y) => (
        <Line key={y} x1={20} y1={y} x2={220} y2={y} stroke="#fb7185" strokeWidth={3} strokeLinecap="round" />
      ))}
      <SvgText x={120} y={76} textAnchor="middle" fontSize={8} fill={a} fontFamily="Geist-Bold">TISSUE SELECTIVE</SvgText>
      <SvgText x={120} y={84} textAnchor="middle" fontSize={8.5} fill={MUTED} fontFamily="Geist-Regular">only some receptors bind</SvgText>
    </>
  ),

  gh: ({ a }) => (
    <>
      <Path
        d="M50 40 Q40 24 60 22 Q70 14 88 22 Q104 18 108 30 Q116 30 114 44 Q112 54 96 56 Q82 60 70 56 Q56 56 50 40 Z"
        fill="none" stroke={a} strokeWidth={1.3} opacity={0.6} strokeLinejoin="round"
      />
      <Circle cx={84} cy={58} r={5} fill={a} />
      {/* radiating pituitary pulse */}
      <Ripple cx={84} cy={58} r0={6} r1={16} color={a} sw={1.4} period={1700} />
      <Ripple cx={84} cy={58} r0={6} r1={16} color={a} sw={1.2} period={1700} delay={850} />
      <G transform="translate(170 50)">
        <SvgText x={0} y={0} fontSize={11} fontWeight="800" fill={a} fontFamily="Geist-Bold">IGF-1</SvgText>
        <SvgText x={0} y={14} fontSize={14} fontWeight="800" fill="#fff" fontFamily="GeistMono-Regular">120</SvgText>
        <Path d="M40 4 L46 -2 L52 4" stroke={a} strokeWidth={2} strokeLinecap="round" fill="none" />
      </G>
      <SvgText x={84} y={82} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">PITUITARY PULSE</SvgText>
    </>
  ),

  fivealpha: ({ a }) => (
    <>
      <Circle cx={34} cy={44} r={14} fill="none" stroke={a} strokeWidth={1.2} opacity={0.55} />
      <SvgText x={34} y={48} textAnchor="middle" fontSize={11} fontWeight="800" fill={a} fontFamily="Geist-Bold">T</SvgText>
      <Circle cx={206} cy={44} r={14} fill="none" stroke="#fb7185" strokeWidth={1.2} opacity={0.35} />
      <SvgText x={206} y={48} textAnchor="middle" fontSize={10} fontWeight="800" fill="#fb7185" fontFamily="Geist-Bold" opacity={0.5}>DHT</SvgText>
      {/* testosterone drifting toward the enzyme, where it's blocked */}
      <FlowDot x0={52} y0={44} x1={100} y1={44} r={2.6} color={a} period={1500} />
      <FlowDot x0={52} y0={36} x1={100} y1={40} r={2.2} color={a} period={1500} delay={500} />
      <FlowDot x0={52} y0={52} x1={100} y1={48} r={2.2} color={a} period={1500} delay={1000} />
      <G transform="translate(120 44)">
        <Rect x={-22} y={-12} width={44} height={24} rx={6} fill="rgba(251,113,133,0.15)" stroke="#fb7185" strokeWidth={1.2} />
        <SvgText x={0} y={3} textAnchor="middle" fontSize={8} fontWeight="800" fill="#fb7185" fontFamily="Geist-Bold">5α-R</SvgText>
        <Line x1={-16} y1={-8} x2={16} y2={8} stroke="#fb7185" strokeWidth={2.4} strokeLinecap="round" />
        <Line x1={16} y1={-8} x2={-16} y2={8} stroke="#fb7185" strokeWidth={2.4} strokeLinecap="round" />
      </G>
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">DHT CONVERSION BLOCKED</SvgText>
    </>
  ),

  healing: ({ a }) => (
    <>
      <Line x1={20} y1={44} x2={100} y2={44} stroke={a} strokeWidth={3} opacity={0.45} strokeLinecap="round" />
      <Line x1={140} y1={44} x2={220} y2={44} stroke={a} strokeWidth={3} opacity={0.45} strokeLinecap="round" />
      {/* stitches knitting in one by one */}
      {[0, 9, 18, 27, 36].map((dx, i) => (
        <FadeG key={dx} o0={0.12} o1={1} period={1600} delay={i * 220}>
          <Line x1={101 + dx} y1={38} x2={108 + dx} y2={50} stroke={a} strokeWidth={1.8} strokeLinecap="round" />
        </FadeG>
      ))}
      <Circle cx={116} cy={40} r={2} fill={a} />
      <Circle cx={122} cy={48} r={2} fill={a} />
      <Circle cx={120} cy={53} r={1.6} fill={a} />
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">TISSUE REPAIR</SvgText>
    </>
  ),

  ai: ({ a }) => (
    <>
      <Circle cx={34} cy={44} r={14} fill="none" stroke={a} strokeWidth={1.2} opacity={0.55} />
      <SvgText x={34} y={48} textAnchor="middle" fontSize={11} fontWeight="800" fill={a} fontFamily="Geist-Bold">T</SvgText>
      <Circle cx={206} cy={44} r={14} fill="none" stroke="#a78bfa" strokeWidth={1.2} opacity={0.3} />
      <SvgText x={206} y={48} textAnchor="middle" fontSize={11} fontWeight="800" fill="#a78bfa" fontFamily="Geist-Bold" opacity={0.45}>E2</SvgText>
      <FlowDot x0={52} y0={44} x1={94} y1={44} r={2.6} color={a} period={1500} />
      <FlowDot x0={52} y0={36} x1={94} y1={40} r={2.2} color={a} period={1500} delay={520} />
      <FlowDot x0={52} y0={52} x1={94} y1={48} r={2.2} color={a} period={1500} delay={1040} />
      <G transform="translate(120 44)">
        <Rect x={-26} y={-12} width={52} height={24} rx={6} fill="rgba(251,113,133,0.15)" stroke="#fb7185" strokeWidth={1.2} />
        <SvgText x={0} y={3} textAnchor="middle" fontSize={8} fontWeight="800" fill="#fb7185" fontFamily="Geist-Bold">AROMATASE</SvgText>
        <Line x1={-18} y1={-8} x2={18} y2={8} stroke="#fb7185" strokeWidth={2.4} strokeLinecap="round" />
        <Line x1={18} y1={-8} x2={-18} y2={8} stroke="#fb7185" strokeWidth={2.4} strokeLinecap="round" />
      </G>
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">E2 CONVERSION BLOCKED</SvgText>
    </>
  ),

  serm: ({ a }) => (
    <>
      <Ellipse cx={74} cy={44} rx={32} ry={20} fill="none" stroke={a} strokeWidth={1.3} opacity={0.55} />
      <Circle cx={74} cy={44} r={5} fill={a} opacity={0.8} />
      <G transform="translate(64 44)">
        <Rect x={0} y={-6} width={14} height={12} rx={2} fill="rgba(167,139,250,0.18)" stroke="#a78bfa" strokeWidth={1.2} />
        <SvgText x={7} y={3} textAnchor="middle" fontSize={8} fontWeight="800" fill="#a78bfa" fontFamily="Geist-Bold">E</SvgText>
        <Line x1={0} y1={-6} x2={14} y2={6} stroke="#fb7185" strokeWidth={2} strokeLinecap="round" />
      </G>
      {/* gonadotropins rising in response */}
      <RiseText x={150} y0={34} y1={24} text="LH ↑" color={a} size={10} anchor="start" period={1900} />
      <RiseText x={150} y0={60} y1={50} text="FSH ↑" color={a} size={10} anchor="start" period={1900} delay={750} />
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">ESTROGEN BLOCKED · LH/FSH RISE</SvgText>
    </>
  ),

  dopamine: ({ a }) => (
    <>
      <Ellipse cx={64} cy={32} rx={26} ry={16} fill="none" stroke={a} strokeWidth={1.3} opacity={0.55} />
      <SvgText x={64} y={35} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">PITUITARY</SvgText>
      {/* prolactin output fading away = suppressed */}
      {[{ x: 56, y: 52 }, { x: 64, y: 60 }, { x: 72, y: 68 }].map((p, i) => (
        <FadeG key={p.x} o0={0.9} o1={0.1} period={1600} delay={i * 200}>
          <Circle cx={p.x} cy={p.y} r={2.4} fill="#fb7185" />
        </FadeG>
      ))}
      <G transform="translate(120 44)">
        <BreatheCircle cx={0} cy={0} r0={4} r1={5.4} o0={1} o1={0.7} color={a} period={1300} />
        <SvgText x={0} y={3} textAnchor="middle" fontSize={8} fontWeight="800" fill="#0e0e11" fontFamily="Geist-Bold">DA</SvgText>
      </G>
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">DOPAMINE SUPPRESSES PROLACTIN</SvgText>
    </>
  ),

  mtor: ({ a }) => (
    <>
      <Ellipse cx={120} cy={44} rx={78} ry={30} fill="none" stroke={a} strokeWidth={1.3} opacity={0.5} />
      {/* tagged debris being cleared out one by one */}
      {[{ x: 80, y: 36 }, { x: 110, y: 50 }, { x: 140, y: 34 }, { x: 168, y: 50 }].map((p, i) => (
        <G key={p.x}>
          <FadeG o0={1} o1={0.04} period={1700} delay={i * 260}>
            <Rect x={p.x - 2} y={p.y - 2} width={4} height={4} fill="#fb7185" />
          </FadeG>
          <Circle cx={p.x} cy={p.y} r={6} fill="none" stroke={a} strokeWidth={1.4} opacity={0.6} />
        </G>
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">AUTOPHAGY · CELLULAR CLEANUP</SvgText>
    </>
  ),

  insulin: ({ a }) => (
    <>
      <Line x1={0} y1={44} x2={240} y2={44} stroke={a} strokeWidth={1.4} opacity={0.55} />
      {[80, 120, 160].map((cx) => (
        <Rect key={cx} x={cx - 5} y={38} width={10} height={12} rx={2} fill="rgba(0,0,0,0.4)" stroke={a} strokeWidth={1.2} />
      ))}
      {/* glucose sinking through the membrane into the cell */}
      {[{ x: 60, d: 0 }, { x: 120, d: 520 }, { x: 180, d: 1040 }].map((g) => (
        <FlowDot key={g.x} x0={g.x} y0={22} x1={g.x} y1={62} r={3} color={a} period={1800} delay={g.d} />
      ))}
      <SvgText x={120} y={28} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">OUTSIDE</SvgText>
      <SvgText x={120} y={68} textAnchor="middle" fontSize={8} fill={a} fontFamily="Geist-Bold">INSIDE CELL</SvgText>
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">GLUCOSE UPTAKE</SvgText>
    </>
  ),

  melanocortin: ({ a }) => (
    <>
      <Path
        d="M60 38 Q50 22 70 20 Q82 12 100 22 Q120 16 124 30 Q132 30 130 44 Q128 56 110 58 Q92 62 80 58 Q66 56 60 38 Z"
        fill="none" stroke={a} strokeWidth={1.3} opacity={0.6} strokeLinejoin="round"
      />
      <Circle cx={96} cy={40} r={5} fill={a} />
      <Ripple cx={96} cy={40} r0={6} r1={15} color={a} sw={1.4} period={1700} />
      <Ripple cx={96} cy={40} r0={6} r1={15} color={a} sw={1.2} period={1700} delay={850} />
      <SvgText x={170} y={40} fontSize={9} fontWeight="800" fill={a} fontFamily="monospace">MC4R</SvgText>
      <SvgText x={170} y={54} fontSize={7} fill={MUTED} fontFamily="monospace">activated</SvgText>
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">CENTRAL RECEPTOR ACTIVATION</SvgText>
    </>
  ),

  nootropic: ({ a }) => (
    <>
      {[40, 120, 200].map((cx) => (
        <Circle key={cx} cx={cx} cy={44} r={14} fill="none" stroke={a} strokeWidth={1.3} opacity={0.7} />
      ))}
      <Line x1={54} y1={44} x2={106} y2={44} stroke={a} strokeWidth={1.2} opacity={0.5} />
      <Line x1={134} y1={44} x2={186} y2={44} stroke={a} strokeWidth={1.2} opacity={0.5} />
      {/* signal hopping neuron → neuron across each synapse */}
      <FlowDot x0={54} y0={44} x1={106} y1={44} r={2.6} color={a} period={1100} />
      <FlowDot x0={134} y0={44} x1={186} y1={44} r={2.6} color={a} period={1100} delay={550} />
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">SYNAPTIC SIGNALING</SvgText>
    </>
  ),

  pde5: ({ a }) => (
    <>
      <Line x1={10} y1={28} x2={230} y2={28} stroke={a} strokeWidth={1.4} opacity={0.7} />
      <Line x1={10} y1={60} x2={230} y2={60} stroke={a} strokeWidth={1.4} opacity={0.7} />
      {/* blood streaming through the dilated vessel */}
      {[0, 1, 2, 3].map((i) => (
        <FlowDot key={i} x0={10} y0={44} x1={230} y1={44} r={2.4} color="#fb7185" period={1700} delay={i * 420} />
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">VASODILATION · FLOW UP</SvgText>
    </>
  ),

  wakefulness: ({ a }) => (
    <>
      <Circle cx={50} cy={44} r={16} fill="none" stroke={a} strokeWidth={1.3} opacity={0.7} />
      <Circle cx={190} cy={44} r={16} fill="none" stroke={a} strokeWidth={1.3} opacity={0.7} />
      <Line x1={66} y1={44} x2={174} y2={44} stroke={a} strokeWidth={1} opacity={0.4} strokeDasharray="2,3" />
      {/* neurotransmitter pooling in the synapse — reuptake is blocked */}
      {[100, 120, 140].map((cx, i) => (
        <FadeG key={cx} o0={0.2} o1={1} period={1300} delay={i * 240}>
          <Circle cx={cx} cy={44} r={2.5} fill={a} />
        </FadeG>
      ))}
      <G transform="translate(174 44)">
        <Rect x={-5} y={-7} width={10} height={14} rx={2} fill="rgba(251,113,133,0.18)" stroke="#fb7185" strokeWidth={1.2} />
        <Line x1={-4} y1={-6} x2={4} y2={6} stroke="#fb7185" strokeWidth={1.6} strokeLinecap="round" />
        <Line x1={4} y1={-6} x2={-4} y2={6} stroke="#fb7185" strokeWidth={1.6} strokeLinecap="round" />
      </G>
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">REUPTAKE BLOCKED · ALERTNESS UP</SvgText>
    </>
  ),

  mitochondria: ({ a }) => (
    <>
      {[60, 120, 180].map((x, i) => (
        <G key={x} transform={`translate(${x} 44)`}>
          <Ellipse cx={0} cy={0} rx={18} ry={11} fill="rgba(251,191,36,0.12)" stroke="#fbbf24" strokeWidth={1.3} />
          <Path d="M-12 0 Q-8 -4 -4 0 Q0 4 4 0 Q8 -4 12 0" stroke="#fbbf24" strokeWidth={1} fill="none" opacity={0.7} />
          {/* ATP floating off each mitochondrion */}
          <RiseText x={0} y0={-14} y1={-26} text="ATP" color={a} size={6} period={1900} delay={i * 360} />
        </G>
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">MITOCHONDRIAL OUTPUT</SvgText>
    </>
  ),

  vitamin: ({ a }) => (
    <>
      <Circle cx={36} cy={40} r={12} fill="#fbbf24" opacity={0.85} />
      {/* sun rays shimmering */}
      {[0, 60, 120, 180, 240, 300].map((deg, i) => (
        <FadeG key={deg} o0={0.2} o1={0.75} period={1500} delay={i * 130}>
          <Line
            x1={36} y1={40}
            x2={36 + Math.cos((deg * Math.PI) / 180) * 22}
            y2={40 + Math.sin((deg * Math.PI) / 180) * 22}
            stroke="#fbbf24" strokeWidth={1.4} strokeLinecap="round"
          />
        </FadeG>
      ))}
      {/* the synthesized hormone traveling to its receptor */}
      <FlowDot x0={54} y0={41} x1={180} y1={43} r={3} color="#fbbf24" period={2200} />
      <Ellipse cx={200} cy={44} rx={20} ry={16} fill="none" stroke={a} strokeWidth={1.3} />
      <Circle cx={200} cy={44} r={4} fill={a} />
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">SUN → HORMONE → RECEPTOR</SvgText>
    </>
  ),

  fatox: ({ a }) => (
    <>
      {/* fat globules shrinking as they're burned */}
      {[50, 90, 130].map((cx, i) => (
        <BreatheCircle
          key={cx} cx={cx} cy={44} r0={14} r1={8} o0={0.9} o1={0.3}
          color="rgba(251,191,36,0.2)" stroke="#fbbf24" sw={1.3} period={1700} delay={i * 200}
        />
      ))}
      {/* endurance output ramping up */}
      {[20, 36, 52, 68].map((y, i) => (
        <GrowLine key={y} x1={180} y1={y} x2a={186} x2b={212} y2={y} color={a} sw={2.4} period={1400} delay={i * 120} />
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">FAT OXIDATION · ENDURANCE</SvgText>
    </>
  ),

  adaptogen: ({ a }) => (
    <>
      <Rect x={100} y={14} width={40} height={60} rx={6} fill="rgba(0,0,0,0.4)" stroke={a} strokeWidth={1.3} opacity={0.7} />
      <Rect x={102} y={16} width={36} height={20} rx={3} fill="#fb7185" opacity={0.3} />
      <Rect x={102} y={36} width={36} height={20} fill="#fbbf24" opacity={0.3} />
      <Rect x={102} y={56} width={36} height={18} rx={3} fill="#10b981" opacity={0.3} />
      {/* cortisol level settling from HIGH down to CALM */}
      <SlideLine x1={98} x2={142} yA={22} yB={66} color={a} sw={3} period={3000} />
      <SvgText x={160} y={24} fontSize={8} fontWeight="800" fill="#fb7185" fontFamily="monospace">HIGH</SvgText>
      <SvgText x={160} y={48} fontSize={8} fontWeight="800" fill="#fbbf24" fontFamily="monospace">MID</SvgText>
      <SvgText x={160} y={70} fontSize={8} fontWeight="800" fill="#10b981" fontFamily="monospace">CALM</SvgText>
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">CORTISOL DOWN</SvgText>
    </>
  ),

  omega: ({ a }) => (
    <>
      {/* inflamed core calming down */}
      <BreatheCircle
        cx={120} cy={44} r0={26} r1={19} o0={0.9} o1={0.4}
        color="rgba(251,113,133,0.18)" stroke="#fb7185" sw={1.4} period={2000}
      />
      <Circle cx={120} cy={44} r={34} fill="none" stroke="#fb7185" strokeWidth={0.8} opacity={0.35} />
      {/* mediators drawn inward and resolved */}
      {[0, 72, 144, 216, 288].map((deg, i) => {
        const ox = 120 + Math.cos((deg * Math.PI) / 180) * 38;
        const oy = 44 + Math.sin((deg * Math.PI) / 180) * 22;
        const ix = 120 + Math.cos((deg * Math.PI) / 180) * 20;
        const iy = 44 + Math.sin((deg * Math.PI) / 180) * 12;
        return <FlowDot key={deg} x0={ox} y0={oy} x1={ix} y1={iy} r={2} color={a} period={2000} delay={i * 200} />;
      })}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">INFLAMMATION DOWN</SvgText>
    </>
  ),

  botanical: ({ a }) => (
    <>
      {/* leaf gently breathing */}
      <FadeG o0={0.6} o1={1} period={2400}>
        <G transform="translate(120 46)">
          <Path
            d="M0 -28 Q22 -18 22 0 Q22 18 0 28 Q-22 18 -22 0 Q-22 -18 0 -28 Z"
            fill={a} opacity={0.18} stroke={a} strokeWidth={1.4}
          />
          <Line x1={0} y1={-22} x2={0} y2={22} stroke={a} strokeWidth={1.2} opacity={0.6} />
          <Path d="M0 -14 Q8 -10 12 -4" stroke={a} strokeWidth={1} fill="none" opacity={0.6} />
          <Path d="M0 -2 Q8 2 12 8" stroke={a} strokeWidth={1} fill="none" opacity={0.6} />
          <Path d="M0 -14 Q-8 -10 -12 -4" stroke={a} strokeWidth={1} fill="none" opacity={0.6} />
          <Path d="M0 -2 Q-8 2 -12 8" stroke={a} strokeWidth={1} fill="none" opacity={0.6} />
        </G>
      </FadeG>
      {/* phytonutrient motes rising */}
      {[40, 80, 160, 200].map((cx, i) => (
        <FlowDot key={cx} x0={cx} y0={58} x1={cx} y1={20} r={1.8} color={a} period={2200} delay={i * 300} />
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">BOTANICAL SUPPORT</SvgText>
    </>
  ),
};

export function MechanismAnim({ type, accent }: { type: string | null; accent: string }) {
  const { colors } = useTheme();
  const Draw = type ? DIAGRAMS[type] : undefined;
  if (!Draw) return null;
  return (
    // Full-width hero treatment — now that the diagrams animate they're the
    // centerpiece of the detail page, not a thumbnail. aspectRatio keeps the
    // SVG box exactly matched to the 240×88 viewBox at any screen width (no
    // letterboxing, no stretching).
    <View
      style={{
        width: '100%',
        aspectRatio: 240 / 88,
        marginBottom: 10,
        backgroundColor: 'rgba(0,0,0,0.18)',
        borderWidth: 1,
        borderColor: colors.sub,
        borderRadius: 13,
        overflow: 'hidden',
      }}
    >
      <Svg viewBox="0 0 240 88" width="100%" height="100%">
        <Draw a={accent} />
      </Svg>
    </View>
  );
}
