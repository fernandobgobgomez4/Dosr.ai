# Dead code: the six big dose screens + Social, surgically

- **Scope:** `app/more/calc.tsx` (1911), `safety.tsx` (1879), `labs.tsx` (1747), `stacks.tsx` (1630),
  `history.tsx` (1378), `sites.tsx` (1347), the components only they import (`MyVials`, `SaveVialSheet`,
  `InteractionsView`, `SerumLevelsView`, `CalendarView`, `BloodworkUploadSheet`, `stacks/StackViews`,
  `stacks/StackSheets`, `stacks/RouteNote`), and every Social piece (`app/(tabs)/social.tsx`,
  `app/message/[id].tsx`, `lib/socialSync.ts`, `lib/creators.ts`, `lib/communityTemplates.ts`,
  `components/SocialComingSoon.tsx`, the Social parts of `AppDataContext`, `SessionContext`,
  `dataMigration`, `storage`, `profile.tsx`, `TabBar`, `(tabs)/_layout`, `Mascot`, `featureFlags`).
- **Read in full:** the six screens. **Read in part:** the screen-only components (structure, state,
  modals, comments), the Social files listed above (entry points, state, sync, imports).
- **Tools (the proof):** `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` (0 hits in all six
  screens and their components; the only 12 hits app-wide are outside scope), a script that counts every
  top-level declaration's references across `app/components/lib` (0 unused), a script that checks every
  `useState` pair is both read and set (0 dead state), `grep` for flags, commented-out code, web-build
  pointers, importers of each Social symbol.
- **Not repeated from sweep 11-29:** #6 (Social size), #8 (Mascot jar), #11–#13, #16 (FREE_HISTORY_DAYS),
  #20 (Vite prototype). This report is the *how* for #6.
- **Commit:** `integration` @ `dce3250`. **Date:** 2026-11-29. In flight and not judged: `fix/sweep-11-29`
  (edits `TabBar`, `Mascot`, `interactions.ts`), `feat/first-day` (edits `TourOverlay`, `tourSteps`,
  `nutrition/kit`).

## Verdict

**The six big dose screens are not big because of dead code.** The compiler finds no unused locals,
there is no switched-off flag, no commented-out block, no state that's set and never read, and no
handler that's never wired. Real dead code there is about **50 lines** safe to delete, plus about
**235 lines** that are dead or duplicated but need a call from you (the bloodwork free wall, a safety
rule that can never fire, and a second "length" control in the stack editor). What makes them long is
**repetition**: each screen hand-builds its own bottom sheets (13 copies), its own back-and-title header
(5 copies), its own tab strip (4 copies) and near-identical chips. Folding those into the kit is about
**1,050 lines**, but it changes how things look, so it's batch 2, not dead-code removal.
**Social is where the dead weight is:** about **4,400 lines** that can never run while `SOCIAL_ENABLED`
is false. All of it can go to an archive branch **without touching Learn**, because Learn only needs
the `social` route *file name* and one line in it. Biggest three: (1) Social feed + DMs + sync,
about 4,400 lines; (2) 13 hand-built sheets, about 450; (3) 5 hand-built screen headers, about 150.

## Part 1: the six dose screens

### 1a. Dead: can never run or show

