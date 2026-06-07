// Mascot — the DOSR.AI character. Ported from the web build (App.jsx.txt:2400+):
//   - <Mascot> the SVG character with per-pose faces
//   - <MascotProvider> / useMascot() the global pose + speech-bubble channel
//   - <MascotCorner> the pinned bottom-left fixture
// CSS keyframe float/breathe become Reanimated loops. SVG <animate> (the
// legacy "scanning" scan-line) is not supported by react-native-svg, so that
// line renders static — see the TODO in renderFace.
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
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
import { usePersistentState } from '../lib/storage';
import { haptic } from '../lib/haptics';
import { fonts } from '../lib/theme';
import { Icon, type IconName } from './Icon';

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
  | 'empty';

const DARK = '#0e0e11';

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
        <Circle cx={42.5 + dx} cy={49.7 + dy} r={0.7} fill="#fff" />
        <Circle cx={58.5 + dx} cy={49.7 + dy} r={0.7} fill="#fff" />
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
        <Circle cx={42.5 + dx} cy={50.5 + dy} r={0.6} fill="#fff" />
        <Circle cx={58.5 + dx} cy={50.5 + dy} r={0.6} fill="#fff" />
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
        <Circle cx={42.5 + dx} cy={49.5 + dy} r={0.7} fill="#fff" />
        <Circle cx={58 - 1.2} cy={50 - 1.2} r={2.2} fill={DARK} />
        <Circle cx={58 - 1.5} cy={50 - 1.5} r={0.7} fill="#fff" />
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
        <Circle cx={42.5} cy={49.5} r={0.6} fill="#fff" />
        <Circle cx={58} cy={50} r={2} fill={DARK} />
        <Circle cx={58.5} cy={49.5} r={0.6} fill="#fff" />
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
        <Circle cx={42.5 + dx} cy={49.5 + dy} r={0.6} fill="#fff" />
        <Circle cx={58 + dx} cy={50 + dy} r={2} fill={DARK} />
        <Circle cx={58.5 + dx} cy={49.5 + dy} r={0.6} fill="#fff" />
        <Line x1={46} y1={62} x2={54} y2={62} stroke={DARK} strokeWidth={1.4} strokeLinecap="round" />
      </G>
    );
  }
  // idle — default friendly face
  return (
    <G>
      <Circle cx={42 + dx} cy={50 + dy} r={2.2} fill={DARK} />
      <Circle cx={42.5 + dx} cy={49.5 + dy} r={0.7} fill="#fff" />
      <Circle cx={58 + dx} cy={50 + dy} r={2.2} fill={DARK} />
      <Circle cx={58.5 + dx} cy={49.5 + dy} r={0.7} fill="#fff" />
      <Path d="M44 60 Q50 64 56 60" stroke={DARK} strokeWidth={1.4} fill="none" strokeLinecap="round" />
      <Ellipse cx={36} cy={58} rx={2.5} ry={1.4} fill={accent} opacity={0.35} />
      <Ellipse cx={64} cy={58} rx={2.5} ry={1.4} fill={accent} opacity={0.35} />
    </G>
  );
}

type MascotProps = {
  pose?: MascotPose;
  size?: number;
  accent?: string;
  lookAt?: { x: number; y: number };
};

export function Mascot({ pose = 'idle', size = 96, accent, lookAt = { x: 0, y: 0 } }: MascotProps) {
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
      withSpring(1, { damping: 6, stiffness: 220, mass: 0.5 }),
    );
  }, [pose, pop]);

  const floatStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -3 * t.value },
      { rotate: `${(sway.value - 0.5) * 3}deg` },
      { scale: pop.value },
    ],
  }));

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
        {renderFace(pose, tint, lookAt)}
      </Svg>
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
  const [mascotChatter] = usePersistentState<boolean>('mascotChatter', true);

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
// Pinned bottom-left. Reads the global pose + bubble from context.
//
// Tap behaviour:
//   1. If a bubble is showing → dismiss it.
//   2. Otherwise → toggle a small quick-action menu (Log Dose / Log Food /
//      Log Weight / Ask Coach). Each action navigates to its screen.
//
// Bubble enters with Reanimated FadeIn and exits with FadeOut.
// The corner is rendered inside each route group's _layout (tabs + more) so it
// composites above pushed Stack screens, not behind them.

