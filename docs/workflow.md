# How work moves (task flow + agent flow)

_Written 2026-11-26 from what already works (11-17 → 11-25 sessions). It writes those habits down so
every session, subagent and Faro crew runs them the same way. It replaces nothing:
CLAUDE.md's design gate and rules still bind._

## The order of work (Fernando, 11-26)

| Phase | What | Lane weight |
|---|---|---|
| **1 · Foundation (now)** | Everything a premium app needs underneath: one design system the whole app actually uses (colours, type, corners, spacing, a background with life), no lag, the infra gaps in §4. **UI is part of the foundation**: it's how the code shows the features, not decoration. | Build ~90% |
| **2 · Refine** | Features and information get better screen by screen, from the inspections (`docs/inspection-plan.md`). | Build ~70% |
| **3 · Scale and learn** | Content, ads and store listing lead; the build lane follows the numbers. | Growth leads |

The Growth lane never stops, even in phase 1: the **daily content drop** (5 ideas a day, see §5) keeps
running while the build lane pushes.

---

## 1. Task flow: every build item, same eight steps

| # | Step | Who | Done when |
|---|---|---|---|
| 1 | **Intake:** the idea goes in the tracker (`L3AggvHYQ6jFKAyo3uBWiK`) as `inbox`. | anyone | row exists |
| 2 | **Spec:** his ask in his words + 1–3 walkthrough lines (screen → tap → expect) written on the row *before* building. Row → `doing`. **Max 3 rows in `doing`.** | lead session + Fernando | he says go |
| 3 | **Lab** (visual changes only): a claude.ai artifact built from the real screen and tokens. He picks. | lead session | pick recorded on the row |
| 4 | **Build:** one branch + one worktree off `integration`: `git worktree add ../dosr-ai-wt/<slug> -b <type>/<slug> integration`, then copy `.env` in. | lead session or a builder (see §2) | code committed on the branch |
| 5 | **Gate:** `node scripts/gate.mjs integration`, then the `dosr-verifier` agent with his ask. FAIL → fix → re-verify. Never skip. | verifier | PASS |
| 6 | **Merge:** squash into `integration`, push. Row → `testing` with the commit. Add the walkthrough lines to the release's walkthrough note in the vault. | lead session | pushed |
| 7 | **Clean up:** `git worktree remove ../dosr-ai-wt/<slug>`, then delete the merged branch. One finished item = no folder left behind. | lead session | folder gone |
| 8 | **Ship:** JS changes → **one OTA at session end** (his command). Native changes → the next store build (§3). Row → `shipped` only once it's on his phone. | Fernando | live |

**Hotfix path** (a store user is broken): skip step 3, keep step 5, OTA the same day.

## 2. Agent flow: who does what

**Agent cap (Fernando, 11-26): at most 2–3 agents running at once, across every tab, verifier included.** All agents run on his Claude subscription, never the API. Never fan out many agents on one task: 17 at once (10 + 7 in two tabs) locked him out for the day after 30 minutes. Queue the next agent when one finishes. He may tune the number.

| Role | What it is | Use it for | Don't |
|---|---|---|---|
| **Lead session** | the Claude Code chat Fernando talks to (start it from `Desktop\faro` so memory loads) | plan, labs, builds, merges, telling him the shipping step | run several heavy jobs at once (usage limits lock him out) |
| **Builder** | a subagent in its own worktree | a second item while the lead does another | share a worktree with the lead |
| **`dosr-verifier`** | `~/.claude/agents/dosr-verifier.md`, read-only | step 5 on every merge; folder audits | edit code |
| **Faro crew** | `npm run dispatch -- <repo> <brief-file>` from the Faro repo | **not for build work (11-26):** crews spend the Anthropic API key, and that money is for the app's coach and nutrition features | anything, unless he asks for a crew by name |
| **Researcher** | a one-off subagent | only when a decision needs evidence. **Read `docs/research/` on branch `research/premium-app` first** (11-05 playbook, gap matrix) | re-research what's already there |
| **`dosr-content`** | `~/.claude/agents/dosr-content.md` | Growth lane: turns what shipped + Learn lessons into post ideas and scripts | marketing claims the app can't back up, dose amounts |
| **`dosr-inspector`** | `~/.claude/agents/dosr-inspector.md`, read-only | one section at a time (`docs/inspection-plan.md`): designer's eye + lag + bugs; writes `docs/inspections/<section>.md` | fix anything itself; findings become tracker rows |

