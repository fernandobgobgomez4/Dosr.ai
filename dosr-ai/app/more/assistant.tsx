// AI Coach — conversational assistant.
// Phase 1: visual shell. Phase 2: wired send/receive with placeholder replies.
// Phase 3: grounded reply generator pulling real user data from AppDataContext
// + persisted stores. Phase 4 will wire suggestion chips to auto-send.
//
// Ported from the web AssistantScreen (App.jsx:17842), with standing
// RN-port style rules: solid accent (no gradients), no glow boxShadows, Geist
// font tokens, Reanimated for entry animation.
//
// The reply path is a black-box function (`buildCoachReply`) that takes the
// user-data context and returns a string. Swapping in an Anthropic API call
// later is a one-spot change.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useHasTargets, useSafeGoals } from '../../lib/nutritionPlan';
import { MOTION } from '../../lib/motion';
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { drainBack, KUMA_ENTRANCE } from '../../lib/flood';
import { PandaTakeoff } from '../../components/PandaTakeoff';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData, useFoodLogs, useLiftSessions, useDoses, useStack, useBodyLogs, useGymSetup, usePrefs, useFoodSetup } from '../../lib/AppDataContext';
import { useSession } from '../../lib/SessionContext';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { usePersistentState } from '../../lib/storage';
import { scopedKey } from '../../lib/localUserId';
import { useStreak } from '../../lib/useStreak';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { haptic } from '../../lib/haptics';
import { EDUCATIONAL_DISCLAIMER } from '../../lib/disclaimers';
import {
  buildCoachReply,
  buildCoachSuggestions,
  coachGreeting,
  type CoachContext,
} from '../../lib/coachReply';
import { supabase } from '../../lib/supabase';
import { track } from '../../lib/analytics';
import { deviceTimeZone, localDateStr } from '../../lib/dates';
import { Mascot, type MascotPose } from '../../components/Mascot';
import { KumaCloset, useKumaWearing } from '../../components/KumaCloset';
import { outfitArt } from '../../lib/kumaArt';
import { stopLoop, useCalmMotion } from '../../lib/useCalmMotion';
import { Icon, type IconName } from '../../components/Icon';

import { AppTextInput } from '../../components/Input';
import { Btn, useOnAccent } from '../../components/nutrition/kit';
import { CoachReportSheet } from '../../components/CoachReportSheet';
import { useCelebrate } from '../../components/Celebration';
// Free-tier AI Coach allowance: messages per local calendar day. Paid users are
// unlimited and are never counted. (Locked product spec — do not change.)
// 3 a day (11-05, walkthrough #05): enough for a real answer and a follow-up.
// The server allows twice this per UTC day (coach-reply FREE_COACH_DAILY_LIMIT).
const FREE_DAILY_LIMIT = 3;

// Local calendar day as 'YYYY-MM-DD'. Uses the device's LOCAL date (not UTC) so
// the daily cap resets at the user's own midnight, not UTC midnight.
const todayStr = (d = new Date()) => localDateStr(d);

// A prior conversation turn, in the shape the coach-reply Edge Function expects.
type CoachTurn = { role: 'user' | 'assistant'; content: string };

// Cloud coach: ask the coach-reply Edge Function (server-side Anthropic) for a
// reply. Mirrors lib/scanBloodwork.ts's invoke pattern and never-throws contract.
// Returns the reply string on success, or null on { reply: null }, any function
// error, or a thrown exception — the caller then falls back to the on-device
// buildCoachReply. NEVER throws.
//
// ⚠️ Only call this once the user has granted aiCoachConsent — it transmits the
// message, conversation history, and full CoachContext to a third party.
/** Only the weigh-ins the user typed into DOSR-AI: Health imports carry a `source` (lib/health.ts). */
const ownWeights = (ws: { date: string; kg: number; source?: string }[]) => ws.filter((w) => !w.source).map(({ date, kg }) => ({ date, kg }));

