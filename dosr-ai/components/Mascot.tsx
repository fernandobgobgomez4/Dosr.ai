// Mascot — the DOSR-AI character. Ported from the web build (App.jsx.txt:2400+):
//   - <Mascot> the SVG character with per-pose faces
//   - <MascotProvider> / useMascot() the global pose + speech-bubble channel
//   - <MascotCorner> the pinned bottom-left fixture
// CSS keyframe float/breathe become Reanimated loops. SVG <animate> (the
// legacy "scanning" scan-line) is not supported by react-native-svg, so that
// line renders static — see the TODO in renderFace.
//
// Tour revamp §5 additions: a pointing arm (`pointAt`, aimed from a target
// rect's direction), a one-shot sparkle burst (`sparkle`, fired on gate
// completion), and four new poses — waving, explaining, encouraging,
// impressed. Both new props are optional and undefined outside the tour, so
// every existing call site renders byte-identically.
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { MOTION } from '../lib/motion';
import { Image, Keyboard, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useRouter, usePathname } from 'expo-router';
import { PandaFigure, usePanda } from './Panda';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { useTheme } from '../lib/ThemeContext';
import { useAppData } from '../lib/AppDataContext';
import { haptic } from '../lib/haptics';
import { emitTourEvent, isTourEventsActive } from '../lib/tourEvents';
import { registerTourRemeasureHandler, registerTourTarget } from '../lib/tourTargets';
import { useTourFlags } from '../lib/tourFlags';
import { SOCIAL_ENABLED } from '../lib/featureFlags';
import { fonts } from '../lib/theme';
import { Icon } from './Icon';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { useProfile } from '../lib/profile';
import { weekDay } from '../lib/firstWeek';
import { localDateStr } from '../lib/dates';

export type MascotPose =
  | 'idle'
  | 'happy'
  | 'cheering'
  | 'celebrating'
  | 'proud'
  | 'worried'
  | 'sad'
  | 'thinking'
  | 'sleeping'
  | 'scanning'
  | 'searching'
  | 'success'
  | 'empty'
  | 'waving'
  | 'explaining'
  | 'encouraging'
  | 'impressed';

// Face features are drawn light on the dark #1a1a22 body; #0e0e11 (the old
// value) left the face near-invisible. Eye glints flip to the body tone.
const DARK = '#ececf0';
const GLINT = '#1a1a22';

