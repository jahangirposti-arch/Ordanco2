## Mobile Onboarding & Core Flows: Decision-Ready Playbook for a Paid iOS Learning App

### Bottom line

Run a hard paywall with a long free trial (14–30 days) inside onboarding, triggered right after your first "aha moment" — not at a fixed step count. Delay ATT until after onboarding completes. Build a daily streak mechanic in Week 1, and let streak-loss be the recurring paywall trigger after Day 0. Treat the paywall as a recurring surface, not a one-time gate.

---

### 1. Onboarding structure: get to value in under 60 seconds

The goal of the first-run experience is not to explain the app — it is to deliver a moment of value fast enough that the paywall lands on a motivated user.

**Structure that works** (nine-step pattern documented across top subscription apps):

1. Outcome-focused headline ("Learn X in 10 minutes a day")
2. Trust signal (user count, press, credentials)
3. Goal selection (beginner / intermediate / advanced)
4. 2–3 profile questions to enable personalization
5. Micro-progress bar visible throughout
6. Personalized plan preview ("Based on your goal, here's your path")
7. First content sample — one real lesson, not a demo
8. Value recap connecting features to stated outcome
9. Paywall

Limit total screens to 3–5 before the first content sample. Personalized segmented onboarding increased installs by 26% in a Hotjar case study cited by Appcues ([source](https://www.appcues.com/blog/mobile-onboarding-best-practices)), though this is a single-source finding — treat as directional.

The first content sample is not optional. 89.4% of trial starts happen on Day 0 ([Adapty 2026](https://adapty.io/blog/high-performing-paywall-2026/)), and 55% of all trial cancellations also happen on Day 0 ([RevenueCat 2026](https://www.revenuecat.com/blog/growth/subscription-app-trends-benchmarks-2026/)). The user who cancels does so before they have experienced the product. You must close that gap before the paywall hits.

---

### 2. Paywall placement: during onboarding, after the aha moment

The single highest-leverage decision in your funnel.

**Where to put it:** Immediately after the first meaningful product action — not at a fixed screen count. PhotoRoom places its paywall right after background removal (the aha moment), not after a predetermined step number. ([RevenueCat](https://www.revenuecat.com/blog/growth/paywall-placement/)) For a learning app, that means after the user completes their first real lesson or gets their first score.

**Why onboarding, not later:** Onboarding paywalls with trials convert at 1.35% install-to-paid vs. 0.89% for in-app placements — a 52% lift from placement timing alone ([RevenueCat](https://www.revenuecat.com/blog/growth/guide-to-mobile-paywalls-subscription-apps/)). Greg App moved its paywall into onboarding and went from 3% to 15% trial sign-up conversion. Rootd achieved a 5x revenue increase with the same move. ([RevenueCat paywall placement](https://www.revenuecat.com/blog/growth/paywall-placement/))

**Noom as the learning-app reference:** Noom's onboarding spans up to 113 screens over 10–15 minutes before the paywall. The paywall reads "Your personalized health plan is ready" and references the user's specific goal — not a generic upgrade prompt. A time-limited urgency element (bonus course available "within 15 minutes") adds scarcity without discounting the price. ([RevenueCat](https://www.revenuecat.com/blog/growth/web-to-app-onboarding-funnel/)) This is the commitment-building model: the user has invested effort, received a personalized output, and the paywall is the delivery vehicle, not an interruption.

**Hard vs. soft paywall:** Hard paywalls (no close button) generate median 1-year LTV of $41.90 vs. $20.00 for soft paywalls, with trial-to-paid of 10.7% vs. 2.1% ([Adapty 2026](https://adapty.io/blog/high-performing-paywall-2026/)). For a paid learning app where quality signals matter, lean toward hard — but test. If top-of-funnel volume is critical early on, use a soft paywall with a post-dismiss welcome offer (see below).

**Multi-trigger, not single placement:** Show the paywall on every app open AND before any locked feature, both during and after onboarding. Single-placement strategies underperform ([Jake Mor / Superwall via RevenueCat](https://www.revenuecat.com/blog/growth/paywall-placement/)).

**Post-dismiss welcome offer:** Immediately after a user closes the paywall, show a time-gated discount ("80% off yearly, $1.66/mo — 3-day offer"). This is a documented high-converting pattern for users who are price-sensitive rather than value-skeptical. ([Adapty 2026](https://adapty.io/blog/high-performing-paywall-2026/)) Single-source finding — worth testing rather than assuming.

---

### 3. Trial structure and pricing UI

**Trial length:** Use 14–30 days. Trials of 17–32 days convert at 42.5% median trial-to-paid vs. 25.5% for trials under 4 days — a 70% relative lift — even after accounting for churn math ([RevenueCat 2026](https://www.revenuecat.com/blog/growth/subscription-app-trends-benchmarks-2026/)). Despite this, 46.5% of apps still use short trials. This is the most actionable benchmark gap available.

**Pricing UI:**
- 2–3 plan options, not 6–7
- Default to annual with savings percentage shown prominently
- Frame as "7 days free, then $X/year" not "$X/month billed annually"
- "Most Popular" label on annual, monthly buried behind "View all plans"
- Mojo saw 60% ARPU growth in five months using this structure ([RevenueCat](https://www.revenuecat.com/blog/growth/guide-to-mobile-paywalls-subscription-apps/))

**Plan structure for learning:** Health and Fitness (closest comparable to learning) is where annual plans dominate at 60.6% of revenue. Weekly plans with a 3-day free trial produce the highest 12-month LTV at $49.27 for most other categories ([Adapty State of In-App Subscriptions 2026](https://adapty.io/state-of-in-app-subscriptions/)). For a learning app, lead with annual, offer weekly as a lower-commitment entry.

**Education-specific benchmark:** Education apps discount most frequently (14.3% of purchases use a discount), per Adapty. This suggests price sensitivity in the category — deploy discounts strategically (post-dismiss offers, lapsed-user campaigns) rather than as the default.

**Industry floor to beat:** Global average install-to-trial is 10.92%; trial-to-paid is 25.6%. Health and Fitness leads trial-to-paid at 35.0% ([Adapty 2026](https://adapty.io/state-of-in-app-subscriptions/)). Set your targets accordingly.

---

### 4. ATT permission sequencing

**The core rule:** Never fire the ATT system prompt before the user has experienced value. Immediate post-install ATT prompts "almost guarantee" low consent ([Purchasely](https://www.purchasely.com/blog/att-opt-in-rates-in-2025-and-how-to-increase-them)). Correct sequencing: complete onboarding → show paywall → after signup/account creation → then ATT.

**Baseline rates without pre-prompt:** Global average was 13.85% opt-in in Q2 2024, down 12.5% from Q1 ([Purchasely / Singular data](https://www.purchasely.com/blog/att-opt-in-rates-in-2025-and-how-to-increase-them)).

**What a pre-prompt does:** Apps using a custom branded screen before Apple's mandatory ATT dialog achieve ~65% opt-in vs. 25–35% baseline — a 30–40 percentage point lift per Adjust's benchmarks ([Adjust](https://www.adjust.com/blog/opt-in-design-for-apple-app-tracking-transparency-att-ios14/)). Note: Adjust's methodology is not fully transparent here; treat the magnitude as directional, not a hard guarantee. Full-screen pre-ATT layouts outperform modals by up to 35% per Playwire ([source](https://www.playwire.com/blog/mastering-idfa-opt-in-rates-the-complete-apptrackingtransparency-guide-for-ios-apps)) — single source, worth testing.

**Pre-prompt messaging that works:**
- Loss-aversion framing: show what the user misses without personalization
- Explicit value exchange: "This helps us recommend lessons that match your level, not show you irrelevant content"
- Brand-voice consistency so the custom screen feels native before Apple's generic dialog fires ([AppsFlyer](https://www.appsflyer.com/blog/tips-strategy/apps-boost-att-opt-in/))

**Hard constraints:**
- ATT can only be shown once. No retry from Apple if dismissed. ([AppsFlyer](https://www.appsflyer.com/blog/tips-strategy/apps-boost-att-opt-in/))
- You cannot incentivize opt-in (no discounts, no feature unlocks contingent on consent). App Store rejection risk. ([Purchasely](https://www.purchasely.com/blog/att-opt-in-rates-in-2025-and-how-to-increase-them))
- Privacy Manifest compliance is mandatory as of May 2024: declare all data types, justify API usage with reason codes, disclose third-party SDKs. This is a gating requirement for App Store submission, not a suggestion. ([Purchasely](https://www.purchasely.com/blog/att-opt-in-rates-in-2025-and-how-to-increase-them))

---

### 5. Retention mechanics: habits and the 7-day window

**The critical threshold:** Users reaching 7 days of engagement convert to paid subscriptions at materially higher rates than those who do not ([Propel / Duolingo teardown](https://www.trypropel.ai/resources/duolingo-customer-retention-strategy)). The product must be designed to pull every new user through Day 7, not just Day 1. Note: the exact conversion lift number is not disclosed in primary sources — this is a directional finding.

**Streak mechanics:**

Introduce the streak during onboarding, before the user has committed. Duolingo does this — the streak is a frame, not a reward for loyalty already demonstrated.

Define the daily action as one binary task ("complete one lesson"), not a points threshold. Duolingo switched from XP-based to lesson-based triggers and reported a "massive increase" in DAUs. ([Propel](https://www.trypropel.ai/resources/duolingo-customer-retention-strategy)) Simpler > smarter.

Add a streak freeze mechanic. Users with freeze access average 17.19 days past the 7-day mark vs. 11.62 without — 48% longer active streaks. At 14 days, the gap grows to 30.63 vs. 18.87 days. ([Trophy.so Duolingo case study](https://trophy.so/blog/duolingo-gamification-case-study)) The freeze reduces anxiety without eliminating loss aversion.

**Achievements and difficulty calibration:** Completing at least one achievement on Day 1 correlates with 33.42% Day-14 retention vs. 20.36% for non-completers. The hardest achievement tier predicts 74.17% Day-14 retention vs. 32.26% for the easiest tier ([Trophy.so](https://trophy.so/blog/duolingo-gamification-case-study)). Shallow wins do not produce real retention. The first session needs a meaningful challenge, not a trophy for opening the app.

**Streak as a recurring paywall trigger:** Duolingo's subscription upsell fires when a user breaks a streak — converting loss aversion into subscription revenue at the exact moment of highest motivation to pay. This is the secondary paywall surface after onboarding. For a learning app, this is more defensible than a day-N lifecycle prompt.

**Notification strategy:** Push personalized by streak status and loss-aversion framing outperform generic reminders for active streaks. Duolingo sends 1 billion+ notifications annually, personalized by timing, content preference, and streak status. ([Propel](https://www.trypropel.ai/resources/duolingo-customer-retention-strategy)) The quantified lift per notification type is not publicly disclosed — treat as directional.

**Industry retention benchmarks to target:**
- Day-1: 25–30% average; fitness apps (best proxy for learning) outperform
- Day-7: 10–15% average
- Day-30: 5–7% average; fitness hits 8–10% ([enable3.io 2026](https://enable3.io/blog/app-retention-benchmarks-2025))

Activating users within 3 minutes of first launch correlates with nearly 2x higher retention, per UXCam data cited in enable3.io. ([enable3.io](https://enable3.io/blog/app-retention-benchmarks-2025)) Single-source finding; directional.

---

### 6. Experimentation cadence

Apps running 14+ paywall experiments per year earn up to 40x more revenue than non-testing apps ([Adapty 2026](https://adapty.io/blog/high-performing-paywall-2026/)). The highest-ROI test types by LTV uplift: localization (62.3% win rate), trial structure (59.6%), plan duration (58.7%), number of plans (57.1%). Visual/copy-only changes win at 34.6% — structural changes outperform cosmetic ones by a wide margin. Test the skeleton, not the paint.

---

### Gaps in the findings

The research findings are **thin on two things the question asked about:**

1. **Progressive disclosure post-onboarding** — the findings cover first-run disclosure (3–5 screens, under 60 seconds) but do not have concrete patterns for how to stage feature revelation across Days 2–30. The Duolingo league/achievement system is the closest data, but there is no comparable learning-app teardown for progressive feature unlocking post-onboarding.

2. **Cal AI specifics** — the findings reference Cal AI's annual-only trial model ("$0 trial, then $29.99/year") but the sourcing is a single Adapty report mention with no teardown depth. Do not treat the Cal AI playbook as validated without a direct product teardown.