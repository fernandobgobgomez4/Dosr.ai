// The four-quadrant Hand, opened (his pick 12-25, 1.1.2). A tapped card grows from its own corner to fill the
// block between the header and the tab bar, with its logger already inside it. Every quick log is this one
// card: on Home and on onboarding's Your plan it grows out of the card you tapped (`above`); from any other
// screen (the Food page, Sites, My vials, a reminder) the same card opens over that screen in its own window.
//
// One shared value (quadP) drives everything: the card, the other three stepping aside, the shade over Home.
// It can't get stuck on screen:
//   - closing takes touches off the whole layer at once, so Home works while it shrinks;
//   - the close finishes once, by the animation's end or by a timer, whichever is first;
//   - tapping another card, leaving the screen or leaving the app finishes a close (or the open card) at once.
//
// A tap answers at once (his 12-26 ask): QuadGhost, one light card with the tapped card's own drawing, starts
// growing on the next frame. The logger is built late in that glide, never before it has started (that
// froze the motion), and comes up inside it. Closing runs the other way and lands on the same drawing.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Dimensions, Modal, PixelRatio, Platform, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, Extrapolation, interpolate, runOnJS, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '../Pressable';
import { Icon } from '../Icon';
import { SheetRoot } from '../SheetDrag';
import { KeyboardGap, SheetKeyboard, useKeepFocusVisible, useSheetKeyboard } from '../SheetKeyboard';
import { useTheme } from '../../lib/ThemeContext';
import { fonts, mixColor, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { setQuadAsk } from './quadAsk';
import { MOTION } from '../../lib/motion';
import { kumaHold } from '../../lib/kumaTuck';
import { liteSheetMounted } from '../../lib/liteSheetOpen';
import { KUMA_COLOR } from '../../lib/kuma';
import { KumaHop } from './KumaHop';
import { FlyingFace, Pip, handColors, type CardRect, type HandKey, type HandPart } from './TodayHand';
import { quadCell, quadIn, quadKey, quadOver, quadP } from './quadMotion';

/** One even glide that never passes its place, so nothing snaps at the end. */
const OPEN = { duration: MOTION.duration.nav + 30, easing: Easing.bezier(0.22, 0.8, 0.3, 1) };
const CLOSE_MS = MOTION.duration.nav;
const MIN_H = 560;
const HEADER_H = 60; // the logo row always stays
const TOP_MAX = 170; // a banner over the Hand never squeezes the card: it starts here at the latest
const RANK: Record<HandKey, string> = { dose: 'A', lift: 'K', food: 'Q', water: 'J' };

type Live = { close: (then: () => void) => void; flush: () => boolean; ask: () => void };
let live: Live | null = null;
let settledOpen = false;
/** The screen wraps every logger's onClose in this: the card shrinks back first, then the logger is let go. */
export const quadClose = (then: () => void) => (live ? live.close(then) : then());
/** Finish whatever is closing right now (a new card was tapped). True when something was. */
export const quadFlush = () => !!live?.flush();
/** Ask the open card to close (the Home tab). True when there was one. */
setQuadAsk(() => {
  if (!live) return false;
  live.ask();
  return true;
});

/** What sits around the Hand steps out while a card is open, so the screen's own background shows around it. */
export function QuadFade({ children, covered }: { children: React.ReactNode; covered?: boolean }) {
  const style = useAnimatedStyle(() => ({ opacity: covered && !quadOver.value ? 1 : interpolate(quadP.value, [0, 0.45], [1, 0], Extrapolation.CLAMP) }));
  return <Animated.View style={[{ gap: SPACE.md }, style]}>{children}</Animated.View>;
}

export type QuadCardProps = {
  /** Whose card it is: its rank, suit and colour. */
  card: HandKey | 'kuma';
  /** No header: the inside draws its own title and X (Kuma's stage). */
  bare?: boolean;
  title: string;
  /** Tapping the title folds the extras out (a chevron shows). */
  onTitle?: () => void;
  titleOpen?: boolean;
  onClose: () => void;
  /** The screen was left with the card open: close outright (a card with a sub-screen steps back on onClose). */
  onLeave?: () => void;
  footer?: React.ReactNode;
  /** The tapped card (PlayedCard): it grows from there. Without it, the card opens in its own window. */
  above?: React.ReactNode;
  /** A full-cover layer over the card's contents. */
  overlay?: React.ReactNode;
  scrollRef?: React.Ref<Animated.ScrollView>;
  /** Which sub-screen the card is on: each one starts at the top. */
  view?: string;
  /** Holds where this inside was scrolled to, so it comes back to the same place. */
  keepScroll?: React.MutableRefObject<number>;
  children: React.ReactNode;
};

type Face = { back: () => void; leave?: () => void };
const Stay = React.createContext<React.MutableRefObject<Face | null> | null>(null);

export function QuadCard(props: QuadCardProps) {
  const stay = React.useContext(Stay);
  // Automatic sheets (ReminderAsk) wait while a card is open, as for every sheet.
  useEffect(() => liteSheetMounted(), []);
  if (stay) return <Inside {...props} />;
  const { card, above, onClose, onLeave, overlay } = props;
  return <Stage above={above} overlay={overlay} onBack={onClose}><Card card={card} above={above} onClose={onClose} onLeave={onLeave} inline={!!above}><Inside {...props} /></Card></Stage>;
}

/** One card that stays on screen while its inside changes (E3): any QuadCard rendered in here draws only its
 *  own header, body and footer. A second card would be measured first, and blank until it was.
 *  X, a tap beside the card and Android back belong to the inside; `onClose` lets the whole card go. */
export function QuadStay({ card, above, onClose, children }: Pick<QuadCardProps, 'card' | 'above' | 'onClose' | 'children'>) {
  const face = useRef<Face | null>(null);
  useEffect(() => liteSheetMounted(), []);
  const back = () => (face.current ? face.current.back() : onClose());
  // The Home tab, or another screen: the inside keeps what it has (sets already added), then the card goes.
  const leave = () => {
    face.current?.leave?.();
    onClose();
  };
  return (
    <Stage above={above} onBack={back}>
      <Card card={card} above={above} onClose={back} onLeave={leave} onHome={leave} inline={!!above}>
        <Stay.Provider value={face}>{children}</Stay.Provider>
      </Card>
    </Stage>
  );
}

/** Over the Hand it grew from, or in its own window. */
function Stage({ above, overlay, onBack, children }: { above?: React.ReactNode; overlay?: React.ReactNode; onBack: () => void; children: React.ReactNode }) {
  const { colors } = useTheme();
  const grid = !!(above as React.ReactElement<{ rect?: CardRect }> | undefined)?.props?.rect?.grid;
  if (above) return <Host overlay={overlay} start={grid ? homeFrame : null}>{children}</Host>;
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onBack}>
      <SheetRoot>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} />
        <Host overlay={overlay}>{children}</Host>
      </SheetRoot>
    </Modal>
  );
}