// ─── FACE ──────────────────────────────────────────────────────────────────
function renderFace(pose: MascotPose, accent: string, lookAt: { x: number; y: number }) {
  const dx = (lookAt.x || 0) * 1.5;
  const dy = (lookAt.y || 0) * 1.5;

  if (pose === 'sleeping') {
    return (
      <G>
        <Path d="M40 50 Q42 48 44 50" stroke={DARK} strokeWidth={1.5} fill="none" strokeLinecap="round" />
        <Path d="M56 50 Q58 48 60 50" stroke={DARK} strokeWidth={1.5} fill="none" strokeLinecap="round" />
        <SvgText x={68} y={40} fontSize={8} fill={accent} fontFamily="Geist-Bold" fontWeight="700" opacity={0.7}>z</SvgText>
        <SvgText x={74} y={34} fontSize={6} fill={accent} fontFamily="Geist-Bold" fontWeight="700" opacity={0.5}>z</SvgText>
      </G>
    );
  }
  if (pose === 'happy') {
    return (
      <G>
        <Path d="M40 51 Q42 48 44 51" stroke={DARK} strokeWidth={1.6} fill="none" strokeLinecap="round" />
        <Path d="M56 51 Q58 48 60 51" stroke={DARK} strokeWidth={1.6} fill="none" strokeLinecap="round" />
        <Path d="M44 60 Q50 65 56 60" stroke={DARK} strokeWidth={1.5} fill="none" strokeLinecap="round" />
        <Ellipse cx={36} cy={58} rx={2.5} ry={1.4} fill={accent} opacity={0.35} />
        <Ellipse cx={64} cy={58} rx={2.5} ry={1.4} fill={accent} opacity={0.35} />
      </G>
    );
  }
  if (pose === 'cheering' || pose === 'celebrating') {
    return (
      <G>
        <Path d="M39 51 Q42 47 45 51" stroke={DARK} strokeWidth={1.7} fill="none" strokeLinecap="round" />
        <Path d="M55 51 Q58 47 61 51" stroke={DARK} strokeWidth={1.7} fill="none" strokeLinecap="round" />
        <Line x1={33} y1={46} x2={36} y2={48} stroke={accent} strokeWidth={1.2} strokeLinecap="round" opacity={0.7} />
        <Line x1={64} y1={48} x2={67} y2={46} stroke={accent} strokeWidth={1.2} strokeLinecap="round" opacity={0.7} />
        <Path d="M42 60 Q50 70 58 60 Q54 64 50 64 Q46 64 42 60 Z" fill={DARK} stroke={DARK} strokeWidth={1.4} strokeLinejoin="round" />
        <Ellipse cx={36} cy={60} rx={3} ry={1.7} fill={accent} opacity={0.4} />
        <Ellipse cx={64} cy={60} rx={3} ry={1.7} fill={accent} opacity={0.4} />
        {pose === 'celebrating' && (
          <>
            <Path d="M14 18 L15.4 21.2 L18.8 21.6 L16.2 23.9 L17 27.2 L14 25.4 L11 27.2 L11.8 23.9 L9.2 21.6 L12.6 21.2 Z" fill={accent} opacity={0.95} />
            <Path d="M86 22 L87.1 24.5 L89.7 24.8 L87.7 26.6 L88.3 29.2 L86 27.8 L83.7 29.2 L84.3 26.6 L82.3 24.8 L84.9 24.5 Z" fill={accent} opacity={0.95} />
          </>
        )}
      </G>
    );
  }
  if (pose === 'proud') {
    return (
      <G>
        <Ellipse cx={42 + dx} cy={50 + dy} rx={2.2} ry={1.6} fill={DARK} />
        <Ellipse cx={58 + dx} cy={50 + dy} rx={2.2} ry={1.6} fill={DARK} />
        <Circle cx={42.5 + dx} cy={49.7 + dy} r={0.7} fill={GLINT} />
        <Circle cx={58.5 + dx} cy={49.7 + dy} r={0.7} fill={GLINT} />
        <Path d="M42 61 Q50 65 58 61" stroke={DARK} strokeWidth={1.6} fill="none" strokeLinecap="round" />
        <Ellipse cx={36} cy={58} rx={2.5} ry={1.4} fill={accent} opacity={0.4} />
        <Ellipse cx={64} cy={58} rx={2.5} ry={1.4} fill={accent} opacity={0.4} />
      </G>
    );
  }
  if (pose === 'worried') {
    return (
      <G>
        <Line x1={38} y1={44} x2={46} y2={46} stroke={DARK} strokeWidth={1.5} strokeLinecap="round" />
        <Line x1={54} y1={46} x2={62} y2={44} stroke={DARK} strokeWidth={1.5} strokeLinecap="round" />
        <Circle cx={42 + dx} cy={51 + dy} r={2} fill={DARK} />
        <Circle cx={58 + dx} cy={51 + dy} r={2} fill={DARK} />
        <Circle cx={42.5 + dx} cy={50.5 + dy} r={0.6} fill={GLINT} />
        <Circle cx={58.5 + dx} cy={50.5 + dy} r={0.6} fill={GLINT} />
        <Line x1={44} y1={62} x2={56} y2={62} stroke={DARK} strokeWidth={1.5} strokeLinecap="round" />
      </G>
    );
  }
  if (pose === 'sad') {
    return (
      <G>
        <Path d="M39 50 Q42 53 45 51" stroke={DARK} strokeWidth={1.6} fill="none" strokeLinecap="round" />
        <Path d="M55 51 Q58 53 61 50" stroke={DARK} strokeWidth={1.6} fill="none" strokeLinecap="round" />
        <Circle cx={42 + dx} cy={51 + dy} r={1.6} fill={DARK} />
        <Circle cx={58 + dx} cy={51 + dy} r={1.6} fill={DARK} />
        <Path d="M44 64 Q50 60 56 64" stroke={DARK} strokeWidth={1.5} fill="none" strokeLinecap="round" />
      </G>
    );
  }
  if (pose === 'thinking') {
    return (
      <G>
        <Circle cx={42 + dx} cy={50 + dy} r={2.2} fill={DARK} />
        <Circle cx={42.5 + dx} cy={49.5 + dy} r={0.7} fill={GLINT} />
        <Circle cx={58 - 1.2} cy={50 - 1.2} r={2.2} fill={DARK} />
        <Circle cx={58 - 1.5} cy={50 - 1.5} r={0.7} fill={GLINT} />
        <Path d="M44 62 Q49 61 54 63" stroke={DARK} strokeWidth={1.4} fill="none" strokeLinecap="round" />
      </G>
    );
  }
  if (pose === 'scanning') {
    // TODO: the web build animated this scan line via SVG <animate>, which
    // react-native-svg does not support. Animate with Reanimated if "scanning"
    // is needed as more than a static legacy pose.
    return (
      <G>
        <Path d="M40 50 L44 50" stroke={DARK} strokeWidth={1.8} strokeLinecap="round" />
        <Path d="M56 50 L60 50" stroke={DARK} strokeWidth={1.8} strokeLinecap="round" />
        <Path d="M46 62 Q50 60 54 62" stroke={DARK} strokeWidth={1.4} fill="none" strokeLinecap="round" />
        <Line x1={20} y1={45} x2={80} y2={45} stroke={accent} strokeWidth={1} strokeDasharray="2,2" opacity={0.6} />
      </G>
    );
  }
  if (pose === 'searching') {
    return (
      <G>
        <Circle cx={42} cy={50} r={2} fill={DARK} />
        <Circle cx={42.5} cy={49.5} r={0.6} fill={GLINT} />
        <Circle cx={58} cy={50} r={2} fill={DARK} />
        <Circle cx={58.5} cy={49.5} r={0.6} fill={GLINT} />
        <Circle cx={50} cy={62} r={2} fill="none" stroke={DARK} strokeWidth={1.2} />
        <G transform="translate(72 32) rotate(-15)">
          <Circle cx={0} cy={0} r={6} fill="none" stroke={accent} strokeWidth={1.6} />
          <Circle cx={0} cy={0} r={6} fill={accent} opacity={0.15} />
          <Line x1={4} y1={4} x2={9} y2={9} stroke={accent} strokeWidth={2} strokeLinecap="round" />
        </G>
      </G>
    );
  }
  if (pose === 'success') {
    return (
      <G>
        <Path d="M40 50 Q42 47 44 50" stroke={DARK} strokeWidth={1.6} fill="none" strokeLinecap="round" />
        <Path d="M56 50 Q58 47 60 50" stroke={DARK} strokeWidth={1.6} fill="none" strokeLinecap="round" />
        <Path d="M42 60 Q50 68 58 60" stroke={DARK} strokeWidth={1.6} fill="none" strokeLinecap="round" />
        <G opacity={0.8}>
          <Circle cx={22} cy={35} r={1.5} fill={accent} />
          <Circle cx={78} cy={38} r={1.2} fill={accent} />
          <Circle cx={20} cy={62} r={1} fill={accent} />
          <Circle cx={82} cy={58} r={1.4} fill={accent} />
        </G>
      </G>
    );
  }
  if (pose === 'empty') {
    return (
      <G>
        <Circle cx={42 + dx} cy={50 + dy} r={2} fill={DARK} />
        <Circle cx={42.5 + dx} cy={49.5 + dy} r={0.6} fill={GLINT} />
        <Circle cx={58 + dx} cy={50 + dy} r={2} fill={DARK} />
        <Circle cx={58.5 + dx} cy={49.5 + dy} r={0.6} fill={GLINT} />
        <Line x1={46} y1={62} x2={54} y2={62} stroke={DARK} strokeWidth={1.4} strokeLinecap="round" />
      </G>
    );
  }
  if (pose === 'waving') {
    // Bright hello — arc eyes + open grin. The raised arm itself comes from
    // the default waving arm in <Mascot> (see WAVE_POINT below).
    return (
      <G>
        <Path d="M39 51 Q42 47.5 45 51" stroke={DARK} strokeWidth={1.7} fill="none" strokeLinecap="round" />
        <Path d="M55 51 Q58 47.5 61 51" stroke={DARK} strokeWidth={1.7} fill="none" strokeLinecap="round" />
        <Path d="M43 60 Q50 67 57 60 Q53.5 63.5 50 63.5 Q46.5 63.5 43 60 Z" fill={DARK} stroke={DARK} strokeWidth={1.4} strokeLinejoin="round" />
        <Ellipse cx={36} cy={58.5} rx={2.7} ry={1.5} fill={accent} opacity={0.38} />
        <Ellipse cx={64} cy={58.5} rx={2.7} ry={1.5} fill={accent} opacity={0.38} />
      </G>
    );
  }
  if (pose === 'explaining') {
    // Mid-sentence: pupils track the thing being described, brows lifted, a
    // small open "talking" mouth.
    return (
      <G>
        <Path d="M39 44.5 Q42 43 45 44" stroke={DARK} strokeWidth={1.3} fill="none" strokeLinecap="round" />
        <Path d="M55 44 Q58 43 61 44.5" stroke={DARK} strokeWidth={1.3} fill="none" strokeLinecap="round" />
        <Circle cx={42 + dx} cy={50 + dy} r={2.2} fill={DARK} />
        <Circle cx={42.5 + dx} cy={49.5 + dy} r={0.7} fill={GLINT} />
        <Circle cx={58 + dx} cy={50 + dy} r={2.2} fill={DARK} />
        <Circle cx={58.5 + dx} cy={49.5 + dy} r={0.7} fill={GLINT} />
        <Ellipse cx={50} cy={61.5} rx={4} ry={2.5} fill={DARK} />
      </G>
    );
  }
  if (pose === 'encouraging') {
    // "You've got this" — big grin, strong cheeks, two little cheer ticks.
    return (
      <G>
        <Path d="M38.5 51 Q42 47 45.5 51" stroke={DARK} strokeWidth={1.7} fill="none" strokeLinecap="round" />
        <Path d="M54.5 51 Q58 47 61.5 51" stroke={DARK} strokeWidth={1.7} fill="none" strokeLinecap="round" />
        <Path d="M41.5 60 Q50 69 58.5 60 Q54 64.5 50 64.5 Q46 64.5 41.5 60 Z" fill={DARK} stroke={DARK} strokeWidth={1.4} strokeLinejoin="round" />
        <Ellipse cx={35.5} cy={59} rx={3} ry={1.7} fill={accent} opacity={0.45} />
        <Ellipse cx={64.5} cy={59} rx={3} ry={1.7} fill={accent} opacity={0.45} />
        <Line x1={30} y1={41} x2={27} y2={37} stroke={accent} strokeWidth={1.3} strokeLinecap="round" opacity={0.7} />
        <Line x1={70} y1={41} x2={73} y2={37} stroke={accent} strokeWidth={1.3} strokeLinecap="round" opacity={0.7} />
      </G>
    );
  }
  if (pose === 'impressed') {
    // Wide "wow" — big tracked eyes, raised brows, small 'o' mouth, tiny
    // glints at the temples. This is the gate-completion reaction face.
    return (
      <G>
        <Path d="M38.5 43 Q42 41 45.5 43" stroke={DARK} strokeWidth={1.4} fill="none" strokeLinecap="round" />
        <Path d="M54.5 43 Q58 41 61.5 43" stroke={DARK} strokeWidth={1.4} fill="none" strokeLinecap="round" />
        <Circle cx={42 + dx} cy={50 + dy} r={3} fill={DARK} />
        <Circle cx={42.8 + dx} cy={49.2 + dy} r={0.9} fill={GLINT} />
        <Circle cx={58 + dx} cy={50 + dy} r={3} fill={DARK} />
        <Circle cx={58.8 + dx} cy={49.2 + dy} r={0.9} fill={GLINT} />
        <Circle cx={50} cy={62} r={3} fill="none" stroke={DARK} strokeWidth={1.6} />
        <Line x1={31} y1={46} x2={34} y2={48} stroke={accent} strokeWidth={1.2} strokeLinecap="round" opacity={0.75} />
        <Line x1={66} y1={48} x2={69} y2={46} stroke={accent} strokeWidth={1.2} strokeLinecap="round" opacity={0.75} />
      </G>
    );
  }
  // idle — default friendly face
  return (
    <G>
      <Circle cx={42 + dx} cy={50 + dy} r={2.2} fill={DARK} />
      <Circle cx={42.5 + dx} cy={49.5 + dy} r={0.7} fill={GLINT} />
      <Circle cx={58 + dx} cy={50 + dy} r={2.2} fill={DARK} />
      <Circle cx={58.5 + dx} cy={49.5 + dy} r={0.7} fill={GLINT} />
      <Path d="M44 60 Q50 64 56 60" stroke={DARK} strokeWidth={1.4} fill="none" strokeLinecap="round" />
      <Ellipse cx={36} cy={58} rx={2.5} ry={1.4} fill={accent} opacity={0.35} />
      <Ellipse cx={64} cy={58} rx={2.5} ry={1.4} fill={accent} opacity={0.35} />
    </G>
  );
}

