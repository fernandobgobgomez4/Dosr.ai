# DOSR-AI — Project Plan & Session Source of Truth

_Last updated: **2026-09-13 (recon session — the 1.0.2 native pair was BUILT 9/1 and this file
never recorded it; the 9/7 spelling OTA reached only those two runtimes; SIX live runtimes now,
not four; two JS-only fixes merged to `integration` and shipped to nobody; reconciled against
Faro's vault, which was ahead on several points. **9/14: Fernando confirmed 1.0.2 released to both
stores.**)**. **Future
Claude/session: read this file first — then check the lane note below.** It supersedes the
2026-08-18 revision throughout, and `claude/DOSR-AI-Handoff-2026-08-22.md` where they differ. Paths
are relative to the RN app root `dosr-ai/dosr-ai/` unless noted. Outer git root:
`C:\Users\Fernando\Desktop\dosr-ai`._

> ⚠️ **The `claude/…` paths in this file are not repo files and never were.** Verified 9/13: no
> `claude/` directory has ever been tracked in **any** of this repo's 25 local+remote refs, it is
> not in `.gitignore`, and none exists anywhere on the machine. Those documents live in the **chat
> lane** (Claude.ai project files); this file described them with repo-relative paths, which made
> them look like something a session could open. **Nothing was lost to a sync failure** — look for
> them where they were written. Earlier revisions of this warning called them "lost"; that was
> wrong.
>
> **The real second source of truth is the vault.** `C:\Users\Fernando\Documents\claude-brain` —
> its own git repo (`github.com/fernandobgobgomez4/claude-brain`, branch `master`), Obsidian root,
> and **Faro's single source of truth**. It carries live Dosr pages that this file does not:
> `WIKI/Dosr-AI/` (incl. `Organic-Marketing.md` + `Content-Ideas.md` — what the marketing lane
> actually runs on, and the real home of the "MARKETING-LANE" pointer below), `WIKI/Queue.md` (the
> shared Faro/desk work queue), `WIKI/Dosr-AI/Doc-Drift.md` (the standing ledger of exactly this
> failure mode), and `MEMORY/week.md` + `MEMORY/core.md`, which Faro loads on every prompt.
> **The vault is frequently AHEAD of this file** — on 9/13 it already knew the next version is
> 1.0.3 and that Alex owns the adaptive icon. **Check it before trusting a status line here.**

## 🔀 SESSION LANES (agreed 8/25)

Fernando runs two parallel session lanes. **If this session is for marketing/content work, stop
here and read `claude/MARKETING-LANE.md` instead — it is that lane's source of truth.** This file
(CLAUDE.md) is the **APP/OPS LANE**: app repo, OTA/EAS, Supabase, store consoles, 1.0.2, bugs,
activation, pricing. One owner per doc: the marketing lane maintains `MARKETING-LANE.md`,
`marketing-content-playbook.md`, and `content-calendar-*.md`; this lane maintains CLAUDE.md and
engineering docs. Cross-lane needs live in MARKETING-LANE.md's "Handoffs" section. Ambiguous
session? Ask Fernando which lane this is.

---

## 🚀 Current phase: **LIVE — POST-LAUNCH, PRE-REVENUE**

| Surface | State |
|---|---|
| iOS App Store | **1.0.2 LIVE** (build 16, built 9/1, **released — confirmed by Fernando 9/14**). Previous: 1.0.1 build 13, Tour v2, 4 screenshots. |
| Google Play | **1.0.2 LIVE** (versionCode 9, built 9/1, **released — confirmed by Fernando 9/14**), 177 countries. Previous: versionCode 6 on the 1.0.0 runtime. |
| OTA | Last publish **9/7 — the DOSR-AI spelling fix, to the two 1.0.2 runtimes ONLY**. Before it: email confirmation 9/1, composer 8/25, both to the four legacy runtimes. **1.0.2 did not retire the old four — it added two. Six live runtimes.** |
| Merged, NOT shipped | Two JS-only fixes have sat on `integration` since 9/13 and have reached **nobody**: per-account storage namespacing (`cc420f0`) and the numeric-input fix (`7b3240a`). |
| Users | **37 accounts — 30 had NEVER confirmed their email.** The prompt that fixes this went live 9/1; **re-measure before quoting any activation number.** ~25 organic (store search only). **0 paying.** |
| Coach | Works in production. Tuned prompt live. |
| Entitlements | Deployed in **shadow mode** — both enforce flags OFF, logs accumulating. **Promo-grant flow verified working 8/25.** |
| Email | Resend + `mail.dosrai.com` verified and delivering (lifecycle emails not yet built). |
| dosrai.com | **Rebuilt 8/23-24 and live** — interactive site, keyword title tag, compliance-safe copy, og.png. Separate repo — see gotchas. Marketing lane owns its content. |
| Small Business Program | Submitted 8/17, awaiting Apple's approval email. |

