// RLS Security Audit — Phase 1: create two throwaway test users.
//
// SAFETY: uses the Supabase ANON key ONLY (role:anon, verified out-of-band by
// decoding the JWT). NEVER use the service_role key for an RLS audit — it
// bypasses RLS and makes the whole audit meaningless. The anon key is the same
// public, client-side key the app ships with, so hardcoding it here is fine.
//
// Phase 1 ONLY creates the two users via the normal public signUp flow, then
// stops. No data seeding, no RLS tests yet. After this runs, confirm both users'
// emails in the Supabase dashboard (Authentication -> Users) before Phase 2.
//
// Run from the app root (where node_modules/@supabase/supabase-js lives):
//   node scripts/rls-audit/phase1-create-users.mjs

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://jkyqoatqlfdmfvhnebfj.supabase.co';
// ANON key (role:anon) — public/client-safe.
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpreXFvYXRxbGZkbWZ2aG5lYmZqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc5NjQ2MzMsImV4cCI6MjA5MzU0MDYzM30.skecbIhzqw-ZlqGhuCLdhQQJ7M5_EFhE5ABgoudd8NM';

// Hard stop if someone ever pastes a non-anon key in here.
function assertAnonKey(jwt) {
  try {
    const payload = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64').toString('utf8'));
    if (payload.role !== 'anon') {
      console.error(`FATAL: key role is "${payload.role}", not "anon". Aborting — an RLS audit must use the anon key.`);
      process.exit(1);
    }
    return payload.role;
  } catch (e) {
    console.error('FATAL: could not decode the key JWT to verify role. Aborting.', e?.message || e);
    process.exit(1);
  }
}

const role = assertAnonKey(SUPABASE_ANON_KEY);
console.log(`Key role verified: ${role}`);
console.log(`Supabase URL: ${SUPABASE_URL}\n`);

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const USERS = [
  { label: 'A', email: 'rls-test-a@dosrai.com', password: 'RlsTestA-2026' },
  { label: 'B', email: 'rls-test-b@dosrai.com', password: 'RlsTestB-2026' },
];

async function createUser(u) {
  try {
    const { data, error } = await supabase.auth.signUp({ email: u.email, password: u.password });

    if (error) {
      const msg = error.message || String(error);
      const exists = /already.*regist|already.*exist|User already/i.test(msg);
      return { label: u.label, email: u.email, state: exists ? 'already-exists' : 'error', userId: null, detail: msg };
    }

    const user = data?.user ?? null;
    const session = data?.session ?? null;

    // With email-confirmation ON, signUp on an ALREADY-registered email returns
    // (to prevent email enumeration) a decoy user object with NO error and an
    // EMPTY identities array. That's how we detect "already exists" w/o an error.
    const obfuscatedExisting = !!user && Array.isArray(user.identities) && user.identities.length === 0;

    let state;
    if (obfuscatedExisting) state = 'already-exists (signUp returned decoy / empty identities)';
    else if (user && session === null) state = 'created-pending-confirmation';
    else if (user && session) state = 'created-and-signed-in (email confirmation appears OFF)';
    else state = 'unknown';

    return {
      label: u.label,
      email: u.email,
      state,
      userId: user?.id ?? null,
      detail: `session=${session ? 'present' : 'null'}, identities=${user?.identities ? user.identities.length : 'n/a'}, confirmed_at=${user?.confirmed_at ?? user?.email_confirmed_at ?? 'null'}`,
    };
  } catch (e) {
    return { label: u.label, email: u.email, state: 'error', userId: null, detail: e?.message || String(e) };
  }
}

const results = [];
for (const u of USERS) {
  console.log(`--- Creating user ${u.label}: ${u.email} ---`);
  const r = await createUser(u);
  console.log(JSON.stringify(r, null, 2));
  console.log('');
  results.push(r);
}

console.log('========== PHASE 1 SUMMARY ==========');
for (const r of results) {
  console.log(`User ${r.label}  ${r.email}`);
  console.log(`   state : ${r.state}`);
  console.log(`   userId: ${r.userId ?? '(not returned)'}`);
  console.log(`   detail: ${r.detail}`);
}
console.log('\nNEXT: in the Supabase dashboard (Authentication -> Users), confirm both');
console.log('users’ emails before Phase 2. Keep the two userIds above for Phase 2.');