// ─── POINTING ARM (tour revamp §5.1) ─────────────────────────────────────────
// One limb aimed continuously at the target's direction — this covers the
// up / down / left / right / diagonal variants by picking the shoulder on
// whichever side of the body faces the target and rotating a curved arm
// around it (clamped so steep aims become steep diagonals instead of
// crossing the face). Pure render-time SVG: the whole character, arm
// included, rides the existing float/sway/pop container transforms —
// composing with them, not replacing them.
const ARM_LEN = 21;
const ARM_MAX_DEG = 75;
// Default raised arm for the 'waving' pose when nothing is being pointed at.
const WAVE_POINT = { x: 0.55, y: -0.85 };

function renderPointingArm(point: { x: number; y: number }, tint: string) {
  const mag = Math.hypot(point.x, point.y);
  if (mag < 0.05) return null;
  const nx = point.x / mag;
  const ny = point.y / mag;
  const side: 1 | -1 = nx >= 0 ? 1 : -1; // 1 = right shoulder
  const sx = 50 + 17 * side;
  const sy = 57;
  // Angle from the shoulder's outward horizontal, clamped to the arm's range.
  let deg = (Math.atan2(ny, nx * side) * 180) / Math.PI;
  deg = Math.max(-ARM_MAX_DEG, Math.min(ARM_MAX_DEG, deg));
  const rad = (deg * Math.PI) / 180;
  const hx = sx + side * ARM_LEN * Math.cos(rad);
  const hy = sy + ARM_LEN * Math.sin(rad);
  // Slight elbow sag perpendicular to the limb for a hand-drawn feel.
  let px = -Math.sin(rad) * side;
  let py = Math.cos(rad);
  if (py < 0) {
    px = -px;
    py = -py;
  }
  const mx = (sx + hx) / 2 + px * 2.2;
  const my = (sy + hy) / 2 + py * 2.2;
  const d = `M ${sx} ${sy} Q ${mx} ${my} ${hx} ${hy}`;
  return (
    <G>
      {/* tint edge under, dark body over — matches the body's outline look */}
      <Path d={d} stroke={tint} strokeWidth={7} strokeLinecap="round" fill="none" opacity={0.9} />
      <Path d={d} stroke="#1a1a22" strokeWidth={4.6} strokeLinecap="round" fill="none" />
      {/* fingertip */}
      <Circle cx={hx} cy={hy} r={2} fill={tint} />
    </G>
  );
}

