// Kuma's platform and suit vault (E35; lab L4 QKyxNFEWL1VXxFtPuVTaXJ, his pick 12-10: take A, the pod
// carousel). Tapping Kuma opens the PLATFORM: him on a lit stage in what he's wearing, "Ask Kuma" (the
// coach chat) and the way into his vault. Swipe left (or "Open his suit vault", or the Suits tab) and the
// VAULT slides in: twelve pods in a row, the centre one forward. Earned pods are backlit in the outfit's
// colour; locked ones are frozen cryo pods (E36) with a lock and "Earned by …"; Pro ones carry a Pro tag. Tap a
// side pod to bring it to the centre, tap the centre one (or its button) to wear it.
//
// Outfits are data (lib/kuma.ts OUTFITS), their art in lib/kumaArt.ts (E8). The outfit's colour lights the
// pod and the platform ring. Reduce Motion: no breathing, no slides, the
// frost clears at once.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Defs, Ellipse, Line, LinearGradient, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Pressable } from './Pressable';
import { Icon } from './Icon';
import { Btn, BOLD, Sheet, SheetTitle, useKit, A } from './nutrition/kit';
import { FROST, VAULT_ROOM, fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { MOTION } from '../lib/motion';
import { stopLoop, useCalmMotion } from '../lib/useCalmMotion';
import { useFoodLogs, useLiftSessions, useDoses, useStack, useBodyLogs, useGymSetup } from '../lib/AppDataContext';
import { useCheckIns } from '../lib/progress/checkins';
import { isPaidBeyondTrial, useRevenueCat } from '../lib/RevenueCatContext';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { useStreak } from '../lib/useStreak';
import { useWater } from '../lib/water';
import { prsWithin, summarise } from '../lib/liftStats';
import { ALL_OUTFITS_FOR, closetNow, closetOf, EMPTY_CLOSET, openWelcome, OUTFITS, UNLOCKS, WELCOME_FIT, withUnlocks, type Closet, type KumaStats, type Outfit, type OutfitId } from '../lib/kuma';
import { outfitArt } from '../lib/kumaArt';
import { useMascot } from './Mascot';
import { useGymLive } from '../lib/gymSession';
import { useSheetView } from '../lib/analytics';
import { FloodCircle } from './Flood';
import { fillThen, KUMA_ENTRANCE } from '../lib/flood';

const PROUD = require('../assets/mascot/proud.png');
const CLOSET_KEY = 'kumaCloset';
// The sheet's Modal must finish closing before the paywall's opens: iOS won't present one over a closing one.
const MODAL_HANDOFF_MS = 450;

// The newest unlock he announced: tapping him next opens the vault centred on it (once).
let announced: OutfitId | null = null;
export function takeAnnouncedOutfit(): OutfitId | null {
  const id = announced;
  announced = null;
  return id;
}
/** Kuma says something about an outfit: the next tap on him (or his bubble) opens the vault on it. */
export function announceOutfit(id: OutfitId) {
  announced = id;
}
export function hasAnnouncedOutfit(): boolean {
  return announced != null;
}

// New in 1.1 (D11, 12-14): the two Pro outfits E8 added. Every account sees a NEW mark on their pods until
// it has looked at them in the vault; paid accounts (the ones who can wear them) also get one line from Kuma, once
// (MascotCorner). Stored per account on this device, like the closet itself.
export const NEW_OUTFITS: OutfitId[] = ['nightshift', 'caped'];
export const NEWS_LINE = 'New in my vault: Night Shift and Caped Kuma. Tap me to see them.';
export type KumaNews = { told?: boolean; viewed?: OutfitId[] };
export function useKumaNews() {
  const { userId } = useLocalUserId();
  return usePersistentState<KumaNews>(scopedKey('kumaNews', userId), {});
}

/** C33: the free trial borrows the six Pro outfits. `loan` = Pro now (the app's own trial, the store's
 *  free trial, or paid: a subscriber's are stored too, but this covers the moment before the unlock
 *  lands, e.g. mid-workout); `known` = entitlements have loaded. */
function useOutfitLoan(): { loan: boolean; known: boolean } {
  const { isPro, entitlementsKnown } = useRevenueCat();
  return { loan: isPro, known: entitlementsKnown };
}

/** What he's wearing, read-only (a borrowed Pro outfit comes off when the trial ends: closetNow). */
export function useKumaWearing(): OutfitId | null {
  const { userId } = useLocalUserId();
  const [closet] = usePersistentState<Closet>(scopedKey(CLOSET_KEY, userId), EMPTY_CLOSET);
  const { loan, known } = useOutfitLoan();
  return closetNow(closetOf(closet), loan, known).wearing;
}

/** The closet plus today's numbers. `owner`: the one instance (the corner) that lands unlocks and
 *  speaks; the sheet's copy only reads. */
export function useKumaCloset(owner = false) {
  const { userId } = useLocalUserId();
  const [stored, setCloset, hydrated] = usePersistentState<Closet>(scopedKey(CLOSET_KEY, userId), EMPTY_CLOSET);
  const { doses } = useDoses();
  const { protocols } = useStack();
  const { weights, symptomEntries, progressPhotos } = useBodyLogs();
  const { gymPlan } = useGymSetup();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  const { checkins } = useCheckIns();
  const { streak } = useStreak();
  const water = useWater();
  const { isPro, customerInfo, entitlementsKnown } = useRevenueCat();
  // 'paid' = a subscription past the store's free trial: a trial unlock would be kept for good (E2).
  const allOutfits = ALL_OUTFITS_FOR === 'paid' ? isPaidBeyondTrial(customerInfo) : isPro;
  // C33: on the free trial the Pro outfits are borrowed (shown and wearable, never stored).
  const { loan } = useOutfitLoan();
  const { say } = useMascot();
  // Mid-workout every saved set changes liftSessions: the numbers (the full-history PR walk included)
  // hold still until the workout ends, and so does any announcement (as PandaWatcher holds reactions).
  const gymLive = useGymLive();
  const held = useRef<KumaStats | null>(null);
  // `sc` = what's stored (unlocks land here); `c` = what he can use now, borrowed Pro outfits included.
  const sc = closetOf(stored);
  const c = closetNow(sc, loan, entitlementsKnown);
  // Another account's announcement never centres this one's vault.
  const lastUser = useRef(userId);
  useEffect(() => {
    if (lastUser.current !== userId) announced = null;
    lastUser.current = userId;
  }, [userId]);
  const joined = c.welcomed ? 1 : 0;
  // The full-history PR walk only reruns when lifts change, not on every dose, meal or photo.
  const prs = useMemo(() => prsWithin(summarise(liftSessions), 100000), [liftSessions]);
  const stats: KumaStats = useMemo(() => {
    if (gymLive && held.current) return { ...held.current, joined };
    const waterDays = Object.values(water.history).filter((oz) => (oz ?? 0) > 0).length + (water.totalOz > 0 && !water.history[water.today] ? 1 : 0);
    // Any log at all: the same kinds that keep the flame (lib/useStreak.ts).
    const logs = (doses?.length || 0) + nutritionLogs.length + liftSessions.length + (weights?.length || 0) + (symptomEntries?.length || 0) + (progressPhotos?.length || 0) + (checkins?.length || 0) + waterDays;
    // A plan: lifting days they picked (onboarding or the split setup), or a stack with something in it.
    const plan = gymPlan?.daysChosen || (protocols || []).some((p) => (p.items || []).length > 0) ? 1 : 0;
    const next = { joined, logs, plan, photos: progressPhotos?.length || 0, streak, prs };
    held.current = next;
    return next;
  }, [gymLive, joined, doses, nutritionLogs, liftSessions, weights, symptomEntries, progressPhotos, checkins, water.history, water.totalOz, water.today, gymPlan, protocols, streak, prs]);

  useEffect(() => {
    // Wait for the entitlement: a subscriber's first pass must not run as free (and announce).
    if (!owner || !hydrated || gymLive || !entitlementsKnown) return;
    const { fresh } = withUnlocks(sc, stats, allOutfits);
    if (!fresh.length) return;
    // Built from the latest stored closet, so a wear tap or the gift in the same tick isn't lost.
    setCloset((prev) => withUnlocks(closetOf(prev), stats, allOutfits).closet);
    // Quiet: a subscription opens all twelve (the Pro reaction has its own line), the welcome fit has its own
    // moment, and nothing is announced while the welcome gift is still waiting (one ask at a time).
    if (allOutfits || !c.welcomed || (fresh.length === 1 && fresh[0] === WELCOME_FIT)) return;
    const o = OUTFITS.find((x) => x.id === fresh[0])!;
    announced = o.id;
    say(
      fresh.length > 1 ? `${fresh.length} new outfits in my vault. Tap me to see.` : `New in my vault: ${o.name}. Tap me to see it.`,
      { urgent: true, pose: 'proud' },
    );
    // c is read through the stored value; stats changing is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, stats, hydrated, gymLive, allOutfits, entitlementsKnown]);

  // Toggles against what he's shown wearing (a borrowed outfit that came off reads as Rookie).
  const wear = (id: OutfitId) => setCloset((prev) => {
    const cur = closetOf(prev);
    const shown = closetNow(cur, loan, entitlementsKnown).wearing;
    return { ...cur, wearing: shown === id ? null : id };
  });
  /** The welcome gift (C20): one time, the fit is his and he puts it on (`quiet`: older accounts). */
  const welcome = (quiet = false) => setCloset((prev) => openWelcome(closetOf(prev), quiet));
  /** The six Pro outfits are his to wear now: kept (paid) or borrowed (the free trial, C33). */
  const proOpen = allOutfits || (loan && entitlementsKnown);
  return { closet: c, stats, wear, welcome, hydrated, allOutfits, proOpen, loan };
}

// ── Motion ──────────────────────────────────────────────────────────────────
const EASE_OUT = Easing.bezier(0.2, 0.8, 0.2, 1);
// A pod growing into the centre (E12: was 550 ms, which read as slow once the track follows the finger).
const SLIDE_MS = MOTION.duration.base;
/** A swipe past this share of a step (or a flick) moves one pod; the track settles on the snappy spring. */
const STEP_COMMIT = 0.22;
const FLICK = 450;
const THAW_MS = 1600;
const POD_W = 150;
const POD_H = 286;
const POD_GAP = 14;
const VAULT_PAD = 30; /* own geometry: room above the pods for the plate, and floor below */

// ── The room ────────────────────────────────────────────────────────────────
// Kuma's own place (E36): the whole sheet is a dark vault chamber in the app's palette, not a card.
// RoomWall fills the sheet edge to edge: wall panels with faint seams and one cold light strip in the
// ceiling. Floor draws the floor a platform or the pods stand on: a pool that runs to a vanishing point
// and fades at its edges, so it sits in the room instead of in a frame. Drawn, not an image.
function RoomWall({ w, h }: { w: number; h: number }) {
  const seams = [1, 2, 3, 4, 5].map((i) => (w / 6) * i);
  return (
    <Svg width={w} height={h}>
      <Defs>
        <LinearGradient id="kv-wall" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={VAULT_ROOM.wall} />
          <Stop offset="1" stopColor={VAULT_ROOM.floor} />
        </LinearGradient>
        <RadialGradient id="kv-ceil" cx="50%" cy="0%" r="60%">
          <Stop offset="0" stopColor={VAULT_ROOM.cold} stopOpacity={0.14} />
          <Stop offset="1" stopColor={VAULT_ROOM.cold} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={w} height={h} fill="url(#kv-wall)" />
      {seams.map((x) => <Line key={x} x1={x} y1={0} x2={x} y2={h} stroke={VAULT_ROOM.seam} strokeOpacity={0.035} strokeWidth={1} />)}
      <Rect x={0} y={0} width={w} height={h * 0.7} fill="url(#kv-ceil)" />
      <Rect x={w * 0.3} y={0} width={w * 0.4} height={2} fill={VAULT_ROOM.cold} opacity={0.6} />
    </Svg>
  );
}

function Floor({ id, w, h, horizon, tint }: { id: string; w: number; h: number; horizon: number; tint: string }) {
  const cx = w / 2;
  const vp = horizon - h * 0.28;
  const toHorizon = (xb: number) => cx + ((xb - cx) * (horizon - vp)) / (h - vp);
  const rays = [-1.2, -0.7, -0.3, 0.3, 0.7, 1.2].map((f) => cx + f * w * 0.62);
  return (
    <Svg width={w} height={h} style={{ position: 'absolute', top: 0, left: 0 }}>
      <Defs>
        <RadialGradient id={`${id}-pool`} cx="50%" cy="0%" r="75%">
          <Stop offset="0" stopColor={A.tile} stopOpacity={1} />
          <Stop offset="1" stopColor={VAULT_ROOM.floor} stopOpacity={0} />
        </RadialGradient>
        <LinearGradient id={`${id}-line`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={VAULT_ROOM.seam} stopOpacity={0} />
          <Stop offset="0.5" stopColor={VAULT_ROOM.seam} stopOpacity={0.1} />
          <Stop offset="1" stopColor={VAULT_ROOM.seam} stopOpacity={0} />
        </LinearGradient>
        <RadialGradient id={`${id}-tint`} cx="50%" cy="55%" r="55%">
          <Stop offset="0" stopColor={tint} stopOpacity={0.16} />
          <Stop offset="1" stopColor={tint} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={horizon} width={w} height={h - horizon} fill={`url(#${id}-pool)`} />
      <Rect x={0} y={horizon} width={w} height={1} fill={`url(#${id}-line)`} />
      {rays.map((xb) => <Line key={xb} x1={xb} y1={h} x2={toHorizon(xb)} y2={horizon} stroke={VAULT_ROOM.seam} strokeOpacity={0.03} strokeWidth={1} />)}
      <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}-tint)`} />
    </Svg>
  );
}

/** A small engraved plate in the room's corner: mono, quiet, like a label on real kit. */
function Plate({ text }: { text: string }) {
  const t = { fontFamily: fonts.mono, fontSize: SIZE.xs, color: A.muted, letterSpacing: 1.2 };
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: SPACE.sm, left: 0 }}>
      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={t}>{text}</Text>
    </View>
  );
}

// ── The platform ────────────────────────────────────────────────────────────
// A hero stage inside the room: a spotlight cone from the ceiling strip, a soft wash in the outfit's
// colour, and a lit ring under his feet that takes that colour, so the outfit reads at a glance.
function Stage({ w, h, color, art, size }: { w: number; h: number; color: string; art: number | null; size: number }) {
  const cx = w / 2;
  const floor = h - 40;
  return (
    <View style={{ width: w, height: h }}>
      <Floor id="kv-floor-p" w={w} h={h} horizon={floor - 34} tint={color} />
      <Svg width={w} height={h} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id="kv-cone" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={VAULT_ROOM.seam} stopOpacity={0.12} />
            <Stop offset="0.85" stopColor={VAULT_ROOM.seam} stopOpacity={0} />
          </LinearGradient>
          <RadialGradient id="kv-wash" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={0.24} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="kv-plat" cx="50%" cy="40%" r="60%">
            <Stop offset="0" stopColor={A.line} />
            <Stop offset="1" stopColor={A.bg} />
          </RadialGradient>
          <RadialGradient id="kv-glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={0.35} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Polygon points={`${cx - w * 0.2},0 ${cx + w * 0.2},0 ${cx + w * 0.36},${floor} ${cx - w * 0.36},${floor}`} fill="url(#kv-cone)" />
        <Ellipse cx={cx} cy={floor - size * 0.45} rx={size * 0.62} ry={size * 0.62} fill="url(#kv-wash)" />
        <Ellipse cx={cx} cy={floor + 6} rx={w * 0.42} ry={34} fill="url(#kv-glow)" />
        <Ellipse cx={cx} cy={floor} rx={w * 0.33} ry={28} fill="url(#kv-plat)" stroke={A.line} strokeWidth={1} />
        <Ellipse cx={cx} cy={floor} rx={w * 0.27} ry={19} fill="none" stroke={color} strokeWidth={2} opacity={0.85} />
        <Ellipse cx={cx} cy={floor} rx={w * 0.21} ry={13} fill="none" stroke={A.hair} strokeWidth={1} />
      </Svg>
      <Image
        source={art ?? PROUD}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
        style={{ position: 'absolute', width: size, height: size, left: cx - size / 2, top: floor - size + 8 }}
      />
      <Plate text="KUMA · K-01" />
    </View>
  );
}

// ── One pod ─────────────────────────────────────────────────────────────────
// Locked, earned and worn are the same pod with different light: a coloured backlight and two light bars
// when it's open (the centre one breathes slowly). A locked pod is a CRYO pod (E36): cold light behind a
// blurred navy silhouette (you can make out the shape, not the outfit), ice thick at the bottom and rimed
// at the edges, a few fracture lines, a cyan rim. Earning one thaws the ice over 1.6 s.
// Memoised with a stable onPick (E12): moving the centre re-renders the 3–4 pods whose light changes, not all 12.
const Pod = React.memo(function Pod({ o, index, open, centre, near, worn, fresh, calm, onPick }: { o: Outfit; index: number; open: boolean; centre: boolean; near: boolean; worn: boolean; fresh: boolean; calm: boolean; onPick: (i: number) => void }) {
  const k = useKit();
  const art = outfitArt(o.id, 'proud');
  const pro = o.rule === 'pro';
  // The fracture lines mirror on every other pod so the row doesn't look stamped.
  const fx = (f: number) => POD_W * (index % 2 ? 1 - f : f);
  const frost = useSharedValue(open ? 0 : 1);
  const glow = useSharedValue(open ? (centre ? 0.95 : 0.35) : 0.06);
  const lift = useSharedValue(centre ? 1 : 0.8);
  const fade = useSharedValue(centre ? 1 : near ? 0.6 : 0.3);
  const breathe = useSharedValue(1);
  useEffect(() => {
    const t = (v: number, ms: number) => (calm ? v : withTiming(v, { duration: ms, easing: EASE_OUT }));
    frost.value = t(open ? 0 : 1, THAW_MS);
    glow.value = t(open ? (centre ? 0.95 : 0.35) : 0.06, 900);
    lift.value = t(centre ? 1 : 0.8, SLIDE_MS);
    fade.value = t(centre ? 1 : near ? 0.6 : 0.3, SLIDE_MS);
  }, [open, centre, near, calm, frost, glow, lift, fade]);
  useEffect(() => {
    if (calm || !open || !centre) { stopLoop(breathe, 1); return; }
    breathe.value = withRepeat(withSequence(withTiming(0.78, { duration: 1600 }), withTiming(1, { duration: 1600 })), -1);
  }, [calm, open, centre, breathe]);
  const box = useAnimatedStyle(() => ({ transform: [{ scale: lift.value }], opacity: fade.value }));
  const light = useAnimatedStyle(() => ({ opacity: glow.value * breathe.value }));
  const glass = useAnimatedStyle(() => ({ opacity: frost.value }));
  const state = open ? (worn ? 'wearing' : 'earned') : pro ? 'Pro' : `locked, earned by ${UNLOCKS[o.rule as keyof typeof UNLOCKS].how}`;
  return (
    <Pressable
      onPress={() => onPick(index)}
      accessibilityRole="button"
      accessibilityState={{ selected: centre }}
      accessibilityLabel={`${o.name}, ${state}${fresh ? ', new' : ''}`}
      feel="none"
      style={{ width: POD_W, height: POD_H }}
    >
      <Animated.View style={[{ flex: 1 }, box]}>
        <View style={{ flex: 1, borderRadius: POD_W / 2, overflow: 'hidden', borderWidth: 1, borderColor: open ? A.line : FROST.deep, backgroundColor: A.tile }}>
          {/* The cryo layers all fade with the ice, so a thaw has no hard snap. */}
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: FROST.shadow }, glass]} />
          <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, light]}>
            <Svg width={POD_W} height={POD_H}>
              <Defs>
                <RadialGradient id={`kv-g-${o.id}`} cx="50%" cy="50%" r="62%">
                  <Stop offset="0" stopColor={o.color} stopOpacity={0.9} />
                  <Stop offset="1" stopColor={o.color} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Rect x={0} y={0} width={POD_W} height={POD_H} fill={`url(#kv-g-${o.id})`} />
              <Rect x={12} y={46} width={3} height={POD_H - 90} rx={1.5} fill={o.color} />
              <Rect x={POD_W - 15} y={46} width={3} height={POD_H - 90} rx={1.5} fill={o.color} />
              <Rect x={40} y={POD_H - 18} width={POD_W - 80} height={4} rx={2} fill={o.color} />
            </Svg>
          </Animated.View>
          {/* Cryo: the cold light sits BEHIND the figure, so the silhouette reads as a shape against it. */}
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, glass]}>
            <Svg width={POD_W} height={POD_H}>
              <Defs>
                <RadialGradient id={`kv-c-${o.id}`} cx="50%" cy="52%" r="50%">
                  <Stop offset="0" stopColor={VAULT_ROOM.cold} stopOpacity={0.55} />
                  <Stop offset="1" stopColor={VAULT_ROOM.cold} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Rect x={0} y={0} width={POD_W} height={POD_H} fill={`url(#kv-c-${o.id})`} />
            </Svg>
          </Animated.View>
          <Image
            source={art ?? PROUD}
            resizeMode="contain"
            blurRadius={open ? 0 : 2}
            accessibilityIgnoresInvertColors
            style={[{ position: 'absolute', left: 8, right: 8, bottom: 36, height: 150, width: POD_W - 16 }, open ? null : { tintColor: FROST.shadow, opacity: 0.8 }]}
          />
          {/* The ice: layered gradients and fixed fracture lines, not a live blur, so it stays smooth on phones. */}
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, glass]}>
            <Svg width={POD_W} height={POD_H}>
              <Defs>
                <LinearGradient id={`kv-f-${o.id}`} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={FROST.mist} stopOpacity={0.14} />
                  <Stop offset="0.6" stopColor={FROST.top} stopOpacity={0.22} />
                  <Stop offset="1" stopColor={FROST.bottom} stopOpacity={0.62} />
                </LinearGradient>
                <RadialGradient id={`kv-r-${o.id}`} cx="50%" cy="50%" r="72%">
                  <Stop offset="0.55" stopColor={FROST.mist} stopOpacity={0} />
                  <Stop offset="1" stopColor={FROST.mist} stopOpacity={0.62} />
                </RadialGradient>
                <RadialGradient id={`kv-s-${o.id}`} cx="28%" cy="18%" r="38%">
                  <Stop offset="0" stopColor={FROST.mist} stopOpacity={0.4} />
                  <Stop offset="1" stopColor={FROST.mist} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Rect x={0} y={0} width={POD_W} height={POD_H} fill={`url(#kv-f-${o.id})`} />
              <Rect x={0} y={0} width={POD_W} height={POD_H} fill={`url(#kv-r-${o.id})`} />
              <Rect x={0} y={0} width={POD_W} height={POD_H} fill={`url(#kv-s-${o.id})`} />
              <Ellipse cx={POD_W * 0.3} cy={POD_H - 40} rx={POD_W * 0.42} ry={22} fill={FROST.mist} opacity={0.22} />
              <Ellipse cx={POD_W * 0.72} cy={POD_H - 44} rx={POD_W * 0.36} ry={18} fill={FROST.mist} opacity={0.18} />
              <Path d={`M ${fx(0.18)} ${POD_H * 0.3} L ${fx(0.34)} ${POD_H * 0.42} L ${fx(0.3)} ${POD_H * 0.55} M ${fx(0.34)} ${POD_H * 0.42} L ${fx(0.48)} ${POD_H * 0.46}`} stroke={FROST.mist} strokeOpacity={0.4} strokeWidth={1} fill="none" />
              <Path d={`M ${fx(0.86)} ${POD_H * 0.62} L ${fx(0.7)} ${POD_H * 0.7} L ${fx(0.74)} ${POD_H * 0.8}`} stroke={FROST.mist} strokeOpacity={0.32} strokeWidth={1} fill="none" />
              <Rect x={1} y={1} width={POD_W - 2} height={POD_H - 2} rx={POD_W / 2 - 1} fill="none" stroke={FROST.rim} strokeOpacity={0.45} strokeWidth={1.5} />
            </Svg>
          </Animated.View>
          {/* Glass sheen and the plinth. */}
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 26, width: 14, backgroundColor: A.white, opacity: 0.05 }} />
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 34, backgroundColor: A.line, borderTopWidth: 1, borderTopColor: A.hair }} />
        </View>
        {!open && !pro && (
          <View pointerEvents="none" style={{ position: 'absolute', top: SPACE.md, alignSelf: 'center', width: 28, height: 28, borderRadius: RADIUS.pill, backgroundColor: FROST.shadow, borderWidth: 1, borderColor: FROST.rim, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="lock" size={12} color={FROST.mist} strokeWidth={2.6} />
          </View>
        )}
        {/* New in 1.1 (D11): a still tag on the plinth until he has looked at it. No motion, so calm needs nothing. */}
        {fresh && (
          <View pointerEvents="none" style={{ position: 'absolute', bottom: 7 /* own geometry: centred on the 34 px plinth */, alignSelf: 'center', height: 20, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.pill, backgroundColor: k.accent, justifyContent: 'center' }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, letterSpacing: 1, color: k.onAccent }}>NEW</Text>
          </View>
        )}
        {!open && pro && (
          <View pointerEvents="none" style={{ position: 'absolute', top: SPACE.md, alignSelf: 'center', height: 22, paddingHorizontal: SPACE.sm, borderRadius: RADIUS.pill, backgroundColor: A.amber, flexDirection: 'row', alignItems: 'center', gap: 4 /* own geometry: tag icon gap */ }}>
            <Icon name="lock" size={10} color={A.ink} strokeWidth={3} />
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, ...BOLD, color: A.ink }}>Pro</Text>
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
});