type Frame = { x: number; y: number; W: number; H: number; gap: number };
const FrameCtx = React.createContext<Frame | null>(null);
/** Home's room, measured on each tap: the logger's own layer starts from it, so it never waits a frame. Not on
 *  layout, when Home is still rising in (ScreenArrival) and everything sits 10 pt low. */
let homeFrame: Frame | null = null;
function measureFrame(node: View | null, then: (f: Frame) => void) {
  node?.measureInWindow((x, y, W, H) => {
    // The whole screen on Android (edge to edge), the window elsewhere. Measured once, with no keyboard up.
    const screenH = Dimensions.get(Platform.OS === 'android' ? 'screen' : 'window').height;
    then({ x, y, W, H, gap: Math.max(0, Math.round(screenH - y - H)) });
  });
}

/** The room the card has: where this layer sits in the window, and how much of the screen is already under it
 *  (Home's tab bar), so the keyboard only takes what it really covers. */
function Host({ children, overlay, start }: { children: React.ReactNode; overlay?: React.ReactNode; start?: Frame | null }) {
  const ref = useRef<View>(null);
  const [f, setF] = useState<Frame | null>(start ?? null);
  return (
    <View
      ref={ref}
      collapsable={false}
      pointerEvents="box-none"
      style={StyleSheet.absoluteFill}
      onLayout={() => measureFrame(ref.current, (n) => setF((p) => (p && p.W === n.W && p.H >= n.H ? p : n)))}
    >
      <SheetKeyboard gap={f?.gap ?? 0} pointerEvents="box-none">
        <FrameCtx.Provider value={f}>{children}</FrameCtx.Provider>
      </SheetKeyboard>
      {/* Beside the card, not in it: it makes its own room for the keyboard. */}
      {overlay ? <KeyboardGap.Provider value={f?.gap ?? 0}>{overlay}</KeyboardGap.Provider> : null}
    </View>
  );
}