DOSR-AI is a freemium peptide/compound + protocol tracking mobile app (~20 screens), React Native /
Expo SDK 54 (expo-router · Reanimated · react-native-svg · gesture-handler · Supabase · AsyncStorage
· RevenueCat · Sentry). The old React web build (`dosr-ai/src/App.jsx`) is **reference only — must
NOT ship**. **Business entity:** DOSR AI LLC (NC single-member LLC; EIN obtained; D-U-N-S 145039500).

---

## 🆕 RECORDED 2026-09-13 — the 1.0.2 native pair (9/1) and the spelling OTA (9/7)

**Reconstructed from EAS, not from memory — this file had no record of any of it.** That is the
lesson, and it now sits in the Session Protocol: git tells you what was *committed*; **only EAS
tells you what was *built* or *published*.** A doc that says "not shipped" proves nothing.

**The 1.0.2 native build pair exists.** Cut 9/1 from `2c9af38`:

| Build | Platform | Version | Runtime | Status |
|---|---|---|---|---|
| 16 | iOS | 1.0.2 | `0b28936ff1…` | `FINISHED` |
| 9 | Android | 1.0.2 | `4f22459fa5…` | `FINISHED` |

Builds 15 / 8 errored first; 16 / 9 are the good pair. **Both were released to both stores —
Fernando confirmed 9/14.** So 1.0.2 is the version new installs and store updates receive, and the
four legacy runtimes are now a **shrinking tail**, not a standing audience.

**What rode that build:** the RevenueCat bump to **10.8.1** (`8ecb1e3`, clears the Play flag on
10.6.0 — **that deadline is met**), the version bump (`22f83cd`), the babel-preset-expo pin
(`2c9af38`), and — because `ab7b051` is an ancestor of it — **the brand splash asset**. The
Android adaptive icon was **not** fixed and shipped broken; see open bugs.

**9/7 — the DOSR-AI spelling OTA.** `a32adeb`, merged to **`master`** as `d5dbd59`. Every visible
string read "DOSR.AI" or "Dosr.ai" — disclaimer, onboarding welcome, both age gates, sign-in,
reset-password, the compound-request email, the settings upgrade label, and the wordmark itself.
All now read **DOSR-AI**, wordmark keeping its two-tone look with "-AI" in the accent color.
Deliberately untouched: the RevenueCat entitlement ID `Dosr.ai Pro` (a locked identifier for live
subscribers, not display copy) and a Referer URL. **Published to the two 1.0.2 runtimes only** —
groups `65f81d39` (iOS) and `d8bc118c` (Android). **The four legacy runtimes never got it and
still show the old spelling.**

**9/13 — merged, shipped to nobody.** `integration` was fast-forwarded to `master` (it had fallen
5 behind), then two branches were rebased onto it and squash-merged:

- **`cc420f0` — per-account storage namespacing.** AsyncStorage was never scoped by user, so a
  second account on the same device inherited the first's doses, protocols and demographics.
  Field-confirmed 8/31. It became a **cloud-corruption risk** rather than a display quirk once the
  9/1 confirmation fix started pushing local state up the moment a new account confirms. All 34
  fields now key on `${key}:${userId}`; `lib/dataMigration.ts` claims pre-namespacing data once,
  by copy, never deleting, so a wrong claim is recoverable by hand.
- **`7b3240a` — onboarding / About You numeric inputs.** One root cause in two files: parsing and
  clamping on every keystroke instead of on blur. kg/cm decimals were unenterable; the About You
  sheet snapped back to defaults mid-typing. Shared logic extracted to `lib/numericField.ts`.

---

## ✅ SHIPPED 2026-09-01 — email confirmation, OTA to the four legacy runtimes