async function getCloudCoachReply(
  text: string,
  ctx: CoachContext,
  history: CoachTurn[],
): Promise<string | null> {
  try {
    const { data, error } = await supabase.functions.invoke('coach-reply', {
      // The function runs on an always-UTC server, so it can't derive the user's
      // calendar day itself — "doses today" would be wrong for every non-UTC
      // user. Send the device's local day-key and IANA zone and let it use ours.
      body: {
        message: text,
        history,
        context: ctx,
        localDate: localDateStr(),
        timeZone: deviceTimeZone(),
      },
      timeout: 45_000, // a dead connection falls back like any error instead of 'typing…' forever
    });
    if (error) {
      console.warn('[coach-reply] edge function error:', error.message);
      track('coach_reply', { source: 'offline', reason: 'function_error' });
      return null;
    }
    const reply = (data as { reply?: unknown })?.reply;
    // The server's error is one of its own fixed strings ("daily limit reached", "anthropic 529"…).
    const why = (data as { error?: unknown })?.error;
    if (typeof reply === 'string' && reply.trim().length > 0) {
      // A reply WITH an error is the at-capacity line (global cap): shown, but an outage, not a cloud reply.
      track('coach_reply', typeof why === 'string' ? { source: 'capacity', reason: why.slice(0, 40) } : { source: 'cloud' });
      return reply;
    }
    track('coach_reply', { source: 'offline', reason: typeof why === 'string' ? why.slice(0, 40) : 'no_reply' });
    return null;
  } catch (e) {
    console.warn('[coach-reply] call failed:', e instanceof Error ? e.message : e);
    track('coach_reply', { source: 'offline', reason: 'thrown' });
    return null;
  }
}

// The coach is the panda, whole, not cropped into the old jar's circle (11-04):
// he stands on a soft accent spotlight, breathes, and pops when his pose changes.
function CoachPanda({ size, pose, still }: { size: number; pose: MascotPose; still?: boolean }) {
  const { colors } = useTheme();
  const avatar = outfitArt(useKumaWearing(), 'avatar');
  const reduced = useReducedMotion();
  // The breathing bob is an idle loop: it holds still in Low Power Mode / Reduce Motion.
  const calm = useCalmMotion();
  const bob = useSharedValue(0);
  useEffect(() => {
    if (calm || still) {
      stopLoop(bob, 0);
      return;
    }
    bob.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [calm, still, bob]);
  const pop = useSharedValue(1);
  useEffect(() => {
    if (reduced) return;
    pop.value = withSequence(withTiming(1.08, { duration: 120 }), withTiming(1, { duration: 220 }));
  }, [pose, reduced, pop]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: -3 * bob.value }, { scale: pop.value }] }));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'flex-end', flexShrink: 0 }}>
      <View
        style={{
          position: 'absolute',
          bottom: size * 0.04,
          width: size * 0.78,
          height: size * 0.2,
          borderRadius: size,
          backgroundColor: colors.emDim,
        }}
      />
      <Animated.View style={style}>
        {/* The coach header is a hero spot (C22): his outfit's full-body art. Thinking is the look pose, which <Mascot> dresses in the outfit's peek crop (E10). */}
        {avatar && pose !== 'thinking' ? (
          <Image source={avatar} style={{ width: size, height: size }} resizeMode="contain" accessibilityIgnoresInvertColors />
        ) : (
          <Mascot pose={pose} size={size} />
        )}
      </Animated.View>
    </View>
  );
}

// Suggestion chips are generated per-user by buildCoachSuggestions() (see the
// `suggestions` memo in the screen) — personalised to what's been logged, with
// a shared default set for brand-new accounts.

type Message = { id: string; role: 'user' | 'assistant'; text: string; ts: number; local?: boolean; basis?: string };

