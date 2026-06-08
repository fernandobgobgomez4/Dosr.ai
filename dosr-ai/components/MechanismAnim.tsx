// Compound-mechanism illustrations. Ported from the web build's MechanismAnim
// (App.jsx.txt:2985) — 21 self-contained SVG diagrams, one per mechanism class.
// The web variants loop via CSS @keyframes; React Native has no CSS keyframes,
// so these are rendered as STATIC diagrams (a representative frozen frame).
// Animating the loops with Reanimated is a deferred follow-up pass.
import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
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

// Each diagram is a function returning the SVG children for a 240×88 viewBox.
const DIAGRAMS: Record<string, (a: string) => React.ReactNode> = {
  glp1: (a) => (
    <>
      <Line x1={6} y1={62} x2={118} y2={62} stroke={a} strokeWidth={1.2} opacity={0.5} />
      <G transform="translate(48 36)">
        <Path d="M0 26 L0 14 M0 14 L-8 4 M0 14 L8 4" stroke={a} strokeWidth={3} strokeLinecap="round" fill="none" />
        <Circle cx={0} cy={26} r={2.5} fill={a} />
      </G>
      <G transform="translate(44 56)">
        <Circle cx={0} cy={0} r={4} fill={a} />
        <Circle cx={-5} cy={-1} r={2} fill={a} opacity={0.6} />
      </G>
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
      <SvgText x={48} y={80} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">RECEPTOR</SvgText>
      <SvgText x={170} y={80} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">SLOWER EMPTYING</SvgText>
    </>
  ),

  aas: (a) => (
    <>
      {[14, 28, 42, 56, 70].map((y) => (
        <Line key={y} x1={20} y1={y} x2={220} y2={y} stroke="#fb7185" strokeWidth={3} strokeLinecap="round" />
      ))}
      <SvgText x={120} y={84} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">FIBER GROWTH</SvgText>
    </>
  ),

  sarm: (a) => (
    <>
      {[
        { x: 30, lit: true }, { x: 60, lit: false }, { x: 90, lit: true }, { x: 120, lit: false },
        { x: 150, lit: true }, { x: 180, lit: false }, { x: 210, lit: true },
      ].map((r) => (
        <Circle key={r.x} cx={r.x} cy={14} r={3} fill={r.lit ? a : 'transparent'} stroke={a} strokeWidth={1.2} />
      ))}
      {[34, 46, 58].map((y) => (
        <Line key={y} x1={20} y1={y} x2={220} y2={y} stroke="#fb7185" strokeWidth={3} strokeLinecap="round" />
      ))}
      <SvgText x={120} y={76} textAnchor="middle" fontSize={8} fill={a} fontFamily="Geist-Bold">TISSUE SELECTIVE</SvgText>
      <SvgText x={120} y={84} textAnchor="middle" fontSize={8.5} fill={MUTED} fontFamily="Geist-Regular">only some receptors bind</SvgText>
    </>
  ),

  gh: (a) => (
    <>
      <Path
        d="M50 40 Q40 24 60 22 Q70 14 88 22 Q104 18 108 30 Q116 30 114 44 Q112 54 96 56 Q82 60 70 56 Q56 56 50 40 Z"
        fill="none" stroke={a} strokeWidth={1.3} opacity={0.6} strokeLinejoin="round"
      />
      <Circle cx={84} cy={58} r={5} fill={a} />
      <Circle cx={84} cy={58} r={9} fill="none" stroke={a} strokeWidth={1.4} opacity={0.5} />
      <Circle cx={84} cy={58} r={14} fill="none" stroke={a} strokeWidth={1.2} opacity={0.3} />
      <G transform="translate(170 50)">
        <SvgText x={0} y={0} fontSize={11} fontWeight="800" fill={a} fontFamily="Geist-Bold">IGF-1</SvgText>
        <SvgText x={0} y={14} fontSize={14} fontWeight="800" fill="#fff" fontFamily="GeistMono-Regular">120</SvgText>
        <Path d="M40 4 L46 -2 L52 4" stroke={a} strokeWidth={2} strokeLinecap="round" fill="none" />
      </G>
      <SvgText x={84} y={82} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">PITUITARY PULSE</SvgText>
    </>
  ),

  fivealpha: (a) => (
    <>
      <Circle cx={34} cy={44} r={14} fill="none" stroke={a} strokeWidth={1.2} opacity={0.55} />
      <SvgText x={34} y={48} textAnchor="middle" fontSize={11} fontWeight="800" fill={a} fontFamily="Geist-Bold">T</SvgText>
      <Circle cx={206} cy={44} r={14} fill="none" stroke="#fb7185" strokeWidth={1.2} opacity={0.35} />
      <SvgText x={206} y={48} textAnchor="middle" fontSize={10} fontWeight="800" fill="#fb7185" fontFamily="Geist-Bold" opacity={0.5}>DHT</SvgText>
      <G transform="translate(120 44)">
        <Rect x={-22} y={-12} width={44} height={24} rx={6} fill="rgba(251,113,133,0.15)" stroke="#fb7185" strokeWidth={1.2} />
        <SvgText x={0} y={3} textAnchor="middle" fontSize={8} fontWeight="800" fill="#fb7185" fontFamily="Geist-Bold">5α-R</SvgText>
        <Line x1={-16} y1={-8} x2={16} y2={8} stroke="#fb7185" strokeWidth={2.4} strokeLinecap="round" />
        <Line x1={16} y1={-8} x2={-16} y2={8} stroke="#fb7185" strokeWidth={2.4} strokeLinecap="round" />
      </G>
      {[32, 44, 56].map((y) => (
        <Circle key={y} cx={76} cy={y} r={2.5} fill={a} />
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">DHT CONVERSION BLOCKED</SvgText>
    </>
  ),

  healing: (a) => (
    <>
      <Line x1={20} y1={44} x2={100} y2={44} stroke={a} strokeWidth={3} opacity={0.45} strokeLinecap="round" />
      <Line x1={140} y1={44} x2={220} y2={44} stroke={a} strokeWidth={3} opacity={0.45} strokeLinecap="round" />
      {[0, 9, 18, 27, 36].map((dx) => (
        <Line key={dx} x1={101 + dx} y1={38} x2={108 + dx} y2={50} stroke={a} strokeWidth={1.8} strokeLinecap="round" />
      ))}
      <Circle cx={116} cy={40} r={2} fill={a} />
      <Circle cx={122} cy={48} r={2} fill={a} />
      <Circle cx={120} cy={53} r={1.6} fill={a} />
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">TISSUE REPAIR</SvgText>
    </>
  ),

  ai: (a) => (
    <>
      <Circle cx={34} cy={44} r={14} fill="none" stroke={a} strokeWidth={1.2} opacity={0.55} />
      <SvgText x={34} y={48} textAnchor="middle" fontSize={11} fontWeight="800" fill={a} fontFamily="Geist-Bold">T</SvgText>
      <Circle cx={206} cy={44} r={14} fill="none" stroke="#a78bfa" strokeWidth={1.2} opacity={0.3} />
      <SvgText x={206} y={48} textAnchor="middle" fontSize={11} fontWeight="800" fill="#a78bfa" fontFamily="Geist-Bold" opacity={0.45}>E2</SvgText>
      <G transform="translate(120 44)">
        <Rect x={-26} y={-12} width={52} height={24} rx={6} fill="rgba(251,113,133,0.15)" stroke="#fb7185" strokeWidth={1.2} />
        <SvgText x={0} y={3} textAnchor="middle" fontSize={8} fontWeight="800" fill="#fb7185" fontFamily="Geist-Bold">AROMATASE</SvgText>
        <Line x1={-18} y1={-8} x2={18} y2={8} stroke="#fb7185" strokeWidth={2.4} strokeLinecap="round" />
        <Line x1={18} y1={-8} x2={-18} y2={8} stroke="#fb7185" strokeWidth={2.4} strokeLinecap="round" />
      </G>
      {[32, 44, 56].map((y) => (
        <Circle key={y} cx={76} cy={y} r={2.5} fill={a} />
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">E2 CONVERSION BLOCKED</SvgText>
    </>
  ),

  serm: (a) => (
    <>
      <Ellipse cx={74} cy={44} rx={32} ry={20} fill="none" stroke={a} strokeWidth={1.3} opacity={0.55} />
      <Circle cx={74} cy={44} r={5} fill={a} opacity={0.8} />
      <G transform="translate(64 44)">
        <Rect x={0} y={-6} width={14} height={12} rx={2} fill="rgba(167,139,250,0.18)" stroke="#a78bfa" strokeWidth={1.2} />
        <SvgText x={7} y={3} textAnchor="middle" fontSize={8} fontWeight="800" fill="#a78bfa" fontFamily="Geist-Bold">E</SvgText>
        <Line x1={0} y1={-6} x2={14} y2={6} stroke="#fb7185" strokeWidth={2} strokeLinecap="round" />
      </G>
      <SvgText x={150} y={30} fontSize={10} fontWeight="800" fill={a} fontFamily="Geist-Bold">LH ↑</SvgText>
      <SvgText x={150} y={56} fontSize={10} fontWeight="800" fill={a} fontFamily="Geist-Bold">FSH ↑</SvgText>
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">ESTROGEN BLOCKED · LH/FSH RISE</SvgText>
    </>
  ),

  dopamine: (a) => (
    <>
      <Ellipse cx={64} cy={32} rx={26} ry={16} fill="none" stroke={a} strokeWidth={1.3} opacity={0.55} />
      <SvgText x={64} y={35} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">PITUITARY</SvgText>
      {[{ x: 56, y: 52 }, { x: 64, y: 60 }, { x: 72, y: 68 }].map((p) => (
        <Circle key={p.x} cx={p.x} cy={p.y} r={2.4} fill="#fb7185" />
      ))}
      <G transform="translate(120 44)">
        <Circle cx={0} cy={0} r={4} fill={a} />
        <SvgText x={0} y={3} textAnchor="middle" fontSize={8} fontWeight="800" fill="#0e0e11" fontFamily="Geist-Bold">DA</SvgText>
      </G>
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">DOPAMINE SUPPRESSES PROLACTIN</SvgText>
    </>
  ),

  mtor: (a) => (
    <>
      <Ellipse cx={120} cy={44} rx={78} ry={30} fill="none" stroke={a} strokeWidth={1.3} opacity={0.5} />
      {[{ x: 80, y: 36 }, { x: 110, y: 50 }, { x: 140, y: 34 }, { x: 168, y: 50 }].map((p) => (
        <G key={p.x} transform={`translate(${p.x} ${p.y})`}>
          <Rect x={-2} y={-2} width={4} height={4} fill="#fb7185" />
          <Circle cx={0} cy={0} r={6} fill="none" stroke={a} strokeWidth={1.4} opacity={0.6} />
        </G>
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">AUTOPHAGY · CELLULAR CLEANUP</SvgText>
    </>
  ),

  insulin: (a) => (
    <>
      <Line x1={0} y1={44} x2={240} y2={44} stroke={a} strokeWidth={1.4} opacity={0.55} />
      {[80, 120, 160].map((cx) => (
        <Rect key={cx} x={cx - 5} y={38} width={10} height={12} rx={2} fill="rgba(0,0,0,0.4)" stroke={a} strokeWidth={1.2} />
      ))}
      {[{ x: 60, y: 26 }, { x: 120, y: 44 }, { x: 180, y: 62 }].map((p) => (
        <Circle key={p.x} cx={p.x} cy={p.y} r={3} fill={a} />
      ))}
      <SvgText x={120} y={28} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">OUTSIDE</SvgText>
      <SvgText x={120} y={68} textAnchor="middle" fontSize={8} fill={a} fontFamily="Geist-Bold">INSIDE CELL</SvgText>
      <SvgText x={120} y={82} textAnchor="middle" fontSize={8} fill={MUTED} fontFamily="Geist-Bold">GLUCOSE UPTAKE</SvgText>
    </>
  ),

  melanocortin: (a) => (
    <>
      <Path
        d="M60 38 Q50 22 70 20 Q82 12 100 22 Q120 16 124 30 Q132 30 130 44 Q128 56 110 58 Q92 62 80 58 Q66 56 60 38 Z"
        fill="none" stroke={a} strokeWidth={1.3} opacity={0.6} strokeLinejoin="round"
      />
      <Circle cx={96} cy={40} r={5} fill={a} />
      <Circle cx={96} cy={40} r={10} fill="none" stroke={a} strokeWidth={1.4} opacity={0.5} />
      <SvgText x={170} y={40} fontSize={9} fontWeight="800" fill={a} fontFamily="monospace">MC4R</SvgText>
      <SvgText x={170} y={54} fontSize={7} fill={MUTED} fontFamily="monospace">activated</SvgText>
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">CENTRAL RECEPTOR ACTIVATION</SvgText>
    </>
  ),

  nootropic: (a) => (
    <>
      {[40, 120, 200].map((cx) => (
        <Circle key={cx} cx={cx} cy={44} r={14} fill="none" stroke={a} strokeWidth={1.3} opacity={0.7} />
      ))}
      <Line x1={54} y1={44} x2={80} y2={44} stroke={a} strokeWidth={1.2} opacity={0.5} />
      <Line x1={134} y1={44} x2={160} y2={44} stroke={a} strokeWidth={1.2} opacity={0.5} />
      {[67, 100, 147].map((cx) => (
        <Circle key={cx} cx={cx} cy={44} r={2.2} fill={a} />
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">SYNAPTIC SIGNALING</SvgText>
    </>
  ),

  pde5: (a) => (
    <>
      <Line x1={10} y1={28} x2={230} y2={28} stroke={a} strokeWidth={1.4} opacity={0.7} />
      <Line x1={10} y1={60} x2={230} y2={60} stroke={a} strokeWidth={1.4} opacity={0.7} />
      {[40, 93, 146, 199].map((cx) => (
        <Circle key={cx} cx={cx} cy={44} r={2.2} fill="#fb7185" />
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">VASODILATION · FLOW UP</SvgText>
    </>
  ),

  wakefulness: (a) => (
    <>
      <Circle cx={50} cy={44} r={16} fill="none" stroke={a} strokeWidth={1.3} opacity={0.7} />
      <Circle cx={190} cy={44} r={16} fill="none" stroke={a} strokeWidth={1.3} opacity={0.7} />
      <Line x1={66} y1={44} x2={174} y2={44} stroke={a} strokeWidth={1} opacity={0.4} strokeDasharray="2,3" />
      {[100, 120, 140].map((cx) => (
        <Circle key={cx} cx={cx} cy={44} r={2.5} fill={a} />
      ))}
      <G transform="translate(174 44)">
        <Rect x={-5} y={-7} width={10} height={14} rx={2} fill="rgba(251,113,133,0.18)" stroke="#fb7185" strokeWidth={1.2} />
        <Line x1={-4} y1={-6} x2={4} y2={6} stroke="#fb7185" strokeWidth={1.6} strokeLinecap="round" />
        <Line x1={4} y1={-6} x2={-4} y2={6} stroke="#fb7185" strokeWidth={1.6} strokeLinecap="round" />
      </G>
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">REUPTAKE BLOCKED · ALERTNESS UP</SvgText>
    </>
  ),

  mitochondria: (a) => (
    <>
      {[60, 120, 180].map((x) => (
        <G key={x} transform={`translate(${x} 44)`}>
          <Ellipse cx={0} cy={0} rx={18} ry={11} fill="rgba(251,191,36,0.12)" stroke="#fbbf24" strokeWidth={1.3} />
          <Path d="M-12 0 Q-8 -4 -4 0 Q0 4 4 0 Q8 -4 12 0" stroke="#fbbf24" strokeWidth={1} fill="none" opacity={0.7} />
          <SvgText x={0} y={-16} textAnchor="middle" fontSize={6} fontWeight="800" fill={a} fontFamily="monospace">ATP</SvgText>
        </G>
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">MITOCHONDRIAL OUTPUT</SvgText>
    </>
  ),

  vitamin: (a) => (
    <>
      <Circle cx={36} cy={40} r={12} fill="#fbbf24" opacity={0.85} />
      {[0, 60, 120, 180, 240, 300].map((deg) => (
        <Line
          key={deg}
          x1={36} y1={40}
          x2={36 + Math.cos((deg * Math.PI) / 180) * 22}
          y2={40 + Math.sin((deg * Math.PI) / 180) * 22}
          stroke="#fbbf24" strokeWidth={1.4} opacity={0.6} strokeLinecap="round"
        />
      ))}
      <Circle cx={118} cy={42} r={3} fill="#fbbf24" />
      <Ellipse cx={200} cy={44} rx={20} ry={16} fill="none" stroke={a} strokeWidth={1.3} />
      <Circle cx={200} cy={44} r={4} fill={a} />
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">SUN → HORMONE → RECEPTOR</SvgText>
    </>
  ),

  fatox: (a) => (
    <>
      {[50, 90, 130].map((cx) => (
        <Circle key={cx} cx={cx} cy={44} r={14} fill="rgba(251,191,36,0.2)" stroke="#fbbf24" strokeWidth={1.3} />
      ))}
      {[20, 36, 52, 68].map((y, i) => (
        <Line key={y} x1={180} y1={y} x2={180 + (i + 1) * 10} y2={y} stroke={a} strokeWidth={2.4} strokeLinecap="round" />
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">FAT OXIDATION · ENDURANCE</SvgText>
    </>
  ),

  adaptogen: (a) => (
    <>
      <Rect x={100} y={14} width={40} height={60} rx={6} fill="rgba(0,0,0,0.4)" stroke={a} strokeWidth={1.3} opacity={0.7} />
      <Rect x={102} y={16} width={36} height={20} rx={3} fill="#fb7185" opacity={0.3} />
      <Rect x={102} y={36} width={36} height={20} fill="#fbbf24" opacity={0.3} />
      <Rect x={102} y={56} width={36} height={18} rx={3} fill="#10b981" opacity={0.3} />
      <Line x1={98} y1={64} x2={142} y2={64} stroke={a} strokeWidth={2.4} strokeLinecap="round" />
      <SvgText x={160} y={24} fontSize={8} fontWeight="800" fill="#fb7185" fontFamily="monospace">HIGH</SvgText>
      <SvgText x={160} y={48} fontSize={8} fontWeight="800" fill="#fbbf24" fontFamily="monospace">MID</SvgText>
      <SvgText x={160} y={70} fontSize={8} fontWeight="800" fill="#10b981" fontFamily="monospace">CALM</SvgText>
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">CORTISOL DOWN</SvgText>
    </>
  ),

  omega: (a) => (
    <>
      <Circle cx={120} cy={44} r={26} fill="rgba(251,113,133,0.18)" stroke="#fb7185" strokeWidth={1.4} />
      <Circle cx={120} cy={44} r={34} fill="none" stroke="#fb7185" strokeWidth={0.8} opacity={0.35} />
      {[0, 72, 144, 216, 288].map((deg) => (
        <Circle
          key={deg}
          cx={120 + Math.cos((deg * Math.PI) / 180) * 38}
          cy={44 + Math.sin((deg * Math.PI) / 180) * 22}
          r={2} fill={a} opacity={0.9}
        />
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">INFLAMMATION DOWN</SvgText>
    </>
  ),

  botanical: (a) => (
    <>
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
      {[40, 80, 160, 200].map((cx) => (
        <Circle key={cx} cx={cx} cy={58} r={1.6} fill={a} />
      ))}
      <SvgText x={120} y={82} textAnchor="middle" fontSize={7} fill={MUTED} fontFamily="monospace">BOTANICAL SUPPORT</SvgText>
    </>
  ),
};

export function MechanismAnim({ type, accent }: { type: string | null; accent: string }) {
  const { colors } = useTheme();
  const draw = type ? DIAGRAMS[type] : undefined;
  if (!draw) return null;
  return (
    <View
      style={{
        alignSelf: 'center',
        width: '100%',
        maxWidth: 280,
        height: 88,
        marginBottom: 10,
        backgroundColor: 'rgba(0,0,0,0.18)',
        borderWidth: 1,
        borderColor: colors.sub,
        borderRadius: 11,
        overflow: 'hidden',
      }}
    >
      <Svg viewBox="0 0 240 88" width="100%" height="100%">
        {draw(accent)}
      </Svg>
    </View>
  );
}
