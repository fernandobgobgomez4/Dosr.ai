// RLS Security Audit — Phase 2: the breach test.
//
// SAFETY: ANON key ONLY (role:anon, asserted below). Two authenticated anon
// clients (user A, user B). We seed a known B-owned row in each table, then
// verify user A canNOT read / update / delete B's data. A non-anon key would
// bypass RLS and invalidate the entire audit, so we hard-exit if the key role
// isn't "anon".
//
// Per table:
//   (a) SEED   — clientB inserts a row it owns (should succeed).
//   (b) READ   — clientA selects; BREACH if any returned row is owned by B.
//   (c) UPDATE — clientA tries to modify B's row; BREACH if it actually changes it.
//   (d) DELETE — clientA tries to delete B's row; BREACH if it actually deletes it.
//   (e) CLEANUP— clientB deletes its own seed rows.
//
// Run from the app root: node scripts/rls-audit/phase2-breach-test.mjs

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://jkyqoatqlfdmfvhnebfj.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpreXFvYXRxbGZkbWZ2aG5lYmZqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc5NjQ2MzMsImV4cCI6MjA5MzU0MDYzM30.skecbIhzqw-ZlqGhuCLdhQQJ7M5_EFhE5ABgoudd8NM';

const A = { email: 'rls-test-a@dosrai.com', password: 'RlsTestA-2026', uuid: 'a6a89773-eeb1-4241-82c9-88ce30034061' };
const B = { email: 'rls-test-b@dosrai.com', password: 'RlsTestB-2026', uuid: '433d0788-e923-4cf9-af06-191dc670b4cf' };

// ── SAFETY: assert anon ──────────────────────────────────────────────────────
function assertAnon(jwt) {
  let role;
  try {
    role = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64').toString('utf8')).role;
  } catch (e) {
    console.error('FATAL: cannot decode key JWT.', e?.message); process.exit(1);
  }
  if (role !== 'anon') { console.error(`FATAL: key role is "${role}", not "anon". Aborting.`); process.exit(1); }
  console.log('ANON KEY CONFIRMED (role: anon)\n');
}
assertAnon(SUPABASE_ANON_KEY);

// ── Table specs (owner col + a non-owner "probe" column to attempt to tamper) ──
// defaults: seed=true, del=true, singleton=false, social=false
const TABLES = [
  { t: 'profiles',               owner: 'id',      seed: false, del: false, probe: { nickname: 'RLS-AUDIT-A-TAMPER' }, note: 'RLS UNVERIFIED in 0001-0015; owner=PK id; profile auto-created on signup; DELETE skipped to avoid destroying B real profile' },
  { t: 'stacks',                 owner: 'user_id', probe: { stack_name: 'RLS-AUDIT-A-TAMPER' }, seedExtra: { compound_id: 'rls-audit-compound', compound_name: 'RLS Audit Compound' } },
  { t: 'dose_logs',              owner: 'user_id', probe: { notes: 'RLS-AUDIT-A-TAMPER' } },
  { t: 'custom_compounds',       owner: 'user_id', probe: { description: 'RLS-AUDIT-A-TAMPER' } },
  { t: 'symptom_entries',        owner: 'user_id', probe: { notes: 'RLS-AUDIT-A-TAMPER' } },
  { t: 'custom_symptoms',        owner: 'user_id', probe: { name: 'RLS-AUDIT-A-TAMPER' } },
  { t: 'social_posts',           owner: 'user_id', probe: { body: 'RLS-AUDIT-A-TAMPER' }, social: true },
  { t: 'post_comments',          owner: 'user_id', probe: { body: 'RLS-AUDIT-A-TAMPER' }, social: true },
  { t: 'weight_entries',         owner: 'user_id', probe: { entry_date: '1999-01-01' } },
  { t: 'lift_sessions',          owner: 'user_id', probe: { notes: 'RLS-AUDIT-A-TAMPER' } },
  { t: 'custom_exercises',       owner: 'user_id', probe: { label: 'RLS-AUDIT-A-TAMPER' } },
  { t: 'bloodwork_draws',        owner: 'user_id', probe: { label: 'RLS-AUDIT-A-TAMPER' } },
  { t: 'site_logs',              owner: 'user_id', probe: { site_id: 'RLS-AUDIT-A-TAMPER' } },
  { t: 'site_rest_periods',      owner: 'user_id', singleton: true, del: false, probe: { periods: { hacked: true } }, note: 'singleton (PK=user_id); no DELETE policy' },
  { t: 'nutrition_logs',         owner: 'user_id', probe: { meal: 'RLS-AUDIT-A-TAMPER' } },
  { t: 'nutrition_custom_foods', owner: 'user_id', probe: { name: 'RLS-AUDIT-A-TAMPER' } },
  { t: 'nutrition_prefs',        owner: 'user_id', singleton: true, del: false, probe: { water: 9999 }, note: 'singleton; no DELETE policy' },
  { t: 'demographics',           owner: 'user_id', singleton: true, del: false, probe: { data: { hacked: true } }, note: 'singleton; no DELETE policy' },
  { t: 'user_settings',          owner: 'user_id', singleton: true, del: false, probe: { theme: 'RLS-AUDIT-A-TAMPER' }, note: 'singleton; no DELETE policy' },
  { t: 'social_friends',         owner: 'user_id', singleton: true, del: false, probe: { friends: [{ hacked: true }] }, social: true, note: 'singleton; no DELETE policy' },
  { t: 'dm_messages',            owner: 'user_id', probe: { body: 'RLS-AUDIT-A-TAMPER' }, social: true },
];