| # | Lines saved | Risk | Where | Proof | What to do |
|---|---|---|---|---|---|
| D1 | ~90 (call) | **needs Fernando** | `labs.tsx:44-48, 943-946, 977-993, 631-657, 1119-1148, 1247-1279` | `FREE_DRAW_LIMIT = 0` (line 48). So for a free user `lockBefore = sortedDraws.length`: **every** draw chip is locked, `comparePre` is set to an index past the end (so Compare shows two headers and zero rows), and the "Unlock older draws" banner's test `length > 0` is always true. The comments still describe "the 3 most recent are free" (943-944, 977-981). **And it leaks:** `drawIdx` is set to the latest draw, so Overview, Panels and Insights show that draw's full values while its chip shows a lock. | Pick one: (a) free users see their latest draw → `FREE_DRAW_LIMIT = 1` and fix the comments (0 lines saved); or (b) bloodwork is Pro-only all the way → replace the view with one paywall card for free accounts and delete the locked-chip, banner and lockBefore machinery (~90 lines). |
| D2 | ~26 (call) | **needs Fernando** + coordinate with `fix/sweep-11-29` | `lib/interactions.ts:63-79` (`aas_lipids`), the `ctx` parameter (`:31, :386`), `InteractionsView.tsx:600-602`, `interactions.check.ts:26-27, 36, 65, 78` | The only call that passes a context passes `{ labs: {} }` (`InteractionsView.tsx:602`); the other (`:506`) passes none. So `ctx.labs.hdl` is never set and the rule **can never fire** in the app; only the check file keeps it alive. The comment ("Bloodwork screen unbuilt") is stale: Labs is built. **Wiring it up would break a never-violate rule** (it reads an HDL value and says "Address lipids first" = bloodwork interpretation). | Delete the rule, the `ctx` plumbing and its 5 checks. `fix/sweep-11-29` adds Sustanon cases to the same checks (sweep #2), so do this after that merges. |
| D3 | ~75 (call) | **needs Fernando** | `stacks.tsx:73-79` (`WEEK_PRESETS`), `179-226` (`WeekChip`, `WeeksChips`), `1198-1217` (Edit sheet "Total length") | Two controls write `stack.weeks`: the Edit sheet's chips and the 11-08 `CycleSheet` (`StackSheets.tsx:156-224`, reached from the card's cycle button and the ⋯ menu). Only `CycleSheet` sets a start date; the Edit sheet's length counts from whenever the stack was created. "Ongoing" in one = "Stop tracking as a cycle" in the other. | Keep `CycleSheet` as the one place for length; drop "Total length" and its two chip components from the Edit sheet. |
| D4 | ~45 (call) | low | `InteractionsView.tsx:81-118` (`ShimmerBar`), `:123-133` (the 1.5 s `setTimeout`) | `analyzeStack` is synchronous. The "scanning" stage is a fixed 1.5 s wait ported from the web build, i.e. fake loading. | Your call on feel: show results at once and delete the shimmer + stage, or keep it as theatre. If kept, see X7 (it's a duplicate). |
| D5 | ~45 comment lines | none | `calc.tsx:1-4, 43, 52, 111-119, 128-131`; `safety.tsx:1-3`; `labs.tsx:1-7, 943-944`; `stacks.tsx:1-4, 1356`; `history.tsx:1-3`; `sites.tsx:1-4`; `InteractionsView.tsx:1-3, 77-78, 600-601`; `SerumLevelsView.tsx:2-3, 36, 48`; `CalendarView.tsx:2-4`; `BloodworkUploadSheet.tsx:1-7, 61` | Pointers to `App.jsx.txt:<line>` (a chat-lane file, never in this repo; sweep #20 deletes the Vite prototype too). Stale claims: "3 most recent" (labs), "Bloodwork screen unbuilt" (Interactions), "PDF moves to the cloud in 1.0.1" (Bloodwork sheet), an orphan "Syringes" section header with an empty body and a sentence cut off mid-word (calc 111-131), "Stack card" over the screen component (stacks 1356). | Rewrite each header to one line saying what the screen is now; delete the line-number pointers. |
| D6 | 2 | none | `sites.tsx:428, 765` | `onDelete?` is optional and guarded, but the only caller always passes it (`:1310`). | Make it required, drop the guard. |
| D7 | 2 (+re-indent) | none | `sites.tsx:1008-1009, 1283` | An empty `<>…</>` and a "BODY MAP" marker left from the History tab removed on 10/07; the screen has one section. | Unwrap. |
| D8 | 0 | none | `history.tsx:6-7` | `import {\n useVials }` sits between two other imports, broken across lines. | Reformat. |

**Checked and not dead:** `sites.tsx:611-652` (the "Pick a compound" empty state in the edit sheet) looks
unreachable, but a cloud-pulled site row can carry an empty compound (`sitesSync` defaults to `''`), so
keep it. Every `useState`, prop and top-level helper in the six screens is read somewhere.

### 1b. Duplicated: the real reason they're long (batch 2, changes visuals)

| # | Lines saved | Risk | Copies | Canonical | Note |
|---|---|---|---|---|---|
| X1 | ~450 | medium | 13 hand-built bottom sheets (Modal + scrim + panel + grabber + title row + close): `safety.tsx:328-416, 815-898, 1104-1128`; `stacks.tsx:469-509, 649-695, 1111-1154`; `history.tsx:195-268, 391-468`; `sites.tsx:522-560`; `InteractionsView.tsx` ×2 (`ScanStackModal`, `StackPickerSheet`); `BloodworkUploadSheet.tsx`; the private `Sheet` in `StackSheets.tsx:27-48` | `Sheet` + `SheetTitle` in `components/nutrition/kit.tsx:742-798` (the 11-21 "shared sheet" pick; already used by grocery, pantry, plate, water, AAS, coach report) | The kit sheet adds drag-to-close and uses the kit card colour, so each one looks slightly different after. One screen per commit, phone check each. |
| X2 | ~150 | low | 5 hand-built back + kicker + title headers: `calc.tsx:1772-1802`, `safety.tsx:1311-1357`, `stacks.tsx:1415-1440`, `history.tsx:1113-1185`, `sites.tsx:935-1006` | `SplitHeader` (labs already uses it) or a small `ScreenHeader` with an optional action slot | Also fixes three different header layouts for sibling screens. |
| X3 | ~130 | low | 4 hand-built tab strips: `safety.tsx:1362-1406`, `history.tsx:1190-1234`, `labs.tsx:1043-1087`, `sites.tsx:1018-1058` | `Seg` (calc's, or the kit's `Seg`) | Same shape, four style variants. |
| X4 | ~80 | low (same file) | `stacks.tsx` `UnitPill` (134-167), `WeekChip` (179-210), `TitrationChip` (228-259), `FreqChip` (422-445): identical select chips | one `SelectChip` in the file | Do after D3 (which deletes `WeekChip`). |
| X9 | ~70 | medium | compound search + list three times: `stacks.tsx:298-419`, `sites.tsx:785-865`, `SaveVialSheet` | one `CompoundSearchList` | Each has slightly different "From your stacks" rows. |
| X5 | ~55 | low (same file) | `calc.tsx` Powder hero `644-703` vs Liquid hero `1540-1600` (the three warning lines are copied word for word) | one `DrawHero` in the file | |
| X8 | ~45 | low (same file) | `safety.tsx` symptom tile in the picker `477-540` vs the quick-log grid `1478-1530` | one `SymptomTile` | |
| X7 | ~35 | low | `ShimmerBar` in `InteractionsView.tsx:81-118` and `BloodworkUploadSheet.tsx:107-140` | one component | Skip if D4 deletes the Interactions copy. |
| X6 | ~30 | low (same file) | `labs.tsx` locked draw chip `631-656` vs `1121-1147`; identical `onSave` for upload and manual `1674-1678` vs `1697-1701` | | Moot if D1 goes the Pro-only way. |

## Part 2: Social, surgically

**How Learn is wired today.** The second tab's route file is `app/(tabs)/social.tsx`. Its default export
returns `<LearnHome />` at line 2416, before any Social hook runs. `LearnHome` imports nothing from Social;
from the shared context it reads only `liftSessions` (`LearnHome.tsx:54`, `lib/learn/progress.ts:36`). So
Learn survives as long as the **route keeps its name** and that one line keeps rendering it.

### (a) Learn depends on it: keep, don't rename

| Piece | Why it stays |
|---|---|
| The route file `app/(tabs)/social.tsx` (shrinks to ~10 lines) and `Tabs.Screen name="social"` in `(tabs)/_layout.tsx:55` | The URL `/social` is the Learn tab: `TAB_PATHS` (`lib/navigation.ts:18`), the lesson / guide / path close buttons (`app/learn/[id].tsx:93`, `guide/[id].tsx:20`, `path/[id].tsx:33`), the TabBar (`:79, :370`) and the tour slot key `'social'` (`TabBar.tsx:56`, `tourSteps.ts:186`) all point at it. Renaming it to `learn.tsx` is possible (sweep #6, C5 #33) but touches all of those plus `feat/first-day`'s tour files: a separate change, your call, not part of the cleanup. |
| `components/learn/*`, `components/LearnGuides.tsx`, `lib/learn/*`, `lib/learnGuides.ts` | Learn itself. |
| `AppDataContext.liftSessions` | The only shared state Learn reads. |

### (b) Social-only and dead: safe to archive

First push a branch `archive/social-v1` from `integration` (everything below is recoverable from it).

| Piece | Lines | Proof it's dead | Move |
|---|---|---|---|
| `app/(tabs)/social.tsx` lines 1-2407 and 2418-2615 (feed, composer, publish-stack, discover, messages, templates, creator sheet, Social header) | ~2,600 | Every Social line sits after `if (!SOCIAL_ENABLED && LEARN_TAB) return <LearnHome />` (`:2416`); both flags are compile-time constants. | Replace the file with: import `LearnHome`, `export default function LearnTab() { return <LearnHome />; }`, plus a one-line comment pointing at `archive/social-v1`. |
| `app/message/[id].tsx` (DM thread + **DOSR Bot** reply engine) | 826 | Renders `SocialOffToHome` while the flag is off (`:118-120`); the only links to `/message/…` are in `social.tsx`. | Delete. Without the file, a stray `dosr://message/x` link would show expo-router's default "unmatched route" screen. Nothing has ever linked there, so it's acceptable. Keep a 6-line redirect stub if you'd rather. |
| `lib/socialSync.ts` | 269 | Imported only by `SessionContext`, whose four pulls all start `if (!SOCIAL_ENABLED) return` (`:609, 622, 828, 841`), which also keeps the four pushes from ever starting (their `*SyncReady` never turns true). | Delete. |
| `lib/communityTemplates.ts` | 148 | Imported only by `social.tsx`. | Delete. |
| `lib/creators.ts` (`DOSR_BOT`, `SAMPLE_CREATORS = []`) | 35 | Imported only by `social.tsx` and `message/[id].tsx`. | Delete. |
| `components/SocialComingSoon.tsx` | 44 | Shown only when `SOCIAL_PLACEHOLDER` is true; it's `false`. | Delete. |
| `AppDataContext`: types `SocialPost`, `CommentReply`, `PostComment`, `ChatMessage` (`:54-97`); 4 states + `SOCIAL_STORAGE` (`:20-22, 259-274`); actions `addPost` … `toggleReplyLike` + `rid` (`:474-558`); their interface fields (`:136-145, 230-234`), value entries, deps and 4 hydration flags | ~210 | Readers outside Social: none (grep of each name, see below). | Delete. |
| `AppDataContext.followersCount` / `followingCount` (`:169-172, 290-291` + value/deps) | ~15 | Persisted and **read from disk at every launch**, but only ever set by the legacy migration; shown only behind `SOCIAL_ENABLED` in Profile. | Delete with the Profile block below. |
| `SessionContext`: social imports (`:41-50`), `mergePostComments` + `mergeRecordById` (`:157-189`), destructure (`:215-218, 255-258`), 4 `*SyncReady` states, 4 snapshot refs, their resets (`:503-541`), 4 pulls (`:606-633, 825-851`), 4 push effects (`:946-977, 1432-1463`) | ~190 | Gated off as above. | Delete. Run `tsc`: every leftover reference is a compile error, so nothing can be missed silently. |
| `dataMigration.ts:60-66, 75-76` (the 4 Social claim rows + 2 follower rows) | 8 | They write into state that's being removed. The old flat keys stay on users' phones, untouched and never read (a few KB). | Delete; the archive branch notes "re-run the claim for these keys if Social returns". |
| `profile.tsx:1129-1141` (handle line) and `:1175-1215` (Followers / Following), plus the reads they need (`:601-602`, `handleAt` `:821`) | ~55 | Both blocks are `SOCIAL_ENABLED && …`. | Delete. Whether the @handle should show on Profile without Social is a design question; today it doesn't. |
| `featureFlags.ts`: `SOCIAL_PLACEHOLDER`, `LEARN_TAB` and their branches in `TabBar.tsx:42-60, 351-375`, `(tabs)/_layout.tsx:51-58`, `Mascot.tsx:209-211` | ~25 | Constants; with Social archived, slot 2 is always Learn. | **Keep `SOCIAL_ENABLED = false`** with a pointer to the archive branch, so the CLAUDE.md never-violate rule still names something real. Fold the other two. **Do the TabBar/Mascot part after `fix/sweep-11-29` merges** (it edits both files). |
| `Icon.tsx:192, 402` (`feed` outline + filled) | ~10 | Used only by `social.tsx`. | Optional; narrows `IconName`. |

**Total (b): about 4,400 lines.** Server side stays as it is: the `social_posts`, `post_comments`,
`social_friends`, `dm_messages` tables keep their RLS and `on delete cascade` (migrations 0006, 0013), and
`delete-account` lists Storage folders dynamically, so account deletion keeps working with no client code.

### (c) Shared: needs care

| Piece | Who else uses it | Decision |
|---|---|---|
| `components/Avatar.tsx`, `components/SignedImage.tsx`, `lib/storageUploads.ts` (`uploadImage`) | Profile, progress photos | Keep. The `'posts' / 'dm'` folder names in comments are harmless. |
| `components/InviteCard.tsx`, `app/invite/[code].tsx`, `lib/referrals.ts` | Profile, sign-up, Home | **Not Social.** Referrals are live server-side; none of these import any Social file. Keep untouched. |
| `expo-clipboard`, `expo-image-picker`, `expo-file-system` | Profile, InviteCard, History, Bloodwork | Keep the dependencies. |
| `usePersistentState`'s `{ enabled }` option (`lib/storage.ts:130-138, 197, 257, 269, 284, 298`) | Only Social passes it | Keep: it's ~15 lines of a reusable "switched-off feature" switch inside the core storage hook; removing it buys little and touches every screen's storage. |
| `username` / `usernameLastChanged` | Profile edit, profile sync | Keep (the handle still exists, it just isn't displayed). |
| The `social` route name | Learn (see (a)) | Keep. |

### Things you may want back (they live on in `archive/social-v1`)

- **DOSR Bot** (`message/[id].tsx` + `creators.ts`): a local fake contact that "replies" after a typing
  delay, built only to test the DM screen. It isn't a coach and has no AI; the real coach is
  `/more/assistant`. Nothing in it is worth reviving as a feature.
- **Community templates** (`communityTemplates.ts`): **don't revive these as they are.** They carry invented
  social proof ("12,847 adopters") and copy like "Standard semaglutide titration schedule", which sits
  close to the never-violate dosing-directive rule. The Stacks templates (`lib/protocolTemplates.ts`) are
  the live, reviewed set.
- **Referrals:** not affected. They're a separate system, live, and stay.
- **Feed/DM sync:** the cloud tables and any rows in them stay. Re-enabling Social later means restoring the
  branch, then re-running the 4 flat-key claims (comment at `dataMigration.ts:60-62`).

## Safe batch 1 (one branch after the 1.0.7 build; `tsc` + gate prove each step)

1. Push `archive/social-v1` from `integration`.
2. `app/(tabs)/social.tsx` → a ~10-line file rendering `<LearnHome />` (route name unchanged).
3. Delete `app/message/[id].tsx`, `lib/socialSync.ts`, `lib/creators.ts`, `lib/communityTemplates.ts`,
   `components/SocialComingSoon.tsx`.
4. Strip the Social types, state, actions, follower counts and hydration flags from `AppDataContext`; the
   Social pulls, pushes, merges, refs and ready-states from `SessionContext`; the 6 Social/follower rows from
   `dataMigration`; the two `SOCIAL_ENABLED` blocks (+ their reads) from `profile.tsx`.
5. Drop `SOCIAL_PLACEHOLDER` from `featureFlags.ts` and fold `LEARN_TAB` in `(tabs)/_layout.tsx` only; keep
   `SOCIAL_ENABLED = false`. (`TabBar` + `Mascot` wait for `fix/sweep-11-29`.)
6. D5–D8: rewrite the stale screen headers, drop the `App.jsx` pointers, make `onDelete` required, unwrap
   the Sites fragment, fix the History import.
7. X4 + X5 + X8 (same-file merges, no look change): `SelectChip` in Stacks, `DrawHero` in Calc,
   `SymptomTile` in Safety.

**Phone check after the branch:** open Learn from the tab bar (path, lesson, close → back on Learn);
run the tour to the Learn step; Profile shows no handle or follower row; sign out and back in (sync health
stays green, no `posts`/`threads` errors); Stacks: edit a stack's dose, unit, frequency, titration;
Calc: Powder and Liquid draw a syringe and pin the answer while typing; Safety: log a symptom from a
quick-log tile and from the picker.

**About 4,500 lines out in batch 1** (Social ~4,400 + ~50 dead + ~180 from the three same-file merges,
minus the new shared pieces).
**Batch 2 (visual, one screen per commit):** X1 sheets, X2 headers, X3 tab strips, X9 compound search, X7.
**Waiting on you:** D1, D2, D3, D4.

## Consistent already (keep, copy elsewhere)

- **History's list** (`history.tsx:711-1106`): `SectionList` with memoised `DayHeader` / `DoseRow` /
  `DayFooter`, date-keyed sections, stable `useCallback` renderers, refs for the delete path. This is the
  pattern for any growing list.
- **Calc's memo boundaries** (`SyringeSVG`, `SyringeRow`, `React.memo` with a comment on why) and the
  persisted per-user inputs (`reconLast`, `premixLast`, `blendLast`).
- **The Stacks edit sheet's local draft + 400 ms debounced write** (`stacks.tsx:1058-1090`), flushed on
  close and on background: no keystroke re-renders the whole context.
- **One-tap delete + 5 s Undo** everywhere in scope (symptoms, draws, doses with vial and site restore,
  site entries, presets, dot reset).
- **The kit `Sheet` / `SheetTitle`** and **`SplitHeader`**: the canonical pieces X1/X2 should converge on.
