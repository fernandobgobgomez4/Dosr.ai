# Superseded CLAUDE.md sections, as they read on 2026-09-14

> **Historical record.** On 2026-09-14 `CLAUDE.md` was shrunk from 586 lines to ~110. Most of it
> moved to `docs/` intact. These sections were *condensed* rather than moved, so their full prior
> text is kept here verbatim in case a detail was worth more than it looked.
>
> **Do not treat this as current.** The live file is the root [`CLAUDE.md`](../../CLAUDE.md).
> The complete pre-shrink revision is in git at commit `1f1b1ad`.

## Preamble and lane routing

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

---

## Current phase table (as of 9/14)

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

---

## Team, permissions & working style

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

---

## Teach as you go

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

---

## Branches, Git & repo gotchas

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

---

## Critical invariants

## 🔒 Critical invariants (do NOT violate)

`SOCIAL_ENABLED` stays false until UGC moderation exists (Apple 1.2) · **no prescription-drug
doses/amounts/directives anywhere** incl. mock data, marketing, screenshots, recordings · no
bloodwork interpretation (OCR only) · coach never "doc"/"doctor" · Health & Fitness, never
Medical · privacy forms describe the shipping build only · `.env` untracked; never commit `.p8`,
`service_role`, shared secrets · locked: gating/paywall UX, entitlement `Dosr.ai Pro`,
Storage-first deletion order, coach dosing guardrail, bloodwork Level-2 reframe, repo private.
(Pricing *level* under founder review; structure/entitlement locked.)

---

---

## Key strings

## Key strings

Apple App ID `6789022725` · pkg `com.dosrai.app` · sub group `22219263` · entitlement `Dosr.ai Pro` ·
RevenueCat `43920f17` · Supabase `jkyqoatqlfdmfvhnebfj` · EAS `007a299c-fe14-45d3-b196-33939a994744` ·
trunk `integration` · $9.99 / $79.99 + 1-wk trial · apps.apple.com/us/app/dosr-ai/id6789022725 ·
play.google.com/store/apps/details?id=com.dosrai.app

---

---

## Session Protocol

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
