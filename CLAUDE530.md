# DOSR-AI — Project Plan & Session Source of Truth

_Last updated: 2026-06-29. **Future Claude: read this file first**, then the latest dated handoff (`DOSR-HANDOFF-2026-06-25.md`) for fine-grained current state. This file now lives **in-repo at the git root** (`CLAUDE530.md`) and is versioned. Paths are relative to the RN app root `dosr-ai/dosr-ai/` unless noted. Outer git root: `C:\Users\Fernando\Desktop\dosr-ai`._

---

## Project Snapshot

DOSR-AI is a freemium peptide/compound + protocol tracking mobile app (~20 screens), React Native / Expo SDK 54 (expo-router · Reanimated · react-native-svg · gesture-handler · Supabase · AsyncStorage · RevenueCat · Sentry). Target: **iOS + Android**, EAS cloud builds. The old React web build (`dosr-ai/src/App.jsx`, ~19k lines) is **reference only — must NOT ship**. RN app root: `dosr-ai/dosr-ai/`.

**Current phase: launch-prep + verification.** All ~20 screens functionally built; Group A sync complete; RevenueCat paywall + gating done; RLS hardened (21/21); the **image-upload (Supabase Storage) feature is COMPLETE** (all 6 parts, committed, in the dev build); the **final app icon is wired**. Feature build-out is largely done — focus is now App-Store-risk fixes, the pending legal review, dashboard/deploy steps, and on-device verification. Founder is dedicating focused days to closing remaining launch work.

**Business entity:** DOSR AI LLC (NC single-member LLC; EIN obtained; D-U-N-S 145039500).

---

## Team & Working Style

