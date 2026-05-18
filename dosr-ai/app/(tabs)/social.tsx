// Social tab — community feed, creator discovery, messages and shareable
// protocol templates. Ported from the web build's SocialScreen and its four
// sub-tabs (App.jsx.txt:6142+).
//
// TODO: all content is local seed data + on-device state. Wire posts, follows
// and messages to the backend (Supabase) once it exists.
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData } from '../../lib/AppDataContext';
import { usePersistentState } from '../../lib/storage';
import { haptic } from '../../lib/haptics';
import { Icon } from '../../components/Icon';
import { Segmented } from '../../components/ui';

type Creator = { id: string; name: string; handle: string; bio: string; followers: string };
type Post = { id: string; authorId: string; author: string; handle: string; time: string; body: string; likes: number };
type Template = { id: string; name: string; sub: string; weeks: number; items: { compound: string; dose: string; freq: string }[] };
type Msg = { id: number; fromUser: boolean; text: string };

const CREATORS: Creator[] = [
  { id: 'c1', name: 'Dr. Rena Voss', handle: 'renavoss', bio: 'Peptide researcher. Recovery & longevity protocols.', followers: '12.4k' },
  { id: 'c2', name: 'Marcus Lane', handle: 'marcuslifts', bio: 'Natural-to-enhanced. Honest cycle logs.', followers: '8.1k' },
  { id: 'c3', name: 'Priya Anand', handle: 'priyaopt', bio: 'GLP-1 + metabolic health. Data over hype.', followers: '21.7k' },
  { id: 'c4', name: 'Coach Diaz', handle: 'coachdiaz', bio: 'Strength coach. GH optimization for athletes.', followers: '5.6k' },
];

const SEED_POSTS: Post[] = [
  { id: 'p1', authorId: 'c1', author: 'Dr. Rena Voss', handle: 'renavoss', time: '2h', body: 'Six weeks on BPC-157 + TB-500 for an old shoulder injury. Range of motion is back to ~90%. Consistency beat dose every time.', likes: 142 },
  { id: 'p2', authorId: 'c3', author: 'Priya Anand', handle: 'priyaopt', time: '5h', body: 'Reminder: titrate your GLP-1 slowly. The nausea people quit over almost always comes from jumping doses too fast.', likes: 308 },
  { id: 'p3', authorId: 'c4', author: 'Coach Diaz', handle: 'coachdiaz', time: '1d', body: 'Ipamorelin + CJC-1295 stacked pre-bed. Sleep depth is the underrated win here — recovery follows.', likes: 87 },
];

const TEMPLATES: Template[] = [
  { id: 't1', name: 'Healing Stack', sub: 'Tendon, gut, soft tissue', weeks: 8, items: [
    { compound: 'BPC-157', dose: '250mcg', freq: 'Daily' },
    { compound: 'TB-500', dose: '2mg', freq: '2x weekly' },
  ] },
  { id: 't2', name: 'GH Optimization', sub: 'Pulse + release synergy', weeks: 12, items: [
    { compound: 'Ipamorelin', dose: '300mcg', freq: 'Daily' },
    { compound: 'CJC-1295 no DAC', dose: '100mcg', freq: 'Daily' },
  ] },
  { id: 't3', name: 'Cognitive', sub: 'Focus & anti-anxiety', weeks: 6, items: [
    { compound: 'Selank', dose: '300mcg', freq: 'Daily' },
    { compound: 'Semax', dose: '300mcg', freq: 'Daily' },
  ] },
  { id: 't4', name: 'Full Recovery', sub: 'Multi-tissue regeneration', weeks: 10, items: [
    { compound: 'BPC-157', dose: '250mcg', freq: 'Daily' },
    { compound: 'TB-500', dose: '2mg', freq: '2x weekly' },
    { compound: 'GHK-Cu', dose: '2mg', freq: 'Daily' },
  ] },
  { id: 't5', name: 'TRT', sub: 'Testosterone replacement base', weeks: 16, items: [
    { compound: 'Testosterone Cypionate', dose: '100mg', freq: '2x weekly' },
    { compound: 'HCG', dose: '250IU', freq: '2x weekly' },
    { compound: 'Anastrozole', dose: '0.25mg', freq: '2x weekly' },
  ] },
  { id: 't6', name: 'GH Pulse', sub: 'Pituitary GH amplification', weeks: 12, items: [
    { compound: 'Ipamorelin', dose: '300mcg', freq: 'Daily' },
    { compound: 'CJC-1295 no DAC', dose: '100mcg', freq: 'Daily' },
  ] },
  { id: 't7', name: 'Longevity', sub: 'Anti-aging & cellular health', weeks: 12, items: [
    { compound: 'Epithalon', dose: '10mg', freq: 'Daily' },
    { compound: 'NMN', dose: '500mg', freq: 'Daily' },
    { compound: 'Rapamycin', dose: '6mg', freq: 'Weekly' },
  ] },
  { id: 't8', name: 'Recomp', sub: 'Lean tissue + fat loss', weeks: 12, items: [
    { compound: 'Testosterone Enanthate', dose: '250mg', freq: 'Weekly' },
    { compound: 'Ostarine (MK-2866)', dose: '20mg', freq: 'Daily' },
  ] },
  { id: 't9', name: 'GLP-1', sub: 'Appetite & weight management', weeks: 16, items: [
    { compound: 'Semaglutide', dose: '0.25mg', freq: 'Weekly' },
  ] },
];