type QuickAction = {
  key: string;
  label: string;
  icon: IconName;
  go: (router: ReturnType<typeof useRouter>) => void;
};

const QUICK_ACTIONS: QuickAction[] = [
  {
    key: 'dose',
    label: 'Log Dose',
    icon: 'droplet',
    // Route to Home with a flag; Home's effect opens the LogModal.
    go: (router) => router.push({ pathname: '/', params: { openLog: '1' } }),
  },
  {
    key: 'food',
    label: 'Log Food',
    icon: 'flame',
    go: (router) => router.push('/more/food'),
  },
  {
    key: 'weight',
    label: 'Log Weight',
    icon: 'trend',
    go: (router) => router.push('/more/progress'),
  },
  {
    key: 'coach',
    label: 'Ask Coach',
    icon: 'spark',
    go: (router) => router.push('/more/assistant'),
  },
];

// Routes that suppress the corner — startup flow + the AI Coach screen (which
// IS the mascot, so the corner button would be redundant).
const HIDDEN_ROUTES = [
  '/disclaimer',
  '/onboarding',
  '/sign-in',
  '/sign-up',
  '/more/assistant',
];

export function MascotCorner() {
  const { colors } = useTheme();
  const { pose, bubble, dismissBubble } = useMascot();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  if (HIDDEN_ROUTES.includes(pathname)) return null;

  const onTap = () => {
    haptic('light');
    if (bubble) {
      dismissBubble();
      return;
    }
    setMenuOpen((v) => !v);
  };

  const runAction = (action: QuickAction) => {
    haptic('light');
    setMenuOpen(false);
    action.go(router);
  };

  return (
    <View style={styles.cornerWrap} pointerEvents="box-none">
      {menuOpen && !bubble && (
        <Pressable
          style={styles.backdrop}
          onPress={() => setMenuOpen(false)}
        />
      )}
      <View style={styles.cornerInner}>
        {bubble && (
          <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(160)}>
            <Pressable
              onPress={dismissBubble}
              style={[styles.bubble, { borderColor: colors.emLine }]}
            >
              <Text style={[styles.bubbleText, { color: colors.text }]}>{bubble.text}</Text>
              <View style={[styles.bubbleTail, { borderColor: colors.emLine }]} />
            </Pressable>
          </Animated.View>
        )}
        {menuOpen && !bubble && (
          <Animated.View
            entering={FadeIn.duration(140)}
            exiting={FadeOut.duration(100)}
            style={{ gap: 6, marginBottom: 2 }}
          >
            {QUICK_ACTIONS.map((a) => (
              <Pressable
                key={a.key}
                onPress={() => runAction(a)}
                accessibilityLabel={a.label}
                hitSlop={6}
                style={({ pressed }) => [
                  styles.actionChip,
                  {
                    borderColor: colors.emLine,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Icon name={a.icon} size={14} color={colors.em} strokeWidth={2} />
                <Text
                  style={{
                    fontSize: 12.5,
                    fontWeight: '700',
                    fontFamily: fonts.bold,
                    color: colors.text,
                    letterSpacing: -0.06,
                  }}
                >
                  {a.label}
                </Text>
              </Pressable>
            ))}
          </Animated.View>
        )}
        <Pressable
          onPress={onTap}
          accessibilityLabel="DOSR-AI Quick Actions"
          style={styles.mascotBtn}
        >
          <Mascot pose={pose} size={60} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Outer wrapper spans the full screen so the backdrop can catch taps anywhere.
  // pointerEvents=box-none means the empty area passes through to the screen
  // underneath; only painted children intercept.
  cornerWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
  },
  cornerInner: {
    position: 'absolute',
    left: 14,
    bottom: 90,
    alignItems: 'flex-start',
    gap: 8,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  bubble: {
    maxWidth: 240,
    backgroundColor: '#15151a',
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
  },
  bubbleTail: {
    position: 'absolute',
    bottom: -5,
    left: 24,
    width: 10,
    height: 10,
    backgroundColor: '#15151a',
    borderRightWidth: 1,
    borderBottomWidth: 1,
    transform: [{ rotate: '45deg' }],
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#15151a',
    borderWidth: 1,
    borderRadius: 11,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  mascotBtn: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
