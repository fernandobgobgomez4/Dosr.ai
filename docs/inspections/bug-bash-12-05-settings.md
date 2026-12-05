# Bug bash 12-05: Settings (the last section)

- **Ask (Fernando 12-05, work order item 3):** the app should feel bulletproof before 12-19. This is
  the last of the 8 sections. The other 7 are in `bug-bash-12-05.md`.
- **Scope:** `app/more/settings.tsx`, `app/more/profile.tsx`, `app/more/water-settings.tsx`, and
  what they open: `components/water/WaterSettings.tsx`, `TimePickerField`, `AnchorChips`, `Toggle`,
  `AccentDot`, `InviteCard`, `lib/reminderSettings.ts`, `lib/localUserId.ts`, `lib/ThemeContext.tsx`,
  `lib/appIcon.ts`, `lib/haptics.ts`, `ReminderRearm` and `RootPaywall` in `app/_layout.tsx`, the
  profile/settings sync in `lib/SessionContext.tsx`, `lib/settingsSync.ts`, `lib/profileSync.ts`,
  `lib/storageUploads.ts` (upload), `lib/pushToken.ts` (`forgetPushToken`), `lib/navigation.ts`,
  `lib/notifications.ts` (permission + BP), `components/AppDialogs.tsx` (handoff), the Android code
  of `expo-alternate-app-icons` 8.0.0 and `_signOut` in `@supabase/auth-js` 2.105.4.
- **Hunted:** toggles that don't persist or don't take effect, edits that reset, scroll jumps,
  double taps, a Modal opened while another is closing, empty/error states with no next step, unit
  changes that don't spread. Looks were out of scope.
- **Commit inspected:** `integration` @ `a51e23e` (2026-12-05). Read-only: nothing edited, nothing
  committed. The working tree had only the untracked root `app.json`, not touched.
- **Not repeated:** anything in `bug-bash-12-05.md` (none of it was in Settings) and the C9 rows
  already fixed. C9 rows that are still open are listed once at the end, not ranked again.

Severity: **must** = breaks or loses something for a real user · **should** = a real bug a user
will hit · **nice** = an edge case. Kind: **bug** = desk fixes it · **design** = Fernando decides ·
**owned** = belongs to another section's file, listed only. Paths are under `dosr-ai/`.

## Verdict

Settings came a long way since C9 (11-26). The fake notification toggles are gone, Look is in
Settings, sign-out and delete cancel notifications, export covers every pillar, and the delete
sheet handles the keyboard and explains failures in plain words. What's left is mostly **timing**:
things that read a value before it has loaded, or that finish after the user has moved on.
**(1) Sign out doesn't sign out offline.** supabase-js keeps the session when its network call
fails, the app ignores that and shows sign-in, and the next launch opens the same account again.
On a shared phone that's someone's compound log left open. **(2) Settings opens with the reminders
switched off, then they flip on.** The account id loads a moment after the screen paints, so the
toggle slides on, three rows pop in, and a tap in that moment is saved to the wrong place. **(3)
Profile photo and Invite card race the network.** Save during a photo upload keeps the old photo.
An offline pick writes a phone-only file path to the cloud for good. The Invite card drops in late
and pushes every row below it down under the user's thumb.

## Findings

