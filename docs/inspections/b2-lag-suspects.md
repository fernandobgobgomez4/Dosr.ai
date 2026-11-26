# B2 · Lag suspects, app-wide

_Read-only code inspection, 2026-11-26, `integration` cac31f5. Track B in `docs/inspection-plan.md`.
Fernando: "sometimes the app is still laggy for some reason and we need to find the culprit."
Confidence per row: **certain** = the code does this · **likely** = it does this and it costs
frames on a heavy account · **check** = measure before fixing (B1)._

## The short version

The app already has the big, easy perf wins (hidden tabs freeze, providers memoized, storage
writes batched, Reanimated animations). What's left is **work that grows with your history**:
every log makes the app re-render and re-serialize more than it needs to, and the more someone
has logged, the heavier that gets. That fits "sometimes laggy" and explains why it would get
worse for daily users, the people who matter most.

## Ranked culprits

| # | Culprit | Where | Confidence | Why it lags | Fix | Size · ships as |
|---|---|---|---|---|---|---|
| 1 | **One giant data context.** ~30 pieces of state (doses, stacks, lifts, food, weights, photos, profile, *and 5 social lists that ship switched off*) in one `useAppData()` value read by **88 files**. | `lib/AppDataContext.tsx:246-808` | certain (re-render) · likely (the main cost) | Any change, a glass of water or one set, makes a new value, so **every mounted component that reads `useAppData()` re-renders**: the screen you're on, any open sheet, and the always-mounted root pieces (Gym host/pill, More wheel, tour). `freezeOnBlur` only covers *hidden* tabs. Only **6 `React.memo`** in the app, so each re-render runs down the whole tree. | Split into slices (doses+stacks · lifts · food+water · body · profile · social) or one store with selectors (`useSyncExternalStore`, or zustand), so a component only wakes up for what it reads. Do it one slice at a time, hottest first: water → lift sets → food. | L, one slice per branch · OTA |
| 2 | **Sync serializes whole tables on every edit.** 25 effects run `JSON.stringify(<entire table>)` straight after each change, *before* their debounce timer. | `lib/SessionContext.tsx:850` (doses), `:968` (weights) and 23 more; `lib/syncRows.ts:23,34` stringifies every row twice per push | likely | Logging one dose turns your whole dose history into text on the JS thread, right when the tap's animation should be running. It grows with history. | Move the compare inside the timeout, or swap it for a cheap change counter. The pushes already send changed rows only. | S · OTA |
| 3 | **Lift sheet re-sorts all lift history on every render.** No `useMemo` in a 1,685-line component. | `components/lifts/LogLiftSheet.tsx:374, 382, 462, 507` | certain | Each stepper tap or keystroke re-filters and sorts every session you've ever logged (several times), in the logger that's used mid-workout. | `useMemo` one "last session per lift" map and one sorted weights list, keyed on the arrays. | S · OTA |
| 4 | **History draws every day ever logged at once.** `ScrollView` + nested `.map` over all dates and doses. | `app/more/history.tsx:945, 982, 1057` | certain | Opening History builds every row up front. A year of daily logs = hundreds of rows before the first frame. | `SectionList` (a day = a section) so only what's on screen renders, or show the last 30 days + "Load more". | S–M · OTA |
| 5 | **Launch reads every key one by one, social included.** Each `usePersistentState` does its own `AsyncStorage.getItem` + `JSON.parse` on the JS thread: about 30 keys, full histories plus 5 social keys for a feature that's off. | `lib/storage.ts:212-218`, `lib/AppDataContext.tsx:254-264` | check | Launch time and the first seconds of scroll grow with data. | Stop loading social keys while `SOCIAL_ENABLED` is false (OTA). Later: one `multiGet`, or MMKV (native = store build). | S (OTA) + M (store) |
| 6 | **60 files draw lists with `ScrollView` + `.map`.** | app-wide | check | Most are short fixed lists (chips, options): fine. Only lists that **grow with user data** matter: #4, Library's personal history (`library.tsx:955`), food/meal/recipe lists (C3). | Fix only the growing ones, during their section inspection. Not a blanket rewrite. | S each · OTA |

## Checked and cleared (not the culprit)

- **Hidden tabs:** `freezeOnBlur` on tabs, the More stack and the root groups (11-14).
- **Every other provider** (Session, Theme, RevenueCat, Mascot, Panda, Celebration, MoreWheel, Tour, Glossary): values are `useMemo`'d.
- **Storage writes:** batched and delayed (`lib/storage.ts:34-75`), no longer stringified per tap.
- **Animations:** 81 files on Reanimated, 3 on the old API, none with `useNativeDriver: false`.
- **Gym Mode timers:** the 1-second ticks live in tiny components (`TopBar`, `GymPillLive`), not the whole Gym screen. `RestPill` ticks 4×/s but is small: recheck if the pill stutters.
- **Images:** mascot PNGs are 384×384, ~100 KB each, 19 files: fine.
- **Splash:** 850 ms (was 1.8 s).

## How to prove it (B1), before and after each fix

1. **Turn on Sentry performance tracing** in a preview build (slow/frozen frames + screen spans), or temporarily log render counts on Home, the lift sheet and History.
2. Test on **Fernando's own account**, the heaviest real history there is. A fresh test account hides all of this.
3. Same steps before and after: log water ×5, log 3 sets, open History, cold launch. Write the numbers here.

## Suggested fix order

#2 and #3 first (small, safe, OTA, both on the hot path) → #4 → #1 one slice at a time, starting with water and lift sets → #5 with the next store build.
