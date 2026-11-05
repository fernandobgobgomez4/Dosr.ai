# 03 · Conversion and monetization

*Researched 2026-11-05. Already in the vault (not repeated): Adapty's "paywall after a value moment" and annual-as-monthly framing (UI-Audit), Cal AI's 123 Superwall tests (Competitor-Teardown), "replaces your peptide tracker + macro app + lift log" copy and the 2-week trial idea (Queue 11-03, Pro vs free split). Already built: the 3-step trial paywall (`99eec4c`, `d146a75`), "no payment due now" + a reminder 2 days before the trial ends (`lib/trialReminder.ts`, the Blinkist pattern), annual pre-selected (`lib/usePaywallPurchase.ts:32`), one automatic paywall a day (`lib/autoPaywall.ts`), milestone paywalls, Pro welcome.*

**Locked, not relitigated:** gating and paywall UX, entitlement `Dosr.ai Pro`, the $9.99 / $79.99 / 7-day structure. CLAUDE.md says the price *level* is under founder review, so price evidence is shown below as input, not as a push.

**Key terms.** *Trial-to-paid* = share of free trials that become a paid subscription. *Download-to-paid* = share of installs that ever pay. *RPI* = revenue per install. *Win-back* = an offer to someone who has stopped paying.

## The numbers (2026 data first)