/** The one card shape both the ghost and the real card draw, so one can take over from the other unseen. */
function useShell({ rect, frame, H, typing, p, ready, taken, gone }: { rect?: CardRect; frame: Frame | null; H: number; typing: boolean; p: SharedValue<number>; ready: boolean; /** Taking over from the ghost: unseen until its first frame is where the ghost is. */ taken?: boolean; /** 1 = landed: the card in the Hand has taken over. */ gone?: SharedValue<number> }) {
  const insets = useSafeAreaInsets();
  const W = frame?.W ?? 390;
  const r = rect && frame ? { ...rect, x: rect.x - frame.x, y: rect.y - frame.y } : undefined;
  // Where it starts: the Hand's own top row, or higher when a banner or a short phone would squeeze it.
  // While you type it takes all the height there is.
  // Over Your plan (its own shade) it takes the height there is; on Home it covers the Hand and no more.
  const handTop = r && !rect?.grid ? insets.top + SPACE.xl : r ? (rect?.top ?? rect!.y) - (frame?.y ?? 0) : insets.top + TOP_MAX;
  const foot = SPACE.md + (frame && frame.gap < insets.bottom ? insets.bottom - frame.gap : 0);
  const top = typing ? insets.top + SPACE.sm : Math.max(insets.top + (rect?.grid ? HEADER_H : SPACE.md), Math.min(insets.top + TOP_MAX, handTop, H - foot - MIN_H));
  const over = handTop - top > 6;
  const T = { x: SPACE.lg, y: top, w: W - 2 * SPACE.lg, h: Math.max(0, H - foot - top) };
  // Without a tapped card it settles in from a touch smaller, in place.
  const c = r ?? { x: T.x + T.w * 0.04, y: T.y + T.h * 0.04 + SPACE.lg, w: T.w * 0.92, h: T.h * 0.92 };
  const sx = c.w / T.w;
  const sy = T.h ? c.h / T.h : 1;
  const tx = c.x + c.w / 2 - (T.x + T.w / 2);
  const ty = c.y + c.h / 2 - (T.y + T.h / 2);
  const cardR = r ? Math.max(8, Math.round(c.w * 0.12)) : RADIUS.sheet;
  const shell = useAnimatedStyle(() => {
    const v = p.value;
    const k = interpolate(v, [0, 1], [sx, 1]);
    return {
      opacity: ready && !(taken && quadIn.value === 0) && !gone?.value ? 1 : 0,
      borderRadius: interpolate(v, [0, 1], [cardR, RADIUS.sheet], Extrapolation.CLAMP) / Math.min(1, k),
      transform: [{ translateX: interpolate(v, [0, 1], [tx, 0]) }, { translateY: interpolate(v, [0, 1], [ty, 0]) }, { scaleX: k }, { scaleY: interpolate(v, [0, 1], [sy, 1]) }],
    };
  }, [ready, taken, gone, sx, sy, tx, ty, cardR]);
  return { T, r, sx, sy, over, shell };
}

/** The tapped card's own drawing inside the growing one: its edges stretch with the card and give way to the
 *  open card's, what's printed on it only grows (never stretched). At 0 it is the card in the Hand, exactly. */
