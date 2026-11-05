# 04 · Retention and habit

*Researched 2026-11-05. The vault's User-Problems-Research (10/16) covered: forgiving streaks, broken-streak research (Silverman & Barasch), Duolingo's streak freezes, notification fatigue, "share my week," goal-reached screens. **All of those have since shipped** (`7017063` forgiving streaks with freezes, self-repair and "N of the last 45 days"; `40824db` Sunday "Your week" card; `8ac2fd9` goal reached → what's next; `48474e2` + `9fea593` reminder rework with **Log it** / **Snooze 30 min** buttons; `lib/notifyBudget.ts` quiet hours 22:00–07:00 and per-feature budgets). This file adds only what's left.*

**Key terms.** *D1/D7/D30 retention* = share of new users who come back on day 1, 7, 30. *Habit* = a behaviour triggered automatically by a cue (a time, place or previous action), not by a decision.

## Evidence worth building on

1. **Habits take about two months, and one miss doesn't break them.** In Lally et al. (2010), 96 people repeated a daily health behaviour tied to a cue; for those with good data the median time to peak automaticity was **66 days, range 18 to a projected 254**. Missing one day did not significantly hurt habit formation; being very inconsistent did ([UCL summary](https://www.ucl.ac.uk/news/2009/aug/how-long-does-it-take-form-habit), [BPS Research Digest](https://bps.org.uk/research-digest/how-form-habit); paper: Eur J Soc Psychol, doi 10.1002/ejsp.674). Small sample (the 66 days rests on 39 people), self-reported. Confidence: Medium. *For DOSR-AI:* the First Week guide covers days 1–7; the risky stretch is **weeks 2–9**, and nothing in the app currently targets it.
2. **"When X, I will Y" plans work.** A meta-analysis of 94 tests found if-then plans ("implementation intentions") had a medium-to-large effect on reaching goals, **d = 0.65** ([Gollwitzer & Sheeran 2006, Adv Exp Soc Psychol 38](https://kops.uni-konstanz.de/entities/publication/2e749bfb-8533-437c-8203-7e788c910c5f)). Later work says the effect depends on plan format and motivation. Confidence: High that it helps, Medium on size.
3. **Fresh starts motivate.** Gym visits, diet searches and goal sign-ups rise after "temporal landmarks": a new week, month, semester, a birthday ([Dai, Milkman & Riis, Management Science 2014](https://faculty.wharton.upenn.edu/wp-content/uploads/2014/06/Dai_Fresh_Start_2014_Mgmt_Sci.pdf)). Exact effect sizes for the gym data come from secondary write-ups (e.g. "+33% at the start of a week"), which I couldn't check against the paper, so they're left out. Confidence: High on direction.
4. **Notification copy tuning gives small, real gains.** Duolingo's reminder-picking algorithm (a "bandit" that learns which message works per user, and avoids repeating recent ones) lifted total daily active users **0.5%** and new-user retention **2%** over an already strong baseline ([Yancey & Settles, KDD 2020](https://research.duolingo.com/papers/yancey.kdd20.pdf)). That's a company with millions of users to learn from. *For DOSR-AI:* copy optimization is not where the big wins are at this size; the one transferable rule is **don't send the same wording twice in a row.**
5. **Widgets: popular, but no lift number published.** Duolingo built its widget to get people to tap and finish a lesson; it reports that half of widget users have a 6-month+ streak, which is correlation, not proof ([Duolingo blog](https://blog.duolingo.com/widget-feature)). The vault's UI-Audit already notes no dose tracker uses Live Activities. Confidence the widget *causes* retention: Low; that power users want it: Medium.
6. **Making the streak easier didn't help Duolingo.** A test letting one exercise extend the streak did not raise daily actives; it mostly reached the least engaged users ([Lenny's Podcast summary, Duolingo retention PM](https://www.recall.it/summary/lennys-podcast/behind-the-product-duolingo-streaks-or-jackson-shuttleworth-group-pm-retention-team)). Secondhand podcast summary, Low confidence. It's a caution against lowering the bar further now that streaks are forgiving.

## DOSR-AI today (checked in code)

- Reminder actions **open the app** to log (`lib/notifications.ts:36`, `opensAppToForeground: true`). Medisafe-style "taken without opening" is not there.
- No anchor/cue question when a reminder is set: users pick a time only.
- No "welcome back" handling: grep finds no lapsed-user state; a user returning after 10 days sees the same Home as yesterday's user, with the gap visible in streak/45-day counts.
- No home-screen or lock-screen widget, no Live Activity.
- Lifecycle email: Resend is set up but idle (`docs/roadmap.md` item 6).

## Recommendations, ranked

| # | Move | Why | Effort | Ships as | Confidence |
|---|---|---|---|---|---|
| R1 | **Anchor the reminder to a routine.** When a user sets a dose reminder, add one optional line: "Right after I…" with chips (wake up · brush teeth · breakfast · gym · dinner · bed). Show the anchor in the reminder text ("After breakfast: BPC-157 is due"). | If-then plans, d = 0.65 across 94 tests; Lally shows cue-linked behaviour becomes automatic. One extra tap, existing screens. | S | OTA | Medium–High |
| R2 | **A "weeks 2–9" track after the First Week guide.** One small card a week on Home for weeks 2–9: week 2 "set your routine anchor," week 3 "your first trend" (shows their own chart), week 4 "first month recap," week 6 "check your vial/restock," week 8 "two months: compare to day 1." Reuses `FirstWeekCard`, Learn lessons and the week recap. | The habit window is ~66 days; DOSR-AI's guided help stops at day 7. | M | OTA | Medium |
| R3 | **Fresh-start re-entry.** If someone opens the app after 4+ days away, Home leads with a calm "Welcome back. New week, clean page." card and one button (log today's dose / today's plan), and *hides* the gap-heavy stats for that session. On Mondays and the 1st of the month, the existing week card can say "New week" instead of recapping a bad one. | Fresh-start effect (Management Science 2014); broken-streak research already in the vault. Pure UI logic. | S | OTA | Medium |
| R4 | **Log from the lock screen without opening the app.** Make the reminder's "Log it" action record the dose in the background (`opensAppToForeground: false` + a background notification task) and show a quiet confirmation notification. | The loudest lesson in the vault's UI-Audit was one-tap logging; DOSR-AI's button still opens the app. Background handling likely needs `expo-task-manager`, a native module. | M | **Store build** | Medium |
| R5 | **Rotate reminder wording.** 4–6 variants per reminder type; never repeat the last one used. No algorithm. | The one cheap lesson from Duolingo's bandit work (recency penalty). Gains are small, so keep it small. | S | OTA | Medium |
| R6 | **Home-screen widget, then a Live Activity for "dose due."** Widget: next dose + countdown; on iOS 17+, a "Log it" button. Expo's first-party `expo-widgets` (alpha, March 2026) builds the widget extension and App Group ([Expo blog](https://expo.dev/blog/home-screen-widgets-and-live-activities-in-expo), [docs](https://docs.expo.dev/versions/latest/sdk/widgets/)); it likely needs a newer Expo SDK than DOSR-AI's 54 (check before planning). | Competitors advertise widgets (Shotsy, Pep AI per vault); no published lift. Big build for uncertain gain; do it with the next SDK upgrade, not before R1–R4. | L | **Store build** + SDK upgrade | Low–Medium |
| R7 | **Three lifecycle emails, founder-written, plain text** (Resend is already set up): day 1 "here's how to get the most out of your first week," day 10 if no log in 5 days, day 30 "one month in." Unsubscribe link, no tracking pixels. | Reaches people who denied push (iOS H&F opt-in ~33.5%, OneSignal 2024, see area 2). The vault already suggests founder check-ins; this makes them automatic. | M | Server (Edge Function + cron), no app release | Low–Medium (no strong public data for small apps) |

## Cut

- *Streak freezes, repair, "N of last 45 days," no-shame copy, week recap, share card, goal-reached*: built.
- *Social accountability / friend streaks*: social is locked off (`SOCIAL_ENABLED = false`) until moderation exists; gym-buddy idea is already in the Queue (10-20).
- *Notification bandit / ML personalization*: Duolingo got +0.5% DAU with millions of users; not worth it at DOSR-AI's scale.
- *"Users who install the widget retain X× better"*: correlation (engaged users install widgets).
- *Busuu "+15% sessions from streaks"*: secondhand marketing blog, no primary source found.
- *Lally's "254 days"*: an extrapolation beyond the 84-day study; don't quote it as a finding.
- *Gamified badges/XP leagues*: no evidence they fit a health-tracking audience; DOSR-AI already has milestones.