| Metric | Number | Source |
|---|---|---|
| H&F trial-to-paid, median | **37.7%** (top quartile >51.4%) | [RevenueCat 2026](https://www.revenuecat.com/state-of-subscription-apps/), 115k+ apps |
| H&F trial-to-paid | 35.0% (highest category) | [Adapty 2026](https://adapty.io/state-of-in-app-subscriptions-2026), ~16k apps |
| H&F first-renewal retention | **30.3% (lowest category)** | Adapty 2026 |
| H&F trial starts on install day | 82.1% | RevenueCat 2026 |
| Trial length vs trial-to-paid | ≤4 days 25.5% · 5–9 days 37.4% · 17–32 days 42.5% | RevenueCat 2026 |
| Trials cancelled on day 0 | 3-day 55.4% · **7-day 39.8%** · 14-day 35.7% · 30-day 31.1% | RevenueCat 2026 |
| H&F RPI, median | $0.48 at day 14, $0.66 at day 60 (all apps: $0.23 / $0.34) | RevenueCat 2026 |
| Median prices (all apps) | monthly **$10**, yearly **$34.80** (North America yearly $39.99) | RevenueCat 2026 |
| Year-1 retention by plan (all apps) | yearly 44.1% · monthly 17.0% · weekly 3.4% | [RevenueCat 2025](https://www.revenuecat.com/state-of-subscription-apps-2025/) |
| H&F share of revenue from annual plans | 60.6% (only category where annual dominates) | Adapty 2026 |
| H&F refund rate | **4.71%**, second-highest category | RevenueCat 2025 |
| Hard paywall vs freemium, download-to-paid at day 35 | 10.7% vs 2.1% | RevenueCat 2026 |

**How to read these.** They are medians across thousands of apps that chose their own setups, so they show *association*, not cause. An app that picks a 30-day trial is probably different from one that picks 3 days. Confidence: High that the numbers are real; Medium on applying any single one to DOSR-AI.

**What they say about DOSR-AI's setup.** Monthly $9.99 sits at the market median. Annual $79.99 is about **2× the yearly median** and 8× the monthly price (33% off). The 7-day trial is in the sweet spot for early cancels (39.8% vs 55.4% for 3-day). Annual pre-selected is right: yearly plans keep 2.6× more people after a year. Freemium is locked; the hard-paywall gap is real but confounded (hard-paywall apps are often quiz-funnel apps bought with ads).

## What the best apps do that DOSR-AI doesn't yet

1. **A second chance when someone backs out of the store sheet.** Superwall calls it a "transaction abandon" paywall: shown when someone dismisses Apple's purchase sheet. In its own case study these paywalls made up **17% of total revenue**; it claims 25–40% revenue lifts across several apps without naming them ([Superwall case study](https://superwall.com/blog/17-revenue-boost-with-transaction-abandon-paywalls-a-case-study), [Superwall](https://superwall.com/solutions/transaction-abandons)). Vendor data, no control group. Confidence: Low–Medium.
2. **Win-back for people who stop paying.** Apple's **win-back offers** (iOS 18+) are set up in App Store Connect and then appear **in the App Store and in the user's subscription settings with no app code**. Eligibility needs a minimum *paid* duration, so they only reach lapsed *paying* subscribers ([Apple docs](https://developer.apple.com/help/app-store-connect/manage-subscriptions/set-up-win-back-offers/), [RevenueCat guide, 2025](https://www.revenuecat.com/blog/growth/guide-to-apple-win-back-offers)). No published performance numbers.
3. **Retention messaging at cancel time.** Apple now lets approved apps show a message or offer when someone cancels in Settings. Across 309 apps (Mar–Sep 2026, ~22M messages) the median app kept about **17%** of would-be cancellers for 24 hours; top 10% kept 42%+. Under 5% of small apps have access; it needs Apple's approval ([RevenueCat, 2026-10-06](https://www.revenuecat.com/blog/growth/apple-retention-messaging-benchmarks)). Most saves came without anyone taking the offer, so the *message* does the work.
4. **Answering Apple's refund requests.** When a user asks Apple for a refund, Apple gives the developer 12 hours to send usage data. RevenueCat can do this automatically (free). One app (Dipsea) saw refunds fall 36% in two weeks ([RevenueCat docs](https://www.revenuecat.com/docs/platform-resources/apple-platform-resources/handling-refund-requests), [RevenueCat blog](https://www.revenuecat.com/blog/company/handle-apple-refund-requests-automatically)). One app, before/after, vendor-reported. H&F has the second-highest refund rate, so this matters more here.

## The small-numbers problem (read before testing anything)

A/B tests need traffic. Rough sample sizes (95% confidence, 80% power, standard two-proportion test):
- Trial-to-paid 35% → 45%: about **375 trials per arm**.
- Paywall view → trial start 10% → 13%: about **1,800 paywall views per arm**.

DOSR-AI has 0 paying users and fewer than ~50 accounts (vault). **No paywall A/B test will reach a result in 2026 at current traffic.** RevenueCat Experiments is the right tool later; for now, change one thing at a time, write down the date, and compare 4-week blocks, knowing it's weak evidence. (Adapty's "apps that run experiments earn 40× more" is correlation: big apps both earn more and run more tests.)

## Recommendations, ranked

| # | Move | Why | Effort | Ships as | Confidence |
|---|---|---|---|---|---|
| C1 | **Get the first paywall into the first session** (= onboarding O1: first log at the end of onboarding). | 82% of H&F trials start on day 0. Every other paywall improvement multiplies this number. | S | OTA | High |
| C2 | **Turn on RevenueCat refund-request handling** ("send consumption data, let Apple decide", not "prefer declining"). Needs the in-app purchase key uploaded in RevenueCat. | Free, no code; H&F refund rate 4.71%. Small effect expected at small scale, but it's a 10-minute setting. | S | No release (dashboard) | Medium |
| C3 | **Trial-cancel follow-up:** when RevenueCat shows a trial cancelled (customer info `willRenew = false` during the trial), show one calm in-app card before the trial ends: what they've logged so far + what goes away (history past 30 days, coach above 3/day, bloodwork). No discount. | Apple's data: the *message* saves more people than the offer does. Uses data DOSR-AI already has. | S–M | OTA | Medium |
| C4 | **One "second chance" sheet** when someone closes the trial step-3 sheet or cancels the Apple purchase sheet: switch the pre-selected plan to monthly and say "Or start with monthly, still free for 7 days." Show at most once per user. | Vendor data says abandoned purchases are a real slice of revenue. No discount needed; Apple allows only one introductory offer per subscription group, and the trial already is that offer. | S | OTA | Low–Medium |
| C5 | **Set up a win-back offer in App Store Connect** (e.g. 50% off 2 months for people who paid 2+ months and lapsed 1+ month) and a matching Google Play offer. Needs RevenueCat SDK support for StoreKit 2 (check `react-native-purchases` 10.x docs). | Zero code on iOS for the App Store placements. Only worth doing once there are paying users to lapse. | S | Store config (no build for App Store placements) | Low (no published results) |
| C6 | **Price-level input for the founder review** (not a recommendation to change yet): annual $79.99 is ~2× the market yearly median; a $59.99 annual (50% off monthly) would sit closer to MacroFactor-style pricing. Revisit only with ~100+ paywall views a month, per the 8/25 revisit trigger in `docs/roadmap.md`. | Gives the review real anchors; avoids changing price with no traffic to learn from. | S | Store config | Low |
| C7 | **Apply for Apple Retention Messaging** once there are 20+ paying subscribers. | Median 17% save in Apple's beta; needs approval. Premature today. | S | Store/API | Medium |

## Cut

- *"Show annual as a monthly price"*, *"pre-select annual"*, *"trial reminder"*, *"value before paywall"*: all already built.
- *"Apps running experiments earn 40× more"* (Adapty): correlation, and DOSR-AI lacks the traffic to test.
- *Hard paywall*: 5× download-to-paid on average, but freemium and gating are locked decisions, and DOSR-AI's audience is wary of "basics behind a paywall" (vault User-Problems #5).
- *Weekly plan*: already considered and held on 8/25 (`docs/roadmap.md`); RevenueCat shows weekly year-1 retention of 3.4%.
- *Spin-wheel discounts* (Cal AI): reads as a gimmick in a health app and risks the "dark pattern" label (Noom's $62M settlement, vault).
- *"Paywall after a value moment converts 65% vs 31%"*: in the vault already, and I couldn't trace it to Adapty's own report page.
- *Superwall*: a second paywall SDK alongside RevenueCat is a new native dependency and DOSR-AI doesn't have the traffic to use its testing.
