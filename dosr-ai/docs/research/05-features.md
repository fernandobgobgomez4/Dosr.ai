# 05 · Health and fitness features users love and pay for

*Researched 2026-11-05. The full feature-by-competitor table is in `11-feature-gap-matrix.md`; this file explains the gaps that matter and ranks them. Already researched in the vault and not repeated: photo food logging done the MacroFactor way (Competitor-Teardown), Shotsy's medication-level chart, the case for Apple Health sync (User-Problems #6), compound-aware modes (Compound-Modes-Research). Already in the Queue: Apple Health + Health Connect (11-03), lift planner (10-20), Progress rework with "Stack → Results" (11-03), Journeys (11-03).*

## What DOSR-AI already has (checked in code, so nobody re-suggests it)

Dose logging with vial presets and inventory (`lib/vials.ts`, `useVials.ts`), injection-site rotation map male/female (`lib/siteRotation.ts`, `BodyMap.tsx`), reconstitution calculator (`app/more/calc.tsx`), estimated serum-level curves (`components/SerumLevelsView.tsx`, `lib/pk.ts`), interactions checker (`lib/interactions.ts`), bloodwork OCR scan + panels (`scan-bloodwork`, `lib/bloodworkPanels.ts`), blood-pressure log, steroid/SARM and GLP-1/TRT modes with on/off-cycle phases (`lib/compoundModes.ts`, `lib/aasMode.ts`), symptoms, lifts with "Last time," a "Go ↑" nudge and PR pace (`components/lifts/LogLiftSheet.tsx:4`), 3D lift player and 235-lift library, plate calculator, nutrition with USDA + barcode + nutrition-label + photo logging (`lib/foodSearch.ts`, `lib/nutritionAi.ts`, `app/more/quick-log.tsx`), AI meal plans, recipes, pantry, grocery, water, progress photos and weight, CSV export, AI coach, Learn paths, streaks, milestones, share card.

That is broader than any single competitor in the matrix. **The gaps are depth and connection, not breadth.**

## The gaps worth knowing about

