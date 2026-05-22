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
  withTiming,
} from 'react-native-reanimated';
import { usePathname } from 'expo-router';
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
        <SvgText x={68} y={40} fontSize={8} fill={accent} fontFamily="monospace" fontWeight="700" opacity={0.7}>z</SvgText>
        <SvgText x={74} y={34} fontSize={6} fill={accent} fontFamily="monospace" fontWeight="700" opacity={0.5}>z</SvgText>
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

  // Gentle float + breathe loop — replaces the web build's CSS keyframes.
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(
      withTiming(1, { duration: 4000, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [t]);
  const floatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -3 * t.value }, { scale: 1 + 0.02 * t.value }],
  }));

  return (
    <Animated.View style={[{ width: size, height: size * 1.05 }, floatStyle]}>
      <Svg width={size} height={size * 1.05} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="mascotBody" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#1a1a22" />
            <Stop offset="100%" stopColor="#101015" />
          </LinearGradient>
        </Defs>
        <G>
          <Circle cx={50} cy={60} r={38} fill={tint} opacity={0.08} />
          <Circle cx={50} cy={60} r={30} fill={tint} opacity={0.12} />
          <Path
            d="M30 32 Q30 22 40 22 L60 22 Q70 22 70 32 L70 78 Q70 90 50 90 Q30 90 30 78 Z"
            fill="url(#mascotBody)"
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
// Tap behaviour (matches the web's TAB_TIPS intent — App.jsx:2646):
//   1. If a bubble is already showing → dismiss it.
//   2. Else if the current screen has tab tips left to cycle → surface the
//      next tip in a speech bubble.
//   3. Else (no more tips, or no tips for the route) → open the AI Coach.
//
// A subtle breathing pulse on the mascot button signals interactivity. Bubble
// enters with Reanimated FadeIn and exits with FadeOut.
//
// Place inside a screen with a full-bleed relative/absolute parent.
const PATH_TO_TAB: Record<string, string> = {
  '/': 'home',
  '/social': 'social',
  '/library': 'lib',
  '/profile': 'prof',
  '/more/calc': 'calc',
  '/more/history': 'history',
  '/more/sites': 'sites',
  '/more/safety': 'safety',
  '/more/progress': 'progress',
  '/more/labs': 'labs',
  '/more/food': 'nutrition',
  '/more/stacks': 'protocols',
  '/more/settings': 'customize',
  '/more/cycle': 'home',
};

export function MascotCorner({
  visible = true,
  onNavigateToCoach,
}: {
  visible?: boolean;
  onNavigateToCoach?: () => void;
}) {
  const { colors } = useTheme();
  const { pose, bubble, say, dismissBubble } = useMascot();
  const pathname = usePathname();
  // Per-tab tip-cycle indices. Resets if the user navigates away and back.
  const tipIdxRef = useRef<Record<string, number>>({});
  const lastTabRef = useRef<string | null>(null);

  // Breathing pulse — 2s sine on the mascot scale, signals tappability.
  const scale = useSharedValue(1);
  useEffect(() => {
    scale.value = withRepeat(
      withTiming(1.04, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [scale]);
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  if (!visible) return null;

  const tabId = PATH_TO_TAB[pathname] || null;
  // Reset tip-cycle when the user moves to a new tab so the first tap on the
  // new screen always surfaces tip 0.
  if (tabId !== lastTabRef.current) {
    lastTabRef.current = tabId;
  }
  const tipsForTab = tabId ? TAB_TIPS[tabId] || [] : [];

  const onTap = () => {
    haptic('light');
    // Bubble visible → dismiss it. The user is acknowledging the tip.
    if (bubble) {
      dismissBubble();
      return;
    }
    // No bubble, no tips → open the coach immediately.
    if (!tabId || tipsForTab.length === 0) {
      onNavigateToCoach?.();
      return;
    }
    const idx = tipIdxRef.current[tabId] ?? 0;
    if (idx >= tipsForTab.length) {
      // All tips already shown for this tab → reset and route to coach so the
      // mascot's "next thing to say" is the full conversation.
      tipIdxRef.current[tabId] = 0;
      onNavigateToCoach?.();
      return;
    }
    tipIdxRef.current[tabId] = idx + 1;
    say(tipsForTab[idx], { urgent: true, pose: 'happy', duration: 6500 });
  };

  return (
    <View style={styles.corner} pointerEvents="box-none">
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
      <Pressable onPress={onTap} accessibilityLabel="Open AI Coach" style={styles.mascotBtn}>
        <Animated.View style={pulseStyle}>
          <Mascot pose={pose} size={60} />
        </Animated.View>
      </Pressable>
    </View>
  );
}

// Contextual hint text keyed by tab id — surfaced as a bubble when the user
// taps the corner mascot. The MascotCorner cycles through tips for the
// current route, then opens the AI Coach once the deck is exhausted.
export const TAB_TIPS: Record<string, string[]> = {
  home: [
    'Tap the big Log Dose button under your stacks. Streak counts real days, not doses.',
    "Doses, weeks, cycles under your name — that's lifetime tracking, not just this week.",
  ],
  nutrition: [
    "Try 'log: 2 eggs and toast' in the AI Coach — I'll add it for you.",
    'Macro goals come from your demographics in Settings.',
  ],
  history: [
    'Calendar heatmap intensity = doses that day. Tap a square to expand it.',
    'Cyan dot on a day means you logged a weight check-in there too.',
  ],
  safety: [
    'Log how you feel daily — patterns show up over weeks, not minutes.',
    "Add custom symptoms if the presets don't fit your stack.",
  ],
  assistant: [
    'I pull from your real data — streak, weights, stack, macros. Ask anything.',
    "Try: 'how am I doing this week?' or 'when should I dose Ipamorelin?'",
  ],
  calc: [
    "Save a recon preset and it's one tap next time you reconstitute.",
    'Blend tab handles GLOW, KLOW, Wolverine — pick a quick-load preset.',
  ],
  progress: [
    'Log a weight every few days for a real trend line.',
    "Lifts tab tracks PRs separately — useful when you're cutting.",
  ],
  protocols: [
    'Drag to reorder stacks. Inside a stack, drag compounds to reorder too.',
    'Templates tab has TRT, GLP-1, GH, longevity starters.',
  ],
  customize: [
    'Accent color tints calc results, the calendar heatmap, and CTAs.',
    'Reorder Home sections — log button can move too.',
  ],
  prof: [
    'Tap Edit to set a photo, nickname, and @handle.',
    'Username locks for 14 days after every change — pick carefully.',
  ],
  social: [
    'Add friends from Discover. Follow creators to see their stacks evolve.',
    'Templates tab has community-built starter stacks.',
  ],
  lib: [
    '200+ compounds across peptides, SARMs, AAS, GLP-1s, supplements.',
    'Tap a compound for half-life, risk class, and dosing notes.',
  ],
  sites: [
    'Body map cycles through SubQ, IM, and intradermal sites.',
    'Rotate sites — repeated injections in the same spot risk lipohypertrophy.',
  ],
  labs: [
    "Upload a lab PDF and I'll flag drift markers against your stack.",
    'Tracks total T, free T, E2, hematocrit, lipids, fasting glucose.',
  ],
};

const styles = StyleSheet.create({
  corner: {
    position: 'absolute',
    left: 14,
    bottom: 90,
    alignItems: 'flex-start',
    gap: 8,
    zIndex: 20,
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
  mascotBtn: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