// ── The sheet ───────────────────────────────────────────────────────────────
const PRO_QUIET_MS = 24 * 60 * 60 * 1000; // C50: one paywall a day from the vault

export function KumaCloset({ onClose, onAsk, focus }: { onClose: () => void; onAsk: () => void; focus?: OutfitId | null }) {
  useSheetView('kuma_closet');
  const k = useKit();
  const calm = useCalmMotion();
  const { width, height } = useWindowDimensions();
  const W = Math.min(width, 520) - 2 * SPACE.lg; // the kit Sheet's gutters (SPACE.lg since D6)
  const { closet, stats, wear, allOutfits, loan } = useKumaCloset();
  const { presentPaywall, isPro, customerInfo } = useRevenueCat();
  // On the 7-day trial or the store's free trial the Pro outfits are borrowed (C33), so their pods are open.
  // The paywall doesn't show to either, so no button that would do nothing while entitlements load.
  const onTrial = isPro && !isPaidBeyondTrial(customerInfo);
  // C50: the first tap on a locked Pro pod opens the paywall; for 24 h after that, taps show a quiet
  // "Opens with Pro · See Pro" line instead of opening it again. Stamped when the paywall opens.
  const { userId: uid } = useLocalUserId();
  const [proAskedAt, setProAskedAt] = usePersistentState<number>(scopedKey('kumaVaultProAsk', uid), 0);
  const proQuiet = Date.now() - proAskedAt < PRO_QUIET_MS;
  const wornIdx = OUTFITS.findIndex((o) => o.id === closet.wearing);
  const focusIdx = focus ? OUTFITS.findIndex((o) => o.id === focus) : -1;
  const [screen, setScreen] = useState<0 | 1>(focusIdx >= 0 ? 1 : 0);
  const [idx, setIdx] = useState(focusIdx >= 0 ? focusIdx : Math.max(0, wornIdx));
  const isOpen = (o: Outfit) => closet.unlocked.includes(o.id);
  const wearing = OUTFITS[wornIdx] ?? null;
  const earned = closet.unlocked.length;
  // NEW marks: a pod he centres in the vault counts as seen. The marks stay up while the sheet is open
  // (so he sees which ones they were) and are gone the next time.
  const [news, setNews, newsHydrated] = useKumaNews();
  // Frozen once the stored list has loaded, so a mark never blinks off mid-visit.
  const [freshAtOpen, setFreshAtOpen] = useState<OutfitId[] | null>(null);
  useEffect(() => {
    if (newsHydrated && freshAtOpen === null) setFreshAtOpen(NEW_OUTFITS.filter((id) => !(news.viewed ?? []).includes(id)));
  }, [newsHydrated, freshAtOpen, news.viewed]);
  const looked = useRef(new Set<OutfitId>());
  useEffect(() => {
    if (screen === 1 && freshAtOpen?.includes(OUTFITS[idx].id)) looked.current.add(OUTFITS[idx].id);
  }, [screen, idx, freshAtOpen]);
  useEffect(() => () => {
    if (!looked.current.size) return;
    const ids = [...looked.current];
    setNews((prev) => ({ ...prev, viewed: [...new Set([...(prev.viewed ?? []), ...ids])] }));
    // On close only; setNews is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The vault page mounts a beat after the sheet (E28): tapping Kuma used to wait for all 12 pods, their
  // floors and art to render before the native slide could start. The platform shows at once.
  const [vaultUp, setVaultUp] = useState(screen === 1);
  useEffect(() => {
    if (vaultUp) return;
    const t = setTimeout(() => setVaultUp(true), 320); // after the ~300 ms slide, so it never lands mid-slide
    return () => clearTimeout(t);
    // Once, on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const STEP = POD_W + POD_GAP;
  const page = useSharedValue(screen === 1 ? -W : 0);
  const track = useSharedValue((W - POD_W) / 2 - idx * STEP);
  // The UI thread's copy of where we are, so the swipe can follow the finger without a JS round trip (E12).
  const scr = useSharedValue<number>(screen);
  const cur = useSharedValue(idx);
  // A swipe already springs the track/page to its target on the UI thread; the effect then only syncs state.
  const fromSwipe = useRef<{ screen: number; idx: number } | null>(null);
  useEffect(() => {
    scr.value = screen;
    cur.value = idx;
    // Skip only the render that lands exactly on the swipe's own target; anything else animates as a tap would.
    const sw = fromSwipe.current;
    fromSwipe.current = null;
    if (sw && sw.screen === screen && sw.idx === idx) return;
    const t = (v: number) => (calm ? v : withSpring(v, MOTION.spring.snappy));
    page.value = t(screen === 1 ? -W : 0);
    track.value = t((W - POD_W) / 2 - idx * STEP);
  }, [screen, idx, W, STEP, calm, page, track, scr, cur]);
  const pageStyle = useAnimatedStyle(() => ({ transform: [{ translateX: page.value }] }));
  const trackStyle = useAnimatedStyle(() => ({ transform: [{ translateX: track.value }] }));

  const goVault = () => {
    haptic('light');
    setVaultUp(true);
    setIdx(Math.max(0, OUTFITS.findIndex((o) => o.id === closet.wearing)));
    setScreen(1);
  };
  const goPlatform = () => { haptic('light'); setScreen(0); };
  // Swipe results, called from the UI thread. Stable wrappers over the latest closures, so the gesture is built once.
  const latest = useRef({ goVault, goPlatform });
  latest.current = { goVault, goPlatform };
  const latestIdx = useRef(idx);
  latestIdx.current = idx;
  const swipedTo = useCallback((to: 'vault' | 'platform' | number) => {
    // Into the vault the effect still runs: it re-aims the same page spring and brings the track to the worn pod.
    if (to === 'vault') latest.current.goVault();
    else if (to === 'platform') { fromSwipe.current = { screen: 0, idx: latestIdx.current }; latest.current.goPlatform(); }
    else { fromSwipe.current = { screen: 1, idx: to }; haptic('tick'); setIdx(to); }
  }, []);
  // Swipe: on the platform, left opens the vault; in the vault, left/right moves the carousel; right from the
  // first pod goes back to the platform. The track and the page follow the finger (UI thread), then settle on
  // the snappy spring carrying the finger's speed. Past the ends it gives a little and springs back.
  const last = OUTFITS.length - 1;
  // The finger moves things from where they ARE when the pan starts (a running settle is caught mid-flight,
  // no snap), and the end picks the pod nearest where the track actually sits, plus one for a flick.
  const startTrack = useSharedValue(0);
  const startPage = useSharedValue(0);
  const tx0 = useSharedValue(0);
  // 1 while the finger is pulling the page back toward the platform (first pod), 0 while it moves the pods.
  const pulling = useSharedValue(0);
  const swipe = useMemo(() => {
    const settle = (v: number, velocity: number) => {
      'worklet';
      return calm ? v : withSpring(v, { ...MOTION.spring.snappy, velocity });
    };
    const slot = (i: number) => {
      'worklet';
      return (W - POD_W) / 2 - i * STEP;
    };
    return Gesture.Pan()
      .activeOffsetX([-8, 8])
      .failOffsetY([-12, 12])
      .onStart((e) => {
        'worklet';
        startTrack.value = track.value;
        startPage.value = page.value;
        tx0.value = e.translationX;
        pulling.value = 0;
        runOnJS(setVaultUp)(true); // a swipe in the first beat draws the vault now (E28)
      })
      .onUpdate((e) => {
        'worklet';
        const dx = e.translationX - tx0.value;
        if (scr.value === 0) {
          const p = startPage.value + dx;
          page.value = p > 0 ? p * 0.2 : Math.max(-W, p);
          return;
        }
        // On the first pod a pull to the right moves the page back toward the platform; the track stays put.
        const t = startTrack.value + dx;
        if (cur.value === 0 && t > slot(0)) {
          pulling.value = 1;
          track.value = slot(0);
          page.value = Math.min(0, startPage.value + (t - slot(0)));
          return;
        }
        pulling.value = 0;
        // Past either end the track gives a little (a quarter of the pull) and springs back on release.
        track.value = t < slot(last) ? slot(last) + (t - slot(last)) * 0.25 : t > slot(0) ? slot(0) + (t - slot(0)) * 0.25 : t;
      })
      .onEnd((e) => {
        'worklet';
        const vx = e.velocityX;
        const flick = Math.abs(vx) > FLICK;
        if (scr.value === 0) {
          const go = page.value < -W * 0.25 || (flick && vx < 0);
          page.value = settle(go ? -W : 0, vx);
          if (go) { scr.value = 1; runOnJS(swipedTo)('vault'); }
          return;
        }
        if (pulling.value === 1) {
          const back = page.value > -W * 0.75 || (flick && vx > 0);
          page.value = settle(back ? 0 : -W, vx);
          track.value = settle(slot(0), 0);
          if (back) { scr.value = 0; runOnJS(swipedTo)('platform'); }
          return;
        }
        const at = ((W - POD_W) / 2 - track.value) / STEP;
        let n = Math.round(at);
        if (flick) n = vx < 0 ? Math.max(n, Math.floor(at) + 1) : Math.min(n, Math.ceil(at) - 1);
        else {
          // A slow drag past STEP_COMMIT moves one pod the way the finger went, measured from where this pan started.
          const s0 = ((W - POD_W) / 2 - startTrack.value) / STEP;
          if (Math.abs(at - s0) > STEP_COMMIT && n === Math.round(s0)) n = at > s0 ? n + 1 : n - 1;
        }
        n = Math.max(0, Math.min(last, n));
        page.value = settle(-W, 0);
        track.value = settle(slot(n), vx);
        if (n !== cur.value) { cur.value = n; runOnJS(swipedTo)(n); }
      });
  }, [W, STEP, calm, last, page, track, scr, cur, swipedTo, startTrack, startPage, tx0, pulling]);

  const sel = OUTFITS[idx];
  const selOpen = isOpen(sel);
  const selWorn = closet.wearing === sel.id;
  const selPro = sel.rule === 'pro';
  const [have, need] = sel.rule === 'pro' ? [0, 1] : UNLOCKS[sel.rule].need(stats);
  // The button toggles (Wear / Take it off); a tap on the centre pod only ever puts it on.
  const act = () => {
    if (selOpen) { haptic('tick'); wear(sel.id); return; }
    if (selPro && !onTrial && !proQuiet) { openPro(); return; }
    haptic('soft');
  };
  const openPro = () => {
    haptic('light');
    setProAskedAt(Date.now());
    onClose();
    setTimeout(() => presentPaywall(undefined, { placement: 'kuma_vault' }), MODAL_HANDOFF_MS);
  };
  const podTap = () => {
    if (selOpen) { if (!selWorn) { haptic('tick'); wear(sel.id); } return; }
    act();
  };
  const pickRef = useRef<(i: number) => void>(() => {});
  pickRef.current = (i) => {
    if (i === idx) { podTap(); return; }
    const o = OUTFITS[i];
    // A tap on a side Pro pod opens the paywall straight away (C50), not a second tap later.
    if (o.rule === 'pro' && !isOpen(o) && !onTrial && !proQuiet) { setIdx(i); openPro(); return; }
    haptic('tick'); setIdx(i);
  };
  const onPick = useCallback((i: number) => pickRef.current(i), []);
  // Borrowed for the free trial (C33): open now, back to Rookie when the trial ends unless he subscribes.
  const selBorrowed = selOpen && selPro && loan && !allOutfits;
  const stateLabel = selOpen ? (selWorn ? 'WEARING' : selBorrowed ? 'FREE TRIAL' : 'EARNED') : selPro ? 'PRO' : 'LOCKED';
  const stateColor = selOpen ? (selWorn ? k.accent : A.muted) : selPro ? A.amber : A.muted;
  const desc = selOpen ? sel.line : selPro ? `${sel.line} Pro also opens all six earned outfits.` : `Earned by ${UNLOCKS[sel.rule as keyof typeof UNLOCKS].how}. ${sel.line}`;
  const tab = (on: boolean) => ({ height: 36, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: on ? k.accent : 'transparent' });

  // "Ask Kuma" (E5 Fill, C135): the chat fills the screen out from the button, inside this sheet's own Modal,
  // then the chat screen takes over under it. Reduce Motion: straight there.
  const reduced = useReducedMotion();
  const askRef = useRef<View>(null);
  const flood = { p: useSharedValue(0), x: useSharedValue(0), y: useSharedValue(0) };
  const asking = useRef(false);
  const ask = () => {
    haptic('light');
    if (asking.current) return;
    asking.current = true;
    if (reduced || KUMA_ENTRANCE !== 'fill' || !askRef.current) {
      onAsk();
      return;
    }
    askRef.current.measureInWindow((x, y, w, h) => {
      flood.x.value = x + w / 2;
      flood.y.value = y + h / 2;
      fillThen(flood.p, onAsk);
    });
  };

  return (
    <Sheet onClose={onClose} top="full" surface={VAULT_ROOM.wall} backdrop={<RoomWall w={width} h={height} />} overlay={<FloodCircle p={flood.p} x={flood.x} y={flood.y} />}>
      <SheetTitle title="Kuma" sub={`Your coach · ${earned} of ${OUTFITS.length} outfits`} onClose={onClose} />
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', alignSelf: 'flex-start', padding: 3 /* own geometry: segmented inset */, gap: 2, borderWidth: 1, borderColor: k.line, borderRadius: RADIUS.lg }}>
        {(['Platform', 'Suits'] as const).map((l, i) => (
          <Pressable key={l} onPress={() => (i ? goVault() : goPlatform())} accessibilityRole="tab" accessibilityState={{ selected: screen === i }} hitSlop={{ top: 4, bottom: 4 }} style={tab(screen === i)}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, ...BOLD, color: screen === i ? k.onAccent : A.muted }}>{l}</Text>
          </Pressable>
        ))}
      </View>
      <GestureDetector gesture={swipe}>
        <View collapsable={false} style={{ width: W, overflow: 'hidden' }}>
          <Animated.View style={[{ width: W * 2, flexDirection: 'row', alignItems: 'flex-start' }, pageStyle]}>
            {/* 1. The platform */}
            <View style={{ width: W, gap: SPACE.md }} accessibilityElementsHidden={screen !== 0} importantForAccessibility={screen !== 0 ? 'no-hide-descendants' : 'auto'}>
              <Stage w={W} h={320} color={wearing?.color ?? A.line} art={outfitArt(wearing?.id, 'proud')} size={230} />
              <View style={{ alignItems: 'center', gap: SPACE.xs }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, fontFamily: fonts.extrabold, color: k.white, letterSpacing: -0.6 }}>{wearing?.name ?? 'Just Kuma'}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: A.muted, fontFamily: fonts.regular }}>{wearing ? 'Wearing it · swipe left to change' : 'No outfit on · swipe left for his vault'}</Text>
              </View>
              <View ref={askRef} collapsable={false}>
                <Btn kind="primary" size="lg" label="Ask Kuma" left={<Icon name="msg" size={16} color={k.onAccent} strokeWidth={2.4} />} onPress={ask} />
              </View>
              <Btn kind="secondary" size="lg" label="Open his suit vault" onPress={goVault} />
            </View>

            {/* 2. The vault */}
            <View style={{ width: W, gap: SPACE.md, overflow: 'hidden' /* the side pods never spill onto the platform */ }} accessibilityElementsHidden={screen !== 1} importantForAccessibility={screen !== 1 ? 'no-hide-descendants' : 'auto'}>
              <View style={{ height: POD_H + VAULT_PAD * 2, paddingTop: VAULT_PAD }}>
                {/* The floor and the 12 pods are drawn just after the sheet starts sliding in (E28): they are most of
                    the sheet's first render, and the vault starts off-screen. Their box keeps its height from the first
                    frame, so the sheet never grows. Opened on the vault (focus), they draw at once. */}
                {vaultUp && <Floor id="kv-floor-v" w={W} h={POD_H + VAULT_PAD * 2} horizon={POD_H + VAULT_PAD - 26} tint={sel.color} />}
                <Plate text="SUIT VAULT" />
                {vaultUp && <Animated.View style={[{ flexDirection: 'row', gap: POD_GAP }, trackStyle]}>
                  {OUTFITS.map((o, i) => (
                    <Pod
                      key={o.id}
                      o={o}
                      index={i}
                      open={isOpen(o)}
                      centre={i === idx}
                      near={Math.abs(i - idx) === 1}
                      worn={closet.wearing === o.id}
                      fresh={!!freshAtOpen?.includes(o.id)}
                      calm={calm}
                      onPick={onPick}
                    />
                  ))}
                </Animated.View>}
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 /* own geometry: carousel dots */ }}>
                {OUTFITS.map((o, i) => (
                  <View key={o.id} style={{ width: i === idx ? 18 : 6, height: 6, borderRadius: RADIUS.pill, backgroundColor: i === idx ? k.white : A.line }} />
                ))}
              </View>
              <View accessibilityLiveRegion="polite" style={{ borderRadius: RADIUS.lg, borderWidth: 1, borderColor: k.line, backgroundColor: k.bg, padding: SPACE.md, gap: SPACE.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: SPACE.sm }}>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.lg, fontFamily: fonts.extrabold, color: k.white }}>{sel.name}</Text>
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: stateColor }}>{stateLabel}</Text>
                </View>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, lineHeight: 19 /* own geometry: SIZE.sm body leading */, color: A.muted, fontFamily: fonts.regular }}>{desc}</Text>
                {!selOpen && !selPro && need > 1 && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                    <View style={{ flex: 1, height: 6, borderRadius: RADIUS.pill, backgroundColor: k.card, overflow: 'hidden' }}>
                      <View style={{ height: '100%', width: `${Math.round((Math.min(have, need) / need) * 100)}%`, backgroundColor: sel.color, borderRadius: RADIUS.pill }} />
                    </View>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: k.white }}>{Math.min(have, need)} OF {need}</Text>
                  </View>
                )}
                {selOpen && <Btn kind={selWorn ? 'secondary' : 'primary'} size="md" label={selWorn ? 'Take it off' : `Wear ${sel.name}`} onPress={act} />}
                {!selOpen && selPro && !allOutfits && !onTrial && !proQuiet && <Btn kind="primary" size="md" label="Unlock with Pro" onPress={act} />}
                {!selOpen && selPro && !allOutfits && !onTrial && proQuiet && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}>
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: A.muted }}>OPENS WITH PRO ·</Text>
                    <Pressable onPress={openPro} feel="dim" hitSlop={{ top: 14, bottom: 14, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel="See Pro">
                      <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: A.amber }}>SEE PRO</Text>
                    </Pressable>
                  </View>
                )}
                {!selOpen && selPro && onTrial && <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontFamily: fonts.mono, fontSize: SIZE.xs, color: A.amber }}>OPENS WHEN YOUR SUBSCRIPTION STARTS</Text>}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}>
                <Image source={outfitArt(wearing?.id, 'proud') ?? PROUD} resizeMode="contain" accessibilityIgnoresInvertColors style={{ width: 52, height: 52 }} />
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ flex: 1, fontSize: SIZE.sm, color: A.muted, fontFamily: fonts.regular }}>On the platform: <Text style={{ color: k.white, ...BOLD }}>{wearing?.name ?? 'no outfit'}</Text></Text>
                <Pressable onPress={goPlatform} accessibilityRole="button" accessibilityLabel="Back to the platform" style={{ width: 44, height: 44, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: k.line, backgroundColor: k.card, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="chevL" size={16} color={k.white} strokeWidth={2.4} />
                </Pressable>
              </View>
            </View>
          </Animated.View>
        </View>
      </GestureDetector>
    </Sheet>
  );
}
