---
name: mobile-ui-audit
description: Audit a built React Native / Expo / iOS app's UI/UX on-device — drive the running app in the simulator, screenshot each screen, and judge the actual rendered pixels against a sourced rubric across functional, structural, and design-system layers (visual hierarchy, spacing, type scale, button affordance, the empty/loading/error/success state matrix, safe-area collisions, and AI-slop tells). Produces severity-rated findings with screenshot evidence and a redesign-vs-systemic-fixes verdict. Use when asked to audit, review, critique, "does this look good", or visual-QA a BUILT mobile app (Expo/React Native/iOS). NOT for web apps (use design-review) and NOT for generating new screens (use imagegen-frontend-mobile or mobile-app-ui-design).
---

# Mobile UI Audit (React Native / Expo / iOS, on-device)

Audits a *running* RN/Expo app by driving the simulator and judging real pixels — the gap that
automated tests and code-reads cannot see ("passes typecheck + all verifiers but looks off /
broken in real use"). The on-device audit→fix loop shape is inspired by community iOS design
skills (see CREDITS.md); the RN/Expo tooling, the 3-layer rubric, and the 12-axis corpus are the
substance here.

## When to use / not use
- **USE:** "audit/review/critique the design of my RN/Expo app", "does this screen look good",
  visual QA on a built mobile app, "level it to consumer-grade".
- **NOT:** web apps → `design-review`. Generating new screens / mockup directions →
  `imagegen-frontend-mobile` (images) or `mobile-app-ui-design`. RN *performance* jank (FPS/TTI)
  → `react-native-best-practices`.

## The loop (the proven on-device method)
0. **Exactly ONE simulator booted at a time.** Use the routine QA sim (smallest device) for the
   pass; for a Dynamic Island spot-check, shut that device down FIRST, then boot an iPhone Pro.
1. **Get the app running.** Dev build already installed → start Metro (`npx expo start`) then
   launch the app (it pulls the JS bundle). Need a fresh native build → `npx expo run:ios
   --device <udid>` and **log to a FILE — never `| tail`** (it swallows output → silent death).
   Note: a JS/token-only change reloads via Metro (terminate + relaunch the app if HMR doesn't
   apply StyleSheet changes); only native/dep changes need a rebuild.
2. **Walk every reachable screen.** Deep-link each route:
   `xcrun simctl openurl booted <scheme>://<route>`. Cover the real routes, not just home.
3. **Capture.** `xcrun simctl io booted screenshot <abs-path>` — write to a real path and
   **verify the file actually exists**; a piped/`booted`-vs-udid mismatch can report success
   without writing.
4. **Judge the pixels with your OWN vision.** Read each PNG and assess it. You have vision — do
   not outsource capture/judgment to another agent. Judge each screen against the rubric checks
   for its layer.
5. **Two devices for layout.** SE-class (smallest → overflow, ScrollView bugs) + an iPhone Pro
   (Dynamic Island / safe-area collisions).

## The standard (reference/)
- **`reference/MOBILE-UI-RUBRIC.md` — the spine.** 3 layers with check IDs: ① FUNCTIONAL
  (F1–F6, does the loop work on-device), ② STRUCTURAL (S1–S7, layout integrity + the
  empty/loading/error/success **state matrix**), ③ DESIGN-SYSTEM (D1–D19, "looks off" + native
  feel + anti-slop). Walk each screen against the checks for its layer; **cite the check ID** in
  every finding. Severity + the mobile≠web caveats live here too.
- **`reference/01..12-*.md` — the 12-axis best-practices corpus** (concrete thresholds + RN
  implementation + anti-patterns). Pull the relevant axis when a finding needs depth: type → 01,
  theming → 02, nav/IA → 03, states → 04, onboarding → 05, motion → 06, gestures/haptics → 07,
  microcopy → 08, data/progress → 09, **the slop catalog + severity rubric → 10**, image→UI → 11,
  RN idioms → 12.
- **Calibrate "looks off" against real consumer apps** (rubric D19: Cal AI / Linear / Things /
  Duolingo tier), not abstractions. The gap between the screen and that bar IS the finding.

## Verify findings BEFORE reporting (non-negotiable)
A static read or a stale rule produces false positives. Confirm each finding against the running
app and current library versions before it enters the report. Worked traps from real runs:
- **FlashList v2 dropped `estimatedItemSize`** (v2 auto-measures). Do NOT flag it as missing —
  that's a v1-era false positive (rubric check F6 carries the same version note). Trust the
  installed version, not a stale rule.
- **A control that looks disabled may be in a legit disabled STATE.** Capture its active state
  before calling the color a bug (e.g. rating buttons grey *pre-reveal* = correct; ink-solid
  *after* reveal). Screenshot the state that the critique assumes, not just the first paint.
- **Don't invent findings to fill a report.** If a screen is good, say so. Manufacturing issues
  is worse than missing one.

## Output
A findings doc. Open with a **VERDICT**: ground-up redesign, or sound bones + systemic fixes? Name
the single highest-leverage systemic issue. Then findings, **systemic-issues-first** (one fix that
hits many screens beats ten one-offs), each with: check ID + screen + device + severity
(**P0** functional break · **P1** structural · **P2** design-system) + screenshot evidence + the
fix direction. Save screenshots alongside the doc.

## Hand-off
- Aesthetic direction unclear / "make it premium" → generate 3 directions with
  `imagegen-frontend-mobile`, pick one, then implement.
- Ready to fix → the elevate step: implement against the corpus + chosen direction, screenshot
  **before/after**, and **re-audit on the sim before marking resolved**
  (iterate-until-the-app-proves-it; Layer ①/② fixes especially).
