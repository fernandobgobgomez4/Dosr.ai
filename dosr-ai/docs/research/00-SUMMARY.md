# 00 · Summary: the moves that make DOSR-AI premium

*Research run 2026-11-05 on `research/premium-app`. Built on the vault research (Competitor-Teardown, User-Problems, UI-Audit, Security-Audit, Compound-Modes, AI-Coach, First-Users-Plan), and checked against the code so nothing already built is re-suggested. A lot of the October research has **already shipped** (forgiving streaks, coach sources, privacy promise, week recap, 3-step trial paywall, reminder actions, vial tracker, compound modes). What's left is mostly **trust, plumbing and the first session**, not more features.*

**OTA** = ships as an over-the-air update. **Store** = needs a new native build. **Ops** = a setting or process, no release. Effort: S ≈ a day or less, M ≈ a few days, L ≈ a week+.

## The ranked list

| # | Move | One-line why | Evidence (strength) | Effort | Ships as |
|---|---|---|---|---|---|
| 1 | **Decide on the library's "Typical Dosing" text** and **fix the coach's offline fallback** (10 AS1, 06 A1) | 133 compounds show dose ranges and cycle lengths, including for anabolic steroids; the offline coach gives timing/stacking advice. Both cross the brief's own line and Apple 1.4.3 / 1.4.2. **The vault records the dosing field as Fernando's settled call, so this is his decision.** Recommendation: hide it. | Apple guideline text (High) | S | OTA |
| 2 | **End onboarding with the first log** (02 O1, 03 C1) | The trial paywall opens on the first dose, but onboarding saves the stack *without* a dose. **82% of Health & Fitness trials start on install day.** | RevenueCat 2026 + Adapty 2026, two datasets (High) | S | OTA |
| 3 | **Back up the database** (07 S1) | Supabase Free has **no automatic backups**, per Supabase's own docs. One bad migration loses everyone's logs. | Supabase docs (High) | S | Ops |
| 4 | **Add product events + 5 weekly SQL queries** (09 D1–D2) | There's no way today to see where new users drop off. Every other move needs this to be judged. Own Supabase table: no third-party SDK, safe under the FTC health-data rule. | FTC HBNR 2024 (High) | M | OTA |
| 5 | **Cut the 1.8 s splash on every launch** (08 P1) | A fixed timer (`components/Splash.tsx:25`) adds ~2 s to every open of a daily-logging app; Apple says launch screens aren't for branding. | Apple HIG (High) | S | OTA |
| 6 | **The native build ("1.0.6 batch")**: Apple Health + Health Connect, Sign in with Apple/Google, review prompt, Face ID lock, log-from-lock-screen (05 F1, 02 O2, 10 AS2, 07 S4, 04 R4) | One store build closes the platform gaps every competitor has. Apple Health is the biggest single gap; sign-in removes the typing-and-confirm-email wall (30 of 37 early accounts never confirmed their email); 4 ratings today and no prompt. | Mixed: competitor parity (High), sign-in lift data is vendor-made (Low–Medium) | L | **Store** |
| 7 | **Coach guardrail tests + an output check** (06 A2–A3) | Rules live only in a prompt; nothing catches a model swap that loosens them. A 40-question red-team script plus a server-side scan for dose amounts. | Oxford RCT in *Nature Medicine* 2026: real chats fail where tests pass (High) | M | Repo script + Edge deploy |
| 8 | **Adaptive calorie target** (05 F2) | MacroFactor's core: learn real burn from logged food + weight trend. DOSR-AI already has both inputs; plain math, explainable, a real Pro "smart layer." | MacroFactor's published method (Medium–High) | M | OTA |
| 9 | **Habit layer for weeks 2–9** (04 R1–R3): "Right after I…" anchor on reminders, a weekly card after the First Week guide, a "welcome back" fresh-start screen | Habits take ~66 days; DOSR-AI's guided help stops at day 7. If-then plans have a medium-large effect. | Lally 2010, Gollwitzer & Sheeran 2006 (d = 0.65), Dai et al. 2014 (Medium–High) | S–M | OTA |
| 10 | **Privacy compliance basics** (07 S2–S3): scrub Sentry breadcrumbs; a separate Consumer Health Data Privacy Policy linked from dosrai.com | Washington's My Health My Data Act applies at any company size and allows private lawsuits; crash logs can leak health data. | WA AG, FTC rule (High that it applies) | S | OTA + website |
| 11 | **Rest timer** (05 F3) | Every lifter coming from Hevy/Strong expects it; Hevy gives it free. | Competitor parity (High) | S | OTA |
| 12 | **After a "no": trial-cancel card + one-question exit survey** (03 C3, 09 D3) | Apple's own data: the *message* at cancel time saves more people than discounts do. Stores never say why people cancel. | RevenueCat, 309 apps, Oct 2026 (Medium) | S–M | OTA |
| 13 | **Staged OTAs** (`--rollout-percentage 10`, then finish) (08 P2) | A bad OTA currently hits everyone at once. Changes the shipping procedure, so it's Fernando's call. | Expo docs (High) | S | Process |
| 14 | **Turn on RevenueCat refund-request handling** (03 C2) | Free; H&F has the second-highest refund rate (4.71%). | RevenueCat 2025 (Medium) | S | Ops |
| 15 | **Large-text pass** on Home, Log Dose, Calculator, Paywall (01 R1) | ~1 in 5 iPhone users enlarge text; a broken paywall at large sizes costs money. | Low-quality number, High that it matters | S | OTA |

## What the evidence says *not* to do now

- **No A/B tests yet.** Detecting a 35% → 45% trial-to-paid change needs ~375 trials per variant; DOSR-AI has 0 subscribers. Change one thing at a time and compare 4-week blocks (03).
- **No readiness/recovery score** (05): needs sensors and validation; Apple 1.4.1 risk.
- **No ad or attribution SDKs, no session replay** (07, 09): FTC health-data rule.
- **No price change yet** (03 C6): annual $79.99 is ~2× the market yearly median, but there's no paywall traffic to learn from. Input for the founder price review only.

## If you only do five things

1. Decide on the "Typical Dosing" text and fix the offline coach (#1).
2. First log inside onboarding (#2).
3. Database backups (#3).
4. Product events (#4).
5. Cut the launch splash (#5).

Then plan the native build (#6) as one batch.

## Files

`01-premium-design` · `02-onboarding` · `03-conversion` · `04-retention` · `05-features` · `06-ai-trust` · `07-security-privacy` · `08-performance` · `09-analytics` · `10-app-store` · `11-feature-gap-matrix` · `12-sources`. Each has a ranked table with confidence levels and a **Cut** list of rejected ideas.

**Disagreement surfaced (per CLAUDE.md):** the vault's `DOSR-AI.md` calls the compound-library dosing field "decided, closed"; this brief says no dosing protocols for any compound. Not resolved here.
