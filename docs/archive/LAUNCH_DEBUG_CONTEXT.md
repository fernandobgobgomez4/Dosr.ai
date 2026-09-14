> **ARCHIVED — historical record, do not trust for current status.**
> Current as of **2026-08-19**. Debug notes from the 1.0.x launch push.
>
> For what is true now: code and build facts live in the repo root `CLAUDE.md`;
> business and launch state lives in the vault at `WIKI/Dosr-AI/DOSR-AI.md`;
> open work lives in the vault `WIKI/Queue.md`. Archived 2026-09-14.

# Launch Debug Context — Tour Rebuild on Device

**Written:** 2026-08-17, after a session rebuilding the tour (TOUR_SPEC_V2) and attempting to verify it on a physical iPhone.
**Purpose:** neutral record of what changed, what was verified where, what is still failing on the phone, and the exact next diagnostic steps. Written for whoever picks this up next (human or agent).

---

## TL;DR

- The tour rebuild (stages 1–6 + wiring) is **complete, typechecked, and fully verified on web** — including a full 16-step run with all 5 gates completed by Alex.
- On the **iPhone dev build**, Alex reports a persistent RevenueCat red box at app launch:
  `console.error: [RevenueCat] LogOut was called but the current user is anonymous.`
  It has appeared on every launch attempt **including after the dev server was restarted**.
- The codebase now contains a guard + serialization that should make that call impossible, and a **canary log line** that prints in the Metro terminal when a device runs the current bundle.
- **The one decisive test has not been confirmed yet:** does the Metro terminal print
  `[tour] bundle marker: v2-coordfix-statescrim-nocrossfade` when the phone launches?
  - Prints + error gone → everything was bundle staleness, done.
  - Prints + error **still appears** → the staleness theory is wrong, the guard is insufficient, and the RevenueCat trigger is something not yet identified. Go to "If the marker prints and the error persists" below.
  - Doesn't print → the phone is still not receiving code from this machine. Go to "If the marker never prints".

Claude's working theory has been bundle staleness; **Alex reports the error persists regardless**. That disagreement is unresolved — treat the theory as unproven, not fact.

---

## Setup facts

- App: Expo SDK 54 / RN 0.81, expo-router, New Architecture. Project at `C:\Users\alexa\code\Dosr.ai-new\dosr-ai`.
- Phone: iPhone running a **custom dev build** (not Expo Go — the error screen says "This development build").
- The dev build downloads its JS bundle from Metro at `http://10.100.1.34:8081`.
- This PC **is** `10.100.1.34` (verified via `Get-NetIPAddress`), and Metro listens on all interfaces (`:::8081`).
- Metro currently running: `npx expo start -c` started manually by Alex from `dosr-ai` (verified via process command lines). A separate Claude-managed `expo start --web` server existed earlier and **died silently mid-session** — see timeline.
- When the dev build cannot reach Metro, it silently runs its **embedded bundle** — whatever JS was baked in when the dev build itself was last compiled (`npx expo run:ios` / EAS). That embedded copy predates all of this session's fixes.

---

## Timeline (times from screenshots / logs where known)

1. Earlier session: tour v2 stages 1–6 built, wired, old v1 tutorial deleted. Verified on web extensively (see "What is verified" below).
2. Alex tests on iPhone → "so much is wrong": card problems, couldn't interact, broken visuals.
3. Fixes landed for device (details in next section): overlay-origin coordinate space, scrim rewritten state-driven, layout-animation ghosts removed, remeasure retries.
4. **~9:11** — Alex's screenshots (steps 2 and 3) show the **new** card/scrim rendering on the phone: step 3's outline, ticks, `MORE` engraving, armed dot all correctly placed. Step 2's spotlight missing (registration race, retry added later). A ghost unstyled "Next" visible (layout-animation bug, later removed).
5. Sometime after ~9:11 — the Claude-managed dev server on port 8081 **died** (hook messages confirm "No preview server is running"). Phone reloads from this point could not fetch fresh code.
6. **~9:32** — screenshot: RevenueCat red box on launch. Consistent with running an old bundle (pre-guard), but see open question.
7. RevenueCat guard added (`isAnonymous()` check), then serialization (promise chain) so two session emissions can't double-fire `logOut()`. Only ONE `Purchases.logOut()` call site exists in the codebase (verified by grep).
8. **~9:45** — screenshot: dev build error page "Failed to load app from http://10.100.1.34:8081" → confirms the phone could not reach any Metro at that time.
9. Alex starts their own `npx expo start -c` (confirmed running from the correct directory).
10. Claude force-compiled the iOS bundle via
    `http://localhost:8081/node_modules/expo-router/entry.bundle?platform=ios&dev=true&minify=false`
    → **succeeded: 17.5 MB, HTTP 200.** Fresh bundle (with all fixes + canary) is in Metro's cache.
11. Alex relaunches → reports **the RevenueCat red box is still there**. Marker line not yet checked. **This is where things stand.**

---

## Code changes made this session (all typechecked, `tsc --noEmit` exit 0)

