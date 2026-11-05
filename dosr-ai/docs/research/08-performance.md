# 08 · Performance and reliability

*Researched 2026-11-05. Nothing in the vault covers this area except the 10/29 fix for the 3D player's cache headers (Queue). The app already runs: New Architecture on (`app.json` `newArchEnabled: true`), Hermes (the Expo SDK 54 default engine), the React Compiler (`app.json` experiments `reactCompiler: true`), fingerprint runtime versions, Sentry with 20% performance tracing, a local-first data layer (AsyncStorage first, Supabase sync in the background), and `useReducedMotion`.*

## Benchmarks worth holding to

| Metric | Bar | Source |
|---|---|---|
| Crash-free sessions | Median app **99.95%**; 75th percentile 99.99%. Health/Fitness reportedly leads verticals at **99.98%** (that split comes from one secondary article). | [Luciq (Instabug) Mobile App Stability Outlook 2025](https://www.luciq.ai/mobile-app-stability-outlook-2025), [Developer Tech](https://www.developer-tech.com/news/general-app-stability-improves-crash-free-sessions-near-100/) |
| Android "bad behaviour" lines | User-perceived crash rate **1.09%**, ANR (app not responding) rate **0.47%** across devices; **8%** on any single phone model. Above them, Play **may reduce visibility and show a warning on the listing**. | [Android vitals](https://developer.android.com/vitals), [Android Developers Blog 2022](https://android-developers.googleblog.com/2022/10/raising-bar-on-technical-quality-on-google-play.html) |
| Launch | Apple: the launch screen exists to make the app *feel* fast; it is **not** for branding and should look like the first screen. | [HIG, Launching](https://developer.apple.com/design/human-interface-guidelines/launching) |

Confidence: High for Google's thresholds (they're policy) and Apple's guidance; Medium for crash-free medians (vendor telemetry from its own customers).

## Findings in DOSR-AI's code

1. **Every cold start waits ~2.1 s on a branded splash.** `components/Splash.tsx:25` calls `onDone` after a fixed `setTimeout(…, 1800)`, then fades out over 350 ms (`app/_layout.tsx:352` renders it over the app on every launch). That's on top of the native splash. A daily-logging app opened 2–3 times a day spends that every time, and it runs against Apple's guidance above.
2. **Long lists aren't virtualized.** History renders every date group with `.map()` inside a `ScrollView` (`app/more/history.tsx:956, 993, 1068`). Pro users get unlimited history, so a user logging 3 doses a day has 1,000+ rows after a year, all rendered at once. Only the lift library uses `FlatList`.
3. **Images mostly use React Native's `Image`** (12 files) rather than `expo-image` (5 files). `expo-image` adds disk caching and smooth placeholders; progress photos and avatars come from signed Supabase URLs, which re-download without a cache.
4. **OTA updates apply one launch late** (expo-updates default: check on cold start, download, apply on the *next* launch) ([Expo blog, production playbook for OTA updates](https://expo.dev/blog/the-production-playbook-for-ota-updates)). Fine for polish; slow for a bad-bug fix. Production OTAs today go to 100% of users at once.

## Recommendations, ranked

| # | Move | Why | Effort | Ships as | Confidence |
|---|---|---|---|---|---|
| P1 | **Splash only when it's useful.** Show the animated splash on the first launch after install (or after an update), and on normal launches end it as soon as local data has loaded (cap ~400 ms), or remove it. | ~2 s saved on every open; Apple's HIG says launch screens aren't for branding. Cheapest perceived-speed win in the app. | S | OTA | High |
| P2 | **Staged OTAs.** Publish production updates with `eas update --rollout-percentage 10`, watch Sentry for a day, then finish the rollout with `eas update:edit` (or revert with `eas update:revert-update-rollout`) ([Expo docs, Rollouts](https://docs.expo.dev/eas-update/rollouts/)). | A bad OTA today hits every user at once; a two-person team can't watch every device. This adds a step to the shipping procedure, so it's Fernando's call (CLAUDE.md: don't reroute a working procedure without asking). | S | Process | High |
| P3 | **Virtualize History** with `FlashList` v2: JS-only, built for the New Architecture (which DOSR-AI runs), no size estimates needed; Shopify reports up to 50% less blank area while scrolling than v1 ([Shopify Engineering](https://shopify.engineering/flashlist-v2), [GitHub](https://github.com/Shopify/flash-list)). Or the built-in `SectionList` if adding a dependency is unwanted. | Unlimited history is a Pro feature; it should get *better* with use, not slower. Check FlashList's Expo SDK 54 compatibility with `npx expo install` first. | S–M | OTA if JS-only is confirmed | Medium–High |
| P4 | **Critical-fix path for OTAs:** use `useUpdates()` from expo-updates to detect a downloaded update and show a small "Update ready, tap to restart" bar; don't force-reload mid-log. | Lets a fix reach active users the same day without surprising anyone. | S | OTA | Medium |
| P5 | **Switch photo-heavy screens to `expo-image`** (progress photos, avatars, food photos) with `cachePolicy="disk"`; keep signed-URL lifetimes long enough for the cache to help. | Faster repeat views, less data; expo-image is already installed. | S | OTA | Medium |
| P6 | **Set alerts:** Sentry alert when crash-free sessions drop below 99.9% on a release; check Play Console Android vitals monthly against the 1.09% / 0.47% lines. | Play's lines carry real penalties (lower visibility, listing warning). Android isn't device-tested often (Alex and Fernando share one borrowed Pixel, vault). | S | Ops | High |

## Cut

- *"Enable Hermes / New Architecture / React Compiler"*: already on.
- *Bundle-splitting / lazy screen loading*: Expo Router already lazy-loads routes in production; no evidence the bundle is a problem.
- *Replacing AsyncStorage with MMKV*: faster storage, but a native module and a data migration on the app's highest-risk layer (the vault calls namespacing the riskiest change in the repo). Only if profiling shows storage is slow.
- *Offline-first rework*: the app is already local-first.
- *"Apps that take over 3 s to load lose X% of users"*: web-page stats (Google/SOASTA), not app launches.
- *Skia for charts*: native dependency; current SVG charts aren't a measured bottleneck.
