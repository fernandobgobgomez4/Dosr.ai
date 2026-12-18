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
  interpolateColor,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useTheme } from '../lib/ThemeContext';
import { ACCENTS, SPACE, livePalette } from '../lib/theme';
import { stopLoop, useCalmMotion } from '../lib/useCalmMotion';

// Maps a compound to its mechanism-diagram type. Ported from App.jsx.txt:12950
// (compoundMechType). Catalogued compounds always resolve to a diagram; for a
// user's CUSTOM compound whose free-text class matches nothing, we return null
// instead of the generic fallback so the Library doesn't invent a mechanism the
// user never described.
export function compoundMechType(p: { cls: string; cat: string; custom?: boolean }): string | null {
  // ── Incretin / GLP-1 family — split by receptor combo ──
  if (p.cls === 'GIP/GLP-1/GCG triple') return 'glp1tri';
  if (p.cls === 'GIP/GLP-1 dual') return 'glp1dual';
  if (p.cls === 'Amylin analogue') return 'amylin';
  if (p.cat === 'glp1') return 'glp1';

  // ── GH axis — split by where each acts ──
  if (p.cls === 'Growth factor') return 'igf';          // IGF-1 LR3 — direct receptor
  if (p.cls === 'GH fragment') return 'ghfrag';         // AOD-9604 — lipolysis, not IGF-1
  if (p.cls === 'Gonadotropin') return 'gonadotropin';  // hCG — LH mimic → testosterone
  if (p.cls === 'CNP analogue') return 'fgfr';          // Vosoritide — growth plate, not pituitary
  if (
    p.cls === 'GHRP' || p.cls === 'GHRH analogue' ||
    p.cls === 'GH secretagogue' || p.cls === 'Growth hormone'
  ) return 'gh';

  // ── FGFR3 / growth-plate (previously mis-routed to the SARM diagram) ──
  if (p.cls === 'FGFR inhibitor' || p.cls === 'FGFR1-3 inhibitor' || p.cls === 'Irreversible FGFR') return 'fgfr';

  // ── Estrogen management ──
  if (p.cls === 'SERM' || p.cls === 'Estrogen' || p.cls === 'Progestin') return 'serm';
  if (p.cls === 'Aromatase inhibitor') return 'ai';

  // ── Muscle — myostatin brake, then androgen archetypes ──
  if (p.cls === 'Myostatin inhibitor') return 'myostatin';
  if (p.cls === '19-nor') return 'aas19nor';                                           // progestogenic (Nandrolone, Tren)
  if (p.cls === 'DHT-derivative' || p.cls === 'DHB' || p.cls === 'Bold derivative') return 'aasdht'; // non-aromatising
  if (p.cat === 'steroid' || p.cls === 'Adrenal hormone') return 'aas';

  // ── Recomp & SARMs ──
  if (p.cls === 'PPARδ agonist' || p.cls === 'REV-ERB agonist') return 'fatox';
  if (p.cat === 'sarm') return 'sarm';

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

const ACircle = Animated.createAnimatedComponent(Circle);
const ALine = Animated.createAnimatedComponent(Line);
const AG = Animated.createAnimatedComponent(G);

// ── Per-compound variation ───────────────────────────────────────────────────
// Every compound gets a deterministic "flavour" from a hash of its name, so two
// compounds sharing a mechanism diagram (e.g. the six SARMs) still animate
// distinctly — different loop tempo + phase — WITHOUT changing the mechanism the
// diagram depicts. Same name → same motion on every render. Applied globally via
// context so every helper below inherits it with no per-diagram wiring.
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
type Variation = { speed: number; phase: number; seedN: number };
function makeVariation(seed?: string): Variation {
  if (!seed) return { speed: 1, phase: 0, seedN: 0 };
  const h = hashStr(seed);
  return {
    speed: 0.82 + ((h % 47) / 47) * 0.46, // 0.82–1.28× loop tempo
    phase: (h >> 5) % 780,                 // 0–779ms start offset
    seedN: h,
  };
}
const VariationCtx = React.createContext<Variation>({ speed: 1, phase: 0, seedN: 0 });

// ── Looping driver ───────────────────────────────────────────────────────────
// Returns a shared value that ramps 0→1 forever. `pingpong` reverses each cycle
// (0→1→0) for breathing motions; otherwise it's a sawtooth (0→1, snap, repeat)
// used for traveling particles whose opacity envelope hides the snap.
function useLoop(period: number, delay = 0, pingpong = false) {
  const { speed, phase } = React.useContext(VariationCtx);
  const v = useSharedValue(0);
  const dur = period * speed;
  const wait = delay + phase;
  // Low Power Mode / Reduce Motion: the diagram holds at mid-cycle, every part still drawn.
  const calm = useCalmMotion();
  useEffect(() => {
    if (calm) {
      stopLoop(v, 0.5);
      return;
    }
    v.value = withDelay(
      wait,
      withRepeat(
        withTiming(1, {
          duration: dur,
          easing: pingpong ? Easing.inOut(Easing.quad) : Easing.linear,
        }),
        -1,
        pingpong,
      ),
    );
    return () => cancelAnimation(v);
  }, [calm, dur, wait, pingpong, v]);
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
  // D25: motion and fade live on a G (translate + opacity), never as animated props on the SVG text:
  // on the phone those did not apply, so the label sat at y=0 or stacked with others. The text has a
  // static y0, so even unanimated it draws where it starts.
  const props = useAnimatedProps(() => ({
    transform: [{ translateY: (y1 - y0) * t.value }],
    opacity: interpolate(t.value, [0, 0.2, 0.8, 1], [0, 1, 1, 0]),
  }));
  return (
    <AG animatedProps={props}>
      <SvgText x={x} y={y0} textAnchor={anchor} fontSize={size} fontWeight={weight} fill={color} fontFamily={family}>
        {text}
      </SvgText>
    </AG>
  );
}

const ARect = Animated.createAnimatedComponent(Rect);

// ── Faithful web-motion primitives ───────────────────────────────────────────
// These reproduce the original web build's bespoke @keyframes (App.jsx:19164+)
// that the first RN port had flattened into generic pulses. Geometry/paint only
// (cx/cy/r/strokeWidth/stroke/y/opacity) — no scale transforms (crispness rule).

// A 2-circle ligand "key" that flies in, docks, holds, then fades — glp1Key.
function DockKey({ x0, y0, x1, y1, color, period, delay = 0 }: {
  x0: number; y0: number; x1: number; y1: number; color: string; period: number; delay?: number;
}) {
  const t = useLoop(period, delay, false);
  const IN = [0, 0.25, 0.55, 0.8, 1];
  const lead = useAnimatedProps(() => ({
    cx: interpolate(t.value, IN, [x0, x0, x1, x1, x0]),
    cy: interpolate(t.value, IN, [y0, y0, y1, y1, y0]),
    opacity: interpolate(t.value, IN, [0, 1, 1, 0.8, 0]),
  }));
  const trail = useAnimatedProps(() => ({
    cx: interpolate(t.value, IN, [x0 - 5, x0 - 5, x1 - 5, x1 - 5, x0 - 5]),
    cy: interpolate(t.value, IN, [y0 - 1, y0 - 1, y1 - 1, y1 - 1, y0 - 1]),
    opacity: interpolate(t.value, IN, [0, 0.6, 0.6, 0.48, 0]),
  }));
  return (
    <>
      <ACircle animatedProps={lead} r={4} fill={color} />
      <ACircle animatedProps={trail} r={2} fill={color} />
    </>
  );
}

// A particle that advances toward a target, holds, then springs back — repelled
// (fivealphaBounce). Used wherever a ligand is rejected by a blocked enzyme.
function BounceDot({ y, xA, xB, r = 2.5, color, period, delay = 0 }: {
  y: number; xA: number; xB: number; r?: number; color: string; period: number; delay?: number;
}) {
  const t = useLoop(period, delay, false);
  const props = useAnimatedProps(() => ({
    cx: interpolate(t.value, [0, 0.15, 0.5, 0.7, 1], [xA, xA, xB, xB, xA]),
    opacity: interpolate(t.value, [0, 0.15, 0.7, 1], [0, 1, 1, 0]),
  }));
  return <ACircle animatedProps={props} cy={y} r={r} fill={color} />;
}

// One text of a ticking counter — visible only during its slice of the loop.
function TickText({ t, index, total, x, y, text, color, size, weight = '800', family = 'GeistMono-Regular' }: {
  t: SharedValue<number>; index: number; total: number; x: number; y: number;
  text: string; color: string; size: number; weight?: string; family?: string;
}) {
  const props = useAnimatedProps(() => {
    const seg = Math.min(total - 1, Math.floor(t.value * total));
    return { opacity: seg === index ? 1 : 0 };
  });
  // D25: the opacity lives on a G, never on the SVG text itself. On the phone, animated props on a text
  // node did not apply, so all three numbers drew on top of each other (Ipamorelin "120/180/240").
  // Starts hidden except the first, so even a frame before the loop runs shows one number.
  return (
    <AG animatedProps={props} opacity={index === 0 ? 1 : 0}>
      <SvgText x={x} y={y} textAnchor="start" fontSize={size} fontWeight={weight} fill={color} fontFamily={family}>
        {text}
      </SvgText>
    </AG>
  );
}

// A number that steps through values on a loop (ghNum1/2/3) — "120 → 180 → 240".
function TickNumber({ x, y, values, size = 14, period }: {
  x: number; y: number; values: { text: string; color: string }[]; size?: number; period: number;
}) {
  const t = useLoop(period, 0, false);
  return (
    <>
      {values.map((v, i) => ( // index key: static list (animation labels)
        <TickText key={i} t={t} index={i} total={values.length} x={x} y={y} text={v.text} color={v.color} size={size} />
      ))}
    </>
  );
}

// A horizontal line that eases to an offset y and back — vessel-wall dilation
// (pde5WallTop/Bot) or a stress needle drifting down its gauge (adaptoNeedle).
function FlexLine({ x1, x2, y, dy, color, sw = 1.4, opacity = 0.7, period, delay = 0, cap }: {
  x1: number; x2: number; y: number; dy: number; color: string; sw?: number;
  opacity?: number; period: number; delay?: number; cap?: 'round' | 'butt';
}) {
  const t = useLoop(period, delay, true);
  const props = useAnimatedProps(() => {
    const yy = y + dy * t.value;
    return { y1: yy, y2: yy };
  });
  return <ALine animatedProps={props} x1={x1} x2={x2} stroke={color} strokeWidth={sw} opacity={opacity} strokeLinecap={cap ?? 'butt'} />;
}

// A fiber that thickens and brightens on the loop instead of lengthening
// (aasFiber) — the real muscle-fiber growth cue.
function ThickLine({ x1, x2, y, color, swMin = 2, swMax = 6, period, delay = 0 }: {
  x1: number; x2: number; y: number; color: string; swMin?: number; swMax?: number; period: number; delay?: number;
}) {
  const t = useLoop(period, delay, true);
  const props = useAnimatedProps(() => ({
    strokeWidth: swMin + (swMax - swMin) * t.value,
    opacity: 0.55 + 0.45 * t.value,
  }));
  return <ALine animatedProps={props} x1={x1} x2={x2} y1={y} y2={y} stroke={color} strokeLinecap="round" />;
}

// A ring whose stroke cools from one color to another and back (omegaCool) —
// inflammation resolving.
function CoolRing({ cx, cy, r, c0, c1, sw = 1.4, fill = 'none', opacity = 1, period, delay = 0 }: {
  cx: number; cy: number; r: number; c0: string; c1: string; sw?: number;
  fill?: string; opacity?: number; period: number; delay?: number;
}) {
  const t = useLoop(period, delay, true);
  const props = useAnimatedProps(() => ({ stroke: interpolateColor(t.value, [0, 1], [c0, c1]) }));
  return <ACircle animatedProps={props} cx={cx} cy={cy} r={r} fill={fill} strokeWidth={sw} opacity={opacity} />;
}

// An autophagy vacuole ring that expands and dissolves (mtorVacuole).
function VacuoleRing({ cx, cy, color, sw = 1.4, period, delay = 0 }: {
  cx: number; cy: number; color: string; sw?: number; period: number; delay?: number;
}) {
  const t = useLoop(period, delay, false);
  const props = useAnimatedProps(() => ({
    r: interpolate(t.value, [0, 0.3, 0.7, 1], [2, 8, 14, 14]),
    opacity: interpolate(t.value, [0, 0.3, 0.7, 1], [0, 0.6, 0, 0]),
  }));
  return <ACircle animatedProps={props} cx={cx} cy={cy} fill="none" stroke={color} strokeWidth={sw} />;
}

// A speck of debris that fades as its vacuole engulfs it (mtorDebris).
function Debris({ cx, cy, color, period, delay = 0 }: {
  cx: number; cy: number; color: string; period: number; delay?: number;
}) {
  const t = useLoop(period, delay, false);
  const props = useAnimatedProps(() => ({ opacity: interpolate(t.value, [0, 0.3, 0.7, 1], [0.9, 0.9, 0, 0]) }));
  return <ARect animatedProps={props} x={cx - 2} y={cy - 2} width={4} height={4} fill={color} />;
}

// Each diagram is a component returning the SVG children for a 240×88 viewBox.
const DIAGRAMS: Record<string, React.FC<{ a: string }>> = {
  glp1: ({ a }) => (
    <>
      <Line x1={6} y1={62} x2={118} y2={62} stroke={a} strokeWidth={1.2} opacity={0.5} />
      <G transform="translate(48 36)">
        <Path d="M0 26 L0 14 M0 14 L-8 4 M0 14 L8 4" stroke={a} strokeWidth={3} strokeLinecap="round" fill="none" />
      </G>
      {/* receptor dot pulses as the ligand docks */}
      <BreatheCircle cx={48} cy={62} r0={2.5} r1={4} o0={0.6} o1={1} color={a} period={1600} />
      {/* ligand "key" flies in, docks, then fades — repeats */}
      <DockKey x0={80} y0={36} x1={56} y1={40} color={a} period={1900} />
      <G transform="translate(170 44)">
        <Path
          d="M-28 -18 Q-28 -22 -22 -22 L18 -22 Q26 -22 26 -14 Q28 -6 22 4 Q22 22 -10 22 Q-30 22 -28 4 Z"
          fill="none" stroke={a} strokeWidth={1.4} opacity={0.7} strokeLinejoin="round"
        />
      </G>
      {/* food particles drift down slowly = slower gastric emptying */}
      <FlowDot x0={162} y0={34} x1={162} y1={62} r={2} color={a} period={2600} peak={0.85} />
      <FlowDot x0={176} y0={30} x1={176} y1={60} r={1.6} color={a} period={2600} delay={700} peak={0.7} />
      <FlowDot x0={168} y0={40} x1={168} y1={64} r={1.4} color={a} period={2600} delay={1400} peak={0.6} />
      <FlowDot x0={184} y0={32} x1={184} y1={60} r={1.8} color={a} period={2600} delay={1900} peak={0.75} />
      <SvgText x={48} y={80} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">RECEPTOR</SvgText>
      <SvgText x={170} y={80} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">SLOWER EMPTYING</SvgText>
    </>
  ),

  aas: ({ a }) => (
    <>
      {/* muscle fibers thickening + brightening = growth */}
      {[14, 28, 42, 56, 70].map((y, i) => (
        <ThickLine key={y} x1={20} x2={220} y={y} color={livePalette().red} period={1800} delay={i * 180} />
      ))}
      <SvgText x={120} y={84} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">FIBER GROWTH</SvgText>
    </>
  ),

  sarm: ({ a }) => (
    <>
      {/* only the "lit" receptors blink — tissue-selective binding */}
      {[
        { x: 30, lit: true, d: 0 }, { x: 60, lit: false, d: 0 }, { x: 90, lit: true, d: 220 }, { x: 120, lit: false, d: 0 },
        { x: 150, lit: true, d: 440 }, { x: 180, lit: false, d: 0 }, { x: 210, lit: true, d: 660 },
      ].map((rc) =>
        rc.lit ? (
          <FadeG key={rc.x} o0={0.4} o1={1} period={1400} delay={rc.d}>
            <Circle cx={rc.x} cy={14} r={3} fill={a} stroke={a} strokeWidth={1.2} />
          </FadeG>
        ) : (
          <Circle key={rc.x} cx={rc.x} cy={14} r={3} fill="transparent" stroke={a} strokeWidth={1.2} />
        ),
      )}
      {[34, 46, 58].map((y, i) => (
        <ThickLine key={y} x1={20} x2={220} y={y} color={livePalette().red} period={1800} delay={i * 240} />
      ))}
      {/* D25: 12 units apart (was 8), so the two lines never touch */}
      <SvgText x={120} y={73} textAnchor="middle" fontSize={8} fill={a} fontFamily="Geist-Bold">TISSUE SELECTIVE</SvgText>
      <SvgText x={120} y={85} textAnchor="middle" fontSize={8.5} fill={livePalette().muted} fontFamily="Geist-Regular">only some receptors bind</SvgText>
    </>
  ),

  gh: ({ a }) => (
    <>
      <Path
        d="M50 40 Q40 24 60 22 Q70 14 88 22 Q104 18 108 30 Q116 30 114 44 Q112 54 96 56 Q82 60 70 56 Q56 56 50 40 Z"
        fill="none" stroke={a} strokeWidth={1.3} opacity={0.6} strokeLinejoin="round"
      />
      {/* pituitary pulses + radiates */}
      <BreatheCircle cx={84} cy={58} r0={5} r1={7} o0={0.9} o1={1} color={a} period={1200} />
      <Ripple cx={84} cy={58} r0={6} r1={16} color={a} sw={1.4} period={1700} />
      <Ripple cx={84} cy={58} r0={6} r1={16} color={a} sw={1.2} period={1700} delay={850} />
      <G transform="translate(170 50)">
        <SvgText x={0} y={0} fontSize={11} fontWeight="800" fill={a} fontFamily="Geist-Bold">IGF-1</SvgText>
      </G>
      {/* IGF-1 ticks up 120 → 180 → 240 */}
      <TickNumber x={170} y={68} period={2400} values={[{ text: '120', color: '#fff' }, { text: '180', color: '#fff' }, { text: '240', color: a }]} />
      <FadeG o0={0.3} o1={1} period={2400}>
        <Path d="M210 54 L216 48 L222 54" stroke={a} strokeWidth={2} strokeLinecap="round" fill="none" />
      </FadeG>
      <SvgText x={84} y={82} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">PITUITARY PULSE</SvgText>
    </>
  ),

  fivealpha: ({ a }) => (
    <>
      <Circle cx={34} cy={44} r={14} fill="none" stroke={a} strokeWidth={1.2} opacity={0.55} />
      <SvgText x={34} y={48} textAnchor="middle" fontSize={11} fontWeight="800" fill={a} fontFamily="Geist-Bold">T</SvgText>
      <Circle cx={206} cy={44} r={14} fill="none" stroke={livePalette().red} strokeWidth={1.2} opacity={0.35} />
      <SvgText x={206} y={48} textAnchor="middle" fontSize={10} fontWeight="800" fill={livePalette().red} fontFamily="Geist-Bold" opacity={0.5}>DHT</SvgText>
      <G transform="translate(120 44)">
        <Rect x={-22} y={-12} width={44} height={24} rx={6} fill="rgba(239,68,68,0.15)" stroke={livePalette().red} strokeWidth={1.2} />
        <SvgText x={0} y={3} textAnchor="middle" fontSize={8} fontWeight="800" fill={livePalette().red} fontFamily="Geist-Bold">5α-R</SvgText>
      </G>
      {/* pulsing X block */}
      <FadeG o0={0.75} o1={1} period={2000}>
        <Line x1={104} y1={36} x2={136} y2={52} stroke={livePalette().red} strokeWidth={2.4} strokeLinecap="round" />
        <Line x1={136} y1={36} x2={104} y2={52} stroke={livePalette().red} strokeWidth={2.4} strokeLinecap="round" />
      </FadeG>
      {/* testosterone approaches the enzyme, is rejected, bounces back */}
      <BounceDot y={32} xA={52} xB={100} r={2.6} color={a} period={2400} />
      <BounceDot y={44} xA={52} xB={100} r={2.6} color={a} period={2400} delay={700} />
      <BounceDot y={56} xA={52} xB={100} r={2.6} color={a} period={2400} delay={1400} />
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">DHT CONVERSION BLOCKED</SvgText>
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
      {/* growth-factor particles converge on the wound */}
      <FlowDot x0={40} y0={16} x1={120} y1={44} r={2} color={a} period={2400} />
      <FlowDot x0={200} y0={72} x1={120} y1={44} r={2} color={a} period={2400} delay={600} />
      <FlowDot x0={80} y0={76} x1={120} y1={44} r={1.6} color={a} period={2400} delay={1200} />
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">TISSUE REPAIR</SvgText>
    </>
  ),

  ai: ({ a }) => (
    <>
      <Circle cx={34} cy={44} r={14} fill="none" stroke={a} strokeWidth={1.2} opacity={0.55} />
      <SvgText x={34} y={48} textAnchor="middle" fontSize={11} fontWeight="800" fill={a} fontFamily="Geist-Bold">T</SvgText>
      <Circle cx={206} cy={44} r={14} fill="none" stroke={livePalette().violet} strokeWidth={1.2} opacity={0.3} />
      <SvgText x={206} y={48} textAnchor="middle" fontSize={11} fontWeight="800" fill={livePalette().violet} fontFamily="Geist-Bold" opacity={0.45}>E2</SvgText>
      <G transform="translate(120 44)">
        <Rect x={-26} y={-12} width={52} height={24} rx={6} fill="rgba(239,68,68,0.15)" stroke={livePalette().red} strokeWidth={1.2} />
        <SvgText x={0} y={3} textAnchor="middle" fontSize={8} fontWeight="800" fill={livePalette().red} fontFamily="Geist-Bold">AROMATASE</SvgText>
      </G>
      {/* pulsing X block */}
      <FadeG o0={0.75} o1={1} period={2000}>
        <Line x1={102} y1={36} x2={138} y2={52} stroke={livePalette().red} strokeWidth={2.4} strokeLinecap="round" />
        <Line x1={138} y1={36} x2={102} y2={52} stroke={livePalette().red} strokeWidth={2.4} strokeLinecap="round" />
      </FadeG>
      {/* testosterone approaches aromatase, is rejected, bounces back */}
      <BounceDot y={32} xA={52} xB={94} r={2.6} color={a} period={2400} />
      <BounceDot y={44} xA={52} xB={94} r={2.6} color={a} period={2400} delay={520} />
      <BounceDot y={56} xA={52} xB={94} r={2.6} color={a} period={2400} delay={1040} />
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">E2 CONVERSION BLOCKED</SvgText>
    </>
  ),

  serm: ({ a }) => (
    <>
      <Ellipse cx={74} cy={44} rx={32} ry={20} fill="none" stroke={a} strokeWidth={1.3} opacity={0.55} />
      <Circle cx={74} cy={44} r={5} fill={a} opacity={0.8} />
      <G transform="translate(64 44)">
        <Rect x={0} y={-6} width={14} height={12} rx={2} fill="rgba(167,139,250,0.18)" stroke={livePalette().violet} strokeWidth={1.2} />
        <SvgText x={7} y={3} textAnchor="middle" fontSize={8} fontWeight="800" fill={livePalette().violet} fontFamily="Geist-Bold">E</SvgText>
        <Line x1={0} y1={-6} x2={14} y2={6} stroke={livePalette().red} strokeWidth={2} strokeLinecap="round" />
      </G>
      {/* gonadotropins rising in response */}
      <RiseText x={150} y0={34} y1={24} text="LH ↑" color={a} size={10} anchor="start" period={1900} />
      <RiseText x={150} y0={60} y1={50} text="FSH ↑" color={a} size={10} anchor="start" period={1900} delay={750} />
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">ESTROGEN BLOCKED · LH/FSH RISE</SvgText>
    </>
  ),

  dopamine: ({ a }) => (
    <>
      <Ellipse cx={64} cy={32} rx={26} ry={16} fill="none" stroke={a} strokeWidth={1.3} opacity={0.55} />
      <SvgText x={64} y={35} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">PITUITARY</SvgText>
      {/* prolactin drops fall from the pituitary, then fade = suppressed */}
      <FlowDot x0={56} y0={48} x1={56} y1={72} r={2.4} color={livePalette().red} period={2200} peak={0.9} />
      <FlowDot x0={64} y0={48} x1={64} y1={72} r={2.4} color={livePalette().red} period={2200} delay={700} peak={0.9} />
      <FlowDot x0={72} y0={48} x1={72} y1={72} r={2.4} color={livePalette().red} period={2200} delay={1400} peak={0.9} />
      <G transform="translate(120 44)">
        <BreatheCircle cx={0} cy={0} r0={4} r1={5.4} o0={1} o1={0.7} color={a} period={1300} />
        <SvgText x={0} y={3} textAnchor="middle" fontSize={8} fontWeight="800" fill={livePalette().surface} fontFamily="Geist-Bold">DA</SvgText>
      </G>
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">DOPAMINE SUPPRESSES PROLACTIN</SvgText>
    </>
  ),

  mtor: ({ a }) => (
    <>
      <Ellipse cx={120} cy={44} rx={78} ry={30} fill="none" stroke={a} strokeWidth={1.3} opacity={0.5} />
      {/* debris cleared as autophagy vacuoles expand around each speck */}
      {[{ x: 80, y: 36, d: 0 }, { x: 110, y: 50, d: 600 }, { x: 140, y: 34, d: 1200 }, { x: 168, y: 50, d: 1800 }].map((p) => (
        <G key={p.x}>
          <Debris cx={p.x} cy={p.y} color={livePalette().red} period={2400} delay={p.d} />
          <VacuoleRing cx={p.x} cy={p.y} color={a} period={2400} delay={p.d} />
        </G>
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">AUTOPHAGY · CELLULAR CLEANUP</SvgText>
    </>
  ),

  insulin: ({ a }) => (
    <>
      <Line x1={0} y1={44} x2={240} y2={44} stroke={a} strokeWidth={1.4} opacity={0.55} />
      {[80, 120, 160].map((cx, i) => (
        <FadeG key={cx} o0={0.65} o1={1} period={2400} delay={i * 200}>
          <Rect x={cx - 5} y={38} width={10} height={12} rx={2} fill="rgba(0,0,0,0.4)" stroke={a} strokeWidth={1.2} />
        </FadeG>
      ))}
      {/* glucose sinking through the membrane into the cell */}
      {[{ x: 60, d: 0 }, { x: 120, d: 520 }, { x: 180, d: 1040 }].map((g) => (
        <FlowDot key={g.x} x0={g.x} y0={22} x1={g.x} y1={62} r={3} color={a} period={1800} delay={g.d} />
      ))}
      <SvgText x={120} y={28} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">OUTSIDE</SvgText>
      <SvgText x={120} y={68} textAnchor="middle" fontSize={8} fill={a} fontFamily="Geist-Bold">INSIDE CELL</SvgText>
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">GLUCOSE UPTAKE</SvgText>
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
      <SvgText x={170} y={40} fontSize={9} fontWeight="800" fill={a} fontFamily="Geist-Bold">MC4R</SvgText>
      <SvgText x={170} y={54} fontSize={7} fill={livePalette().muted} fontFamily="Geist-Bold">activated</SvgText>
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={livePalette().muted} fontFamily="Geist-Bold">CENTRAL RECEPTOR ACTIVATION</SvgText>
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
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={livePalette().muted} fontFamily="Geist-Bold">SYNAPTIC SIGNALING</SvgText>
    </>
  ),

  pde5: ({ a }) => (
    <>
      {/* vessel walls relax apart = vasodilation */}
      <FlexLine x1={10} x2={230} y={28} dy={-6} color={a} sw={1.4} opacity={0.7} period={3000} />
      <FlexLine x1={10} x2={230} y={60} dy={6} color={a} sw={1.4} opacity={0.7} period={3000} />
      {/* blood streaming through the dilated vessel */}
      {[0, 1, 2, 3].map((i) => (
        <FlowDot key={i} x0={10} y0={44} x1={230} y1={44} r={2.4} color={livePalette().red} period={1700} delay={i * 420} />
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">VASODILATION · FLOW UP</SvgText>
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
        <Rect x={-5} y={-7} width={10} height={14} rx={2} fill="rgba(239,68,68,0.18)" stroke={livePalette().red} strokeWidth={1.2} />
        <Line x1={-4} y1={-6} x2={4} y2={6} stroke={livePalette().red} strokeWidth={1.6} strokeLinecap="round" />
        <Line x1={4} y1={-6} x2={-4} y2={6} stroke={livePalette().red} strokeWidth={1.6} strokeLinecap="round" />
      </G>
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={livePalette().muted} fontFamily="Geist-Bold">REUPTAKE BLOCKED · ALERTNESS UP</SvgText>
    </>
  ),

  mitochondria: ({ a }) => (
    <>
      {[60, 120, 180].map((x, i) => (
        <G key={x} transform={`translate(${x} 44)`}>
          <Ellipse cx={0} cy={0} rx={18} ry={11} fill="rgba(251,191,36,0.12)" stroke={ACCENTS.amber.hi} strokeWidth={1.3} />
          <Path d="M-12 0 Q-8 -4 -4 0 Q0 4 4 0 Q8 -4 12 0" stroke={ACCENTS.amber.hi} strokeWidth={1} fill="none" opacity={0.7} />
          {/* ATP floating off each mitochondrion */}
          <RiseText x={0} y0={-14} y1={-26} text="ATP" color={a} size={6} period={1900} delay={i * 360} />
        </G>
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={livePalette().muted} fontFamily="Geist-Bold">MITOCHONDRIAL OUTPUT</SvgText>
    </>
  ),

  vitamin: ({ a }) => (
    <>
      <Circle cx={36} cy={40} r={12} fill={ACCENTS.amber.hi} opacity={0.85} />
      {/* sun rays shimmering */}
      {[0, 60, 120, 180, 240, 300].map((deg, i) => (
        <FadeG key={deg} o0={0.2} o1={0.75} period={1500} delay={i * 130}>
          <Line
            x1={36} y1={40}
            x2={36 + Math.cos((deg * Math.PI) / 180) * 22}
            y2={40 + Math.sin((deg * Math.PI) / 180) * 22}
            stroke={ACCENTS.amber.hi} strokeWidth={1.4} strokeLinecap="round"
          />
        </FadeG>
      ))}
      {/* the synthesized hormone traveling to its receptor */}
      <FlowDot x0={54} y0={41} x1={180} y1={43} r={3} color={ACCENTS.amber.hi} period={2200} />
      <Ellipse cx={200} cy={44} rx={20} ry={16} fill="none" stroke={a} strokeWidth={1.3} />
      <Circle cx={200} cy={44} r={4} fill={a} />
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={livePalette().muted} fontFamily="Geist-Bold">SUN → HORMONE → RECEPTOR</SvgText>
    </>
  ),

  fatox: ({ a }) => (
    <>
      {/* fat globules shrinking as they're burned */}
      {[50, 90, 130].map((cx, i) => (
        <BreatheCircle
          key={cx} cx={cx} cy={44} r0={14} r1={8} o0={0.9} o1={0.3}
          color="rgba(251,191,36,0.2)" stroke={ACCENTS.amber.hi} sw={1.3} period={1700} delay={i * 200}
        />
      ))}
      {/* endurance output ramping up */}
      {[20, 36, 52, 68].map((y, i) => (
        <GrowLine key={y} x1={180} y1={y} x2a={186} x2b={212} y2={y} color={a} sw={2.4} period={1400} delay={i * 120} />
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={livePalette().muted} fontFamily="Geist-Bold">FAT OXIDATION · ENDURANCE</SvgText>
    </>
  ),

  adaptogen: ({ a }) => (
    <>
      <Rect x={100} y={14} width={40} height={60} rx={6} fill="rgba(0,0,0,0.4)" stroke={a} strokeWidth={1.3} opacity={0.7} />
      <Rect x={102} y={16} width={36} height={20} rx={3} fill={livePalette().red} opacity={0.3} />
      <Rect x={102} y={36} width={36} height={20} fill={ACCENTS.amber.hi} opacity={0.3} />
      <Rect x={102} y={56} width={36} height={18} rx={3} fill={livePalette().green} opacity={0.3} />
      {/* stress needle drifts from the HIGH zone down to CALM and back */}
      <FlexLine x1={98} x2={142} y={24} dy={44} color={a} sw={3} opacity={1} period={3400} cap="round" />
      <SvgText x={160} y={24} fontSize={8} fontWeight="800" fill={livePalette().red} fontFamily="Geist-Bold">HIGH</SvgText>
      <SvgText x={160} y={48} fontSize={8} fontWeight="800" fill={ACCENTS.amber.hi} fontFamily="Geist-Bold">MID</SvgText>
      <SvgText x={160} y={70} fontSize={8} fontWeight="800" fill={livePalette().green} fontFamily="Geist-Bold">CALM</SvgText>
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">CORTISOL DOWN</SvgText>
    </>
  ),

  omega: ({ a }) => (
    <>
      {/* inflamed core cools from red to blue = inflammation resolving */}
      <CoolRing cx={120} cy={44} r={26} c0={livePalette().red} c1={livePalette().cyan} fill="rgba(239,68,68,0.10)" sw={1.4} period={3000} />
      <CoolRing cx={120} cy={44} r={34} c0={livePalette().red} c1={livePalette().cyan} sw={0.8} opacity={0.35} period={3000} />
      {/* mediators drawn inward and resolved */}
      {[0, 72, 144, 216, 288].map((deg, i) => {
        const ox = 120 + Math.cos((deg * Math.PI) / 180) * 38;
        const oy = 44 + Math.sin((deg * Math.PI) / 180) * 22;
        const ix = 120 + Math.cos((deg * Math.PI) / 180) * 20;
        const iy = 44 + Math.sin((deg * Math.PI) / 180) * 12;
        return <FlowDot key={deg} x0={ox} y0={oy} x1={ix} y1={iy} r={2} color={a} period={2000} delay={i * 200} />;
      })}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={livePalette().muted} fontFamily="Geist-Bold">INFLAMMATION DOWN</SvgText>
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
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={livePalette().muted} fontFamily="Geist-Bold">BOTANICAL SUPPORT</SvgText>
    </>
  ),

  // ── Split diagrams — mechanisms distinct enough to earn their own motion ──

  // GIP/GLP-1 dual agonist (Tirzepatide): two incretin receptors, two keys.
  glp1dual: ({ a }) => (
    <>
      <Line x1={6} y1={62} x2={118} y2={62} stroke={a} strokeWidth={1.2} opacity={0.5} />
      <G transform="translate(34 36)">
        <Path d="M0 26 L0 14 M0 14 L-7 5 M0 14 L7 5" stroke={a} strokeWidth={3} strokeLinecap="round" fill="none" />
      </G>
      <G transform="translate(72 36)">
        <Path d="M0 26 L0 14 M0 14 L-7 5 M0 14 L7 5" stroke={a} strokeWidth={3} strokeLinecap="round" fill="none" />
      </G>
      <BreatheCircle cx={34} cy={62} r0={2.2} r1={3.6} o0={0.6} o1={1} color={a} period={1500} />
      <BreatheCircle cx={72} cy={62} r0={2.2} r1={3.6} o0={0.6} o1={1} color={a} period={1500} delay={400} />
      <DockKey x0={60} y0={34} x1={34} y1={40} color={a} period={1900} />
      <DockKey x0={98} y0={34} x1={72} y1={40} color={a} period={1900} delay={600} />
      <G transform="translate(178 44)">
        <Path d="M-24 -16 Q-24 -20 -18 -20 L16 -20 Q24 -20 24 -12 Q26 -5 20 4 Q20 20 -8 20 Q-26 20 -24 4 Z" fill="none" stroke={a} strokeWidth={1.4} opacity={0.7} strokeLinejoin="round" />
      </G>
      <FlowDot x0={170} y0={34} x1={170} y1={60} r={1.8} color={a} period={2600} peak={0.8} />
      <FlowDot x0={184} y0={32} x1={184} y1={58} r={1.6} color={a} period={2600} delay={900} peak={0.7} />
      <SvgText x={54} y={80} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">GIP + GLP-1</SvgText>
      <SvgText x={178} y={80} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">DUAL AGONIST</SvgText>
    </>
  ),

  // GIP/GLP-1/GCG triple agonist (Retatrutide): three receptors + glucagon burn.
  glp1tri: ({ a }) => (
    <>
      <Line x1={6} y1={62} x2={132} y2={62} stroke={a} strokeWidth={1.2} opacity={0.5} />
      {[28, 60, 92].map((x, i) => (
        <G key={x}>
          <G transform={`translate(${x} 38)`}>
            <Path d="M0 24 L0 13 M0 13 L-6 5 M0 13 L6 5" stroke={a} strokeWidth={2.6} strokeLinecap="round" fill="none" />
          </G>
          <BreatheCircle cx={x} cy={62} r0={2} r1={3.4} o0={0.6} o1={1} color={a} period={1500} delay={i * 300} />
          <DockKey x0={x + 22} y0={34} x1={x} y1={42} color={a} period={2000} delay={i * 450} />
        </G>
      ))}
      <RiseText x={178} y0={54} y1={40} text="ENERGY ↑" color={a} size={9} anchor="middle" period={2000} />
      <SvgText x={40} y={80} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">GIP·GLP-1·GCG</SvgText>
      <SvgText x={178} y={80} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">TRIPLE AGONIST</SvgText>
    </>
  ),

  // Amylin analogue (Cagrilintide): satiety signal to the brain + slowed emptying.
  amylin: ({ a }) => (
    <>
      <Path d="M40 34 Q32 22 46 20 Q56 13 70 21 Q84 17 87 28 Q94 28 92 40 Q90 50 74 52 Q60 55 50 51 Q40 49 40 34 Z" fill="none" stroke={a} strokeWidth={1.3} opacity={0.6} strokeLinejoin="round" />
      <RiseText x={64} y0={46} y1={32} text="FULL" color={a} size={8} anchor="middle" period={2000} />
      <G transform="translate(178 44)">
        <Path d="M-26 -17 Q-26 -21 -20 -21 L17 -21 Q25 -21 25 -13 Q27 -5 21 4 Q21 21 -9 21 Q-28 21 -26 4 Z" fill="none" stroke={a} strokeWidth={1.4} opacity={0.7} strokeLinejoin="round" />
      </G>
      <FlowDot x0={170} y0={34} x1={170} y1={60} r={1.8} color={a} period={2800} peak={0.8} />
      <FlowDot x0={184} y0={32} x1={184} y1={58} r={1.6} color={a} period={2800} delay={1000} peak={0.7} />
      <SvgText x={64} y={80} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">SATIETY</SvgText>
      <SvgText x={178} y={80} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">SLOWER EMPTYING</SvgText>
    </>
  ),

  // IGF-1 (LR3): ligand docks the muscle-cell IGF-1 receptor → direct fiber growth.
  igf: ({ a }) => (
    <>
      <G transform="translate(40 36)">
        <Path d="M0 26 L0 14 M0 14 L-7 5 M0 14 L7 5" stroke={a} strokeWidth={3} strokeLinecap="round" fill="none" />
      </G>
      <BreatheCircle cx={40} cy={62} r0={2.4} r1={3.8} o0={0.6} o1={1} color={a} period={1500} />
      <DockKey x0={66} y0={34} x1={40} y1={40} color={a} period={1900} />
      {[26, 40, 54].map((y, i) => (
        <ThickLine key={y} x1={96} x2={214} y={y} color={livePalette().red} period={1700} delay={i * 200} />
      ))}
      <SvgText x={40} y={80} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">IGF-1R</SvgText>
      <SvgText x={154} y={80} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">DIRECT FIBER GROWTH</SvgText>
    </>
  ),

  // GH fragment (AOD-9604): lipolysis of adipocytes without IGF-1 / growth.
  ghfrag: ({ a }) => (
    <>
      {[60, 110, 160].map((cx, i) => (
        <BreatheCircle key={cx} cx={cx} cy={44} r0={16} r1={9} o0={0.9} o1={0.35} color="rgba(251,191,36,0.18)" stroke={ACCENTS.amber.hi} sw={1.3} period={2000} delay={i * 260} />
      ))}
      {[70, 120, 170].map((x, i) => (
        <FlowDot key={x} x0={x} y0={44} x1={x + 16} y1={22} r={1.8} color={ACCENTS.amber.hi} period={2000} delay={i * 300} peak={0.9} />
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">FAT MOBILISED · NO IGF-1</SvgText>
    </>
  ),

  // Gonadotropin (hCG): mimics LH at the Leydig-cell receptor → testosterone.
  gonadotropin: ({ a }) => (
    <>
      <Ellipse cx={70} cy={46} rx={30} ry={22} fill="none" stroke={a} strokeWidth={1.3} opacity={0.6} />
      <DockKey x0={30} y0={20} x1={54} y1={38} color={a} period={2000} />
      <Ripple cx={70} cy={46} r0={6} r1={20} color={a} sw={1.3} period={2000} />
      <RiseText x={150} y0={52} y1={30} text="T ↑" color={a} size={13} anchor="start" period={2000} />
      <RiseText x={188} y0={58} y1={40} text="↑" color={a} size={11} anchor="start" period={2000} delay={600} />
      <SvgText x={70} y={82} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">LH RECEPTOR → TESTOSTERONE</SvgText>
    </>
  ),

  // FGFR3 inhibitor / CNP analogue (achondroplasia): the growth-plate brake is
  // blocked, so the long bone lengthens.
  fgfr: ({ a }) => (
    <>
      <Rect x={16} y={36} width={40} height={16} rx={6} fill="none" stroke={a} strokeWidth={1.4} opacity={0.6} />
      <Rect x={58} y={34} width={8} height={20} rx={2} fill={a} opacity={0.3} />
      <GrowLine x1={70} y1={44} x2a={150} x2b={210} y2={44} color={a} sw={10} period={2400} />
      <FadeG o0={0.7} o1={1} period={2000}>
        <Line x1={54} y1={30} x2={70} y2={58} stroke={livePalette().red} strokeWidth={2.2} strokeLinecap="round" />
        <Line x1={70} y1={30} x2={54} y2={58} stroke={livePalette().red} strokeWidth={2.2} strokeLinecap="round" />
      </FadeG>
      <SvgText x={62} y={22} textAnchor="middle" fontSize={8} fontWeight="800" fill={livePalette().red} fontFamily="Geist-Bold">FGFR3</SvgText>
      <SvgText x={132} y={82} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">GROWTH PLATE · BONE LENGTHENS</SvgText>
    </>
  ),

  // Myostatin inhibitor (Follistatin, YK-11): the growth brake is blocked → fibers
  // grow unchecked.
  myostatin: ({ a }) => (
    <>
      <G transform="translate(44 44)">
        <Rect x={-26} y={-11} width={52} height={22} rx={6} fill="rgba(239,68,68,0.15)" stroke={livePalette().red} strokeWidth={1.2} />
        <SvgText x={0} y={3} textAnchor="middle" fontSize={7.5} fontWeight="800" fill={livePalette().red} fontFamily="Geist-Bold">MSTN</SvgText>
      </G>
      <FadeG o0={0.7} o1={1} period={2000}>
        <Line x1={22} y1={34} x2={66} y2={54} stroke={livePalette().red} strokeWidth={2.4} strokeLinecap="round" />
        <Line x1={66} y1={34} x2={22} y2={54} stroke={livePalette().red} strokeWidth={2.4} strokeLinecap="round" />
      </FadeG>
      {[28, 42, 56].map((y, i) => (
        <ThickLine key={y} x1={90} x2={216} y={y} color={livePalette().red} swMin={3} swMax={8} period={1700} delay={i * 200} />
      ))}
      <SvgText x={150} y={82} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">MYOSTATIN BLOCKED · GROWTH</SvgText>
    </>
  ),

  // 19-nor androgen (Nandrolone, Trenbolone): fiber growth + progesterone-receptor
  // activity — the class's defining trait.
  aas19nor: ({ a }) => (
    <>
      {[16, 30, 44].map((y, i) => (
        <ThickLine key={y} x1={20} x2={176} y={y} color={livePalette().red} period={1800} delay={i * 180} />
      ))}
      <G transform="translate(202 40)">
        <Circle cx={0} cy={0} r={13} fill="none" stroke={livePalette().violet} strokeWidth={1.2} opacity={0.5} />
        <SvgText x={0} y={3} textAnchor="middle" fontSize={8} fontWeight="800" fill={livePalette().violet} fontFamily="Geist-Bold">PR</SvgText>
        <Ripple cx={0} cy={0} r0={6} r1={15} color={livePalette().violet} sw={1.1} period={2200} />
      </G>
      <SvgText x={98} y={66} textAnchor="middle" fontSize={8} fill={a} fontFamily="Geist-Bold">STRONG GROWTH</SvgText>
      <SvgText x={98} y={80} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">+ PROGESTOGENIC</SvgText>
    </>
  ),

  // DHT-derivative (Masteron, Primobolan, DHB): fiber growth that can't aromatise
  // to estrogen — the "dry / hard" profile.
  aasdht: ({ a }) => (
    <>
      {[16, 30, 44].map((y, i) => (
        <ThickLine key={y} x1={20} x2={176} y={y} color={livePalette().red} period={1700} delay={i * 170} />
      ))}
      <G transform="translate(202 40)">
        <Circle cx={0} cy={0} r={13} fill="none" stroke={livePalette().violet} strokeWidth={1.2} opacity={0.3} />
        <SvgText x={0} y={3} textAnchor="middle" fontSize={8} fontWeight="800" fill={livePalette().violet} fontFamily="Geist-Bold" opacity={0.5}>E2</SvgText>
        <FadeG o0={0.7} o1={1} period={2000}>
          <Line x1={-9} y1={-9} x2={9} y2={9} stroke={livePalette().red} strokeWidth={2} strokeLinecap="round" />
          <Line x1={9} y1={-9} x2={-9} y2={9} stroke={livePalette().red} strokeWidth={2} strokeLinecap="round" />
        </FadeG>
      </G>
      <SvgText x={98} y={66} textAnchor="middle" fontSize={8} fill={a} fontFamily="Geist-Bold">DRY / HARD</SvgText>
      <SvgText x={98} y={80} textAnchor="middle" fontSize={8} fill={livePalette().muted} fontFamily="Geist-Bold">NO AROMATISATION</SvgText>
    </>
  ),
};

export function MechanismAnim({ type, accent, seed }: { type: string | null; accent: string; seed?: string }) {
  const { colors } = useTheme();
  const Draw = type ? DIAGRAMS[type] : undefined;
  if (!Draw) return null;
  // Per-compound flavour (tempo/phase) so no two compounds animate identically,
  // even when they share a mechanism diagram. The mechanism itself is unchanged.
  const variation = makeVariation(seed);
  return (
    // Full-width hero treatment — now that the diagrams animate they're the
    // centerpiece of the detail page, not a thumbnail. aspectRatio keeps the
    // SVG box exactly matched to the 240×88 viewBox at any screen width (no
    // letterboxing, no stretching).
    <View
      style={{
        width: '100%',
        aspectRatio: 240 / 88,
        marginBottom: SPACE.md,
        backgroundColor: 'rgba(0,0,0,0.18)',
        borderWidth: 1,
        borderColor: colors.sub,
        borderRadius: 13,
        overflow: 'hidden',
      }}
    >
      <VariationCtx.Provider value={variation}>
        <Svg viewBox="0 0 240 88" width="100%" height="100%">
          <Draw a={accent} />
        </Svg>
      </VariationCtx.Provider>
    </View>
  );
}