### 1. Apple Health / Health Connect: missing (already queued)
- **Who has it:** MacroFactor, Hevy, Strong, Shotsy, Cronometer, MyFitnessPal (and every wearable app). Shotsy and Jabbit advertise it (vault).
- **What it takes:** a native module, so a store build. Options seen: `@kingstinct/react-native-healthkit` or `react-native-health` (iOS) + `react-native-health-connect` (Android, minSdk 26, Expo config plugin) ([ecosyste.ms listing](https://awesome.ecosyste.ms/projects/github.com%2Fmatinzd%2Freact-native-health-connect)). Check each package's last release before choosing.
- **Rules that apply:** Apple 5.1.3: health data can't be used for advertising/data mining, must not write false data into HealthKit, and **must not be stored in iCloud** ([Apple guidelines](https://developer.apple.com/app-store/review/guidelines/)). Google Play: a Health apps declaration form, a privacy policy matching what Health Connect shows, and **a justification per data type**; ask only for what core features use ([Android docs](https://developer.android.com/health-and-fitness/health-connect/declare-access), [Play policy](https://support.google.com/googleplay/android-developer/answer/16555673)).
- **Recommendation:** read weight, sleep, steps, resting heart rate; write water, nutrition (energy + protein) and strength workouts. Start with read-weight only if time is short: it feeds R2 below.

### 2. Adaptive calorie targets: missing
- **Who has it:** MacroFactor's core feature. It estimates real daily burn ("expenditure") from logged intake and the *trend* of body weight, using energy balance: calories in − calories out = change in stored energy ([MacroFactor help](https://help.macrofactorapp.com/dashboard/expenditure)). Targets then update weekly. Its known weakness is partial logging, which makes burn look lower.
- **DOSR-AI today:** nutrition targets come from a fixed formula at setup (`lib/demographics.ts`, nutrition onboarding); nothing learns from the user's real weight change.
- **Why it fits:** DOSR-AI already logs both inputs. For GLP-1 and recomp users, "your real burn is about 2,350, so your target moves to 1,950" is exactly the "smart layer" the Pro split wants. Plain math, no AI, so it's explainable and safe to show.
- **Build note:** smooth weight with an exponentially weighted average, require ~14 days with at least 10 fully logged days, cap weekly target changes (e.g. ±100 kcal), and **skip days the user marks as partial**. Show the working ("Based on 18 days of logs and a 0.4 kg/week trend"). Effort M, OTA.

### 3. Rest timer and workout Live Activity: missing
- **Who has it:** Hevy shows a rest timer that starts when a set is ticked, adjustable in 15 s steps, on a Live Activity on the lock screen, with last time's numbers, **on the free tier** ([Hevy help](https://help.hevyapp.com/hc/en-us/articles/35649846517399), [Hevy](https://www.hevyapp.com/features/live-activity/)). Strong has a rest timer too.
- **DOSR-AI today:** no rest timer (no match for `rest timer` anywhere).
- **Recommendation:** an in-app rest timer that starts when a set is saved, with a local notification when it ends (OTA). The lock-screen Live Activity is a later store-build item, alongside the dose Live Activity in area 4.

### 4. A doctor-ready report: partial (CSV only)
- **Who has it:** Pep AI advertises PDF reports (vault UI-Audit); diabetes and medication apps (mySugr, Medisafe) are known for clinician reports.
- **DOSR-AI today:** CSV export (Pro), share card image, no one-page summary a clinician would read.
- **Why it fits:** the vault's compound-mode research leans on "bring this to your doctor" (hematocrit, BP, lipids). A one-page PDF of the last 90 days (compounds and dates, BP readings, lab markers with ranges, weight trend) turns that advice into an action. Wording must stay "your logs," never interpretation.
- **Build note:** `expo-print` renders HTML to PDF but is a native module (store build). An OTA stopgap: render the summary as an image with the existing `react-native-view-shot` and share it.

### 5. Training plans and auto-progression: partial
- **Who has it:** Fitbod generates workouts; Hevy and Strong show previous values; Ladder and Future sell coach-led plans. DOSR-AI already pre-fills last time and nudges "Go ↑". The lift planner (Queue 10-20) and Journeys (11-03) are the plan layer.
- **Recommendation:** no new research-backed reason to jump the queue. Keep the planner simple: a split template + "Go ↑" rules (e.g. add weight when all sets hit the top of the rep range). Don't build an AI workout generator.

### 6. Readiness / recovery score: missing, and **don't build one**
- WHOOP and Oura scores rest on their own sensors and years of validation. A phone-only score from self-reported sleep would be a made-up number, and Apple 1.4.1 says health-measurement accuracy claims must disclose data and methodology or be rejected ([Apple guidelines](https://developer.apple.com/app-store/review/guidelines/)). Once Apple Health sync exists, show **raw** sleep and resting heart rate as a line next to dose and training markers instead. No score.

## Recommendations, ranked

| # | Move | Why | Effort | Ships as | Confidence |
|---|---|---|---|---|---|
| F1 | **Apple Health + Health Connect** (read weight/sleep/steps/RHR; write water, nutrition, workouts) | Biggest single gap; competitors advertise it; removes double logging (vault evidence). | L | **Store build** | High |
| F2 | **Adaptive calorie target** from logged intake + weight trend | MacroFactor's core, uses data DOSR-AI already has; explainable Pro feature. | M | OTA | Medium–High |
| F3 | **Rest timer** with end-of-rest notification | Expected by every lifter coming from Hevy/Strong; free there. | S | OTA | High |
| F4 | **One-page "for my doctor" report** (image now, PDF in next build) | Makes the harm-reduction "talk to a doctor" advice actionable; differentiator vs peptide trackers. | M | OTA (image) / store build (PDF) | Medium |
| F5 | **Lift planner, kept rule-based** (already queued) | Plan layer exists in the Queue; no AI generator. | M | OTA | Medium |
| F6 | **Show raw sleep/RHR next to dose markers** after F1 | Gives the "what changed" view without inventing a score. | S (after F1) | OTA | Medium |

## Cut

- *Recovery/readiness score*: needs sensors and validation; review risk under 1.4.1.
- *Wearable integrations beyond Apple Health / Health Connect (Garmin, WHOOP APIs)*: Apple Health already aggregates them on iOS; too much for a two-person team.
- *Restaurant database / crowd-sourced foods*: the vault's evidence says crowdsourced entries erode trust; USDA + barcode + label + photo already covers it.
- *Bloodwork interpretation (like dedicated lab apps)*: locked out (OCR only, Level-2 education).
- *Apple Watch app*: separate native target; Hevy-level effort for a small share of users.
- *Meal-kit / grocery delivery tie-ins*: no evidence of user demand found; a sourcing-adjacent feature is risky for this audience.
- *"Recipe explode"/ingredient splitting*: nice MacroFactor touch, small impact.
