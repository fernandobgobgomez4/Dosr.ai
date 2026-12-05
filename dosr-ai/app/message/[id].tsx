// DM thread — a real PAGE (native push), not a slide-up sheet. One route per
// conversation: /message/<creatorId>. Hosts the chat UI plus the DOSR Bot
// reply engine (typing indicator, quote-replies, reactions) so messaging is
// fully testable without a friend backend.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Pressable } from '../../components/Pressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { goTab } from '../../lib/navigation';
import { SOCIAL_ENABLED } from '../../lib/featureFlags';
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SignedImage } from '../../components/SignedImage';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useTheme } from '../../lib/ThemeContext';
import { CARD_DEPTH } from '../../lib/depth';
import { useAppData, type ChatMessage } from '../../lib/AppDataContext';
import { uploadImage } from '../../lib/storageUploads';
import { haptic } from '../../lib/haptics';
import { fonts, TYPE, SPACE } from '../../lib/theme';
import { DOSR_BOT, SAMPLE_CREATORS, type Creator } from '../../lib/creators';
import { Avatar } from '../../components/Avatar';
import { Icon } from '../../components/Icon';

import { AppTextInput } from '../../components/Input';
const QUICK_REACTIONS = ['👍', '❤️', '😂', '🔥', '👀', '💪'];

const BOT_LINES = [
  'Test received, loud and clear. Send another?',
  'Copy that 💪 Try tapping this bubble to react to it.',
  'Yep, that came through instantly.',
  'Try sending a photo next — the picker is wired up.',
  'Replies work too — tap a message and hit the reply arrow.',
  'Still here. Thread scrolls clean, right?',
  'Roger that. Leave and come back — messages persist.',
  'Looks good from here. What else you got?',
];

// Relative-time label from a millisecond timestamp.
function fmtTime(ts?: number, fallback = 'now'): string {
  if (!ts) return fallback;
  const diff = Date.now() - ts;
  if (diff < 60000) return 'just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h`;
  return `${Math.floor(diff / 86400000)}d`;
}

// "…" typing bubble — three dots pulsing in a wave, styled like an incoming
// message bubble.
function TypingDots() {
  const { colors } = useTheme();
  const d1 = useSharedValue(0.25);
  const d2 = useSharedValue(0.25);
  const d3 = useSharedValue(0.25);
  useEffect(() => {
    const wave = () =>
      withRepeat(withSequence(withTiming(1, { duration: 280 }), withTiming(0.25, { duration: 280 })), -1);
    d1.value = wave();
    d2.value = withDelay(140, wave());
    d3.value = withDelay(280, wave());
  }, [d1, d2, d3]);
  const s1 = useAnimatedStyle(() => ({ opacity: d1.value }));
  const s2 = useAnimatedStyle(() => ({ opacity: d2.value }));
  const s3 = useAnimatedStyle(() => ({ opacity: d3.value }));
  const dot = { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.mutedHi };
  return (
    <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={{ alignItems: 'flex-start' }}>
      <View
        style={{
          flexDirection: 'row',
          gap: SPACE.xs,
          backgroundColor: colors.card,
          ...CARD_DEPTH,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: 18,
          borderBottomLeftRadius: 5,
          paddingVertical: SPACE.md,
          paddingHorizontal: SPACE.lg,
        }}
      >
        <Animated.View style={[dot, s1]} />
        <Animated.View style={[dot, s2]} />
        <Animated.View style={[dot, s3]} />
      </View>
    </Animated.View>
  );
}

// Social off: a deep link here goes back to the tabs already mounted (a <Redirect> replaced this
// route with a second tab navigator, sweep 11-29 #3).
function SocialOffToHome() {
  useEffect(() => goTab('/'), []);
  return null;
}

export default function MessageThreadScreen() {
  return SOCIAL_ENABLED ? <MessageThread /> : <SocialOffToHome />;
}

