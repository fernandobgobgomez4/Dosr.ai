# 10 · App Store presence

*Researched 2026-11-05. Already done in the vault and not repeated: keywords, name, subtitle, description, screenshot plan and the compliance pass for the listing (`Store-Listing-Rework.md` 10/19, `Store-Listing-1.0.4.md` 10/29), the competitor keyword scan (`First-Users-Plan.md`), the calculator described as "a math and unit converter for the protocol you already have." App Store state then: 4 ratings at 5.0 (10/19).*

## ⚠️ Review risk found in the app itself (read first)

The listing is careful. **The app isn't.** `lib/compoundDetails.ts` has a `dosing:` field on 133 compounds, rendered on every compound page under the heading **"Typical Dosing"** (`app/(tabs)/library.tsx:736–756`). Examples from the file:

- line 166 (trenbolone): *"Reasonable users run 50-100 mg EOD (200-400 mg/wk) IM with testosterone base…"*
- line 190 (an oral steroid): *"Men: 30-80 mg/day split twice. Women: 5-10 mg/day. Cycle 6-8 weeks. TUDCA + NAC liver support recommended."*
- line 211 (an aromatase inhibitor): *"TRT: 0.125-0.5 mg twice weekly (titrate based on E2 bloodwork). Cycles: up to 1 mg/wk…"*

And the coach's offline fallback gives timing and stacking advice (`lib/coachReply.ts` ~274; see area 6).

Why it matters, in Apple's own words:
- **1.4.3**: *"Apps that encourage consumption of… illegal drugs… are not permitted."* Cycle lengths and weekly milligram ranges for anabolic steroids (controlled substances in the US) are the clearest possible example.
- **1.4.2**: *"Drug dosage calculators must come from the drug manufacturer, a hospital, university… or receive approval by the FDA."* A reviewer who sees "Typical Dosing" next to a reconstitution calculator can read the pair as a dosage calculator, whatever the listing says.
- **1.4.1**: medical apps that could provide inaccurate information get greater scrutiny. ([App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/))
- **Google Play** bans apps that promote unapproved substances even when claimed legal ([Play policy](https://support.google.com/googleplay/android-developer/answer/9878878), cited in the vault).
- The vault notes Pepai was rejected repeatedly as "medical advice" until it reworded features as tracking (`First-Users-Plan.md`).

**This conflicts with the vault.** `DOSR-AI.md` records the dosing field as "decided, closed… Fernando's call as the domain owner," with the reasoning that a rejection is "a citation and a free resubmission." This research brief says the opposite: *"no dosing protocols, cycles, stacks or sourcing advice for any compound."* Per CLAUDE.md I'm not picking a side silently. **Fernando decides.** My recommendation: hide the "Typical Dosing" section by OTA (one condition in `library.tsx`), replace it with "What people track on this" (the Labs markers and symptoms from the compound-mode research), and fix the coach fallback. The risk isn't only rejection: a rejection or removal of a *live* app pauses every update, and the steroid/SARM mode makes this content more visible than it was at launch.

## What else moves the store needle

1. **Ratings.** The most-cited figure says going from 3 to 4 stars lifts conversion ~89% (Apptentive, via [MarTech](https://martech.org/app-store-ratings-a-single-star-jump-can-mean-340-percent-more-downloads)); NP Digital's index across 49 companies implies ~46% ([Neil Patel](https://neilpatel.com/marketing-stats/app-downloads-vs-ratings/)). Old and vendor-made; the direction is safe, the size isn't. Low–Medium. Apple's system prompt shows **at most 3 times in 365 days** per device and may not appear if called from a button tap ([Apple docs](https://developer.apple.com/documentation/storekit/skstorereviewcontroller/requestreview(in:))). DOSR-AI has **no review prompt** (no `expo-store-review`; grep found no `requestReview`). With 4 ratings, every new one moves the average.
2. **Featuring nominations.** Since 2024, App Store Connect lets you nominate a launch or update for editorial featuring (Featuring → Nominations → Create). Apple notifies you if chosen ([App Store Connect Help](https://developer.apple.com/help/app-store-connect/manage-featuring-nominations/nominate-your-app-for-featuring), [AppleInsider](https://appleinsider.com/articles/24/06/13/developers-can-now-nominate-apps-and-updates-for-app-store-promotions)). Free; an 18-year-old founder with a red-panda coach and a 3D lift library is the kind of story editors run. Health content with steroid modes may limit it; nominate the lifting/nutrition/Learn angle.
3. **Product Page Optimization (PPO)** tests up to three alternate icon/screenshot/preview sets against the current page in App Store Connect. A published adjacent example: Peak (brain training) found an icon variant worth +8% conversion over 44 days; Simply Piano found screenshots-only beat a video by 3% ([summary of published cases](https://screenshot-maker.pages.dev/blog/app-store-screenshot-ab-testing)). Needs traffic: 49 page views in DOSR-AI's first weeks (`docs/roadmap.md`) is far too few. Later.
4. **In-App Events** (App Store Connect) show an event card on the product page and in search, free ([Apple](https://developer.apple.com/app-store/in-app-events/)). A "New Year reset: 30-day lifting challenge" in January rides the fresh-start effect (area 4).

## Recommendations, ranked

| # | Move | Why | Effort | Ships as | Confidence |
|---|---|---|---|---|---|
| AS1 | **Decide on the "Typical Dosing" content** (above). If hidden: one OTA, plus the coach-fallback fix (area 6, A1). | 1.4.3/1.4.2 exposure on a live app; conflicts with the brief's own line. | S | OTA | High (that it's a risk) |
| AS2 | **Add a review prompt** (`expo-store-review` in the next store build; Play has an equivalent in-app review API). Ask once, at a good moment: after the 3rd milestone moment or the first week-recap on a good week, never on the same day as a paywall, never after an error. | 4 ratings today; ratings drive conversion; Apple caps prompts so use them on happy moments. | S | **Store build** | Medium |
| AS3 | **Nominate 1.0.5/1.0.6 for featuring** in App Store Connect, pitching the 3D lift library, Learn and the panda, not the compound features. | Free, 15 minutes, occasionally huge. | S | Store config | Low (outcome) / High (cost-benefit) |
| AS4 | **A January In-App Event** ("30-day reset") with a matching Home card. | Free visibility in search and on the page; matches the fresh-start effect. | S | Store config + OTA card | Low–Medium |
| AS5 | **PPO test of the first screenshot** once page views pass ~1,000/month. | Real but needs traffic. | S | Store config | Medium |
| AS6 | **Reply to every review** within 48 h, in a human voice. | The vault notes reviewers reward responsive developers (UI-Audit); costs minutes. | S | Process | Medium |

## Cut

- *Keyword, subtitle and screenshot rewrites*: done 10/19 and 10/29.
- *"Ask for a rating after 7 days"*: rule of thumb from blogs; use positive moments instead.
- *Pre-prompt "Do you like DOSR-AI? Yes/No" before the system prompt* ("review gating"): Apple's guidelines (5.6.1) restrict custom review prompts; not worth the risk.
- *Apple Search Ads*: paid; the vault says acquisition spend is parked.
- *Localization of the listing*: no evidence of non-English demand yet; revisit with analytics (area 9).
- *The "89%" as a forecast*: shown only as direction.
