# First run / new-user skill gap

- **Section:** what a brand-new account goes through, in order: sign-up → onboarding → first Home → tour → first dose, lift (incl. Gym Mode), food, water → Learn first open → first Pro sheet. Judged as someone with no lifting, peptide or nutrition knowledge.
- **Commit inspected:** `cd8850a` on `integration` (2026-11-30)
- **Date:** 2026-12-02
- **Inspector:** dosr-inspector (read-only, nothing fixed)
- **Not re-proposed:** the 11-28 first-day work in 1.0.7 (37e0702): 4 cards with one lit, the 3-step tour + panda first-open lines, Next up and First Week merged. Findings here are about what sits around it now.

**Files read in full** (paths relative to `dosr-ai/`):
`app/_layout.tsx` · `app/sign-up.tsx` · `app/disclaimer.tsx` · `app/onboarding.tsx` · `app/(tabs)/index.tsx` · `lib/tourSteps.ts` · `lib/tourFlags.ts` · `components/TourOverlay.tsx` · `components/FirstOpenTips.tsx` · `lib/firstWeek.ts` · `lib/useOnboardingPaywall.ts` · `lib/useFirstDosePaywall.ts` · `components/home/NextUpCard.tsx`, `FirstWeekCard.tsx`, `FirstWeekGuide.tsx` · `components/gym/GymStartSheet.tsx` · `components/home/HandSheets.tsx` · `components/home/lite/WaterLite.tsx`, `QuickLogLite.tsx` · `components/learn/LearnHome.tsx` · `app/more/lift-guide.tsx`.
**Read in the parts the first run touches:** `components/LogModal.tsx` (prefill, form, save) · `components/home/lite/LiftLite.tsx` (start state) · `components/home/TodayHand.tsx` (card face, lit tag) · `components/home/FocusCard.tsx` · `components/gym/GymMode.tsx` (SetScreen first-set hints) · `components/FirstDosePaywall.tsx` (onboarding variant + trial step) · `app/learn/[id].tsx` (not-found / held) · `app/(tabs)/social.tsx` (Learn slot) · `app/(tabs)/library.tsx:2082` · `app/more/lifts.tsx` · `app/more/training.tsx` · `app/more/assistant.tsx` (free cap, chips) · `lib/coachReply.ts` (chips) · `components/ReminderAsk.tsx` · `components/StreakGuard.tsx` · `components/TabBar.tsx` (More gesture) · `components/MoreWheel.tsx` (wedges) · `components/Mascot.tsx` (corner tap) · `lib/gymPlan.ts` · `lib/compoundModes.ts` · `lib/compounds.ts` (units of the 4 onboarding picks) · `content/learn/paths.json` + the first-week lesson files.

---

## The path, step by step

