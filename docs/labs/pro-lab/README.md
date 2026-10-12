# Pro Lab — first-dose paywall, the shutter unlock, Welcome to Pro

Design lab for the Pro flow, 2026-10-12. Live, interactive copy:
https://claude.ai/artifact/GaRYazq1HohAtk6FsmpAj6 (private to Fernando).

- `pro-lab.html` — the published page: two phones (first dose → the shipped
  paywall; purchase → the shutter opens → You're Pro → Choose your accent →
  done → rotation), the share card, tomorrow's lock-screen reminder. Every
  line of copy is in the `COPY` block at the top of its main script.
- `assets.source.js` — the app's drawings ported to plain SVG so the lab shows
  the real thing: `BarbellLoader.tsx`, the calculator's `SyringeBody`,
  `lib/maleBody.ts` + `lib/sites.ts`, `Mascot.tsx`, `StreakFlame.tsx`. The
  published page inlines this file with `__PATHS__` replaced by
  `MALE_FRONT_PATHS`. **Never redraw a DOSR-AI asset for a mock; port it.**

Build plan: vault queue #56. The paywall itself does not change
(`components/Paywall.tsx`); the new parts are the first-dose trigger in
`useRecordDose`, the unlock + three screens on purchase, the share card,
alternate app icons per accent (native), and notification actions.
