# Mobile UI/UX Audit Rubric (Expo / React Native, iOS-first)

Durable knowledge base for the mobile-design-lab audit. Synthesized from published mobile-UX
sources (Apple HIG, Material 3, NN/g, WCAG, RevenueCat/Adapty benchmarks — all cited inline) plus
companion craft skills (make-interfaces-feel-better, emil-design-eng, react-native-best-practices).
Organized by the 3 audit layers.

**How to use:** each check has a threshold and a *fail-if*. An auditor (human persona or
agent) walks a screen against the checks for its layer. Findings cite the check ID.
This is the "what good looks like"; the orchestrator skill owns the "how we run it."

---

## Mobile ≠ Web (the ~40% that does not transfer from web design)

Web taste (hierarchy, spacing, type, slop-detection) transfers. These do NOT — and this is
where mobile-specific bugs live (safe-area collision, ScrollView overflow):

- **No hover.** Anything relying on hover for discovery is broken. Every hover affordance
  needs a tap/press equivalent. `:hover`/cursor vocabulary is gone.
- **Thumb reachability.** Primary actions in the **bottom 40–60%** of the screen. Destructive
  actions OUT of the casual thumb path. No hamburger menus as primary nav.
- **Touch targets ≥ 44×44pt (iOS) / 48×48dp (Android).** Floors, not targets. Visual can be
  smaller; hitbox must be padded. ≥ 8pt gap between adjacent targets.
- **Safe areas are physical.** Home indicator bottom = **34pt**. Dynamic Island / status zone
  top = **~59pt**. Never put interactive elements or critical content in these zones.
- **Motion is physics, not easing curves.** Springs, not `easeInOut`/`linear`. Native
  push/pop transitions are load-bearing.
- **Scroll/keyboard behavior.** Content must scroll when it exceeds the viewport (the
  ScrollView bug). Keyboard avoidance + correct `inputmode` per field.
- **Density is lower.** One primary job per screen. Web information density ≠ mobile.

---

## LAYER ① — FUNCTIONAL (does the loop work on a real device?)

Verified by driving the sim (ios-simulator-skill / Maestro), not by reading code.

- **F1 — Core loops complete.** Every study mode / quiz reaches a terminal state (summary,
  next, done). *Fail if:* a loop runs forever (modulo with no completion) — the old SE/Traps bug.
- **F2 — Navigation reaches every screen and back.** Entry + all exit points work; swipe-back
  (iOS) / back gesture (Android) not suppressed without rationale. *Fail if:* a screen is a dead end.
- **F3 — Data refresh on focus.** Screens that show derived data refresh when re-focused
  (`useFocusEffect`) — the Home/Weak refresh fix. *Fail if:* stale data after an action elsewhere.
- **F4 — Network/async resilience.** Cached/stale data shown with a refresh indicator, never a
  blank screen. Try/catch around async paths. *Fail if:* a thrown async error blanks the screen.
- **F5 — Interactive elements actually fire.** MC options, rating grid, Next, drill buttons all
  respond. testIDs present for Maestro (coord-tap is a smell). *Fail if:* a control is inert.
- **F6 — RN performance floor.** `FlashList` (not `FlatList`) for >50 items; `expo-image`/
  `FastImage` in lists; Reanimated `useSharedValue` (JS-thread animation banned); `React.memo`
  list items, `useCallback` handlers. *Fail if:* jank on scroll. **Version note:** FlashList
  **v1** required an `estimatedItemSize` prop; **v2 removed it** (it auto-measures). Do NOT flag a
  missing `estimatedItemSize` on v2 — check the installed major version before raising it.

---

## LAYER ② — STRUCTURAL UI (layout integrity across devices & states)

Screenshot/inspect on SE (smallest) + 17 Pro (notch). The **state matrix is the spine**.

- **S1 — Scrollable when content overflows.** Long content scrolls; action controls pinned in a
  footer survive content expansion. *Fail if:* any control overflows offscreen on iPhone SE.
- **S2 — Safe-area insets honored.** Pinned bottom bars clear the 34pt home indicator; top
  content clears the Dynamic Island. *Fail if:* control collides with home indicator (known punch-list item).
- **S3 — All four states designed (per screen × per state).** Build the **State Matrix**:

  | Screen | Empty | Loading | Error | Success |
  |--------|-------|---------|-------|---------|
  | (each) |  ✓/—  |  ✓/—    | ✓/—   | ✓/—     |

  `✓` = specced & built · `—` = N/A (confirmed, not forgotten) · `✗` = **missing → flag**.
  *Not done while any `✗` remains.* ~30% of real app time is non-happy-path; this is the #1 AI tell.
  - **Empty:** first-time (educational + one CTA), filtered ("clear filters"), permanent. Never blank.
  - **Loading:** skeleton matching final layout for predictable content; spinner only short/unpredictable;
    progress for >2s; min ~300ms to avoid flash.
  - **Error:** what failed in human language + a recovery action (Retry / Go back). Never "Something went wrong."
  - **Success:** specific confirmation; where the user goes next.
- **S4 — One primary action per screen.** One filled/primary button; rest secondary/tertiary.
  *Fail if:* two filled buttons (the screen has two jobs — split it).
- **S5 — Content-length resilience.** Spec min/max for every text element; truncation rules.
  Test with a long value ("Maximilian Beauchamp-Fontaine"). *Fail if:* layout breaks on long content.
- **S6 — Dynamic Type up to 200%.** No fixed-height containers around text. *Fail if:* text clips when scaled.
- **S7 — pt/dp, never px.** Spacing in pt (iOS)/dp (Android). *Fail if:* raw px anywhere.

