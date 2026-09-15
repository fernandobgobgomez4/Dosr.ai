> **ARCHIVED — historical record, do not trust for current status.**
> Current as of **2026-06-06**. The June feature plan. The app has since shipped 1.0.2 and moved to maintenance mode.
>
> For what is true now: code and build facts live in the repo root `CLAUDE.md`;
> business and launch state lives in the vault at `WIKI/Dosr-AI/DOSR-AI.md`;
> open work lives in the vault `WIKI/Queue.md`. Archived 2026-09-14.

# DOSR-AI — Project Plan & Session Source of Truth

_Last updated: 2026-05-23. **Future Claude: read this file first.** Paths are relative to the RN app root `dosr-ai/dosr-ai/` unless noted._

## Project Snapshot
DOSR-AI is a peptide/compound tracking mobile app (~20 screens) being ported from a React **web** build (`dosr-ai/src/App.jsx`, ~19k lines, reference only) to **React Native / Expo** (Expo SDK 54 · expo-router · Reanimated · react-native-svg · gesture-handler · Supabase · AsyncStorage). Target platform: **iOS + Android** (Expo Go for dev). RN app root: `dosr-ai/dosr-ai/`. Current phase: **pre-launch** — wiring the Supabase data layer (local-first: AsyncStorage is primary, mirrored to cloud per domain) and clearing launch-blocking infra. All screens are functionally built.

## Active Work Stream
**UI / feature-polish pass — branch `feature/ui-polish` (2026-05-29).** Screen-by-screen polish against the user's feature to-do list. Committed: More-wheel dark/neon restyle + bouncy pop (8 tools, AI Coach moved to the corner mascot); Home greeting left-aligned + LogModal given Geist fonts; History calendar "fake" decorative bars → real monthly dose count; Progress log-lift selector restyled + set badges; Social feed filters → 2 dropdowns. Verified already-implemented (no change needed): AI Coach (mascot avatar + no moods), most of Social (share/3-dot, comment replies/likes, DM reactions/replies/profile/image), Food (demographics-based macros, day navigator, real food count, barcode lookup). **Held — needs external setup** (see new section below). Branch not pushed; commits authored as the corrected identity (see memory).

**Prior work stream — Supabase data-layer wiring ("go further" list) + launch blockers.**
- **Last completed:** `social friends + DM threads` — migration `0013` (`social_friends` jsonb doc + `dm_messages` rows). **✅ Group A (finish the data sync) is COMPLETE** — every local domain now mirrors to Supabase.
- **In progress — launch blocker #3 (RevenueCat):** **step 1 of 3 (install + SDK init) ✅ done** — `react-native-purchases` installed, `lib/RevenueCatContext.tsx` provider configures Purchases from the Test Store key in `app.json` (`extra.revenueCatApiKey`), identifies the Supabase user, and exposes `useRevenueCat()` (isPaid / offerings / customerInfo / purchasePackage / restorePurchases / loading). Wired inside `SessionProvider` in `app/_layout.tsx`. Remaining: **(2) paywall UI**, **(3) gating logic**. Blocker #3 stays UNCHECKED until all three are done.
- **Also queued:** Group B (images → Supabase Storage), C (realtime live updates), D (OAuth Google/Apple) — bigger lifts needing Supabase dashboard work; confirm scope before starting.
- **Pattern:** lift screen state into `lib/AppDataContext.tsx` (keep the same AsyncStorage key) → mirror via a `lib/*Sync.ts` module → orchestrate pull-on-login + debounced (600ms) echo-guarded push in `lib/SessionContext.tsx` → only the *writer* screen needs to switch to `useAppData()`.
- _Update this section as work shifts._

## Launch Blockers (Priority Order)
- [x] **1. Bundle ID** — `com.dosrai.app` set in `app.json` (`ios.bundleIdentifier` + `android.package`), commit `a9dbcbf`. ✅
- [x] **2. `eas.json`** — generated via `eas build:configure` (dev/preview/production profiles); EAS project linked (`projectId` in `app.json`), commit `1fa0bd8`. ✅
- [ ] **3. RevenueCat not installed** — no `react-native-purchases` in `package.json`, not initialized, no entitlement gates. ❌

## Supabase Schema — Actual State
- **Client:** `lib/supabase.ts` ✅ — 🟡 URL + anon key are **hardcoded** (L5–6), not read from `.env` or `app.json.extra` (those keys are effectively dead config).
- **Auth:** email/password ✅ (`app/sign-in.tsx`, `app/sign-up.tsx`); Apple/Google ❌. Deep link `dosrai://` ✅ (`lib/authDeepLink.ts` + `app.json` scheme).
- **Migrations:** `0001`–`0013` in `supabase/migrations/` — **all applied in Supabase** (verified 2026-05-23 via REST probe: demographics, user_settings, social_friends, dm_messages all exist). The data layer is live end-to-end.
  - ⚠️ **`0014_dose_logs_site` is NEW (branch `feature/ui-polish`) and NOT yet applied.** It adds `dose_logs.site` (nullable) so a dose logged with an injection site carries it in History. **Apply it in Supabase before running that branch**, or dose-log inserts will reject the unknown `site` column. (Pull tolerates it — uses `select('*')`.)