| # | severity | kind | file:line | what breaks (screen → tap → what happens) | one-line fix |
|---|---|---|---|---|---|
| S1 | **must** | bug | `app/more/profile.tsx:857-876` (`await supabase.auth.signOut()`, result ignored); `node_modules/@supabase/auth-js/dist/main/GoTrueClient.js:3190-3199` | You → Sign out → Sign out, **with no signal or a bad one**. The default sign-out is `scope: 'global'`. When its server call fails with a network error, auth-js returns `{ error }` and **keeps the session** (it only drops it on 401/403/404). The app ignores the error, cancels every notification and goes to sign-in. The session is still on disk, so the next launch opens the same account with all its logs, while the person thinks they signed out. On a slow connection the sheet closes at once and nothing shows for several seconds, so a second tap runs a second sign-out. Certain, from the library code. | `await supabase.auth.signOut({ scope: 'local' })` (no network, always clears; the refresh token expires on its own), or try global with a 3 s timeout and fall back to local. Keep the sheet up with "Signing out…" and the button disabled until it's done. |
| S2 | should | bug | `app/more/settings.tsx:111-118, 149, 492-608`; `lib/localUserId.ts:21-43` | Settings, with the daily reminder ON. `useLocalUserId` starts every new screen with an empty id, and `getSession()` reads AsyncStorage, so the first paint uses the signed-out bucket: **Daily reminder OFF, BP OFF**. A few frames later the account id arrives: the knob slides on, Reminder time / Tie it to / Discreet pop in, and the Mascot section jumps about 250 pt down. A tap on a toggle in that moment writes to the signed-out bucket and is lost. This happens every time Settings opens. Likely; check on a phone. | Render the Reminders section only once `ridReady` is true. Better, for every screen: keep the last known session id in a module variable in `useLocalUserId`, so a new screen starts with the right id. |
| S3 | should | bug | `app/_layout.tsx:292-294` (only cancels); `lib/reminderSettings.ts:87-107`; `app/more/settings.tsx:146-147` | Settings → Blood pressure check ON → sign out → sign back in. Sign-out cancels the weekly BP notification, but the account's `bpReminder` stays true, and only the Settings toggle ever schedules it. Back in, the switch says ON and Sundays stay silent. A toggle that lies. Also, `scheduleBpReminder` returns false on failure and Settings ignores that and shows ON anyway. | In ReminderRearm: `if (bpHydrated && bpReminder) void scheduleBpReminder(9, 0)` (it cancels first, so it's safe to repeat). In Settings, set it true only when the schedule returns true. |
| S4 | should | bug | `app/more/profile.tsx:237-272` (`pickImage` awaits copy + `getUser` + compress + upload before `setPic`), `:274-286`, `:568-593` | You → Edit → tap the photo → pick one → tap **Save changes** right away. The sheet still shows the old photo, because the upload is still running and nothing says so. Save keeps the old photo and closes the sheet. The upload then finishes into a sheet that's gone, so the new photo is dropped. This extends C9 #43 (no progress shown): the result is a lost edit, not just a slow one. | Show the picked local image right away with a small spinner on the avatar. Disable Save while uploading ("Uploading photo…"), or upload on Save. |
| S5 | should | bug | `app/more/profile.tsx:268-271`; `lib/profileSync.ts:119`; `lib/SessionContext.tsx:413` | Edit → pick a photo **offline**. The upload fails and `profilePic` becomes the local `file://…/avatar_….jpg`. The profile push writes that path to the cloud's `avatar_url`. Nothing ever retries the upload, even though the comment says it will. On a new phone or after a reinstall, the pull restores a path to a file that doesn't exist, and the avatar is an empty circle with no initials. | On upload failure, keep the previous photo and show a notice: "Couldn't upload your photo. Try again when you're online." Never push a `file://` value as `avatar_url`. |
| S6 | should | bug | `app/more/profile.tsx:312` (`<Pressable style={{ flex: 1 }} onPress={onClose} />`) | Edit profile → type a nickname and bio → tap above the sheet to put the keyboard away. The sheet closes and everything typed is gone. The delete sheet already handles this (`:1520-1526`). | Same pattern: `if (Keyboard.isVisible()) { Keyboard.dismiss(); return; }` before `onClose()`. |
| S7 | should | bug | `components/InviteCard.tsx:53-79` (status in local state, `return null` until fetched); `app/more/profile.tsx:1240` | Open You. The Invite card isn't there on first paint. It appears after a network fetch (every visit, since the state is local) and pushes Achievements, Notifications, Your data, Sign out and Delete account about 250 pt down. A thumb already moving toward a row hits a different one. Offline, the card never shows and nothing says why. | Cache the last status at module level (or in storage), render it at once and refresh in the background. At minimum, reserve the card's height while it loads. |
| S8 | should | bug | `app/more/profile.tsx:1011` (ScrollView, no `keyboardShouldPersistTaps`); `components/InviteCard.tsx:91-112, 283` | A new account's Invite card → Have a friend's code? → type it → tap **Add**. The first tap only closes the keyboard, so it takes two taps. Pressing Return (`onSubmitEditing`) ignores `busy`, so Return then Add sends the code twice. | `keyboardShouldPersistTaps="handled"` on Profile's ScrollView. In `redeem`, `if (busy) return;` at the top. |
| S9 | should | bug | `components/water/WaterSettings.tsx:55-58`, `:240` | Water settings → "Nudge me when I'm behind", with notifications denied. The tap does nothing: no switch, no message. Settings' own reminder toggles show the "Reminders need notifications" notice with **Open Settings** (`settings.tsx:143, 159`). The Toggle also has no `label`, so a screen reader reads an unlabelled switch. Not in C3. | Show the same `notice({ … action: Open Settings })` when permission is refused. Add `label="Nudge me when I'm behind"`. |
| S10 | should | bug | `app/onboarding.tsx:722-728` vs `app/more/settings.tsx:348-351` | Onboarding → About you → switch Body to metric. `unitSystem` becomes metric, but the water plan stays in **oz**. Only Settings › Units carries water along (queue #11). A kg/cm user sees "96 oz" on Water and Home until they happen to touch Settings › Units. | In the onboarding toggle, also `setPlan((p) => ({ ...p, units: metric ? 'oz' : 'ml' }))` from `useWater()` (the same line Settings uses). |
| S11 | should | bug | `lib/appIcon.ts:44-55`; `node_modules/expo-alternate-app-icons/android/.../ExpoAlternateAppIconsModule.kt:35-49` | Android, Pro: Settings → tap Violet, then Cyan. The module reads the "current" icon from the running activity's component, which doesn't change within one session. The second pick enables the Cyan alias and disables the launch alias again, but **Violet stays enabled**, so two DOSR-AI icons appear in the launcher. Likely; check on an Android phone. | Apply the home-screen icon once, for the final accent: when Settings loses focus or the app goes to the background. Track the last alias applied in this session instead of trusting `getAppIconName()`. |
| S12 | should | design | `app/more/settings.tsx:234` (the Subscription section is hidden when `isPaid`); `app/more/profile.tsx:1588-1591` | A trial or Pro user looks for "cancel" or "manage" in Settings and finds nothing: the section disappears once they pay. The delete sheet says "cancel in your App Store or Google Play subscriptions" with no link. Today, only the trial-ending notification reaches the store page (`index.tsx:452`). For the first paying users, being unable to find this costs trust. | For `isPaid`, show a "DOSR-AI Pro · Manage subscription" row that calls `Purchases.showManageSubscriptions()`. Add the same link under the delete sheet's billing line. |
| S13 | nice | bug | `app/more/profile.tsx:1034, 1293` (`router.push('/more/settings')`) | You → double-tap **Settings** (or the Reminders row). Two Settings screens are pushed, and Back lands on Settings again. | Ignore a second push within about 500 ms (a small ref guard), or check that the top route isn't already `/more/settings`. |
| S14 | nice | bug | `app/more/settings.tsx:155-167` | Daily reminder OFF → tap twice quickly (on, then off). While the permission check awaits, the second tap still sees OFF and turns it on again. It ends ON, and the user meant OFF. | A `busy` ref: ignore taps while `handleToggleReminder` / `toggleBpReminder` is running. |
| S15 | nice | bug | `app/more/settings.tsx:238-241`; `lib/RevenueCatContext.tsx:219-222` | Settings → double-tap **Upgrade to Pro**. One paywall opens, but `paywall_shown` is tracked twice, which inflates the funnel Fernando reads for the 12-19 goal. | In `presentPaywall`, return early when the paywall is already visible (keep a ref to the visible flag). |
| S16 | nice | bug | `app/more/profile.tsx:1637, 1640, 1652` | Delete account → type "delete" (an Android keyboard that ignores `autoCapitalize`, or a paste). The red button stays grey and there's no hint why. | Compare `deleteConfirmText.trim().toUpperCase() === 'DELETE'`. |
| S17 | nice | bug | `app/more/profile.tsx:276-284`, `:1694-1697` | Edit profile → clear the (optional) username → Save. Emptying it counts as a change, so `usernameLastChanged` is stamped and the field locks for 14 days, before the user has ever picked a handle. | Don't stamp the lock when the new handle is empty. |
| S18 | nice | bug | `lib/SessionContext.tsx:799`; `lib/ThemeContext.tsx:50-58` | Pro on two phones: pick Violet on phone A. On phone B's next launch, the settings pull calls `setAccentKey('violet')`. That swaps the home-screen icon and raises iOS's "You have changed the icon for DOSR-AI" alert at launch, with no tap from the user. C9 #14 fixed only the same-accent case. | Apply a pulled accent with the raw setter (no icon change). Change the icon only on an explicit pick. |
| S19 | nice | design | `app/more/water-settings.tsx:23-25` | /more/water-settings (Home's "Set your water goal" link, the coffee lesson). It's drawn as a sheet with a grip and rounded top, but it's a pushed screen: dragging the grip does nothing. Only the 30 pt strip, the × and Save close it. | Present the route as a modal (`presentation: 'modal'` in `app/more/_layout.tsx`), or drop the grip. |

**Counts:** must 1 · should 11 · nice 7 (19 rows).

### C9 rows still open that touch Settings (known, not re-ranked)

- **C9 #5 (must):** the More wheel still does nothing on a plain tap (`components/TabBar.tsx:195-198`),
  and it's the only way to reach You → Settings, Sign out and Delete account. The screen-reader path
  (C9 #6) was added. A sighted tap still peeks and closes.
- **C9 #7 (partly):** the handle is optional now, but Edit profile still shows the Username field
  and says "Update your photo, handle, and bio" while Social is off.
- **C9 #12:** export is still Pro-only, and the Upgrade row still sells "data export" (`settings.tsx:274`).
- **C9 #19 / #37:** Settings is still eight separately bordered cards, Sounds and Vibration still
  sit under "Mascot", and only the 38×22 pill toggles a row (tapping the row's title does nothing).
- **C9 #34:** free users still see the accents and Look with no Pro marker, so a tap brings an
  unexpected paywall.
- **C9 #41:** Sign out still uses the red warning medallion and a red button.

## Consistent already (keep, copy elsewhere)

- **Notices inside sheets draw in the sheet** (`<DialogHost inline />` in Edit profile and Delete
  account), and the dialog host waits 350 ms before a follow-up notice (`AppDialogs.tsx:86-89`).
  Delete success waits 700 ms for the sheet to close before the root notice. This is the
  `MODAL_HANDOFF_MS` rule applied correctly, and it's why this section has no "second Modal while
  the first closes" bug.
- **No lying toggles** for the daily reminder and the BP check: permission first, a notice with
  Open Settings on refusal, and a check on focus that flips BP off when permission was revoked.
  WaterSettings should copy it (S9).
- **Export:** a `busy` lock with "Preparing…", the file written to the cache folder and deleted
  after sharing, a "Try again" that can't stack, and v2 covering every pillar.
- **Delete account:** server first, fail fast, plain-language reasons (offline / expired / server),
  local wipe only after success, own files only, and the button disabled while it runs.
- **Send feedback:** opens mail without the `canOpenURL` trap, and falls back to a copyable address.
- **Retake tutorial** from You goes back to the tabs through `goTab` / `dismissTo` without
  stacking a second app.
- **Toggle** now announces as a switch with its state and label.

---

## Phone walkthrough (batch, before the build)

- Airplane mode → You → Sign out → Sign out → kill the app → reopen → it opens on sign-in, not Home. (S1)
- Daily reminder ON → leave Settings → reopen Settings → the toggle is already ON on first paint, nothing slides or jumps. (S2)
- BP check ON → sign out → sign in → wait for Sunday 9:00 (or check pending notifications) → the BP nudge is scheduled. (S3)
- You → Edit → pick a photo → tap Save at once → the new photo shows on You. (S4)
- Airplane mode → Edit → pick a photo → a "couldn't upload" notice, the old photo stays. (S5)
- Edit → type a bio → tap above the sheet → the keyboard closes, the sheet and the text stay. (S6)
- Open You → nothing shifts under your thumb after it loads. (S7)
- New account → You → Have a friend's code? → type → tap Add once → it submits. (S8)
- Notifications denied → Water settings → Nudge me → a notice with Open Settings. (S9)
- Fresh onboarding → pick metric → Water shows ml. (S10)
- Android Pro → Settings → tap two accents → one DOSR-AI icon in the launcher. (S11)
- Pro account → Settings → a Manage subscription row opens the store page. (S12)
