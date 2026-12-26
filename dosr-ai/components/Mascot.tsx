// Mascot — the DOSR-AI character:
//   - <Mascot> the red panda, one image per pose
//   - <MascotProvider> / useMascot() the global pose + speech-bubble channel
//   - <MascotCorner> the pinned bottom-right fixture
//
// The old SVG jar (faces, the tour's pointing arm and sparkle burst) was deleted in sweep 11-29 #8:
// nothing had drawn it since the panda took over. `accent`, `lookAt`, `pointAt` and `sparkle` stay
// in MascotProps so the tour's call sites still compile; the panda ignores them.
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { MOTION } from '../lib/motion';
import { Image, Keyboard, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Pressable } from './Pressable';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useCalmMotion, stopLoop } from '../lib/useCalmMotion';
import { useRouter, usePathname } from 'expo-router';
import { PandaFigure, usePanda } from './Panda';
import { KUMA_CORNER_RIGHT, PEEK_W } from '../lib/kumaCorner';
import { useKumaTuckStyle, useKumaTucked } from '../lib/kumaTuck';
import { announceOutfit, hasAnnouncedOutfit, KumaCloset, NEW_OUTFITS, NEWS_LINE, takeAnnouncedOutfit, useKumaCloset, useKumaNews, useKumaWearing } from './KumaCloset';
import { outfitArt } from '../lib/kumaArt';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { useGymBusy } from '../lib/gymSession';
import { graceActive, useGraceMark } from '../lib/progressGrace';
import { useLiteSheetOpen } from '../lib/liteSheetOpen';
import { useSheetComing } from '../lib/sheetComing';
import { useUndo } from '../lib/dialogs';
import { useUpdateCardUp } from './UpdateNudge';
import type { OutfitId } from '../lib/kuma';
import { useTheme } from '../lib/ThemeContext';
import { useAppData } from '../lib/AppDataContext';
import { haptic } from '../lib/haptics';
import { emitTourEvent, isTourEventsActive } from '../lib/tourEvents';
import { registerTourRemeasureHandler, registerTourTarget } from '../lib/tourTargets';
import { KUMA_ENTRANCE, setKumaCorner, takeKumaLanding } from '../lib/flood';
import { useTourFlags } from '../lib/tourFlags';
import { SOCIAL_ENABLED } from '../lib/featureFlags';
import { fonts, SPACE, TEXT_SCALE_CAP } from '../lib/theme';
import { Icon } from './Icon';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { useProfile } from '../lib/profile';
import { weekDay } from '../lib/firstWeek';
import { localDateStr } from '../lib/dates';
import { useOnAccent } from './nutrition/kit';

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

type MascotProps = {
  pose?: MascotPose;
  size?: number;
  accent?: string;
  lookAt?: { x: number; y: number };
  // The jar's pointing arm and sparkle burst (tour). Ignored by the panda; kept so callers compile.
  pointAt?: { x: number; y: number } | null;
  sparkle?: boolean;
};

// The red panda stands in for the jar everywhere <Mascot> is drawn (empty states, the coach's
// avatar, Labs, the celebration popup): each jar pose maps to the closest panda pose.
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

// E10 (12-14): the poses drawn from the resting or looking peek wear his outfit's peek crop (the
// same head-and-shoulders art as the tab-bar peek), so an empty state, a lesson card or the coach
// looks like the Kuma he chose. The jump, flex, sad and sleep poses stay plain until their art exists.
const DRESSABLE = new Set<MascotPose>(['idle', 'waving', 'explaining', 'encouraging', 'happy', 'thinking', 'scanning', 'searching']);