function CardFace({ part, rect, T, sx, sy, p, color, held, shared }: { part: HandPart; rect: CardRect; T: { w: number; h: number }; sx: number; sy: number; p: SharedValue<number>; color: string; /** The logger is in this card too. */ held?: boolean; /** It runs on the shared values (over the Hand). */ shared?: boolean }) {
  const z = rect.k ?? 1;
  const w = rect.w / z;
  const h = rect.h / z;
  const edge = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, 0.3], [1, 0], Extrapolation.CLAMP) }));
  const line = useAnimatedStyle(() => {
    const k = interpolate(p.value, [0, 1], [sx, 1]);
    return { opacity: interpolate(p.value, [0, 0.3], [0, 1], Extrapolation.CLAMP), borderWidth: 1.5 / k, borderRadius: interpolate(p.value, [0, 1], [Math.max(8, Math.round(rect.w * 0.12)), RADIUS.sheet], Extrapolation.CLAMP) / k };
  }, [sx, rect.w]);
  const print = useAnimatedStyle(() => ({
    // It stays until the logger is up, then one gives way to the other: never an empty card.
    opacity: held ? Math.max(shared ? 1 - 2.2 * quadIn.value : 0, interpolate(p.value, [0.15, 0.55], [1, 0], Extrapolation.CLAMP)) : 1,
    transform: [{ scaleX: z / sx / BIG }, { scaleY: (z / sx / BIG) * (interpolate(p.value, [0, 1], [sx, 1]) / interpolate(p.value, [0, 1], [sy, 1])) }],
  }), [sx, sy, z, held, shared]);
  const at = (k: number) => ({ position: 'absolute' as const, left: (T.w - w * k) / 2, top: (T.h - h * k) / 2, width: w * k, height: h * k });
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { borderColor: color }, line]} />
      <Animated.View style={[at(1), { transform: [{ scaleX: z / sx }, { scaleY: z / sy }] }, edge]}><FlyingFace part={part} w={w} h={h} lit={z > 1} only="edge" /></Animated.View>
      <Animated.View style={[at(BIG), print]}><FlyingFace part={part} w={w} h={h} lit={z > 1} only="print" big={BIG} /></Animated.View>
    </View>
  );
}

type Ghost = { part: HandPart; rect: CardRect; /** One per tap: every tap starts its own glide. */ n: number };
let taps = 0;
let ghost: Ghost | null = null;
type GhostHost = { set: (g: Ghost | null) => void; node: View | null };
/** Every mounted QuadGhost, newest last: a page pushed over Home takes the taps, and gives them back when it goes. */
let hosts: GhostHost[] = [];
let owner: GhostHost | null = null; // who draws the ghost now
let ghostTimer: ReturnType<typeof setTimeout> | null = null;
let onGlide: (() => void) | null = null;
/** Nobody took over (a tap that opened nothing): the card goes back to its place. */
const GHOST_MS = 1500;
/** Into the glide: most of the way there, and the logger lands as it settles: later, and the card's big face just sits there. */
const BUILD_MS = 120;
/** Both are drawn this long as one takes over. */
const HANDOVER_MS = 32;
/** The flying card's print is drawn this many times larger than the card in the Hand. At 1 the open card blew it up
 *  almost three times, and a finished card's big letter looked pixelated (Fernando 12-26). */
