// Social tab — community feed, creator discovery, messages, and shareable
// protocol templates. Rebuilt fresh from the web build's SocialScreen and its
// four sub-tabs (App.jsx.txt:6142+).
//
// Discover & Messages are intentionally empty-state only: the web ships with
// no creator/friend backend (creators = []), so those tabs never populate.
// Feed and Templates carry the real functionality.
import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useTheme } from '../../lib/ThemeContext';
import { useAppData, type ChatMessage } from '../../lib/AppDataContext';
import type { SocialPost, PostComment, Protocol } from '../../lib/AppDataContext';
import { haptic } from '../../lib/haptics';
import { fonts } from '../../lib/theme';
import { Icon, type IconName } from '../../components/Icon';
import { Mascot } from '../../components/Mascot';
import { COMMUNITY_TEMPLATES, type CommunityTemplate } from '../../lib/communityTemplates';
import { SAMPLE_CREATORS, type Creator } from '../../lib/creators';

// Relative-time label from a millisecond timestamp.
function fmtTime(ts?: number, fallback = 'now'): string {
  if (!ts) return fallback;
  const diff = Date.now() - ts;
  if (diff < 60000) return 'just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h`;
  if (diff < 30 * 86400000) return `${Math.floor(diff / 86400000)}d`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const formatNum = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`);

// ChatMessage type now lives in AppDataContext (shared + synced).

// ── Post 3-dot menu — small action sheet ─────────────────────────────────────
function PostMenuSheet({
  onCopy,
  onDelete,
  onClose,
}: {
  onCopy: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const row = (label: string, color: string, fn: () => void) => (
    <Pressable
      onPress={fn}
      style={{ paddingVertical: 13, paddingHorizontal: 6 }}
    >
      <Text style={{ fontSize: 14, fontWeight: '600', fontFamily: fonts.regular, color }}>
        {label}
      </Text>
    </Pressable>
  );
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderWidth: 1,
            borderColor: colors.border,
            paddingTop: 14,
            paddingHorizontal: 20,
            paddingBottom: 28,
          }}
        >
          <View
            style={{
              width: 40,
              height: 4,
              borderRadius: 2,
              backgroundColor: colors.border,
              alignSelf: 'center',
              marginBottom: 8,
            }}
          />
          {row('Copy text', colors.text, onCopy)}
          <View style={{ height: 1, backgroundColor: colors.sub }} />
          {row('Delete post', '#fb7185', onDelete)}
        </View>
      </View>
    </Modal>
  );
}

// ── Post card ────────────────────────────────────────────────────────────────
function PostCard({
  post,
  liked,
  onToggleLike,
  comments,
  onAddComment,
  onRemove,
  onToggleCommentLike,
  onAddReply,
  onToggleReplyLike,
}: {
  post: SocialPost;
  liked: boolean;
  onToggleLike: () => void;
  comments: PostComment[];
  onAddComment: (text: string) => void;
  onRemove: () => void;
  onToggleCommentLike: (commentId: string) => void;
  onAddReply: (commentId: string, body: string) => void;
  onToggleReplyLike: (commentId: string, replyId: string) => void;
}) {
  const { colors } = useTheme();
  const [showComments, setShowComments] = useState(false);
  const [draft, setDraft] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [toast, setToast] = useState('');

  const attachedTemplate = post.attached
    ? COMMUNITY_TEMPLATES.find((t) => t.id === post.attached)
    : null;

  const totalReplies = comments.reduce((s, c) => s + (c.replies || []).length, 0);
  const totalComments = (post.comments || 0) + comments.length + totalReplies;

  const flashToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 1600);
  };

  const submitComment = () => {
    if (!draft.trim()) return;
    onAddComment(draft.trim());
    setDraft('');
  };
  const submitReply = (commentId: string) => {
    if (!replyDraft.trim()) return;
    onAddReply(commentId, replyDraft.trim());
    setReplyDraft('');
    setReplyTo(null);
  };
  const onShare = async () => {
    try {
      await Share.share({
        message: post.body ? `${post.body}\n\n— shared from DOSR` : 'Shared from DOSR',
      });
    } catch {
      // user cancelled — no-op
    }
  };

  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 14,
        paddingVertical: 13,
        paddingHorizontal: 14,
      }}
    >
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 11,
            backgroundColor: colors.em,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontSize: 11, fontWeight: '800', color: '#000', fontFamily: fonts.bold }}>
            YOU
          </Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={{ fontSize: 13, fontWeight: '700', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.2 }}
          >
            You
          </Text>
          <Text style={{ fontSize: 10.5, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 1, fontWeight: '500' }}>
            @you · {fmtTime(post.ts, post.time)}
          </Text>
        </View>
        <Pressable onPress={() => setMenuOpen(true)} hitSlop={6} style={{ padding: 6 }}>
          <Icon name="moreH" size={16} color={colors.mutedHi} />
        </Pressable>
      </View>

      {/* Body */}
      {!!post.body && (
        <Text
          style={{
            fontSize: 14,
            color: colors.text,
            lineHeight: 21,
            fontFamily: fonts.regular,
            marginBottom: 10,
          }}
        >
          {post.body}
        </Text>
      )}

      {/* Image */}
      {!!post.image && (
        <View
          style={{
            borderRadius: 11,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: colors.border,
            marginBottom: 10,
          }}
        >
          <Image source={{ uri: post.image }} style={{ width: '100%', height: 240 }} contentFit="cover" />
        </View>
      )}

      {/* Attached protocol */}
      {attachedTemplate && (
        <View
          style={{
            backgroundColor: colors.emDim,
            borderWidth: 1,
            borderColor: colors.emLine,
            borderRadius: 10,
            paddingVertical: 9,
            paddingHorizontal: 11,
            marginBottom: 10,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 9,
          }}
        >
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              backgroundColor: colors.emDim,
              borderWidth: 1,
              borderColor: colors.emLine,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="vial" size={14} color={colors.em} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              style={{
                fontSize: 9.5,
                color: colors.em,
                fontWeight: '700',
                fontFamily: fonts.bold,
                letterSpacing: 0.76,
                textTransform: 'uppercase',
              }}
            >
              Sharing protocol
            </Text>
            <Text
              style={{ fontSize: 12.5, color: colors.white, fontWeight: '700', fontFamily: fonts.bold, marginTop: 1 }}
            >
              {attachedTemplate.name}
            </Text>
          </View>
          <Text style={{ fontSize: 10, color: colors.mutedHi, fontWeight: '600', fontFamily: fonts.mono }}>
            {attachedTemplate.items.length} items
          </Text>
        </View>
      )}

      {/* Action row */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 18,
          paddingTop: 8,
          borderTopWidth: 1,
          borderTopColor: colors.sub,
        }}
      >
        <Pressable
          onPress={onToggleLike}
          hitSlop={6}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
        >
          <Icon name="heart" size={16} color={liked ? '#fb7185' : colors.mutedHi} filled={liked} />
          <Text style={{ fontSize: 11.5, fontWeight: '600', fontFamily: fonts.mono, color: liked ? '#fb7185' : colors.mutedHi }}>
            {post.likes + (liked ? 1 : 0)}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setShowComments((v) => !v)}
          hitSlop={6}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
        >
          <Icon name="comment" size={16} color={showComments ? colors.em : colors.mutedHi} strokeWidth={1.8} />
          <Text
            style={{ fontSize: 11.5, fontWeight: '600', fontFamily: fonts.mono, color: showComments ? colors.em : colors.mutedHi }}
          >
            {totalComments}
          </Text>
        </Pressable>
        <Pressable onPress={onShare} hitSlop={6} style={{ marginLeft: 'auto' }}>
          <Icon name="share" size={15} color={colors.mutedHi} strokeWidth={1.8} />
        </Pressable>
      </View>

      {!!toast && (
        <View
          style={{
            position: 'absolute',
            bottom: 8,
            right: 10,
            backgroundColor: colors.emDim,
            borderWidth: 1,
            borderColor: colors.emLine,
            borderRadius: 7,
            paddingVertical: 4,
            paddingHorizontal: 9,
          }}
        >
          <Text style={{ fontSize: 10.5, fontWeight: '700', fontFamily: fonts.bold, color: colors.em }}>
            {toast}
          </Text>
        </View>
      )}

      {/* Comments */}
      {showComments && (
        <View style={{ marginTop: 11, paddingTop: 11, borderTopWidth: 1, borderTopColor: colors.sub }}>
          {comments.length === 0 ? (
            <Text
              style={{
                fontSize: 11.5,
                color: colors.mutedHi,
                fontFamily: fonts.regular,
                textAlign: 'center',
                paddingTop: 6,
                paddingBottom: 10,
              }}
            >
              No comments yet — be the first to reply.
            </Text>
          ) : (
            <View style={{ gap: 10, marginBottom: 10 }}>
              {comments.map((cm) => (
                <View key={cm.id} style={{ flexDirection: 'row', gap: 9 }}>
                  <View
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 9,
                      backgroundColor: colors.em,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ fontSize: 9.5, fontWeight: '800', color: '#000', fontFamily: fonts.bold }}>
                      YOU
                    </Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View
                      style={{
                        backgroundColor: colors.surface,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 10,
                        paddingVertical: 7,
                        paddingHorizontal: 10,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.white, fontFamily: fonts.bold }}>
                          You
                        </Text>
                        <Text style={{ fontSize: 9.5, color: colors.mutedHi, fontFamily: fonts.mono }}>
                          · {fmtTime(cm.ts, cm.time)}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 12.5, color: colors.text, lineHeight: 18, fontFamily: fonts.regular }}>
                        {cm.body}
                      </Text>
                    </View>
                    {/* Like + reply */}
                    <View style={{ flexDirection: 'row', gap: 13, marginTop: 4, paddingLeft: 4 }}>
                      <Pressable
                        onPress={() => onToggleCommentLike(cm.id)}
                        hitSlop={5}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
                      >
                        <Icon name="heart" size={11} color={cm.liked ? '#fb7185' : colors.mutedHi} filled={cm.liked} />
                        <Text
                          style={{ fontSize: 10.5, fontWeight: '700', fontFamily: fonts.mono, color: cm.liked ? '#fb7185' : colors.mutedHi }}
                        >
                          {cm.likes || 0}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          setReplyTo(replyTo === cm.id ? null : cm.id);
                          setReplyDraft('');
                        }}
                        hitSlop={5}
                      >
                        <Text
                          style={{ fontSize: 10.5, fontWeight: '700', fontFamily: fonts.bold, color: replyTo === cm.id ? colors.em : colors.mutedHi }}
                        >
                          Reply
                        </Text>
                      </Pressable>
                    </View>

                    {/* Replies */}
                    {(cm.replies || []).length > 0 && (
                      <View style={{ gap: 7, marginTop: 7 }}>
                        {cm.replies.map((rp) => (
                          <View key={rp.id} style={{ flexDirection: 'row', gap: 7 }}>
                            <View
                              style={{
                                width: 22,
                                height: 22,
                                borderRadius: 7,
                                backgroundColor: colors.em,
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Text style={{ fontSize: 8.5, fontWeight: '800', color: '#000', fontFamily: fonts.bold }}>
                                YOU
                              </Text>
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <View
                                style={{
                                  backgroundColor: colors.bg,
                                  borderWidth: 1,
                                  borderColor: colors.border,
                                  borderRadius: 9,
                                  paddingVertical: 6,
                                  paddingHorizontal: 9,
                                }}
                              >
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 1 }}>
                                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: colors.white, fontFamily: fonts.bold }}>
                                    You
                                  </Text>
                                  <Text style={{ fontSize: 9, color: colors.mutedHi, fontFamily: fonts.mono }}>
                                    · {fmtTime(rp.ts, rp.time)}
                                  </Text>
                                </View>
                                <Text style={{ fontSize: 11.5, color: colors.text, lineHeight: 16, fontFamily: fonts.regular }}>
                                  {rp.body}
                                </Text>
                              </View>
                              <Pressable
                                onPress={() => onToggleReplyLike(cm.id, rp.id)}
                                hitSlop={5}
                                style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2, paddingHorizontal: 4, paddingVertical: 2 }}
                              >
                                <Icon name="heart" size={10} color={rp.liked ? '#fb7185' : colors.mutedHi} filled={rp.liked} />
                                <Text
                                  style={{ fontSize: 9.5, fontWeight: '700', fontFamily: fonts.mono, color: rp.liked ? '#fb7185' : colors.mutedHi }}
                                >
                                  {rp.likes || 0}
                                </Text>
                              </Pressable>
                            </View>
                          </View>
                        ))}
                      </View>
                    )}

                    {/* Reply composer */}
                    {replyTo === cm.id && (
                      <View style={{ flexDirection: 'row', gap: 7, marginTop: 7, alignItems: 'center' }}>
                        <TextInput
                          autoFocus
                          value={replyDraft}
                          onChangeText={setReplyDraft}
                          onSubmitEditing={() => submitReply(cm.id)}
                          placeholder="Reply to this…"
                          placeholderTextColor={colors.muted}
                          style={{
                            flex: 1,
                            backgroundColor: colors.bg,
                            borderWidth: 1,
                            borderColor: colors.border,
                            borderRadius: 9,
                            paddingVertical: 7,
                            paddingHorizontal: 10,
                            color: colors.white,
                            fontSize: 11.5,
                            fontFamily: fonts.regular,
                            fontWeight: '500',
                          }}
                        />
                        <Pressable
                          onPress={() => submitReply(cm.id)}
                          disabled={!replyDraft.trim()}
                          style={{
                            backgroundColor: replyDraft.trim() ? colors.em : colors.sub,
                            borderRadius: 9,
                            width: 30,
                            height: 30,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Icon name="send" size={12} color={replyDraft.trim() ? '#000' : colors.muted} strokeWidth={2.2} />
                        </Pressable>
                      </View>
                    )}
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* Top-level comment composer */}
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={submitComment}
              placeholder="Write a comment…"
              placeholderTextColor={colors.muted}
              style={{
                flex: 1,
                backgroundColor: colors.bg,
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 10,
                paddingVertical: 9,
                paddingHorizontal: 12,
                color: colors.white,
                fontSize: 12.5,
                fontFamily: fonts.regular,
                fontWeight: '500',
              }}
            />
            <Pressable
              onPress={submitComment}
              disabled={!draft.trim()}
              style={{
                backgroundColor: draft.trim() ? colors.em : colors.sub,
                borderRadius: 10,
                width: 36,
                height: 36,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="send" size={14} color={draft.trim() ? '#000' : colors.muted} strokeWidth={2.2} />
            </Pressable>
          </View>
        </View>
      )}

      {menuOpen && (
        <PostMenuSheet
          onClose={() => setMenuOpen(false)}
          onCopy={async () => {
            setMenuOpen(false);
            if (post.body) {
              await Clipboard.setStringAsync(post.body);
              flashToast('Text copied');
            }
          }}
          onDelete={() => {
            setMenuOpen(false);
            haptic('medium');
            onRemove();
          }}
        />
      )}
    </View>
  );
}

// ── Feed tab ─────────────────────────────────────────────────────────────────
const SORTS = [
  { id: 'recent', l: 'Most recent' },
  { id: 'liked', l: 'Most liked' },
  { id: 'commented', l: 'Most commented' },
];
const WINDOWS = [
  { id: 'today', l: 'Today' },
  { id: '7d', l: 'Last 7 days' },
  { id: 'year', l: 'Last year' },
  { id: 'all', l: 'All-time' },
];

// Compact dropdown selector — replaces the old visible chip rows so the feed
// header stays tidy (one tap reveals the options in a centered sheet).
function FilterDropdown({
  options,
  value,
  onChange,
}: {
  options: { id: string; l: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.id === value) || options[0];
  return (
    <View style={{ flex: 1 }}>
      <Pressable
        onPress={() => {
          haptic('tick');
          setOpen(true);
        }}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: 9,
          paddingVertical: 9,
          paddingHorizontal: 11,
          gap: 6,
        }}
      >
        <Text
          numberOfLines={1}
          style={{ flex: 1, fontSize: 11.5, fontWeight: '700', fontFamily: fonts.bold, color: colors.text }}
        >
          {current.l}
        </Text>
        <Icon name="chevD" size={12} color={colors.mutedHi} />
      </Pressable>
      {open && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setOpen(false)}>
          <Pressable
            style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', paddingHorizontal: 44 }}
            onPress={() => setOpen(false)}
          >
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, overflow: 'hidden' }}
            >
              {options.map((o, i) => {
                const sel = o.id === value;
                return (
                  <Pressable
                    key={o.id}
                    onPress={() => {
                      haptic('tick');
                      onChange(o.id);
                      setOpen(false);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingVertical: 13,
                      paddingHorizontal: 16,
                      backgroundColor: sel ? colors.emDim : 'transparent',
                      borderTopWidth: i > 0 ? 1 : 0,
                      borderTopColor: colors.sub,
                    }}
                  >
                    <Text
                      style={{ fontSize: 13, fontWeight: sel ? '700' : '600', fontFamily: sel ? fonts.bold : fonts.regular, color: sel ? colors.em : colors.text }}
                    >
                      {o.l}
                    </Text>
                    {sel && <Icon name="check" size={14} color={colors.em} strokeWidth={2.5} />}
                  </Pressable>
                );
              })}
            </Pressable>
          </Pressable>
        </Modal>
      )}
    </View>
  );
}

function FeedTab() {
  const { colors } = useTheme();
  const {
    posts,
    postComments,
    removePost,
    addComment,
    toggleCommentLike,
    addCommentReply,
    toggleReplyLike,
  } = useAppData();

  const [sortKey, setSortKey] = useState('recent');
  const [windowKey, setWindowKey] = useState('all');
  // Likes are session-scoped — the web build does not persist them.
  const [likedPosts, setLikedPosts] = useState<Set<string>>(() => new Set());
  const toggleLike = (id: string) =>
    setLikedPosts((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const windowMs: number | null = { today: 86400000, '7d': 7 * 86400000, year: 365 * 86400000, all: null }[
    windowKey
  ] as number | null;

  const totalCommentsFor = (p: SocialPost) => {
    const own = postComments[p.id] || [];
    const replies = own.reduce((s, c) => s + (c.replies || []).length, 0);
    return (p.comments || 0) + own.length + replies;
  };
  const totalLikesFor = (p: SocialPost) => (p.likes || 0) + (likedPosts.has(p.id) ? 1 : 0);

  const filtered = posts
    .filter((p) => {
      if (windowMs == null) return true;
      return Date.now() - (p.ts || Date.now()) <= windowMs;
    })
    .sort((a, b) => {
      if (sortKey === 'liked') return totalLikesFor(b) - totalLikesFor(a);
      if (sortKey === 'commented') return totalCommentsFor(b) - totalCommentsFor(a);
      return (b.ts || 0) - (a.ts || 0);
    });

  return (
    <View style={{ gap: 10, marginTop: 10 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <FilterDropdown options={SORTS} value={sortKey} onChange={setSortKey} />
        <FilterDropdown options={WINDOWS} value={windowKey} onChange={setWindowKey} />
      </View>

      {filtered.length === 0 ? (
        <View
          style={{
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderStyle: 'dashed',
            borderRadius: 14,
            paddingTop: 24,
            paddingHorizontal: 16,
            paddingBottom: 28,
            alignItems: 'center',
          }}
        >
          <View style={{ marginBottom: 10 }}>
            <Mascot pose="empty" size={88} />
          </View>
          <Text
            style={{ fontSize: 13, color: colors.text, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: -0.13, textAlign: 'center' }}
          >
            {posts.length === 0 ? 'Nothing in the feed yet.' : 'Nothing matches those filters.'}
          </Text>
          <Text style={{ fontSize: 11.5, color: colors.mutedHi, marginTop: 3, fontFamily: fonts.regular, textAlign: 'center' }}>
            {posts.length === 0 ? "Be the first — I'll pin your post here." : 'Try expanding the time window.'}
          </Text>
        </View>
      ) : (
        filtered.map((p) => (
          <PostCard
            key={p.id}
            post={p}
            liked={likedPosts.has(p.id)}
            onToggleLike={() => toggleLike(p.id)}
            comments={postComments[p.id] || []}
            onAddComment={(text) => addComment(p.id, text)}
            onRemove={() => removePost(p.id)}
            onToggleCommentLike={(cid) => toggleCommentLike(p.id, cid)}
            onAddReply={(cid, body) => addCommentReply(p.id, cid, body)}
            onToggleReplyLike={(cid, rid) => toggleReplyLike(p.id, cid, rid)}
          />
        ))
      )}
    </View>
  );
}

// ── Templates tab ────────────────────────────────────────────────────────────
type Counts = Record<string, { likes: number; copies: number }>;

function TemplatesTab() {
  const { colors } = useTheme();
  const { protocols, addProtocol } = useAppData();

  const [adopted, setAdopted] = useState<Set<string>>(() => new Set());
  const [userPublished, setUserPublished] = useState<CommunityTemplate[]>([]);
  const [liked, setLiked] = useState<Set<string>>(() => new Set());
  const [showPublish, setShowPublish] = useState(false);
  // Seed like/copy counters once per mount (the web randomises them too).
  const [counts, setCounts] = useState<Counts>(() => {
    const init: Counts = {};
    COMMUNITY_TEMPLATES.forEach((t) => {
      init[t.id] = {
        likes: Math.floor(800 + Math.random() * 4200),
        copies: t.adopters ?? Math.floor(400 + Math.random() * 3600),
      };
    });
    return init;
  });

  const allTemplates = [...userPublished, ...COMMUNITY_TEMPLATES];
  const hasProtocols = protocols.length > 0;

  const adopt = (t: CommunityTemplate) => {
    haptic('medium');
    addProtocol({ name: t.name, items: t.items, startDate: new Date().toISOString() });
    setAdopted((s) => new Set([...s, t.id]));
    setCounts((prev) => ({ ...prev, [t.id]: { ...prev[t.id], copies: (prev[t.id]?.copies || 0) + 1 } }));
    setTimeout(
      () =>
        setAdopted((s) => {
          const n = new Set(s);
          n.delete(t.id);
          return n;
        }),
      1800,
    );
  };

  const toggleLike = (id: string) => {
    const wasLiked = liked.has(id);
    setLiked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
    setCounts((prev) => ({
      ...prev,
      [id]: { ...prev[id], likes: (prev[id]?.likes || 0) + (wasLiked ? -1 : 1) },
    }));
  };

  const publishStack = (protocol: Protocol, desc: string, cat: string) => {
    const newId = `up_${Date.now()}`;
    setUserPublished((prev) => [
      {
        id: newId,
        name: protocol.name,
        desc: desc || `Published by you · ${protocol.items.length} compound stack`,
        cat: cat || 'Custom',
        items: protocol.items as CommunityTemplate['items'],
        adopters: 0,
        likes: 0,
        mine: true,
      },
      ...prev,
    ]);
    setCounts((prev) => ({ ...prev, [newId]: { likes: 0, copies: 0 } }));
    setShowPublish(false);
  };

  return (
    <View style={{ gap: 10, marginTop: 10 }}>
      {/* Publish CTA */}
      <Pressable
        onPress={() => hasProtocols && setShowPublish(true)}
        disabled={!hasProtocols}
        style={{
          backgroundColor: hasProtocols ? colors.em : colors.card,
          borderWidth: hasProtocols ? 0 : 1,
          borderColor: colors.border,
          borderStyle: hasProtocols ? 'solid' : 'dashed',
          borderRadius: 12,
          paddingVertical: 12,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 7,
        }}
      >
        <Icon name="share" size={14} color={hasProtocols ? '#000' : colors.mutedHi} strokeWidth={2.4} />
        <Text
          style={{ fontSize: 12.5, fontWeight: '800', fontFamily: fonts.bold, color: hasProtocols ? '#000' : colors.mutedHi }}
        >
          {hasProtocols ? 'Publish your own stack' : 'Create a stack to publish'}
        </Text>
      </Pressable>

      {allTemplates.map((t) => {
        const just = adopted.has(t.id);
        const isLiked = liked.has(t.id);
        const c = counts[t.id] || { likes: 0, copies: 0 };
        return (
          <View
            key={t.id}
            style={{
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: just ? colors.em : t.mine ? colors.emLine : colors.border,
              borderRadius: 13,
              paddingVertical: 13,
              paddingHorizontal: 14,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: 10,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text
                  style={{ fontSize: 14, fontWeight: '700', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.21 }}
                >
                  {t.name}
                </Text>
                {t.mine && (
                  <View
                    style={{
                      backgroundColor: colors.emDim,
                      borderWidth: 1,
                      borderColor: colors.emLine,
                      paddingVertical: 1.5,
                      paddingHorizontal: 5,
                      borderRadius: 3,
                    }}
                  >
                    <Text
                      style={{ fontSize: 8.5, color: colors.em, fontWeight: '800', fontFamily: fonts.bold, letterSpacing: 0.68 }}
                    >
                      YOURS
                    </Text>
                  </View>
                )}
              </View>
              <Text style={{ fontSize: 11, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular, lineHeight: 16 }}>
                {t.desc}
              </Text>
              <View style={{ flexDirection: 'row', gap: 5, marginTop: 8, flexWrap: 'wrap' }}>
                <View
                  style={{
                    backgroundColor: colors.emDim,
                    borderWidth: 1,
                    borderColor: colors.emLine,
                    paddingVertical: 2,
                    paddingHorizontal: 7,
                    borderRadius: 4,
                  }}
                >
                  <Text
                    style={{ fontSize: 9.5, color: colors.em, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.57, textTransform: 'uppercase' }}
                  >
                    {t.cat}
                  </Text>
                </View>
                <View
                  style={{
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    paddingVertical: 2,
                    paddingHorizontal: 7,
                    borderRadius: 4,
                  }}
                >
                  <Text
                    style={{ fontSize: 9.5, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.57, textTransform: 'uppercase' }}
                  >
                    {t.items.length} compounds
                  </Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 12, marginTop: 9, alignItems: 'center' }}>
                <Pressable
                  onPress={() => toggleLike(t.id)}
                  hitSlop={5}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                >
                  <Icon name="heart" size={13} color={isLiked ? '#fb7185' : colors.mutedHi} filled={isLiked} />
                  <Text
                    style={{ fontSize: 11, fontWeight: '700', fontFamily: fonts.mono, color: isLiked ? '#fb7185' : colors.mutedHi }}
                  >
                    {formatNum(c.likes)}
                  </Text>
                </Pressable>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Icon name="users" size={12} color={colors.mutedHi} strokeWidth={1.9} />
                  <Text style={{ fontSize: 11, fontWeight: '700', fontFamily: fonts.mono, color: colors.mutedHi }}>
                    {formatNum(c.copies)} copied
                  </Text>
                </View>
              </View>
            </View>
            <Pressable
              onPress={() => !just && adopt(t)}
              disabled={just}
              style={{
                backgroundColor: just ? colors.emDim : colors.em,
                borderWidth: just ? 1 : 0,
                borderColor: colors.emLine,
                borderRadius: 9,
                paddingVertical: 7,
                paddingHorizontal: 11,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
              }}
            >
              {just ? (
                <>
                  <Icon name="check" size={11} color={colors.em} strokeWidth={3} />
                  <Text style={{ fontSize: 11, fontWeight: '800', fontFamily: fonts.bold, color: colors.em }}>
                    Added
                  </Text>
                </>
              ) : (
                <>
                  <Text style={{ fontSize: 11, fontWeight: '800', fontFamily: fonts.bold, color: '#000' }}>Copy</Text>
                  <Icon name="arrowR" size={11} color="#000" strokeWidth={2.5} />
                </>
              )}
            </Pressable>
          </View>
        );
      })}

      {showPublish && (
        <PublishStackModal
          protocols={protocols}
          onClose={() => setShowPublish(false)}
          onPublish={publishStack}
        />
      )}
    </View>
  );
}

// ── Publish stack bottom sheet ───────────────────────────────────────────────
const PUBLISH_CATS = ['Cutting', 'Bulking', 'Recomp', 'Recovery', 'Anti-aging', 'Custom'];

function PublishStackModal({
  protocols,
  onClose,
  onPublish,
}: {
  protocols: Protocol[];
  onClose: () => void;
  onPublish: (p: Protocol, desc: string, cat: string) => void;
}) {
  const { colors } = useTheme();
  const [picked, setPicked] = useState<Protocol | null>(protocols.length === 1 ? protocols[0] : null);
  const [desc, setDesc] = useState('');
  const [cat, setCat] = useState('Cutting');

  const label = {
    fontSize: 10,
    color: colors.mutedHi,
    fontWeight: '700' as const,
    fontFamily: fonts.bold,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
    marginBottom: 7,
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '90%',
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: 22, paddingHorizontal: 20, paddingBottom: 28 }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: 16 }}
              />
              <View
                style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ fontSize: 19, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.475 }}
                  >
                    Publish stack
                  </Text>
                  <Text style={{ fontSize: 11.5, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}>
                    Share this stack with the community
                  </Text>
                </View>
                <Pressable
                  onPress={onClose}
                  style={{
                    backgroundColor: colors.sub,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 9,
                    width: 30,
                    height: 30,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="x" size={13} color={colors.muted} />
                </Pressable>
              </View>

              <Text style={label}>Pick a stack</Text>
              <View style={{ gap: 6, marginBottom: 14 }}>
                {protocols.length === 0 && (
                  <Text style={{ fontSize: 11, color: colors.mutedHi, paddingVertical: 12, textAlign: 'center', fontFamily: fonts.regular }}>
                    You don&apos;t have any stacks to publish yet.
                  </Text>
                )}
                {protocols.map((p) => {
                  const sel = picked?.id === p.id;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => setPicked(p)}
                      style={{
                        backgroundColor: sel ? colors.emDim : colors.card,
                        borderWidth: 1,
                        borderColor: sel ? colors.emLine : colors.border,
                        borderRadius: 10,
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <View>
                        <Text
                          style={{ fontSize: 12.5, color: sel ? colors.em : colors.white, fontWeight: '700', fontFamily: fonts.bold }}
                        >
                          {p.name}
                        </Text>
                        <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 1, fontWeight: '500' }}>
                          {p.items.length} compounds
                        </Text>
                      </View>
                      {sel && <Icon name="check" size={14} color={colors.em} strokeWidth={2.5} />}
                    </Pressable>
                  );
                })}
              </View>

              <Text style={label}>Category</Text>
              <View style={{ flexDirection: 'row', gap: 5, flexWrap: 'wrap', marginBottom: 14 }}>
                {PUBLISH_CATS.map((c) => {
                  const sel = cat === c;
                  return (
                    <Pressable
                      key={c}
                      onPress={() => setCat(c)}
                      style={{
                        backgroundColor: sel ? colors.emDim : colors.card,
                        borderWidth: 1,
                        borderColor: sel ? colors.emLine : colors.border,
                        borderRadius: 8,
                        paddingVertical: 6,
                        paddingHorizontal: 11,
                      }}
                    >
                      <Text
                        style={{ fontSize: 10.5, fontWeight: '700', fontFamily: fonts.bold, color: sel ? colors.em : colors.mutedHi, letterSpacing: 0.42, textTransform: 'uppercase' }}
                      >
                        {c}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={label}>Description (optional)</Text>
              <TextInput
                value={desc}
                onChangeText={setDesc}
                placeholder="Tell people what this stack is for and how it worked for you…"
                placeholderTextColor={colors.muted}
                multiline
                style={{
                  backgroundColor: colors.bg,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 10,
                  paddingVertical: 10,
                  paddingHorizontal: 12,
                  color: colors.white,
                  fontSize: 13,
                  fontFamily: fonts.regular,
                  minHeight: 72,
                  textAlignVertical: 'top',
                  marginBottom: 16,
                }}
              />

              <Pressable
                onPress={() => picked && onPublish(picked, desc, cat)}
                disabled={!picked}
                style={{
                  backgroundColor: picked ? colors.em : colors.card,
                  borderWidth: picked ? 0 : 1,
                  borderColor: colors.border,
                  paddingVertical: 13,
                  borderRadius: 11,
                  alignItems: 'center',
                }}
              >
                <Text
                  style={{ fontSize: 13, fontWeight: '800', fontFamily: fonts.bold, color: picked ? '#000' : colors.mutedHi, letterSpacing: -0.13 }}
                >
                  {picked ? 'Publish to community' : 'Pick a stack first'}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Post composer bottom sheet ───────────────────────────────────────────────
function PostComposer({
  onClose,
  onSave,
  prefillImage = null,
  prefillBody = '',
}: {
  onClose: () => void;
  onSave: (body: string, attached: string | null, image: string | null) => void;
  prefillImage?: string | null;
  prefillBody?: string;
}) {
  const { colors } = useTheme();
  const [body, setBody] = useState(prefillBody);
  const [attached, setAttached] = useState<string | null>(null);
  const [image, setImage] = useState<string | null>(prefillImage);
  const [pickerOpen, setPickerOpen] = useState(false);

  // An empty body is OK as long as there's an image — "progress pic" shares
  // are common and explicitly supported by the web build.
  const valid = body.trim().length > 0 || !!image;
  const attachedTemplate = attached ? COMMUNITY_TEMPLATES.find((t) => t.id === attached) : null;

  const pickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    // Copy into documentDirectory so the URI survives — posts persist
    // across app restarts the same way DM images do.
    let uri = asset.uri;
    try {
      const ext = (asset.uri.split('.').pop() || 'jpg').split('?')[0];
      const dest = `${FileSystem.documentDirectory}post_${Date.now()}.${ext}`;
      await FileSystem.copyAsync({ from: asset.uri, to: dest });
      uri = dest;
    } catch {
      // Copy failed — fall back to the picker URI.
    }
    setImage(uri);
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '85%',
            }}
          >
            <ScrollView
              contentContainerStyle={{ paddingTop: 22, paddingHorizontal: 20, paddingBottom: 28 }}
              keyboardShouldPersistTaps="handled"
            >
              <View
                style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: 16 }}
              />

              {pickerOpen ? (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 14 }}>
                    <Pressable onPress={() => setPickerOpen(false)} hitSlop={6} style={{ padding: 4 }}>
                      <Icon name="chevL" size={16} color={colors.mutedHi} />
                    </Pressable>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: colors.white, fontFamily: fonts.bold }}>
                      Attach a protocol
                    </Text>
                  </View>
                  <View style={{ gap: 6 }}>
                    {COMMUNITY_TEMPLATES.map((t) => (
                      <Pressable
                        key={t.id}
                        onPress={() => {
                          setAttached(t.id);
                          setPickerOpen(false);
                        }}
                        style={{
                          backgroundColor: colors.card,
                          borderWidth: 1,
                          borderColor: colors.border,
                          borderRadius: 10,
                          paddingVertical: 10,
                          paddingHorizontal: 12,
                        }}
                      >
                        <Text
                          style={{ fontSize: 12.5, color: colors.white, fontWeight: '700', fontFamily: fonts.bold }}
                        >
                          {t.name}
                        </Text>
                        <Text style={{ fontSize: 10.5, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}>
                          {t.cat} · {t.items.length} compounds
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              ) : (
                <>
                  <View
                    style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{ fontSize: 19, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.475 }}
                      >
                        New Post
                      </Text>
                      <Text style={{ fontSize: 11.5, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}>
                        Share with the community
                      </Text>
                    </View>
                    <Pressable
                      onPress={onClose}
                      style={{
                        backgroundColor: colors.sub,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderRadius: 9,
                        width: 30,
                        height: 30,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon name="x" size={13} color={colors.muted} />
                    </Pressable>
                  </View>

                  <TextInput
                    value={body}
                    onChangeText={setBody}
                    placeholder="What are you thinking about? Share an update, ask a question, request feedback…"
                    placeholderTextColor={colors.muted}
                    multiline
                    autoFocus
                    style={{
                      backgroundColor: colors.bg,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 11,
                      paddingVertical: 12,
                      paddingHorizontal: 13,
                      color: colors.white,
                      fontSize: 13.5,
                      fontFamily: fonts.regular,
                      fontWeight: '500',
                      lineHeight: 20,
                      minHeight: image ? 80 : 120,
                      textAlignVertical: 'top',
                    }}
                  />

                  {/* Image preview — full-width with overlaid remove button */}
                  {image && (
                    <View
                      style={{
                        position: 'relative',
                        marginTop: 10,
                        borderRadius: 11,
                        overflow: 'hidden',
                        borderWidth: 1,
                        borderColor: colors.border,
                      }}
                    >
                      <Image
                        source={{ uri: image }}
                        style={{ width: '100%', height: 220 }}
                        contentFit="cover"
                      />
                      <Pressable
                        onPress={() => setImage(null)}
                        style={{
                          position: 'absolute',
                          top: 8,
                          right: 8,
                          backgroundColor: 'rgba(0,0,0,0.65)',
                          width: 28,
                          height: 28,
                          borderRadius: 14,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Icon name="x" size={14} color="#fff" />
                      </Pressable>
                    </View>
                  )}

                  {/* Attach photo — only show the CTA if there isn't already one */}
                  {!image && (
                    <Pressable
                      onPress={pickImage}
                      style={{
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderStyle: 'dashed',
                        borderRadius: 10,
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                        marginTop: 10,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <Icon name="camera" size={14} color={colors.mutedHi} strokeWidth={2} />
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: '600',
                          fontFamily: fonts.bold,
                          color: colors.mutedHi,
                        }}
                      >
                        Attach a photo (optional)
                      </Text>
                    </Pressable>
                  )}

                  {attachedTemplate ? (
                    <View
                      style={{
                        backgroundColor: colors.emDim,
                        borderWidth: 1,
                        borderColor: colors.emLine,
                        borderRadius: 10,
                        paddingVertical: 9,
                        paddingHorizontal: 11,
                        marginTop: 10,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 9,
                      }}
                    >
                      <View
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 7,
                          backgroundColor: colors.emDim,
                          borderWidth: 1,
                          borderColor: colors.emLine,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Icon name="vial" size={13} color={colors.em} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text
                          style={{ fontSize: 9, color: colors.em, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.72, textTransform: 'uppercase' }}
                        >
                          Attached
                        </Text>
                        <Text
                          style={{ fontSize: 12, color: colors.white, fontWeight: '700', fontFamily: fonts.bold, marginTop: 1 }}
                        >
                          {attachedTemplate.name}
                        </Text>
                      </View>
                      <Pressable onPress={() => setAttached(null)} hitSlop={6} style={{ padding: 4 }}>
                        <Icon name="x" size={12} color={colors.muted} />
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable
                      onPress={() => setPickerOpen(true)}
                      style={{
                        backgroundColor: colors.card,
                        borderWidth: 1,
                        borderColor: colors.border,
                        borderStyle: 'dashed',
                        borderRadius: 10,
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                        marginTop: 10,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <Icon name="plus" size={13} color={colors.mutedHi} strokeWidth={2} />
                      <Text style={{ fontSize: 11.5, fontWeight: '600', fontFamily: fonts.bold, color: colors.mutedHi }}>
                        Attach a protocol (optional)
                      </Text>
                    </Pressable>
                  )}

                  <Pressable
                    onPress={() => {
                      if (!valid) return;
                      haptic('success');
                      onSave(body.trim(), attached, image);
                    }}
                    disabled={!valid}
                    style={{
                      marginTop: 14,
                      backgroundColor: valid ? colors.em : colors.sub,
                      paddingVertical: 13,
                      borderRadius: 11,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 7,
                    }}
                  >
                    <Icon name="send" size={13} color={valid ? '#000' : colors.muted} strokeWidth={2.2} />
                    <Text
                      style={{ fontSize: 13, fontWeight: '800', fontFamily: fonts.bold, color: valid ? '#000' : colors.muted, letterSpacing: -0.13 }}
                    >
                      Post
                    </Text>
                  </Pressable>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Creator avatar ───────────────────────────────────────────────────────────
function Avatar({ creator, size, radius }: { creator: Creator; size: number; radius: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: creator.color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: size * 0.3, fontWeight: '800', color: '#000', fontFamily: fonts.bold }}>
        {creator.initials}
      </Text>
    </View>
  );
}

// ── Discover tab — creator directory ─────────────────────────────────────────
function DiscoverTab({
  friends,
  onToggleFriend,
  onOpenCreator,
  onOpenThread,
}: {
  friends: Set<string>;
  onToggleFriend: (id: string) => void;
  onOpenCreator: (id: string) => void;
  onOpenThread: (id: string) => void;
}) {
  const { colors } = useTheme();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');

  const ql = q.toLowerCase().trim();
  const matches = SAMPLE_CREATORS.filter((c) => {
    if (!ql) return true;
    return (
      c.name.toLowerCase().includes(ql) ||
      c.handle.toLowerCase().includes(ql) ||
      c.bio.toLowerCase().includes(ql)
    );
  });
  const list = filter === 'all' ? matches : matches.filter((c) => friends.has(c.id));
  const FILTERS = [
    { id: 'all', l: 'All people' },
    { id: 'friends', l: `Friends (${friends.size})` },
    { id: 'following', l: 'Following' },
  ];

  return (
    <View style={{ gap: 11, marginTop: 10 }}>
      {/* Search */}
      <View style={{ justifyContent: 'center' }}>
        <View style={{ position: 'absolute', left: 13, zIndex: 1 }}>
          <Icon name="search" size={15} color={colors.mutedHi} />
        </View>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search by name, handle, or bio…"
          placeholderTextColor={colors.muted}
          style={{
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 11,
            paddingVertical: 11,
            paddingLeft: 38,
            paddingRight: 36,
            color: colors.white,
            fontSize: 13,
            fontFamily: fonts.regular,
            fontWeight: '500',
          }}
        />
        {!!q && (
          <Pressable
            onPress={() => setQ('')}
            style={{
              position: 'absolute',
              right: 10,
              backgroundColor: colors.sub,
              borderRadius: 6,
              width: 22,
              height: 22,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="x" size={11} color={colors.mutedHi} />
          </Pressable>
        )}
      </View>

      {/* Filter chips */}
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <Pressable
              key={f.id}
              onPress={() => setFilter(f.id)}
              style={{
                backgroundColor: active ? colors.emDim : colors.card,
                borderWidth: 1,
                borderColor: active ? colors.emLine : colors.border,
                borderRadius: 8,
                paddingVertical: 6,
                paddingHorizontal: 11,
              }}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', fontFamily: fonts.bold, color: active ? colors.em : colors.mutedHi }}>
                {f.l}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {!!ql && (
        <Text style={{ fontSize: 11, color: colors.mutedHi, fontFamily: fonts.regular, fontWeight: '600' }}>
          {list.length} result{list.length === 1 ? '' : 's'} for &quot;{q}&quot;
        </Text>
      )}

      {list.length === 0 ? (
        <View
          style={{
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderStyle: 'dashed',
            borderRadius: 14,
            paddingVertical: 32,
            paddingHorizontal: 16,
            alignItems: 'center',
          }}
        >
          <Icon name="search" size={28} color={colors.muted} />
          <Text style={{ fontSize: 13, color: colors.text, fontWeight: '600', fontFamily: fonts.regular, marginTop: 8 }}>
            Nobody matched that search.
          </Text>
          <Text style={{ fontSize: 11.5, color: colors.mutedHi, marginTop: 3, fontFamily: fonts.regular, textAlign: 'center' }}>
            Try a different term — I&apos;ll keep looking.
          </Text>
        </View>
      ) : (
        list.map((c) => {
          const isFriend = friends.has(c.id);
          return (
            <View
              key={c.id}
              style={{
                backgroundColor: colors.card,
                borderWidth: 1,
                borderColor: isFriend ? colors.emLine : colors.border,
                borderRadius: 14,
                paddingVertical: 13,
                paddingHorizontal: 14,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <Pressable
                onPress={() => onOpenCreator(c.id)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}
              >
                <Avatar creator={c} size={46} radius={13} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Text
                      style={{ fontSize: 13.5, fontWeight: '700', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.2 }}
                    >
                      {c.name}
                    </Text>
                    {isFriend && (
                      <View
                        style={{
                          backgroundColor: colors.emDim,
                          borderWidth: 1,
                          borderColor: colors.emLine,
                          paddingVertical: 1.5,
                          paddingHorizontal: 5,
                          borderRadius: 4,
                        }}
                      >
                        <Text style={{ fontSize: 8.5, color: colors.em, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.42 }}>
                          FRIEND
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text style={{ fontSize: 10.5, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 1, fontWeight: '500' }}>
                    {c.handle}
                  </Text>
                  <Text
                    numberOfLines={2}
                    style={{ fontSize: 11, color: colors.text, marginTop: 5, fontFamily: fonts.regular, lineHeight: 15.4 }}
                  >
                    {c.bio}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                    <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                      {(c.followers / 1000).toFixed(1)}k followers
                    </Text>
                    <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '600' }}>
                      {c.protocols} protocols
                    </Text>
                  </View>
                </View>
              </Pressable>
              <View style={{ gap: 5 }}>
                <Pressable
                  onPress={() => onToggleFriend(c.id)}
                  style={{
                    backgroundColor: isFriend ? 'transparent' : colors.em,
                    borderWidth: isFriend ? 1 : 0,
                    borderColor: colors.border,
                    borderRadius: 9,
                    paddingVertical: 6,
                    paddingHorizontal: 10,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                  }}
                >
                  {!isFriend && <Icon name="userPlus" size={11} color="#000" strokeWidth={2.2} />}
                  <Text
                    style={{ fontSize: 10.5, fontWeight: '800', fontFamily: fonts.bold, color: isFriend ? colors.text : '#000' }}
                  >
                    {isFriend ? 'Friends' : 'Add'}
                  </Text>
                </Pressable>
                {isFriend && (
                  <Pressable
                    onPress={() => onOpenThread(c.id)}
                    style={{
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: colors.border,
                      borderRadius: 9,
                      paddingVertical: 6,
                      paddingHorizontal: 10,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                    }}
                  >
                    <Icon name="msg" size={11} color={colors.text} strokeWidth={2} />
                    <Text style={{ fontSize: 10.5, fontWeight: '700', fontFamily: fonts.bold, color: colors.text }}>
                      Message
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}

// ── Messages tab — thread list ───────────────────────────────────────────────
function MessagesTab({
  friends,
  threads,
  onOpenThread,
}: {
  friends: Set<string>;
  threads: Record<string, ChatMessage[]>;
  onOpenThread: (id: string) => void;
}) {
  const { colors } = useTheme();
  const friendList = SAMPLE_CREATORS.filter((c) => friends.has(c.id));

  if (friendList.length === 0) {
    return (
      <View style={{ marginTop: 10 }}>
        <View
          style={{
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderStyle: 'dashed',
            borderRadius: 14,
            paddingVertical: 32,
            paddingHorizontal: 16,
            alignItems: 'center',
          }}
        >
          <Icon name="msg" size={28} color={colors.muted} />
          <Text style={{ fontSize: 13, color: colors.text, fontWeight: '600', fontFamily: fonts.regular, marginTop: 8 }}>
            No threads yet.
          </Text>
          <Text
            style={{ fontSize: 11.5, color: colors.mutedHi, marginTop: 3, fontFamily: fonts.regular, lineHeight: 17, textAlign: 'center' }}
          >
            Add friends from Discover and I&apos;ll keep messages here.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: 8, marginTop: 10 }}>
      {friendList.map((c) => {
        const thread = threads[c.id] || [];
        const last = thread[thread.length - 1];
        const preview = last
          ? `${last.fromSelf ? 'You: ' : ''}${last.body || (last.image ? '[image]' : '')}`
          : 'Tap to start a conversation';
        return (
          <Pressable
            key={c.id}
            onPress={() => onOpenThread(c.id)}
            style={{
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 13,
              paddingVertical: 12,
              paddingHorizontal: 14,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <Avatar creator={c} size={42} radius={12} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text
                  style={{ fontSize: 13, fontWeight: '700', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.2 }}
                >
                  {c.name}
                </Text>
                {!!last && (
                  <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500' }}>
                    {fmtTime(last.ts)}
                  </Text>
                )}
              </View>
              <Text
                numberOfLines={1}
                style={{ fontSize: 11.5, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}
              >
                {preview}
              </Text>
            </View>
            <Icon name="chevR" size={14} color={colors.muted} />
          </Pressable>
        );
      })}
    </View>
  );
}

// ── Message thread — DM view ─────────────────────────────────────────────────
const QUICK_REACTIONS = ['👍', '❤️', '😂', '🔥', '👀', '💪'];

function MessageThread({
  creator,
  thread,
  onClose,
  onSend,
  onToggleReaction,
  onOpenProfile,
}: {
  creator: Creator;
  thread: ChatMessage[];
  onClose: () => void;
  onSend: (msg: { body?: string; image?: string; replyTo?: ChatMessage['replyTo'] }) => void;
  onToggleReaction: (msgId: string, emoji: string) => void;
  onOpenProfile: () => void;
}) {
  const { colors } = useTheme();
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [reactionFor, setReactionFor] = useState<string | null>(null);
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const firstName = creator.name.split(' ')[0];

  useEffect(() => {
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(t);
  }, [thread.length, pendingImage]);

  const send = () => {
    if (!draft.trim() && !pendingImage) return;
    onSend({
      body: draft.trim() || undefined,
      image: pendingImage || undefined,
      replyTo: replyTo
        ? { id: replyTo.id, body: replyTo.body || (replyTo.image ? '[image]' : ''), fromSelf: replyTo.fromSelf }
        : undefined,
    });
    setDraft('');
    setPendingImage(null);
    setReplyTo(null);
  };

  const pickImage = async () => {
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

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: colors.border,
              height: '84%',
              paddingHorizontal: 16,
              paddingTop: 12,
              paddingBottom: 16,
            }}
          >
            <View
              style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: 12 }}
            />

            {/* Header */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 11,
                paddingBottom: 14,
                borderBottomWidth: 1,
                borderBottomColor: colors.sub,
                marginBottom: 14,
              }}
            >
              <Pressable
                onPress={onClose}
                style={{
                  backgroundColor: colors.sub,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 9,
                  width: 30,
                  height: 30,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="chevL" size={14} color={colors.muted} />
              </Pressable>
              <Pressable onPress={onOpenProfile} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                <Avatar creator={creator} size={38} radius={11} />
                <Text
                  style={{ fontSize: 13.5, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.27 }}
                >
                  {creator.name}
                </Text>
                <Text style={{ fontSize: 10, color: colors.mutedHi, fontFamily: fonts.mono, fontWeight: '500' }}>
                  {creator.handle}
                </Text>
              </Pressable>
              <View style={{ width: 30 }} />
            </View>

            {/* Messages */}
            <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ gap: 10, paddingBottom: 6 }}>
              {thread.length === 0 ? (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 40 }}>
                  <Avatar creator={creator} size={54} radius={14} />
                  <Text
                    style={{ fontSize: 14, color: colors.white, fontWeight: '700', fontFamily: fonts.bold, marginTop: 14, marginBottom: 4 }}
                  >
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
                  <View key={m.id} style={{ alignItems: m.fromSelf ? 'flex-end' : 'flex-start', gap: 3 }}>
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
                        <View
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
                                  onToggleReaction(m.id, emoji);
                                  setReactionFor(null);
                                }}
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
                              setReplyTo(m);
                              setReactionFor(null);
                            }}
                            style={{ width: 30, height: 30, alignItems: 'center', justifyContent: 'center' }}
                          >
                            <Icon name="reply" size={14} color={colors.mutedHi} strokeWidth={2} />
                          </Pressable>
                        </View>
                      )}
                      <Pressable
                        onPress={() => setReactionFor(reactionFor === m.id ? null : m.id)}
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
                          <Pressable
                            key={emoji}
                            onPress={() => onToggleReaction(m.id, emoji)}
                            style={{
                              backgroundColor: colors.bg,
                              borderWidth: 1,
                              borderColor: colors.border,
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
                        ))}
                      </View>
                    )}
                  </View>
                ))
              )}
            </ScrollView>

            {/* Reply preview */}
            {replyTo && (
              <View
                style={{
                  backgroundColor: colors.bg,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderLeftWidth: 3,
                  borderLeftColor: colors.em,
                  borderRadius: 8,
                  paddingVertical: 6,
                  paddingHorizontal: 9,
                  marginBottom: 6,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={{ fontSize: 9.5, color: colors.em, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.57, textTransform: 'uppercase' }}
                  >
                    Replying to {replyTo.fromSelf ? 'yourself' : firstName}
                  </Text>
                  <Text numberOfLines={1} style={{ fontSize: 11, color: colors.text, marginTop: 1, fontFamily: fonts.regular }}>
                    {replyTo.body || (replyTo.image ? '[image]' : '')}
                  </Text>
                </View>
                <Pressable onPress={() => setReplyTo(null)} hitSlop={6}>
                  <Icon name="x" size={12} color={colors.muted} />
                </Pressable>
              </View>
            )}

            {/* Pending image */}
            {pendingImage && (
              <View style={{ marginBottom: 6, alignSelf: 'flex-end' }}>
                <Image
                  source={{ uri: pendingImage }}
                  style={{ width: 120, height: 120, borderRadius: 10, borderWidth: 1, borderColor: colors.border }}
                  contentFit="cover"
                />
                <Pressable
                  onPress={() => setPendingImage(null)}
                  style={{
                    position: 'absolute',
                    top: 4,
                    right: 4,
                    backgroundColor: 'rgba(0,0,0,0.65)',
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

            {/* Composer */}
            <View
              style={{
                flexDirection: 'row',
                gap: 7,
                alignItems: 'center',
                paddingTop: 12,
                borderTopWidth: 1,
                borderTopColor: colors.sub,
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
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Creator profile sheet ────────────────────────────────────────────────────
function CreatorSheet({ creator, onClose }: { creator: Creator; onClose: () => void }) {
  const { colors } = useTheme();
  const { addProtocol } = useAppData();
  const [following, setFollowing] = useState(false);
  const [adopted, setAdopted] = useState<Set<string>>(() => new Set());

  const featured = creator.featured
    .map((id) => COMMUNITY_TEMPLATES.find((t) => t.id === id))
    .filter((t): t is CommunityTemplate => !!t);

  const adopt = (t: CommunityTemplate) => {
    haptic('medium');
    addProtocol({ name: t.name, items: t.items, startDate: new Date().toISOString() });
    setAdopted((s) => new Set([...s, t.id]));
    setTimeout(
      () =>
        setAdopted((s) => {
          const n = new Set(s);
          n.delete(t.id);
          return n;
        }),
      1800,
    );
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderWidth: 1,
            borderColor: colors.border,
            maxHeight: '86%',
          }}
        >
          <ScrollView contentContainerStyle={{ paddingTop: 22, paddingHorizontal: 20, paddingBottom: 28 }}>
            <View
              style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: 16 }}
            />
            <View style={{ alignItems: 'flex-end', marginBottom: 6 }}>
              <Pressable
                onPress={onClose}
                style={{
                  backgroundColor: colors.sub,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 9,
                  width: 30,
                  height: 30,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="x" size={13} color={colors.muted} />
              </Pressable>
            </View>

            {/* Identity */}
            <View style={{ alignItems: 'center', marginBottom: 16 }}>
              <Avatar creator={creator} size={74} radius={18} />
              <Text
                style={{ fontSize: 18, fontWeight: '800', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.45, marginTop: 11 }}
              >
                {creator.name}
              </Text>
              <Text style={{ fontSize: 12, color: colors.mutedHi, fontFamily: fonts.mono, marginTop: 2, fontWeight: '500' }}>
                {creator.handle}
              </Text>
              <Text
                style={{ fontSize: 13, color: colors.text, marginTop: 11, fontFamily: fonts.regular, lineHeight: 19.5, textAlign: 'center' }}
              >
                {creator.bio}
              </Text>

              <View style={{ flexDirection: 'row', gap: 18, marginTop: 14, alignItems: 'center' }}>
                <View style={{ alignItems: 'center' }}>
                  <Text style={{ fontSize: 18, color: colors.white, fontWeight: '800', fontFamily: fonts.bold, letterSpacing: -0.36 }}>
                    {(creator.followers / 1000).toFixed(1)}k
                  </Text>
                  <Text
                    style={{ fontSize: 9.5, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.76, textTransform: 'uppercase', marginTop: 2 }}
                  >
                    Followers
                  </Text>
                </View>
                <View style={{ width: 1, height: 30, backgroundColor: colors.border }} />
                <View style={{ alignItems: 'center' }}>
                  <Text style={{ fontSize: 18, color: colors.white, fontWeight: '800', fontFamily: fonts.bold, letterSpacing: -0.36 }}>
                    {creator.protocols}
                  </Text>
                  <Text
                    style={{ fontSize: 9.5, color: colors.mutedHi, fontWeight: '700', fontFamily: fonts.bold, letterSpacing: 0.76, textTransform: 'uppercase', marginTop: 2 }}
                  >
                    Protocols
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={() => {
                  haptic('tick');
                  setFollowing((f) => !f);
                }}
                style={{
                  width: '100%',
                  marginTop: 16,
                  backgroundColor: following ? 'transparent' : colors.em,
                  borderWidth: following ? 1 : 0,
                  borderColor: colors.border,
                  borderRadius: 11,
                  paddingVertical: 12,
                  alignItems: 'center',
                }}
              >
                <Text
                  style={{ fontSize: 13, fontWeight: '800', fontFamily: fonts.bold, color: following ? colors.text : '#000', letterSpacing: -0.13 }}
                >
                  {following ? 'Following' : 'Follow'}
                </Text>
              </Pressable>
            </View>

            <Text
              style={{
                fontSize: 10,
                color: colors.mutedHi,
                fontWeight: '700',
                fontFamily: fonts.bold,
                letterSpacing: 1.2,
                textTransform: 'uppercase',
                marginBottom: 9,
              }}
            >
              Featured Protocols
            </Text>
            <View style={{ gap: 8 }}>
              {featured.map((t) => {
                const just = adopted.has(t.id);
                return (
                  <View
                    key={t.id}
                    style={{
                      backgroundColor: colors.card,
                      borderWidth: 1,
                      borderColor: just ? colors.em : colors.border,
                      borderRadius: 12,
                      paddingVertical: 11,
                      paddingHorizontal: 12,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={{ fontSize: 13, fontWeight: '700', color: colors.white, fontFamily: fonts.bold, letterSpacing: -0.13 }}
                      >
                        {t.name}
                      </Text>
                      <Text style={{ fontSize: 10.5, color: colors.mutedHi, marginTop: 2, fontFamily: fonts.regular }}>
                        {t.items.length} compounds · {(t.adopters / 1000).toFixed(1)}k adopters
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => !just && adopt(t)}
                      disabled={just}
                      style={{
                        backgroundColor: just ? colors.emDim : colors.em,
                        borderWidth: just ? 1 : 0,
                        borderColor: colors.emLine,
                        borderRadius: 8,
                        paddingVertical: 6,
                        paddingHorizontal: 10,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      {just && <Icon name="check" size={10} color={colors.em} strokeWidth={3} />}
                      <Text style={{ fontSize: 10.5, fontWeight: '800', fontFamily: fonts.bold, color: just ? colors.em : '#000' }}>
                        {just ? 'Added' : 'Adopt'}
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────────
const TABS: { id: string; l: string; ic: IconName }[] = [
  { id: 'feed', l: 'Feed', ic: 'feed' },
  { id: 'discover', l: 'Discover', ic: 'search' },
  { id: 'messages', l: 'Messages', ic: 'msg' },
  { id: 'templates', l: 'Templates', ic: 'book' },
];

export default function SocialScreen() {
  const { colors } = useTheme();
  // Friends + DM threads live in AppDataContext now so the Supabase mirror can
  // observe + sync them (same AsyncStorage keys as before).
  const {
    addPost,
    socialFriends: friends,
    setSocialFriends: setFriends,
    socialThreads: threads,
    setSocialThreads: setThreads,
  } = useAppData();
  const [tab, setTab] = useState('feed');
  const [showCompose, setShowCompose] = useState(false);
  const [openThreadId, setOpenThreadId] = useState<string | null>(null);
  const [openedCreatorId, setOpenedCreatorId] = useState<string | null>(null);

  const toggleFriend = (id: string) =>
    setFriends((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const addMessage = (
    creatorId: string,
    msg: { body?: string; image?: string; replyTo?: ChatMessage['replyTo'] },
  ) =>
    setThreads((prev) => ({
      ...prev,
      [creatorId]: [
        ...(prev[creatorId] || []),
        {
          id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          ts: Date.now(),
          fromSelf: true,
          reactions: [],
          ...msg,
        },
      ],
    }));
  const toggleMessageReaction = (creatorId: string, msgId: string, emoji: string) =>
    setThreads((prev) => ({
      ...prev,
      [creatorId]: (prev[creatorId] || []).map((m) =>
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

  const threadCreator = openThreadId ? SAMPLE_CREATORS.find((c) => c.id === openThreadId) : null;
  const sheetCreator = openedCreatorId
    ? SAMPLE_CREATORS.find((c) => c.id === openedCreatorId)
    : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 120, gap: 12 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View>
            <Text
              style={{
                fontSize: 11,
                color: colors.mutedHi,
                fontWeight: '600',
                fontFamily: fonts.bold,
                letterSpacing: 1.1,
                textTransform: 'uppercase',
              }}
            >
              Community
            </Text>
            <Text
              style={{
                fontSize: 28,
                fontWeight: '800',
                color: colors.white,
                fontFamily: fonts.bold,
                lineHeight: 30.8,
                marginTop: 3,
                letterSpacing: -0.84,
              }}
            >
              Social
            </Text>
          </View>
          {tab === 'feed' && (
            <Pressable
              onPress={() => {
                haptic('light');
                setShowCompose(true);
              }}
              style={{
                backgroundColor: colors.em,
                borderRadius: 10,
                paddingVertical: 8,
                paddingHorizontal: 12,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <Icon name="plus" size={13} color="#000" strokeWidth={2.5} />
              <Text style={{ fontSize: 11.5, fontWeight: '800', fontFamily: fonts.bold, color: '#000', letterSpacing: -0.11 }}>
                Post
              </Text>
            </Pressable>
          )}
        </View>

        {/* Tab strip */}
        <View
          style={{
            flexDirection: 'row',
            gap: 4,
            backgroundColor: colors.card,
            padding: 4,
            borderRadius: 11,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setTab(t.id)}
                style={{
                  flex: 1,
                  backgroundColor: active ? colors.em : 'transparent',
                  borderRadius: 8,
                  paddingVertical: 9,
                  paddingHorizontal: 4,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                }}
              >
                <Icon
                  name={t.ic}
                  size={13}
                  color={active ? '#000' : colors.mutedHi}
                  strokeWidth={active ? 2.2 : 1.8}
                  filled={active}
                />
                <Text
                  style={{ fontSize: 11, fontWeight: '700', fontFamily: fonts.bold, color: active ? '#000' : colors.mutedHi }}
                >
                  {t.l}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Animated.View key={tab} entering={FadeIn.duration(280)}>
          {tab === 'feed' && <FeedTab />}
          {tab === 'discover' && (
            <DiscoverTab
              friends={friends}
              onToggleFriend={toggleFriend}
              onOpenCreator={setOpenedCreatorId}
              onOpenThread={setOpenThreadId}
            />
          )}
          {tab === 'messages' && (
            <MessagesTab friends={friends} threads={threads} onOpenThread={setOpenThreadId} />
          )}
          {tab === 'templates' && <TemplatesTab />}
        </Animated.View>
      </ScrollView>

      {showCompose && (
        <PostComposer
          onClose={() => setShowCompose(false)}
          onSave={(body, attached, image) => {
            addPost({
              id: `u${Date.now()}`,
              authorId: 'self',
              time: 'now',
              body,
              image: image || undefined,
              likes: 0,
              comments: 0,
              attached,
            });
            setShowCompose(false);
          }}
        />
      )}

      {threadCreator && (
        <MessageThread
          creator={threadCreator}
          thread={threads[threadCreator.id] || []}
          onClose={() => setOpenThreadId(null)}
          onSend={(msg) => addMessage(threadCreator.id, msg)}
          onToggleReaction={(mid, emoji) => toggleMessageReaction(threadCreator.id, mid, emoji)}
          onOpenProfile={() => setOpenedCreatorId(threadCreator.id)}
        />
      )}

      {sheetCreator && (
        <CreatorSheet creator={sheetCreator} onClose={() => setOpenedCreatorId(null)} />
      )}
    </SafeAreaView>
  );
}
