---
name: mobile-ui-elevate
description: Implement the fix side of a mobile UI audit — take audit findings (or a picked design direction + mockup) and surgically elevate a built React Native / Expo / iOS app to consumer-grade, verifying every change on-device with before/after screenshots in an iterate-until-the-app-proves-it loop. Drives the simulator, reaches data- and interaction-dependent states (DB seeding + Maestro taps), gates each change (typecheck + design-token lint + verifiers), and commits per logical chunk. Use after mobile-ui-audit has produced a punch list, or when a design direction is locked and you need to make the screens match it. NOT for finding problems (that's mobile-ui-audit) and NOT for generating new mockups (imagegen-frontend-mobile).
---

# Mobile UI Elevate (React Native / Expo / iOS, on-device)

The **implement** half of the audit→fix→verify loop. `mobile-ui-audit` finds and reports; this
skill fixes and proves. Input is a known punch list (audit findings) or a locked design direction
+ mockup; output is committed, on-device-verified screens that match the bar — not a diff you
*believe* looks right.

## When to use / not use
- **USE:** "implement the audit findings", "make the screens match this mockup", "elevate this
  RN/Expo app to look consumer-grade", the IMPLEMENT phase after an audit or a design-direction pick.
- **NOT:** finding problems → `mobile-ui-audit`. New mockups / art direction → `imagegen-frontend-mobile`.
  New screens from scratch → `mobile-app-ui-design`. Performance jank (FPS/TTI) → `react-native-best-practices`.

## The shared standard (reference/)
This skill uses the **same corpus** as `mobile-ui-audit` — one source of truth. When all three
skills are installed under `~/.claude/skills/`, read it at
`~/.claude/skills/mobile-ui-audit/reference/`: `MOBILE-UI-RUBRIC.md` (the 3-layer check-ID
spine) + `01..12-*.md` (the 12-axis best-practices corpus: thresholds + RN impl + anti-patterns).
Cite the check ID you're fixing (e.g. "D6 dead-space", "S1 overflow") in commits and notes. When a
fix needs depth, pull the relevant axis (type → 01, states → 04, motion → 06, slop → 10, RN → 12).

## The loop (iterate-until-the-app-proves-it — the default for UI work)
For each finding / screen: **fix → reload → screenshot → judge with your OWN vision → re-fix.**
Never mark a change done from the diff alone — confirm the rendered pixels.

0. **Exactly ONE simulator booted at a time.** Use the routine QA sim (smallest device) for the
   pass; for a Dynamic-Island spot-check, shut that device down FIRST, then boot an iPhone Pro.
1. **Reload correctly for the change type.**
   - **JS / design-token change** → terminate + relaunch the app to pull the fresh Metro bundle
     (`xcrun simctl terminate <udid> <bundleId>` then `launch`). HMR sometimes misses StyleSheet/
     token changes — terminate+relaunch is the reliable path. Metro stays on :8081.
   - **Native / dependency change** (new native module, plugin) → `npx expo run:ios --device <udid>`
     and **log to a FILE, never `| tail`** (piping swallows output → silent death).
   - Many icon/font libs (e.g. `@expo/vector-icons`) ship fonts that load at runtime over Metro —
     **no native rebuild needed**; a terminate+relaunch picks them up. Verify before assuming a rebuild.
2. **Reach the state you're fixing — don't just screenshot the happy path.**
   - **Route:** `xcrun simctl openurl <udid> <scheme>://<route>`.
   - **Interaction states** (revealed answer, selected option, expanded row): deep-link can't reach
     them — drive a tap with **Maestro** (`maestro test flow.yaml` with `tapOn: { id: testID }`).
     testIDs already in the app are the handles; coordinate-tap is a fallback smell.
   - **Data-dependent states** (weak list, placement/returning-user home, streak, empty/error):
     **seed the on-device SQLite DB** directly (`sqlite3 <app-data>/Documents/SQLite/<db>`), then
     relaunch. Find the DB via `xcrun simctl get_app_container <udid> <bundleId> data`. Seed real
     rows (realistic words/counts/dates) so you're judging the real layout, not "John Doe".
3. **Capture + verify the file.** `xcrun simctl io <udid> screenshot <abs-path>`, then confirm the
   PNG actually wrote (a udid/`booted` mismatch can report success without writing). Read it.
4. **Judge against the mockup AND the rubric with your own vision.** You have vision — match the
   art direction (palette, type, spacing, the signature moment) and check the rubric IDs you're
   targeting. The gap between the screen and the mockup/bar is the next fix.

## Surgical discipline (this is a visual/layout pass, not a refactor)
- **Design tokens, not literals.** Change values in the project's `design/tokens.ts` (colors, type,
  spacing, radii, durations); component files reference tokens. A heading-scale or accent change is
  a token-value swap, not an edit to every screen. Add new tokens (e.g. a display `heading.xl`,
  `serifItalic`) rather than hardcoding. (Many RN projects enforce this with a no-literals lint —
  respect it; see Gate.)