**Diagnosis.** 30 of 37 accounts never confirmed. Resend delivers fine (13/14; the bounce and
suppression are Fernando's own addresses). Users ignore the email because **nothing in the app
ever asked** — and the one prompt that existed could not reach them: `VerifyEmailBanner` opened
with `if (!session ...) return null`, and a signup pending confirmation has **no session**, so the
banner was invisible to exactly the cohort it was written for. Signup also never stored the
address, so no surface could name the inbox or call `resend()` (which needs no session, just the
string).

**Consequence, and the reason the activation numbers understate reality:** with no session,
`userId` is null (`lib/SessionContext.tsx:313`) and every sync effect early-returns, so an
unconfirmed user's data never reaches Supabase. `dose_logs` cannot see them. Their data is NOT
lost — when a session finally lands, the pull effect merges local with cloud and the `''` snapshot
sentinel pushes local-only rows up (`SessionContext.tsx:454-463`). Verified per type; three
deviate (`demographics` cloud-wins on a populated row, `settings` has no `localOnly`,
`nutritionPrefs` water is same-day by design), none of which lose data when the cloud row is
ABSENT — `pullDemographics` uses `.maybeSingle()`, so no row is not an error.

**What shipped** (squash-merged as `a7b8d4e`): signup persists `dosr_pendingEmail`;
the confirm prompt lives at a new `/verify-email` route reached from **onboarding completion**;
`VerifyEmailBanner` handles three states — session+unconfirmed, no-session+stored address, and
**no-session+no address, which is every pre-existing account** and therefore the state that
actually matters; resend cooldown persisted as `dosr_lastConfirmSentAt`; `auth-callback` shows a
brief "You're confirmed" success state; both no-session surfaces offer "Already confirmed? Sign in".

**Why the prompt is after onboarding, not inside sign-up — do not "fix" this.** Between `signUp()`
and the step-1 handle write, the device holds an account with no session and no username, which
the startup gate reads as unauthenticated. Any screen inserted there widens a window where killing
the app strands the user with an account they cannot sign into. `app/_layout.tsx` was NOT touched.

**One pre-existing bug fixed in the same squash — do not regress it.** `auth-callback`'s 8s
timeout branch was `{timedOut ? (`, unguarded, and it outranks the success state in the ternary
chain. The new 1600ms `CONFIRMED_DWELL_MS` widened the window where the timer fires mid-dwell from
250ms to 1600ms — so a session landing in that band would overwrite "You're confirmed" with
**"Link expired"** while the user read it, on a confirmation that had just succeeded. Now
`{!session && timedOut ? (`. `!session` is the right guard, not `!showConfirmed`: a session
existing at all means the callback did its job and the effect is already routing away.

**Ship record (9/1).** Squash merge `a7b8d4e` on `integration`, pushed; snapshot
`backup/integration-2026-08-31`. The four-runtime dance ran clean a second time — 4/4 exact
fingerprint matches, nothing published on a mismatch, nothing from the dance committed, tree
verified empty afterwards:

| Runtime | Platform | Version | Update group ID |
|---|---|---|---|
| `dcd5c6e8…` | iOS | 1.0.1 | `4dbeaa7d-73b5-42ce-9695-61dafa745ba1` |
| `b631334f…` | Android | 1.0.1 | `f54f9eec-55a0-4ebd-b9ff-bec7fbc13c87` |
| `1290042160…` | iOS | 1.0.0 | `638289a5-56b7-4b7c-bfd9-e8350bc53f88` |
| `a5a1e511…` | Android | 1.0.0 | `ef220af4-62e8-4425-8afd-b6d80cd5a156` |

**Verified before merge:** state (c) on device — the generic banner renders for an account with no
stored email, taps through to the email input, and "I'll do this later" works. That was the gate.

**Still unverified on device, worth a pass when convenient:** (1) fresh signup → onboarding →
`/verify-email`; (2) kill on `/verify-email`, relaunch → Home, banner state (b), countdown intact
(this is what the persisted `dosr_lastConfirmSentAt` exists for); (3) tap a real link → success
state → Home, banner gone. **And confirm the OTA actually lands** — force-quit and relaunch a
couple of times, as with the 8/25 ship. Publishing is not receiving.

---

## ✅ SHIPPED 2026-08-25 — the in-flight OTA batch (was "NOW №1" since 8/22)

**What shipped, OTA, to all four production runtimes:** the chat-composer fix (`6d6d125`). The
dormant flame shipped **byte-identical to production** — all flame redesign attempts reverted in
`2319e47` after recon confirmed only two flame commits existed (`af5c5ba` ember, `88b3b86`
line-art), both confined to `components/StreakFlame.tsx`.

### 🖼️ CORRECTION 8/31 — the brand splash did NOT ship, and no OTA can ship it

This section previously claimed the "new brand splash/assets" went out on 8/25. **They did not.**
Two independent reasons, both permanent:

1. **`splash-icon.png` is a native asset.** The `expo-splash-screen` plugin compiles it into the
   binary at build time (iOS launch storyboard, Android drawable). `eas update` replaces the JS
   bundle; it cannot touch the native launch screen. **Only a native build fixes this.**
2. **The dance deliberately reverts it.** The procedure's first step is
   `git checkout ab7b051^ -- assets/images/` — restoring the *placeholder* in the working tree so
   the fingerprint matches the live runtimes. Correct and necessary, but it means every OTA
   payload carries the old asset by design.

**What users on builds 9 / 13 / Play v6 actually see today:** the stock Expo template
`splash-icon.png` — three concentric circles over a grid of horizontal and vertical lines, light
gray on the black splash background, which reads as a broken render — followed by the JS
`components/Splash.tsx` overlay (animated `DosrLogo` + wordmark, untouched since `e4589ce`). The
brand mark only appears on the *second* screen. Fernando flagged this independently 8/31 as a
1.0.2 priority; the fix is committed (`ab7b051`, ancestor of `integration`) and rides 1.0.2
automatically. **Do not mark it done until a native build ships.**

**General rule this establishes:** splash, app icons, adaptive-icon layers, and anything under
`expo-splash-screen` / `android.adaptiveIcon` / `ios.icon` are **native-only**. Committing them
changes the fingerprint (which is *why* the four runtimes forked) but never reaches an existing
install.

**Second native-only bug, verified the same pass — the Android adaptive icon is broken.** The old
basket item "verify `android-icon-foreground` alpha" is now answered: it has **no alpha channel**,
and it is **byte-identical to `icon.png`** (md5 `8a42094e`, as is `icon-ios.png`). Android masks
the foreground layer to a circle/squircle, so an opaque full-bleed square gets cropped and the
`backgroundImage` + `monochromeImage` layers configured in `app.json` are never visible. Fix =
an RGBA foreground, mark inset to ~66% of the canvas, transparent everywhere else. Native-only,
so it lands in the same 1.0.2 build. Alpha check for any asset:
`od -An -tu1 -j25 -N1 file.png` → `6` = RGBA, `2` = RGB/no alpha.

**The dance executed cleanly:** fingerprint checks matched 4/4; publish #1 at 1.0.1 (iOS
`dcd5c6e8…` group `33aeb59d`, Android `b631334f…` group `565661b3`); publish #2 with working-tree
version flip to 1.0.0 (iOS `1290042160…` group `01a381fb`, Android `a5a1e511…` group `8bf54ea0`);
tree cleaned, nothing extra committed. Snapshot `backup/integration-2026-08-25` pushed.

