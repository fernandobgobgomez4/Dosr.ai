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
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData } from '../../lib/AppDataContext';
import { useSession } from '../../lib/SessionContext';
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { usePersistentState } from '../../lib/storage';
import { computeStreak } from '../../lib/streak';
import { fonts } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { buildCoachReply, buildCoachSuggestions, coachGreeting, type WeightEntry } from '../../lib/coachReply';
import type { FoodLog, Goals } from '../../lib/foods';
import type { LiftSession } from '../../lib/lifts';
import type { Demographics } from '../../lib/demographics';
import { Mascot, type MascotPose } from '../../components/Mascot';
import { Icon, type IconName } from '../../components/Icon';
import { TAB_BAR_VISUAL_HEIGHT } from '../../components/TabBar';

// Free-tier AI Coach allowance: messages per local calendar day. Paid users are
// unlimited and are never counted. (Locked product spec — do not change.)
const FREE_DAILY_LIMIT = 2;

// Local calendar day as 'YYYY-MM-DD'. Uses the device's LOCAL date (not UTC) so
// the daily cap resets at the user's own midnight, not UTC midnight.
function todayStr(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// Header-avatar component — accent-ringed circle hosting the mascot pose.
function CoachAvatar({ size, pose }: { size: number; pose: MascotPose }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.emDim,
        borderWidth: 1,
        borderColor: colors.emLine,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        flexShrink: 0,
      }}
    >
      <Mascot pose={pose} size={size + 14} />
    </View>
  );
}

// Suggestion chips are generated per-user by buildCoachSuggestions() (see the
// `suggestions` memo in the screen) — personalised to what's been logged, with
// a shared default set for brand-new accounts.

