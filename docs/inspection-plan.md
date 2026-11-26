# Inspection plan: phase 1 foundation

_Started 2026-11-26. Fernando's ask: "a good inspection, not just for flaws or errors, but for
things a designer should have designed in a certain manner," plus finding why the app is still
laggy. This is the list to work down, one row at a time, across sessions._

How a row gets done: run the **`dosr-inspector`** agent on the section → it writes
`docs/inspections/<section>.md` (findings ranked must / should / nice) → Fernando reads it → the
must-fixes become tracker rows → they go through the normal task flow (`docs/workflow.md`).
Inspect first, fix after: don't patch while inspecting.

---

## Track A: the design system (do first, every screen depends on it)

The baseline, measured 11-26 on `integration` 860dd29 across 206 `.tsx` files:

| What | Now | Target |
|---|---|---|
| Hard-coded colours | **185 distinct hex values**, 924 uses (`#000` ×221, `#ef4444` ×105, `#fff`/`#ffffff` ×86…) + **82 distinct `rgba()`** | every colour from `C` in `lib/theme.ts`; a fixed set of surface/border/overlay tokens |
| Font sizes | **44 distinct sizes** incl. half sizes (8.5, 9.5, 12.5…), 2,266 raw `fontSize` | the `TYPE` roles only (used 179 times today) |
| Font weights | 1,135 raw `fontWeight` next to the Geist families | weight comes from the font family, never both |
| Corner radius | **48 distinct values** (12, 14, 11, 10, 9, 8, 16 lead) | 4 radii (research 11-17: w4-radii) |
| Spacing | `SPACE` used **0 times** | `SPACE` steps only |
| Background | one flat `#070709` on every screen | a background with life (lab first) |

| # | Row | Output |
|---|---|---|
| A1 | **Lab: the DOSR-AI look.** Surfaces (bg → surface → card → raised), one border, one overlay, 4 radii, the type ladder, *and the background* (2–3 options: subtle depth, grain or slow light, no gradients-as-decoration, no glow per the 10-28 rule). Fernando picks. | picked tokens |
| A2 | Put the picked tokens in `lib/theme.ts` (+ `RADIUS`, surface roles). Add a gate check that warns on new hex/rgba/fontSize/borderRadius literals. | merged |
| A3 | Sweep: move every screen onto the tokens, **one folder per branch**, worst first (counts above per folder decide the order). Verifier on each. | merged, one per folder |

## Track B: lag

| # | Row | Output |
|---|---|---|
| B1 | **Measure before guessing:** turn on Sentry performance (slow/frozen frames, screen load spans) in a preview build, or log render counts on Home, Log Dose, Food, Gym Mode. Find the 3 worst screens. | numbers per screen |
| B2 | Known suspects to check first: **60 files draw lists with `ScrollView` + `.map`** (renders every row at once; only 3 use `FlatList`/`FlashList`), very large screens (`library.tsx` 2,459 lines, `calc.tsx` 1,886, `LogLiftSheet` 1,685, `FirstDosePaywall` 1,778), components defined inside components (rule 10), context values that re-render whole trees, sync work on the JS thread at launch. | ranked culprits |
| B3 | Fix the worst culprits, each verified with the same measurement as B1. | before/after numbers |

## Track C: section inspections (designer + lag + bugs)

Order = how often a user touches it. Each row is one `dosr-inspector` run.

| # | Section | Files |
|---|---|---|
| C1 | Home + the four loggers | `app/(tabs)/index.tsx`, `components/home/`, `LogModal.tsx`, quick logs |
| C2 | Lifts + Gym Mode | `components/lifts/`, `components/gym/`, `app/more/lift*.tsx`, `training.tsx` |
| C3 | Food + water | `components/nutrition/`, `components/water/`, `app/more/food, meals, plate, water*, recipe*, pantry, grocery, nutrition-*` |
| C4 | Onboarding + first run + sign-in | `app/onboarding.tsx`, `components/onboarding/`, `sign-*`, `verify-email`, `FirstDosePaywall`, `Paywall` |
| C5 | Learn | `app/learn/`, `components/learn/` |
| C6 | Progress | `app/(tabs)/progress.tsx`, `components/progress/`, `app/more/progress*` |
| C7 | Library | `app/(tabs)/library.tsx`, `LiftPlayer`, `InteractionsView` |
| C8 | Doses tools | `calc`, `sites`, `stacks`, `cycle`, `fill`, `labs`, `safety`, `MyVials`, `SerumLevelsView` |
| C9 | Settings, profile, More wheel, dialogs, toasts | `settings`, `profile`, `MoreWheel`, `AppDialogs`, `ShutterToast` |

## Track D: infrastructure gaps (from `docs/workflow.md` §4)

| # | Row | Who |
|---|---|---|
| D1 | Deploy `food-search` + set `USDA_API_KEY` | Fernando |
| D2 | Database backups (finish the paused job) | desk + Fernando (GitHub secrets) |
| D3 | GitHub Action: `gate.mjs` on every push to `integration` | desk |
| D4 | PostHog funnel: install → first log → day 7 → trial | desk |
| D5 | Sentry alert on new issues | Fernando (2 min in Sentry) |
| D6 | Staged OTAs: his call | Fernando |

## Order for the next sessions

1. **A1 lab** + **B1 measure** (they don't touch each other's files)
2. A2 tokens → then C1 inspection (Home) while A3 sweeps start
3. B2/B3 on the worst screens
4. C2 → C9, one per session, fixes between
5. D rows slot in whenever there's a build or a spare 20 minutes
