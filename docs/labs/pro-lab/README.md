# Pro Lab — first-dose paywall, the shutter unlock, Welcome to Pro

Design lab for the Pro flow, 2026-10-12. Live, interactive copy:
https://claude.ai/artifact/GaRYazq1HohAtk6FsmpAj6 (private to Fernando).

- `pro-lab.html` — the published page: two phones (first dose → the paywall;
  purchase → the shutter opens → You're Pro → Choose your accent → done →
  rotation), the share card, tomorrow's lock-screen reminder. Every line of
  copy is in the `COPY` block at the top of its main script.
  **10-12 evening: phone A has two paywalls** behind a Personal / Shipped
  toggle. *Shipped* = `components/Paywall.tsx` word for word. *Personal* is
  the candidate Fernando asked for after deciding to reopen the pre-Pro
  screen: a bloodwork draw as the hero (the Labs marker row, ported), Entry #1
  on a rail to the 30-day history lock as the one real deadline, and what Pro
  opens as six drawings, not a list (`COPY.paywall2`, `ART`). Plans,
  prices, trial text and the 3.1.2 legal are identical on both. Undecided
  until he picks one.
- `assets.source.js` — the app's drawings ported to plain SVG so the lab shows
  the real thing: `BarbellLoader.tsx`, the calculator's `SyringeBody`,
  `lib/maleBody.ts` + `lib/sites.ts`, `Mascot.tsx`, `StreakFlame.tsx`. The
  published page inlines this file with `__PATHS__` replaced by
  `MALE_FRONT_PATHS`. **Never redraw a DOSR-AI asset for a mock; port it.**

**Built 10-12 evening on `feat/pro-welcome`** (app code, not yet merged or
shipped): the first-dose trigger (`lib/useFirstDosePaywall.ts`), the personal
sheet (`components/FirstDosePaywall.tsx`, shared purchase logic in
`lib/usePaywallPurchase.ts`), and the post-purchase flow
(`components/ProUnlock.tsx` + `components/ProWelcome.tsx`), then the rotation
screen (`lib/siteRotation.ts`, read by Log Dose), the accents shown as app
icons, and the share card (`components/ShareCard.tsx`; the PNG needs
`react-native-view-shot`, a native module for the next store build — until
then Share sends the card as text). Not built, by Fernando's call: stage D
reminder actions (its own session). Changing the real home-screen icon per
accent is native too.

Build plan: vault queue #47. Whether the paywall itself changes is the open
decision above (the 10-12 morning call was "keep it"; the evening reopened
it); the new parts either way are the first-dose trigger in
`useRecordDose`, the unlock + three screens on purchase, the share card,
alternate app icons per accent (native), and notification actions.
