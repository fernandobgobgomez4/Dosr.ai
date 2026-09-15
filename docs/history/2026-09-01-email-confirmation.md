# 2026-09-01 — email confirmation, OTA to the four legacy runtimes

> **Historical record — a point-in-time log, not current status.**
> Split out of `CLAUDE.md` on 2026-09-14. For what is true now, read the root
> [`CLAUDE.md`](../../CLAUDE.md); for business state, the vault's `WIKI/Dosr-AI/DOSR-AI.md`.

## ✅ SHIPPED 2026-09-01 — email confirmation, OTA to the four legacy runtimes

**Diagnosis.** 30 of 37 accounts never confirmed. Resend delivers fine (13/14; the bounce and
suppression are Fernando's own addresses). Users ignore the email because **nothing in the app
ever asked** — and the one prompt that existed could not reach them: `VerifyEmailBanner` opened
with `if (!session ...) return null`, and a signup pending confirmation has **no session**, so the
banner was invisible to exactly the cohort it was written for. Signup also never stored the
address, so no surface could name the inbox or call `resend()` (which needs no session, just the
string).

**Consequence, and the reason the activation numbers understate reality:** with no session,
`userId` is null (`lib/SessionContext.tsx:313`) and every sync effect early-returns, so an
unconfirmed user's data never reaches Supabase. `dose_logs` cannot see them. Their data is NOT
lost — when a session finally lands, the pull effect merges local with cloud and the `''` snapshot
sentinel pushes local-only rows up (`SessionContext.tsx:454-463`). Verified per type; three
deviate (`demographics` cloud-wins on a populated row, `settings` has no `localOnly`,
`nutritionPrefs` water is same-day by design), none of which lose data when the cloud row is
ABSENT — `pullDemographics` uses `.maybeSingle()`, so no row is not an error.

**What shipped** (squash-merged as `a7b8d4e`): signup persists `dosr_pendingEmail`;
the confirm prompt lives at a new `/verify-email` route reached from **onboarding completion**;
`VerifyEmailBanner` handles three states — session+unconfirmed, no-session+stored address, and
**no-session+no address, which is every pre-existing account** and therefore the state that
actually matters; resend cooldown persisted as `dosr_lastConfirmSentAt`; `auth-callback` shows a
brief "You're confirmed" success state; both no-session surfaces offer "Already confirmed? Sign in".

**Why the prompt is after onboarding, not inside sign-up — do not "fix" this.** Between `signUp()`
and the step-1 handle write, the device holds an account with no session and no username, which
the startup gate reads as unauthenticated. Any screen inserted there widens a window where killing
the app strands the user with an account they cannot sign into. `app/_layout.tsx` was NOT touched.

**One pre-existing bug fixed in the same squash — do not regress it.** `auth-callback`'s 8s
timeout branch was `{timedOut ? (`, unguarded, and it outranks the success state in the ternary
chain. The new 1600ms `CONFIRMED_DWELL_MS` widened the window where the timer fires mid-dwell from
250ms to 1600ms — so a session landing in that band would overwrite "You're confirmed" with
**"Link expired"** while the user read it, on a confirmation that had just succeeded. Now
`{!session && timedOut ? (`. `!session` is the right guard, not `!showConfirmed`: a session
existing at all means the callback did its job and the effect is already routing away.

**Ship record (9/1).** Squash merge `a7b8d4e` on `integration`, pushed; snapshot
`backup/integration-2026-08-31`. The four-runtime dance ran clean a second time — 4/4 exact
fingerprint matches, nothing published on a mismatch, nothing from the dance committed, tree
verified empty afterwards:

| Runtime | Platform | Version | Update group ID |
|---|---|---|---|
| `dcd5c6e8…` | iOS | 1.0.1 | `4dbeaa7d-73b5-42ce-9695-61dafa745ba1` |
| `b631334f…` | Android | 1.0.1 | `f54f9eec-55a0-4ebd-b9ff-bec7fbc13c87` |
| `1290042160…` | iOS | 1.0.0 | `638289a5-56b7-4b7c-bfd9-e8350bc53f88` |
| `a5a1e511…` | Android | 1.0.0 | `ef220af4-62e8-4425-8afd-b6d80cd5a156` |

**Verified before merge:** state (c) on device — the generic banner renders for an account with no
stored email, taps through to the email input, and "I'll do this later" works. That was the gate.

**Still unverified on device, worth a pass when convenient:** (1) fresh signup → onboarding →
`/verify-email`; (2) kill on `/verify-email`, relaunch → Home, banner state (b), countdown intact
(this is what the persisted `dosr_lastConfirmSentAt` exists for); (3) tap a real link → success
state → Home, banner gone. **And confirm the OTA actually lands** — force-quit and relaunch a
couple of times, as with the 8/25 ship. Publishing is not receiving.

---
