# Remount audit · "a tap resets the screen", app-wide

_Read-only inspection, 2026-12-06, `integration` **da5196c**. Queue item #53. CLAUDE.md design gate rule 10
("A tap never resets a screen", Fernando 11-17: "it restarts")._

**Scope:** everything under `dosr-ai/app` and `dosr-ai/components` (204 `.tsx` files), checked mechanically and
then by reading each hit. `QuickLogLite`, `LiftLite`, `LogLiftSheet` (and QuickLogSheet, which isn't on
`integration` yet) were only read lightly, because `feat/one-logger` rewrites them. Anything found there is
marked **check on feat/one-logger**.

**How it was checked**
- An AST scan (TypeScript compiler) for any capitalised function that returns JSX and is declared inside another
  function. Result: **zero.** The only nested capitalised names are lookups of components that already exist
  (`const Glyph = STICKERS[id]`), which is fine.
- Every `key=` that uses an index, `Date.now()`, `Math.random()` or a built string (110 index keys and about 70
  composite keys). Almost all index keys already carry an `// index key: …` note from an earlier sweep, and all
  of those are on static or read-only lists.
- No `key` is tied to the theme, the units, the user, a `.length` or a date.
- All 131 `entering=` sites, and every keyed `Animated.*`.
- All 77 effects that start an animation, with their dependency arrays (none of them re-run because a dependency
  is unstable).
- Every `scrollTo` / `contentOffset`, every `FlatList`/`SectionList` `keyExtractor`, every early `return <Other/>`
  in a screen, every `Modal visible={…}`, the shared `Pressable`, `SheetDrag`, `LiteSheet`, `InSheet`, the kit
  `Sheet`, and the root/tab layouts and providers.

**Files read in full or in the relevant part:** `app/(tabs)/index.tsx`, `app/(tabs)/library.tsx`,
`app/more/history.tsx`, `app/more/calc.tsx`, `app/more/stacks.tsx`, `app/more/pantry.tsx`,
`app/more/progress.tsx`, `app/more/sites.tsx`, `app/learn/[id].tsx`, `app/learn/path/[id].tsx`,
`app/_layout.tsx`, `components/gym/{GymMode,GymLoader,GymStartSheet,GymModeCard,InSheet}.tsx`,
`components/LogModal.tsx`, `components/home/{TodayHand,LiteSheet,StreakChip}.tsx`,
`components/habit/HabitDial.tsx`, `components/progress/{ProgressHome,Shutter}.tsx`,
`components/nutrition/{FoodSheet,kit}.tsx`, `components/lifts/{BarbellLoader,HornLoader,LoaderPanel}.tsx`,
`components/{Pressable,SheetDrag,PandaTakeoff,Glossary,MyVials,ConfettiCannons}.tsx`,
`components/learn/{LearnText,LearnHome}.tsx`, plus a light read of `components/home/lite/*` and `LogLiftSheet`.

## Verdict