### Tour (new system, replaces deleted v1 InteractiveTutorial)
- `dosr-ai/lib/tourEvents.ts` — event bus (5 gate events + `wheel:opened/closed`).
- `dosr-ai/lib/tourTargets.ts` — measured-rect registry; degenerate-rect rejection; scroll + **re-measure** plumbing; `TOUR_TARGET_TIMEOUT_MS = 2000`; dev hook `globalThis.__tourTargets`.
- `dosr-ai/lib/tourSteps.ts` — 16 steps, fresh copy, 5 gates.
- `dosr-ai/lib/tourFlags.ts` — passive store; hides corner/empty-state mascots during tour (one-mascot rule).
- `dosr-ai/components/TourScrim.tsx` — evenodd mask; **all geometry from plain props/state** (animated SVG props removed after device failures); invisible touch blockers around the hole (touch pass-through that works on native + web); glow pulse via View opacity only.
- `dosr-ai/components/TourCard.tsx` — docked card, approved "Option B" look (step kicker + thin bar, jar speech bubble, `**bold**` spans); **no entering/exiting layout animations** (they left ghost buttons on RN 0.81 new-arch).
- `dosr-ai/components/TourOverlay.tsx` — dock rule, gating, resume (`tourDone`/`tourStep` keys), skip-confirm, wheel suppression; **overlay-origin coordinate space** (overlay measures itself with `measureInWindow` and renders rects relative to that — cancels any window-origin mismatch per platform); remeasure at step entry + retries at 400 ms / 1300 ms; canary log:
  `[tour] bundle marker: v2-coordfix-statescrim-nocrossfade`
- Wiring: `app/_layout.tsx` (TourProvider/TourOverlay), `app/(tabs)/index.tsx`, `app/(tabs)/library.tsx`, `app/(tabs)/profile.tsx`, `components/TabBar.tsx` (More/Learn slot registration — measuring wrapper moved OUTSIDE GestureDetector; wheel open/close emits), `components/Mascot.tsx` (corner hide + register + emit).
- Deleted: `components/InteractiveTutorial.tsx`, `lib/tutorialEvents.ts`, `lib/tutorialTargets.ts`, `lib/tutorialSteps.ts`.
- Dev-only harness route `app/tour-preview.tsx` has been removed post-sign-off; no route, link, or config referenced it.

### RevenueCat (`dosr-ai/lib/RevenueCatContext.tsx`)
- `logOut()` now guarded by `await Purchases.isAnonymous()` (the SDK throws + console.errors internally if logOut is called while anonymous).
- logIn/logOut serialized through a promise chain so overlapping session emissions cannot double-fire.
- `Purchases.isAnonymous()` confirmed to exist in the installed SDK's typings (`purchases.d.ts:444`).
- Note: the SDK `console.error`s **internally before** our try/catch sees anything — a red box can only be prevented by not making the bad call, not by catching it.

---

## What is verified, and where

| Check | Web | iPhone |
|---|---|---|
| Full 16-step run, all 5 gates | ✅ (Alex completed it; `tourDone` was written) | ⬜ not since fixes |
| Registry rect vs live element, per target | ✅ exact (≤0.1 px on all 5 registered targets checked) | ⬜ |
| Card docks opposite the hole; zero overlap | ✅ measured | Step 3 screenshot ✅ visually |
| Scrim hole/ticks/engraving placement | ✅ | Step 3 screenshot ✅; step 2 raced (retries added after) |
| Resume mid-tour after reload | ✅ | ⬜ |
| One-mascot rule | ✅ | ⬜ |
| Touch pass-through in hole (wheel drag) | ✅ (Alex performed both wheel gates) | ✅ pre-fix session (9:11) |
| RevenueCat red box gone | n/a (browser mode) | ❌ **still reported by Alex** |

---

## Open question — the part that does not add up

If the phone truly loaded the 17.5 MB bundle Metro compiled (which contains the guard), the launch-time `logOut` red box should be impossible from the app's only call site. Alex reports it anyway. Possibilities, in order of likelihood:

1. **Phone still not on that bundle** (fell back to embedded bundle again, or a cached older one). The canary line settles this in seconds — nobody has confirmed it yet.
2. **The guard's assumptions are wrong** — e.g. `isAnonymous()` resolving `false` while the SDK's native side considers the user anonymous (state mismatch between JS and native caches), or `configure()` racing the `[userId]` effect in a way not covered. Would need instrumentation (log `userId`, `isAnonymous()` result, and a stack marker around the logOut call).
3. **A logOut source outside this codebase's grep surface** — e.g. inside `Paywall`/`RevenueCatUI` templates or another dependency. Grep found only one call site in first-party code; third-party surfaces were not audited.

## Next steps, in order

1. Launch the app while watching the Metro terminal.
   - Marker prints → note whether the red box appears. Report both facts.
2. **If the marker never prints:** phone isn't getting code from this machine.
   - Same Wi-Fi; then in the dev build's launcher screen enter `http://10.100.1.34:8081` manually.
   - If it still fails: the dev client itself may be stale/broken → rebuild it once: `npx expo run:ios` (refreshes the embedded bundle too, permanently removing the stale-fallback trap).
3. **If the marker prints and the error persists:** the staleness theory is dead. Instrument `RevenueCatContext`:
   - log `userId`, `configuredRef.current`, and the result of `isAnonymous()` immediately before any logOut;
   - audit `components/Paywall.tsx` and any RevenueCat UI dependency for their own logOut calls;
   - **do not silence the red box.** An earlier draft of this doc suggested `LogBox.ignoreLogs([/LogOut was called/])` as a stopgap; that suppression is deliberately **not** present in the codebase. The root cause was fixed at the source in `e60d038`, which gates the identify effect on `sessionLoaded` so it can no longer act on an unresolved session — the cold-start path that logged a returning user out (and produced the red box) while Supabase was still reading its session from AsyncStorage. If this error reappears, it is new information about a real bug: investigate it, do not mute it.
4. Once launches are clean: walk the 16 steps on device and check each outline (per-step screenshots for anything off), then finish stage-7 acceptance (spec §7 checklist).

## Also worth knowing

- The red box is **dev-only noise**: production/TestFlight builds do not show red boxes, and the error does not break purchases or the tour. Annoying ≠ launch-blocking.
- `dosr-ai/app/tour-preview.tsx` was a dev-only preview harness; it has been deleted.
- CLAUDE.md is stale in places (says RevenueCat isn't installed; it is, with a context, paywall, and browser-mode web shim).