| # | Screen | What they see | The next tap | Where someone new stalls |
|---|---|---|---|---|
| 1 | Sign-up | Logo, Apple/Google, email + password, "Agree and create account" | Agree and create account | Nothing. Clean. |
| 2 | Onboarding: welcome | "One app for your training, your food and your stack", name field | Let's go, {name} | Nothing. |
| 3 | Here for | Lifting / Nutrition / Compounds cards | Pick, Continue | Order of picks is thrown away: lifting always becomes "first" (#4). |
| 4 | Your level | Per pillar: level segment, training days + Gym/Home, foods you skip, "Do you mix your own vials?" | Continue | "A cycle or two", "mix your own vials" are insider words (#16). |
| 5 | About you | Male/Female, age, height, weight, day type, "activity → moderate" | Continue (or Skip if compounds-only) | Fine. The "activity → moderate" line is a raw code word (#16). |
| 6 | Goal | Lose fat / Build muscle / Both / Maintain, goal weight, extras | Continue | "Lean surplus", "Recomp, slower", "Cut, keep muscle" (#16). |
| 7 | Stack (compounds) | Search + 4 "Most logged" chips, Stack 1 with a how-often row each | Continue / Skip for now | Optional how-often rows say "how often? · or later" in amber. Skipping them is what later makes Home ask twice (#3). |
| 8 | Food plan (nutrition) | Build it now / Later | Continue | Fine. |
| 9 | The Deal | Your hand, START HERE card, 4 rows, pinned first-step button, "Go to Home" | First-step button | The lift row says "Push / Pull / Legs · 3 days a week" whatever they answered (#2). |
| 10 | Pro sheet (onboarding variant) | "Your plan is ready. Now run it with Pro." | Try it free / Start on free | Locked (not counted). A lifter's rows lead with Bloodwork (see "Locked" below). |
| 11 | First step | Dose: Log Dose opens on their first compound. Lift: the 3D guide for Squat / Goblet Squat. Food: Food page. | Log | Dose: wrong unit on 3 of the 4 popular picks (#1). |
| 12 | First Home (week 1) | Headline, Hand with one lit "LOG THIS" card, Next up "Day 1 of 7 · your first step" with one button + a "learn it first" link | The Next up button | Compound users get 3 to 5 competing actions (#3). |
| 13 | Tour | 3 steps, all on Home: the Hand, More, the corner coach. Next on each, nothing gated. | Next × 3 | Step 2 describes a hold-drag-release gesture they never get to try (#11). Step 3 sends them to the coach, whose starter chips are dead ends (#8). |
| 14 | First lift | K card → "Push day" sheet: plan list, Start Gym Mode, Log one lift | Start Gym Mode | Barbell PPL for a beginner who trains at home (#2). Copy says "Pick any lift you did today" but the sheet pushes a live workout (#13). |
| 15 | First food | Q card → Quick log: meal chips, type-it box, Snap / Say / Scan | Type, Log N items | Good. Works with no plan (default meals). |
| 16 | First water | J card → Water: total, pace pill, 3 drink buttons | One drink button | 2 taps, best logger in the app. Red "40 oz behind" on a first evening open (#20). |
| 17 | Learn first open | Today's minute, Paths, App guides | Start · N min | Always starts on Lifting. Compound literacy is "Being reviewed" (#5, #6). |
| 18 | First lock | Any lock opens the same Pro sheet, 3-step trial flow | Try it free | Fine. |

**The tour, confirmed:** a fresh account sees **exactly 3 steps** (`lib/tourSteps.ts:51-82`). It starts from Home only (`app/(tabs)/index.tsx:723-727`): first week (`weekDay(profile.openedAt)` is 1-7), Home clear of every sheet / Pro sheet / workout, a lit card present, then 1.2 s. It runs once per account (`tourDone`, scoped). Profile's "Retake tutorial" runs the same 3 steps. **No 16-step path is left:** `TOUR_STEPS` is the only step list, `InteractiveTutorial` is gone, and a stale `tourStep` above 3 from the old tour resumes at step 1 (`TourOverlay.tsx:159`). The wheel-gate code (`wheel:released`, `suppressWheelNav`) is still in `TourOverlay`/`TabBar` but no step uses it.

---

## Verdict

The bones of a guided first day are real and already premium in places: one lit card, one first step, a 3-step tour that teaches only Home, a water logger that takes 2 taps, Gym Mode's "Tap Done after each set", a draft that survives an app kill, and no Pro sheet ever stacked on a log. What still makes a new user feel lost is that **the app asks them questions and then doesn't use the answers.** Training days and gym/home are asked and ignored (everyone gets a 6-day barbell Push/Pull/Legs plan). The order they pick pillars in is thrown away (lifting always leads). Their level and focus are promised to shape Learn and don't. Each of these makes the "5 apps in one" feel like 5 apps that didn't hear what you said. **The three biggest problems:** (1) **the first dose is logged in the wrong unit** for TB-500, Tirzepatide and Retatrutide (three of the four onboarding picks), because Log Dose opens on the compound with the default `mcg` and never looks up the compound's own unit; (2) **the plan doesn't match the person**: the Deal, the K card and Gym Mode all serve a 6-day gym split to someone who said "New, 3 days, at home"; (3) **Day 1 Home for a compound user has no single next step**: a "Set how often" button, the lit Ace, the Next up button, a lesson link and (GLP-1) a Focus card with two more buttons, all at once.

---

## Findings

Severity: **must** = breaks the tunnel, says something false, or traps the user · **should** = clear improvement, plan it · **nice** = polish.
Lens: D = design, L = lag, C = correctness. Tag: **[bug]** = fix without asking · **[design]** = Fernando decides.
"Who hits it" = rough share of new users on that path (Alex's audience leans compounds + lifting).

Ranked by stall severity × how many new users hit it.

| # | sev | lens | file:line | what's wrong (what the user sees) | what it should be (one-line fix) | who hits it |
|---|---|---|---|---|---|---|
| 1 | must | C | `components/LogModal.tsx:154-180` (prefill sets `peptide` only, `unit: 'mcg'` default at :174); triggered by `app/onboarding.tsx:529`, `app/(tabs)/index.tsx:497-498`; units at `lib/compounds.ts:53, 242, 245` | **[bug]** Their very first dose is saved in the wrong unit. Onboarding's "Log your last Tirzepatide dose" and the week-1 Ace open Log Dose with the compound filled in but the unit left on `mcg`. TB-500, Tirzepatide and Retatrutide are `mg` in the library, and three of the four "Most logged" chips (`onboarding.tsx:124`). A user types "2.5" and saves 2.5 mcg. That amount is then copied into Stack 1's blank dose (`index.tsx:219-227`), so every later one-tap log, reminder and vial count carries the 1000× error. The chip shows as already picked, so nothing prompts them to re-tap it. | In `parsedPrefill`, when there's no vial and no parsed dose, take the unit from the last dose of that compound, else the library/custom compound's `unit` (the same order `pickCompound` already uses at :337-342). | Every compound user whose first pick is an mg compound (most GLP-1 users) |
| 2 | must | C/D | `lib/gymPlan.ts:96-98` (`defaultPlan` = PPL, 6 days); `app/onboarding.tsx:396-400` (days + gym/home saved to profile only), `:1167-1168` (Deal row); `lib/gymPlan.ts:55` (`BEST_FIT`), `components/gym/SplitSetup.tsx:60` | **[bug]** Onboarding asks "Days you train" and Gym / Home / Both, then never gives them to Gym Mode. Every account gets Push / Pull / Legs over 6 days with barbell bench, cable rows, lat pulldown and machine press. The Deal says "Push / Pull / Legs · 3 days a week · Starts with Push · Bench Press first" to someone who said "New, 3 days, at home". The K card, Next up ("Push day · Bench Press") and Gym Mode all follow. A beginner at home is handed equipment they don't have on day 1. | On save, seed `gymPlan` from the answers with the mapping SplitSetup already has: `split = BEST_FIT[days.length]` (1 day → `fb`), `days` = the weekdays they tapped, and `cal` (Calisthenics) when they train at home. Leave an existing plan alone. | Every lifter (largest group) |
| 3 | must | D | `app/(tabs)/index.tsx:329-341` (headline), `:778-786` ("Set how often" primary), `:684-691` (Next up guide), `:841` + `components/home/FocusCard.tsx:43` with `lib/compoundModes.ts:22-24` | **[design]** Day 1 for a compound user who skipped "how often" in onboarding: the headline asks "How often for BPC-157?" with a filled primary "Set how often" under it, the Ace is lit "LOG THIS", Next up says "Log your last BPC-157 dose" with an xl button and a lesson link. For a GLP-1 stack (two of the four popular picks), a "Focus · Protect your muscle" card adds "+ Log food" and "Log a lift" on day 1, because a stack with no dose already turns GLP-1 mode on. That's two filled primaries, two questions and up to five actions before they've logged anything. | Until the first log (`firstLogMoment`), the headline is the greeting only, "Set how often" waits (Next up or the first-dose done screen can ask it after), and FocusCard is hidden, the same way StreakChip and VerifyEmailBanner already are at `:758, 767`. | Most compound users |
| 4 | must | C | `app/onboarding.tsx:321-325` (`pickFocus` rebuilds in fixed PILLARS order), `:505, 536`; `lib/firstWeek.ts:235-237` | **[bug]** "What are you here for" says it "sets what Home leads with" (`:657`), but the order they tap in is thrown away: `focus` is always rebuilt as lift → food → compounds. A peptide user who also lifts and tapped Compounds first gets START HERE on the K card, a "Open your first lift in 3D" first step and a lit lift card, never their dose. | Keep tap order: append on select (`[...focus, p]`), filter on deselect. Everything downstream already reads `focus[0]`. | Every multi-pillar user who didn't tap Lifting first |
| 5 | must | C | `components/learn/LearnHome.tsx:64-72` (pool sorted by fixed path order); promises at `app/onboarding.tsx:657, 664`; order in `content/learn/paths.json` | **[bug]** Onboarding says "So Learn starts at your level, not at zero" and "which Learn path opens first". LearnHome reads neither `profile.focus` nor `profile.level`. Every new user's "Today's minute" is Lifting lesson 1, including a food-only user and a "3+ yrs" lifter. | Rank `OPEN_PATHS` by their focus first (lift → Lifting, Splits; food → Nutrition, Hydration) and, for level 2, start past each path's first lesson. Or change the two onboarding lines to what's true. | Every user who opens Learn |
| 6 | must | C | `lib/firstWeek.ts:214, 224` (`how-to-reconstitute`, `how-to-pin`); `app/(tabs)/index.tsx:695-697`; `content/learn/paths.json` (`peptides` held "Being reviewed line by line") | **[design]** Home sends every compound user to lessons that Learn itself is holding back. Day 1's quiet link is "How to reconstitute · 4 min" and Days 2-3 serve "How to pin under the skin", both in the `peptides` path, which the Learn tab shows dashed and "Being reviewed line by line". Either the lessons are ready (then un-hold the path) or they aren't (then Home shouldn't point at them). Design gate rule 5. Meanwhile a compound user opening Learn finds their own pillar locked. | His call: un-hold `peptides` after the review, or until then point `FIRST_LESSON.dose` and `LESSONS.cmpd` at lessons from open paths (or drop the link for dose users). | Every compound user |
| 7 | should | D | `app/onboarding.tsx:524`; `app/(tabs)/index.tsx:688` | **[design]** "Log your last BPC-157 dose · Today or earlier" is shown to people who picked "Starting" and haven't taken one. The first action reads as if they're behind already. | Use the level they gave: level 0 → "Log your first {compound} dose" with "When you take it, log it here." | Compound users who picked Starting |
| 8 | should | D/C | `lib/coachReply.ts:95-101`; `app/more/assistant.tsx:71, 398-415, 750-755`; tour step 3 `lib/tourSteps.ts:74` | **[design]** The tour's last line is "Tap me whenever you're stuck." The coach then offers an empty account "What's my streak?", "Summarize my stack" and "Am I hitting my calories?": three questions with no answer yet, and each tap spends one of the 3 free messages a day. A lost user burns their help on dead ends. | Empty-account chips by focus: "How do I log my first lift?", "What should I eat today?", "How do I add my stack?", "What can you help with?". | Every user who follows the tour's advice |
| 9 | should | C | `components/ReminderAsk.tsx:62-77` (dose logs only); `components/StreakGuard.tsx:66` (needs `reminderEnabled`) | **[design]** The only reminder ask comes after a dose. A lifter or food user is never asked, so `reminderEnabled` stays off and the 8 PM streak saver never fires for them. Nothing brings 2 of the 3 pillars back on day 2 unless they found Settings or tapped Try it free. | Fire ReminderAsk after the first log of any kind; for non-dose users the copy is "One nudge in the evening if nothing's logged?" and Yes turns on the streak saver. | Every lifter / food-only user |
| 10 | should | D | `app/(tabs)/library.tsx:2082` (`'compounds'` default); `components/FirstOpenTips.tsx:21` | **[design]** Library opens on Compounds for everyone, and its first-open line is "Every compound's profile lives here". A lifter or food user's second tab is a peptide catalogue: the app reads as a peptide app, not five in one. | Default the section from focus (lifting without compounds → Lifts), and give the tip one line per section. | Lifters and food-only users |
| 11 | should | D | `lib/tourSteps.ts:62-71`; `components/TabBar.tsx:194-198` (plain tap = nothing) | **[design]** Tour step 2 says "Hold it, drag to a tool, let go", with touches blocked. After the tour, a plain tap on More (what most people try) only peeks the wheel and closes. Food, Lifts, Stacks and Calc all live behind a gesture they've read about but never done. | Keep the tour as is (his 11-28 call: nothing gated). On the first few plain taps of More in week 1, the corner panda says one line: "Hold More, slide to a tool, let go." (`useMascot().say`, as FirstOpenTips does). | Every user |
| 12 | should | D | `components/LogModal.tsx:795-812` | **[design]** "How much do I draw? Open calculator" closes Log Dose (throwing away what was typed) and opens the calculator, which has no way back to logging. A new user who needed the maths has to find Home, tap the Ace and start over. | Keep the link but return them: after the calculator, offer "Log this dose" that opens Log Dose prefilled (the `/?openLog=1&compound=` route already exists), or open the calculator as a sheet over the log. | Compound users who mix their own |
| 13 | should | D | `app/(tabs)/index.tsx:682`; `components/gym/GymStartSheet.tsx:31, 39-40, 51` | **[design]** Day-1 Next up says "Log your first lift · Pick any lift you did today", but the button opens "Push day · 15 sets · about 53 min" with Start Gym Mode as the big button and "Weights start from your last time" (there's no last time). A beginner who hasn't trained today isn't sure whether to start a 53-minute workout or not. | Week-1 copy that matches the sheet: "Start your first workout · Gym Mode walks you set by set" (Log one lift stays as the second option), and "Pick a weight you can lift for every rep" when there's no last time. | New lifters |
| 14 | should | D | `app/(tabs)/index.tsx:582, 586` (K hold → `/more/lifts`); `components/MoreWheel.tsx:59` (Lifts → `/more/training`); `app/more/lifts.tsx:81-120` | **[design]** "Lifts" means two pages. Holding the K card opens Tracked lifts; the wheel's Lifts opens Training. For a new user, Tracked lifts is three zero tiles, three sort chips and "Log a lift and it shows up here" with no button. | K-card hold → `/more/training` (the same page as the wheel). Hide the sort chips while the list is empty and give the empty card a "Log a lift" button. | Lifters who try "hold" from the tour |
| 15 | should | C | `app/(tabs)/index.tsx:307`; `lib/firstWeek.ts:227-232`; `app/onboarding.tsx:399` | **[bug]** Week 1 counts from the onboarding date, not from their first Home. An email sign-up who confirms a week later, or anyone who finishes onboarding and comes back on day 8, never gets the lit card, the Day-1 guide or the tour. | Start the clock on first Home (set `openedAt` there if it's unset, or keep a separate `firstHomeAt`). | Small: late confirmers |
| 16 | should | D | `app/onboarding.tsx:102, 113-115, 704-705, 757, 817` | **[design]** Insider words in the questions: "A cycle or two", "Do you mix your own vials?", "Cut, keep muscle", "Lean surplus", "Recomp, slower", "Running anything now?", and a raw "activity → moderate" line. Someone new to the area has to guess. | Plain words: "A few months / Over a year", "Do you mix powder vials yourself?", "Eat a bit less, keep muscle", "Eat a bit more, add muscle", "Both, slowly", "Taking anything now?". Drop the activity line or say "Counts as a moderately active day". | Every new user, on 1-3 lines each |
| 17 | should | D | `components/LogModal.tsx:54, 742-789, 896-905` | **[design]** For a first dose, Log Dose shows five unit pills (mcg, mg, g, IU, mL), a route ("Where · SubQ"), a body map and a five-state legend (ready, resting, today, fresh, overused) with no word on what any of it means. The app has a glossary (`GlossaryProvider`) but this sheet doesn't use it. | Underline "SubQ" and the unit with the existing Glossary term, and hide the legend until a site has been used once (on day 1 every site is "fresh"). | Every first-time doser |
| 18 | nice | D | `components/home/FocusCard.tsx:78` | **[design]** The GLP-1 card's "+ Log food" opens `/more/quick-log`, a different food logger from the Q card's Quick log sheet. Two ways to log food on one screen. | Route it through Home's `play('food')`, the same sheet the Q card opens. | GLP-1 users |
| 19 | nice | D | `app/onboarding.tsx:959, 126` | **[design]** The progress strip shows "LIFT+FOOD+CMPD". "CMPD" is an abbreviation no one has seen yet. | "COMPOUNDS", or the pillar names in sentence case. | Compound users |
| 20 | nice | D | `components/home/lite/WaterLite.tsx:70-76` | **[design]** The first time a new user opens Water in the evening, the pill is red "40 oz behind" before they've logged anything. The first contact with water is a scolding. | On the account's first day (or with nothing logged today), show "Start here" in the accent instead of the red behind. | Users who first open Water after midday |

No lag findings specific to the first run. Onboarding and LearnHome are light. The paywall and Pro-welcome re-render cost (C4 #24) is the only first-session lag item, and it was addressed (`FirstDosePaywall.tsx:172` mounts per open).

### Still open from earlier inspections, on this path

- **C1 #6:** Log Dose's Save is still inside the scroll (`LogModal.tsx:977-990`), under the body map and legend. On a first dose, a new user may not find it. Pin it in a footer like the other loggers.
- **C1 #15 / C4 #21:** `'#000'` ink on accent fills in Log Dose (`:983-984`) and `NextUpCard.tsx:258`. Black on Crimson for the first Save they ever tap.

### Locked, noted, not counted

- **The Pro sheet before the first log.** Leaving the Deal opens the onboarding Pro sheet before the first step (`onboarding.tsx:980-989`). That's the 11-28 placement (queue #49), and gating/paywall UX is locked. Worth watching in PostHog: `onboarding_paywall {after_deal}` → `onboarding_exit {first_step}` → first log, to see how many drop between the sheet and the log.
- **What Pro says to a lifter.** A lifting-only user's onboarding rows are Coach, History and **Bloodwork** (`FirstDosePaywall.tsx:859-862`). Lifting has no Pro gate, so a pure lifter is offered lab-sheet scanning. This is paywall copy, so it's his call, but it's the weakest pitch to the largest group, and it matters for the 12-19 first-paid-user goal.

---

## Top 5 for 1.0.8

1. **#1: first dose in the right unit.** A one-function fix in `LogModal`'s prefill. Bad data from the very first log otherwise spreads into the stack, the Ace's one-tap log and the vial counts.
2. **#2: the plan matches what they answered.** Seed `gymPlan` from days + gym/home with the existing `BEST_FIT` / Calisthenics. This turns "5 apps" into one app that listened: the Deal, Home and Gym Mode all agree with the onboarding.
3. **#3: one next step on Day 1 Home.** Hold "Set how often" and FocusCard until the first log, as StreakChip already does. The lit card and Next up are left alone.
4. **#4 + #5: "what you came for" means what they tapped.** Keep tap order in `focus`, and have Learn rank its paths by it. Two small changes, and the lit card, the Deal, the first step and Learn all lead with the same thing.
5. **#6 + #8: when they're stuck, the help works.** Stop pointing Home at held lessons (or un-hold them), and give the coach real starter questions for an empty account, so "Tap me whenever you're stuck" doesn't spend their 3 free messages on "What's my streak?".

Next in line: #9 (reminder ask for every pillar: the day-2 return), #10 (Library opens on what they came for), #11 (the More gesture).

---

## Fernando's run-through checklist

Do it on a fresh account (Apple sign-in is quickest). Run it three times if you can: compounds only, lifting only, then all three, tapping Compounds first.

| Screen | Tap | What to watch for |
|---|---|---|
| Here for | Tap **Compounds first**, then Lifting | Does the Deal's START HERE land on Dose (what you tapped first) or Lift? (#4) |
| Your level | Lifting: New, tap 3 days, pick **Home** | Write down what you picked. |
| Stack | Pick **Tirzepatide**, don't set how often | — |
| The Deal | Read the K row | Does it say Push / Pull / Legs and Bench Press after you said 3 days at home? (#2) |
| Deal → first step | Tap the button, then Start on free | Log Dose opens on Tirzepatide. **Which unit pill is lit: mcg or mg?** (#1) |
| Log Dose | Type 2.5, scroll | Could you find Save without scrolling? Did "SubQ", the 5 units and the legend make sense? (C1 #6, #17) |
| Log Dose | Tap "How much do I draw? Open calculator" | Is your typed amount gone? Is there a way back to logging? (#12) |
| First Home | Before logging anything, count the buttons | Headline question, "Set how often", lit Ace, Next up button, lesson link, Focus card. How many things ask for a tap? (#3) |
| First Home | Tap the lesson link under Next up | It opens "How to reconstitute". Then open Learn: is Compound literacy shown as "Being reviewed"? (#6) |
| Tour | Next × 3 | 3 steps only, no 16-step leftovers. After it ends, **tap** (don't hold) More. Does anything happen? (#11) |
| Coach | Tap the corner panda | Are the starter chips useful for a brand-new account? Tap one: does it use up a free message? (#8) |
| K card | Tap it | Does the sheet match "Pick any lift you did today"? Is the first lift something you can do at home? (#2, #13) |
| K card | Hold it | Does it open the same page as More → Lifts? (#14) |
| Q card | Tap, type "two eggs and toast", Log | Should be smooth (2-3 taps). |
| J card | Tap, tap a glass | 2 taps. If it's evening, is the pill red "behind"? (#20) |
| Library tab | Open it (lifting-only run) | Does it open on Compounds? What does the panda line say? (#10) |
| Learn tab | Open it (compounds-only run) | Is "Today's minute" a lifting lesson? (#5) |
| Next day | Don't open the app (lifting-only run) | Did anything remind you to come back? (#9) |

---

## Consistent already (keep, copy elsewhere)

- **One lit card + one first step.** The Hand's "LOG THIS" tag, Next up as the single Day-1 action, and the quiet "learn it first" link. This is the tunnel; the other surfaces should get out of its way (#3).
- **The 3-step tour.** Every target is on Home, nothing is gated, it never starts under a sheet (`homeClear` at `index.tsx:718-720`), and the per-screen panda lines carry the rest. That's the right size.
- **The Deal's honesty.** It never shows a number it didn't compute ("A dose amount is never shown: onboarding never asks one", `onboarding.tsx:1124-1125`). Once #2 is fixed, the lift row will be just as honest.
- **Sheet discipline.** Every automatic sheet checks the others: the tour, FirstOpenTips, ReminderAsk, the first-dose sheet and the onboarding sheet all wait on `paywallVisible`, `sheetComing` and Gym Mode (rule 12). Nothing ever stacks.
- **Water lite.** Two taps, undo chips for mis-taps, "One bottle puts you back on pace". This is the bar for the other three loggers.
- **Gym Mode's first-set hint.** "Tap Done after each set. Rest starts by itself." on set 1 of lift 1 only (`GymMode.tsx:446-449`), plus a form cue per set. The pattern for teaching inside a logger: one line, once, where the thumb is.
- **The onboarding draft.** A kill, a call or a trip to Mail never sends them back to question one, and a half-finished draft never restores into another account.
- **The food logger accepts plain words.** "Type it like a text" with "No match · try other words" when it can't parse. No jargon is required to log a meal.
