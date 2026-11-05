# 01 · Premium UI and interaction design

*Researched 2026-11-05. Builds on the vault's `UI-Audit.md` (9/18) and `Competitor-Teardown.md` (10/16). Those already cover: one-tap logging, "one big thing" home screens, adherence vs streaks, Shotsy's medication-level chart, and the 44 pt tap-target floor. They are not repeated here.*

## The honest headline

There is very little hard data on "what makes an app feel expensive." Design teams publish how they work, rarely what it did to retention. So this file is mostly **Medium/Low confidence**, and it says so per item. The strong evidence lives in areas 2–4 (onboarding, paywall, retention). Design matters there as the delivery vehicle, not as a separate lever.

What the evidence *does* support:

1. **People judge trust by looks first.** Stanford's credibility study (2,684 people rating real sites) found "design look" was the most common thing people mentioned when judging credibility: **46.1% of comments** ([Fogg et al., 2002, via Consumer Reports' summary](https://advocacy.consumerreports.org/research/how-do-people-evaluate-a-web-sites-credibility)). It's old, about websites, and it counts *comments*, not people. Health and finance *experts* cared much less about looks than ordinary users. Confidence: Medium for "polish buys trust from ordinary users," Low for any number.
2. **Spinners and skeletons don't fix slowness, speed does.** Viget tested a spinner, a skeleton screen (grey placeholder blocks) and a blank screen, all the same length, on 136 people. The skeleton felt **slowest** (2.82 s perceived vs 2.41 s spinner, 2.29 s blank) and fewest people said it "loaded quickly" (59% vs 74%) ([Viget, 2017](https://viget.com/articles/a-bone-to-pick-with-skeleton-screens)). Others report the opposite with smaller effects ([uxdesign.cc](https://uxdesign.cc/what-you-should-know-about-skeleton-screens-a820c45a571a)). Neither is peer-reviewed. The safe takeaway: **don't show a loader at all when you can show real data.**
3. **A meaningful share of people use bigger text.** One developer's sample found about **20% of iPhone users had enlarged their text size**, 7% made it smaller ([Business Insider, ~2018](https://www.businessinsider.in/1-out-of-5-iphone-users-prefers-large-text-heres-how-to-make-the-iphone-font-bigger/amp_articleshow/64043409.cms)). Original study not found. Confidence: Low on the number, High that it's not rare (Apple builds a whole system around it: [HIG, Typography](https://developer.apple.com/design/human-interface-guidelines/typography)).

## What the craft leaders do (and what transfers)

| App | What they do | What transfers to DOSR-AI |
|---|---|---|
| **Oura** (Oct 2025 redesign) | Dropped the boxed card layout for a more open one. Today tab built around "One Big Thing," and it **changes with the time of day** and the member's goals. Colors shift with the member's own data ([Engadget](https://www.engadget.com/wearables/ouras-new-app-brings-enhanced-health-insights-and-longer-fertility-window-predictions-171329174.html), [9to5Google](https://9to5google.com/2025/10/20/oura-app-redesign/)). | Home that **re-orders by time of day**: morning = next dose + plan; evening = what's left (protein, water) + tomorrow. DOSR-AI already has a Focus card and compound modes; time-of-day ordering is the missing axis. |
| **Duolingo** | Characters built as interactive state machines (Rive), separate mouth shapes per character, rewards (chest shake, gems) animated first ([Rive blog](https://rive.app/blog/creative-technologists-duolingo-s-solution-to-the-designer-to-developer-handoff), [Duolingo blog](https://blog.duolingo.com/world-character-visemes)). No published engagement number ties the animation to retention. | DOSR-AI's panda already has 19 poses, sounds and reactions. The transferable part is **restraint and a reward hierarchy**: small log = small reaction; first-ever / milestone = the big one. The app already does this (`MilestoneMoments.tsx`, `autoPaywall.ts` "one a day"). Keep it. |
| **Gentler Streak** (Apple Design Award 2024, Social Impact) | Activity shown as a personal "path" with rest treated as a valid outcome; encouraging, never shaming copy ([AppStories ep. 390](https://www.macstories.net/podcasts/appstories/390/), [9to5Mac](https://9to5mac.com/2024/09/20/gentler-streak-ios-18/)). | Already absorbed: DOSR-AI shipped forgiving streaks (`7017063`). Nothing new to add. |
| **MacroFactor** | Adherence-neutral copy, no red "over" states ([MacroFactor](https://macrofactorapp.com/mm-october-2023/)). Won Google Play Best of 2024 ([MacroFactor](https://macrofactor.com/google-award/)). | Already in the vault's no-shame recommendations. Check item R5 below. |
| **Train Fitness** (ADA 2025 finalist, Inclusivity) | Logs sets from Apple Watch / AirPods motion, so it works for blind users ([Apple Newsroom](https://www.apple.com/sn/newsroom/2025/06/apple-unveils-winners-and-finalists-of-the-2025-apple-design-awards)). | Signals that **accessibility is what Apple rewards**. Not buildable now (Watch app = big native build). |

## DOSR-AI today (checked in code)

- **Motion respects Reduce Motion** in 15 files (`useReducedMotion`), e.g. `app/onboarding.tsx`. Good.
- **Haptics:** a central `lib/haptics.ts` with intensities and `hapticRhythm()`. **Sounds have a toggle** (`app/more/settings.tsx:601`) **but haptics do not.**
- **Text scaling:** no `allowFontScaling` / `maxFontSizeMultiplier` anywhere. React Native scales text with the system by default, so every screen grows at large sizes, including dense number rows (rings, macro tiles, calculator). It is **untested at large sizes** as far as the repo shows.
- **Loading:** `components/Skeleton.tsx` is used on the paywalls and the cycle screen; 8 files still use `ActivityIndicator`. Because the app is local-first (AsyncStorage first, Supabase in the background), most screens never need a loader.
- **Theme:** dark by default (`lib/ThemeContext.tsx:41`, default `'dark'`) even though `app.json` says `"userInterfaceStyle": "automatic"`.
- **Typography:** Geist everywhere (`48fb414`). Inline styles, no gradients (locked).
- **Accessibility labels:** present in 71 files.

## Recommendations, ranked

| # | Move | Why | Effort | Ships as | Confidence |
|---|---|---|---|---|---|
| R1 | **Large-text pass.** Set the iPhone to the largest standard size (and one Accessibility size), walk Home → Log Dose → Calculator → Paywall → Nutrition, screenshot breakage. Fix with `maxFontSizeMultiplier={1.3}` on dense number tiles and tab labels only; let body text scale fully. | ~1 in 5 users run bigger text (Low-confidence number); a broken layout reads as cheap, and the **paywall** breaking at large text costs money directly. | S | OTA | Medium |
| R2 | **Haptics toggle + a written haptic map.** One table in `lib/haptics.ts`: tap = selection, log saved = success, error = error, milestone = rhythm. Add "Haptics" next to "Sounds" in Settings. | Apple's HIG asks for consistent haptics and respecting user control ([HIG, Playing haptics](https://developer.apple.com/design/human-interface-guidelines/playing-haptics)). A toggle is expected once an app is this tactile. | S | OTA | Medium |
| R3 | **Kill loaders on local data.** Anywhere data is already on the phone, render it instantly; show a loader only for network-bound actions (coach reply, bloodwork scan, food AI). For those, show *progress words* ("Reading your lab report…", then "Found 14 markers") rather than a bare spinner. | Viget: placeholders don't make waits feel shorter; real content does. Labour-illusion research (showing work being done raises perceived value) supports progress text: [Buell & Norton, Management Science 2011, 5 experiments](https://doi.org/10.1287/mnsc.1110.1376). | S | OTA | Medium |
| R4 | **Home re-orders by time of day** (Oura pattern): morning shows the next dose and today's plan; after ~6 pm it shows what's left (protein gap, water) and tomorrow's first dose. Pure ordering logic over cards that exist (`components/home/*`). | Oura's 2025 redesign is the most-copied health home of the year; it costs DOSR-AI only sort logic. No public metric. | S–M | OTA | Low–Medium |
| R5 | **Follow the system theme on first launch** (keep the manual choice after). | `app.json` already declares automatic; light-mode users currently get dark. Minor, but premium apps honour system settings. | S | OTA | Low |
| R6 | **Every chart answers a tap.** Tap a point → value, date, unit and what changed that day (dose change, new compound). Shotsy's level chart and Apple Health both do this. | The vault notes reviewers punish opaque or mis-attributed charts (UI-Audit). The "what changed that day" marker is DOSR-AI's unique edge (doses + body data in one app). Overlaps with the planned Progress rework (Queue 11-03). | M | OTA | Medium |

**Not recommended now:** a Rive mascot rebuild (new native dependency, a store build, and the current reanimated panda already works), custom chart libraries (Victory Native / Skia add native code; the app's SVG charts are fine).

## Cut

- *"Users decide in 50 ms whether an app looks good"* (Lindgaard 2006): about web pages, not app retention. Doesn't change a decision.
- *Skeleton screens cut perceived wait by X%*: vendor blogs only; the one controlled test found the opposite.
- *"40% of iOS users change their font size"* ([dev.to](https://dev.to/fassko/embracing-the-dynamic-type-37m6)): no source given.
- *Duolingo animation → retention lift*: no published number; only freelancer marketing posts claim it.
- *Glassmorphism / Liquid Glass styling*: trend, not evidence; also conflicts with the locked "no gradients/glows" rule.
- *Theme picker / custom themes as Pro*: the vault's "custom themes" Pro item was deferred and accents already exist; not a design-quality lever.
