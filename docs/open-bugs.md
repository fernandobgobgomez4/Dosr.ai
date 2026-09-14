# Open bugs and data integrity

> Reference detail split out of `CLAUDE.md` on 2026-09-14 to keep that file short.
> `CLAUDE.md` carries the rule; this file carries the working detail behind it.

> Work that needs *doing* belongs in the vault's `WIKI/Queue.md`. This file is the technical
> detail behind each item — what was verified, how, and what 'fixed' would look like.

## 🗄️ Data integrity & open bugs

- **Fixed 8/23:** `profiles` FK + 25 orphaned rows (backup `backup.orphaned_profiles_20260823`,
  droppable once confirmed). All 28 user-scoped tables cascade.
- **🔴 Open, native-only — the Android adaptive icon shipped BROKEN in 1.0.2.** Re-verified 9/13:
  `assets/images/android-icon-foreground.png` still has **no alpha channel**
  (`od -An -tu1 -j25 -N1` → `2`) and is still **byte-identical to `icon.png` and `icon-ios.png`**
  (md5 `8a42094e…`). No commit anywhere fixes it. Android masks the foreground to a
  circle/squircle, so an opaque full-bleed square gets cropped and the configured
  `backgroundImage` / `monochromeImage` layers never appear. Fix = RGBA foreground, mark inset to
  ~66% of the canvas, transparent elsewhere. **Needs a native build.**
- **Likely fixed, unverified by eye — the brand splash.** `ab7b051` is an ancestor of `2c9af38`,
  the commit 1.0.2 was built from, so build 16 / vc 9 should show the real splash rather than the
  stock Expo three-circles placeholder; `splash-icon.png` does carry alpha (`6`). **Look at a
  store install before closing this.**
- **Open, untested — the namespacing migration** (`cc420f0`, merged 9/13, unshipped). It copies
  rather than deletes, so flat legacy keys stay on disk and a wrong claim is recoverable by hand.
  Still: test it on a device with existing data before any production OTA.
- **Open:** `delete-account` never run in production (0 invocations). Apple 5.1.1(v). Test on a
  throwaway (with task #8's walkthrough).
- **✅ RESOLVED 8/25 — RC promo grants work.** The 8/24 failure was a stale pre-identity anonymous
  session. Fresh install + login → Pro appeared. **Comp rule:** grant before/right after signup;
  already-signed-in users need cold start or re-login. "Restore purchases → none found" is normal
  for promo grants.
- **Open, unverified — repeat `signUp()` on an unconfirmed email.** Decides whether a user who
  kills the app mid-signup (account created, handle not yet written) can recover. Either Supabase
  resends silently and returns `data.user.identities === []` (enumeration protection ON, the
  current default → user self-recovers), or it returns `User already registered` (OFF → real
  lockout, only the ignored email as a way back). Two minutes to test on a throwaway. The window
  is pre-existing and small — `feat/email-confirmation` was explicitly designed not to widen it —
  but the answer decides whether it needs a fix at all.
- **Known gap — confirming on another device.** Tapping the link on a laptop leaves the phone with
  no session and no way to notice: the foreground auto-refresh is gated on a session already
  existing (`SessionContext.tsx:1066`). Mitigated, not solved, by the "Already confirmed? Sign in"
  escape on both no-session surfaces.
- **Not a gap:** `social_posts.author_id` is `text` (denormalized display name).
- **Gotcha:** `information_schema` silently omits FKs referencing `auth.*` — use `pg_catalog`
  (query in the audit doc).

---
