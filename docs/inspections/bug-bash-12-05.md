# Bug bash 12-05: broken interactions before the first paying user

- **Ask (Fernando 12-05, work order item 3):** the app should feel bulletproof before 12-19. One
  broken interaction in a new user's first session kills the sale.
- **Scope:** Home, Log Dose, Food, Water, Library, Learn. Lifts and Gym Mode are another agent's.
- **Hunted:** drags, edits that don't save or save wrong, scroll jumps or resets on tap, double taps
  that double-log, empty/error/no-results states with no next step, sheets stacking or not opening,
  anything that blocks logging. Looks were out of scope.
- **Branch:** `fix/bug-bash` off `integration` @ `051a3cb`, worktree `Desktop\dosr-ai-bug-bash`.
- **Not repeated:** anything already OPEN in `docs/inspections/` (C1, C3, C5, C7, C8, sweep 11-29)
  or in the tracker's 11-21 Home / Food / Learn / logger notes, unless it is still broken and blocks
  a new user. Those are marked *(known, still broken)*.
- **Files other branches own (listed, not edited):** `feat/day2-return` (Home `app/(tabs)/index.tsx`,
  `app/_layout.tsx`, `ReminderAsk`, `reminderPlan`, `notifications`, `LiteSheet`, `FirstDosePaywall`,
  `StreakGuard`, `firstWeek`), `fix/learn-claims-2` (`scripts/gate.mjs`, `learn-check.mjs`,
  `package.json`), `fix/gym-drag-edit` (Lifts / Gym Mode).
  `feat/nutrition-v2` (`Desktop\dosr-ai`) has had no commit since 11-13, forks from 10-18 and its work
  already reached `integration` by squash merges (`12ae7ad`, `15be51a`, `fe858cd` build on it), so a
  merge from it would conflict on every food file whatever this branch does. Food/Water files were
  NOT edited; see the Food section.

Severity: **must** = blocks or loses a log for a new user · **should** = a real bug a user will hit ·
**nice** = edge case. Kind: **bug** = fixed here (smallest change, kit only) · **design** = Fernando
decides · **owned** = clear bug in a file another branch owns, listed only.

Paths are under `dosr-ai/`.

---

## 1. Home