// Where a reply came from (competitor research #8, 11-03): 63% of people don't
// trust AI health answers, and "based on YOUR data" is the coach's edge over a
// generic chatbot, so every reply says what it was grounded in.
function basisOf(ctx: CoachContext): string {
  const from = new Date(Date.now() - 13 * 86400000);
  const key = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`;
  const recent = <T extends { date: string }>(xs: T[] | undefined) => (xs || []).filter((x) => (x.date || '') >= key);
  const parts: string[] = [];
  const d = recent(ctx.doses as { date: string }[]).length;
  if (d) parts.push(`${d} dose${d === 1 ? '' : 's'}`);
  const meals = new Set(recent(ctx.nutritionLogs as { date: string }[]).map((x) => x.date)).size;
  if (meals) parts.push(`${meals} day${meals === 1 ? '' : 's'} of meals`);
  const lifts = recent(ctx.liftSessions as { date: string }[]).length;
  if (lifts) parts.push(`${lifts} lift${lifts === 1 ? '' : 's'}`);
  const w = recent(ctx.weights as { date: string }[]).length;
  if (w) parts.push(`${w} weigh-in${w === 1 ? '' : 's'}`);
  return parts.length ? `Based on your last 14 days: ${parts.join(' · ')}` : 'Log a few days and answers get personal.';
}

// 3-dot pulsing "thinking" indicator. Each dot opacity-cycles 0.3 → 1 → 0.3
// on a 1.2s loop, staggered 150ms apart — mirrors the web's CSS keyframe.
function ThinkingDot({ delayMs }: { delayMs: number }) {
  const { colors } = useTheme();
  const op = useSharedValue(0.3);
  useEffect(() => {
    op.value = withDelay(
      delayMs,
      withRepeat(
        withTiming(1, { duration: 600, easing: Easing.inOut(Easing.ease) }),
        -1,
        true,
      ),
    );
  }, [delayMs, op]);
  const style = useAnimatedStyle(() => ({ opacity: op.value }));
  return (
    <Animated.View
      style={[
        {
          width: 5,
          height: 5,
          borderRadius: 2.5,
          backgroundColor: colors.em,
        },
        style,
      ]}
    />
  );
}

export default function AssistantScreen() {
  const { colors } = useTheme();
  const onAccent = useOnAccent(); // ink on accent fills, by contrast (E14)
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const reducedMotion = useReducedMotion();
  const { width: winW, height: winH } = useWindowDimensions();
  // Opened by tapping the panda: he takes off and pulls this screen up behind him.
  // ── User context — what the coach knows about you ────────────────────────
  const { userName } = useAppData();
  const { doses } = useDoses();
  const { protocols } = useStack();
  const { weights } = useBodyLogs();
  const { customExercises } = useGymSetup();
  const { unitSystem } = usePrefs();
  const { demographics } = useFoodSetup();
  const nutritionGoals = useSafeGoals();
  const { nutritionLogs } = useFoodLogs();
  const { liftSessions } = useLiftSessions();
  // No goals sent until they're theirs: the coach must never coach to the app's defaults (11-18).
  const hasTargets = useHasTargets();
  // useSession() exposes `session` (not a bare userId); derive the id here.
  // Null when signed out or before the session resolves — the persistence
  // effects below guard on that.
  const { session } = useSession();
  const userId = session?.user?.id ?? null;
  // Pro status + global paywall trigger for the free-tier daily message cap.
  const { isPro, entitlementsKnown, presentPaywall } = useRevenueCat();
  const { streak } = useStreak();

  // ── Cloud-AI consent ────────────────────────────────────────────────────────
  // The cloud coach sends the user's message + tracked data to Anthropic via the
  // coach-reply Edge Function. That must NOT happen until the user explicitly
  // agrees. Persisted under dosr_aiCoachConsent:${userId} — namespaced the same
  // as aiCoach/aiCoachCount below (session-only: the coach already requires a
  // confirmed account). The dosr_ prefix means account deletion wipes it, so a
  // re-created account re-prompts. Trust the flag only once `consentHydrated`
  // is true — mirrors the bloodwork scan-consent pattern.
  const [aiCoachConsent, setAiCoachConsent, consentHydrated] = usePersistentState<boolean>(
    scopedKey('aiCoachConsent', userId ?? ''),
    false,
  );
  const [showConsentModal, setShowConsentModal] = useState(false);
  // The message the user tried to send before consenting, so "I Agree" can resume
  // it without a second tap (mirrors bloodwork's pendingFromCamera).
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);

  const greeting = useMemo(() => coachGreeting(userName), [userName]);

  // Personalised suggestion chips — recompute as the user's data changes.
  const suggestions = useMemo(
    () =>
      buildCoachSuggestions({
        userName,
        protocols,
        doses,
        weights: ownWeights(weights),
        liftSessions,
        customExercises,
        nutritionLogs,
        nutritionGoals: hasTargets ? nutritionGoals : null,
        streak,
        demographics,
        unitSystem,
      }),
    [userName, protocols, doses, weights, liftSessions, customExercises, nutritionLogs, nutritionGoals, streak, demographics, unitSystem, hasTargets],
  );

  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<Message[]>(() => [
    { id: 'seed', role: 'assistant', text: greeting, ts: Date.now() - 60000 },
  ]);
  const [thinking, setThinking] = useState(false);
  // Kuma's platform sheet, from his avatar (E35). "Ask Kuma" there just closes it: the chat is here.
  const [platform, setPlatform] = useState(false);
  // The coach reply being reported (its id), or null. Apple 1.2 / Play AI-content policy.
  const [reporting, setReporting] = useState<string | null>(null);
  const celebrate = useCelebrate();
  const [coachPose, setCoachPose] = useState<MascotPose>('happy');
  const poseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (poseTimer.current && clearTimeout(poseTimer.current)), []);
  // Free-tier daily message count for this user, date-stamped so it resets at
  // local midnight. Loaded from AsyncStorage on mount (see effect below); only
  // consulted/written for free users.
  const [dailyCount, setDailyCount] = useState<{ date: string; count: number }>(() => ({
    date: todayStr(),
    count: 0,
  }));
  // Free messages used today, for the cap line under the chat (a stored day that isn't today = 0).
  const coachUsed = dailyCount.date === todayStr() ? dailyCount.count : 0;
  const scrollRef = useRef<ScrollView>(null);
  // Tracks which user's history has finished loading, so the save effect never
  // writes one account's messages under another's key during an account switch.
  const loadedForUid = useRef<string | null>(null);

  // If the userName lands after first render (hydration), refresh the seed
  // greeting in place — only as long as the user hasn't started chatting yet.
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length !== 1 || prev[0].id !== 'seed') return prev;
      if (prev[0].text === greeting) return prev;
      return [{ ...prev[0], text: greeting }];
    });
  }, [greeting]);

  // Keep the latest message in view. Triggers on both new messages and the
  // thinking-indicator appearing/disappearing.
  useEffect(() => {
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(t);
  }, [messages.length, thinking]);

  // ── Local chat persistence (per-user, on-device only — no cloud sync) ─────
  // Account deletion clears both this `aiCoach:${userId}` history key and the
  // `dosr_aiCoachConsent` consent flag — handled in `handleDeleteAccount`
  // (app/more/profile.tsx), which multiRemoves every `dosr_*` key plus the
  // raw `aiCoach:${userId}` key. Clearing consent means a re-created account
  // re-prompts before any data is sent to Anthropic.
  //
  // Load this user's saved history on mount / account switch.
  useEffect(() => {
    if (!userId) return; // wait for the session to resolve
    let cancelled = false;
    AsyncStorage.getItem(`aiCoach:${userId}`)
      .then((raw) => {
        if (cancelled || raw == null) return;
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setMessages(parsed as Message[]);
          }
        } catch {
          // Corrupt payload — swallow and keep the seed greeting in place.
        }
      })
      .catch(() => {
        // Read failed — fall back to the in-memory seed greeting.
      })
      .finally(() => {
        if (!cancelled) loadedForUid.current = userId;
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Persist on every change — but only once this user's load has finished
  // (guards against cross-writing during an account switch), and never the
  // lone seed greeting (so fresh sessions always greet until the user chats).
  useEffect(() => {
    if (!userId) return;
    if (loadedForUid.current !== userId) return;
    if (messages.length === 1 && messages[0].id === 'seed') return;
    AsyncStorage.setItem(`aiCoach:${userId}`, JSON.stringify(messages.slice(-100))).catch(() => {});
  }, [messages, userId]);

  // ── Free-tier daily message count (per-user, on-device) ───────────────────
  // Load this user's saved count on mount / account switch. A stored date that
  // isn't today (stale day) is treated as 0 so the cap resets at local midnight.
  useEffect(() => {
    if (!userId) return; // wait for the session to resolve
    let cancelled = false;
    AsyncStorage.getItem(`aiCoachCount:${userId}`)
      .then((raw) => {
        if (cancelled || raw == null) return;
        try {
          const parsed = JSON.parse(raw) as { date?: string; count?: number };
          const today = todayStr();
          if (parsed?.date === today && typeof parsed.count === 'number') {
            setDailyCount({ date: today, count: parsed.count });
          } else {
            // Stale day → reset to today / 0.
            setDailyCount({ date: today, count: 0 });
          }
        } catch {
          // Corrupt payload — keep the default (today / 0); never false-lock a user.
        }
      })
      .catch(() => {
        // Read failed — fall back to the in-memory default (today / 0).
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Actually send a message. ASSUMES consent is already granted — it does NOT
  // re-check aiCoachConsent. Called from send() (consented path) and directly
  // from the consent modal's "I Agree" (resume path); the latter must bypass the
  // gate because setAiCoachConsent(true) hasn't committed to state yet (same
  // reasoning as bloodwork's acceptScanConsent → startPhotoScan).
  const deliverMessage = async (text: string) => {
    // ── Free-tier daily cap: 3 messages per local day. Paid users are unlimited
    // and never touch the counter. A stored date that isn't today counts as 0. ──
    const today = todayStr();
    const usedToday = !isPro && dailyCount.date === today ? dailyCount.count : 0;
    if (!isPro && usedToday >= FREE_DAILY_LIMIT) {
      // Out of free messages for today → open the paywall instead of sending.
      presentPaywall();
      return;
    }

    haptic('light');
    // Snapshot the prior turns BEFORE we append this one (setMessages is async,
    // so `messages` here is still the pre-send array). Drop the canned seed
    // greeting and cap the history so the payload stays bounded.
    const history: CoachTurn[] = messages
      .filter((m) => m.id !== 'seed')
      .slice(-20)
      .map((m) => ({ role: m.role, content: m.text }));

    const userMsg: Message = {
      id: `u${Date.now()}`,
      role: 'user',
      text,
      ts: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setDraft('');
    setThinking(true);
    setCoachPose('thinking');

    // Count this message now that it's actually being sent — after the
    // empty/in-flight guards AND the cap check (a blocked send never burns one).
    // Free users only; paid users are never counted or persisted.
    // entitlementsKnown guards the WRITE, not just the display: isPro is false
    // while the entitlement is still resolving, so without it a Pro user who
    // sends during the cold-start window burns and persists a free-tier count
    // that the tier they pay for is never supposed to touch.
    if (entitlementsKnown && !isPro) {
      const next = { date: today, count: usedToday + 1 };
      setDailyCount(next);
      if (userId) {
        AsyncStorage.setItem(`aiCoachCount:${userId}`, JSON.stringify(next)).catch(() => {});
      }
    }

    const ctx: CoachContext = {
      userName,
      protocols,
      doses,
      // C4 (12-10): weights read from Apple Health / Health Connect carry a `source` and never leave
      // for the AI coach (Apple's HealthKit rules + the privacy policy). Weights typed in the app stay.
      weights: ownWeights(weights),
      liftSessions,
      customExercises,
      nutritionLogs,
      nutritionGoals: hasTargets ? nutritionGoals : null,
      streak,
      demographics,
      unitSystem,
    };

    // Try the cloud coach first (real latency now replaces the old fake delay).
    // On ANY failure it returns null and we fall back to the on-device reply, so
    // the coach always answers — no error bubble, no empty reply.
    const cloud = await getCloudCoachReply(text, ctx, history);
    const replyText = cloud ?? buildCoachReply(text, ctx);

    const reply: Message = {
      id: `a${Date.now()}`,
      role: 'assistant',
      text: replyText,
      ts: Date.now(),
      ...(cloud === null ? { local: true } : {}),
      basis: basisOf(ctx),
    };
    setMessages((prev) => [...prev, reply]);
    setThinking(false);
    // A reply lands: he flexes for a beat, then settles.
    setCoachPose('proud');
    if (poseTimer.current) clearTimeout(poseTimer.current);
    poseTimer.current = setTimeout(() => setCoachPose('happy'), 1800);
  };

  const send = async (textOverride?: string) => {
    const text = (textOverride ?? draft).trim();
    if (!text || thinking) return;

    // ── Cloud-AI consent gate ───────────────────────────────────────────────
    // The cloud coach transmits the user's data to Anthropic. Until consent is
    // granted (and hydrated), NEVER reach the function: stash the message and
    // open the consent modal. This is the only entry point to deliverMessage
    // from user input, so getCloudCoachReply is unreachable without consent.
    if (!consentHydrated || !aiCoachConsent) {
      setPendingMessage(text);
      setShowConsentModal(true);
      return;
    }

    await deliverMessage(text);
  };

  // "I Agree": record consent, close the modal, then resume the message the user
  // originally tried to send — calling deliverMessage directly so we don't re-read
  // the not-yet-committed consent flag through send()'s guard.
  const acceptConsent = () => {
    haptic('success');
    setAiCoachConsent(true);
    setShowConsentModal(false);
    const pending = pendingMessage;
    setPendingMessage(null);
    if (pending) deliverMessage(pending);
  };

  // "Not now" / backdrop / onRequestClose: close WITHOUT granting consent and
  // WITHOUT sending. The pending message is discarded; nothing leaves the device.
  const dismissConsent = () => {
    setShowConsentModal(false);
    setPendingMessage(null);
  };

  const canSend = !!draft.trim() && !thinking;

  // The input bar needs only its own breathing room. The TabBar is a FLOW
  // element — a sibling below <RootStack/> in app/_layout.tsx whose outer View
  // is TAB_BAR_VISUAL_HEIGHT + insets.bottom tall — so this screen is already
  // laid out above it. Re-reserving that height here paid for the bar twice
  // and left ~104px of dead space under the input.
  const [kbVisible, setKbVisible] = useState(false);
  useEffect(() => {
    const showEv = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEv = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s = Keyboard.addListener(showEv, () => setKbVisible(true));
    const h = Keyboard.addListener(hideEv, () => setKbVisible(false));
    return () => {
      s.remove();
      h.remove();
    };
  }, []);

  return (
    <PandaTakeoff active={KUMA_ENTRANCE === 'takeoff' && from === 'panda'}>
    {/* colors.bg paints Midnight / Light (Backdrop draws nothing there); on Dark Premium the Obsidian backdrop sits over it, outside the thread. The input bar stays opaque (colors.bg). */}
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    <Backdrop />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* ── Hero header ───────────────────────────────────────────── */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACE.md,
            paddingHorizontal: SPACE.lg,
            paddingTop: SPACE.lg,
            paddingBottom: SPACE.md,
          }}
        >
          <Pressable
            // Back drains the chat into the corner panda (E5 Fill, C135); swipe and Android back stay instant.
            onPress={() => drainBack(() => router.back(), reducedMotion || KUMA_ENTRANCE !== 'fill', { x: winW - 50, y: winH - 70 })}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={{
              width: 36,
              height: 36,
              borderRadius: RADIUS.md,
              backgroundColor: colors.sub,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="chevL" size={16} color={colors.muted} strokeWidth={2} />
          </Pressable>
          {/* His avatar opens his platform sheet: the one way from the chat to his vault (E35). */}
          <Pressable
            onPress={() => { haptic('light'); setPlatform(true); }}
            accessibilityRole="button"
            accessibilityLabel="Kuma. Open his platform and suit vault"
          >
            <CoachPanda size={72} pose={thinking ? 'thinking' : coachPose} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
              style={{
                fontSize: SIZE.xs,
                color: colors.mutedHi,
                fontWeight: '700',
                fontFamily: fonts.bold,
                letterSpacing: 1.05,
                textTransform: 'uppercase',
              }}
            >
              Kuma · knows your plan
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginTop: SPACE.xs }}>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.xl,
                  fontWeight: '800',
                  color: colors.ink,
                  fontFamily: fonts.extrabold,
                  lineHeight: 26.4,
                  letterSpacing: -0.6,
                }}
              >
                Kuma
              </Text>
              <View
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 3.5,
                  backgroundColor: colors.em,
                }}
              />
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.xs,
                  color: colors.em,
                  fontFamily: fonts.mono,
                  fontWeight: '700',
                  letterSpacing: 0.4,
                }}
              >
                {thinking ? 'thinking…' : 'online'}
              </Text>
            </View>
          </View>
        </View>

        {/* ── Message thread ───────────────────────────────────────── */}
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: SPACE.lg,
            paddingTop: SPACE.sm,
            paddingBottom: SPACE.sm,
            gap: SPACE.sm,
          }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {messages.map((m) => {
            const isUser = m.role === 'user';
            return (
              <Animated.View
                key={m.id}
                entering={FadeIn.duration(MOTION.duration.nav)}
                style={{
                  flexDirection: isUser ? 'row-reverse' : 'row',
                  alignItems: 'flex-start',
                  gap: SPACE.sm,
                }}
              >
                <View
                  style={{
                    backgroundColor: isUser ? colors.em : colors.card,
                    borderWidth: isUser ? 0 : 1,
                    borderColor: colors.border,
                    borderTopLeftRadius: RADIUS.lg,
                    borderTopRightRadius: RADIUS.lg,
                    borderBottomLeftRadius: isUser ? RADIUS.lg : 4, // 4 = the bubble's tail corner
                    borderBottomRightRadius: isUser ? 4 : RADIUS.lg,
                    paddingVertical: SPACE.md,
                    paddingHorizontal: SPACE.md,
                    maxWidth: '86%',
                  }}
                >
                  <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                    style={{
                      fontSize: SIZE.md,
                      color: isUser ? '#000' : colors.text,
                      fontFamily: isUser ? fonts.semibold : fonts.medium,
                      lineHeight: 21,
                      fontWeight: isUser ? '600' : '500',
                      letterSpacing: -0.06,
                    }}
                  >
                    {m.text}
                  </Text>
                  {!isUser && !!m.basis && (
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, color: colors.mutedHi, fontFamily: fonts.regular, marginTop: SPACE.sm }}>{m.basis}</Text>
                  )}
                  {!isUser && m.local && (
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      style={{
                        fontSize: SIZE.xs,
                        color: colors.muted,
                        fontFamily: fonts.regular,
                        marginTop: SPACE.xs,
                      }}
                    >
                      Answered on-device — Kuma couldn&apos;t be reached. Ask again in a moment for a full reply.
                    </Text>
                  )}
                </View>
                {!isUser && m.id !== 'seed' && (
                  <Pressable
                    onPress={() => {
                      haptic('light');
                      setReporting(m.id);
                    }}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Report this reply"
                    style={{ alignSelf: 'flex-end', width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Icon name="flag" size={13} color={colors.muted} strokeWidth={2} />
                  </Pressable>
                )}
              </Animated.View>
            );
          })}
          {thinking && (
            <Animated.View
              entering={FadeIn.duration(MOTION.duration.fast)}
              style={{ flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.sm }}
            >
              <CoachPanda size={38} pose="thinking" still />
              <View
                style={{
                  backgroundColor: colors.card,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderTopLeftRadius: RADIUS.lg,
                  borderTopRightRadius: RADIUS.lg,
                  borderBottomLeftRadius: 4, // the bubble's tail corner
                  borderBottomRightRadius: RADIUS.lg,
                  paddingVertical: SPACE.md,
                  paddingHorizontal: SPACE.lg,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: SPACE.xs,
                }}
              >
                <ThinkingDot delayMs={0} />
                <ThinkingDot delayMs={150} />
                <ThinkingDot delayMs={300} />
              </View>
            </Animated.View>
          )}
        </ScrollView>

        {/* ── Suggestion chips — hide once the user has sent anything ── */}
        {messages.length <= 1 && (
          <View
            style={{
              paddingHorizontal: SPACE.lg,
              paddingTop: SPACE.xs,
              paddingBottom: SPACE.sm,
            }}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: SPACE.xs, paddingRight: 4 }}
              keyboardShouldPersistTaps="handled"
            >
              {suggestions.map((s, i) => (
                <Animated.View key={s.l} entering={FadeIn.duration(MOTION.duration.nav).delay(i * 30)}>
                  <Pressable
                    onPress={() => {
                      if (thinking) return;
                      haptic('tick');
                      send(s.l);
                    }}
                    disabled={thinking}
                    hitSlop={6}
                    style={{
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: RADIUS.lg,
                      paddingVertical: SPACE.sm,
                      paddingHorizontal: SPACE.md,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: SPACE.xs,
                      opacity: thinking ? 0.5 : 1,
                    }}
                  >
                    <Icon name={s.icon as IconName} size={11} color={colors.mutedHi} />
                    <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                      style={{
                        fontSize: SIZE.sm,
                        color: colors.text,
                        fontWeight: '600',
                        fontFamily: fonts.semibold,
                        letterSpacing: -0.055,
                      }}
                    >
                      {s.l}
                    </Text>
                  </Pressable>
                </Animated.View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* The free cap, where it's hit (D20, C12): N of 3 today, and See Pro once they're out. Same
            words and button as the photo and recipe reads. Hidden for Pro and the trial. */}
        {entitlementsKnown && !isPro && coachUsed > 0 && (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.md, paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: coachUsed >= FREE_DAILY_LIMIT ? colors.ink : colors.mutedHi }}>
              {Math.min(coachUsed, FREE_DAILY_LIMIT)} of {FREE_DAILY_LIMIT} free today · Pro has more
            </Text>
            {coachUsed >= FREE_DAILY_LIMIT && <Btn label="See Pro" kind="primary" size="sm" onPress={() => presentPaywall()} />}
          </View>
        )}

        {/* Persistent disclaimer — visible the whole session, not just at the start */}
        <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
          style={{
            fontSize: SIZE.xs,
            color: colors.muted,
            textAlign: 'center',
            fontFamily: fonts.regular,
            paddingHorizontal: SPACE.xl,
            paddingTop: 2,
            paddingBottom: SPACE.sm,
          }}
        >
          {EDUCATIONAL_DISCLAIMER}
        </Text>

        {/* ── Input bar ────────────────────────────────────────────── */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-end',
            gap: SPACE.sm,
            paddingHorizontal: SPACE.lg,
            paddingTop: SPACE.sm,
            paddingBottom: kbVisible ? 10 : 12,
            borderTopWidth: 1,
            borderTopColor: colors.sub,
            backgroundColor: colors.bg,
          }}
        >
          <AppTextInput
            maxLength={2000}
            value={draft}
            onChangeText={setDraft}
            placeholder="Ask Kuma anything…"
            placeholderTextColor={colors.muted}
            multiline
            onSubmitEditing={() => send()}
            blurOnSubmit={false}
            style={{
              flex: 1,
              backgroundColor: colors.bg,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: RADIUS.lg,
              paddingVertical: SPACE.md,
              paddingHorizontal: SPACE.md,
              color: colors.ink,
              fontSize: SIZE.sm,
              fontFamily: fonts.medium,
              fontWeight: '500',
              maxHeight: 80,
            }}
          />
          <Pressable
            onPress={() => send()}
            disabled={!canSend}
            hitSlop={6}
            style={{
              width: 38,
              height: 38,
              borderRadius: RADIUS.pill,
              backgroundColor: canSend ? colors.em : colors.card,
              borderWidth: canSend ? 0 : 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Icon
              name="send"
              size={15}
              color={canSend ? '#000' : colors.mutedHi}
              strokeWidth={2.5}
            />
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      {/* ── Cloud-AI consent modal ─────────────────────────────────────────
          Mirrors the bloodwork scan-consent bottom sheet. Gates every cloud
          coach call: getCloudCoachReply is unreachable until "I Agree" sets
          aiCoachConsent. */}
      {showConsentModal && (
        <Modal visible transparent animationType="slide" onRequestClose={dismissConsent}>
          <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
            {/* Backdrop tap = dismiss (NOT consent) */}
            <Pressable style={{ flex: 1 }} onPress={dismissConsent} />
            <View
              style={{
                backgroundColor: colors.surface,
                borderTopLeftRadius: RADIUS.sheet,
                borderTopRightRadius: RADIUS.sheet,
                borderWidth: 1,
                borderColor: colors.border,
                paddingTop: SPACE.xl,
                paddingHorizontal: 20, // own geometry: screen gutter 20
                paddingBottom: 28, // own geometry: scroll-end clearance
              }}
            >
              <View
                style={{
                  width: 40,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: colors.border,
                  alignSelf: 'center',
                  marginBottom: SPACE.lg,
                }}
              />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: SPACE.md }}>
                <Icon name={'spark' as IconName} size={18} color={colors.em} strokeWidth={2} />
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{
                    fontSize: SIZE.lg,
                    fontWeight: '800',
                    color: colors.ink,
                    fontFamily: fonts.extrabold,
                    letterSpacing: -0.3,
                  }}
                >
                  Kuma uses cloud AI
                </Text>
              </View>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.sm,
                  color: colors.text,
                  fontFamily: fonts.regular,
                  lineHeight: 20,
                  marginBottom: SPACE.md,
                }}
              >
                To answer your questions, Kuma (the AI coach) sends your message and your relevant tracked
                data — including your protocols, dose logs, body weight, training and nutrition logs,
                streak, and basic profile details (age/sex/weight) — to Anthropic, a third-party AI
                provider, through our secure server. Your conversation history is included so
                Kuma has context.
              </Text>
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.xs,
                  color: colors.mutedHi,
                  fontFamily: fonts.regular,
                  lineHeight: 17,
                  marginBottom: SPACE.lg,
                }}
              >
                Your data is sent only to generate Kuma&apos;s replies. You can keep using the rest of the
                app without this.
              </Text>
              <Pressable
                onPress={acceptConsent}
                style={{
                  backgroundColor: colors.em,
                  borderRadius: RADIUS.md,
                  paddingVertical: SPACE.lg,
                  minHeight: 50,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{
                    fontSize: SIZE.md,
                    fontWeight: '800',
                    color: onAccent,
                    fontFamily: fonts.extrabold,
                    letterSpacing: -0.13,
                  }}
                >
                  I Agree
                </Text>
              </Pressable>
              <Pressable
                onPress={dismissConsent}
                style={{
                  paddingVertical: SPACE.md,
                  minHeight: 44,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginTop: SPACE.sm,
                }}
              >
                <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                  style={{ fontSize: SIZE.sm, fontWeight: '700', color: colors.mutedHi, fontFamily: fonts.bold }}
                >
                  Not now
                </Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      )}
      {reporting && (
        <CoachReportSheet
          replyId={reporting}
          onClose={() => setReporting(null)}
          onSent={(hide) => {
            const id = reporting;
            setReporting(null);
            if (hide) setMessages((prev) => prev.filter((x) => x.id !== id));
            celebrate({ level: 'toast', icon: 'check', title: 'Report sent', body: hide ? 'Thanks. That reply is hidden.' : 'Thanks. It helps us fix Kuma.' });
          }}
        />
      )}
      {platform && <KumaCloset onClose={() => setPlatform(false)} onAsk={() => setPlatform(false)} />}
    </SafeAreaView>
    </View>
    </PandaTakeoff>
  );
}