## 3. Release train

- **Push mode (phase 1, now): a store build whenever a batch is ready**, likely 2+ a week. Each build still goes through the checklist below, and the walkthrough stays short because every item was verified when it merged.
- **Later (phase 2–3):** slow down to a steady rhythm once the foundation is done.
- **OTA:** once per working session, at the end, from a clean `integration` (fingerprint checked against the live store builds).
- **Store build checklist:** build both platforms from one commit → one phone walkthrough (Must-pass block first) → privacy label still true → submit (Play: **production track**, not internal) → nudge row after approval.
- **Proposal, his call:** staged OTAs (`eas update --rollout-percentage 10`, check Sentry the next day, then finish) so a bad OTA can't hit everyone at once (research #13).

## 4. Premium-app infrastructure scorecard

What top Health & Fitness apps run, and where DOSR-AI stands. ✓ = in place · ◐ = partly · ✗ = missing · ? = check before quoting.

| Area | Top apps have | DOSR-AI | Next move |
|---|---|---|---|
| Crash reporting | Sentry/Crashlytics + alerts | ✓ Sentry (breadcrumbs scrubbed? ?) | turn on an email alert for new issues |
| Product analytics | event funnel, weekly review | ◐ PostHog live, no saved funnel | build an install → first log → day-7 → trial funnel; review it every Sunday |
| Safe releases | staged rollouts, quick rollback | ◐ rollback groups exist, no staging | staged OTA (§3) |
| Pre-merge checks | CI on every PR | ◐ `gate.mjs` + verifier run locally; GitHub only runs keepalive | a GitHub Action running `gate.mjs` on push to `integration` |
| Database safety | daily backups, restore tested | ✗ Supabase free plan has no backups; backup job paused at step 3 | finish it (his call said "at 100 users", which is close) |
| Server keys off the phone | all third-party keys server-side | ◐ coach, nutrition and food-search server-side; food-search not deployed | deploy food-search + USDA key |
| Sign-in | Apple / Google, no email wall | ? check what 1.0.6 shipped | — |
| Platform plumbing | Apple Health / Health Connect, widgets, Live Activity | ◐ Live Activity rest pill; Apple Health = his | next store build |
| Ratings | in-app review prompt at a happy moment | ? `expo-store-review` installed; check it fires | trigger after a streak milestone |
| Paywall testing | RevenueCat experiments | ✗, too early (needs ~375 trials per variant) | change one thing at a time, compare 4-week blocks |
| Store listing (ASO) | keyword work, screenshots refreshed each release | ◐ screenshots exist per version | keyword pass on title/subtitle with 1.0.7 |
| Lifecycle messages | onboarding + win-back push | ◐ reminders, 2-extras budget | win-back after 3 days quiet (inside the budget) |

## 5. Growth lane weekly loop

1. **Sunday:** read the PostHog funnel + store numbers (installs, trials, ratings). Write 3 lines in the vault.
2. **Ideas, daily:** 5 new ideas every day → vault `WIKI/Dosr-AI/Content-Ideas.md` (and Telegram once Faro's content drop is live). Fernando marks each one **liked** (write it down / film it), **explore** (dig deeper in a session) or **pass**. On a desk session, `dosr-content` does the same on demand.
3. **Make:** Fernando/Alex film or slideshow 3 of them. Render pipeline in `Desktop\Dosr-AI-Videos`.
4. **Log:** views and profile visits go back on the idea's row; winners get remade in new versions.

The rules the content follows are in the agent file (no dose amounts, no medical claims, Health & Fitness framing, "compounds" not "peptides", CTA says dosrai.com).