type Message = { id: string; role: 'user' | 'assistant'; text: string; ts: number };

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
  const router = useRouter();
  // ── User context — what the coach knows about you ────────────────────────
  const { doses, protocols, userName } = useAppData();
  // useSession() exposes `session` (not a bare userId); derive the id here.
  // Null when signed out or before the session resolves — the persistence
  // effects below guard on that.
  const { session } = useSession();
  const userId = session?.user?.id ?? null;
  // Pro status + global paywall trigger for the free-tier daily message cap.
  const { isPaid, presentPaywall } = useRevenueCat();
  const [weights] = usePersistentState<WeightEntry[]>('weights_v2', []);
  const [liftSessions] = usePersistentState<LiftSession[]>('liftSessions_v2', []);
  const [nutritionLogs] = usePersistentState<FoodLog[]>('nutritionLogs', []);
  const [nutritionGoals] = usePersistentState<Goals | null>('nutritionGoals', null);
  const [demographics] = usePersistentState<Demographics | null>('demographics', null);
  const [unitSystem] = usePersistentState<string>('unitSystem', 'imperial');
  const streak = useMemo(() => computeStreak(doses), [doses]);

  const greeting = useMemo(() => coachGreeting(userName), [userName]);

  // Personalised suggestion chips — recompute as the user's data changes.
  const suggestions = useMemo(
    () =>
      buildCoachSuggestions({
        userName,
        protocols,
        doses,
        weights,
        liftSessions,
        nutritionLogs,
        nutritionGoals,
        streak,
        demographics,
        unitSystem,
      }),
    [userName, protocols, doses, weights, liftSessions, nutritionLogs, nutritionGoals, streak, demographics, unitSystem],
  );

  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<Message[]>(() => [
    { id: 'seed', role: 'assistant', text: greeting, ts: Date.now() - 60000 },
  ]);
  const [thinking, setThinking] = useState(false);
  const [coachPose, setCoachPose] = useState<MascotPose>('happy');
  // Free-tier daily message count for this user, date-stamped so it resets at
  // local midnight. Loaded from AsyncStorage on mount (see effect below); only
  // consulted/written for free users.
  const [dailyCount, setDailyCount] = useState<{ date: string; count: number }>(() => ({
    date: todayStr(),
    count: 0,
  }));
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
  // NOTE: account-deletion flow must also clear the AsyncStorage key
  // `aiCoach:${userId}` — do not build deletion logic here; that's a separate
  // blocker.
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

  const send = (textOverride?: string) => {
    const text = (textOverride ?? draft).trim();
    if (!text || thinking) return;

    // ── Free-tier daily cap: 2 messages per local day. Paid users are unlimited
    // and never touch the counter. A stored date that isn't today counts as 0. ──
    const today = todayStr();
    const usedToday = !isPaid && dailyCount.date === today ? dailyCount.count : 0;
    if (!isPaid && usedToday >= FREE_DAILY_LIMIT) {
      // Out of free messages for today → open the paywall instead of sending.
      presentPaywall();
      return;
    }

    haptic('light');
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
    if (!isPaid) {
      const next = { date: today, count: usedToday + 1 };
      setDailyCount(next);
      if (userId) {
        AsyncStorage.setItem(`aiCoachCount:${userId}`, JSON.stringify(next)).catch(() => {});
      }
    }
    // Brief "thinking" delay before the grounded reply lands. The reply
    // function is synchronous (local keyword + user-data logic). Swapping
    // in an Anthropic API call later means turning this into an `await`
    // against `buildCoachReply` — same signature.
    const delay = 700 + Math.random() * 400;
    setTimeout(() => {
      const replyText = buildCoachReply(text, {
        userName,
        protocols,
        doses,
        weights,
        liftSessions,
        nutritionLogs,
        nutritionGoals,
        streak,
        demographics,
        unitSystem,
      });
      const reply: Message = {
        id: `a${Date.now()}`,
        role: 'assistant',
        text: replyText,
        ts: Date.now(),
      };
      setMessages((prev) => [...prev, reply]);
      setThinking(false);
      setCoachPose('happy');
    }, delay);
  };

  const canSend = !!draft.trim() && !thinking;

  // The input bar's bottom padding exists only to clear the floating TabBar —
  // EXACTLY (visual height + home-indicator inset + breathing room; the old
  // flat 138 left a dead void above the bar). With the keyboard up, the
  // keyboard covers that zone, so collapse to a small pad and sit flush.
  const insets = useSafeAreaInsets();
  const barClearance = TAB_BAR_VISUAL_HEIGHT + insets.bottom + 12;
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
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* ── Hero header ───────────────────────────────────────────── */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingHorizontal: 16,
            paddingTop: 14,
            paddingBottom: 12,
          }}
        >
          <Pressable
            onPress={() => router.back()}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              backgroundColor: colors.sub,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="chevL" size={16} color={colors.muted} strokeWidth={2} />
          </Pressable>
          <CoachAvatar size={56} pose={thinking ? 'thinking' : coachPose} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              style={{
                fontSize: 10.5,
                color: colors.mutedHi,
                fontWeight: '700',
                fontFamily: fonts.bold,
                letterSpacing: 1.05,
                textTransform: 'uppercase',
              }}
            >
              Your AI coach
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 }}>
              <Text
                style={{
                  fontSize: 24,
                  fontWeight: '800',
                  color: colors.white,
                  fontFamily: fonts.bold,
                  lineHeight: 26.4,
                  letterSpacing: -0.6,
                }}
              >
                DOSR
              </Text>
              <View
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 3.5,
                  backgroundColor: colors.em,
                }}
              />
              <Text
                style={{
                  fontSize: 10,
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
            paddingHorizontal: 16,
            paddingTop: 6,
            paddingBottom: 8,
            gap: 8,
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
                entering={FadeIn.duration(220)}
                style={{
                  flexDirection: isUser ? 'row-reverse' : 'row',
                  alignItems: 'flex-start',
                  gap: 7,
                }}
              >
                {!isUser && <CoachAvatar size={32} pose="idle" />}
                <View
                  style={{
                    backgroundColor: isUser ? colors.em : colors.card,
                    borderWidth: isUser ? 0 : 1,
                    borderColor: colors.border,
                    borderTopLeftRadius: 14,
                    borderTopRightRadius: 14,
                    borderBottomLeftRadius: isUser ? 14 : 4,
                    borderBottomRightRadius: isUser ? 4 : 14,
                    paddingVertical: 9,
                    paddingHorizontal: 12,
                    maxWidth: '82%',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      color: isUser ? '#000' : colors.text,
                      fontFamily: fonts.regular,
                      lineHeight: 18,
                      fontWeight: isUser ? '600' : '500',
                      letterSpacing: -0.06,
                    }}
                  >
                    {m.text}
                  </Text>
                </View>
              </Animated.View>
            );
          })}
          {thinking && (
            <Animated.View
              entering={FadeIn.duration(180)}
              style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 7 }}
            >
              <CoachAvatar size={32} pose="thinking" />
              <View
                style={{
                  backgroundColor: colors.card,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderTopLeftRadius: 14,
                  borderTopRightRadius: 14,
                  borderBottomLeftRadius: 4,
                  borderBottomRightRadius: 14,
                  paddingVertical: 11,
                  paddingHorizontal: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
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
              paddingHorizontal: 16,
              paddingTop: 4,
              paddingBottom: 8,
            }}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 5, paddingRight: 4 }}
              keyboardShouldPersistTaps="handled"
            >
              {suggestions.map((s, i) => (
                <Animated.View key={s.l} entering={FadeIn.duration(280).delay(i * 30)}>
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
                      borderRadius: 14,
                      paddingVertical: 9,
                      paddingHorizontal: 12,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      opacity: thinking ? 0.5 : 1,
                    }}
                  >
                    <Icon name={s.icon as IconName} size={11} color={colors.mutedHi} />
                    <Text
                      style={{
                        fontSize: 12.5,
                        color: colors.text,
                        fontWeight: '600',
                        fontFamily: fonts.bold,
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

        {/* Persistent disclaimer — visible the whole session, not just at the start */}
        <Text
          style={{
            fontSize: 9.5,
            color: colors.muted,
            textAlign: 'center',
            fontFamily: fonts.regular,
            paddingHorizontal: 24,
            paddingTop: 2,
            paddingBottom: 6,
          }}
        >
          Educational only — not medical advice. Verify anything important with a licensed clinician.
        </Text>

        {/* ── Input bar ────────────────────────────────────────────── */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-end',
            gap: 7,
            paddingHorizontal: 16,
            paddingTop: 6,
            paddingBottom: kbVisible ? 10 : barClearance,
            borderTopWidth: 1,
            borderTopColor: colors.sub,
            backgroundColor: colors.bg,
          }}
        >
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Ask anything…"
            placeholderTextColor={colors.muted}
            multiline
            onSubmitEditing={() => send()}
            blurOnSubmit={false}
            style={{
              flex: 1,
              backgroundColor: colors.bg,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 14,
              paddingVertical: 10,
              paddingHorizontal: 13,
              color: colors.white,
              fontSize: 12.5,
              fontFamily: fonts.regular,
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
              borderRadius: 19,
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
    </SafeAreaView>
  );
}
