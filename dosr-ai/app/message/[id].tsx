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
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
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
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData, type ChatMessage } from '../../lib/AppDataContext';
import { haptic } from '../../lib/haptics';
import { fonts, TYPE } from '../../lib/theme';
import { DOSR_BOT, SAMPLE_CREATORS, type Creator } from '../../lib/creators';
import { Avatar } from '../../components/Avatar';
import { Icon } from '../../components/Icon';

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
  const dot = { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.mutedHi };
  return (
    <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={{ alignItems: 'flex-start' }}>
      <View
        style={{
          flexDirection: 'row',
          gap: 4,
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: 14,
          borderBottomLeftRadius: 4,
          paddingVertical: 12,
          paddingHorizontal: 14,
        }}
      >
        <Animated.View style={[dot, s1]} />
        <Animated.View style={[dot, s2]} />
        <Animated.View style={[dot, s3]} />
      </View>
    </Animated.View>
  );
}

export default function MessageThreadScreen() {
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

  // Composer keyboard handling: the big bottom reserve only exists to clear
  // the floating TabBar; collapse it while the keyboard covers that zone.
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
  }, [thread.length, pendingImage, botTyping]);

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
    setPendingImage(uri);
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
            gap: 11,
            paddingHorizontal: 16,
            paddingTop: 10,
            paddingBottom: 12,
            borderBottomWidth: 1,
            borderBottomColor: colors.sub,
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
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
          >
            <View>
              <Avatar creator={creator} size={40} radius={12} />
              {/* Presence dot — the bot is always "online". */}
              {creator.id === DOSR_BOT.id && (
                <View
                  style={{
                    position: 'absolute',
                    right: -1,
                    bottom: -1,
                    width: 11,
                    height: 11,
                    borderRadius: 5.5,
                    backgroundColor: colors.em,
                    borderWidth: 2,
                    borderColor: colors.bg,
                  }}
                />
              )}
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                numberOfLines={1}
                style={{ fontSize: 15, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.3 }}
              >
                {creator.name}
              </Text>
              <Text style={{ fontSize: 10.5, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500', marginTop: 1 }}>
                {botTyping ? 'typing…' : creator.handle}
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
          contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 }}
          keyboardShouldPersistTaps="handled"
        >
          {thread.length === 0 ? (
            <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 48 }}>
              <Avatar creator={creator} size={54} radius={14} />
              <Text style={{ fontSize: 14, color: colors.white, fontWeight: '700', fontFamily: fonts.bold, marginTop: 14, marginBottom: 4 }}>
                Start a conversation
              </Text>
              <Text
                style={{ fontSize: 11.5, color: colors.mutedHi, fontFamily: fonts.regular, lineHeight: 17, textAlign: 'center', maxWidth: 240 }}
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
                style={{ alignItems: m.fromSelf ? 'flex-end' : 'flex-start', gap: 3 }}
              >
                {m.replyTo && (
                  <View
                    style={{
                      maxWidth: '60%',
                      backgroundColor: colors.bg,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderLeftWidth: 2,
                      borderLeftColor: colors.em,
                      borderRadius: 8,
                      paddingVertical: 4,
                      paddingHorizontal: 8,
                    }}
                  >
                    <Text numberOfLines={1} style={{ fontSize: 10.5, color: colors.mutedHi, fontFamily: fonts.regular, fontStyle: 'italic' }}>
                      ↪ {m.replyTo.fromSelf ? 'You' : firstName}: {m.replyTo.body}
                    </Text>
                  </View>
                )}
                <View style={{ maxWidth: '78%' }}>
                  {reactionFor === m.id && (
                    <Animated.View
                      entering={ZoomIn.duration(160)}
                      exiting={FadeOut.duration(110)}
                      style={{
                        position: 'absolute',
                        bottom: '100%',
                        marginBottom: 4,
                        [m.fromSelf ? 'right' : 'left']: 0,
                        flexDirection: 'row',
                        gap: 3,
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 18,
                        paddingVertical: 5,
                        paddingHorizontal: 7,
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
                              width: 30,
                              height: 30,
                              borderRadius: 15,
                              backgroundColor: active ? colors.emDim : 'transparent',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ fontSize: 16 }}>{emoji}</Text>
                          </Pressable>
                        );
                      })}
                      <View style={{ width: 1, backgroundColor: colors.border, marginVertical: 4 }} />
                      <Pressable
                        onPress={() => {
                          haptic('tick');
                          setReplyTo(m);
                          setReactionFor(null);
                        }}
                        hitSlop={6}
                        style={{ width: 30, height: 30, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Icon name="reply" size={14} color={colors.mutedHi} strokeWidth={2} />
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
                      borderTopLeftRadius: 14,
                      borderTopRightRadius: 14,
                      borderBottomLeftRadius: m.fromSelf ? 14 : 4,
                      borderBottomRightRadius: m.fromSelf ? 4 : 14,
                      padding: m.image ? 4 : 9,
                      paddingHorizontal: m.image ? 4 : 12,
                    }}
                  >
                    {!!m.image && (
                      <Image
                        source={{ uri: m.image }}
                        style={{ width: 200, height: 200, borderRadius: 10, marginBottom: m.body ? 6 : 2 }}
                        contentFit="cover"
                      />
                    )}
                    {!!m.body && (
                      <Text
                        style={{
                          fontSize: 13,
                          lineHeight: 19,
                          fontFamily: fonts.regular,
                          fontWeight: '500',
                          color: m.fromSelf ? '#000' : colors.text,
                          paddingHorizontal: m.image ? 6 : 0,
                        }}
                      >
                        {m.body}
                      </Text>
                    )}
                    <Text
                      style={{
                        fontSize: 9.5,
                        marginTop: 3,
                        fontFamily: fonts.mono,
                        color: m.fromSelf ? 'rgba(0,0,0,0.5)' : colors.mutedHi,
                        textAlign: m.fromSelf ? 'right' : 'left',
                        paddingHorizontal: m.image ? 6 : 0,
                      }}
                    >
                      {fmtTime(m.ts)}
                    </Text>
                  </Pressable>
                </View>
                {m.reactions.length > 0 && (
                  <View style={{ flexDirection: 'row', gap: 3, flexWrap: 'wrap' }}>
                    {[...new Set(m.reactions)].map((emoji) => (
                      <Animated.View key={emoji} entering={ZoomIn.duration(180)} exiting={FadeOut.duration(110)}>
                        <Pressable
                          onPress={() => toggleReaction(m.id, emoji)}
                          hitSlop={6}
                          style={{
                            backgroundColor: colors.bg,
                            borderWidth: 1,
                            borderColor: colors.emLine,
                            borderRadius: 10,
                            paddingVertical: 1,
                            paddingHorizontal: 6,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 3,
                          }}
                        >
                          <Text style={{ fontSize: 11 }}>{emoji}</Text>
                          <Text style={{ fontSize: 9.5, color: colors.mutedHi, fontFamily: fonts.mono }}>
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
              backgroundColor: colors.bg,
              borderWidth: 1,
              borderColor: colors.border,
              borderLeftWidth: 3,
              borderLeftColor: colors.em,
              borderRadius: 8,
              paddingVertical: 6,
              paddingHorizontal: 9,
              marginHorizontal: 16,
              marginBottom: 6,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ ...TYPE.kicker, fontSize: 9.5, color: colors.em }}>
                Replying to {replyTo.fromSelf ? 'yourself' : firstName}
              </Text>
              <Text numberOfLines={1} style={{ fontSize: 11, color: colors.text, marginTop: 1, fontFamily: fonts.regular }}>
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
          <View style={{ marginBottom: 6, marginRight: 16, alignSelf: 'flex-end' }}>
            <Image
              source={{ uri: pendingImage }}
              style={{ width: 120, height: 120, borderRadius: 10, borderWidth: 1, borderColor: colors.border }}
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

        {/* ── Composer ───────────────────────────────────────────────── */}
        <View
          style={{
            flexDirection: 'row',
            gap: 7,
            alignItems: 'center',
            paddingTop: 10,
            paddingHorizontal: 16,
            paddingBottom: kbVisible ? 10 : 138,
            borderTopWidth: 1,
            borderTopColor: colors.sub,
            backgroundColor: colors.bg,
          }}
        >
          <Pressable
            onPress={pickImage}
            style={{
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 11,
              width: 42,
              height: 42,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="camera" size={16} color={colors.mutedHi} strokeWidth={1.8} />
          </Pressable>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={`Message ${firstName}…`}
            placeholderTextColor={colors.muted}
            style={{
              flex: 1,
              backgroundColor: colors.bg,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 11,
              paddingVertical: 11,
              paddingHorizontal: 13,
              color: colors.white,
              fontSize: 13,
              fontFamily: fonts.regular,
              fontWeight: '500',
            }}
          />
          <Pressable
            onPress={send}
            disabled={!canSend}
            style={{
              backgroundColor: canSend ? colors.em : colors.sub,
              borderRadius: 11,
              width: 42,
              height: 42,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="send" size={16} color={canSend ? '#000' : colors.muted} strokeWidth={2.2} />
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
                paddingHorizontal: 20,
                paddingTop: 14,
                paddingBottom: 36,
                alignItems: 'center',
              }}
            >
              <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 18 }} />
              <Avatar creator={creator} size={64} radius={18} />
              <Text style={{ fontSize: 18, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, marginTop: 12, letterSpacing: -0.36 }}>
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