// ─── SPARKLE BURST (tour revamp §5.2) ────────────────────────────────────────
// One-shot celebration glimmer fired on the RISING EDGE of the `sparkle`
// prop (the tour's gate-completion reaction) — never a loop. Particles are
// plain Views layered over the Svg, so animating their scale cannot trip
// react-native-svg's bitmap-cache rasterization; the standing "no continuous
// scale on the SVG" rule is untouched. They live inside the same animated
// container, so they float/sway with the character.
const SPARKLE_MS = 620;
const SPARKLE_PARTICLES = [
  { deg: -90, dist: 40, delay: 0.0, kind: 'diamond', s: 9 },
  { deg: -38, dist: 34, delay: 0.08, kind: 'dot', s: 5 },
  { deg: -142, dist: 34, delay: 0.08, kind: 'dot', s: 5 },
  { deg: -12, dist: 40, delay: 0.16, kind: 'diamond', s: 7 },
  { deg: -168, dist: 40, delay: 0.16, kind: 'diamond', s: 7 },
  { deg: -64, dist: 46, delay: 0.24, kind: 'dot', s: 4 },
  { deg: -116, dist: 46, delay: 0.24, kind: 'dot', s: 4 },
] as const;
type SparkleCfg = (typeof SPARKLE_PARTICLES)[number];

