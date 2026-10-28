# DOSR-AI — agent instructions and current state

_Last updated **2026-10-27** (nutrition v2 test OTAs, the combined 1.0.4 plan; earlier: 10/07). Shrunk from 586 lines to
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

**Live on both stores, post-launch, pre-revenue.** Alex owns marketing. Maintenance mode ran
9/13 → 1.0.3; since 10/07 Fernando is doing feature and polish work again (calculator, Log Dose /
Sites rework), each on its own branch until he has tested it.

| Surface | State |
|---|---|
| iOS / Android | **1.0.3 live** — approved on both stores 10/02: iOS build 17 (`28f8371a`), Play vc 10 (`1d2ad2cc`), production profile, built 9/30 from `af50340`. Runtimes `610cae38…` (iOS) / `ad2dffeb…` (Android). Store name now "DOSR-AI". 1.0.2 (build 16 / vc 9) installs remain until users update. |
| Fingerprints | **10/12: `integration` moved to the 1.0.4 fingerprint** (iOS runtime `3c3869e6…`, the 1.0.4 TestFlight build 18 `e22f148e`) with the 1.0.4 squash. A production OTA from it now reaches **only 1.0.4 installs**. A **1.0.3** hotfix publishes from `backup/integration-2026-10-12` (`1a3903c`, the last 1.0.3-runtime commit); a 1.0.2 one from `backup/integration-2026-09-29` (`e6c172a`). |
| Update prompt | Migration `0025_app_release.sql` **applied** (10/02, Fernando, SQL editor); both `app_release` rows set to `latest_version` 1.0.3, mode **nudge**. 1.0.2 users got `UpdateNudge` in the 9/28 OTA, so they are now asked to update. |
| OTA | **10/27: three iOS OTAs to the 1.0.4 runtime `3c3869e6` from `feat/nutrition-v2`** (TestFlight build 18 only; App Store is still 1.0.3): groups `2864b458` (`ca2d359`, initial v2), `b235139a` (`b4dcafa`, batch 1 fixes), `136f5e45` (`c47fa72`, batches 2–3). Not yet published: `2777a5c` (More wheel says Nutrition) and the voice-hide commit. Rollback for that phone: republish `d74b5b41`. Branch not merged. **10/13 (2nd): iOS OTA to the 1.0.4 runtime from `feat/accent-icons-flat` `4cd3ede`, group `d74b5b41`** — an accent pick just recolours (no screen dip); the options float, the chosen one lit from beneath. Branch not merged. **10/13 (1st): `7dce800`, group `45df14f3`** — accent options are the app icon in each accent (one flat PNG each, all blades, `components/AccentIcon.tsx`), PRO_REVIEW switch removed. Branch not merged. **10/11–12: seven iOS-only production OTAs to the 1.0.4 runtime** (so only Fernando's TestFlight phone): Log Dose v2, press feel on every button (`components/Pressable.tsx`), softer More slides, card depth (`lib/depth.ts`), hero glows, calculator layout A + pinned answer. Last group `5502293f` (`96924a0`). No store user has received any of it. Last OTA to 1.0.3 users: 9/30, `1fb7652`. |
| 1.0.4 | **10/27 plan:** one combined test build of nutrition v2 + Learn (`feat/learn`, pushed 10/27) + home v2 (lab `PrzYvmEHX46JmFmzcxBsmT`, not built) + `feat/pro-app-icons-v2` + `react-native-webview` (for the 3D lift player that ships later), TestFlight run-through on that exact build, then submit. Step-by-step in the vault Queue (10-27 item). **Merged 10/12** (squash of `release/1.0.4-prep` @ `96924a0`, Fernando signed off on the calculator and Log Dose on his phone): More-wheel stack fix, calculator rework + layout A with pinned answer, sites history, Log Dose v2, mascot face, labs Insights label, press feel, card depth + hero glows, version 1.0.4. **Not yet submitted to either store**; Android 1.0.4 not built. Next: production builds, submit, then raise `app_release.latest_version` to 1.0.4 after approval. |
| Previous OTA | **9/28** — `2840369` (squash of `test/0928-combined`, tested on the iOS dev build as group `8e68e820`): lift history charts top weight per session (PRs still est.-1RM, so more reps counts), edit/delete sessions from `/more/lift`, cable add-ons stack + 300 lb / 135 kg stacks, bar chips 45/35/25/15/Custom remembered per lift (`machineSetups`), Progress opens on Lifts, "137 lb" spacing, the store-update prompt (`components/UpdateNudge.tsx`, nudge mode chosen, SILENT until migration 0025 is applied and `app_release` is switched on), and the `0a55a92` reinstall-onboarding fix. iOS group `fe608647`, Android group `85d960d4`, runtimes `0b28936f…`/`4f22459f…` verified equal to the live 1.0.2 builds first. Rollback point: `backup/integration-2026-09-28` (`ac0c7c8`, the 9/25 OTA + docs). Android not device-tested. Published by Fernando by hand (production deploys stay a human step). |
| Shipped in 1.0.3 | `c511885` female body map, the streak rework + Signature flame (`1339b65`; any log keeps the streak, overdue doses break it, tiers 1/3/7/14/30/60, `lib/useStreak.ts`), adaptive icon + version bump (`a1d7f2d`). **Nothing on `integration` is unshipped** as of 10/07 (HEAD `1fb7652`, published 9/30). |
| Edge functions | **`supabase/functions/**` never ships by OTA.** It needs `supabase functions deploy <name>`, a separate rung from `eas update` and easy to forget because the commit sits in the same tree. **Pending (10/27): `nutrition-ai` refund fix `025e846`** (a failed AI call hands the daily use back) — Fernando runs `npx supabase functions deploy nutrition-ai --project-ref jkyqoatqlfdmfvhnebfj`. Also unverified: migrations 0026/0027 (`nutrition_prefs.plan_v2/water_v2/kitchen_v2`) applied in production. `coach-reply` deployed 9/21 (v14, ACTIVE) carrying `a88b7f2`. The deploy alone was a no-op, though: `index.ts` reads `Deno.env.get('ANTHROPIC_MODEL')` before its own default, and that secret had been pinned to `claude-sonnet-5` since 7/22, so it overrode Haiku. Fixed the same day with `supabase secrets set ANTHROPIC_MODEL=claude-haiku-4-5-20251001`. **Production now answers on Haiku 4.5** (~$0.006/call, down from ~$0.012). The secret is deliberately left set rather than unset: pointing it back at `claude-sonnet-5` is an instant rollback, no redeploy. |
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