---

## LAYER ③ — DESIGN-SYSTEM ("looks off" — taste + native feel)

Note: `design/tokens.ts` is a Phase-0 placeholder by design — much of "looks off" is deferred,
NOT 100 nitpicks. Audit against the system, flag placeholder gaps separately.

**Typography**
- **D1 — Type scale with real jumps.** ~1.25–1.333 ratio, deliberate display breaks; 3–4 sizes
  max per screen. iOS scale: Display 34 / Title1 28 / Title2 22 / Headline 17 / Body 17 / Footnote 13 / Caption 12.
- **D2 — Weight by extremes, not adjacents.** 300 vs 700 reads as hierarchy; 400 vs 500 reads as a mistake.
- **D3 — Not system-default-only.** A typeface with character for the domain (e.g., Sora + DM Sans iOS feel).
  *Fail if:* Inter/Roboto/system everything, all one weight.
- **D4 — Tabular figures for aligned numbers** (streaks, counts, timers). `font-variant: tabular-nums`.

**Spacing & hierarchy**
- **D5 — One base unit (4 or 8pt), all spacing a multiple.** Scale: 4/8/12/16/24/32/48/64/96.
  *Fail if:* random `padding: 13`.
- **D6 — Spacing groups meaning.** Related tight, separate loose; spacing replaces dividers
  (remove lines that proliferate without reason). Generous at section level, tight within components.
- **D7 — Hierarchy = size > weight > color > position** (cheapest lever first). One focal point per screen.
  Squint test: structure still visible in grayscale?

**Color & depth**
- **D8 — One accent, sat ≤ ~75%, color must mean something.** Neutral 8–12-step scale carries 80%+.
  Semantic colors only for state. *Fail if:* decorative color, or **purple→blue gradient** (the #1 AI tell).
- **D9 — Dark mode first-class, not inverted.** Off-white text (92–95% L), lower accent saturation.
  OLED: bg `hsl(0 0% 0%)`, cards `hsl(220 20% 8%)`. *Fail if:* `.ultraThinMaterial`/material on light bg (invisible).
- **D10 — Consistent radius system** (e.g., 8/12/16/20/24), one treatment per surface.
  *Fail if:* identical 16px on everything, or cards-in-cards-in-cards.

**Native feel & motion**
- **D11 — Springs, not easing.** RN: `{damping:15,stiffness:150,mass:0.8}` premium /
  `{damping:20,stiffness:300,mass:0.5}` snappy. UI feedback 150–250ms; view transitions 250–400ms;
  ease-out `cubic-bezier(0.16,1,0.3,1)`. **Exit faster than entrance.** *Fail if:* >400ms, or linear/ease-in.
- **D12 — Haptics as punctuation.** Press → Light; success → Success; error → Error; drag threshold → Medium.
  Never on scroll ticks.
- **D13 — `prefers-reduced-motion` respected.** No meaning conveyed by motion alone.
- **D14 — Platform-native patterns.** Tab bars (≤5), system sheets (swipe-to-dismiss preserved),
  pull-to-refresh, shared-element list→detail. *Fail if:* custom nav where native would work.

**Anti-slop (the mining payload — mobile-tuned)**
- **D15 — Forbidden tells absent:** purple/blue hero gradient, cyan/violet glow, gradient text on
  metrics, glassmorphism, neumorphism, thick one-sided colored card border, three-identical-card grid,
  emojis as functional icons, mixed icon families.
- **D16 — Real content, not placeholder.** Realistic vocab words/counts/dates; varied lengths; no "John Doe".
- **D17 — Signature moment.** One detail the user remembers. *Fail if:* "clean and modern" describes it
  (describes everything → nothing).
- **D18 — Slop audit verdict.** Would this pass as a senior product designer's work, or could it be any
  2024 AI-generated app? If the latter → flag for redesign.

**Taste north-star (the positive target, not just don'ts)**
- **D19 — Calibrate "looks off" against real best-in-class consumer apps**, not abstractions. These are
  **craft/polish references across domains** (not direct competitors): **Trip BFF, Nomad Table** (solo-
  traveler social-travel apps — strong onboarding & profile craft), **Kali**, and Blake Anderson's tier
  (**Cal AI** — calorie tracking — the closest monetized single-purpose-consumer UX bar). Ask of each
  screen: *would it sit comfortably next to these, or does it read as a dev-built utility?* The
  gap is the finding. (When we later *generate* new screens / onboarding, pull actual flows via Mobbin +
  the `imagegen-frontend-mobile` art-direction skill — generation-phase tools, banked, not this audit.)

---

## Severity & reporting

- **P0** functional break (Layer ①) — blocks the loop. Fix first.
- **P1** structural (Layer ②) — offscreen control, missing state, safe-area collision.
- **P2** design-system (Layer ③) — "looks off," slop tells, motion.
Report cites check ID + screen + device + screenshot. Verify each Layer ① / ② fix on the sim
before marking resolved (iterate-until-the-app-proves-it).

---

## Sources

Synthesized from published mobile-design references and companion Claude Code skills. The
4-states + signature-moment framing and the grep-audit method draw on community iOS/RN design
skills (see CREDITS.md). Companion craft skills: make-interfaces-feel-better, emil-design-eng,
react-native-best-practices. Anchored to: Apple Human Interface Guidelines, Material 3,
Refactoring UI, WCAG 2.2, Nielsen Norman Group, and public craft writing from Linear / Stripe /
Vercel. Every quantitative claim in the 12-axis corpus is cited inline at its source.