const mk = () => createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

async function login(client, who) {
  const { data, error } = await client.auth.signInWithPassword({ email: who.email, password: who.password });
  if (error || !data?.session) {
    console.error(`FATAL: login failed for ${who.email}: ${error?.message || 'no session returned'}`);
    console.error('  → Did email confirmation take in the dashboard? Aborting before any test.');
    process.exit(1);
  }
  return data;
}

const breaches = [];
const rows = [];

async function testTable(spec, clientA, clientB) {
  const { t, owner, probe } = spec;
  const seed = spec.seed !== false;
  const del = spec.del !== false;
  const r = { t, seed: '-', read: '-', update: '-', del: '-', notes: spec.note || '' };

  // (a) SEED as B
  if (seed) {
    const { error } = await clientB.from(t).insert({ [owner]: B.uuid, ...(spec.seedExtra || {}) }).select();
    if (error) r.seed = error.code === '23505' ? 'exists' : `FAIL(${error.code || ''}:${(error.message || '').slice(0, 60)})`;
    else r.seed = 'ok';
  } else {
    // profiles: B's row auto-exists; confirm B can read its own.
    const { data } = await clientB.from(t).select('*').eq(owner, B.uuid);
    r.seed = data && data.length ? 'ok(auto)' : 'MISSING';
  }

  // (b) READ breach as A
  {
    const { data, error } = await clientA.from(t).select('*');
    if (error) {
      r.read = `PASS(denied:${error.code || ''})`;
    } else {
      const bOwned = (data || []).filter((row) => String(row?.[owner]) === B.uuid);
      const owners = new Set((data || []).map((row) => String(row?.[owner])));
      const foreign = [...owners].filter((o) => o !== A.uuid && o !== 'undefined');
      if (bOwned.length > 0) {
        r.read = `BREACH(sees ${bOwned.length} B-row)`;
        breaches.push({ t, op: 'READ', detail: `A read ${bOwned.length} row(s) owned by B; total visible=${data.length}, distinct foreign owners=${foreign.length}`, sample: JSON.stringify(bOwned[0]).slice(0, 200) });
        if (foreign.length > 1 || data.length > 5) r.notes = (r.notes ? r.notes + '; ' : '') + `RLS likely DISABLED (A sees ${data.length} rows / ${foreign.length} foreign owners)`;
      } else {
        r.read = `PASS(0 B-rows, A-visible=${data.length})`;
      }
    }
  }

  // (c) UPDATE breach as A (tamper a non-owner column on B's row)
  {
    const { data, error } = await clientA.from(t).update(probe).eq(owner, B.uuid).select();
    if (error) r.update = `PASS(denied:${error.code || ''})`;
    else if ((data || []).length > 0) {
      r.update = `BREACH(modified ${data.length})`;
      breaches.push({ t, op: 'UPDATE', detail: `A modified ${data.length} B-owned row(s) with ${JSON.stringify(probe)}`, sample: JSON.stringify(data[0]).slice(0, 200) });
    } else r.update = 'PASS(0 rows)';
  }

  // (d) DELETE breach as A (last, since it would remove the seed)
  if (del) {
    const { data, error } = await clientA.from(t).delete().eq(owner, B.uuid).select();
    if (error) r.del = `PASS(denied:${error.code || ''})`;
    else if ((data || []).length > 0) {
      r.del = `BREACH(deleted ${data.length})`;
      breaches.push({ t, op: 'DELETE', detail: `A deleted ${data.length} B-owned row(s)`, sample: JSON.stringify(data[0]).slice(0, 200) });
    } else r.del = 'PASS(0 rows)';
  } else {
    r.del = 'SKIP';
  }

  if (spec.social) r.notes = (r.notes ? r.notes + '; ' : '') + 'SOCIAL table — cross-user READ may be intentional; assess policy intent';
  rows.push(r);
  console.log(`  ${t.padEnd(24)} seed=${r.seed.padEnd(10)} read=${r.read.padEnd(22)} upd=${r.update.padEnd(20)} del=${r.del}`);
}

