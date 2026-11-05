# 09 · Data and analytics

*Researched 2026-11-05. What exists: Sentry (crashes + 20% performance traces, `app/_layout.tsx:45`), RevenueCat (purchases, trials, its Charts), Supabase tables (which can be counted by SQL, as the 8/23 audit did), App Store Connect / Play Console. **There is no product analytics**: no events for sign-up steps, first log, paywall shown or screen use. The vault's activation numbers (e.g. "6 dose logs ever") came from counting synced table rows, which missed unconfirmed users entirely (`docs/roadmap.md`).*

## What to measure (and the benchmarks, with honest error bars)

| Metric | Definition | Benchmark | Source / confidence |
|---|---|---|---|
| **Activation** | % of new installs who log a first dose, meal or lift within 24 h | No public benchmark; set your own baseline | — |
| D1 / D7 / D30 retention | % of an install cohort that opens the app on day 1 / 7 / 30 | H&F roughly **D1 20–28%, D7 8–18%, D30 3–9%**; Adjust's own blog gives H&F D1 = 27% | [Adjust](https://www.adjust.com/blog/what-makes-a-good-retention-rate/); other figures are vendor blogs citing AppsFlyer/Adjust that disagree. **Low** |
| Paywall view → trial start | Trials started ÷ paywalls shown | All-app trial start rate median 6.2% of installs, p90 20.3% (per install, not per view) | [RevenueCat 2025](https://www.revenuecat.com/state-of-subscription-apps-2025/). Medium |
| Trial → paid | | H&F median 37.7%, top quartile >51.4% | [RevenueCat 2026](https://www.revenuecat.com/state-of-subscription-apps/). High |
| First renewal | % of paid subs who renew once | H&F 30.3% (lowest category) | [Adapty 2026](https://adapty.io/state-of-in-app-subscriptions-2026). Medium |
| "Very disappointed" score | % of active users who'd be "very disappointed" without the app | **40%+** = strong product-market fit (Sean Ellis, benchmarked across ~100+ startups); Superhuman went 22% → 58% by acting on it | [Superhuman / First Round](https://review.firstround.com/how-superhuman-built-an-engine-to-find-product-market-fit). Medium |
| Churn reasons | Why trials/subs cancel | Apple and Google don't tell you; you must ask | — |

**The core problem at DOSR-AI's size:** with dozens of users, percentages swing wildly (1 user = several points). Use counts and individual journeys, not dashboards, until you have ~100 installs a month. That's also why A/B tests are off the table for now (see `03-conversion.md`).

## Tool choice: privacy decides it

The FTC Health Breach Notification Rule treats sending identifiable health data to a third party without authorization as a reportable breach (`07-security-privacy.md`). So:
- **Never send health values to an analytics vendor.** Event *names* ("dose_logged") are fine; properties like compound, amount, lab marker or weight are not.
- **PostHog** has an Expo install path, but it needs `expo-application`, `expo-device` and `expo-localization` alongside it ([PostHog docs](https://posthog.com/docs/product-analytics/installation/react-native)). None of those are in DOSR-AI's `package.json`, so it means a **store build**. It gives funnels, retention charts and in-app surveys once there's traffic.
- **Your own Supabase table** needs no new SDK, ships by **OTA**, and keeps everything in the database you already secure and disclose. At current volume, a dozen SQL queries are all the dashboard needed.

## Recommendations, ranked

| # | Move | Why | Effort | Ships as | Confidence |
|---|---|---|---|---|---|
| D1 | **An `app_events` table in Supabase**: `user_id`, `name`, `at`, `app_version`, `platform`, and a small `props` JSON that **never** holds health values. RLS: users may insert their own rows only, never read. ~15 events: `install_first_open`, `signup_started`, `signup_done`, `onboarding_step_N`, `onboarding_done`, `first_dose_logged`, `first_meal_logged`, `first_lift_logged`, `paywall_shown{trigger}`, `paywall_step{1–3}`, `trial_started`, `purchase_cancelled`, `coach_message_sent`, `reminder_set`, `app_open`. Queue events locally and flush with the existing sync. | Every other recommendation in this research needs this to be judged. OTA, no third party, no new disclosure category beyond what Supabase already covers (check the privacy labels anyway). | M | OTA + migration | High |
| D2 | **Five saved SQL queries** (in `docs/` or a Supabase snippet): weekly installs → activation → D1/D7/D30 by install week; paywall shown → trial by trigger; trial → paid (join RevenueCat webhook events already stored); coach use; reminder set rate. Look at them every Monday. | Turns the table into decisions. A two-person team needs one view, not a BI tool. | S | Ops | High |
| D3 | **One-question exit survey** when a trial cancel is detected (pairs with C3 in area 3): "What made you cancel?" with 5 chips (too expensive · didn't use it enough · missing a feature · found another app · other + text). Store in `app_events`. | Stores never tell you why; even 10 answers beat guessing. | S | OTA | Medium |
| D4 | **The "very disappointed" survey** at day 14 for active users (logged 5+ days): "How would you feel if you could no longer use DOSR-AI?" + "What's the main benefit you get?" + "Who do you think would love this?" Act on the "very disappointed" group's answers, the Superhuman way. | Works with small numbers (it's qualitative); the 40% line gives a north star while revenue is $0. | S | OTA | Medium |
| D5 | **Talk to five users a month** (DM/call) and screen-record one fresh install a month on a throwaway account. | The vault's 8/25 note: an adjacent app's 20% onboarding completion came from two tiny form bugs found only by phone-testing. At this size, watching beats measuring. | S | Process | High |
| D6 | **Move to PostHog (or similar) in a later store build**, only when weekly installs make charts meaningful (~100+/week). Configure it with no autocapture of text inputs, no session replay on health screens, EU or US hosting chosen deliberately, and event names only. | Saves building funnels by hand later; premature now. | M | Store build | Medium |

## Cut

- *Firebase / Google Analytics*: ad-ecosystem SDK; the worst fit for the FTC health-data rule and the app's privacy promise.
- *Session replay* (PostHog, Smartlook, UXCam): would record bloodwork, doses and steroid logs; not worth the risk.
- *Mixpanel/Amplitude*: fine tools, same native-build cost as PostHog, no advantage at this size.
- *"Apps that run experiments earn 40× more"*: correlation; see area 3.
- *Exact D30 benchmark for H&F*: sources disagree from 3% to 15%; shown as a range, flagged Low.
- *Bayesian/sequential testing frameworks*: real techniques, but they don't create traffic; revisit at ~1,000 installs/month.