const BIG = Platform.OS === 'android' && PixelRatio.getFontScale() > 1 ? 1 : 2; // Android grows big text less than small, so it wouldn't line up
/** The face gives way to the logger. */
const FACE_OUT_MS = 110;
const dropGhost = () => {
  if (ghostTimer) clearTimeout(ghostTimer);
  ghostTimer = null;
  ghost = null;
  owner?.set(null);
  owner = null;
};
/** A card was tapped: it starts growing now, and `then` (which builds its logger) runs once that is on screen. */
export function quadTap(part: HandPart, rect: CardRect, then: () => void) {
  if (ghost) return; // the second tap of a double tap
  // A card is open already (a reminder tapped with one up): the logger swaps inside it, with no second entrance.
  const host = hosts.at(-1);
  if (settledOpen || !host?.node) return then();
  const g = { part, rect, n: ++taps };
  ghost = g;
  owner = host;
  measureFrame(host.node, (f) => {
    if (ghost !== g) return;
    if (!f.W || !f.H) {
      dropGhost();
      return then();
    }
    homeFrame = f;
    // Building the logger is the heavy part: it waits until the card has all but arrived. Counted from the
    // glide's own first step, so a slow phone never builds before the card has moved.
    onGlide = () => setTimeout(() => {
      if (ghost !== g) return;
      ghostTimer = setTimeout(() => {
        if (ghost !== g) return;
        quadP.value = 0;
        quadKey.value = '';
        dropGhost();
      }, GHOST_MS);
      then();
    }, BUILD_MS);
    host.set(g);
  });
}

/** Lives on Home, under the loggers: it knows the room there is and draws the first frames of a tap. */
export function QuadGhost() {
  const ref = useRef<View>(null);
  const reduced = useReducedMotion();
  const [g, setG] = useState<Ghost | null>(null);
  useLayoutEffect(() => {
    if (reduced) return;
    const me: GhostHost = { set: setG, node: ref.current };
    hosts.push(me);
    return () => {
      hosts = hosts.filter((x) => x !== me);
      if (owner !== me) return;
      // Left Home before the logger took over: the card is back in its place.
      if (ghost && !live) {
        quadP.value = 0;
        quadKey.value = '';
      }
      dropGhost();
      setG(null);
    };
  }, [reduced]);
  return (
    <View ref={ref} collapsable={false} pointerEvents={g ? 'auto' : 'none'} style={StyleSheet.absoluteFill}>
      {g && homeFrame ? <GhostCard key={g.n} {...g} frame={homeFrame} /> : null}
    </View>
  );
}

function GhostCard({ part, rect, frame }: Ghost & { frame: Frame }) {
  const { colors, accentKey } = useTheme();
  const color = handColors(accentKey)[part.key];
  const { T, r, sx, sy, over, shell } = useShell({ rect, frame, H: frame.H, typing: false, p: quadP, ready: true });
  useLayoutEffect(() => {
    quadCell.value = { c: rect.c ?? 0, r: rect.r ?? 0 };
    quadOver.value = over ? 1 : 0;
    quadIn.value = 0;
    quadP.value = 0;
    quadKey.value = part.key;
    // Two frames in: it is on screen by then, so the glide is seen from its first step.
    let f = requestAnimationFrame(() => { f = requestAnimationFrame(() => { quadP.value = withTiming(1, OPEN); onGlide?.(); onGlide = null; }); });
    return () => cancelAnimationFrame(f);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the entrance: once per tap
  }, []);
  // Off Home nothing steps aside for it, so it brings the open card's own shade.
  const shade = useAnimatedStyle(() => ({ opacity: interpolate(quadP.value, [0, 0.6], [0, 1], Extrapolation.CLAMP) }));
  return (
    <>
    {rect.grid ? null : <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }, shade]} />}
    <Animated.View testID="ghost" style={[{ position: 'absolute', left: T.x, top: T.y, width: T.w, height: T.h, backgroundColor: mixColor(colors.cardHi, color, 0.06), overflow: 'hidden' }, shell]}>
      {r ? <CardFace part={part} rect={rect} T={T} sx={sx} sy={sy} p={quadP} color={color} /> : null}
    </Animated.View>
    </>
  );
}

