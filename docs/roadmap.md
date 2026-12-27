# Roadmap, activation, pricing and store state

> Reference detail split out of `CLAUDE.md` on 2026-09-14 to keep that file short.
> `CLAUDE.md` carries the rule; this file carries the working detail behind it.

> The **ranked list of what to do next lives in the vault's `WIKI/Queue.md`**, which is the one
> home for work. This file keeps the reasoning underneath it — the activation evidence, the
> pricing decision and its revisit trigger, and store/money state.

## 🎯 Work list from September (history, 1.0.2 days)

**Don't work from this list.** What to do next is the improvement tracker and the vault's `WIKI/Queue.md`; what is live is
`node scripts/live.mjs`. Kept for the reasoning only.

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
(prompt + resend, deliberately NOT an enforcement gate).

**✅ P1-6 CLOSED 9/17 — coach silent-fallback notice, merged as `f231920`, NOT yet shipped.**
Verified real first: `assistant.tsx` did `const replyText = cloud ?? buildCoachReply(text, ctx)`,
so any `getCloudCoachReply` failure — edge function down, no network, **or the Anthropic prepaid
balance hitting zero** — returned the local templated reply with nothing said. A Pro user got a
thinner answer and no reason for it. The fallback `Message` now carries an optional `local: true`
and renders one muted caption under the assistant bubble; the fallback behaviour itself is
unchanged, so the coach still always answers. One file, JS-only, rides the next OTA with `cc420f0`
+ `7b3240a`. Opened by a Faro crew (PR #3); `npm run verify` caught a `react/no-unescaped-entities`
failure on the apostrophe before review, fixed in the same branch. **Nobody sees it until
`eas update --branch production` runs.**

**✅ P1-4 CLOSED 9/17 — the coach never presents itself as a doctor.** Checked rather than assumed:
`coach-reply/index.ts:153` carries the explicit hard rule ("NEVER claim or imply that you are a
doctor, clinician, or medical authority"), and no surface names the coach "Doc". The three
remaining "doctor" strings are deliberate safety copy and should stay — `app/disclaimer.tsx:19`
(emergency direction), `lib/compoundDetails.ts:773` ("flag this to your doctor"),
`lib/interactions.ts:584` ("needs a coach or doctor in the loop"). Reopen only if the original
item meant something narrower than this.

**✅ P0-3 CLOSED 8/30 — was stale, not a risk.** Both edge functions default to `claude-sonnet-5`,
not the retired `claude-sonnet-4-6` (`supabase/functions/coach-reply/index.ts:58`,
`scan-bloodwork/index.ts:50`). The `ANTHROPIC_MODEL` secret is not masking anything.

---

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

---

## 💰 Pricing — decision state (8/25, history)

**Live now (US, checked 12-27): $12.99/mo with no trial · $49.99/yr with a 7-day free trial.** The rest of this section is the August
reasoning, kept as history.

Superseded: **$9.99/mo · $79.99/yr · 1-week free trial** · entitlement `Dosr.ai Pro`.

**Weekly ($2.99/wk) considered 8/25 and HELD:** $2.99×52 = $155/yr (+30% vs monthly, ~2× annual) —
lowers the sticker, not the price; mismatches 8-week-cycle product rhythm; 52 receipts/yr;
review-bait. ~Zero users have ever reached the paywall (9 `ai_usage` rows ever) so price changes
teach nothing yet; the FREE TRIAL is the affordability answer and is currently invisible.
**Revisit trigger:** real paywall traffic converting poorly → surface trial louder → emphasize
annual → lower monthly → weekly last. Mechanics: adding weekly SKU ≈ half day + IAP review;
changing existing prices with 0 subs = minutes.

---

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
