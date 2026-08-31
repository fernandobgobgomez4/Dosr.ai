# DOSR-AI — Project Plan & Session Source of Truth

_Last updated: **2026-08-25 (evening — post-ship, RC bug closed, lanes split)**. **Future
Claude/session: read this file first — then check the lane note below.** It supersedes the
2026-08-18 revision throughout, and `claude/DOSR-AI-Handoff-2026-08-22.md` where they differ. Paths
are relative to the RN app root `dosr-ai/dosr-ai/` unless noted. Outer git root:
`C:\Users\Fernando\Desktop\dosr-ai`._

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
| iOS App Store | **1.0.1 live** (build 13). Tour v2 baked in, 4 clean screenshots. |
| Google Play | **versionCode 6 live** (1.0.0 runtime), 177 countries. |
| OTA | **Composer fix + new splash delivered OTA to ALL FOUR live runtimes 8/25** (see Shipped section). Four runtimes remain until 1.0.2 unifies them. |
| Users | **34 accounts.** ~25 organic (store search only). **0 paying.** |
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

## ✅ SHIPPED 2026-08-25 — the in-flight OTA batch (was "NOW №1" since 8/22)

**What shipped, OTA, to all four production runtimes:** the chat-composer fix (`6d6d125`) and the
new brand splash/assets. The dormant flame shipped **byte-identical to production** — all flame
redesign attempts reverted in `2319e47` after recon confirmed only two flame commits existed
(`af5c5ba` ember, `88b3b86` line-art), both confined to `components/StreakFlame.tsx`.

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

**Still applies to every production OTA until 1.0.2 lands** — 8/25's ship used it successfully.
`runtimeVersion.policy: fingerprint`; version bumps + brand-asset commit `ab7b051` forked four
live runtimes:

| Live runtime | Platform | Version |
|---|---|---|
| `1290042160…` | iOS | 1.0.0 (store build 9 stragglers) |
| `dcd5c6e8…` | iOS | 1.0.1 (current store) |
| `a5a1e511…` | Android | 1.0.0 (Play v6 — current!) |
| `b631334f…` | Android | 1.0.1 |

**Procedure:** `git checkout ab7b051^ -- assets/images/` in working tree → fingerprint-check
(`npx expo-updates fingerprint:generate`, expect 1.0.1 pair) → publish → flip `app.json` to 1.0.0
(working tree only) → fingerprint-check (expect 1.0.0 pair) → publish → restore tree → verify via
`eas update:list`. **Never publish on a mismatch; never commit the flip or asset restore.**
Dev-channel publishes are exempt (dev build 14 = HEAD fingerprint `f609d1c0…` iOS).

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
- **Open:** `delete-account` never run in production (0 invocations). Apple 5.1.1(v). Test on a
  throwaway (with task #8's walkthrough).
- **✅ RESOLVED 8/25 — RC promo grants work.** The 8/24 failure was a stale pre-identity anonymous
  session. Fresh install + login → Pro appeared. **Comp rule:** grant before/right after signup;
  already-signed-in users need cold start or re-login. "Restore purchases → none found" is normal
  for promo grants.
- **Not a gap:** `social_posts.author_id` is `text` (denormalized display name).
- **Gotcha:** `information_schema` silently omits FKs referencing `auth.*` — use `pg_catalog`
  (query in the audit doc).

---

## 🎯 What to work on next — ranked (app/ops lane)

1. **1.0.2 native build pair — the only real deadline** (Play flagged RC SDK 10.6.0, ~90-day
   window from ~8/20). Basket: SDK → 10.6.2+, **ASO metadata from `claude/aso-overhaul-1.0.2.md`**
   (name/subtitle/keywords/secondary category), verify `android-icon-foreground` alpha, Library
   screenshot as 5th store shot (marketing wants it too), consider expo-secure-store. Reunifies
   runtimes, ends the dance, and unblocks marketing's ASA-credit spend (task #7).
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

**Carried forward from 8/18, status unverified:** P0-2 email verification enforcement; P0-3 edge
functions default to retired `claude-sonnet-4-6` (masked only by the `ANTHROPIC_MODEL` secret);
P1-6 coach silent-fallback notice; P1-4 rename the coach off "doc"/"doctor".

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

## Branches, Git & repo gotchas

- Trunk: **`integration`**. Merging ≠ reaching users — only `eas update` does.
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

1. **Read this file first; route by lane** (marketing → `claude/MARKETING-LANE.md`).
2. **Explain, don't just execute.** Two reasonable routes → say so, recommend one.
3. **Recon before build** — including Claude's own prior-session claims.
4. **Verify your tools, not just your conclusions** (the `information_schema` lesson).
5. **One task at a time.** Explicit staging; diff-and-stop before commits.
6. **Don't relitigate** locked decisions, parked items, the pricing hold.
7. **Auth-gated work is a human's** — paste-ready prompts with hard stops.
8. **Don't manufacture code tasks.** Fixes, backlog, activation, revenue.
9. **Keep this file current** (app lane); marketing lane keeps its own docs current.
10. LLC/tax/equity/legal: framework only → recommend a professional.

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