type ShellProps = Pick<QuadCardProps, 'card' | 'above' | 'onClose' | 'onLeave' | 'children'> & { inline?: boolean; /** The Home tab, when it does more than X. */ onHome?: () => void };
function Card({ card: key, onClose, onLeave, onHome, above, inline, children }: ShellProps) {
  const { colors, accentKey } = useTheme();
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const frame = React.useContext(FrameCtx);
  const { open: typing } = useSheetKeyboard();
  const props = (above as React.ReactElement<{ part: HandPart; rect: CardRect }> | undefined)?.props;
  const [first] = useState(props); // where it was tapped; the screen may re-render under it
  const part = props?.part ?? first?.part;
  const color = key === 'kuma' ? KUMA_COLOR : handColors(accentKey)[key];
  const face = mixColor(colors.cardHi, color, 0.06);
  // The room left once the keyboard has taken its share.
  const [room, setRoom] = useState(0);
  const [closing, setClosing] = useState(false);
  // Its own window never touches the Hand behind it.
  const own = useSharedValue(0);
  const p = inline ? quadP : own;
  const gone = useSharedValue(0);

  // The ghost is already on its way: this card takes over its motion.
  const [taken] = useState(!!inline && !!ghost);
  const ready = !!frame;
  const { T, r, sx, sy, over, shell } = useShell({ rect: first?.rect, frame, H: room || frame?.H || 760, typing, p, ready, taken, gone });
  const [resumed] = useState(!!inline && settledOpen); // a logger swapped inside an open card: no second entrance

  const askRef = useRef(onClose);
  askRef.current = onClose;
  const leaveRef = useRef(onLeave ?? onClose);
  leaveRef.current = onLeave ?? onClose;
  const homeRef = useRef(onHome ?? onClose);
  homeRef.current = onHome ?? onClose;
  const st = useRef({ dead: false, then: null as null | (() => void), timer: null as null | ReturnType<typeof setTimeout> });
  const finish = useCallback(() => {
    const s = st.current;
    if (s.timer) clearTimeout(s.timer);
    s.timer = null;
    const then = s.then;
    s.then = null;
    if (s.dead || !then) return;
    quadP.value = 0;
    quadKey.value = '';
    then();
  }, []);
  useLayoutEffect(() => {
    if (!inline) return;
    const s = st.current;
    // A tab you leave is frozen: this cleans up, and runs again when you come back. Whatever kept the card
    // from closing on the way out, it closes now; an open card never waits for you half drawn.
    if (s.dead) setTimeout(() => { leaveRef.current(); finish(); }, 0);
    s.dead = false;
    const me: Live = {
      close: (then) => {
        if (s.then) return; // already closing: a second tap changes nothing
        s.then = then;
        settledOpen = false;
        // The motion first, so nothing below can hold up its first frame.
        quadP.value = withTiming(0, { duration: reduced ? 1 : CLOSE_MS, easing: Easing.out(Easing.cubic) }, (landed) => {
          // Landed: the card in the Hand shows in this very frame. Waiting for the screen to let the logger go
          // left this one frozen on top of it for a moment ("a slight hard lock", his 12-26 words).
          if (landed) {
            gone.value = 1;
            quadKey.value = '';
          }
          runOnJS(finish)();
        });
        setClosing(true);
        kumaHold(false);
        s.timer = setTimeout(finish, CLOSE_MS + 160);
      },
      flush: () => {
        const was = !!s.then;
        finish();
        return was;
      },
      ask: () => homeRef.current(),
    };
    live = me;
    // It took over: the ghost's own give-up timer must not close it, however long the logger took to build.
    if (ghostTimer) clearTimeout(ghostTimer);
    ghostTimer = null;
    return () => {
      s.dead = true;
      if (s.timer) clearTimeout(s.timer);
      if (live === me) {
        live = null;
        settledOpen = false;
        quadP.value = 0;
        quadKey.value = '';
        kumaHold(false);
      }
    };
  }, [finish, reduced, inline, gone]);

  useEffect(() => {
    if (!ready) return;
    const go = reduced ? withTiming(1, { duration: 1 }) : withTiming(1, OPEN);
    if (!inline) {
      own.value = go;
      return;
    }
    if (taken) {
      kumaHold(true);
      settledOpen = true;
      // A hair above 0 puts this card on screen under the ghost; its logger comes up once the ghost is gone.
      quadIn.value = withSequence(withTiming(0.001, { duration: 1 }), withDelay(HANDOVER_MS, withTiming(1, { duration: FACE_OUT_MS })));
      // The same shape is drawn on top by then, so it leaves unseen.
      // Only its own: another card may have been tapped by the time this one is gone.
      const mine = ghost;
      const drop = () => {
        if (ghost && ghost === mine) dropGhost();
      };
      const t = setTimeout(drop, HANDOVER_MS);
      return () => {
        clearTimeout(t);
        drop();
      };
    }
    quadIn.value = resumed ? 1 : withTiming(1, { duration: MOTION.duration.fast });
    quadCell.value = { c: first?.rect.c ?? 0, r: first?.rect.r ?? 0 };
    quadKey.value = key;
    kumaHold(true);
    settledOpen = true;
    if (resumed) quadP.value = 1;
    else {
      quadP.value = 0;
      quadP.value = go;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the entrance: once, when the room is known
  }, [ready]);
  useEffect(() => {
    if (inline && ready) quadOver.value = over ? 1 : 0;
  }, [inline, ready, over]);
  // Another tab, or out of the app mid-close: done at once, nothing left on screen.
  useEffect(() => {
    if (!inline || focused) return;
    leaveRef.current();
    finish();
  }, [inline, focused, finish]);
  // Layout effect: a frozen tab must let go of Android's back button.
  useLayoutEffect(() => {
    if (!inline) return;
    const a = AppState.addEventListener('change', (x) => { if (x !== 'active') finish(); });
    const b = BackHandler.addEventListener('hardwareBackPress', () => {
      askRef.current();
      return true;
    });
    return () => {
      a.remove();
      b.remove();
    };
  }, [finish, inline]);

  // Its inside is never squashed with the card: it keeps its shape and the card closes over it.
  const inside = useAnimatedStyle(() => {
    const k = interpolate(p.value, [0, 1], [sx, 1]) / interpolate(p.value, [0, 1], [sy, 1]);
    const up = inline ? Math.max(0, (quadIn.value - 0.3) / 0.7) : 1; // the face goes first, so the two never read as a double
    return { opacity: Math.min(up, interpolate(p.value, [0.5, 0.92], [0, 1], Extrapolation.CLAMP)), transform: [{ translateY: 10 * (1 - up) }, { scaleY: k }] };
  }, [inline, sx, sy]);

  // Over a screen that doesn't fade its own things out (Your plan), it brings its own shade.
  const shade = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, 0.6], [0, 1], Extrapolation.CLAMP) }));

  return (
    <View testID="quad" accessibilityViewIsModal pointerEvents={closing ? 'none' : 'auto'} style={{ flex: 1 }} onLayout={(e) => setRoom(e.nativeEvent.layout.height)}>
      {inline && !first?.rect.grid ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }, shade]} /> : null}
      <Pressable accessibilityLabel="Close" feel="none" onPress={onClose} style={StyleSheet.absoluteFill}><View /></Pressable>
      {inline && ready && key !== 'kuma' && !typing ? <KumaHop top={T.y} /> : null}
      <Animated.View style={[{ position: 'absolute', left: T.x, top: T.y, width: T.w, height: T.h, backgroundColor: face, overflow: 'hidden' }, shell]}>
        <Animated.View style={[{ flex: 1, transformOrigin: '50% 0%' }, inside]}>
          {children}
        </Animated.View>
        {part && r && first ? <CardFace part={first.part} rect={first.rect} T={T} sx={sx} sy={sy} p={p} color={color} held shared={inline} /> : <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 1.5, borderColor: color, borderRadius: RADIUS.sheet }]} />}
      </Animated.View>
    </View>
  );
}

