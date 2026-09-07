// Supabase Edge Function: delete-account
// -----------------------------------------------------------------------------
// Server-side account deletion. The client (app/(tabs)/profile.tsx) calls this
// via supabase.functions.invoke('delete-account') after a typed-"DELETE" gate.
//
// SECURITY: the user being deleted is derived ONLY from the verified JWT
// (Authorization header → auth.getUser()), NEVER from the request body. Trusting
// a body-supplied uid would let any authenticated user delete any other account.
// verify_jwt is ON by default for new functions, so anonymous callers are rejected
// before this handler runs; we still resolve the uid here to know *which* user.
//
// ORDER — Storage-first, auth-last, fail-fast:
//   1. Delete the user's Storage objects (user-images/<uid>/<folder>/<file>).
//      This is the only step the DB cascade can't do. If it fails we STOP before
//      anything irreversible — the account is intact and the call is retryable.
//   2. Explicitly delete the profiles row (belt-and-suspenders: profiles predates
//      the repo and its FK-cascade behavior is unverified; a hiccup here is logged
//      but does NOT abort — profiles may also cascade on the auth delete below).
//   3. auth.admin.deleteUser(uid) LAST — the irreversible step. This cascades all
//      21 user_id-owned tables automatically via their `on delete cascade` FKs to
//      auth.users (dose_logs, stacks, progress_photos, … — no manual row deletes).
//
// DEPLOY (one-time, from dosr-ai/):
//   supabase functions deploy delete-account
//   SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are auto-injected into deployed
//   functions — no secrets to set.

import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const BUCKET = 'user-images';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return json({ error: 'server not configured' }, 503);
  }

  // ── Resolve the uid from the verified JWT (NEVER from the body) ─────────────
  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader) return json({ error: 'missing authorization' }, 401);

  // A client bound to the caller's token, used only to identify them.
  const userClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData?.user) return json({ error: 'invalid session' }, 401);

  // The ONLY source of the uid for everything below.
  const uid = userData.user.id;

  // The service_role client that performs the actual deletion.
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  // ── 1) Storage cleanup FIRST (fail-fast; nothing irreversible yet) ─────────
  // List the user's subfolders dynamically rather than hardcoding the known set
  // (avatars / posts / dm / progress) so a future surface isn't silently missed.
  const { data: subfolders, error: listErr } = await admin.storage
    .from(BUCKET)
    .list(uid);
  if (listErr) {
    return json({ error: 'storage list failed', detail: listErr.message }, 500);
  }

  const allPaths: string[] = [];
  for (const folder of subfolders ?? []) {
    const { data: files, error: folderErr } = await admin.storage
      .from(BUCKET)
      .list(`${uid}/${folder.name}`);
    if (folderErr) {
      return json(
        { error: 'storage list failed', detail: folderErr.message },
        500,
      );
    }
    for (const file of files ?? []) {
      allPaths.push(`${uid}/${folder.name}/${file.name}`);
    }
  }

  if (allPaths.length > 0) {
    const { error: rmErr } = await admin.storage.from(BUCKET).remove(allPaths);
    if (rmErr) {
      return json({ error: 'storage remove failed', detail: rmErr.message }, 500);
    }
  }

  // ── 2) Explicit profiles delete (belt-and-suspenders; non-fatal) ───────────
  // profiles predates the repo; its cascade behavior is unverified. Delete it
  // here with service_role (bypasses the missing RLS delete policy). A failure is
  // logged but does NOT abort — profiles may also cascade on the auth delete.
  const { error: profErr } = await admin.from('profiles').delete().eq('id', uid);
  if (profErr) {
    console.warn('[delete-account] profiles delete failed:', profErr.message);
  }

  // ── 3) Auth delete LAST (irreversible; cascades all 21 user_id tables) ─────
  // Storage is already cleared, so a failure here leaves a safe, retryable state
  // (account intact, no orphaned images).
  const { error: delErr } = await admin.auth.admin.deleteUser(uid);
  if (delErr) {
    return json({ error: 'account deletion failed', detail: delErr.message }, 500);
  }

  return json({ success: true });
});