| # | Sev | Kind | file:line | Repro in plain words | State |
|---|---|---|---|---|---|
| H1 | should | bug | `components/home/lite/QuickLogLite.tsx:65-90, 162` | *(known C1 #13, still broken)* Home → Q card → type "rice", tap **+** twice, then type ", banana". The rice snaps back to its guessed size. Removing a "No match" line comes back on the next keystroke too. Every new user's first food log goes through this sheet. | **Fixed:** new text carries each −/+ fix (and removals) to the same item by its own words, the rule the full Quick log already uses. Dictation uses it too. |
| H2 | nice | bug | `components/home/FocusCard.tsx:31-37` | *(known C1 #16, still broken)* GLP-1 user: leave the app open across a few days. "Lifts this week" keeps counting from the day the app launched. | **Fixed:** the window follows `useToday()` (midnight + resume). |
| H3 | should | owned | `app/(tabs)/index.tsx:959` (passes `showCard('lift')`) | *(known C1 #17, still broken)* GLP-1 Focus card → **Log a lift**: Home scrolls up and hops the K card instead of opening the lift sheet. "+ Log food" next to it opens the full Quick log screen, not the Q sheet. A button named "Log" that doesn't log. | Listed: `index.tsx` belongs to `feat/day2-return`. Fix = `onShowLift={() => play('lift')}` and give FocusCard an `onLogFood={() => play('food')}`. |
| H4 | should | owned | `app/(tabs)/index.tsx:1007-1020` | *(known tracker 11-21 Home OPEN)* K card → **Log one lift** swaps GymStartSheet's Modal for LiftLite's in the same render, with no `MODAL_HANDOFF_MS` wait. On iOS a second Modal presented while the first is still dismissing can fail to show. | Listed: Lifts/Gym scope + `index.tsx` owned by day2-return. |

Checked and fine on Home: WaterLite (each tap logs once, Undo chips keyed by the stored time, "Other"
waits 300 ms before pushing Water), QuickLogLite double-tap guard (`logged` ref), FoodLogSheet
one-shot Add, the Hand's tap/hold, HowOften → Stacks handoff (uses `MODAL_HANDOFF_MS`), TodayPlan
links, GoalReached / WeekRecap dismiss (persisted per goal / per day), no component defined inside a
component and no state-driven keys in `components/home/`.

---

## 2. Log Dose

| # | Sev | Kind | file:line | Repro in plain words | State |
|---|---|---|---|---|---|
| D1 | should | bug | `components/LogModal.tsx:380-392` (`pickRoute`) | Open Log Dose on a compound with a locked vial (the default) → **Change route** → Oral (or Nasal, Topical…). The dose stays locked "from your vial · tap to change once" and the unit pills don't respond, though an oral dose takes nothing from the vial. The user has to find the lock to type their amount. | **Fixed:** picking a route with no injection site drops the vial lock and its hint. |
| D2 | nice | design | `components/LogModal.tsx:572-576` | Search a compound that isn't in the library ("my blend"): "No compounds match" and nothing else. A new user with a custom or misspelled compound has no next step and can't log. | Design call: add a "Add “my blend” as your own compound" row (the Library's custom-compound sheet), or a "Check the spelling, or add your own in Library" line. |
| D3 | nice | design | `components/LogModal.tsx:666-684` | *(known C1 #14, still there)* The done screen always says "+1 dose · streak extended", then Home fires its own Ring/Shutter: two confirmations for one dose, and "streak extended" also shows for a back-dated dose. Doesn't block anything. | Design call already in C1 #14 (one confirmation). |

Checked and fine in Log Dose: double-tap Save (guarded by `pendingSave`), swipe-away inside the 2 s
celebration (save flushes on close and on background), midnight stamp (C8 #18 fixed), switching
compounds never carries the old amount (C8 #2 fixed), vial draw count by amount (C8 #12 fixed), every
host (Home, Sites, My vials, Blade) unmounts it only after the save has flushed, and the compound
picker says "Search to see all N" when the list is cut (C8 #14).

---

## 3. Food

Every Food file with a bug here (`app/more/plate.tsx`, `grocery.tsx`, `quick-log.tsx`,
`components/nutrition/*`) is in `feat/nutrition-v2`'s diff, so per the brief they are **listed, not
fixed**. That branch is parked (`Desktop\dosr-ai`, last commit 11-13, forked 10-18, its work already
squash-merged into `integration`), so if Fernando calls it dead, F1-F3 and W1 are each a few lines;
the exact change is described in the State column.

| # | Sev | Kind | file:line | Repro in plain words | State |
|---|---|---|---|---|---|
| F1 | must | owned | `app/more/plate.tsx:326-348` | Food → a meal's plate → **⋯** (Meal options) → **Scan a barcode**. The options sheet is swapped for the scanner's sheet in the same frame (`setSheet('scan')`, both kit `Sheet` = RN `Modal`). iOS won't present a Modal while another is still dismissing, so on an iPhone the scanner can fail to open and the plate's barcode path is dead. | Listed. Fix: close options first (`setSheet(null)` for every row), then `setTimeout(() => setSheet('scan'), 450)` (Home's `MODAL_HANDOFF_MS`). |
| F2 | should | owned | `app/more/grocery.tsx:259-266` | Plan → Grocery → **+** → **Find a food**: `setAdding(false); setSearching(true)` is the same Modal-on-a-closing-Modal swap. The food list may not open on iOS. | Listed. Fix: `setTimeout(() => setSearching(true), 450)`. |
| F3 | should | owned | `app/more/quick-log.tsx:166-173` | A user who said "Don't allow" to camera and photos taps **Snap it** (on Quick log, or Home's Q sheet, which opens Quick log on the camera). Nothing happens: no camera, no message. A dead button in the first food log. | Listed. Fix: when `res` is null, `setSnap({ error: "DOSR-AI can't reach your camera or photos. Turn access on in your phone Settings, or type it." })` (the screen already shows `snap.error`). |
| F4 | should | design | `components/nutrition/FoodSheet.tsx:368-380` | Search a food no source has ("grandma's chili"): "From USDA 0 · Packaged foods 0" and nothing else. No next step. | Design call: a row under the zeros, "Not here? Scan its barcode" (the scanner is already in this sheet) or "Add it as your own food" (needs a small form; none exists in this sheet). |
| F5 | nice | design | `components/nutrition/FoodSheet.tsx:750` | Scan a barcode the databases don't know: "…isn't in the food database. Search it by name instead." No button; the user has to find the back arrow, then the search box. | Design call: a "Search by name" button under the message (back to the list, search box focused). |
| F6 | should | design | `app/more/quick-log.tsx` footer | *(known C1 #26, still there)* Quick log opens with the keyboard up and "Log N items" sits in a footer the keyboard covers on iOS. | Already in C1 #26. |

Checked and fine in Food: "Log the plan" 1.5 s double-tap guard, plate stepper to zero has Undo,
Clear plate has Undo, Quick log's `logged` ref, Food → Plan toggle, past-day arrows, FoodSheet's
scanner ↔ list switch (same `Sheet` instance, so no second Modal), recipe and pantry sheets (one
Modal at a time).

---

## 4. Water

| # | Sev | Kind | file:line | Repro in plain words | State |
|---|---|---|---|---|---|
| W1 | must | owned | `app/more/water.tsx:430-440` (`CustomSheet.press`) | *(known C3 #33, filed there as design, but it saves wrong numbers)* Water → **Custom**. The pad opens showing the last amount ("16"). Type 1, 2 to log 12 oz: it reads **1612**, and Log saves 1,612 oz. The day's water is wrong until the user finds the chip to delete it. | Listed (`water.tsx` is in nutrition-v2's diff). Fix: a `fresh` ref, true on open; the first key (not ⌫) replaces the text (`.` → `0.`); picks and −/+ set it false. |
| W2 | nice | design | `app/more/water.tsx:445-450` | Custom → **Earlier…** → a time later than now (9 pm at 3 pm): it logs at "now" without saying so. | Design call: cap the picker at now, or say "Logged at 3:04 pm". |

Checked and fine in Water: drink tiles log once per tap with the pour, entry chips delete with Undo
(C3 #16 fixed), WaterLite's undo chips, 250 ml stays 250 ml (C3 #32 fixed), past days judged by their
own goal (C3 #17 fixed).

---

## 5. Library

| # | Sev | Kind | file:line | Repro in plain words | State |
|---|---|---|---|---|---|
| L1 | must | bug | `app/(tabs)/library.tsx:441-449` (`handlePick`) | A free user with 2 stacks (the free cap): Library → any compound → **Add to stack** → **Create new stack with …**. The picker sheet closes and the paywall is asked for in the same frame. The paywall is a root `Modal` (`FirstDosePaywall`), and iOS won't present a Modal while another is still dismissing, so the sheet just closes and nothing appears. The one moment a free user asks for more is a dead tap: a lost sale. | **Fixed:** the paywall opens 450 ms after the picker closes (Home's `MODAL_HANDOFF_MS` beat). |
| L2 | should | design | `app/(tabs)/library.tsx:2390-2400` | *(known C7 #24, still there)* Search "xyz": "No compounds match those filters", with "Request it" lower down that opens an empty form. No "Clear search / show All" and the typed name isn't carried into the request. | Already in C7 #24. |

Checked and fine in Library: the compound page is an overlay (list scroll kept, Android back
closes it, C7 #1 fixed), search ignores spaces/dashes/case (C7 #5), Lifts stays mounted across the
switch (C7 #7), Custom tab falls back to All after the last delete (C7 #8), duplicate custom
compounds are refused (C7 #9), deleting a custom compound takes it out of stacks and says so
(C7 #11), one confirmation for Add to stack (C7 #20), the request sheet treats FormSubmit's
200-with-failure as an error and offers email, the + Custom paywall opens from the list (no sheet
open, so no handoff issue).

---

## 6. Learn

| # | Sev | Kind | file:line | Repro in plain words | State |
|---|---|---|---|---|---|
| E1 | nice | bug | `components/learn/LearnHome.tsx:57-64`, `app/learn/path/[id].tsx:27-28, 92-95` | Learn → double-tap **Start** on Today's minute (or a lesson row on a path, a path card, an App guide). The Learn stack slides in over ~350 ms, so the second tap lands on the button again and pushes a **second copy** of the lesson. Finish it, tap Done, and you're on the same lesson again. | **Fixed:** one push per 800 ms on every Learn door (Today's minute, Surprise lesson rows, path cards, App guides, the path's lesson trail). |
| E2 | nice | design | `app/learn/[id].tsx:93`, `path/[id].tsx:35`, `guide/[id].tsx:20` | *(known sweep 11-29 #3, remainder)* Opened from a cold-start link with nothing to go back to, Close does `router.replace('/social')` from a root-stack screen, which builds a second tab navigator. Rare (notification/deep link only). | Already in sweep #3: route it through `goTab('/social')`. Not blocking. |

Checked and fine in Learn: each card opens at the top (C5 #5 fixed), Android back steps one card
(C5 #6), slider values on the step grid with no float noise (C5 #1), the slider locks the page scroll
while dragged (C5 #17) and its thumb/fill have `pointerEvents="none"` so `locationX` is the track's,
"Lesson / Path / Guide not found" all have a way back (C5 #22, #25), the action button goes to a tab
through `goTab` (sweep #3), Surprise me walks the whole pool.

---

## Phone walkthrough (batch, before the build)

- Home → Q card → type "rice" → tap + twice → type ", banana" → rice keeps its bigger size; banana appears.
- Home → Q card → type "rice, zzz" → tap × on "zzz" → type " " → "zzz" stays gone.
- Log Dose on a compound with a locked vial → Change route → Oral → the dose box is typeable and the unit pills work.
- (GLP-1 stack) Leave the app open past midnight → Focus card "Lifts this week" counts the last 7 days from today.
- Free account with 2 stacks → Library → any compound → Add to stack → Create new stack → the sheet drops, then the Pro sheet opens.
- Learn → double-tap Start on Today's minute → one lesson opens; finish → Done → back on Learn (not the same lesson again).
- Learn → a path → double-tap a lesson → one copy opens.

Gate: `node scripts/gate.mjs integration` PASS (tsc clean, eslint 0/0, checks pass, 0 blocking).
