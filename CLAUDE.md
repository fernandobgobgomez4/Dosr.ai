# DOSR-AI — Standing Project Instructions

## Mobile-First Rule (Read This First)
This is a **mobile-first App Store app** built with Expo and React Native.
Every implementation must be production-ready for **iOS and Android App Store release**.

- Never implement web-only solutions, localhost workarounds, or Expo Go shortcuts
- If there are two ways to do something — a quick web/Expo Go version and a proper native mobile version — **always build the proper native version** even if it takes longer
- Before suggesting any implementation, ask: **"Will this work in a standalone App Store build?"** If no, do not suggest it
- Always flag when something requires a native module, deep link, or EAS build to test properly

---

## Stack
- **Framework:** Expo + React Native (managed workflow)
- **Routing:** Expo Router (file-based, `app/(tabs)/`)
- **Backend:** Supabase (auth + database) — client at `lib/supabase.ts`
- **Payments:** RevenueCat — **not yet installed**
- **Build/Deploy:** EAS Build — **`eas.json` not yet created**
- **AI:** Anthropic Claude API (AI Coach screen)

---

## Styling Rules (Apply to Every Screen)
- Inline `style` objects only — do NOT use NativeWind
- Solid accent color — no gradients, no glow effects
- Custom animated toggles (38×22 sliding pill) — not native Switch
- Geist font loaded via expo-font (Geist-Regular, Geist-Bold, GeistMono-Regular in `assets/fonts/`)
- Modal `animationType="slide"` with solid dark overlay `rgba(0,0,0,0.85)`
- No theme picker

---

## Architecture Rules
- **Data sync:** Local-first mirror — AsyncStorage is primary, Supabase syncs in background (sync modules in `lib/*Sync.ts`)
- **Auth:** Supabase email/password with `dosrai://` deep link for email confirmation (wired in `lib/authDeepLinks.ts` + `lib/SessionContext.tsx`)
- **Unbuilt modals:** Wire to `// TODO` no-op unless core to screen function
- **CSS substitutions:** gradients → solid accent, glows → dropped, box-shadows → dropped

---

## Screens — All Built, Polish TODOs Remaining
| # | Screen | Status |
|---|---|---|
| 1 | Sign Up | ✅ Built · auth + deep link wired |
| 2 | Onboarding | ✅ Built · 1 TODO (CSV import L966) |
| 6 | Compound Detail | ✅ Built · static mechanism diagrams |
| 7 | Profile | ✅ Built · 4 TODOs (Edit modal, exports, retake tutorial) |
| 8 | More radial menu | ✅ Built (rebuild deferred post-launch) |
| 11 | Stacks / Protocols | ✅ Built |
| 13 | Symptoms / Safety | ✅ Built |
| 14 | Interactions | ✅ Built |
| 15 | Pharmacokinetics | ✅ Built |
| 17 | Bloodwork / Labs | ✅ Built |
| 18 | Site Tracker | ✅ Built (male SVG · female SVG TODO) |
| 19 | Progress | ✅ Built · 1 TODO (Social PostComposer wire) |
| 20 | AI Coach | ✅ Built (chat not persisted — see below) |
| 21 | Settings | ✅ Built |

**Total: 14 open TODOs across codebase. No FIXMEs. None are launch-blockers.**

---

## Supabase Tables — Actual Schema (live)

**Implemented with migrations + RLS + AsyncStorage sync:**
- `profiles` (`0001`) → `profileSync.ts` via `AppDataContext`
- `stacks` (`0002`) → `stacksSync.ts` · consumed by `more/stacks.tsx`
- `dose_logs` (`0003`) → `doseLogsSync.ts` · `(tabs)/index.tsx`, `more/history.tsx`
- `custom_compounds` (`0004`)
- `symptom_entries` + `custom_symptoms` (`0005`) → `symptomsSync.ts` · `more/safety.tsx`
- `social_posts` + `post_comments` (`0006`)
- `weight_entries` + `lift_sessions` + `custom_exercises` (`0007`)
- `bloodwork_draws` (`0008`) → `bloodworkSync.ts` · `more/labs.tsx`
- `site_logs` + `site_rest_periods` (`0009`) → `sitesSync.ts` · `more/sites.tsx`
- `nutrition_logs` + `nutrition_custom_foods` + `nutrition_prefs` (`0010`) → `nutritionSync.ts` · `more/food.tsx`

**Migration written, NOT yet applied to live DB:**
- `demographics` (`0011`)

**Missing entirely:**
- `ai_coach_messages` — chat not persisted locally or remote (`more/assistant.tsx`)
- `cycles` table — `more/cycle.tsx` exists but no backing table

> **Note:** Earlier CLAUDE.md referenced `cycles`, `injection_logs`, `progress_measurements`, `side_effects` as existing — these are actually split into the more granular tables above. This doc now reflects the live schema.

---

## Auth Status
- ✅ `@supabase/supabase-js` v2.105.4 installed
- ✅ Client initialized (`lib/supabase.ts`) with AsyncStorage session, autoRefreshToken, persistSession
- ⚠️ Supabase URL + anon key are **hardcoded** in `lib/supabase.ts` (not read from `.env`). Anon key is public so not a security issue, but `.env` is dead config until fixed.
- ✅ Email/password signup + signin wired
- ✅ `dosrai://` deep link for email confirmation
- ❌ Apple/Google social login — deferred

---

## Launch Blockers (Pre-App-Store)
1. **Bundle ID not set** — `app.json` missing `ios.bundleIdentifier` and `android.package` (only `supportsTablet` / `adaptiveIcon` present). Builds will fail until fixed. Target: `com.dosrai.app`
2. **No `eas.json`** — EAS Build not configured for iOS or Android
3. **RevenueCat not installed** — no `react-native-purchases` in `package.json`, no entitlement gates

---

## Confirmed Handled (Don't Re-Audit)
- ✅ Privacy Policy
- ✅ Terms of Service
- ✅ Medical Disclaimer

---

## Pre-Launch Checklist
- [ ] Set Bundle ID `com.dosrai.app` in `app.json`
- [ ] Create `eas.json` for iOS + Android builds
- [ ] Install + integrate RevenueCat with entitlement gates on AI Coach
- [ ] Move Supabase keys from hardcoded to `.env` consumption
- [ ] Apply migration `0011` (demographics) to live DB
- [ ] Create `ai_coach_messages` table + sync OR document as post-launch
- [ ] Create `cycles` table OR remove `more/cycle.tsx` for v1
- [ ] Verify RLS policies on production Supabase project
- [ ] Apple Developer Program enrollment ($99/year)
- [ ] TestFlight beta before full submission
- [ ] Verify Privacy Policy + ToS URLs resolve publicly
- [ ] Verify medical disclaimer gates compound data on first run

---

## Known Deferred Items (Post-Launch)
- Screen 8 radial menu rebuild
- Female body SVG for Site Tracker
- Compound Detail personal side-effect history
- Duplicate sign-in route cleanup (`app/sign-in.tsx` + `app/auth/sign-in.tsx`)
- Mechanism diagram animations (static for now)
- EditProfileModal + Retake Tutorial on Profile
- Apple/Google social login
- Mascot scan-line animation (static on native)
- StreakFlame 365-tier plasma mode animation
- LogModal native datetime picker
- Onboarding step 4 CSV compound import
- Social PostComposer integration with Progress screen

---

## Contact
Developer: Fernando
Email: fernandobgomez4@gmail.com
Bundle ID: com.dosrai.app