function MessageThread() {
  const { colors } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { socialThreads: threads, setSocialThreads: setThreads } = useAppData();

  const creator: Creator | null = useMemo(
    () => [DOSR_BOT, ...SAMPLE_CREATORS].find((c) => c.id === id) ?? null,
    [id],
  );

  const thread = (creator && threads[creator.id]) || [];
  const firstName = creator?.name.split(' ')[0] ?? '';

  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [reactionFor, setReactionFor] = useState<string | null>(null);
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [botTyping, setBotTyping] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const botLineIdx = useRef(0);
  const botTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => botTimers.current.forEach(clearTimeout), []);

  // Composer clearance: only its own breathing room. The TabBar is a FLOW
  // element — a sibling below <RootStack/> in app/_layout.tsx whose outer View
  // is TAB_BAR_VISUAL_HEIGHT + insets.bottom tall — so this screen is already
  // laid out above it. Re-reserving that height here paid for the bar twice
  // and left ~104px of dead space under the composer.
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

  // First open of the bot thread seeds its greeting.
  useEffect(() => {
    if (creator?.id === DOSR_BOT.id && (threads[DOSR_BOT.id] || []).length === 0) {
      setThreads((prev) => ({
        ...prev,
        [DOSR_BOT.id]: [
          {
            id: 'm_bot_hello',
            ts: Date.now(),
            fromSelf: false,
            reactions: [],
            body: "Hey! I'm the DOSR test bot 🤖 Send me anything — text, photos, replies, reactions — and I'll answer in a couple seconds so you can feel out the chat.",
          },
        ],
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [creator?.id]);

  useEffect(() => {
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(t);
  }, [thread.length, pendingImage, botTyping, kbVisible]);

  const addMessage = (msg: { body?: string; image?: string; replyTo?: ChatMessage['replyTo'] }) => {
    if (!creator) return;
    setThreads((prev) => ({
      ...prev,
      [creator.id]: [
        ...(prev[creator.id] || []),
        {
          id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          ts: Date.now(),
          fromSelf: true,
          reactions: [],
          ...msg,
        },
      ],
    }));
  };

  const toggleReaction = (msgId: string, emoji: string) => {
    if (!creator) return;
    haptic('tick');
    setThreads((prev) => ({
      ...prev,
      [creator.id]: (prev[creator.id] || []).map((m) =>
        m.id !== msgId
          ? m
          : {
              ...m,
              reactions: m.reactions.includes(emoji)
                ? m.reactions.filter((r) => r !== emoji)
                : [...m.reactions, emoji],
            },
      ),
    }));
  };

  const scheduleBotReply = (sent: { body?: string; image?: string }) => {
    const tType = setTimeout(() => setBotTyping(true), 600);
    const wait = 1500 + Math.random() * 1400;
    const tReply = setTimeout(() => {
      setBotTyping(false);
      haptic('soft');
      setThreads((prev) => {
        const cur = prev[DOSR_BOT.id] || [];
        const lastSelf = [...cur].reverse().find((m) => m.fromSelf);
        const idx = botLineIdx.current++;
        const body =
          sent.image && !sent.body
            ? 'Nice photo 📸 — image sending works.'
            : BOT_LINES[idx % BOT_LINES.length];
        const reply: ChatMessage = {
          id: `m_bot_${Date.now()}`,
          ts: Date.now(),
          fromSelf: false,
          reactions: [],
          body,
          // Every third reply quotes your message so the reply UI gets used.
          replyTo:
            idx % 3 === 2 && lastSelf?.body
              ? { id: lastSelf.id, body: lastSelf.body, fromSelf: true }
              : undefined,
        };
        // ~1 in 3: the bot also drops a reaction on your message.
        const withReact =
          lastSelf && Math.random() < 0.35 && !lastSelf.reactions.includes('🔥')
            ? cur.map((m) => (m.id === lastSelf.id ? { ...m, reactions: [...m.reactions, '🔥'] } : m))
            : cur;
        return { ...prev, [DOSR_BOT.id]: [...withReact, reply] };
      });
    }, 600 + wait);
    botTimers.current.push(tType, tReply);
  };

  const send = () => {
    if (!draft.trim() && !pendingImage) return;
    haptic('light');
    const msg = {
      body: draft.trim() || undefined,
      image: pendingImage || undefined,
      replyTo: replyTo
        ? { id: replyTo.id, body: replyTo.body || (replyTo.image ? '[image]' : ''), fromSelf: replyTo.fromSelf }
        : undefined,
    };
    addMessage(msg);
    if (creator?.id === DOSR_BOT.id) scheduleBotReply(msg);
    setDraft('');
    setPendingImage(null);
    setReplyTo(null);
  };

  const pickImage = async () => {
    haptic('tick');
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    // Copy into the document directory so the URI survives — threads persist.
    let uri = asset.uri;
    try {
      const ext = (asset.uri.split('.').pop() || 'jpg').split('?')[0];
      const dest = `${FileSystem.documentDirectory}dm_${Date.now()}.${ext}`;
      await FileSystem.copyAsync({ from: asset.uri, to: dest });
      uri = dest;
    } catch {
      // Copy failed — fall back to the picker URI.
    }
    // Upload to private Storage; store the returned path. Fall back to the local
    // URI on failure so it retries on the next sync (upload-once handles re-runs).
    const uploaded = await uploadImage(uri, 'dm');
    setPendingImage(uploaded ?? uri);
  };

  const canSend = !!draft.trim() || !!pendingImage;

  if (!creator) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: colors.mutedHi, fontFamily: fonts.regular }}>Conversation not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* ── Header bar ─────────────────────────────────────────────── */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingHorizontal: 16,
            paddingTop: SPACE.md,
            paddingBottom: SPACE.md,
            borderBottomWidth: 1,
            borderBottomColor: colors.sub,
            backgroundColor: colors.bg,
          }}
        >
          <Pressable
            onPress={() => router.back()}
            hitSlop={6}
            accessibilityLabel="Back"
            style={{
              backgroundColor: colors.sub,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 10,
              width: 36,
              height: 36,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="chevL" size={15} color={colors.muted} strokeWidth={2.2} />
          </Pressable>
          <Pressable
            onPress={() => {
              haptic('tick');
              setShowProfile(true);
            }}
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACE.md }}
          >
            <View>
              <Avatar creator={creator} size={42} radius={13} />
              {/* Presence dot — the bot is always "online". */}
              {creator.id === DOSR_BOT.id && (
                <View
                  style={{
                    position: 'absolute',
                    right: -1,
                    bottom: -1,
                    width: 12,
                    height: 12,
                    borderRadius: 6,
                    backgroundColor: colors.em,
                    borderWidth: 2.5,
                    borderColor: colors.bg,
                  }}
                />
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                numberOfLines={1}
                style={{
                  fontSize: 16,
                  fontWeight: '800',
                  color: colors.white,
                  fontFamily: fonts.extrabold,
                  letterSpacing: -0.35,
                }}
              >
                {creator.name}
              </Text>
              <Text
                style={{
                  fontSize: 11,
                  color: botTyping ? colors.em : colors.mutedHi,
                  fontFamily: fonts.semibold,
                  fontWeight: '600',
                  marginTop: 2,
                }}
              >
                {botTyping ? 'typing…' : creator.id === DOSR_BOT.id ? 'Online' : creator.handle}
              </Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => {
              haptic('tick');
              setShowProfile(true);
            }}
            accessibilityLabel="View profile"
            hitSlop={6}
            style={{
              backgroundColor: colors.sub,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 10,
              width: 36,
              height: 36,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="user" size={14} color={colors.muted} />
          </Pressable>
        </View>

        {/* ── Messages ───────────────────────────────────────────────── */}
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={{ gap: 12, paddingHorizontal: SPACE.lg, paddingTop: 16, paddingBottom: 12 }}
          keyboardShouldPersistTaps="handled"
        >
          {thread.length === 0 ? (
            <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 48 /* own geometry: above the scale */ }}>
              <Avatar creator={creator} size={56} radius={16} />
              <Text
                style={{
                  fontSize: 15,
                  color: colors.white,
                  fontWeight: '800',
                  fontFamily: fonts.extrabold,
                  letterSpacing: -0.3,
                  marginTop: SPACE.lg,
                  marginBottom: 4,
                }}
              >
                Start a conversation
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  color: colors.mutedHi,
                  fontFamily: fonts.regular,
                  lineHeight: 18,
                  textAlign: 'center',
                  maxWidth: 240,
                }}
              >
                Send a message to {firstName} to talk about protocols, results, or ask questions.
              </Text>
            </View>
          ) : (
            thread.map((m) => (
              <Animated.View
                key={m.id}
                entering={FadeIn.duration(180)}
                layout={LinearTransition.springify().damping(18)}
                style={{ alignItems: m.fromSelf ? 'flex-end' : 'flex-start', gap: 4 }}
              >
                {m.replyTo && (
                  <View
                    style={{
                      maxWidth: '64%',
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderLeftWidth: 2,
                      borderLeftColor: colors.em,
                      borderRadius: 9,
                      paddingVertical: SPACE.xs,
                      paddingHorizontal: SPACE.sm,
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      style={{ fontSize: 11, color: colors.mutedHi, fontFamily: fonts.regular, fontStyle: 'italic' }}
                    >
                      ↪ {m.replyTo.fromSelf ? 'You' : firstName}: {m.replyTo.body}
                    </Text>
                  </View>
                )}
                <View style={{ maxWidth: '80%' }}>
                  {reactionFor === m.id && (
                    <Animated.View
                      entering={ZoomIn.duration(160)}
                      exiting={FadeOut.duration(110)}
                      style={{
                        position: 'absolute',
                        bottom: '100%',
                        marginBottom: SPACE.xs,
                        [m.fromSelf ? 'right' : 'left']: 0,
                        flexDirection: 'row',
                        gap: SPACE.xs,
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.borderHi,
                        borderRadius: 20,
                        paddingVertical: SPACE.sm,
                        paddingHorizontal: 8,
                        zIndex: 20,
                      }}
                    >
                      {QUICK_REACTIONS.map((emoji) => {
                        const active = m.reactions.includes(emoji);
                        return (
                          <Pressable
                            key={emoji}
                            onPress={() => {
                              toggleReaction(m.id, emoji);
                              setReactionFor(null);
                            }}
                            hitSlop={6}
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 16,
                              backgroundColor: active ? colors.emDim : 'transparent',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ fontSize: 17, fontFamily: fonts.regular }}>{emoji}</Text>
                          </Pressable>
                        );
                      })}
                      <View style={{ width: 1, backgroundColor: colors.border, marginVertical: SPACE.xs }} />
                      <Pressable
                        onPress={() => {
                          haptic('tick');
                          setReplyTo(m);
                          setReactionFor(null);
                        }}
                        hitSlop={6}
                        style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Icon name="reply" size={15} color={colors.mutedHi} strokeWidth={2} />
                      </Pressable>
                    </Animated.View>
                  )}
                  <Pressable
                    onPress={() => {
                      haptic('tick');
                      setReactionFor(reactionFor === m.id ? null : m.id);
                    }}
                    style={{
                      backgroundColor: m.fromSelf ? colors.em : colors.card,
                      borderWidth: m.fromSelf ? 0 : 1,
                      borderColor: colors.border,
                      borderTopLeftRadius: 18,
                      borderTopRightRadius: 18,
                      borderBottomLeftRadius: m.fromSelf ? 18 : 5,
                      borderBottomRightRadius: m.fromSelf ? 5 : 18,
                      paddingVertical: m.image ? 5 : 10,
                      paddingHorizontal: m.image ? 5 : 14,
                    }}
                  >
                    {!!m.image && (
                      <SignedImage
                        path={m.image}
                        style={{ width: 210, height: 210, borderRadius: 14, marginBottom: m.body ? 7 : 2 }}
                        contentFit="cover"
                      />
                    )}
                    {!!m.body && (
                      <Text
                        style={{
                          fontSize: 14.5,
                          lineHeight: 21,
                          fontFamily: fonts.medium,
                          fontWeight: '500',
                          letterSpacing: -0.1,
                          color: m.fromSelf ? '#04110b' : colors.text,
                          paddingHorizontal: m.image ? 7 : 0,
                        }}
                      >
                        {m.body}
                      </Text>
                    )}
                  </Pressable>
                  {/* Timestamp under the bubble — lighter than cramming it inside. */}
                  <Text
                    style={{
                      fontSize: 9.5,
                      marginTop: SPACE.xs,
                      fontFamily: fonts.mono,
                      fontWeight: '500',
                      color: colors.muted,
                      textAlign: m.fromSelf ? 'right' : 'left',
                    }}
                  >
                    {fmtTime(m.ts)}
                  </Text>
                </View>
                {m.reactions.length > 0 && (
                  <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap', marginTop: -1 }}>
                    {[...new Set(m.reactions)].map((emoji) => (
                      <Animated.View key={emoji} entering={ZoomIn.duration(180)} exiting={FadeOut.duration(110)}>
                        <Pressable
                          onPress={() => toggleReaction(m.id, emoji)}
                          hitSlop={6}
                          style={{
                            backgroundColor: colors.card,
                            ...CARD_DEPTH,
                            borderWidth: 1,
                            borderColor: colors.emLine,
                            borderRadius: 11,
                            paddingVertical: 2,
                            paddingHorizontal: SPACE.sm,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <Text style={{ fontSize: 12, fontFamily: fonts.regular }}>{emoji}</Text>
                          <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                            {m.reactions.filter((r) => r === emoji).length}
                          </Text>
                        </Pressable>
                      </Animated.View>
                    ))}
                  </View>
                )}
              </Animated.View>
            ))
          )}
          {botTyping && <TypingDots />}
        </ScrollView>

        {/* ── Reply preview ──────────────────────────────────────────── */}
        {replyTo && (
          <Animated.View
            entering={FadeIn.duration(140)}
            exiting={FadeOut.duration(100)}
            style={{
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              borderLeftWidth: 3,
              borderLeftColor: colors.em,
              borderRadius: 10,
              paddingVertical: SPACE.sm,
              paddingHorizontal: SPACE.md,
              marginHorizontal: 16,
              marginBottom: SPACE.sm,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ ...TYPE.kicker, fontSize: 9.5, color: colors.em }}>
                Replying to {replyTo.fromSelf ? 'yourself' : firstName}
              </Text>
              <Text
                numberOfLines={1}
                style={{ fontSize: 11.5, color: colors.text, marginTop: 1, fontFamily: fonts.regular }}
              >
                {replyTo.body || (replyTo.image ? '[image]' : '')}
              </Text>
            </View>
            <Pressable onPress={() => setReplyTo(null)} hitSlop={12}>
              <Icon name="x" size={12} color={colors.muted} />
            </Pressable>
          </Animated.View>
        )}

        {/* ── Pending image ──────────────────────────────────────────── */}
        {pendingImage && (
          <View style={{ marginBottom: SPACE.sm, marginRight: 16, alignSelf: 'flex-end' }}>
            <SignedImage
              path={pendingImage}
              style={{ width: 120, height: 120, borderRadius: 12, borderWidth: 1, borderColor: colors.border }}
              contentFit="cover"
            />
            <Pressable
              onPress={() => setPendingImage(null)}
              hitSlop={8}
              style={{
                position: 'absolute',
                top: 4,
                right: 4,
                backgroundColor: 'rgba(0,0,0,0.7)',
                width: 22,
                height: 22,
                borderRadius: 11,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="x" size={11} color="#fff" />
            </Pressable>
          </View>
        )}

        {/* ── Composer — pill input, sits flush on keyboard or just above
            the TabBar (exact clearance, no dead void). ─────────────────── */}
        <View
          style={{
            flexDirection: 'row',
            gap: 8,
            alignItems: 'center',
            paddingTop: SPACE.md,
            paddingHorizontal: 16,
            paddingBottom: kbVisible ? 10 : 12,
            borderTopWidth: 1,
            borderTopColor: colors.sub,
            backgroundColor: colors.bg,
          }}
        >
          <Pressable
            onPress={pickImage}
            hitSlop={4}
            style={{
              backgroundColor: colors.card,
              ...CARD_DEPTH,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 22,
              width: 44,
              height: 44,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="camera" size={17} color={colors.mutedHi} strokeWidth={1.8} />
          </Pressable>
          <AppTextInput
            maxLength={2000}
            value={draft}
            onChangeText={setDraft}
            placeholder={`Message ${firstName}…`}
            placeholderTextColor={colors.muted}
            multiline
            style={{
              flex: 1,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 22,
              paddingVertical: Platform.OS === 'ios' ? 12 : 9,
              paddingHorizontal: 16,
              maxHeight: 110,
              color: colors.white,
              fontSize: 14.5,
              lineHeight: 19,
              fontFamily: fonts.medium,
              fontWeight: '500',
            }}
          />
          <Pressable
            onPress={send}
            disabled={!canSend}
            hitSlop={4}
            style={{
              backgroundColor: canSend ? colors.em : colors.sub,
              borderRadius: 22,
              width: 44,
              height: 44,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="send" size={17} color={canSend ? '#04110b' : colors.muted} strokeWidth={2.2} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      {/* ── Mini profile sheet ───────────────────────────────────────── */}
      {showProfile && (
        <Modal visible transparent animationType="slide" onRequestClose={() => setShowProfile(false)}>
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
            <Pressable style={{ flex: 1 }} onPress={() => setShowProfile(false)} />
            <View
              style={{
                backgroundColor: colors.surface,
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
                borderWidth: 1,
                borderColor: colors.border,
                paddingHorizontal: 20, // own geometry: screen gutter 20
                paddingTop: SPACE.lg,
                paddingBottom: 36, // own geometry: scroll-end clearance
                alignItems: 'center',
              }}
            >
              <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: SPACE.lg }} />
              <Avatar creator={creator} size={64} radius={18} />
              <Text
                style={{
                  fontSize: 18,
                  fontWeight: '800',
                  color: colors.white,
                  fontFamily: fonts.extrabold,
                  marginTop: 12,
                  letterSpacing: -0.36,
                }}
              >
                {creator.name}
              </Text>
              <Text style={{ fontSize: 11.5, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500', marginTop: 2 }}>
                {creator.handle}
              </Text>
              <Text
                style={{
                  fontSize: 12,
                  color: colors.text,
                  fontFamily: fonts.regular,
                  lineHeight: 18,
                  textAlign: 'center',
                  marginTop: 12,
                  maxWidth: 280,
                }}
              >
                {creator.bio}
              </Text>
            </View>
          </View>
        </Modal>
      )}
    </SafeAreaView>
  );
}
