// Social sync — two coupled collections mirrored to Supabase. Local-first:
// AppDataContext stays the primary store; these mirror it to/from the cloud.
//
//   posts        ↔ `social_posts`  (SocialPost[])
//   postComments ↔ `post_comments` (Record<postId, PostComment[]>)
//
// Both use STRING local ids. Sync model is "replace-all" on push (delete the
// user's rows, insert the current set); pull returns null on a genuine error
// (network / RLS / missing table before the migration is run) so the caller
// SKIPS pushing — a failed read must never wipe the cloud.
//
// Comments are stored one row per comment, tagged with `post_local_id` so pull
// can regroup them into the Record. A comment's `replies` (CommentReply[]) ride
// along as jsonb on the comment row.
import { supabase } from './supabase';
import type { SocialPost, PostComment, CommentReply, ChatMessage } from './AppDataContext';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const opt = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
const numOr0 = (v: unknown): number => (typeof v === 'number' ? v : Number(v) || 0);
const strArr = (v: unknown): string[] =>
  Array.isArray(v) ? (v.filter((x) => typeof x === 'string' && x) as string[]) : [];

// ── Posts ───────────────────────────────────────────────────────────────────
export async function pullPosts(userId: string): Promise<SocialPost[] | null> {
  const { data, error } = await supabase.from('social_posts').select('*').eq('user_id', userId);
  if (error) {
    console.warn('[socialSync] posts pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  return rows.map((row, i) => {
    // Prefer the images[] column; fall back to the legacy single image string
    // so posts written before migration 0015 still surface their photo.
    const arr = strArr(row.images);
    const lead = opt(row.image);
    const images = arr.length > 0 ? arr : lead ? [lead] : [];
    return {
      id: str(row.local_id) || `post_${Date.now()}_${i}`,
      authorId: str(row.author_id) || 'self',
      body: opt(row.body),
      image: lead,
      images,
      attached: typeof row.attached === 'string' ? row.attached : null,
      likes: numOr0(row.likes),
      comments: numOr0(row.comments_count),
      time: opt(row.time),
      ts: numOr0(row.ts),
    };
  });
}

export async function pushPosts(userId: string, posts: SocialPost[]): Promise<boolean> {
  const del = await supabase.from('social_posts').delete().eq('user_id', userId);
  if (del.error) {
    console.warn('[socialSync] posts push (delete) failed:', del.error.message);
    return false;
  }
  if (posts.length === 0) return true;
  const rows = posts.map((p) => {
    // Reconcile new + legacy shape: always emit images[] when present, and
    // keep `image` populated with the lead photo so any reader still on the
    // pre-0015 schema sees something.
    const images = Array.isArray(p.images) && p.images.length > 0
      ? p.images
      : p.image
        ? [p.image]
        : [];
    const lead = images[0] || p.image || null;
    return {
      user_id: userId,
      local_id: p.id,
      author_id: p.authorId || 'self',
      body: p.body || null,
      image: lead,
      images: images.length > 0 ? images : null,
      attached: p.attached ?? null,
      likes: typeof p.likes === 'number' ? p.likes : 0,
      comments_count: typeof p.comments === 'number' ? p.comments : 0,
      time: p.time || null,
      ts: typeof p.ts === 'number' ? p.ts : null,
    };
  });
  const ins = await supabase.from('social_posts').insert(rows);
  if (ins.error) {
    console.warn('[socialSync] posts push (insert) failed:', ins.error.message);
    return false;
  }
  return true;
}

// ── Comments (Record<postId, PostComment[]>) ─────────────────────────────────
function reviveReplies(v: unknown): CommentReply[] {
  if (!Array.isArray(v)) return [];
  return (v as unknown[]).map((r) => {
    const o = (r ?? {}) as Record<string, unknown>;
    return {
      id: str(o.id),
      body: str(o.body),
      time: opt(o.time),
      ts: numOr0(o.ts),
      likes: numOr0(o.likes),
      liked: o.liked === true,
    };
  });
}