**Field-verified same day:** fresh App Store reinstall pulled the update; Pro entitlement flow
worked on login. **Residue:** the `development` channel's latest entry (8/24) still carries the
rejected line-art flame — superseded by the next dev publish.

### 🅿️ The dormant flame — parked, with the lesson learned

7+ styling attempts failed. **Likely root cause: the `OUTER_FLAME`/`INNER_FLAME` path data
itself.** When resumed: replace the paths with a professionally drawn flame (licensed icon set or
one-time Figma draw; NOT SF Symbols — Android). State machinery stays; only the two path constants
change. Fernando explicitly deferred — do not resurface as urgent.

---

## ⚠️ THE FINGERPRINT SITUATION (read before ANY production `eas update`)

**Rewritten 9/13 — the dance is no longer the default path.** `runtimeVersion.policy: fingerprint`
means any native-affecting change forks a new runtime, and an `eas update` reaches only installs
whose fingerprint matches **exactly**. The 1.0.2 pair added two runtimes without retiring the four
older ones, so **six are live**:

| Live runtime | Platform | Version | Reached by a plain `eas update`? |
|---|---|---|---|
| `0b28936ff1…` | iOS | **1.0.2 (build 16)** | **YES — matches `integration` HEAD** |
| `4f22459fa5…` | Android | **1.0.2 (vc 9)** | **YES — matches `integration` HEAD** |
| `dcd5c6e8…` | iOS | 1.0.1 (build 13) | no — dance only |
| `b631334f…` | Android | 1.0.1 (vc 7) | no — dance only |
| `1290042160…` | iOS | 1.0.0 | no — dance only |
| `a5a1e511…` | Android | 1.0.0 (Play v6) | no — dance only |

**Verified 9/13:** `npx expo-updates fingerprint:generate` on a clean `integration` returns
`0b28936ff1f32b63d6a665434e256858863ac91d` (iOS) and `4f22459fa5fd494b9fc574294cb8a457b163ab50`
(Android) — character-for-character the 1.0.2 build runtimes. **So a plain `eas update --branch
production` from clean `integration` reaches 1.0.2 users with no dance at all.** That is how the
9/7 spelling fix shipped.