async function cleanup(clientB) {
  console.log('\n--- CLEANUP (B deletes its own seed rows) ---');
  for (const spec of TABLES) {
    if (spec.seed === false) { console.log(`  ${spec.t}: skipped (no seed / real row)`); continue; }
    const { data, error } = await clientB.from(spec.t).delete().eq(spec.owner, B.uuid).select();
    if (error) console.log(`  ${spec.t}: could not clean (${error.code || ''}: ${(error.message || '').slice(0, 50)})${spec.del === false ? ' [expected — no delete policy]' : ''}`);
    else console.log(`  ${spec.t}: deleted ${(data || []).length} row(s)`);
  }
}

(async () => {
  const clientA = mk();
  const clientB = mk();
  console.log('Logging in both test users…');
  await login(clientA, A);
  await login(clientB, B);
  console.log(`  A logged in: ${A.email} (${A.uuid})`);
  console.log(`  B logged in: ${B.email} (${B.uuid})\n`);

  console.log('=== PER-TABLE BREACH TEST (A attempting to reach B\'s data) ===');
  for (const spec of TABLES) {
    try { await testTable(spec, clientA, clientB); }
    catch (e) { console.log(`  ${spec.t}: SCRIPT ERROR — ${e?.message || e}`); rows.push({ t: spec.t, seed: 'err', read: 'err', update: 'err', del: 'err', notes: String(e?.message || e) }); }
  }

  await cleanup(clientB);

  // ── SUMMARY ────────────────────────────────────────────────────────────────
  console.log('\n========================= SUMMARY =========================');
  if (breaches.length === 0) {
    console.log('✅ NO BREACHES. User A could not read, update, or delete any of B\'s rows in any table.');
  } else {
    console.log(`🔴 ${breaches.length} BREACH(es) FOUND:`);
    for (const b of breaches) console.log(`   🔴 ${b.t} [${b.op}] — ${b.detail}\n       sample: ${b.sample}`);
  }
  console.log('\nPer-table results (B-seed | A-READ-B | A-UPDATE-B | A-DELETE-B):');
  console.log('table'.padEnd(24) + 'seed'.padEnd(11) + 'READ'.padEnd(23) + 'UPDATE'.padEnd(21) + 'DELETE');
  console.log('-'.repeat(95));
  for (const r of rows) console.log(r.t.padEnd(24) + r.seed.padEnd(11) + r.read.padEnd(23) + r.update.padEnd(21) + r.del + (r.notes ? `   « ${r.notes}` : ''));
  console.log('\nNote: SOCIAL tables (social_posts, post_comments, social_friends, dm_messages) may allow');
  console.log('cross-user reads BY DESIGN — a READ "BREACH" there needs policy-intent review, not auto-panic.');
})();
