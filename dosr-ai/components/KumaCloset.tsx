// Kuma's platform and suit vault (E35; lab L4 QKyxNFEWL1VXxFtPuVTaXJ, his pick 12-10: take A, the pod
// carousel). Tapping Kuma opens the PLATFORM: him on a lit stage in what he's wearing, "Ask Kuma" (the
// coach chat) and the way into his vault. Swipe left (or "Open his suit vault", or the Suits tab) and the
// VAULT slides in: ten pods in a row, the centre one forward. Earned pods are backlit in the outfit's
// colour; locked ones are frosted glass with a lock and "Earned by …"; Pro ones carry a Pro tag. Tap a
// side pod to bring it to the centre, tap the centre one (or its button) to wear it.
//
// Outfits are data (lib/kuma.ts OUTFITS). Until an outfit's art lands, proud.png stands in and the
// outfit's colour lights the pod and the platform ring. Reduce Motion: no breathing, no slides, the
// frost clears at once.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Defs, Ellipse, Line, LinearGradient, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Pressable } from './Pressable';
import { Icon } from './Icon';
import { Btn, BOLD, Sheet, SheetTitle, useKit, A } from './nutrition/kit';
import { FROST, fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { stopLoop, useCalmMotion } from '../lib/useCalmMotion';
import { useFoodLogs, useLiftSessions, useDoses, useStack, useBodyLogs, useGymSetup } from '../lib/AppDataContext';
import { useCheckIns } from '../lib/progress/checkins';
import { useRevenueCat } from '../lib/RevenueCatContext';
import { usePersistentState } from '../lib/storage';
import { scopedKey, useLocalUserId } from '../lib/localUserId';
import { useStreak } from '../lib/useStreak';
import { useWater } from '../lib/water';
import { prsWithin, summarise } from '../lib/liftStats';
import { ALL_OUTFITS_FOR, closetOf, EMPTY_CLOSET, openWelcome, OUTFITS, outfitArt, UNLOCKS, WELCOME_FIT, withUnlocks, type Closet, type KumaStats, type Outfit, type OutfitId } from '../lib/kuma';
import { useMascot } from './Mascot';
import { useGymLive } from '../lib/gymSession';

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

/** The stored closet, read-only: what he's wearing (Panda's full-body poses swap to it once art exists). */
export function useKumaWearing(): OutfitId | null {
  const { userId } = useLocalUserId();
  const [closet] = usePersistentState<Closet>(scopedKey(CLOSET_KEY, userId), EMPTY_CLOSET);
  return closetOf(closet).wearing;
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
  const { isPro, isPaid, entitlementsKnown } = useRevenueCat();
  const allTen = ALL_OUTFITS_FOR === 'paid' ? isPaid : isPro;
  const { say } = useMascot();
  // Mid-workout every saved set changes liftSessions: the numbers (the full-history PR walk included)
  // hold still until the workout ends, and so does any announcement (as PandaWatcher holds reactions).
  const gymLive = useGymLive();
  const held = useRef<KumaStats | null>(null);
  const c = closetOf(stored);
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
    const { fresh } = withUnlocks(c, stats, allTen);
    if (!fresh.length) return;
    // Built from the latest stored closet, so a wear tap or the gift in the same tick isn't lost.
    setCloset((prev) => withUnlocks(closetOf(prev), stats, allTen).closet);
    // Quiet: a subscription opens all ten (the Pro reaction has its own line), the welcome fit has its own
    // moment, and nothing is announced while the welcome gift is still waiting (one ask at a time).
    if (allTen || !c.welcomed || (fresh.length === 1 && fresh[0] === WELCOME_FIT)) return;
    const o = OUTFITS.find((x) => x.id === fresh[0])!;
    announced = o.id;
    say(
      fresh.length > 1 ? `${fresh.length} new outfits in my vault. Tap me to see.` : `New in my vault: ${o.name}. Tap me to see it.`,
      { urgent: true, pose: 'proud' },
    );
    // c is read through the stored value; stats changing is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, stats, hydrated, gymLive, allTen, entitlementsKnown]);

  const wear = (id: OutfitId) => setCloset((prev) => {
    const cur = closetOf(prev);
    return { ...cur, wearing: cur.wearing === id ? null : id };
  });
  /** The welcome gift (C20): one time, the fit is his and he puts it on (`quiet`: older accounts). */
  const welcome = (quiet = false) => setCloset((prev) => openWelcome(closetOf(prev), quiet));
  return { closet: c, stats, wear, welcome, hydrated, allTen };
}

// ── Motion ──────────────────────────────────────────────────────────────────
const EASE_OUT = Easing.bezier(0.2, 0.8, 0.2, 1);
const SLIDE_MS = 550;
const THAW_MS = 1600;
const POD_W = 150;
const POD_H = 286;
const POD_GAP = 14;

// ── The platform ────────────────────────────────────────────────────────────
// A hero stage: a spotlight cone from above, a soft wash in the outfit's colour, and a lit ring under
// his feet that takes that colour, so the outfit reads even before its art lands.
function Stage({ w, h, color, art, size }: { w: number; h: number; color: string; art: number | null; size: number }) {
  const cx = w / 2;
  const floor = h - 34;
  return (
    <View style={{ width: w, height: h }}>
      <Svg width={w} height={h} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id="kv-cone" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#ffffff" stopOpacity={0.1} />
            <Stop offset="0.85" stopColor="#ffffff" stopOpacity={0} />
          </LinearGradient>
          <RadialGradient id="kv-wash" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={0.24} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="kv-plat" cx="50%" cy="40%" r="60%">
            <Stop offset="0" stopColor={A.line} />
            <Stop offset="1" stopColor={A.bg} />
          </RadialGradient>
        </Defs>
        <Polygon points={`${cx - 26},0 ${cx + 26},0 ${cx + w * 0.34},${floor} ${cx - w * 0.34},${floor}`} fill="url(#kv-cone)" />
        <Ellipse cx={cx} cy={floor - size * 0.45} rx={size * 0.62} ry={size * 0.62} fill="url(#kv-wash)" />
        <Ellipse cx={cx} cy={floor} rx={w * 0.33} ry={30} fill="url(#kv-plat)" stroke={A.line} strokeWidth={1} />
        <Ellipse cx={cx} cy={floor} rx={w * 0.27} ry={21} fill="none" stroke={color} strokeWidth={2} opacity={0.85} />
        <Ellipse cx={cx} cy={floor} rx={w * 0.21} ry={14} fill="none" stroke={A.hair} strokeWidth={1} />
      </Svg>
      <Image
        source={art ?? PROUD}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
        style={{ position: 'absolute', width: size, height: size, left: cx - size / 2, top: floor - size + 8 }}
      />
    </View>
  );
}

// ── One pod ─────────────────────────────────────────────────────────────────
// Locked, earned and worn are the same pod with different light: a coloured backlight and two light bars
// when it's open (the centre one breathes slowly), a dark silhouette behind frosted glass when it isn't.
// Earning one thaws the frost over 1.6 s.
function Pod({ o, open, centre, near, worn, calm, onPress }: { o: Outfit; open: boolean; centre: boolean; near: boolean; worn: boolean; calm: boolean; onPress: () => void }) {
  const art = outfitArt(o.id, 'proud');
  const pro = o.rule === 'pro';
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
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: centre }}
      accessibilityLabel={`${o.name}, ${state}`}
      feel="none"
      style={{ width: POD_W, height: POD_H }}
    >
      <Animated.View style={[{ flex: 1 }, box]}>
        <View style={{ flex: 1, borderRadius: POD_W / 2, overflow: 'hidden', borderWidth: 1, borderColor: A.line, backgroundColor: A.tile }}>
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
          <Image
            source={art ?? PROUD}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
            style={[{ position: 'absolute', left: 8, right: 8, bottom: 36, height: 150, width: POD_W - 16 }, open ? null : { tintColor: '#000000', opacity: 0.55 }]}
          />
          {/* Frosted glass: layered gradients and hairlines, not a live blur, so it stays smooth on phones. */}
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, glass]}>
            <Svg width={POD_W} height={POD_H}>
              <Defs>
                <LinearGradient id={`kv-f-${o.id}`} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={FROST.top} stopOpacity={0.42} />
                  <Stop offset="1" stopColor={FROST.bottom} stopOpacity={0.3} />
                </LinearGradient>
                <RadialGradient id={`kv-s-${o.id}`} cx="30%" cy="22%" r="40%">
                  <Stop offset="0" stopColor="#ffffff" stopOpacity={0.35} />
                  <Stop offset="1" stopColor="#ffffff" stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Rect x={0} y={0} width={POD_W} height={POD_H} fill={`url(#kv-f-${o.id})`} />
              <Rect x={0} y={0} width={POD_W} height={POD_H} fill={`url(#kv-s-${o.id})`} />
              {Array.from({ length: 22 }, (_, i) => ( // index key: static list (frost hairlines)
                <Line key={i} x1={i * 11 - 80} y1={POD_H} x2={i * 11 + 50} y2={0} stroke={FROST.line} strokeOpacity={0.1} strokeWidth={2} />
              ))}
            </Svg>
          </Animated.View>
          {/* Glass sheen and the plinth. */}
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 26, width: 14, backgroundColor: A.white, opacity: 0.05 }} />
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 34, backgroundColor: A.line, borderTopWidth: 1, borderTopColor: A.hair }} />
        </View>
        {!open && !pro && (
          <View pointerEvents="none" style={{ position: 'absolute', top: SPACE.md, alignSelf: 'center', width: 28, height: 28, borderRadius: RADIUS.pill, backgroundColor: A.card, borderWidth: 1, borderColor: A.line, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="lock" size={12} color={A.white} strokeWidth={2.6} />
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
}

// ── The sheet ───────────────────────────────────────────────────────────────
export function KumaCloset({ onClose, onAsk, focus }: { onClose: () => void; onAsk: () => void; focus?: OutfitId | null }) {
  const k = useKit();
  const calm = useCalmMotion();
  const { width } = useWindowDimensions();
  const W = Math.min(width, 520) - 40; // the sheet's 20 px gutters
  const { closet, stats, wear, allTen } = useKumaCloset();
  const { presentPaywall, isPro, isPaid } = useRevenueCat();
  // On the 7-day trial: Pro outfits open when the subscription starts (ALL_OUTFITS_FOR 'paid'), and the
  // paywall doesn't show during a trial, so no button that would do nothing.
  const onTrial = isPro && !isPaid;
  const wornIdx = OUTFITS.findIndex((o) => o.id === closet.wearing);
  const focusIdx = focus ? OUTFITS.findIndex((o) => o.id === focus) : -1;
  const [screen, setScreen] = useState<0 | 1>(focusIdx >= 0 ? 1 : 0);
  const [idx, setIdx] = useState(focusIdx >= 0 ? focusIdx : Math.max(0, wornIdx));
  const isOpen = (o: Outfit) => closet.unlocked.includes(o.id);
  const wearing = OUTFITS[wornIdx] ?? null;
  const earned = closet.unlocked.length;

  const page = useSharedValue(screen === 1 ? -W : 0);
  const track = useSharedValue((W - POD_W) / 2 - idx * (POD_W + POD_GAP));
  useEffect(() => {
    const t = (v: number) => (calm ? v : withTiming(v, { duration: SLIDE_MS, easing: EASE_OUT }));
    page.value = t(screen === 1 ? -W : 0);
    track.value = t((W - POD_W) / 2 - idx * (POD_W + POD_GAP));
  }, [screen, idx, W, calm, page, track]);
  const pageStyle = useAnimatedStyle(() => ({ transform: [{ translateX: page.value }] }));
  const trackStyle = useAnimatedStyle(() => ({ transform: [{ translateX: track.value }] }));

  const goVault = () => {
    haptic('light');
    setIdx(Math.max(0, OUTFITS.findIndex((o) => o.id === closet.wearing)));
    setScreen(1);
  };
  const goPlatform = () => { haptic('light'); setScreen(0); };
  const step = (d: number) => setIdx((i) => {
    const n = Math.max(0, Math.min(OUTFITS.length - 1, i + d));
    if (n !== i) haptic('tick');
    return n;
  });
  // Swipe: on the platform, left opens the vault; in the vault, left/right moves the carousel.
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-16, 16])
    .failOffsetY([-12, 12])
    .onEnd((e) => {
      if (Math.abs(e.translationX) < 36) return;
      if (screen === 0) { if (e.translationX < 0) goVault(); return; }
      // Right from the first pod goes back to the platform.
      if (e.translationX > 0 && idx === 0) { goPlatform(); return; }
      step(e.translationX < 0 ? 1 : -1);
    });

  const sel = OUTFITS[idx];
  const selOpen = isOpen(sel);
  const selWorn = closet.wearing === sel.id;
  const selPro = sel.rule === 'pro';
  const [have, need] = sel.rule === 'pro' ? [0, 1] : UNLOCKS[sel.rule].need(stats);
  // The button toggles (Wear / Take it off); a tap on the centre pod only ever puts it on.
  const act = () => {
    if (selOpen) { haptic('tick'); wear(sel.id); return; }
    if (selPro && !onTrial) {
      haptic('light');
      onClose();
      setTimeout(() => presentPaywall(undefined, { placement: 'kuma_vault' }), MODAL_HANDOFF_MS);
      return;
    }
    haptic('soft');
  };
  const podTap = () => {
    if (selOpen) { if (!selWorn) { haptic('tick'); wear(sel.id); } return; }
    act();
  };
  const stateLabel = selOpen ? (selWorn ? 'WEARING' : 'EARNED') : selPro ? 'PRO' : 'LOCKED';
  const stateColor = selOpen ? (selWorn ? k.accent : A.muted) : selPro ? A.amber : A.muted;
  const desc = selOpen ? sel.line : selPro ? `${sel.line} Pro also opens all six earned outfits.` : `Earned by ${UNLOCKS[sel.rule as keyof typeof UNLOCKS].how}. ${sel.line}`;
  const tab = (on: boolean) => ({ height: 36, paddingHorizontal: SPACE.md, borderRadius: RADIUS.md, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: on ? k.accent : 'transparent' });

  return (
    <Sheet onClose={onClose} top="full">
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
              <Stage w={W} h={300} color={wearing?.color ?? A.line} art={outfitArt(wearing?.id, 'proud')} size={230} />
              <View style={{ alignItems: 'center', gap: SPACE.xs }}>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xxl, fontFamily: fonts.extrabold, color: k.white, letterSpacing: -0.6 }}>{wearing?.name ?? 'Just Kuma'}</Text>
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.sm, color: A.muted, fontFamily: fonts.regular }}>{wearing ? 'Wearing it · swipe left to change' : 'No outfit on · swipe left for his vault'}</Text>
              </View>
              <Btn kind="primary" size="lg" label="Ask Kuma" left={<Icon name="msg" size={16} color={k.onAccent} strokeWidth={2.4} />} onPress={() => { haptic('light'); onAsk(); }} />
              <Btn kind="secondary" size="lg" label="Open his suit vault" onPress={goVault} />
            </View>

            {/* 2. The vault */}
            <View style={{ width: W, gap: SPACE.md, overflow: 'hidden' /* the side pods never spill onto the platform */ }} accessibilityElementsHidden={screen !== 1} importantForAccessibility={screen !== 1 ? 'no-hide-descendants' : 'auto'}>
              <View style={{ height: POD_H, overflow: 'visible' }}>
                <Animated.View style={[{ flexDirection: 'row', gap: POD_GAP }, trackStyle]}>
                  {OUTFITS.map((o, i) => (
                    <Pod
                      key={o.id}
                      o={o}
                      open={isOpen(o)}
                      centre={i === idx}
                      near={Math.abs(i - idx) === 1}
                      worn={closet.wearing === o.id}
                      calm={calm}
                      onPress={() => { if (i === idx) podTap(); else { haptic('tick'); setIdx(i); } }}
                    />
                  ))}
                </Animated.View>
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
                {!selOpen && selPro && !allTen && !onTrial && <Btn kind="primary" size="md" label="Unlock with Pro" onPress={act} />}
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