export function Mascot({ pose = 'idle', size = 96 }: MascotProps) {
  const peekArt = outfitArt(useKumaWearing(), 'peek');
  return (
    <Image
      source={peekArt && DRESSABLE.has(pose) ? peekArt : PANDA_POSE[pose] ?? PANDA_POSE.idle}
      style={{ width: size, height: size }}
      resizeMode="contain"
      accessibilityIgnoresInvertColors
    />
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
  // Quiet Kuma (Settings): silent entirely. Either saved key counts, the same pair components/Panda.tsx reads.
  const { mascotChatter } = useAppData();
  const [calm] = usePersistentState<boolean>('mascotCalm', false);
  const quiet = calm || !mascotChatter;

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
      if (!text || quiet) return;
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
    [quiet],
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
// Tap behaviour (E35): dismiss any bubble and open Kuma's platform sheet: "Ask Kuma" (the AI coach)
// and his suit vault one swipe away (components/KumaCloset.tsx).
//
// Bubble enters with Reanimated FadeIn and exits with FadeOut. Rendered inside
// each route group's _layout so it composites above pushed Stack screens.

// The welcome gift (E30, C20): no pop-up. On Home, after sign-up, he wiggles now and then with a
// sparkle by his ear until tapped once; the tap says the welcome line and he puts the fit on. Calm
// motion (Reduce Motion / Low Power): the sparkle only, still.
const GIFT_LINE = 'Welcome to DOSR-AI, here’s your first fit.';
function GiftCue({ on, children }: { on: boolean; children: React.ReactNode }) {
  const { colors } = useTheme();
  const calm = useCalmMotion();
  const wiggle = useSharedValue(0);
  const glint = useSharedValue(1);
  useEffect(() => {
    if (calm || !on) {
      stopLoop(wiggle, 0);
      stopLoop(glint, 1);
      return;
    }
    // A short shake every ~3.5 s, then still: an ask for attention, not a jitter.
    wiggle.value = withRepeat(withDelay(2600, withSequence(withTiming(-1, { duration: 120 }), withTiming(1, { duration: 160 }), withTiming(-0.6, { duration: 140 }), withTiming(0, { duration: 120 }))), -1);
    glint.value = withRepeat(withSequence(withTiming(1.25, { duration: 700 }), withTiming(0.85, { duration: 700 })), -1, true);
  }, [calm, on, wiggle, glint]);
  const body = useAnimatedStyle(() => ({ transform: [{ rotate: `${wiggle.value * 6}deg` }] }));
  const spark = useAnimatedStyle(() => ({ transform: [{ scale: glint.value }], opacity: 0.6 + (glint.value - 0.85) }));
  return (
    <View>
      <Animated.View style={body}>{children}</Animated.View>
      {on && (
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: -SPACE.sm, left: SPACE.xs }, spark]}>
          <Icon name="spark" size={20} color={colors.amber} strokeWidth={2.4} />
        </Animated.View>
      )}
    </View>
  );
}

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
  '/more/lift-guide',
  // Food's pinned action bars (Plan, Drop in a recipe, Fill today): he sat on the main button (E1).
  '/more/fill',
  '/more/grocery',
  '/more/pantry',
  '/more/plan-week',
  '/more/recipe',
  '/more/recipes',
  '/more/week',
  // Never on the Social feed (mascot spec). While social is off that route renders Learn,
  // where he belongs, so it is only hidden when the feed is on.
  ...(SOCIAL_ENABLED ? ['/social'] : []),
];

// Only Kuma steps aside here (the Gym Mode and rest pills stay): his corner sat on Start Gym Mode and
// on the Goals steppers, which run down the right edge (E2).
const CORNER_HIDDEN = ['/more/lifts', '/more/nutrition-goals'];