| Table (actual name) | Migration | RLS | Sync module | Screen consumer | Mirror |
|---|---|---|---|---|---|
| `profiles` | 🟡 `0001` alters (table predates repo) | ❌ not in repo (dashboard?) | `profileSync.ts` | `(tabs)/profile.tsx`, sign-in/up | ✅ |
| `stacks` | ✅ `0002` (ALTER) | ✅ | `stacksSync.ts` | `more/stacks.tsx` | ✅ |
| `dose_logs` | ✅ `0003` | ✅ | `doseLogsSync.ts` | `(tabs)/index.tsx`, `more/history.tsx` | ✅ |
| `custom_compounds` | ✅ `0004` | ✅ | `customCompoundsSync.ts` | `(tabs)/library.tsx` | ✅ |
| `symptom_entries` + `custom_symptoms` | ✅ `0005` | ✅ | `symptomsSync.ts` | `more/safety.tsx` | ✅ |
| `social_posts` + `post_comments` | ✅ `0006` | ✅ | `socialSync.ts` | `(tabs)/social.tsx` | ✅ |
| `weight_entries` + `lift_sessions` + `custom_exercises` | ✅ `0007` | ✅ | `progressSync.ts` | `more/progress.tsx` | ✅ |
| `bloodwork_draws` | ✅ `0008` | ✅ | `bloodworkSync.ts` | `more/labs.tsx` | ✅ |
| `site_logs` + `site_rest_periods` | ✅ `0009` | ✅ | `sitesSync.ts` | `more/sites.tsx` | ✅ |
| `nutrition_logs` + `nutrition_custom_foods` + `nutrition_prefs` | ✅ `0010` | ✅ | `nutritionSync.ts` | `more/food.tsx` | ✅ |
| `demographics` | ✅ `0011` applied | ✅ | `demographicsSync.ts` | onboarding + food (writers) | ✅ |
| `user_settings` | ✅ `0012` applied | ✅ | `settingsSync.ts` | `more/settings.tsx` + ThemeContext | ✅ |
| `social_friends` | ✅ `0013` applied | ✅ | `socialSync.ts` | `(tabs)/social.tsx` | ✅ |
| `dm_messages` | ✅ `0013` applied | ✅ | `socialSync.ts` | `(tabs)/social.tsx` | ✅ |

**Missing / not built:**
- ❌ `ai_coach_messages` — no table, no sync; AI coach chat (`more/assistant.tsx`) isn't persisted locally either.
- ❌ `cycles` — no table/sync (cycle screen `more/cycle.tsx` exists, stays local-only).
- **Name note:** the "injection_logs / progress_measurements / side_effects" names from earlier planning map to the *actual* tables above (`dose_logs`/`site_logs`, `weight_entries`&c., `symptom_entries`&c.).

## Open TODOs by File (post-blocker polish — 14 total, no FIXMEs)
- `app/(tabs)/profile.tsx` — L14 export buttons are visual-only stubs · L15 edit + retake-tutorial stubbed · L284 `EditProfileModal` not built · L441 data export needs an RN file API.
- `app/onboarding.tsx` — L966 spreadsheet/CSV compound import deferred.
- `app/more/progress.tsx` — L2088 "share to Social" not wired (needs Social PostComposer).
- `lib/AppDataContext.tsx` — L263 `addDose` doesn't fire streak-milestone celebration / mascot reaction.
- `components/Brand.tsx` — L53 use Geist Mono family once fonts load.
- `components/Celebration.tsx` — L194 gradient button via expo-linear-gradient (solid accent for now).
- `components/ErrorBoundary.tsx` — L28 report to crash-reporting service once backend exists.
- `components/Mascot.tsx` — L7 & L155 scan-line animation renders static (web used SVG `<animate>`).
- `components/StreakFlame.tsx` — L3 365-tier plasma motes render static.
- `components/LogModal.tsx` — L3 plain TextInputs instead of `@react-native-community/datetimepicker`.

## Confirmed Done (skip in future audits)
- ✅ Privacy Policy
- ✅ Terms of Service
- ✅ Medical Disclaimer
- ✅ All ~20 screens built (functionally complete)
- ✅ Screen 8 (More radial menu) rebuilt — 9-sector vibrant wheel + glowing More button

## Deferred Post-Launch (intentional, past v1)
- Apple / Google social login (email/password only for v1 — `sign-up.tsx`)
- Female-body SVG for injection sites (`more/sites.tsx` imports `MALE_*` paths only; defaults to male)
- AI coach message persistence + `ai_coach_messages` sync
- `cycles` table / cloud sync
- Mascot scan-line animation (`Mascot.tsx`), StreakFlame plasma motes (`StreakFlame.tsx`), Celebration gradient button
- Edit Profile modal + data export/download (`profile.tsx`)
- Spreadsheet/CSV import (`onboarding.tsx`)
- Crash-reporting service (`ErrorBoundary.tsx`)
- DateTime picker in log modal (`LogModal.tsx`)

## Session Protocol (future Claude)
1. **Read this file first** to orient — don't reconstruct state from scratch.
2. **Don't re-audit "Confirmed Done"** items.
3. **Don't get pulled off the Active Work Stream** by tangents — note a tangent here, don't chase it.
4. **Keep this file current:** update *Active Work Stream* and check off *Launch Blockers* as they complete.
