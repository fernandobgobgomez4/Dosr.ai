# DOSR-AI — agent instructions and current state

_Last updated **2026-09-28** (9/28 production OTA: cofounder lift feedback, update prompt, reinstall fix). Shrunk from 586 lines to
this on 9/14; the detail moved to `docs/`, nothing was deleted. Paths are relative to the RN app
root `dosr-ai/dosr-ai/` unless noted; the outer git root is `C:\Users\Fernando\Desktop\dosr-ai`._

**One home per fact.** Code, builds and OTA → this file. Business and launch state → the vault's
`WIKI/Dosr-AI/DOSR-AI.md`. Work to be done → the vault's `WIKI/Queue.md`. Everything else in
`docs/` is reference or dated history. The vault is `C:\Users\Fernando\Documents\claude-brain`
(its own repo, Faro's source of truth) and is **often ahead of this file** — check it, and if the
two disagree, say so to Fernando rather than silently picking one.

> Any `claude/…` path mentioned in `docs/` is a **chat-lane document** (Claude.ai project files),
> never a repo file. None has ever been tracked here.

## Current state

**Live on both stores, post-launch, pre-revenue.** Maintenance mode since 9/13: Alex owns
marketing, Fernando fixes only what gets reported, no new feature work.

| Surface | State |
|---|---|
| iOS / Android | **1.0.2 live** (build 16 / vc 9, built 9/1, confirmed released 9/14) |
| Next build | **1.0.3**, ready to build: `release/1.0.3-prep` merged 9/29 (`a1d7f2d`, adaptive icon + `app.json` 1.0.3), on top of the body map and streak rework. **From `a1d7f2d` on, `integration` is on the 1.0.3 fingerprint and cannot OTA the live 1.0.2 installs.** A 1.0.2 hotfix publishes from `backup/integration-2026-09-29` (`e6c172a`, the last 1.0.2-runtime commit). |
| OTA | **Last publish 9/28** — `2840369` (squash of `test/0928-combined`, tested on the iOS dev build as group `8e68e820`): lift history charts top weight per session (PRs still est.-1RM, so more reps counts), edit/delete sessions from `/more/lift`, cable add-ons stack + 300 lb / 135 kg stacks, bar chips 45/35/25/15/Custom remembered per lift (`machineSetups`), Progress opens on Lifts, "137 lb" spacing, the store-update prompt (`components/UpdateNudge.tsx`, nudge mode chosen, SILENT until migration 0025 is applied and `app_release` is switched on), and the `0a55a92` reinstall-onboarding fix. iOS group `fe608647`, Android group `85d960d4`, runtimes `0b28936f…`/`4f22459f…` verified equal to the live 1.0.2 builds first. Rollback point: `backup/integration-2026-09-28` (`ac0c7c8`, the 9/25 OTA + docs). Android not device-tested. Published by Fernando by hand (production deploys stay a human step). |
| Unshipped | **JS on `integration`, merged 9/29, not published:** `c511885` female body map (face, hair, athletic detail, female shoulder-dot defaults) and the streak rework + Signature flame (any log keeps the streak, overdue doses break it, tiers 1/3/7/14/30/60, `lib/useStreak.ts`). Not yet phone-tested; both ride 1.0.3 or an OTA. Migration `0025_app_release.sql` is NOT applied: run it in the SQL editor around the 1.0.3 release, and only raise `latest_version` after 1.0.3 is live in that store. The one native item outstanding is the adaptive icon + 1.0.3 bump on `release/1.0.3-prep`, which needs the 1.0.3 build. |
| Edge functions | **`supabase/functions/**` never ships by OTA.** It needs `supabase functions deploy <name>`, a separate rung from `eas update` and easy to forget because the commit sits in the same tree. **Nothing pending.** `coach-reply` deployed 9/21 (v14, ACTIVE) carrying `a88b7f2`. The deploy alone was a no-op, though: `index.ts` reads `Deno.env.get('ANTHROPIC_MODEL')` before its own default, and that secret had been pinned to `claude-sonnet-5` since 7/22, so it overrode Haiku. Fixed the same day with `supabase secrets set ANTHROPIC_MODEL=claude-haiku-4-5-20251001`. **Production now answers on Haiku 4.5** (~$0.006/call, down from ~$0.012). The secret is deliberately left set rather than unset: pointing it back at `claude-sonnet-5` is an instant rollback, no redeploy. |
| Users | 37 accounts, 30 never confirmed their email. The fix shipped 9/1 — **re-measure before quoting activation.** 0 paying. |
| Coach | Working in production. Entitlements in shadow mode, both enforce flags off. |

## Rules

**Never violate.** `SOCIAL_ENABLED` stays false until UGC moderation exists (Apple 1.2) · no
prescription-drug doses, amounts or directives anywhere, including mock data, marketing,
screenshots and recordings · no bloodwork interpretation (OCR only) · the coach never says
"doc"/"doctor" · category is Health & Fitness, never Medical · privacy forms describe the shipping
build only · `.env` stays untracked, never commit `.p8`, `service_role` or shared secrets.

**Locked, do not relitigate.** Gating and paywall UX · entitlement string `Dosr.ai Pro` ·
Storage-first deletion order · the coach dosing guardrail · the bloodwork Level-2 reframe · repo
stays private · pricing $9.99/mo, $79.99/yr, 1-week trial (level is under founder review, the
structure and entitlement are not) · inline styles, no NativeWind, no gradients.

**Shipping.** Merging is not shipping — only `eas update` reaches users. **A production OTA is a
plain `eas update --branch production` from a clean `integration`.** The legacy 1.0.0/1.0.1
runtimes were retired 9/14 (Fernando's call); the old multi-step dance is preserved in
`docs/fingerprint-and-runtimes.md` and is not standing practice. Anything touching `app.json`
native config, splash/icon assets, or the `version` string is a fingerprint input — it needs a
real build and **cannot** be OTA'd, ever. **The dev build is current again** — iOS build 16
(`09da5f78`, 9/14, internal distribution, commit `596976a`) fingerprints `0b28936f…`, which is
exactly today's `integration` and exactly the live 1.0.2 iOS runtime, so it can test `integration`
as-is with no new build. The stale 8/22 build 14 on the 1.0.1 fingerprint is superseded. There is
no matching **Android** dev build — the newest Android build is the 9/1 production one — so
anything platform-specific on Android still needs a build cut.

**Verify the fingerprint before every production OTA**, rather than trusting this file: compare
`npx expo-updates fingerprint:generate --platform <ios|android>` against the runtime on the live
build from `eas build:list`. Checked 9/21 and both matched (`0b28936f…` iOS, `4f22459f…` Android).
Note the working tree must be clean first — icon and splash assets are `expoConfigExternalFile`
fingerprint inputs, so an uncommitted icon silently changes the fingerprint and an OTA published
from that tree reaches nobody.

**Git.** Trunk is **`integration`** — decided 9/14, all work branches off it; `master` is behind
and is a mirror only. Explicit `git add <path>`, never `git add .`; small single-purpose commits;
squash merges; diff-and-stop before committing; never force-push `integration`. Snapshot
convention `backup/integration-YYYY-MM-DD`. Run `git fetch --all` before assuming you see every
branch — the remote carries several with no local copy. `npx tsc --noEmit` and `eslint` on every
changed file before showing a diff. Mojibake guard in `.githooks/pre-commit` — a fresh clone needs
`git config core.hooksPath .githooks`. `.gitattributes` pins `eas.json`, `app.json` and
`package(-lock).json` to LF, because CRLF once shifted the fingerprint.

**Faro's crews can open PRs here** — expect `faro/…` branches this file did not create. Review one
with `npm run try -- Dosr.ai <branch>` from the Faro repo.

**EAS channels.** `development` = sideload lane · `preview` = **store distribution and TestFlight,
not a safe test lane** · `production` = live users. Build numbers increment per profile, so "build
9" is ambiguous — always say profile + channel + date.

**Not this repo.** dosrai.com is a separate repo (`Dosr-ai-website`, Vercel auto-deploy, marketing
lane owns its content). Legal docs are another (`Dosr-ai-legal`). `src/App.jsx` at the outer root
is a dead Vite prototype. `Desktop\Dosr ai claude code workspace\` is **not a clone** — edits there
reach nothing.

## Working with Fernando

Solo founder, learning by building, beginner-friendly by request. One task at a time. Recon before
build — including this file's own prior claims. Explain rather than execute: two reasonable routes
means say so and recommend one. Auth-gated work is a human's, with paste-ready prompts and hard
stops. Don't manufacture code tasks. LLC, tax, equity and legal get a framework and a
recommendation to see a professional.

**Teach as you go.** Close completed work with a short lesson: what was done and why that way, the
one concept underneath it, and one line worth remembering. Proportional — a copy fix gets three
lines, a fingerprint investigation gets a paragraph. If a command ran, say what "good" looks like
in its output.

**Protect existing workflows.** Don't reroute or retire a working procedure because a newer path
looks better. Say so and let Fernando decide; the old one stays in force until he retires it.

**Verify your tools, not just your conclusions.** Git only knows what was *committed* — whether
something was *built* or *published* lives in `eas build:list` and `eas update:list`. On 9/13 this
file was wrong about an entire native build pair. `information_schema` silently omits foreign keys
referencing `auth.*`; use `pg_catalog`.

**Alex** (`ENVVader`) — cofounder, Denmark, async. UI and assets on `feat/*`, full EAS access
including production (trust decision 8/18, settled). Fernando is the release gate by convention.
He sometimes publishes from unpushed commits: `git branch -a --contains` first. Known collision
file: `LogModal.tsx`.

## Key strings

Apple App ID `6789022725` · pkg `com.dosrai.app` · sub group `22219263` · entitlement
`Dosr.ai Pro` · RevenueCat `43920f17` · Supabase `jkyqoatqlfdmfvhnebfj` (free plan — 24h logs, no
PITR) · EAS `007a299c-fe14-45d3-b196-33939a994744` · trunk `integration`

## Where the rest went

| Document | What it holds |
|---|---|
| [`docs/roadmap.md`](docs/roadmap.md) | Activation evidence, the pricing hold and its revisit trigger, store and money state. **The ranked what-to-do-next list lives in the vault's `WIKI/Queue.md`.** |
| [`docs/open-bugs.md`](docs/open-bugs.md) | Every open bug with what was verified and how — the adaptive icon, the untested namespacing migration, the never-run `delete-account`. |
| [`docs/fingerprint-and-runtimes.md`](docs/fingerprint-and-runtimes.md) | The six-runtime table and the retired legacy dance, kept in case it is ever needed. |
| [`docs/engineering-conventions.md`](docs/engineering-conventions.md) | Mobile-first, styling, architecture, Supabase/backend detail, and the parked list. |
| [`docs/history/`](docs/history) | Dated session records: the 9/13 recon, the 9/1 email-confirmation ship, the 8/25 OTA batch, and the sections this file condensed on 9/14. |
| [`docs/archive/`](docs/archive) | Pre-launch documents, superseded. Not current status. |
| [`AGENTS.md`](AGENTS.md) | A pointer here, for Codex and other agents. Never a copy. |