const SETTLE_MS = 250;
/** What a card holds: its header, its body and its footer. */
function Inside({ card: key, title, onTitle, titleOpen, onClose, onLeave, footer, scrollRef, view, keepScroll, bare, children }: QuadCardProps) {
  const { colors, accentKey } = useTheme();
  const color = key === 'kuma' ? KUMA_COLOR : handColors(accentKey)[key];
  const stay = React.useContext(Stay);
  useLayoutEffect(() => {
    if (!stay) return;
    const me: Face = { back: onClose, leave: onLeave };
    stay.current = me;
    return () => {
      if (stay.current === me) stay.current = null;
    };
  });
  // In a card that stays, the second tap of a double tap would land on whatever just came in: it waits a moment.
  const [settling, setSettling] = useState(!!stay);
  useEffect(() => {
    if (!settling) return;
    const t = setTimeout(() => setSettling(false), SETTLE_MS);
    return () => clearTimeout(t);
  }, [settling]);
  return (
    <View pointerEvents={settling ? 'none' : undefined} style={{ flex: 1 }}>
      {bare ? null : <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingLeft: SPACE.lg, paddingRight: SPACE.md, paddingTop: SPACE.md, paddingBottom: SPACE.sm }}>
        {key === 'kuma' ? null : <View style={{ alignItems: 'center' }}>
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, lineHeight: 30, fontFamily: fonts.extrabold, color }}>{RANK[key]}</Text>
          <Pip k={key} size={14} filled color={color} />
        </View>}
        <Pressable disabled={!onTitle} onPress={onTitle} accessibilityRole={onTitle ? 'button' : undefined} accessibilityState={onTitle ? { expanded: !!titleOpen } : undefined} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, minHeight: 44 }}>
          {/* A 320 phone starts a size down, so "What did you take?" stays whole (E2). */}
          <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontSize: Dimensions.get('window').width < 360 ? SIZE.lg : SIZE.xl, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: -0.6, flexShrink: 1 }}>{title}</Text>
          {onTitle ? <View style={{ transform: [{ rotate: titleOpen ? '180deg' : '0deg' }] }}><Icon name="chevD" size={16} color={colors.mutedHi} /></View> : null}
        </Pressable>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close card" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="x" size={18} color={colors.mutedHi} strokeWidth={2.6} />
        </Pressable>
      </View>}
      <Body key={view} scrollRef={scrollRef} keep={keepScroll}>{children}</Body>
      {footer ? <View style={{ padding: SPACE.lg, paddingTop: SPACE.md, gap: SPACE.sm, borderTopWidth: 1, borderTopColor: `${color}2e` }}>{footer}</View> : null}
    </View>
  );
}

