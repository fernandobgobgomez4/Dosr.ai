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
import type { SocialPost, PostComment, CommentReply } from './AppDataContext';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const opt = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
const numOr0 = (v: unknown): number => (typeof v === 'number' ? v : Number(v) || 0);

// ── Posts ───────────────────────────────────────────────────────────────────
export async function pullPosts(userId: string): Promise<SocialPost[] | null> {
  const { data, error } = await supabase.from('social_posts').select('*').eq('user_id', userId);
  if (error) {
    console.warn('[socialSync] posts pull failed:', error.message);
    return null;
  }
  const rows = (data ?? []) as Record<string, unknown>[];
  return rows.map((row, i) => ({
    id: str(row.local_id) || `post_${Date.now()}_${i}`,
    authorId: str(row.author_id) || 'self',
    body: opt(row.body),
    image: opt(row.image),
    attached: typeof row.attached === 'string' ? row.attached : null,
    likes: numOr0(row.likes),
    comments: numOr0(row.comments_count),
    time: opt(row.time),
    ts: numOr0(row.ts),
  }));
}

export async function pushPosts(userId: string, posts: SocialPost[]): Promise<boolean> {
  const del = await supabase.from('social_posts').delete().eq('user_id', userId);
  if (del.error) {
    console.warn('[socialSync] posts push (delete) failed:', del.error.message);
    return false;
  }
  if (posts.length === 0) return true;
  const rows = posts.map((p) => ({
    user_id: userId,
    local_id: p.id,
    author_id: p.authorId || 'self',
    body: p.body || null,
    image: p.image || null,
    attached: p.attached ?? null,
    likes: typeof p.likes === 'number' ? p.likes : 0,
    comments_count: typeof p.comments === 'number' ? p.comments : 0,
    time: p.time || null,
    ts: typeof p.ts === 'number' ? p.ts : null,
  }));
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
