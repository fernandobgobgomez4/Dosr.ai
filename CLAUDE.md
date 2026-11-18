# DOSR-AI — agent instructions and current state

_Last updated **2026-11-17** (1.0.6 prep). The detail lives in `docs/`; nothing was deleted. Paths
are relative to the RN app root `dosr-ai/` unless noted. The working checkout is
`C:\Users\Fernando\Desktop\dosr-ai-integration` (branch `integration`); `Desktop\dosr-ai\dosr-ai`
is a separate worktree parked on `feat/nutrition-v2`, so don't build there._

**One home per fact.** Code, builds and OTA → this file. **What to work on and what's done → the
improvement tracker** (claude.ai artifact `L3AggvHYQ6jFKAyo3uBWiK`, collection `items`, field
`status`: inbox · idea · next · doing · testing · shipped). Read it before you call anything done or
not done, and update it when work moves. Business and launch state → the vault's
`WIKI/Dosr-AI/DOSR-AI.md`. Cross-project handoffs → the vault's `WIKI/Queue.md`. The vault
(`C:\Users\Fernando\Documents\claude-brain`) is often ahead of this file. If the two disagree, tell
Fernando instead of quietly picking one.

> Any `claude/…` path mentioned in `docs/` is a **chat-lane document** (Claude.ai project files),
> never a repo file. None has ever been tracked here.

## Current state (2026-11-17)

**Live on both stores, post-launch, pre-revenue.** Alex owns marketing and is about to run ads.

| Surface | State |
|---|---|
| iOS | **1.0.5 live on the App Store** (production build 29, `6a8242d`, 11-10). Last production OTA: group `85fafb22` from `26213cc` (11-15) = Alex's 1.0.5 fixes + lag/sync work. |
| Android | 1.0.5 production vc 14 (`.aab` uploaded by hand). Check Play Console for the live state before you claim it. |
| `integration` | `5617049` and later, **version 1.0.6 = a new fingerprint.** A production OTA from it reaches **nobody** until 1.0.6 is in the stores. Merged and waiting for the 1.0.6 build: rest timer pill + time-sensitive alert, Live Activity rest pill (`modules/rest-activity`, `@bacons/apple-targets`, Team ID `FZM9L888AM`, `com.dosrai.app.restpill`), shared text boxes (`components/Input.tsx`), pull on foreground, weights/stacks swap sync, PostHog (`lib/analytics.ts`). |
| 1.0.6 builds | Android production vc 15 from `5617049` finished 11-16, **not submitted**. iOS production **not built yet**. More work is landing first, so build both from the final commit. Before submitting: one phone walkthrough of every tracker item in `testing`, the App Store privacy label gets Usage Data → Product Interaction (PostHog), and a policy line goes in `Dosr-ai-legal`. After approval: `app_release.latest_version` → 1.0.6 (nudge). |
| Migrations | Run through **0032** (`sync_upsert`, 11-15). Fernando runs SQL by hand in the editor. |
| Edge functions | **Never ship by OTA.** Each needs `supabase functions deploy <name> --project-ref jkyqoatqlfdmfvhnebfj` (Fernando's step). `nutrition-ai` was last deployed 11-14 (recipe task). |
| Native test builds | The `preview` profile is the native test lane now (iOS builds 31/32 tested the Live Activity on TestFlight). Apple credentials are saved on EAS. |

## Every change, every time (design gate)

These bind every session, subagent and Faro crew. If you can't meet one, stop and say so.

1. **Use the app's own design system only:** colours from `lib/theme.ts` `C`, text roles from
   `TYPE`, spacing from `SPACE`, Geist / Geist Mono, icons from `components/Icon.tsx`, and the
   patterns already on the target screen. No new fonts, greys, gradients, glows or shadows.
   Toggles are the 38×22 pill. Every text field goes through `AppTextInput` (`components/Input.tsx`).
2. **Run the design gate** in the global `app-craft` skill (`~/.claude/skills/app-craft/SKILL.md`)
   before merging any user-facing change: empty, loading and error states, a dark keyboard, the
   selection colour, the type scale, tap targets, keeping screens low-noise.
3. **Labs before builds:** a new screen or a visual change gets shown as a claude.ai artifact lab
   built from the real tokens first. Fernando picks, then it gets built. Never ask him to run
   `expo start --web` to look at something.
4. **Logging is the tunnel:** the four daily logs (dose, lift, food, water) must stay the fastest
   thing in the app. Don't add taps to them.
5. **Facts need sources:** anything the app teaches (Learn, rest times, dosing context) cites a
   primary source. Unverified claims don't ship.
6. **Say the shipping rung:** written / committed / merged / OTA'd / in a store build / live. Never
   say "fixed" alone; to Fernando it means "on my phone."
7. **Batch the phone tests:** commit each fix on its branch and move on. Keep a running walkthrough
   (screen → tap → expect) and hand it over in one piece before the build.
8. **New worktree = copy `.env` in** from this checkout (never print it). An `eas update` without it
   ships a bundle with no Supabase keys. Check the publish log for `env: load .env`.
9. `npx tsc --noEmit` + eslint on changed files before a merge. Native work stays on a branch until
   a build proves it.
10. **A tap never resets a screen** (Fernando 11-17, "it restarts"). No component defined inside
   another component (a new type every render = remount = scroll lost), stable keys, no state lifted so
    high that a parent remounts the screen. Check: scroll down, tap a stepper, the scroll stays.
11. **Verify before handoff** (Fernando 11-17). Finished work goes through a separate verifier agent
    before commit/push/"done". Report what it found and what was fixed. It has two halves, never
    improvise either: `node scripts/gate.mjs <base>` (tsc, eslint on changed files, pattern checks on
    added lines; exit 2 = the gate didn't run = not a pass) and the `dosr-verifier` agent
    (`~/.claude/agents/dosr-verifier.md`: give it the folder, the base and Fernando's ask in his words).
    Canary-tested 11-18: caught 8/8 planted defects plus 2 unplanted ones.
12. **Nothing pops up mid-workout.** While a Gym Mode workout is live (`lib/gymSession` useGym), automatic
    sheets, celebrations and paywalls wait until it ends.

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
real build and **cannot** be OTA'd, ever. **No dev build matches `integration` any more** (since
1.0.3): iOS dev build 16 (`09da5f78`, 9/14) is on the 1.0.2 fingerprint `0b28936f…`. Fernando also
reports the dev-client tunnel has never worked reliably for him, and Expo Go can't run the app
(RevenueCat + custom native code). **Ways to check a JS change today:** the Expo web build
(`npx expo start --web`, then `/more/<screen>`) for layout and logic — it is how the 10/07
calculator work was checked; a new `eas build --profile development` on the 1.0.3 fingerprint
for on-device testing (his call, it's a build). There is no matching Android dev build either.

**Verify the fingerprint before every production OTA**, rather than trusting this file: compare
`npx expo-updates fingerprint:generate --platform <ios|android>` against the runtime on the live
build from `eas build:list`. Checked 9/21 on 1.0.2 (`0b28936f…` iOS, `4f22459f…` Android); the 1.0.3
builds are `610cae38…` / `ad2dffeb…`.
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