- **Don't change behavior/logic.** Preserve disabled-state logic, FSRS/review flow, navigation.
  Restyle the control; keep what it does.
- **Match the mockup; compose what the mockup got wrong.** If a generated mockup's home reads
  "goofy," take its palette/feel and compose the screen yourself — don't copy a bad layout.

## High-leverage fix patterns (battle-tested on a shipping Expo/RN app)
- **Kill the floating-card void [D6/D7/S1].** A `flex:1` card inside a `flex:1` content area
  balloons to a tall empty surface box = the #1 "looks broken" tell. Fix: let the card/content
  size to itself and **center it** (`flexGrow:1` + `justifyContent:center` on a ScrollView content
  container) so short content reads as intentional whitespace and long content scrolls. For an
  editorial direction, drop the surface card-box entirely — content flows on-paper with hairline
  dividers, focal word anchored, primary action pinned at the bottom.
- **Affordance via icon-cards [D8].** Beige-on-cream buttons read as disabled. Replace flat text
  buttons with icon + label cards; the recommended action gets the filled accent; keep
  disabled-until-ready as opacity, not a color that looks broken.
- **Pinned action + scroll body [S1/S2].** Header/progress on top, scrollable content in the
  middle, primary action pinned above the home indicator (`paddingBottom: max(insets.bottom, lg)`).
  Survives content expansion on the smallest device.
- **Tighten the display scale [D1].** Oversized 30pt+/800 titles eat 20–25% of the viewport.
  A ~26pt screen title + a reserved larger display size for the one focal moment per screen.
- **Real content states.** Build the returning-user / data-rich state, not just the empty one —
  seed the DB to see it. Tabular figures for counts/streaks.

## Gate EVERY change (before each commit)
- `npm run typecheck` (or the project's tsc) — clean.
- The project's **design-token / no-literals lint** — zero hardcoded hex/px/fontSize/etc. outside
  `design/tokens.ts`. (Grep the component dirs if there's no script.)
- The relevant **verifier scripts** for screens you touched (`npm run verify:*`).
- Commit per logical chunk (one screen / one finding cluster), citing the rubric check ID.
  Do not push unless asked — many projects push to main manually.

## Verify-before-believe (non-negotiable, shared with the audit skill)
- **Confirm on the device, not from the diff.** "I changed X so it must look right" is the exact
  anti-pattern this loop exists to kill.
- **Don't trust a stale rule over the installed version.** (e.g. FlashList v2 dropped
  `estimatedItemSize` — don't re-add it; a control that looks disabled may be in a legit disabled
  state — capture its active state first.)
- A green typecheck/verifier proves logic, **not pixels.** The screenshot is the proof.

## Skill family
- `mobile-ui-audit` — find + report (the on-device audit; owns the shared `reference/` corpus).
- `mobile-ui-elevate` (this skill) — implement + verify (the fix loop).
- `imagegen-frontend-mobile` — generate new screen / direction mockups (art direction).
- `mobile-app-ui-design` — design new screens from scratch (UX patterns).
- `react-native-best-practices` — performance (FPS/TTI/jank), not visual.
The orchestrator `mobile-design-lab` sequences audit → elevate → verify into one workflow.