/** The card's scroll. A focused field (and the rows it makes) stays above the keyboard. */
function Body({ scrollRef, keep, children }: { scrollRef?: React.Ref<Animated.ScrollView>; keep?: React.MutableRefObject<number>; children: React.ReactNode }) {
  const own = useRef<Animated.ScrollView | null>(null);
  const box = useRef<View | null>(null);
  const y = useSharedValue(0);
  const [contentH, setContentH] = useState(0);
  const [viewH, setViewH] = useState(0);
  const ref = useCallback((node: Animated.ScrollView | null) => {
    own.current = node;
    if (typeof scrollRef === 'function') scrollRef(node);
    else if (scrollRef) (scrollRef as React.MutableRefObject<Animated.ScrollView | null>).current = node;
  }, [scrollRef]);
  const offset = useCallback(() => y.value, [y]);
  useKeepFocusVisible(own as React.RefObject<Animated.ScrollView | null>, box, offset, contentH, viewH);
  const back = useRef(keep?.current ?? 0);
  useLayoutEffect(() => {
    if (!keep) return;
    return () => {
      keep.current = y.value;
    };
  }, [keep, y]);
  const onSize = (h: number) => {
    setContentH(h);
    if (!back.current) return;
    own.current?.scrollTo({ y: back.current, animated: false });
    back.current = 0;
  };
  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
  });
  return (
    <View ref={box} collapsable={false} style={{ flex: 1 }}>
      <Animated.ScrollView
        ref={ref}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onContentSizeChange={(_w, h) => onSize(h)}
        onLayout={(e) => setViewH(e.nativeEvent.layout.height)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, paddingBottom: SPACE.lg, gap: SPACE.md }}
      >
        {children}
      </Animated.ScrollView>
    </View>
  );
}
