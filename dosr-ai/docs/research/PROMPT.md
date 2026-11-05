# Research brief: what makes a top-tier health & fitness app, and what DOSR-AI needs to become one

You are the research lead for **DOSR-AI**, a live iOS/Android app (Expo / React Native, Supabase backend, RevenueCat subscriptions) built by a solo founder (Fernando) and a co-founder (Alex). Your job is to find out, with evidence, what the most successful consumer apps (health and fitness above all) did to earn their success, and turn that into a ranked, specific plan that makes DOSR-AI a premium app users love, pay for, and trust.

You are in a **research-only git branch** (`research/premium-app`, folder `Desktop\dosr-ai-research`). **Do not change app code.** Write only to `docs/research/` in this folder. Do not run `eas`, `supabase`, builds, deploys or anything that touches production.

## 1. Know the app before you research it

Read these first so you never recommend something DOSR-AI already has:
- `dosr-ai/CLAUDE.md` and `dosr-ai/docs/` (how the app is built, what exists)
- The vault: `C:\Users\Fernando\Documents\claude-brain\WIKI\Dosr-AI\`, especially `DOSR-AI.md` (pricing, positioning), `Competitor-Teardown.md`, `User-Problems-Research.md`, `UI-Audit.md`, `Security-Audit-2026-11-03.md`, `Compound-Modes-Research.md`, `AI-Coach.md`, `First-Users-Plan.md`. Build on them; don't redo them.
- Skim the app itself: `dosr-ai/app/` (screens), `dosr-ai/components/`, `dosr-ai/lib/`.

What DOSR-AI is, in one breath: one app for people optimizing their body: compound/peptide tracking (doses, injection-site rotation, vials, reconstitution calculator, bloodwork), lifting (3D lift player, tracked lifts, PRs), nutrition (macros, photo food log, AI meal plans), water, progress, an AI coach, a red-panda mascot, and a Learn section that teaches as you go. Pricing: free core logging; Pro $9.99/month or $79.99/year with a 7-day free trial. Recently shipped: a 3-step trial paywall, milestone celebrations, streaks with freezes, reminder prompts, a steroid/SARM harm-reduction mode.

**The line (never cross it):** no dosing protocols, cycles, stacks or sourcing advice for any compound. Health content is harm reduction and education only. Flag anything an App Store reviewer could read as medical advice.

## 2. What to research

Cover every area below. For each, find what the best apps actually do, the evidence it works, and how it applies to DOSR-AI.

1. **Premium UI and interaction design.** What makes an app feel expensive and trustworthy: typography, motion, haptics, empty states, loading states, information density, dark mode, data visualization. Study apps known for craft: e.g. Oura, WHOOP, Apple Health/Fitness, Gentler Streak, MacroFactor, Strong, Hevy, Things, Linear, Arc, Duolingo, Headspace/Calm. Pull from their own design write-ups, talks and case studies, Apple's Human Interface Guidelines and Apple Design Award winners.
2. **Onboarding and activation.** Time-to-value, what the best apps ask (and don't ask), personalization, the "aha moment", account walls vs try-first, permission priming (notifications, Health access).
3. **Conversion and monetization.** Paywall design and timing, trial length, plan anchoring, pricing pages, win-back and abandonment offers, annual vs monthly framing, which Pro features actually convert. Use RevenueCat's "State of Subscription Apps", Adapty reports, Superwall's published paywall tests, Sub Club podcast episodes, and real company case studies.
4. **Retention and habit.** Streaks, notifications that people don't turn off, weekly recaps, progress feedback, social accountability, re-engagement of lapsed users. Duolingo's published research, Strava, MyFitnessPal, Noom, and academic work on habit formation (BJ Fogg, Wendy Wood) where it applies.
5. **Health and fitness features users love and pay for.** What top apps have that DOSR-AI lacks: wearable and Apple Health / Health Connect sync, adaptive targets (MacroFactor), training plans and auto-progression (Fitbod, Ladder, Future), recovery/readiness scores (WHOOP, Oura), photo and barcode food logging (Cal AI, MyFitnessPal), bloodwork interpretation apps, peptide/TRT trackers. List features as "has / partial / missing" against DOSR-AI.
6. **AI features that earn trust.** How leading apps present AI coaching and insights (grounding in the user's data, citing sources, guardrails), what users complain about, and what regulators and app stores expect.
7. **Security and privacy at a premium level.** What users and app stores expect from a health app: data minimization, encryption, account deletion, privacy labels, HIPAA/GDPR/CCPA relevance for a consumer app, Supabase row-level security best practices, protecting AI endpoints from abuse and prompt injection, secure handling of subscription entitlements. Read the existing security audit first and only add what's new.
8. **Performance and reliability.** Startup time, smoothness (60/120 fps), offline-first behavior, crash-free rates the top apps hit, React Native / Expo specific best practices (Hermes, list virtualization, image handling, bundle size, OTA update strategy).
9. **Data and analytics.** What to measure (activation, D1/D7/D30 retention, trial-to-paid, paywall view-to-start, churn reasons), privacy-respecting analytics tools that fit Expo, and how top apps run experiments with small user counts.
10. **App Store presence.** App Store Optimization, screenshots, ratings prompts (when to ask), featuring by Apple, review-guideline traps for health and supplement apps.

## 3. Standards for evidence

Fernando wants numbers and track records, not trends. So:
- **Primary sources first:** company engineering/design blogs, published experiment results, platform reports with sample sizes, peer-reviewed studies, Apple/Google documentation. Then reputable press. Treat individual creators' claims as single data points and label them that way.
- **Every claim gets a source link and a date.** Prefer 2024–2026 sources; say when something is older.
- **Give numbers with their context** (sample size, who measured it, what exactly was measured, e.g. "purchase attempts" vs "purchases").
- **Say how confident you are** (High / Medium / Low) for each recommendation, and why.
- If sources disagree, show both and say which you trust more.
- No fluff, no generic advice ("make it user-friendly"). Every recommendation must be specific enough to build.

## 4. Deliverables (write these files in `docs/research/`)

1. `00-SUMMARY.md` — one page: the 10–15 highest-impact moves for DOSR-AI, ranked, each with the one-line why, the evidence, effort (S/M/L) and whether it ships as an over-the-air update or needs a new store build (native code, new permissions, new entitlements = store build).
2. One file per area above: `01-premium-design.md`, `02-onboarding.md`, `03-conversion.md`, `04-retention.md`, `05-features.md`, `06-ai-trust.md`, `07-security-privacy.md`, `08-performance.md`, `09-analytics.md`, `10-app-store.md`. Each with: what the best apps do (with examples and sources), the evidence, how DOSR-AI compares today (cite the file or screen you checked), and concrete recommendations ranked by impact.
3. `11-feature-gap-matrix.md` — a table: rows are features found in top health/fitness apps, columns are DOSR-AI (has / partial / missing) and 4–6 leading competitors, plus "worth building?" and why.
4. `12-sources.md` — every source used, grouped by area, with links and dates.

Plain English throughout: short sentences, no jargon without a quick explanation in brackets the first time. Fernando is learning; teach as you go.

## 5. Filter hard: quality over volume

Fernando runs this while he works, so **take as long as you need**. A long, careful search is the point. What he cares about is the best information, filtered. Before anything goes into a file, it must pass all of these:
- **Is it true?** Traced to a primary or reputable source, not a repost of a repost. If you can't verify a number, say so or leave it out.
- **Does it apply to DOSR-AI?** A consumer health/fitness app with a solo founder, a small user base, Expo/React Native, iOS + Android. Drop advice that only works at Google scale or needs a 20-person team, unless it has a small-team version.
- **Is it new?** Not already in the app or the vault research. Check before you write it.
- **Is it specific?** Something that can be built or decided on. Cut anything vague.
- **Is it worth it?** Weigh impact against effort and say so.

Keep a short "Cut" list at the end of each file: notable claims or ideas you found and rejected, with one line on why (unverified, doesn't apply, already built, too vague). It shows the filtering happened.

## 6. How to work

- Work through the areas in order and save each file as you finish it, so nothing is lost if the session ends.
- **Be very sparing with sub-agents.** Do the research yourself, one area at a time. Use a sub-agent only when it clearly helps (for example, one focused deep-dive), never more than one at a time, and never a fan-out of many agents. Heavy parallel runs lock Fernando's account out; a long sequential search is fine.
- Use web search and fetch for sources; read the codebase to check what DOSR-AI already does before calling anything "missing".
- When done, commit the files on this branch (`git add docs/research && git commit -m "Research: premium app playbook"`). Do not push to or merge into any other branch, and do not touch `integration`.
- End with a short message listing the top 5 moves and where each file is.