/** Home sets this while he's leaning out of the Hand. */
let kumaLeansNow = false;
const leanSubs = new Set<() => void>();
/** His card opened on Home: he's been found, and a waiting welcome gift is handed over there. */
const cardSubs = new Set<() => void>();
export function kumaCardOpened() {
  cardSubs.forEach((f) => f());
}
/** His welcome gift is waiting: whoever draws him on Home shows a spark. */
let giftNow = false;
const giftSubs = new Set<() => void>();
const subscribeGift = (f: () => void) => {
  giftSubs.add(f);
  return () => void giftSubs.delete(f);
};
export const useKumaGift = () => useSyncExternalStore(subscribeGift, () => giftNow, () => giftNow);
export function setKumaLeans(on: boolean) {
  if (kumaLeansNow === on) return;
  kumaLeansNow = on;
  leanSubs.forEach((f) => f());
}
const subscribeLeans = (f: () => void) => {
  leanSubs.add(f);
  return () => {
    leanSubs.delete(f);
  };
};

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
  const kumaLeans = useSyncExternalStore(subscribeLeans, () => kumaLeansNow);
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  const { bubble, dismissBubble, say } = useMascot();
  // His bubble and the Undo toast share the strip above the tab bar: while a toast is up, the bubble
  // steps aside (it comes back if its time isn't up), so the toast is the one notice (D2, 1.1.2).
  const undoUp = useUndo() !== null;
  const router = useRouter();
  const pathname = usePathname();
  const tour = useTourFlags();
  const panda = usePanda();
  // The bubble fills the strip left of him, never wider than its old 240.
  const { width: windowW, height: windowH } = useWindowDimensions();
  const bubbleMax = Math.min(240, windowW - CORNER_RIGHT - PANDA_SLOT - SPACE.sm - SPACE.lg);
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
  const [profile, , profileHydrated] = useProfile();
  const firstWeek = weekDay(profile?.openedAt ?? null) !== null;
  // One mascot on screen, ever (TOUR_SPEC_V2 §2.1): while the tour runs the
  // card's jar is the mascot — the corner hides, EXCEPT on the corner-mascot
  // step, where the corner is the hole's subject and the card jar hides.
  // On Home he leans out from behind the card to log next (components/home/KumaLean); the corner is his spot on
  // the other pages, on a phone too narrow for the lean, and for the tour's step about him.
  const leans = onHome && kumaLeans && !(tour.active && tour.cornerStep);
  const hidden = leans ||
    HIDDEN_ROUTES.includes(pathname) || CORNER_HIDDEN.includes(pathname) || hiddenByView || keyboard || (tour.active && !tour.cornerStep);

  // Tour target (step 11). The corner is absolutely positioned and never
  // scrolls, so one measurement per layout is enough. All hooks sit above
  // the hidden-route early return (rules of hooks).
  const btnRef = useRef<View>(null);
  const measureCorner = useCallback(() => {
    btnRef.current?.measureInWindow((x, y, width, height) => {
      registerTourTarget('mascot:corner', { x, y, width, height });
      setKumaCorner({ x, y, width, height }); // where his chat drains back to (lib/flood)
    });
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

  // E28/E30: the closet (its unlocks land while he's on screen) and the welcome gift.
  const { closet, hydrated: closetHydrated, welcome, proOpen } = useKumaCloset(true);
  // The gift is for new accounts (their first week): it waits for Home and a quiet moment (2.5 s in), so
  // it never lands on top of a launch sheet. Older accounts get the fit quietly, no wiggle, no line.
  // "New" = openedAt in the last 7 days. Onboarding writes openedAt before Home, so a new account always
  // has it here; a future flow that reaches Home first must write it too, or its users get the fit quietly.
  const giftWaiting = closetHydrated && profileHydrated && !closet.welcomed && onHome && firstWeek;
  const quietWelcome = closetHydrated && profileHydrated && !closet.welcomed && onHome && !firstWeek;
  useEffect(() => {
    if (quietWelcome) welcome(true);
    // welcome is a fresh closure each render; quietWelcome flipping is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quietWelcome]);
  const [giftReady, setGiftReady] = useState(false);
  useEffect(() => {
    if (!giftWaiting) { setGiftReady(false); return; }
    const t = setTimeout(() => setGiftReady(true), 2500);
    return () => clearTimeout(t);
  }, [giftWaiting]);
  const gift = giftWaiting && giftReady;
  useEffect(() => {
    giftNow = gift;
    giftSubs.forEach((f) => f());
  }, [gift]);
  // The same jobs a corner tap does, when his card on Home is what opened.
  const onCard = useRef(() => {});
  onCard.current = () => {
    if (isTourEventsActive()) return;
    dismissBubble();
    if (!coachFound) setCoachFound(true);
    if (!giftWaiting) return;
    welcome();
    say(GIFT_LINE, { urgent: true, pose: 'proud', duration: 4500 });
  };
  useEffect(() => {
    const f = () => onCard.current();
    cardSubs.add(f);
    return () => void cardSubs.delete(f);
  }, []);
  const today = localDateStr();
  useEffect(() => {
    if (!onHome || (hidden && !leans) || !coachFoundHydrated || !hintDayHydrated || coachFound || !firstWeek || (giftWaiting && !leans) || hintDay === today) return;
    const t = setTimeout(() => {
      setHintDay(today);
      say(giftWaiting ? 'Tap me. I got you something.' : 'Tap me anytime. Ask me anything.');
    }, 6000);
    return () => clearTimeout(t);
  }, [onHome, hidden, leans, coachFoundHydrated, hintDayHydrated, coachFound, firstWeek, giftWaiting, hintDay, today, setHintDay, say]);

  // New in the vault (D11, 12-14; D11b: paid only): accounts that can wear them hear once, on Home, that Night Shift and Caped
  // Kuma are in; the next tap on him or the bubble opens the vault on them. Never on an open that has the
  // welcome gift or the Progress grace note (C12), never over the paywall, Pro welcome, Gym Mode or the tour.
  const { entitlementsKnown, entitlementsFor, paywallVisible, welcomeVisible } = useRevenueCat();
  // Only once RevenueCat answers for THIS account (as ProgressGraceNote): never the last account's Pro.
  const { mark: graceMark, userId: sessionUser } = useGraceMark();
  const identified = entitlementsKnown && !!sessionUser && (entitlementsFor === sessionUser || entitlementsFor === '*');
  const liteOpen = useLiteSheetOpen();
  const sheetComing = useSheetComing();
  const updateUp = useUpdateCardUp();
  // E28: a tap opens Kuma's sheet (Ask Kuma + his closet). Declared here so the news can wait for it.
  const [sheet, setSheet] = useState(false);
  const gymBusy = useGymBusy();
  const [news, setNews, newsHydrated] = useKumaNews();
  const giftThisRun = useRef<{ user: string; gift: boolean }>({ user: userId, gift: false });
  if (giftThisRun.current.user !== userId) giftThisRun.current = { user: userId, gift: false };
  if (giftWaiting) giftThisRun.current.gift = true;
  const [graceSeen, , graceSeenHydrated] = usePersistentState<boolean>(scopedKey('progressGraceSeen', userId), false);
  const graceSeenAtLaunch = useRef<{ user: string; seen: boolean } | null>(null);
  if (graceSeenHydrated && graceSeenAtLaunch.current?.user !== userId) graceSeenAtLaunch.current = { user: userId, seen: graceSeen };
  const graceNoteThisRun = graceActive(graceMark) && graceSeenAtLaunch.current?.seen === false;
  const newsDue =
    onHome && (!hidden || leans) && newsHydrated && !news.told && closetHydrated && closet.welcomed && !giftThisRun.current.gift &&
    identified && proOpen && graceSeenHydrated && !graceNoteThisRun && !paywallVisible && !welcomeVisible && !gymBusy && !tour.active &&
    // Every other launch notice waits for these too; and he never talks over his own line (an unlock).
    !liteOpen && !sheetComing && !updateUp && !sheet && !bubble && !hasAnnouncedOutfit();
  // proOpen = the vault's own Pro-outfit check: paid (kept, E2) or the free trial (borrowed, C33). Free
  // accounts would find both pods locked, so they get only the NEW tags.
  useEffect(() => {
    if (!newsDue) return;
    const t = setTimeout(() => {
      if (isTourEventsActive()) return;
      setNews((prev) => ({ ...prev, told: true }));
      announceOutfit(NEW_OUTFITS[0]);
      say(NEWS_LINE, { urgent: true, pose: 'proud', duration: 6000 });
    }, 3000);
    return () => clearTimeout(t);
    // setNews and say are stable; newsDue flipping is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newsDue]);

  // After "New in my vault…", the next tap opens the vault centred on that outfit (E35).
  const [focus, setFocus] = useState<OutfitId | null>(null);
  // Back from his chat (E5 Fill): the chat drained into him, so he lands with a peek as it ends.
  const reducedMotion = useReducedMotion();
  const [landing] = useState(() => takeKumaLanding() && !reducedMotion); // read once, at mount
  const land = useSharedValue(landing ? 0.86 : 1);
  useEffect(() => {
    if (landing) land.value = withDelay(MOTION.arrive.drainMs - 60, withSpring(1, MOTION.character.peek));
  }, [landing, land]);
  const landStyle = useAnimatedStyle(() => ({ transform: [{ scale: land.value }] }));
  // C175 A (12-20): while a tab's list scrolls he slides down out of the way (bubble with him) and settles
  // back when it stops, so he never sits on a control. Reduce Motion: a fade in place, no slide.
  const tuckStyle = useKumaTuckStyle();
  const tucked = useKumaTucked();
  if (hidden) return null;

  const onTap = () => {
    haptic('light');
    // Step 11's gate — any corner tap counts. Hard no-op outside the tour.
    emitTourEvent('mascot:tapped');
    if (bubble) dismissBubble();
    // While the tour runs, the tap's job is completing the gate; the tour
    // owns navigation, so skip the Coach push (no sub-second screen flash,
    // and the free tier's coach surface is never opened by the tour).
    if (isTourEventsActive()) return;
    // The welcome gift, one time: he says it and puts the fit on, no sheet.
    if (gift) {
      welcome();
      panda?.dress();
      say(GIFT_LINE, { urgent: true, pose: 'proud', duration: 4500 });
      return;
    }
    const openCoach = () => { setFocus(takeAnnouncedOutfit()); setSheet(true); };
    // Sulking on Home: the sheet opens at once, no shrug (his call 12-16, E28b). The old 900 ms shrug-first wait
    // read as a stutter, and a shrug under the rising sheet was only a sound. He still sulks in the peek.
    openCoach();
  };

  return (
    <View style={styles.cornerWrap} pointerEvents="box-none">
      <Animated.View pointerEvents={tucked ? 'none' : 'box-none'} style={[styles.cornerInner, tuckStyle]}>
        {/* E1 (12-19): the bubble sits beside him, in the strip he already stands in, and never takes a
            tap: it covered the Water / Recover chevron and Surprise me on Learn and ate the tap. Taps
            pass through it to the screen; it times out on its own, and a tap on him still dismisses it
            or opens the vault on "Tap me" news. */}
        {bubble && !undoUp && (
          <Animated.View
            pointerEvents="none"
            entering={FadeIn.duration(MOTION.duration.nav)}
            exiting={FadeOut.duration(MOTION.duration.fast)}
            accessibilityLiveRegion="polite"
            style={[styles.bubble, { maxWidth: bubbleMax, backgroundColor: colors.card, borderColor: colors.emLine }]}
          >
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} numberOfLines={BUBBLE_LINES} style={[styles.bubbleText, { color: colors.text }]}>
              {bubble.text}
            </Text>
            <View style={[styles.bubbleTail, { backgroundColor: colors.card, borderColor: colors.emLine }]} />
          </Animated.View>
        )}
        {/* A short phone (SE) has no room under the Hand: he stands smaller there, clear of the water card's word. */}
        <View style={windowH < 720 ? { transform: [{ scale: 0.62 }], transformOrigin: 'bottom right' } : null}>
        <Animated.View style={[{ transformOrigin: 'bottom right' }, landStyle]}>
        <Pressable
          ref={btnRef}
          onLayout={measureCorner}
          onPress={onTap}
          accessibilityLabel={gift ? 'Kuma has a welcome gift for you. Tap to open it' : 'Kuma: ask him anything, or open his suit vault'}
          style={styles.mascotBtn}
        >
          {/* Sweatband off until Alex's DOSR-AI headband art lands (10-29); it read as a stray accent strip. */}
          {/* Always the same tree: GiftCue only switches its loops and sparkle, so he never remounts. */}
          <GiftCue on={gift}>
            <PandaFigure home={onHome} sweatband={false} />
          </GiftCue>
          {coachFoundHydrated && !coachFound && !sheet && !gift && (
            <View pointerEvents="none" style={[styles.chatBadge, { backgroundColor: colors.em, borderColor: colors.bg }]}>
              <Icon name="msg" size={11} color={onAccent} strokeWidth={2.6} />
            </View>
          )}
        </Pressable>
        </Animated.View>
        </View>
      </Animated.View>
      {sheet && (
        <KumaCloset
          focus={focus}
          onClose={() => setSheet(false)}
          onAsk={() => {
            setSheet(false);
            if (!coachFound) setCoachFound(true);
            if (KUMA_ENTRANCE === 'takeoff') router.push({ pathname: '/more/assistant', params: { from: 'panda' } });
            else router.push('/more/assistant');
          }}
        />
      )}
    </View>
  );
}

// The corner's right inset and the room his peek takes, for the bubble's width (shared with Panda, D4).
const CORNER_RIGHT = KUMA_CORNER_RIGHT;
const PANDA_SLOT = PEEK_W;
// Room for the longest line (the PR and first-session lines) at the text-size cap, like KumaGuide's bubble.
const BUBBLE_LINES = 4;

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
  // Bottom-right, peeking over the tab bar: the screen area ends at its top edge. A row (E1): the
  // bubble sits to his left, level with his head, instead of stacked above him over the screen. Both
  // sit on the bottom edge, so a tall bubble grows upward and he never lifts off the tab bar.
  cornerInner: {
    position: 'absolute',
    right: CORNER_RIGHT,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACE.sm,
  },
  // Bubble + tail colors come from the theme at render time (colors.card), so
  // the chat bubble follows accent/theme changes instead of a baked-in hex.
  bubble: {
    maxWidth: 240,
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: SPACE.sm,
    // Lifts a one- or two-line bubble to his face (his peek is 80 tall); taller ones grow upward.
    marginBottom: SPACE.lg,
  },
  bubbleText: {
    fontSize: 11.5,
    lineHeight: 17,
    fontWeight: '500',
    fontFamily: fonts.medium,
  },
  // Points right, at him.
  bubbleTail: {
    position: 'absolute',
    right: -6,
    bottom: SPACE.md,
    width: 10,
    height: 10,
    borderRightWidth: 1,
    borderTopWidth: 1,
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
    minWidth: PEEK_W,
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
  },
});