function SparkleParticle({
  progress,
  cfg,
  tint,
  size,
}: {
  progress: { value: number };
  cfg: SparkleCfg;
  tint: string;
  size: number;
}) {
  const scale = size / 96;
  const style = useAnimatedStyle(() => {
    const local = Math.min(Math.max((progress.value - cfg.delay) / (1 - cfg.delay), 0), 1);
    const ease = 1 - (1 - local) * (1 - local); // easeOutQuad, worklet-safe
    const rad = (cfg.deg * Math.PI) / 180;
    const opacity = local <= 0 || local >= 1 ? 0 : local < 0.2 ? local / 0.2 : 1 - (local - 0.2) / 0.8;
    return {
      opacity,
      transform: [
        { translateX: Math.cos(rad) * cfg.dist * ease * scale },
        { translateY: Math.sin(rad) * cfg.dist * ease * scale },
        { rotate: cfg.kind === 'diamond' ? `${45 + 90 * ease}deg` : '0deg' },
        { scale: 0.4 + 0.6 * ease },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: size / 2 - cfg.s / 2,
          top: size * 0.34 - cfg.s / 2,
          width: cfg.s,
          height: cfg.s,
          backgroundColor: tint,
          borderRadius: cfg.kind === 'dot' ? cfg.s / 2 : 2,
        },
        style,
      ]}
    />
  );
}

function SparkleBurst({ trigger, tint, size }: { trigger: boolean; tint: string; size: number }) {
  // Rest state is progress = 1 → every particle computes opacity 0.
  const progress = useSharedValue(1);
  const prevTrigger = useRef(false);
  useEffect(() => {
    if (trigger && !prevTrigger.current) {
      progress.value = 0;
      progress.value = withTiming(1, {
        duration: SPARKLE_MS,
        easing: Easing.out(Easing.quad),
      });
    }
    prevTrigger.current = trigger;
  }, [trigger, progress]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {SPARKLE_PARTICLES.map((cfg, i) => ( // index key: static list (particles)
        <SparkleParticle key={i} progress={progress} cfg={cfg} tint={tint} size={size} />
      ))}
    </View>
  );
}

type MascotProps = {
  pose?: MascotPose;
  size?: number;
  accent?: string;
  lookAt?: { x: number; y: number };
  // Direction to point the arm at (same normalized space as lookAt — the
  // tour passes the direction it derives from the target's registered rect).
  // undefined/null = no arm, except 'waving' which raises a default arm.
  pointAt?: { x: number; y: number } | null;
  // Rising edge fires the one-shot sparkle burst (gate completion). Leave
  // undefined (every non-tour call site does) and the layer isn't mounted.
  sparkle?: boolean;
};

// The red panda stands in for the jar everywhere <Mascot> is drawn (empty states, the coach's
// avatar, Labs, the celebration popup): each jar pose maps to the closest panda pose. The jar
// below stays as JarMascot for reference; nothing renders it.
const PANDA_POSE: Record<MascotPose, number> = {
  idle: require('../assets/mascot/peek-neutral.png'),
  waving: require('../assets/mascot/peek-neutral.png'),
  explaining: require('../assets/mascot/peek-neutral.png'),
  encouraging: require('../assets/mascot/peek-neutral.png'),
  happy: require('../assets/mascot/peek-neutral.png'),
  cheering: require('../assets/mascot/jump.png'),
  celebrating: require('../assets/mascot/jump.png'),
  proud: require('../assets/mascot/flex.png'),
  success: require('../assets/mascot/flex.png'),
  impressed: require('../assets/mascot/flex.png'),
  worried: require('../assets/mascot/peek-sad.png'),
  sad: require('../assets/mascot/peek-sad.png'),
  thinking: require('../assets/mascot/peek-look.png'),
  scanning: require('../assets/mascot/peek-look.png'),
  searching: require('../assets/mascot/peek-look.png'),
  sleeping: require('../assets/mascot/peek-sleep.png'),
  empty: require('../assets/mascot/peek-sleep.png'),
};

export function Mascot({ pose = 'idle', size = 96 }: MascotProps) {
  return (
    <Image
      source={PANDA_POSE[pose] ?? PANDA_POSE.idle}
      style={{ width: size, height: size }}
      resizeMode="contain"
      accessibilityIgnoresInvertColors
    />
  );
}