// ── FEED ─────────────────────────────────────────────────────────────────────
function FeedTab() {
  const { colors } = useTheme();
  const [userPosts, setUserPosts] = usePersistentState<Post[]>('userPosts', []);
  const [liked, setLiked] = usePersistentState<string[]>('likedPosts', []);
  const [composeOpen, setComposeOpen] = useState(false);
  const [draft, setDraft] = useState('');

  const feed = useMemo(() => [...userPosts, ...SEED_POSTS], [userPosts]);

  const toggleLike = (id: string) => {
    haptic('light');
    setLiked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const publish = () => {
    if (!draft.trim()) return;
    haptic('success');
    setUserPosts((prev) => [
      { id: `u${Date.now()}`, authorId: 'self', author: 'You', handle: 'you', time: 'now', body: draft.trim(), likes: 0 },
      ...prev,
    ]);
    setDraft('');
    setComposeOpen(false);
  };

  return (
    <View style={{ gap: 10 }}>
      <Pressable onPress={() => setComposeOpen(true)} style={[styles.composeBtn, { backgroundColor: colors.em }]}>
        <Icon name="plus" size={14} color="#000" strokeWidth={2.6} />
        <Text style={styles.composeText}>New post</Text>
      </Pressable>

      {feed.map((p) => {
        const isLiked = liked.includes(p.id);
        return (
          <View key={p.id} style={[styles.post, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.postHead}>
              <View style={[styles.postAvatar, { backgroundColor: colors.emDim, borderColor: colors.emLine }]}>
                <Text style={[styles.postAvatarText, { color: colors.em }]}>
                  {p.author.substring(0, 1).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.postAuthor, { color: colors.white }]}>{p.author}</Text>
                <Text style={[styles.postHandle, { color: colors.mutedHi }]}>
                  @{p.handle} · {p.time}
                </Text>
              </View>
            </View>
            <Text style={[styles.postBody, { color: colors.text }]}>{p.body}</Text>
            <Pressable onPress={() => toggleLike(p.id)} style={styles.likeRow}>
              <Icon name="heart" size={15} color={isLiked ? colors.red : colors.mutedHi} filled={isLiked} />
              <Text style={[styles.likeCount, { color: isLiked ? colors.red : colors.mutedHi }]}>
                {p.likes + (isLiked ? 1 : 0)}
              </Text>
            </Pressable>
          </View>
        );
      })}

      <Modal visible={composeOpen} transparent animationType="slide" onRequestClose={() => setComposeOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setComposeOpen(false)}>
          <Pressable
            style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={[styles.grabber, { backgroundColor: colors.border }]} />
            <Text style={[styles.sheetTitle, { color: colors.white }]}>New post</Text>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Share an update with the community…"
              placeholderTextColor={colors.muted}
              multiline
              autoFocus
              style={[styles.composeInput, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.white }]}
            />
            <Pressable
              onPress={publish}
              disabled={!draft.trim()}
              style={[styles.publishBtn, { backgroundColor: draft.trim() ? colors.em : colors.sub }]}
            >
              <Text style={[styles.publishText, { color: draft.trim() ? '#000' : colors.muted }]}>Post</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

// ── DISCOVER ─────────────────────────────────────────────────────────────────
function DiscoverTab() {
  const { colors } = useTheme();
  const [following, setFollowing] = usePersistentState<string[]>('following', []);
  const toggle = (id: string) => {
    haptic('light');
    setFollowing((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  return (
    <View style={{ gap: 10 }}>
      {CREATORS.map((c) => {
        const isFollowing = following.includes(c.id);
        return (
          <View key={c.id} style={[styles.post, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.postHead}>
              <View style={[styles.postAvatar, { backgroundColor: colors.emDim, borderColor: colors.emLine }]}>
                <Text style={[styles.postAvatarText, { color: colors.em }]}>{c.name.substring(0, 1)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.postAuthor, { color: colors.white }]}>{c.name}</Text>
                <Text style={[styles.postHandle, { color: colors.mutedHi }]}>
                  @{c.handle} · {c.followers} followers
                </Text>
              </View>
              <Pressable
                onPress={() => toggle(c.id)}
                style={[
                  styles.followBtn,
                  isFollowing
                    ? { backgroundColor: colors.sub, borderColor: colors.border }
                    : { backgroundColor: colors.emDim, borderColor: colors.emLine },
                ]}
              >
                <Text style={[styles.followText, { color: isFollowing ? colors.mutedHi : colors.em }]}>
                  {isFollowing ? 'Following' : 'Follow'}
                </Text>
              </Pressable>
            </View>
            <Text style={[styles.postBody, { color: colors.mutedHi }]}>{c.bio}</Text>
          </View>
        );
      })}
    </View>
  );
}

// ── MESSAGES ─────────────────────────────────────────────────────────────────
function MessagesTab() {
  const { colors } = useTheme();
  const [threads, setThreads] = usePersistentState<Record<string, Msg[]>>('threads', {});
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const creator = CREATORS.find((c) => c.id === openId);
  const thread = openId ? threads[openId] || [] : [];

  const send = () => {
    if (!draft.trim() || !openId) return;
    haptic('light');
    const userMsg: Msg = { id: Date.now(), fromUser: true, text: draft.trim() };
    // Canned acknowledgement — a real reply needs the backend.
    const reply: Msg = {
      id: Date.now() + 1,
      fromUser: false,
      text: "Thanks for reaching out — I'll get back to you soon.",
    };
    setThreads((prev) => ({ ...prev, [openId]: [...(prev[openId] || []), userMsg, reply] }));
    setDraft('');
  };

  return (
    <View style={{ gap: 10 }}>
      {CREATORS.map((c) => {
        const last = (threads[c.id] || []).slice(-1)[0];
        return (
          <Pressable
            key={c.id}
            onPress={() => setOpenId(c.id)}
            style={[styles.msgRow, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={[styles.postAvatar, { backgroundColor: colors.emDim, borderColor: colors.emLine }]}>
              <Text style={[styles.postAvatarText, { color: colors.em }]}>{c.name.substring(0, 1)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.postAuthor, { color: colors.white }]}>{c.name}</Text>
              <Text style={[styles.postHandle, { color: colors.mutedHi }]} numberOfLines={1}>
                {last ? last.text : 'Start a conversation'}
              </Text>
            </View>
            <Icon name="chevR" size={14} color={colors.mutedHi} />
          </Pressable>
        );
      })}

      <Modal visible={openId != null} animationType="slide" onRequestClose={() => setOpenId(null)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
          <View style={[styles.threadHead, { borderBottomColor: colors.border }]}>
            <Pressable onPress={() => setOpenId(null)} hitSlop={8}>
              <Icon name="chevL" size={20} color={colors.text} />
            </Pressable>
            <Text style={[styles.threadName, { color: colors.white }]}>{creator?.name}</Text>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
            {thread.length === 0 && (
              <Text style={[styles.threadEmpty, { color: colors.muted }]}>
                No messages yet — say hello.
              </Text>
            )}
            {thread.map((m) => (
              <View key={m.id} style={[styles.bubbleRow, { alignItems: m.fromUser ? 'flex-end' : 'flex-start' }]}>
                <View
                  style={[
                    styles.bubble,
                    m.fromUser
                      ? { backgroundColor: colors.emDim, borderColor: colors.emLine }
                      : { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.bubbleText, { color: colors.text }]}>{m.text}</Text>
                </View>
              </View>
            ))}
          </ScrollView>
          <View style={[styles.threadInputBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Message…"
              placeholderTextColor={colors.muted}
              style={[styles.threadInput, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.white }]}
              onSubmitEditing={send}
              returnKeyType="send"
            />
            <Pressable onPress={send} style={[styles.sendBtn, { backgroundColor: draft.trim() ? colors.em : colors.sub }]}>
              <Icon name="send" size={16} color={draft.trim() ? '#000' : colors.muted} />
            </Pressable>
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

// ── TEMPLATES ────────────────────────────────────────────────────────────────
function TemplatesTab() {
  const { colors } = useTheme();
  const { addProtocol } = useAppData();
  const [adopted, setAdopted] = useState<string | null>(null);

  const adopt = (t: Template) => {
    haptic('medium');
    addProtocol({ name: t.name, items: t.items, weeks: t.weeks });
    setAdopted(t.id);
    setTimeout(() => setAdopted(null), 2200);
  };

  return (
    <View style={{ gap: 10 }}>
      {TEMPLATES.map((t) => (
        <View key={t.id} style={[styles.post, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.tplName, { color: colors.white }]}>{t.name}</Text>
          <Text style={[styles.tplSub, { color: colors.mutedHi }]}>
            {t.sub} · {t.weeks} weeks
          </Text>
          <View style={{ gap: 4, marginTop: 8, marginBottom: 10 }}>
            {t.items.map((it) => (
              <Text key={it.compound} style={[styles.tplItem, { color: colors.text }]}>
                • {it.compound} — {it.dose}, {it.freq}
              </Text>
            ))}
          </View>
          <Pressable
            onPress={() => adopt(t)}
            style={[
              styles.adoptBtn,
              adopted === t.id
                ? { backgroundColor: colors.emDim, borderColor: colors.emLine }
                : { backgroundColor: colors.em, borderColor: colors.em },
            ]}
          >
            <Icon
              name={adopted === t.id ? 'check' : 'plus'}
              size={14}
              color={adopted === t.id ? colors.em : '#000'}
              strokeWidth={2.6}
            />
            <Text style={[styles.adoptText, { color: adopted === t.id ? colors.em : '#000' }]}>
              {adopted === t.id ? 'Added to your stacks' : 'Adopt this stack'}
            </Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

export default function SocialScreen() {
  const { colors } = useTheme();
  const [tab, setTab] = useState('feed');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 120 }}>
        <View>
          <Text style={[styles.kicker, { color: colors.mutedHi }]}>COMMUNITY</Text>
          <Text style={[styles.screenTitle, { color: colors.white }]}>Social</Text>
        </View>
        <Segmented
          options={[
            { key: 'feed', label: 'Feed' },
            { key: 'discover', label: 'Discover' },
            { key: 'messages', label: 'Messages' },
            { key: 'templates', label: 'Templates' },
          ]}
          value={tab}
          onChange={setTab}
        />
        {tab === 'feed' && <FeedTab />}
        {tab === 'discover' && <DiscoverTab />}
        {tab === 'messages' && <MessagesTab />}
        {tab === 'templates' && <TemplatesTab />}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  kicker: { fontSize: 11, fontWeight: '600', letterSpacing: 1.2 },
  screenTitle: { fontSize: 28, fontWeight: '800', letterSpacing: -0.8, marginTop: 3 },
  composeBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 11, paddingVertical: 11 },
  composeText: { color: '#000', fontSize: 13, fontWeight: '800' },
  post: { borderWidth: 1, borderRadius: 14, padding: 13 },
  postHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  postAvatar: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  postAvatarText: { fontSize: 14, fontWeight: '800' },
  postAuthor: { fontSize: 13.5, fontWeight: '700' },
  postHandle: { fontSize: 11, marginTop: 1 },
  postBody: { fontSize: 13, lineHeight: 20, marginTop: 9 },
  likeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  likeCount: { fontSize: 12, fontWeight: '700' },
  followBtn: { borderWidth: 1, borderRadius: 9, paddingHorizontal: 13, paddingVertical: 7 },
  followText: { fontSize: 11.5, fontWeight: '700' },
  msgRow: { flexDirection: 'row', alignItems: 'center', gap: 11, borderWidth: 1, borderRadius: 12, padding: 12 },
  tplName: { fontSize: 15, fontWeight: '800' },
  tplSub: { fontSize: 11.5, marginTop: 2 },
  tplItem: { fontSize: 12, lineHeight: 18 },
  adoptBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderRadius: 10, paddingVertical: 10 },
  adoptText: { fontSize: 12.5, fontWeight: '800' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, padding: 20, gap: 12 },
  grabber: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center' },
  sheetTitle: { fontSize: 18, fontWeight: '800' },
  composeInput: { borderWidth: 1, borderRadius: 11, padding: 12, fontSize: 14, minHeight: 110, textAlignVertical: 'top' },
  publishBtn: { borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  publishText: { fontSize: 14, fontWeight: '800' },
  threadHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderBottomWidth: 1 },
  threadName: { fontSize: 16, fontWeight: '800' },
  threadEmpty: { textAlign: 'center', fontSize: 13, paddingVertical: 30 },
  bubbleRow: { width: '100%' },
  bubble: { maxWidth: '82%', borderWidth: 1, borderRadius: 14, padding: 11 },
  bubbleText: { fontSize: 13, lineHeight: 19 },
  threadInputBar: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 12, borderTopWidth: 1 },
  threadInput: { flex: 1, borderWidth: 1, borderRadius: 11, paddingHorizontal: 13, paddingVertical: 10, fontSize: 14 },
  sendBtn: { width: 42, height: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