**The dance still exists, for the legacy four only:** `git checkout ab7b051^ -- assets/images/` in
the working tree → fingerprint-check (`npx expo-updates fingerprint:generate`, expect the 1.0.1
pair) → publish → flip `app.json` to 1.0.0 (working tree only) → fingerprint-check (expect the
1.0.0 pair) → publish → restore tree → verify via `eas update:list`. Ran clean 8/25 and 9/1, 4/4
both times. **Never publish on a mismatch; never commit the flip or the asset restore.**

**Decide per ship whether the legacy four are worth it — and the case for dropping them got
stronger on 9/14**, when 1.0.2 was confirmed live on both stores. Every install that updates moves
to a 1.0.2 runtime, so the legacy four only hold users who have not updated since ~8/20. They
already missed the 9/7 spelling fix. The dance doubles the work and the risk on every ship.
**Fernando's call, not a standing rule** — the procedure above stays in force until he retires it.

**Dev channel is exempt, but stale:** the newest dev build (build 14, 8/22) sits on the 1.0.1-era
fingerprint `f609d1c0…`. **A fresh dev build is required before testing anything on today's
`integration`.**

---

## 💰 Pricing — decision state (8/25)

**$9.99/mo · $79.99/yr · 1-week free trial** · entitlement `Dosr.ai Pro`.

**Weekly ($2.99/wk) considered 8/25 and HELD:** $2.99×52 = $155/yr (+30% vs monthly, ~2× annual) —
lowers the sticker, not the price; mismatches 8-week-cycle product rhythm; 52 receipts/yr;
review-bait. ~Zero users have ever reached the paywall (9 `ai_usage` rows ever) so price changes
teach nothing yet; the FREE TRIAL is the affordability answer and is currently invisible.
**Revisit trigger:** real paywall traffic converting poorly → surface trial louder → emphasize
annual → lower monthly → weekly last. Mechanics: adding weekly SKU ≈ half day + IAP review;
changing existing prices with 0 subs = minutes.

---

## 📉 ACTIVATION, NOT CONVERSION (drives the roadmap)

8/23 measurements (`claude/data-integrity-audit-2026-08-23.md`): 34 accounts · 7 active-30d · 4
active-7d · 0 active-24h · **6 dose logs ever** · 9 `ai_usage` rows · 1 RC event. Nobody reaches a
paywall because nobody gets far enough. P7 Pro-intro deferred behind activation.

**Root cause found 8/30-31 and FIXED 9/1 — these numbers are pre-fix. Read the SHIPPED 9/1
section above before acting on any of them.**
30 of 37 accounts are unconfirmed, and an unconfirmed account has no session, so **none of its
data can reach Supabase at all**. Every table-based activation metric therefore measures
"confirmed users only" and silently undercounts. "6 dose logs ever" may be a sync-visibility
figure, not a usage figure. Re-measure after the confirmation fix lands before drawing any
conclusion about onboarding friction — and note that the two explanations are not exclusive.

**New evidence for the walkthrough (8/25, marketing research transcript #5):** an adjacent app's
20%-low onboarding completion was caused by two tiny mobile form bugs, found by phone-testing —
fixed → paying users immediately. DOSR's signup→first-log collapse may be one broken input.
**Task #8: phone-test every input on the signup → build stack → first dose log path** (pairs with
the never-run delete-account test on the same throwaway).

**App Store funnel (launch→8/22, iOS):** 109 impressions → 49 page views (45%) → 18 downloads
(37%). Listing converts; it's invisible — fix ships with 1.0.2
(`claude/aso-overhaul-1.0.2.md`). Ignore the "56.4%" tile (daily-average artifact).

---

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

## 🎯 What to work on next — ranked (app/ops lane)

0. **Ship the two merged fixes by OTA.** ✅ **1.0.2 is live on both stores** (confirmed by Fernando
   9/14), so the audience is real and `integration`'s fingerprint already matches both 1.0.2
   runtimes — a plain `eas update --branch production`, **no dance**. Ship `cc420f0` + `7b3240a`,
   both JS-only. **Two gates before you publish:** cut a fresh dev build
   (the existing one is on the stale 1.0.1 fingerprint), and **test the namespacing migration on a
   device that already holds an account's data** — it rewrites every AsyncStorage key and performs
   a one-time claim. Highest-risk change in the repo. The numeric-input fix is low risk
   (tsc/eslint clean, Metro bundle verified at commit time).
1. **The next native build is 1.0.3, and its reason is the Android adaptive icon, not a deadline.**
   The Play RC flag is **cleared** (10.8.1 shipped in 1.0.2), so **no clock is running**.
   **`app.json` still reads `1.0.2`, which is already built — bump it to 1.0.3 or the build
   collides.** The vault has said 1.0.3 since 9/10 and assigns the icon to **Alex (design)**
   (`MEMORY/week.md`), so the asset is his, not a desk task. Basket: the **RGBA adaptive-icon
   foreground** (see open bugs), the **ASO metadata — a chat-lane document, not a repo file**, so
   pull it from the Claude.ai project before building or re-derive it, Library screenshot as a 5th
   store shot (marketing wants it too), consider expo-secure-store. A real secondary benefit: it
   reunifies the six runtimes and ends the dance for good.
