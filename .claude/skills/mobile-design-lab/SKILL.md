---
name: mobile-design-lab
description: End-to-end mobile (React Native / Expo / iOS) design orchestrator. Sequences the mobile-design leaf skills into one workflow — assess a built app or generate new directions, pick one, implement it on-device, then re-audit to close the loop. Routes between two entry paths (elevate an existing built app, or design new screens from scratch) and manages the handoffs, the one-simulator rule, and per-chunk commits. Use for "redesign / level up my RN app", "design this screen and build it", "mobile design lab", or any multi-step mobile UI effort that spans generate → implement → verify. For a single step, call the leaf skill directly (mobile-ui-audit, mobile-ui-elevate, imagegen-frontend-mobile) instead.
---

# Mobile Design Lab (orchestrator)

The conductor for mobile UI work. It does no design itself — it runs the leaf skills in the right
order and manages the handoffs, the same way `design-lab` does for web, but for **built RN/Expo/iOS
apps** driven on a simulator. Productizes the proven loop: **assess → (generate → pick) → elevate →
re-audit**.

## The skill family it sequences
| Skill | Role | Phase |
|-------|------|-------|
| `mobile-ui-audit` | **Find** — drive the sim, screenshot, judge pixels vs. rubric → punch list + verdict | 1 (assess) + 4 (re-audit) |
| `imagegen-frontend-mobile` | **Generate** — premium mockup images of new screens / 3 directions | 1 (when direction unclear) |
| `mobile-ui-elevate` | **Fix** — implement on-device, verify, commit per chunk | 3 |
| `mobile-app-ui-design` | UX patterns for net-new screens (greenfield only) | 1 (Path B) |
Shared corpus for all of them lives in the `mobile-ui-audit` skill: once installed under
`~/.claude/skills/`, it's at `~/.claude/skills/mobile-ui-audit/reference/` (rubric + 12-axis).
Not visual — performance (FPS/TTI/jank) → `react-native-best-practices` (out of this loop's scope).

## Phase 0 — Route + brief (don't skip)
First decide the entry path, then capture the brief.

**Route:** Is there a built, runnable app?
- **Path A — Elevate existing**: app builds + runs on a sim → start by *auditing what's there*. Most common.
- **Path B — Greenfield screens**: no app yet, or a brand-new screen → start by *generating directions*.

**Brief (one `AskUserQuestion`, like design-lab):** who it's for · how it should feel (3–5 adjectives)
· what it's NOT (3–5 negations — the slop defense) · anchor reference (optional). If a `DESIGN.md`
or a locked direction already exists, read it and skip. Prepend the brief to every generate/elevate prompt.

## Phase 1 — Assess (Path A) or Generate (Path B)
- **Path A → run `mobile-ui-audit`.** It produces the on-device punch list + the verdict
  (ground-up redesign vs. sound-bones-systemic-fixes) + the single highest-leverage issue. If the
  verdict is "sound bones," you usually have your plan and can skip generation. If the aesthetic
  itself is the problem ("looks like a dev-built utility"), fall through to generation.
- **Generate (Path B, or Path A needing a new look) → run `imagegen-frontend-mobile`** for ~3
  directions on the key screens. **Note:** imagegen often runs on the user's Codex, not here — so
  treat "directions already generated + picked" as a valid input and skip straight to Phase 2.

## Phase 2 — Pick + plan
- If directions were generated: present them 2–3 lines each (aesthetic / distinctive choice /
  tradeoff), let the user pick one. Don't proceed until picked.
- Consolidate the audit punch list + chosen direction into one **implementation plan**: systemic
  issues first (one fix that hits many screens beats ten one-offs), each citing a rubric check ID.
- Watch for "goofy mockup" syndrome — if a generated layout reads wrong, take its palette/feel and
  compose the screen yourself; don't copy a bad layout.

## Phase 3 — Elevate
**Run `mobile-ui-elevate`** against the plan + chosen direction. It owns the per-screen loop
(fix → reload → screenshot → judge with own vision → re-fix), the state-reaching tricks (DB-seed
for data states, Maestro taps for interaction states), the gate (typecheck + design-token lint +
verifiers), and per-chunk commits. Lead with the highest-leverage systemic fix (the biggest visible
jump) so progress is obvious early.

## Phase 4 — Re-audit + verify (close the loop)
**Re-run `mobile-ui-audit`** on the elevated result — confirm the punch-list items are resolved and
nothing regressed. Spot-check the smallest device (overflow) and a Dynamic-Island device (safe-area)
if layouts changed. Record the before/after verdict. Loop back to Phase 3 for anything still open.

## Orchestration rules (the hard-won ones)
- **Exactly ONE simulator booted at a time.** Routine pass on the smallest device; for a
  Dynamic-Island spot-check, shut that device down FIRST, then boot an iPhone Pro.
- **Reload correctly:** JS/token change → terminate+relaunch the app (Metro :8081); native/dep
  change → `npx expo run:ios --device <udid>`, **log to a FILE, never `| tail`**. Many icon/font
  libs load at runtime — no native rebuild; verify before assuming one.
- **A tool flag is a pointer, not a verdict** (failed Maestro assertion, lint warning, "looks
  disabled"). Confirm against the rendered pixels / installed version before acting on it.
- **Verify on-device, not from the diff.** A green typecheck proves logic, not pixels.
- **Commit per logical chunk; do NOT push** unless asked (many projects push to main manually).
- **Don't manufacture work.** If a screen is already good, say so and move on — chasing one more
  screenshot of a thing you've already proven is motion, not progress.

## Scale to the ask
- "Fix this one floating-card screen" → skip the orchestrator, call `mobile-ui-elevate` directly.
- "Audit my app" → just `mobile-ui-audit`.
- "Redesign / level up the whole app", "design these screens and build them" → full loop here.

## Provenance
Validated end-to-end on a shipping GRE-vocab app (Expo/RN, iOS-first): audit → generate 3
directions → pick → elevate (5 screens — floating-card void killed, returning-user home built,
rating icon-cards) → re-audit/verify on an SE-class device + a Dynamic-Island device. Every leaf
skill in this loop was proven on that run before this orchestrator was written.