export function JarMascot({
  pose = 'idle',
  size = 96,
  accent,
  lookAt = { x: 0, y: 0 },
  pointAt = null,
  sparkle,
}: MascotProps) {
  const { colors } = useTheme();
  const tint = accent ?? colors.em;
  // Unique gradient id per Mascot instance — react-native-svg resolves <Defs>
  // refs by id globally, so two Mascots sharing id="mascotBody" caused one
  // to render with a black fill (notable when the corner mascot + the
  // tutorial mascot mounted at the same time).
  const gradientId = useId();

  // Gentle float loop — replaces the web build's CSS keyframes. translateY only:
  // continuous scale on an SVG triggers bitmap-cache rasterization on some
  // devices, which made the mascot look pixelated.
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(
      withTiming(1, { duration: 4000, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [t]);

  // Idle sway — a subtle continuous tilt so the character feels alive even at
  // rest (rotation, not scale, so it doesn't pixelate the SVG).
  const sway = useSharedValue(0);
  useEffect(() => {
    sway.value = withRepeat(
      withTiming(1, { duration: 3200, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [sway]);

  // Reaction pop — a quick spring scale-pop fired whenever the expression
  // (pose) changes, so reactions read as animated rather than a hard cut. This
  // is a ONE-SHOT transient pop (settles in ~300ms), not a continuous scale
  // loop, so the pixelation rule from the earlier fix still holds.
  const pop = useSharedValue(1);
  useEffect(() => {
    pop.value = withSequence(
      withTiming(1.12, { duration: 110, easing: Easing.out(Easing.quad) }),
      withSpring(1, MOTION.character.mascot),
    );
  }, [pose, pop]);

  const floatStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -3 * t.value },
      { rotate: `${(sway.value - 0.5) * 3}deg` },
      { scale: pop.value },
    ],
  }));

  const armPoint = pointAt ?? (pose === 'waving' ? WAVE_POINT : null);

  return (
    <Animated.View style={[{ width: size, height: size * 1.05 }, floatStyle]}>
      <Svg width={size} height={size * 1.05} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#1a1a22" />
            <Stop offset="100%" stopColor="#101015" />
          </LinearGradient>
        </Defs>
        <G>
          <Circle cx={50} cy={60} r={38} fill={tint} opacity={0.08} />
          <Circle cx={50} cy={60} r={30} fill={tint} opacity={0.12} />
          <Path
            d="M30 32 Q30 22 40 22 L60 22 Q70 22 70 32 L70 78 Q70 90 50 90 Q30 90 30 78 Z"
            fill={`url(#${gradientId})`}
            stroke={tint}
            strokeWidth={1.2}
            opacity={0.95}
          />
          <Path
            d="M32 70 Q40 67 50 70 Q60 73 68 70 L68 78 Q68 88 50 88 Q32 88 32 78 Z"
            fill={tint}
            opacity={0.22}
          />
          <Rect x={36} y={14} width={28} height={10} rx={3} fill="#22222a" stroke={tint} strokeWidth={1} opacity={0.95} />
          <Line x1={40} y1={19} x2={60} y2={19} stroke={tint} strokeWidth={0.8} opacity={0.6} />
        </G>
        {armPoint && renderPointingArm(armPoint, tint)}
        {renderFace(pose, tint, lookAt)}
      </Svg>
      {sparkle !== undefined && <SparkleBurst trigger={sparkle} tint={tint} size={size} />}
    </Animated.View>
  );
}

// ─── CONTEXT ─────────────────────────────────────────────────────────────────
export type MascotBubble = { text: string; pose: MascotPose; id: number };

type SayOptions = { duration?: number; pose?: MascotPose; urgent?: boolean };

type MascotContextValue = {
  pose: MascotPose;
  bubble: MascotBubble | null;
  say: (text: string, opts?: SayOptions) => void;
  reactMascot: (pose: MascotPose, duration?: number) => void;
  dismissBubble: () => void;
};

const MascotContext = createContext<MascotContextValue>({
  pose: 'idle',
  bubble: null,
  say: () => {},
  reactMascot: () => {},
  dismissBubble: () => {},
});

export const useMascot = () => useContext(MascotContext);

// 2 minutes between non-urgent tips — keeps the mascot from spamming chatter.
const MASCOT_THROTTLE_MS = 2 * 60 * 1000;

export function MascotProvider({ children }: { children: React.ReactNode }) {
  const [pose, setPose] = useState<MascotPose>('idle');
  const [bubble, setBubble] = useState<MascotBubble | null>(null);
  // Settings toggle — when off, the mascot stays silent entirely.
  const { mascotChatter } = useAppData();

  const poseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSay = useRef(0);

  const reactMascot = useCallback((next: MascotPose, duration = 1200) => {
    setPose(next);
    if (poseTimer.current) clearTimeout(poseTimer.current);
    poseTimer.current = setTimeout(() => setPose('idle'), duration);
  }, []);

  const dismissBubble = useCallback(() => {
    if (bubbleTimer.current) clearTimeout(bubbleTimer.current);
    bubbleTimer.current = null;
    // Also reset the pose timer so the face doesn't change again after the
    // bubble fades out — that was the post-dismiss flicker.
    if (poseTimer.current) clearTimeout(poseTimer.current);
    poseTimer.current = null;
    setPose('idle');
    setBubble(null);
  }, []);

  const say = useCallback(
    (text: string, opts: SayOptions = {}) => {
      if (!text || !mascotChatter) return;
      const now = Date.now();
      if (!opts.urgent && now - lastSay.current < MASCOT_THROTTLE_MS) return;
      lastSay.current = now;
      const duration = opts.duration ?? 5000;
      const nextPose = opts.pose || 'happy';
      setBubble({ text, pose: nextPose, id: now });
      setPose(nextPose);
      if (bubbleTimer.current) clearTimeout(bubbleTimer.current);
      if (poseTimer.current) clearTimeout(poseTimer.current);
      bubbleTimer.current = setTimeout(() => setBubble(null), duration);
      poseTimer.current = setTimeout(() => setPose('idle'), duration);
    },
    [mascotChatter],
  );

  const value = useMemo<MascotContextValue>(
    () => ({ pose, bubble, say, reactMascot, dismissBubble }),
    [pose, bubble, say, reactMascot, dismissBubble],
  );

  return <MascotContext.Provider value={value}>{children}</MascotContext.Provider>;
}

// ─── CORNER FIXTURE ──────────────────────────────────────────────────────────
// Pinned in the bottom-LEFT corner, just above the tab bar. Reads the global
// pose + bubble from context.
//
// Tap behaviour: if a bubble is showing, dismiss it; otherwise open the AI
// Coach. (No quick-action menu — tapping the mascot is simply "talk to DOSR".)
//
// Bubble enters with Reanimated FadeIn and exits with FadeOut. Rendered inside
// each route group's _layout so it composites above pushed Stack screens.

// Routes that suppress the corner — startup flow + the AI Coach screen (which
// IS the mascot, so the corner button would be redundant there).
const HIDDEN_ROUTES = [
  '/disclaimer',
  '/onboarding',
  // The nutrition walkthrough is full-screen; the corner mascot would sit on its Continue button.
  '/more/nutrition-onboarding',
  '/sign-in',
  '/sign-up',
  '/verify-email',
  '/auth-callback',
  '/forgot-password',
  '/reset-password',
  '/more/assistant',
  // Action bars pinned at the bottom right, where he sits ("Fill the rest", the lift page's cues).
  '/more/meals',
  '/more/plate',
  '/more/lift-guide',
  // Never on the Social feed (mascot spec). While social is off that route renders Learn,
  // where he belongs, so it is only hidden when the feed is on.
  ...(SOCIAL_ENABLED ? ['/social'] : []),
];

// Views that sit over a route without being one (the Library's kept lift page,
// 11-02) hide the corner the same way: useHideMascotCorner(true) while shown.
let viewHides = 0;
const viewHideSubs = new Set<() => void>();
const subscribeViewHides = (f: () => void) => {
  viewHideSubs.add(f);
  return () => {
    viewHideSubs.delete(f);
  };
};
export function useHideMascotCorner(on: boolean) {
  useEffect(() => {
    if (!on) return;
    viewHides += 1;
    viewHideSubs.forEach((f) => f());
    return () => {
      viewHides -= 1;
      viewHideSubs.forEach((f) => f());
    };
  }, [on]);
}

/**
 * Everything that floats over the bottom of a screen (the panda corner, the Gym Mode pill, the
 * rest pill) hides on the same pages: pinned bottom action bars, full-screen flows, a kept view
 * like the Library lift page, and while the keyboard is up (Home audit 11-21: the pills covered
 * those pages' bottom buttons, "Gym Mode looks out of place on some pages").
 */
export function useBottomChromeHidden(): boolean {
  const hiddenByView = useSyncExternalStore(subscribeViewHides, () => viewHides > 0);
  const pathname = usePathname();
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const subs = [
      Keyboard.addListener('keyboardWillShow', () => setKeyboard(true)),
      Keyboard.addListener('keyboardWillHide', () => setKeyboard(false)),
      Keyboard.addListener('keyboardDidShow', () => setKeyboard(true)),
      Keyboard.addListener('keyboardDidHide', () => setKeyboard(false)),
    ];
    return () => subs.forEach((x) => x.remove());
  }, []);
  return HIDDEN_ROUTES.includes(pathname) || hiddenByView || keyboard;
}

