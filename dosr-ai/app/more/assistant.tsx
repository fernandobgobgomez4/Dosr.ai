// Kuma, the AI coach: the full chat page. The chat itself (consent, daily limit, history, replies) is
// lib/useKumaChat.ts, shared with Home's Kuma card; this file is how the page looks.
import React, { useEffect, useRef, useState } from 'react';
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
import { useRevenueCat } from '../../lib/RevenueCatContext';
import { fonts, RADIUS, SIZE, SPACE, TEXT_SCALE_CAP } from '../../lib/theme';
import { Backdrop } from '../../components/Backdrop';
import { haptic } from '../../lib/haptics';
import { EDUCATIONAL_DISCLAIMER } from '../../lib/disclaimers';
import { useKumaChat, type KumaSendResult } from '../../lib/useKumaChat';
import { Mascot, type MascotPose } from '../../components/Mascot';
import { KumaCloset, useKumaWearing } from '../../components/KumaCloset';
import { outfitArt } from '../../lib/kumaArt';
import { stopLoop, useCalmMotion } from '../../lib/useCalmMotion';
import { Icon, type IconName } from '../../components/Icon';

import { AppTextInput } from '../../components/Input';
import { Btn } from '../../components/nutrition/kit';
import { KumaChatOff, KumaConsent } from '../../components/KumaConsent';
import { CoachReportSheet } from '../../components/CoachReportSheet';
import { useCelebrate } from '../../components/Celebration';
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
  const { from } = useLocalSearchParams<{ from?: string }>();
  const reducedMotion = useReducedMotion();
  const { width: winW, height: winH } = useWindowDimensions();
  // Opened by tapping the panda: he takes off and pulls this screen up behind him.
  // Consent, the daily limit, the history and the replies live in the hook, shared with Home's Kuma card.
  const { messages, thinking, send: ask, off, ready, turnOn, consentNeeded, acceptConsent, dismissConsent, used, limit, capped, removeMessage, suggestions } = useKumaChat();
  const { isPro, entitlementsKnown, presentPaywall } = useRevenueCat();

  const [draft, setDraft] = useState('');
  // Kuma's platform sheet, from his avatar (E35). "Ask Kuma" there just closes it: the chat is here.
  const [platform, setPlatform] = useState(false);
  // The coach reply being reported (its id), or null. Apple 1.2 / Play AI-content policy.
  const [reporting, setReporting] = useState<string | null>(null);
  const celebrate = useCelebrate();
  const [coachPose, setCoachPose] = useState<MascotPose>('happy');
  const poseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (poseTimer.current && clearTimeout(poseTimer.current)), []);
  const scrollRef = useRef<ScrollView>(null);
  // He thinks while a reply is on its way; when it lands he flexes for a beat, then settles.
  const wasThinking = useRef(thinking);
  useEffect(() => {
    const landed = wasThinking.current && !thinking;
    wasThinking.current = thinking;
    if (!thinking && !landed) return;
    if (poseTimer.current) clearTimeout(poseTimer.current);
    setCoachPose(thinking ? 'thinking' : 'proud');
    if (thinking) return;
    poseTimer.current = setTimeout(() => setCoachPose('happy'), 1800);
  }, [thinking]);

  // Keep the latest message in view. Triggers on both new messages and the
  // thinking-indicator appearing/disappearing.
  useEffect(() => {
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(t);
  }, [messages.length, thinking]);

  // What they typed stays in the box until it's really sent: not while consent is asked, not at the limit.
  const clearIfSent = async (result: Promise<KumaSendResult>) => {
    if ((await result) === 'sent') setDraft('');
  };
  const send = (textOverride?: string) => void clearIfSent(ask(textOverride ?? draft));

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
                  backgroundColor: off ? colors.mutedHi : colors.em,
                }}
              />
              <Text maxFontSizeMultiplier={TEXT_SCALE_CAP}
                style={{
                  fontSize: SIZE.xs,
                  color: off ? colors.mutedHi : colors.em,
                  fontFamily: fonts.mono,
                  fontWeight: '700',
                  letterSpacing: 0.4,
                }}
              >
                {thinking ? 'thinking…' : off ? 'off' : 'online'}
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
          {/* Off: his opening "ask me anything" goes too. */}
          {(off ? messages.filter((m) => m.id !== 'seed') : messages).map((m) => {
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
        {messages.length <= 1 && !off && ready && (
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
        {entitlementsKnown && !isPro && used > 0 && !off && (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.md, paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm }}>
            <Text maxFontSizeMultiplier={TEXT_SCALE_CAP} style={{ fontSize: SIZE.xs, fontFamily: fonts.mono, color: capped ? colors.ink : colors.mutedHi }}>
              {Math.min(used, limit)} of {limit} free today · Pro has more
            </Text>
            {capped && <Btn label="See Pro" kind="primary" size="sm" onPress={() => presentPaywall()} />}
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
          {off ? <View style={{ flex: 1 }}><KumaChatOff onTurnOn={turnOn} /></View> : !ready ? <View style={{ minHeight: 52 }} /> : <>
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
          </>}
        </View>
      </KeyboardAvoidingView>

      {/* ── Cloud-AI consent modal ─────────────────────────────────────────
          Mirrors the bloodwork scan-consent bottom sheet. Gates every cloud
          coach call: the hook never reaches it until "I Agree". */}
      {consentNeeded && (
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
              <KumaConsent onAgree={() => void clearIfSent(acceptConsent())} onDismiss={dismissConsent} />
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
            if (hide && id) removeMessage(id);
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