The app is already in good shape here. Rule 10's main causes are gone: no component is defined inside another,
index keys have been swept and labelled, providers and the root stack never swap their children, hidden tabs stay
mounted (`freezeOnBlur`, and Library uses `display: 'none'`), and the big entrance moments (the Hand's deal, the
habit dial's rev, the Progress shutter) run once per mount by design. What's left is a different pattern:
**switching between two views inside one sheet or screen with a `cond ? <A/> : <B/>`.** When the user comes back,
view A is rebuilt from scratch, so its scroll position, its local state and its entrance animation all reset. The
three biggest problems:
1. **The plan editor drops out of Edit mode after every "Add a lift"**, in three places (Gym Mode's Plan sheet,
   the Lift card's start sheet on Home, and the week page).
2. **Log Dose jumps back to the top after the full body map.** This is on the dose logging path.
3. **Gym Mode re-slides every plate onto the bar** when you tap "Load", "Go ↑" or a done set, even plates that
   didn't change.

## Findings

Ranked by what the user feels: a scroll or mode jump after a tap, then an animation that replays, then things
nobody can see. Severity: **must** = rule 10 broken on a common path · **should** = broken on a less common path,
or a visible replay · **nice** = invisible, or rare.

| # | severity | lens | file:line | what the user sees · why | smallest fix |
|---|---|---|---|---|---|
| 1 | **must** | correctness (rule 10) | `components/gym/GymMode.tsx:779` (`editing` state in `PlanEditor`), used at `GymMode.tsx:152-153`, `components/gym/GymStartSheet.tsx:45-49`, `components/gym/GymModeCard.tsx:161-165` | **Edit → Add a lift → pick → back = out of Edit mode, scrolled to the top.** "Add a lift" only shows while editing. Each host swaps `PlanEditor` for the picker (`adding ? <LiftPickerList/> : <PlanEditor/>`, or `sheet === 'add'` vs `'plan'`), so `PlanEditor` unmounts and its `editing` state is lost. Adding two lifts means tapping Edit three times. In Gym Mode the whole `PlanSheet` also remounts, so its scrim fades and the sheet slides in again (see #4). | Move `editing` up into the host: `PlanEditor({ editing, onEditing })`. Each host keeps one `useState`, which survives the swap. One prop pair, three call sites. (Or keep `PlanEditor` mounted with `display: 'none'` while the picker shows, the Library pattern.) |
| 2 | **must** | correctness (rule 10) · tunnel | `components/LogModal.tsx:518` / `:697` / `:718` (with `openFullMap` at `:292`, entered from `:919` and `:963`) | **Log Dose: scroll down to the site area, tap "Full body map", pick a site, and the form comes back at the top**, with the site you just picked out of view. The form's `SheetScroll` sits in the `screen === 'compounds' ? … : screen === 'map' ? … : <SheetScroll>` chain, so leaving it unmounts the scroll view. The form values survive because they live in `LogModal`. Save is pinned, so no extra tap, but this is the dose logger. The compound search does the same, but its chip is at the top, so nobody notices. | Keep the form mounted and hide it: render the `SheetScroll` always with `style={{ display: screen === 'form' ? 'flex' : 'none' }}`, and draw `compounds`/`map` as siblings. A smaller stopgap: keep `onScroll` y in a ref and `scrollTo` it in an `onLayout` after coming back. |
| 3 | **should** | feel (replay) | `components/gym/GymLoader.tsx:59-63` + `:88-103` (rebuild effect), triggered from `components/gym/GymMode.tsx:476`, `:479` and set-fix taps (`SetLadder`) | **Gym Mode: tapping "Load 100", "Go ↑", or a done set to fix it makes every plate slide off and back on the bar**, even the 45s that stayed. Any weight change from outside runs `asPlates()`, which gives **every** plate a new id. `BarbellLoader`/`HornLoader` key plates by id with a slide-in `entering`, so all of them remount. (Also: `makeable` at `:109-110` calls `asPlates()` during render, which bumps the id counter on every render. Invisible, but it's why the ids never line up.) | Reuse ids when rebuilding: match the new plate list against the current one by weight, in order, and keep the existing id for each match, so only the plates that are actually new get one. That's about 8 lines in `GymLoader` (same helper for `asHorn`). Make `makeable` use a pure check that doesn't mint ids. |
| 4 | **should** | feel (replay) | `components/gym/GymMode.tsx:150-153` with `components/gym/InSheet.tsx:20,24` | **Gym Mode sheets flicker when you hop between them**: Swap → "Pick my own" → back, or Plan → Add → back. Each hop unmounts one `InSheet` and mounts another, so the scrim fades in from zero again (it flashes clear and dark) and the sheet slides up again. The sheet you go back to also forgets its scroll. | Give `InSheet` an `enter?: boolean` prop (default true), and pass `enter={false}` when the previous `sheet` value was a sibling (track it with a ref in `GymScreen`). Better: one `InSheet` host whose title and content switch, so the scrim never remounts. Fix #1 at the same time. |
| 5 | **should** | correctness (rule 10) | `app/more/history.tsx:1324` (`sections={tab === 'history' ? sections : NO_SECTIONS}`), header tabs at `:1206`, row entrance at `:877` | **History → Calendar → History brings you back at the top, and every visible dose row plays its FadeInDown again.** Swapping the data to an empty list unmounts every row, and switching back mounts them fresh. | Keep both views mounted and hide the inactive one: `display: 'none'` on the calendar, and `sections` stays put while the calendar header sits above the list. Or save the offset and restore it. Rows: skip `entering` after the first mount (a `seen` ref set). |
| 6 | **should** | correctness (rule 10) | `app/more/pantry.tsx:124` (`if (list) return <ShelfList …/>`), opened from `:171` | **Pantry: scroll to a shelf, tap "See all", tap back, and you're at the top of the pantry.** The early return swaps the whole screen tree, so the pantry `ScrollView` unmounts. | Render `ShelfList` as an overlay (absolute fill, like Library's `DetailView`) over a pantry that stays mounted, or push it as a route (`params.shelf` already exists). |
| 7 | **should** | correctness (rule 10) | `app/more/stacks.tsx:649` (`<Modal visible={!away}>`), triggered at `:820` (`RouteNote onLeave`) | **New stack sheet: tap the pin-lesson link next to a compound, read it, come back, and the sheet slides up again scrolled to the top.** The draft is kept (good, that was the 11-xx fix), but `visible={false}` unmounts the Modal's children, so the `ScrollView` inside starts at 0. The link sits on a compound row, below the name and length fields. | Store the scroll y in a ref (`onScroll`) and `scrollTo` it in the `ScrollView`'s `onContentSizeChange` the first time after `away` flips back. That's 5 lines. |
| 8 | **should** | feel (replay) · check on feat/one-logger | `components/home/lite/LiftLite.tsx:62` + `:75-83` (`load()`); `components/lifts/LogLiftSheet.tsx:612-620` (`applyWeight`) and `:776-778` | Same as #3 in the one-lift logger and the full lift sheet: **tapping a logged set to edit it, or tapping last time's weight, re-slides every plate.** `asPlates()` mints new ids for the whole bar. | Same id-reusing rebuild as #3. Put it in one shared helper (e.g. `lib/plates.ts`) so all three loaders use it. Check whether one-logger already changed this. |
| 9 | nice | feel (replay) | `components/gym/GymStartSheet.tsx:32` (`above={adding ? undefined : above}`) | Home Lift card → Add a lift → Done adding: **the played card above the sheet rises in again** (`PlayedCard` remounts and its rise spring replays). Small, but it adds to #1's "it restarted" feel. | Keep `above` passed while adding (it's behind the sheet anyway), or hide it with opacity instead of unmounting. |
| 10 | nice | feel (scroll) · check on feat/one-logger | `components/lifts/LogLiftSheet.tsx:910` (`pickerOpen ? picker : form` inside one `ScrollView`) | The opposite of #2: the picker and the form share one scroll view, so **the picker can open part-way down** (at the form's offset), and the form can come back at the picker's offset. | `scrollTo({ y: 0 })` when the picker opens, and restore the form's offset when it closes. |
| 11 | nice | feel (replay) | `app/more/history.tsx:877` (`DoseRow` `entering`), the list is a `SectionList` | On a long history (more than about 10 screens), **rows fade up again when you scroll back** to a part the list had dropped (virtualization unmounts far rows, and remounting replays `entering`). | Only animate rows that were added after the screen opened: compare `dose.id` against a ref of the ids seen at mount. |
| 12 | nice | feel (replay) | `app/more/calc.tsx:1074` (Blend result, `filled.length > 0 && valid && <Animated.View entering={stagger(1)}>`) | While typing in Blend, **the result card disappears and fades back in** each time a field passes through empty or invalid (e.g. deleting a digit to retype it). | Keep the card mounted and dim its numbers to "—" when the input is invalid. |
| 13 | nice | invisible | `components/gym/GymMode.tsx:813` (`key={\`${r.id}${k}\`}` on `DragRow`) | Nothing visible today. After a drag-reorder or a remove, every row below the change gets a new key and remounts. It would start to show if rows ever get their own state or an entrance. The index is there because a lift can appear twice in a day. | Give plan entries a stable id (or use `occurrenceKey(rows, k, r => r.id)`, like `stacks.tsx:798` already does). |
| 14 | nice | invisible | `components/Pressable.tsx:50,79,90` | Nothing visible. Every press runs `setPressed` twice, which re-renders the button even when `style` isn't a `({ pressed })` function (most buttons). The children don't re-render, so the cost is small, but this is the most-used component in the app. | Only `setPressed` when `typeof style === 'function'`. |

**Counts:** must 2 · should 6 · nice 6.

## Consistent already (keep, and copy to the screens above)

- **No component defined inside another**, across the whole app (AST scan, 0 hits). The `renderX()` helpers that
  do exist (`onboarding` `screen()`, `FoodSheet` `row()`) are plain calls that return JSX, not new component types.
- **Library keeps both halves mounted** (`app/(tabs)/library.tsx`: Compounds and Lifts switch with
  `display: 'none'`, and `DetailView` is an overlay keyed by compound id). This is the pattern for #2, #5 and #6.
- **The labelled index keys.** Every remaining index key says why it's safe (`// index key: static list (…)`).
  `stacks.tsx` uses `occurrenceKey` where names can repeat. Keep the convention: the gate could require the
  comment.
- **Animations meant to run once are written to run once:** the Hand's deal (`TodayHand.tsx:268`, mount only),
  the habit dial's rev (`HabitDial.tsx`, "once per mount on purpose"), `ConfettiCannons` (pieces made once in a
  `useMemo`), and the Progress shutter (a UI-thread `entering`). New logs step these animations forward instead
  of replaying them.
- **Deliberate resets are commented and scoped:** Gym Mode scrolls to the top only when the lift changes
  (`GymMode.tsx:309-312`), a lesson opens each card at the top (`learn/[id].tsx:73-80`), and calc's
  `scrollTo(0)` only runs when the mode or tab changes. `TodayHand`'s `f/e` pip key replays the pop on fill on
  purpose, and says so.
- **Root and providers never swap children:** every provider's value is `useMemo`'d, the `Stack` has no
  `key`, and tabs plus the More stack use `freezeOnBlur`.
- **The stacks "away" pattern** (`stacks.tsx:617`) hides a Modal instead of closing it, so a draft survives a
  trip to a lesson. It only needs the scroll restore from #7.
- **Shared sheets** (`SheetDrag`, `LiteSheet`, kit `Sheet`) never key or swap their own root. Content swaps
  inside them reuse the same scroll view.

## Proposed line for the dosr-verifier checklist

Add to Step 2, under **Remounts (rule 10)**:

> **A tap must not reset scroll or replay entrances:** when a sheet or screen switches views with `cond ? <A/> : <B/>`, an early `return <Other/>`, `Modal visible={…}` or swapped list `data`, coming back to A must keep its scroll offset, its local state (edit mode, expanded rows) and skip its `entering`. Keep A mounted (`display: 'none'`), lift its state, or restore the offset. Rebuilt lists (plates, sets) must reuse ids for unchanged items.
