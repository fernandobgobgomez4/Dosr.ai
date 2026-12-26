# Engineering conventions, backend, and parked work

> Reference detail split out of `CLAUDE.md` on 2026-09-14 to keep that file short.
> `CLAUDE.md` carries the rule; this file carries the working detail behind it.

## 📐 Engineering conventions (carried forward from the 2026-05-23 file)

These are still-valid build rules that predate this plan doc and are not covered above. Everything
else in that file (launch blockers, "RevenueCat not installed", missing eas.json / bundle ID) was
stale and is superseded by the state tables above.

**Mobile-first:** production-ready for iOS + Android App Store release. No web-only solutions,
localhost workarounds, or Expo Go shortcuts. Given a quick web version and a proper native one,
build the native one. Flag anything needing a native module, deep link, or EAS build to test.

**Styling:** inline `style` objects only — no NativeWind. Solid accent colors — no gradients, no
glows, no box-shadows. Custom animated toggles (38×22 sliding pill), not native `Switch`. Geist
font via expo-font (`assets/fonts/`). Modals use `animationType="slide"` over solid
`rgba(0,0,0,0.85)`. No theme picker.

**Architecture:** local-first mirror — AsyncStorage is primary, Supabase syncs in background via
`lib/*Sync.ts`. Auth is Supabase email/password with the `dosrai://` deep link
(`lib/authDeepLinks.ts` + `lib/SessionContext.tsx`). Unbuilt modals wire to a `// TODO` no-op
unless core to the screen's function.

---

## Supabase / Backend

Ref `jkyqoatqlfdmfvhnebfj`. **Free plan — 24h logs, no PITR.** Edge Functions: `coach-reply`,
`scan-bloodwork`, `delete-account`. RLS verified (21/21). Storage: private `user-images`,
per-user-folder RLS. Deferred: `ai_coach_messages` (coach history device-local — **app deletion
erases it permanently**), cycles cloud sync. Consent flags `aiCoachConsent` /
`dosr_bloodworkScanConsent` / `foodAiConsent` (food photos, recipes, meal plans), all through `lib/aiConsent.ts`: true = agreed, false = turned off in Settings, null = never asked (read them with a null default). `revenuecat_events.app_user_id` deliberately has no FK.

---

---

## ⏸️ Parked — do NOT surface as current work

Dormant flame (plan above) · lawyer consults (dose specificity; Alex 50%) · Social v1.1 (+
conditional-hooks screens, `social_friends`/`dm_messages` second-party columns) · cross-device
coach history · export expansion, female site coords, CSV import, HealthKit, per-compound
notifications · housekeeping (`rls-audit` passwords → env; scrub stale `test_` RC key from
CLAUDE530).

---