2. **Activation walkthrough + deletion test** (tasks #8 + old #5) — one throwaway account, one
   session. See Activation section for why this is now evidence-backed, not hunch.
3. **Flip `COACH_ENTITLEMENT_ENFORCE`** — opportunistic on a real-traffic day (24h log
   retention). Leave `SCAN_ENTITLEMENT_ENFORCE` OFF.
4. **Bloodwork scan→manual flakiness** — gates the 2-lifetime-scan paywall.
5. **Polish batch** (P8 + P4, one OTA) · **P3 onboarding-data trio** · **P7 Pro intro** (behind
   activation) · **Dormant flame** (parked).
6. **Email lifecycle** (Resend idle) — waits on the activation walkthrough's findings; copy will
   come from the marketing lane.

**Marketing lane items live in `claude/MARKETING-LANE.md`** — content calendar running, press kit
queued, creator outreach ready, paid parked with triggers.

**Carried forward from 8/18:** P0-2 email verification — **✅ CLOSED 9/1**, shipped as `a7b8d4e`
(prompt + resend, deliberately NOT an enforcement gate); P1-6 coach
silent-fallback notice, still unverified; P1-4 rename the coach off "doc"/"doctor", still
unverified.

**✅ P0-3 CLOSED 8/30 — was stale, not a risk.** Both edge functions default to `claude-sonnet-5`,
not the retired `claude-sonnet-4-6` (`supabase/functions/coach-reply/index.ts:58`,
`scan-bloodwork/index.ts:50`). The `ANTHROPIC_MODEL` secret is not masking anything.

---

## 💰 Money / store state

Sub group `DOSR Pro` (22219263) · monthly/annual approved · paywall verified on device ·
**promo-grant comp flow verified live 8/25** · Apple S2S → RC receiving · agreements/bank/W-9
active · pricing held (see Pricing) · SBP submitted 8/17 (on approval: set entry date in RC —
bookkeeping only; until confirmed assume 30%).

**Don't relearn:** TestFlight always routes IAP through sandbox, never charges. StoreKit flaky in
ad-hoc dev builds ("no singleton instance" = known dev-only); TestFlight/App Store builds are the
purchase-test paths.

---

## 👥 Team, permissions & working style

- **Fernando** — solo founder; owns backend, auth, data, gating, infra, releases.
  **Beginner-friendly by request.** One task at a time. Recon before build. **Never `git add .`**;
  show-diff-and-stop before commits. Splitting time with a personal project ("Pharaoh") — don't
  assume daily continuity.
- **Alex** (`ENVVader`) — cofounder; UI/asset work on `feat/*`; driving his own marketing lane.
  Denmark, async.
- **Alex has full EAS access** incl. production (trust decision 8/18 — don't re-litigate).
  Fernando = release gate by convention. **Development first, then production.** Rollback =
  republish previous update.
- **Two-environment workflow:** chat = decisions/strategy/prompts. Claude Code = execution with
  paste-ready prompts (exact paths, watch-fors, hard stops — the 8/25 revert-and-ship prompt is
  the template).
- Auth-gated dashboards run by a human (in practice: Claude Code may run `eas` in Fernando's
  authed terminal with him watching + hard stops — how 8/24–25 shipped).

---

## 🎓 Teach as you go (Fernando, 9/7)

Fernando is learning by building, and the point of a session is not only the change but what he
takes away from it. So when a piece of work completes or a milestone lands, **end with a short
lesson, the way an instructor would** — not a wall of text, enough to get the idea:

- **What was done**, in plain words, and **why that way** rather than the obvious alternative.
- **The one concept underneath it** (e.g. what a runtime fingerprint is, why an OTA can only
  reach builds with the same one, why `.gitignore` line endings changed it).
- **One thing to remember** next time — the reusable takeaway, one line.
- If a tool or command was run, say what to look at in its output and what "good" looks like.

Keep it proportional: a copy fix gets three lines, a fingerprint investigation gets a paragraph.

**Protect existing workflows.** Do not reroute or retire a working procedure (the fingerprint
dance, the two-environment prompt flow, `eas` in Fernando's authed terminal, the release gate)
because a newer path looks better. If a newer path makes an older one look outdated, **say so
and let Fernando decide** — the old workflow stays in force until he confirms it is retired.
Build new paths beside old ones, never over them.

---
## Branches, Git & repo gotchas

- Trunk: **`integration`**. Merging ≠ reaching users — only `eas update` does.
- **🔀 OPEN QUESTION 9/13 — two branches have both acted as trunk this month.** The 9/7 spelling
  work was merged into **`master`**, not `integration`, leaving integration 5 commits behind. That
  was resolved 9/13 by fast-forwarding `integration` to `master`; `integration` is now ahead by the
  two 9/13 squashes and **`master` is behind again**. **Pick one trunk and write it here.** Until
  then, check both before assuming you have the latest code.
- **🟡 OPEN PR #1 — a Faro crew pushed code to this repo.** Branch
  `origin/faro/progress-edit-and-delete-lift` (`1f7ad1c`, one file: `app/more/progress.tsx`) adds
  edit + delete + full history for lift sessions. Dispatched from the vault desk 9/10, typechecks
  clean, **not merged into `integration`**. It is item one in `WIKI/Queue.md`. Review with
  `npm run try -- Dosr.ai faro/progress-edit-and-delete-lift`. **Faro's crews can open PRs here —
  expect branches this file did not create.**
- **Remote has 7 branches with no local copy** (9/13): `build8-line`, `faro/progress-edit-and-
  delete-lift`, `feat/tour-copy-pass`, `feat/tour-revamp`, `feat/tour-revamp-2`, and the 8/14 +
  8/25 integration backups. `git fetch --all` before assuming you can see everything.
- **`fix/brand-spelling-dosr-ai` is local-only** — never pushed, and it lives in the
  `Desktop\dosr-ai-brand` worktree, not here. Its content is safe on `master`; the branch is not.
- **Untracked `AGENTS.md` at the outer repo root is a FROZEN FORK of this file.** Created 9/4 by
  copying the 9/1 revision and search-replacing Claude → Codex. It has not moved since, so Codex
  sessions read a picture that predates the 9/7 spelling ship, the 1.0.2 build record and
  everything on 9/13. Not in git, so nothing syncs it. **Either regenerate it from this file every
  time this file changes, or delete it and point Codex at this one.** Do not let it drift further.
- **A third copy of the app source sits on the Desktop**, in `Desktop\Dosr ai claude code
  workspace\` (loose `app/`, `components/`, `lib/` folders beside the real website repo). It is
  **not a clone** and edits there reach nothing. The only live checkouts are `Desktop\dosr-ai`
  and its worktree `Desktop\dosr-ai-brand`.
- Fernando = branch factory; Alex on `feat/*`; squash merges; 3-dot diffs; snapshot convention
  `backup/integration-YYYY-MM-DD` (used 8/25); never force-push integration.
- **dosrai.com is a SEPARATE repo:** `Desktop\Dosr ai claude code workspace\dosrai-website`
  (github `Dosr-ai-website`), Vercel auto-deploy on push (~90s; one 8/23 deploy took minutes —
  check Vercel dashboard before assuming failure). Vite site inside the app repo = dead prototype.
  **Marketing lane owns site content.**
- **Mojibake guard** `.githooks/pre-commit`; Alex must run `git config core.hooksPath .githooks`.
- `.gitattributes` pins eas.json/app.json/package(-lock).json to LF (CRLF once shifted the
  fingerprint).
- Alex sometimes publishes from unpushed commits — `git branch -a --contains` first.
- Dev-build loop: publish `development` → launcher → Updates → "Compatible only" ON → today's
  entry. No Expo Go (RevenueCat native).
- `message/[id].tsx`: 19 rules-of-hooks violations behind `SOCIAL_ENABLED` — Social v1.1.

### EAS channel map

`development` = sideload lane · `preview` = **store distribution, TestFlight — NOT a safe test
lane** · `production` = live users. 1:1 channel↔branch. Build numbers increment per profile.

---

## 🔒 Critical invariants (do NOT violate)

`SOCIAL_ENABLED` stays false until UGC moderation exists (Apple 1.2) · **no prescription-drug
doses/amounts/directives anywhere** incl. mock data, marketing, screenshots, recordings · no
bloodwork interpretation (OCR only) · coach never "doc"/"doctor" · Health & Fitness, never
Medical · privacy forms describe the shipping build only · `.env` untracked; never commit `.p8`,
`service_role`, shared secrets · locked: gating/paywall UX, entitlement `Dosr.ai Pro`,
Storage-first deletion order, coach dosing guardrail, bloodwork Level-2 reframe, repo private.
(Pricing *level* under founder review; structure/entitlement locked.)

---

## Supabase / Backend

Ref `jkyqoatqlfdmfvhnebfj`. **Free plan — 24h logs, no PITR.** Edge Functions: `coach-reply`,
`scan-bloodwork`, `delete-account`. RLS verified (21/21). Storage: private `user-images`,
per-user-folder RLS. Deferred: `ai_coach_messages` (coach history device-local — **app deletion
erases it permanently**), cycles cloud sync. Consent flags `aiCoachConsent` /
`dosr_bloodworkScanConsent`. `revenuecat_events.app_user_id` deliberately has no FK.

---

## ⏸️ Parked — do NOT surface as current work

Dormant flame (plan above) · lawyer consults (dose specificity; Alex 50%) · Social v1.1 (+
conditional-hooks screens, `social_friends`/`dm_messages` second-party columns) · cross-device
coach history · export expansion, female site coords, CSV import, HealthKit, per-compound
notifications · housekeeping (`rls-audit` passwords → env; scrub stale `test_` RC key from
CLAUDE530).

---

## Key strings

Apple App ID `6789022725` · pkg `com.dosrai.app` · sub group `22219263` · entitlement `Dosr.ai Pro` ·
RevenueCat `43920f17` · Supabase `jkyqoatqlfdmfvhnebfj` · EAS `007a299c-fe14-45d3-b196-33939a994744` ·
trunk `integration` · $9.99 / $79.99 + 1-wk trial · apps.apple.com/us/app/dosr-ai/id6789022725 ·
play.google.com/store/apps/details?id=com.dosrai.app

---

## Session Protocol

1. **Read this file first; route by lane.** Marketing lane → the vault's `WIKI/Dosr-AI/`
   (`Organic-Marketing.md`, `Content-Ideas.md`), **not** the `claude/MARKETING-LANE.md` path this
   file used to name — see the warning at the top.
   **Then cross-check the vault** (`C:\Users\Fernando\Documents\claude-brain`): `MEMORY/week.md`
   for this week, `WIKI/Queue.md` for the shared Faro/desk work queue, `WIKI/Dosr-AI/` for the
   project pages. It is Faro's source of truth and is often ahead of this file. **If the two
   disagree, say so to Fernando rather than silently picking one.**
2. **Explain, don't just execute.** Two reasonable routes → say so, recommend one.
3. **Recon before build** — including Claude's own prior-session claims.
4. **Verify your tools, not just your conclusions** (the `information_schema` lesson).
   **Corollary, 9/13 — git ≠ shipped.** Git only knows what was *committed*. Whether something was
   *built* or *published* lives in `eas build:list` / `eas update:list`. When this file claims
   something did not ship, verify before believing it — on 9/13 it was wrong about an entire native
   build pair. "Good" looks like a fingerprint generated from your branch matching a live runtime
   string exactly.
5. **One task at a time.** Explicit staging; diff-and-stop before commits.
6. **Don't relitigate** locked decisions, parked items, the pricing hold.
7. **Auth-gated work is a human's** — paste-ready prompts with hard stops.
8. **Don't manufacture code tasks.** Fixes, backlog, activation, revenue.
9. **Keep this file current** (app lane); marketing lane keeps its own docs current.
10. LLC/tax/equity/legal: framework only → recommend a professional.
11. **Teach as you go** — close completed work with a short lesson (see the 🎓 section).
12. **Don't retire a working workflow on your own** — flag it, Fernando decides (same section).

---

## 📐 Engineering conventions (carried forward from the 2026-05-23 file)

These are still-valid build rules that predate this plan doc and are not covered above. Everything
else in that file (launch blockers, "RevenueCat not installed", missing eas.json / bundle ID) was
stale and is superseded by the state tables above.

**Mobile-first:** production-ready for iOS + Android App Store release. No web-only solutions,
localhost workarounds, or Expo Go shortcuts. Given a quick web version and a proper native one,
build the native one. Flag anything needing a native module, deep link, or EAS build to test.

**Styling:** inline `style` objects only — no NativeWind. Solid accent colors — no gradients, no
glows, no box-shadows. Custom animated toggles (38×22 sliding pill), not native `Switch`. Geist
font via expo-font (`assets/fonts/`). Modals use `animationType="slide"` over solid
`rgba(0,0,0,0.85)`. No theme picker.

**Architecture:** local-first mirror — AsyncStorage is primary, Supabase syncs in background via
`lib/*Sync.ts`. Auth is Supabase email/password with the `dosrai://` deep link
(`lib/authDeepLinks.ts` + `lib/SessionContext.tsx`). Unbuilt modals wire to a `// TODO` no-op
unless core to the screen's function.