export function MascotCorner() {
  const hiddenByView = useSyncExternalStore(subscribeViewHides, () => viewHides > 0);
  const { colors } = useTheme();
  const { bubble, dismissBubble, say } = useMascot();
  const router = useRouter();
  const pathname = usePathname();
  const tour = useTourFlags();
  const panda = usePanda();
  // Hidden while the keyboard is up, so he never sits on an input.
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardWillShow', () => setKeyboard(true));
    const b = Keyboard.addListener('keyboardWillHide', () => setKeyboard(false));
    const c = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const d = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => [a, b, c, d].forEach((x) => x.remove());
  }, []);
  const onHome = pathname === '/';
  // The panda IS the coach, but nothing said so (walkthrough, 11-05). Until they
  // open the coach once: a small chat badge on him, and in their first week one
  // line a day on Home. Both go away for good after the first open.
  const { userId } = useLocalUserId();
  const [coachFound, setCoachFound, coachFoundHydrated] = usePersistentState<boolean>(scopedKey('coachDiscovered', userId), false);
  const [hintDay, setHintDay, hintDayHydrated] = usePersistentState<string>(scopedKey('coachHintDay', userId), '');
  const [profile] = useProfile();
  const firstWeek = weekDay(profile?.openedAt ?? null) !== null;
  // One mascot on screen, ever (TOUR_SPEC_V2 §2.1): while the tour runs the
  // card's jar is the mascot — the corner hides, EXCEPT on the corner-mascot
  // step, where the corner is the hole's subject and the card jar hides.
  const hidden =
    HIDDEN_ROUTES.includes(pathname) || hiddenByView || keyboard || (tour.active && !tour.cornerStep);

  // Tour target (step 11). The corner is absolutely positioned and never
  // scrolls, so one measurement per layout is enough. All hooks sit above
  // the hidden-route early return (rules of hooks).
  const btnRef = useRef<View>(null);
  const measureCorner = useCallback(() => {
    btnRef.current?.measureInWindow((x, y, width, height) =>
      registerTourTarget('mascot:corner', { x, y, width, height }),
    );
  }, []);
  useEffect(() => {
    if (hidden) registerTourTarget('mascot:corner', null);
    else measureCorner();
  }, [hidden, measureCorner]);
  useEffect(() => {
    registerTourRemeasureHandler('mascot', measureCorner);
    return () => {
      registerTourRemeasureHandler('mascot', null);
      registerTourTarget('mascot:corner', null);
    };
  }, [measureCorner]);

  const today = localDateStr();
  useEffect(() => {
    if (!onHome || hidden || !coachFoundHydrated || !hintDayHydrated || coachFound || !firstWeek || hintDay === today) return;
    const t = setTimeout(() => {
      setHintDay(today);
      say('Tap me anytime to ask your coach.');
    }, 6000);
    return () => clearTimeout(t);
  }, [onHome, hidden, coachFoundHydrated, hintDayHydrated, coachFound, firstWeek, hintDay, today, setHintDay, say]);

  // Set before the early return so the hook order never changes.
  const shrugging = useRef(false);
  if (hidden) return null;

  const onTap = () => {
    haptic('light');
    // Step 11's gate — any corner tap counts. Hard no-op outside the tour.
    emitTourEvent('mascot:tapped');
    if (bubble) {
      dismissBubble();
      return;
    }
    // While the tour runs, the tap's job is completing the gate; the tour
    // owns navigation, so skip the Coach push (no sub-second screen flash,
    // and the free tier's coach surface is never opened by the tour).
    if (isTourEventsActive()) return;
    const openCoach = () => {
      if (!coachFound) setCoachFound(true);
      router.push({ pathname: '/more/assistant', params: { from: 'panda' } });
    };
    // Sulking on Home: he shrugs, then opens the coach anyway. The sulk used to
    // swallow every tap until something was logged, so the coach felt frozen (11-04).
    if (onHome && panda?.sulking) {
      if (shrugging.current) return;
      shrugging.current = true;
      panda.shrug();
      setTimeout(() => {
        shrugging.current = false;
        openCoach();
      }, 900);
      return;
    }
    openCoach();
  };

  return (
    <View style={styles.cornerWrap} pointerEvents="box-none">
      <View style={styles.cornerInner}>
        {bubble && (
          <Animated.View entering={FadeIn.duration(MOTION.duration.nav)} exiting={FadeOut.duration(MOTION.duration.fast)}>
            <Pressable
              onPress={dismissBubble}
              style={[styles.bubble, { backgroundColor: colors.card, borderColor: colors.emLine }]}
            >
              <Text style={[styles.bubbleText, { color: colors.text }]}>{bubble.text}</Text>
              <View
                style={[styles.bubbleTail, { backgroundColor: colors.card, borderColor: colors.emLine }]}
              />
            </Pressable>
          </Animated.View>
        )}
        <Pressable
          ref={btnRef}
          onLayout={measureCorner}
          onPress={onTap}
          accessibilityLabel="Open AI Coach"
          style={styles.mascotBtn}
        >
          {/* Sweatband off until Alex's DOSR-AI headband art lands (10-29); it read as a stray accent strip. */}
          <PandaFigure home={onHome} sweatband={false} />
          {coachFoundHydrated && !coachFound && (
            <View pointerEvents="none" style={[styles.chatBadge, { backgroundColor: colors.em, borderColor: colors.bg }]}>
              <Icon name="msg" size={11} color="#04110b" strokeWidth={2.6} />
            </View>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Outer wrapper spans the full screen; pointerEvents=box-none lets the empty
  // area pass touches through to the screen underneath — only the mascot button
  // and any bubble intercept.
  cornerWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
  },
  // Bottom-right, peeking over the tab bar: the screen area ends at its top edge.
  cornerInner: {
    position: 'absolute',
    right: 10,
    bottom: 0,
    alignItems: 'flex-end',
    gap: 8,
  },
  // Bubble + tail colors come from the theme at render time (colors.card), so
  // the chat bubble follows accent/theme changes instead of a baked-in hex.
  bubble: {
    maxWidth: 240,
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingTop: 9,
    paddingBottom: 10,
  },
  bubbleText: {
    fontSize: 11.5,
    lineHeight: 17,
    fontWeight: '500',
    fontFamily: fonts.medium,
  },
  bubbleTail: {
    position: 'absolute',
    bottom: -5,
    right: 34,
    width: 10,
    height: 10,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    transform: [{ rotate: '45deg' }],
  },
  // "Tap to talk": top-right of the panda, like a message badge on an app icon.
  chatBadge: {
    position: 'absolute',
    top: -2,
    right: 2,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mascotBtn: {
    minWidth: 84,
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
  },
});