export async function pullPostComments(
  userId: string,
): Promise<Record<string, PostComment[]> | null> {
  const { data, error } = await supabase.from('post_comments').select('*').eq('user_id', userId);
  if (error) {
    console.warn('[socialSync] comments pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  const out: Record<string, PostComment[]> = {};
  for (const row of rows) {
    const postId = str(row.post_local_id);
    if (!postId) continue;
    const comment: PostComment = {
      id: str(row.local_id),
      body: str(row.body),
      time: opt(row.time),
      ts: numOr0(row.ts),
      likes: numOr0(row.likes),
      liked: row.liked === true,
      replies: reviveReplies(row.replies),
    };
    (out[postId] ??= []).push(comment);
  }
  // Preserve a stable, oldest-first order within each thread.
  for (const pid of Object.keys(out)) out[pid].sort((a, b) => a.ts - b.ts);
  return out;
}

export async function pushPostComments(
  userId: string,
  postComments: Record<string, PostComment[]>,
): Promise<boolean> {
  const del = await supabase.from('post_comments').delete().eq('user_id', userId);
  if (del.error) {
    console.warn('[socialSync] comments push (delete) failed:', del.error.message);
    return false;
  }
  const rows: Record<string, unknown>[] = [];
  for (const [postId, comments] of Object.entries(postComments)) {
    for (const c of comments) {
      rows.push({
        user_id: userId,
        local_id: c.id,
        post_local_id: postId,
        body: c.body || null,
        time: c.time || null,
        ts: typeof c.ts === 'number' ? c.ts : null,
        likes: typeof c.likes === 'number' ? c.likes : 0,
        liked: c.liked === true,
        replies: Array.isArray(c.replies) ? c.replies : [],
      });
    }
  }
  if (rows.length === 0) return true;
  const ins = await supabase.from('post_comments').insert(rows);
  if (ins.error) {
    console.warn('[socialSync] comments push (insert) failed:', ins.error.message);
    return false;
  }
  return true;
}

// ── Friends (Set<string> ↔ jsonb array, one row per user) ────────────────────
export async function pullSocialFriends(userId: string): Promise<{ friends: string[] } | null> {
  const { data, error } = await supabase
    .from('social_friends')
    .select('friends')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    console.warn('[socialSync] friends pull failed:', error.message);
    return null;
  }
  const raw = data?.friends;
  const friends = Array.isArray(raw) ? (raw.filter((x) => typeof x === 'string') as string[]) : [];
  return { friends };
}

export async function pushSocialFriends(userId: string, friends: Set<string>): Promise<boolean> {
  const { error } = await supabase.from('social_friends').upsert({
    user_id: userId,
    friends: [...friends],
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.warn('[socialSync] friends push failed:', error.message);
    return false;
  }
  return true;
}

// ── DM threads (Record<threadId, ChatMessage[]>) ─────────────────────────────
function reviveReactions(v: unknown): string[] {
  return Array.isArray(v) ? (v.filter((x) => typeof x === 'string') as string[]) : [];
}
function reviveReplyTo(v: unknown): ChatMessage['replyTo'] {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  if (typeof o.id !== 'string') return undefined;
  return { id: o.id, body: str(o.body), fromSelf: o.fromSelf === true };
}

export async function pullThreads(userId: string): Promise<Record<string, ChatMessage[]> | null> {
  const { data, error } = await supabase.from('dm_messages').select('*').eq('user_id', userId);
  if (error) {
    console.warn('[socialSync] DMs pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  const out: Record<string, ChatMessage[]> = {};
  for (const row of rows) {
    const threadId = str(row.thread_id);
    if (!threadId) continue;
    const msg: ChatMessage = {
      id: str(row.local_id),
      ts: numOr0(row.ts),
      fromSelf: row.from_self === true,
      body: opt(row.body),
      image: opt(row.image),
      reactions: reviveReactions(row.reactions),
      replyTo: reviveReplyTo(row.reply_to),
    };
    (out[threadId] ??= []).push(msg);
  }
  for (const tid of Object.keys(out)) out[tid].sort((a, b) => a.ts - b.ts);
  return out;
}

export async function pushThreads(
  userId: string,
  threads: Record<string, ChatMessage[]>,
): Promise<boolean> {
  const del = await supabase.from('dm_messages').delete().eq('user_id', userId);
  if (del.error) {
    console.warn('[socialSync] DMs push (delete) failed:', del.error.message);
    return false;
  }
  const rows: Record<string, unknown>[] = [];
  for (const [threadId, msgs] of Object.entries(threads)) {
    for (const m of msgs) {
      rows.push({
        user_id: userId,
        local_id: m.id,
        thread_id: threadId,
        ts: typeof m.ts === 'number' ? m.ts : null,
        from_self: m.fromSelf === true,
        body: m.body || null,
        image: m.image || null,
        reactions: Array.isArray(m.reactions) ? m.reactions : [],
        reply_to: m.replyTo ?? null,
      });
    }
  }
  if (rows.length === 0) return true;
  const ins = await supabase.from('dm_messages').insert(rows);
  if (ins.error) {
    console.warn('[socialSync] DMs push (insert) failed:', ins.error.message);
    return false;
  }
  return true;
}