- **Fernando** — solo founder; owns backend, auth, data, gating, infrastructure. Beginner-friendly: explain *what*/*why* in plain language, not just commands. One task at a time. Recon before build. Honest triage over manufactured urgency. Review-before-push. Auth-gated dashboards (Expo/Sentry/stores) he opens in his browser — never reconstruct via CLI.
- **Alex** (GitHub `ENVVader`) — cofounder, UI/visual work on separate branches. Gets work that's catalog-only or non-overlapping with Fernando's build files. Claude Code REPORTS not edits; verify findings (it hallucinates); track in Notion.
- **Two-environment workflow:** chat = decisions/strategy/prompts; Claude Code = execution. Claude Code prompts are paste-ready (exact paths, strings, watch-fors), show-diff-and-stop before commits.
- **One shared Samsung phone (relay):** whoever holds it does device work; the other does deviceless work.

---

## Branches & Git

- `master`, `feature/hardening` (Fernando backend), `feature/ui-polish` (Alex UI), **`integration`** (the merged ship-state, CURRENT working branch — pushed to origin). Merge commit `7ac2102`, tsc clean.
- Build/screenshot from `integration`, NOT `feature/ui-polish` (stale pre-merge).
- Recent commits on `integration` (launch-prep batch, pushed; HEAD `0bd263e`): bloodwork consent (`efe24f4`), Social gating (`4ad6ffb` → **superseded** by the placeholder `0bd263e`), live RC prices (`0526a32`), interaction reframe (`771cafa`), username unique 0020 (`68662a7`), Sentry source-maps (`99dfce8`), platform-specific RC keys (`7e9250c`), final app icon (`a0020fd`), Social "coming soon" placeholder (`0bd263e`).
- Hard-won git lessons: `git diff` between branches can mislead — use `git grep`/`git log`. Verify branch before creating/editing files.

---

## ✅ Image Upload Feature (Supabase Storage) — COMPLETE (v1)

Done across all 6 parts (committed, in the dev build). Images previously saved only local `file://` paths → broke cross-device + reinstall (product gap + App Store risk); now they upload to private Storage and render via signed URLs.

**Surfaces wired:** avatar, DM image, social posts (array), progress photos. Bloodwork = OCR-only (separate path; ships v1 — see Bloodwork Scanner). Food = barcode scanner, out of scope.

**Locked decisions (reference):** private `user-images` bucket; per-user-folder RLS (`foldername[1]=auth.uid()`); compress 1200px/q0.7 JPEG (`expo-image-manipulator`); read bytes via v19 File API; store the Storage PATH in DB + mint signed URLs on display (`components/SignedImage.tsx`); upload-once detection (a `dataUrl` with no `://` = already uploaded); collision-proof filenames (random suffix).

**Shipped:** bucket + RLS (live; captured as migration `0019`); `lib/storageUploads.ts` helper; `progress_photos` table (`0017` + unique `0018`) with `pull/pushProgressPhotos` (upload-once, no-orphan); wired into all 4 handlers; display sites switched to `SignedImage`; Storage cleanup in the `delete-account` function.

**Verify-at-next-build:** confirm upload + signed-URL render on a real dev build (the `user-images` bucket + RLS exist live).

---

## Launch Blockers (current)

- [x] Bundle ID / package set (`com.dosrai.app`)
- [x] `eas.json` with build profiles (+ Sentry preview fix, RevenueCat guard)
- [x] RevenueCat installed/initialized, paywall + gating done — now LIVE prices (no hardcoded `$`)
- [x] Crash reporting (Sentry) wired — **source-map upload now configured** (see Confirmed Done)
- [x] RLS audit (21/21) + profiles policies captured
- [x] **Image upload feature** — COMPLETE (all 6 parts, in dev build)
- [x] **Bloodwork scanner** — DEPLOYED + consent-gated; **ships v1** (moved out of v1.1 — see below)
- [x] **Account-deletion Edge Function** — built + deployed (`delete-account` — see below)
- [x] **AI consent** — RESOLVED: AI Coach is on-device (sends nothing to Anthropic); the scanner consent modal + corrected privacy disclosure cover the only Anthropic data path (see AI Consent below)
- [x] **Username uniqueness** — DB unique index (`0020`) **applied live (confirmed)** + 23505 handling
- [x] **App icon** — final design wired (base `icon.png` + iOS flat-corners `icon-ios.png` + Android adaptive bg → `#000000`); see App Icon below
- [ ] **⚖️ LEGAL REVIEW — interaction feature (pre-submission, do not skip):** a lawyer must sign off before store submission on (a) whether the retained life-threatening safety intervals (PDE5/nitrate timing, SJW/SSRI washout) are acceptable, and (b) whether dose-specificity may be reintroduced post-launch. See Interaction Feature below.
- [ ] **Data export** (CSV/JSON) gating — done in merge; verify functional
- [ ] Real RevenueCat `goog_`/`appl_` keys — platform-key handling now **scaffolded** (paste 2 strings, no code change; see RevenueCat)

---

## Account-Deletion Edge Function — DONE (built + deployed)

`delete-account` is built and deployed. **The earlier design was WRONG** — it is NOT 24 tables + inter-table SET-NULL FKs + manual child→parent ordering. Reality (per the 2026-06-25 handoff): **21 `user_id` tables + `profiles`, ALL cascade from `auth.users` on delete, with ZERO inter-table FKs — so deletion order does not matter; the cascade handles every table row.** The function does only what the cascade can't: **Storage objects FIRST** (the user's `{uid}/` folder in `user-images`), then **`auth.admin.deleteUser` LAST** (which cascades all tables incl. `profiles`). Runs server-side with service_role; **uid is derived from the verified JWT** (never a request-body param). Invoked from the client account/EditProfile screen.

---

## Bloodwork Scanner — SHIPS v1 (deployed + consented)

Moved OUT of v1.1. The `scan-bloodwork` Edge Function is **DEPLOYED** (it was never actually deployed before, despite older notes); `ANTHROPIC_API_KEY` is set as a Supabase secret; model id `claude-sonnet-4-6`. The result path (parse → review/edit → save to `bloodwork_draws`) was confirmed **fully built**. Gated behind a **consent modal** in `components/BloodworkUploadSheet.tsx`: a persisted flag `bloodworkScanConsent` requires an explicit "I Agree" before any lab image is sent. So the scanner ships in v1 — consented and disclosed (privacy §5.2/§7). It sends the **lab image only** (no name/demographics/history) to Anthropic via the Edge Function, server-side.

---

## AI Consent & the Anthropic Data Path (resolved)

The old "AI consent modal" blocker assumed the **AI Coach** sends data to Anthropic — that was WRONG. The Coach is **on-device** (`buildCoachReply`, `lib/coachReply.ts`) and sends **nothing** to Anthropic in v1, so no consent screen is needed for it. The **only** Anthropic data path is the **bloodwork scanner**, covered by its own consent modal + the corrected privacy disclosure. Net: consent RESOLVED for the coach, SATISFIED for the scanner. (A guard-rail comment in `lib/coachReply.ts` flags that if a real Anthropic call is ever wired into the Coach, an AI-consent modal becomes required first.)

---

## Interaction Feature — Educational Reframe (LOCKED) + ⚖️ legal review pending

The interaction counters/recommendations were reframed from **PRESCRIPTIVE** (specific drug doses) to **EDUCATIONAL**: compound names + mechanisms kept, specific doses stripped, provider-referral framing added. **Two life-threatening safety intervals deliberately RETAINED:** PDE5/nitrate timing, and SJW/SSRI washout. A disclaimer was added to `InteractionsView`, and the "Recommended Counters" header renamed to **"Commonly Paired Compounds."** Files: `lib/interactions.ts`, `components/InteractionsView.tsx`. LOCKED decision. **⚖️ Pending legal review before submission** (see Launch Blockers): (a) are the retained safety intervals acceptable; (b) can dose-specificity be reintroduced post-launch.

---

## Feature Flags (don't confuse these)

- **`SOCIAL_ENABLED`** (`lib/featureFlags.ts`, `= false`) — gates the **real Social feature**: feed, composer, DM threads. **⚠️ SAFETY INVARIANT: the real feed/composer/DMs render ONLY when `SOCIAL_ENABLED === true`. It MUST stay `false` until UGC moderation infra exists — do NOT flip it to "turn Social on" or to make the entry visible.** When false, the feed/discover/messages/templates render path in `app/(tabs)/social.tsx` is dead code.
- **`SOCIAL_PLACEHOLDER`** (`lib/featureFlags.ts`, `= true`) — **NEW.** Controls only the **visible "coming soon" entry**, decoupled from the real feature. The Social bottom-tab route (`app/(tabs)/_layout.tsx`) + nav button (`components/TabBar.tsx`) show when `SOCIAL_ENABLED || SOCIAL_PLACEHOLDER`; `social.tsx` returns the standalone `components/SocialComingSoon.tsx` (a pure presentational screen that **imports NOTHING from the feed** — no `useAppData`, no feed/composer/DM components) when `!SOCIAL_ENABLED && SOCIAL_PLACEHOLDER`. It can NEVER cause the real feed to render. **DM deep-routes (`app/message/[id].tsx`) still redirect home** (unchanged — a "coming soon" on a specific thread is meaningless, and DMs are only reachable from inside the live feed). To fully turn Social on later you must build UGC moderation, then set `SOCIAL_ENABLED = true` (NOT just the placeholder).
- **`SOCIAL_SHARE_ENABLED`** (`app/more/progress.tsx`, `= false`) — narrowly hides **only the progress-photo "share" button**. Distinct from the above. (Also `FEMALE_BODY_READY = false` in `more/sites.tsx`.)

---

## App Icon — DONE (final design wired)

The draft icon (blue mark on light-blue, with construction guidelines baked in) was replaced with the **final brand design: green aperture on black** (brand colors white / black / green). In `app.json`:
- `expo.icon` → `./assets/images/icon.png` (clean file swapped in).
- **NEW `expo.ios.icon` → `./assets/images/icon-ios.png`** — flat, full-bleed, opaque; iOS rounds the corners itself.
- `android.adaptiveIcon.foregroundImage` → clean `android-icon-foreground.png`.
- **`android.adaptiveIcon.backgroundColor` corrected `#E6F4FE` (mistaken Expo-template light-blue) → `#000000`** (brand black).
- All source is flat (no pre-rounding — the OS rounds).

**Polish-later (verify at the next native/EAS build — icon changes don't show in Expo Go or JS reload):**
- `android-icon-monochrome.png` is **still the old art**.
- The Android adaptive safe-zone (~66%) may crop the full-bleed design — verify on device.
- **`splash-icon.png` is still a guides placeholder** (a SEPARATE pre-launch item — not the icon; splash uses its own file).

---

## Supabase Schema — State

- Client `lib/supabase.ts` ✅ (URL + anon key hardcoded; web-aware). Auth: email/password ✅; Apple/Google OAuth deferred. Deep link `dosrai://` ✅.
- Migrations `0001`–`0020` applied (`0017` progress_photos, `0018` progress_photos unique, `0019` user-images Storage policies, `0020` username unique index — **all applied live, confirmed**; `0016` = profiles RLS docs, idempotent).
- **21 tables carry `user_id`** + `profiles` keyed on `id` (= auth uid); RLS verified 21/21 (audited core). **All cascade from `auth.users` on delete; there are NO inter-table FKs** (the earlier injection_logs→stacks / progress_measurements→cycles / SET-NULL description was incorrect). `username` has a case-insensitive unique index (`0020`), applied live; `profileSync.ts` handles the `23505` unique-violation on push.
- Storage: private bucket `user-images` + 4 per-user-folder RLS policies (live).
- Not built: `ai_coach_messages` (AI coach local-only for v1), `cycles` cloud sync (local-only).

---

## RevenueCat (locked)

Monthly $9.99 · Annual $79.99 — **prices pulled LIVE from RevenueCat `priceString`** (no hardcoded `$`); old "save 33% / $6.66/mo" badge **REMOVED**; **trial length derived from `introPrice`** (not a hardcoded "7-day"). Entitlement **`Dosr.ai Pro`** (period + capital P) · 14-day comeback offer. Free vs Pro tiers + gating UX = LOCKED, do not relitigate.

**Platform-specific keys (scaffolded for the real-key swap):** `app.json.extra` now holds `revenueCatApiKeyIos` + `revenueCatApiKeyAndroid` (both = the test key `test_dnGCvpPUGemqfAdAvPNrPrxPSny` for now) alongside the original `revenueCatApiKey` fallback. `RevenueCatContext` resolves the key by `Platform.OS` (iOS → ios field, else → android field, `?? revenueCatApiKey`). Guard `isTestKeyInRelease` (test_ prefix + `!__DEV__`) degrades to free-tier and **self-clears** with a real key.

**Swap at submission (config-only, NO code change):** set `revenueCatApiKeyIos` → real `appl_…` and `revenueCatApiKeyAndroid` → real `goog_…`. (Don't blank a field — `??` only falls back on null/undefined, not `""`.)

**Dashboard verification when configuring real products (silent-failure risks):** entitlement spelled EXACTLY `Dosr.ai Pro`; a **Current offering** designated; packages in the **standard Annual/Monthly slots** (`$rc_annual` / `$rc_monthly`), not custom ids (else `offering.annual`/`.monthly` come back null → no prices / "not loaded").

**Known issue:** on Android `introPrice` is often null (free trials live in `subscriptionOptions`) → trial text falls back to no-trial display; improve via `subscriptionOptions` in v1.1, verify on real keys.

---

## Store Accounts (waiting on others)

- **Apple Developer enrollment** — verification **COMPLETED 2026-06-23** (prior rate-limit/email-lag issues resolved). **Now waiting on Apple's response.** Org enrollment for DOSR AI LLC, $99/yr. Not needed for iOS dev-build on personal device.
- **Google Play Console** — created as Organization (Dev ID 8572002797071297410); waiting on Google doc review → phone verification. DNS TXT on dosrai.com for Search Console — never delete.

---

## Device Testing (next big chapter, phone-gated)

Preview build `4f85700` (Sentry + RevenueCat fixes) — check `https://expo.dev/accounts/nando_talkz-19/projects/dosr-ai/builds`. Tier 1 (free-tier mode, any Android), Tier 2 (purchase flow, needs dev build via `npx expo start --tunnel`), Tier 3 (real purchases, blocked on Google + real keys). iPhone dev build possible without paid Apple account (free personal ID + device registration). NOTE: the new icon + native config land only on a fresh dev/preview build — verify the iOS rounded result + Android black adaptive plate there.

---

## Legal / Store Listing

- Legal docs live (GitHub Pages, `Dosr-ai-legal`, accuracy commit `1292d68`): privacy-policy, terms-of-service, Medical-disclaimer. Privacy accurate (Sentry present-tense + §5.6, CSV/JSON-only export, no PDF claim). **§5.2 + §7 corrected:** the AI *Coach* sends nothing to Anthropic (on-device); the **bloodwork scanner** is the only Anthropic data path — it sends the **lab image only** (no name/demographics/history) via the Edge Function, server-side. Contact: dosr.llc@gmail.com.
- Listing pre-drafts: App name DOSR-AI; iOS subtitle "Track. Stack. Optimize."; category Health & Fitness (NOT Medical — avoid medical claims in copy); privacy/terms URLs set. Icon: **DONE** — green aperture on black, wired into app.json incl. the iOS flat-corners variant (see App Icon).

---

## Deferred to v1.1 (NOT on v1 path)

AI-coach cloud sync; female body SVG (`FEMALE_BODY_READY=false` — `female-body.svg` is a raw Inkscape illustration, not a normalized flat silhouette, and has no back view, so it needs real conversion work; `FIGURE.female` still aliases the male paths); **Social real feed + DMs** (gated `SOCIAL_ENABLED=false`; the visible Social entry now shows a "coming soon" placeholder via `SOCIAL_PLACEHOLDER=true` — see Feature Flags; un-gating requires UGC moderation infra first); social-photo sharing (`SOCIAL_SHARE_ENABLED=false`); **friendly username-availability pre-check** (needs an RLS-safe SECURITY DEFINER RPC — build alongside Social un-gating; the DB unique index already enforces uniqueness in v1); cycles cloud sync; visual polish bundle (mascot/streak animations, gradient buttons); Edit Profile retake-tutorial; CSV compound import; Group B/C/D (broader Storage, Realtime, OAuth). _(Moved OUT to v1: the bloodwork scanner is now deployed + shipping; Sentry source-maps are now configured — see Confirmed Done.)_

---

## Confirmed Done (skip in audits)

Privacy/Terms/Medical docs live · all ~20 screens · Group A sync · RevenueCat install+paywall+gating (now **LIVE prices**, no hardcoded `$`) · the big merge (`7ac2102`) · Sentry wiring **+ source-map upload configured** (app.json org/project `dosr-ai-llc-oc`/`react-native`, metro `getSentryExpoConfig` Debug-IDs, `SENTRY_AUTH_TOKEN` EAS secret @ production scope; preview keeps `SENTRY_DISABLE_AUTO_UPLOAD=true`) · RLS audit 21/21 + harness · profiles RLS migration 0016 · scanner model-id fix · **image-upload feature COMPLETE (all 6 parts)** · **bloodwork scanner DEPLOYED + consent-gated (ships v1)** · **account-deletion Edge Function built + deployed** · **interaction feature reframed educational** · **username uniqueness via DB index (`0020`, applied live)** · **final app icon wired** (green aperture on black + iOS `icon-ios.png` + adaptive bg `#000000`) · **Social "coming soon" placeholder** (`SOCIAL_PLACEHOLDER=true`; real feed stays gated off) · **RevenueCat platform-specific keys scaffolded** (`appl_`/`goog_` paste-ready).

---

## Session Protocol

1. Read this file + the latest dated handoff first. 2. Don't re-audit Confirmed Done. 3. Don't relitigate locked decisions (pricing, gating, paywall UX, entitlement name, ownership, image-feature decisions). 4. Recon before build; verify branch before creating/editing files. 5. Keep this file + handoffs current. 6. For LLC/tax/equity: framework only, recommend CPA/attorney. 7. **Never flip `SOCIAL_ENABLED` to true without UGC moderation infra** — it exposes the real feed/DMs (see Feature Flags).
