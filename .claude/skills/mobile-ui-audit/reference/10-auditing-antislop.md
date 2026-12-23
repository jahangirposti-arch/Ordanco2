## Mobile App UI Audit: Methodology, Severity Rubric, and Forbidden-Patterns List

---

### Bottom Line

A reproducible audit requires three things running in parallel: (1) a severity rubric grounded in Nielsen's 0–4 scale with three independent reviewers, (2) a deterministic forbidden-patterns checklist covering the 15 most prevalent AI slop signals, and (3) a consumer-benchmark calibration pass against Linear, Things, Duolingo, and Cal AI. The benchmarks confirm what the pattern detectors flag: the anti-patterns are real, they are specific, and they are enumerable.

---

### Part 1: Expert Review Methodology

**Process.** The standard heuristic evaluation runs 8 steps: select framework, recruit 3–5 evaluators, standardize briefing, define user paths (sign-up, core flows, error recovery, edge cases), independent inspection with documented issues, consolidation, actionable recommendations, follow-up. One reviewer catches ~35% of issues; three together reach ~60%. ([Maze](https://maze.co/guides/usability-testing/heuristic-evaluation/))

The two most commonly skipped steps in practice: (a) defining error/empty/loading paths upfront (reviewers default to the happy path), and (b) the follow-up assessment after changes ship.

**Severity rubric.** Nielsen's canonical scale, still the industry primary:

| Score | Label | Action |
|-------|-------|--------|
| 0 | Not a problem | None |
| 1 | Cosmetic | Fix if time allows |
| 2 | Minor | Low priority |
| 3 | Major | High priority |
| 4 | Catastrophe | Must fix before release |

Each score derives from three sub-factors: Frequency, Impact, and Persistence. Averaging across evaluators is required for reliability. ([NNGroup](https://www.nngroup.com/articles/how-to-rate-the-severity-of-usability-problems/))

For triage in code-review contexts, the impeccable.style audit maps these to P0 (blocks release), P1 (this sprint), P2 (next cycle), P3 (polish). ([impeccable.style](https://impeccable.style/docs/audit/))

**What static screen-by-screen audits miss.** The UICrit study (CHI 2024, n=3,059 annotated screens) found that error prevention, visibility of system status, cross-screen consistency, direct manipulation, and help documentation are almost never caught in single-screen visual audits. ([arXiv](https://arxiv.org/html/2407.08850v2)) This means a visual audit must be supplemented with a flow-level pass and a cross-screen consistency pass to achieve full coverage.

---

### Part 2: Forbidden Patterns — The Full Catalog

Organized by category, with severity and source.

#### Visual / Aesthetic Slop

These patterns co-occur because every LLM was trained on the same Dribbble shots and Tailwind templates from 2020–2024. ([bswen.com](https://docs.bswen.com/blog/2026-03-20-ai-generated-ui-anti-patterns/), [developersdigest.tech](https://www.developersdigest.tech/blog/ai-design-slop-and-how-to-spot-it))

**F-1. Inter/Roboto/Arial as sole typeface (Severity 2)**
No intentional hierarchy, no weight differentiation for semantic roles. Signal: there is no typographic scale — H1, H2, body, and caption are all visually undifferentiated. Fix: define a scale; use Inter Display for headings only if Inter is retained for body (per Linear's own implementation). One-source note: Linear's explicit Inter Display decision is documented only in their own redesign post ([linear.app](https://linear.app/now/how-we-redesigned-the-linear-ui)).

**F-2. Purple-to-blue or cyan-on-dark gradient (Severity 2)**
The canonical AI color signature: `linear-gradient(135deg, #667eea 0%, #764ba2 100%)` or `#38BDF8` cyan on `#0F172A` dark with `#A855F7` purple accent. Traces mechanically to Tailwind's `bg-indigo-500` dominating GitHub training data from 2019–2024. ([prg.sh](https://prg.sh/ramblings/Why-Your-AI-Keeps-Building-the-Same-Purple-Gradient-Website))

**F-3. Gradient text on headings or metrics (Severity 2)**
A substitute for real hierarchy, not a hierarchy device. Fix: use weight, size, and color contrast to establish prominence. ([bswen.com](https://docs.bswen.com/blog/2026-03-20-ai-generated-ui-anti-patterns/))

**F-4. Decorative glassmorphism (Severity 2–3)**
Glassmorphism is appropriate only for overlays, notifications, and temporary UI. Applying `backdrop-blur` + low-opacity white overlay + thin border to data tables, forms, cards, or dense information creates visual noise without function. The LogRocket Linear teardown explicitly cites GitHub's 2025 redesign as a failed execution of glassmorphism overuse. ([logrocket.com](https://blog.logrocket.com/ux-design/linear-design/), [muz.li](https://muz.li/blog/whats-changing-in-mobile-app-design-ui-patterns-that-matter-in-2026/))

**F-5. Card nesting — cards inside cards (Severity 3)**
Three levels of visual containment producing hierarchy confusion without semantic meaning. Fix is structural, not cosmetic: flatten the containment tree. ([bswen.com](https://docs.bswen.com/blog/2026-03-20-ai-generated-ui-anti-patterns/))

**F-6. Hero metric layout — repeated across screens (Severity 2)**
Large number + small label + gradient accent line/dot, left-aligned, appearing as a dashboard template. Recognizable on sight as AI-generated. ([bswen.com](https://docs.bswen.com/blog/2026-03-20-ai-generated-ui-anti-patterns/))

**F-7. Uniform visual weight across all elements (Severity 3)**
Navigation, labels, data, and CTAs all compete at the same visual prominence. Linear's fix: navigation recedes when inactive, inactive sidebar text muted, icon sizes reduced, tab bars compact with icon-only pills. Principle: "don't compete for attention you haven't earned." ([linear.app](https://linear.app/now/behind-the-latest-design-refresh))

**F-8. True black dark mode (#000000) (Severity 1)**
Dark mode implemented by inversion rather than design. Consumer benchmark: use brand color with 1–10% lightness. ([logrocket.com](https://blog.logrocket.com/ux-design/linear-design/))

**F-9. Colored card border stripes (3–4px side stripe) (Severity 2)**
A common AI card-differentiation reflex. Impeccable names this `side-stripe-border`. ([impeccable.style](https://impeccable.style/anti-patterns/))

**F-10. Eyebrow labels / badge above H1 (Severity 1–2)**
A layout tic from Dribbble marketing UI, inappropriate in product screens. ([impeccable.style](https://impeccable.style/docs/impeccable/))

**F-11. HSL color space instead of LCH (Severity 2)**
HSL colors at the same lightness value appear perceptually unequal. LCH guarantees perceptual uniformity across themes, preventing muddy palettes. Linear rebuilt its theme system on LCH specifically to fix this. ([logrocket.com](https://blog.logrocket.com/ux-design/linear-design/))

#### Interaction and Behavioral Slop

**F-12. Disabled buttons without explanation (Severity 3–4)**
Blocks users with no recovery path. Smashing Magazine's 2021 primary analysis (still canonical) names five sub-tiers: no explanation at all (critical), blocks all progress (high), relying on inline-only validation that fails on edge cases (high), button goes disabled after click with no feedback (medium), non-focusable disabled buttons (accessibility violation, must use `aria-disabled` instead of `disabled` HTML attribute). ([smashingmagazine.com](https://www.smashingmagazine.com/2021/08/frustrating-design-patterns-disabled-buttons/), [smart-interface-design-patterns.com](https://smart-interface-design-patterns.com/articles/disabled-buttons/))

Preferred replacement: keep the button enabled, validate on submit, show error count with direct links to failing fields.

**F-13. Forms with no validation / error states / required-field indication (Severity 4)**
Behavioral slop distinct from visual slop: affordances mislead about actual interactivity. Forms look functional but have no state logic underneath. ([prg.sh](https://prg.sh/ramblings/Why-Your-AI-Keeps-Building-the-Same-Purple-Gradient-Website))

**F-14. Happy-path-only design (Severity 4)**
Empty states, loading states, and error states absent or unstyled. This is explicitly the most underreviewed area in AI-generated UIs. ([gendesigns.ai](https://gendesigns.ai/blog/ai-generated-ui-mistakes-how-to-fix))

**F-15. Gesture-dependent interactions without tap fallback or haptics (Severity 3)**
Invisible gestures without progressive disclosure or haptic confirmation. Muzli: "a gesture without haptics is a guess." Excludes users with motor impairments. Telegram cited as positive benchmark. ([muz.li](https://muz.li/blog/whats-changing-in-mobile-app-design-ui-patterns-that-matter-in-2026/))

#### Accessibility

**F-16. Contrast below WCAG AA (Severity 3)**
4.5:1 minimum for body text, 3:1 for large text. Gray text (#9CA3AF) on dark surfaces (#0F172A) is a named AI-slop combination that fails this threshold. 79% of websites fail WCAG 4.5:1. ([gendesigns.ai](https://gendesigns.ai/blog/ai-generated-ui-mistakes-how-to-fix), [uxtigers.com](https://www.uxtigers.com/post/ui-annoyances))

**F-17. Touch targets below 44×44pt (Severity 3)**
Nielsen's minimum is 1cm × 1cm physical size. ([pmc.ncbi.nlm.nih.gov](https://pmc.ncbi.nlm.nih.gov/articles/PMC4177852/), [gendesigns.ai](https://gendesigns.ai/blog/ai-generated-ui-mistakes-how-to-fix))

**F-18. Color as the only error signal (Severity 3)**
Must pair with icon, text label, or pattern. ([dmletterstudio.com](https://dmletterstudio.com/ui-ux-design-checklist/))

#### Layout and Spacing

**F-19. Off-grid spacing (Severity 2)**
Anything not on a 4pt or 8pt grid introduces visual inconsistency. Odd values (5pt, 7pt) cause pixel-splitting at 1.5x scale on mobile/tablet. ([designsystems.com](https://www.designsystems.com/space-grids-and-layouts/))

**F-20. Placeholder text as label (Severity 3)**
Disappears on input, creating memory burden. Body text below 16px minimum on mobile is a related failure. ([designforducks.com](https://designforducks.com/a-complete-guide-for-ui-audit-checklist/))

---

### Part 3: Consumer Benchmark Calibration

These are the specific design decisions that distinguish benchmark-quality consumer apps from AI-generated defaults.

**Linear** — Benchmark for information density and restraint:
- Structure felt, not seen: softened border contrast, dimmed sidebar, eliminated colored icon backgrounds. ([linear.app](https://linear.app/now/behind-the-latest-design-refresh))
- Visual debt accumulates from "incremental feature additions" — no single bad decision, just consistent under-reduction. Fix: systematically reduce icon count, separator count, and color variety.
- Theme variables: 98 → 3 (base color, accent, contrast). ([linear.app](https://linear.app/now/how-we-redesigned-the-linear-ui))

**Things 3** — Benchmark for progressive disclosure:
- Secondary details (tags, dates, checklists) tucked away until needed; the detail view "transforms into a clear white piece of paper." Disclosure is architected at content level, not via modals. ([culturedcode.com](https://culturedcode.com/things/features/))
- Animations built on a custom toolkit for spatial orientation, not decoration.

**Duolingo** — Benchmark for emotional design and onboarding:
- Linear path map gives immediate directional sense of "where I am, what's next." ([925studios.co](https://www.925studios.co/blog/duolingo-design-breakdown))
- "Play first, profile second": 28 onboarding steps before paywall, framed as a conversational quiz that delivers near-10% fluency before sign-up friction. ([screensdesign.com](https://screensdesign.com/showcase/duolingo-language-lessons))
- Mascot functions as an active UI component across error, celebration, and onboarding states — not passive branding.
- Exercise type variation prevents repetitive UI within a single session.

**Cal AI** — Benchmark for AI-specific UX:
- Progressive disclosure via swipe for secondary nutrition data prevents dashboard overload.
- Error-recovery path is the known weakness: AI misidentification correction requires "several steps" rather than inline correction. ([screensdesign.com](https://screensdesign.com/showcase/cal-ai-calorie-tracker)) This is the canonical example of polished happy path + undesigned error recovery.

**Thin coverage note:** No primary source produced a forbidden-patterns list calibrated specifically against Cal AI, Things, or Duolingo as explicit benchmarks. The teardown data for Cal AI and Duolingo comes from screensdesign.com, which is a secondary showcase site, not a primary design team writeup. Linear and Things are both sourced from primary team documentation.

---

### Part 4: Reproducible Audit Checklist

Run in this sequence: flow-level first, then screen-level, then cross-screen consistency.

**Phase 1: Flow-Level (before opening any single screen)**
- [ ] Are all user paths defined? (sign-up, core task, error recovery, empty state, edge case)
- [ ] Does each flow have a defined success condition?
- [ ] Is there a back-navigation path that does not cause data loss?
- [ ] Progress visible on multi-step flows?

**Phase 2: Screen-Level — Each Screen**

*Hierarchy*
- [ ] One focal point per screen (single primary CTA)
- [ ] Typography scale defined and applied: H1 → H2 → body → caption (no role collisions)
- [ ] Navigation recedes when not in active use
- [ ] No competing visual weight between nav, labels, and content

*Visual slop detection (binary: present or absent)*
- [ ] Inter/Roboto/Arial as sole typeface with no scale? (F-1)
- [ ] Purple-to-blue or cyan-on-dark gradient? (F-2)
- [ ] Gradient text on headings or metrics? (F-3)
- [ ] Glassmorphism on non-overlay elements? (F-4)
- [ ] Card nesting (3+ container levels)? (F-5)
- [ ] Hero metric layout repeated as template? (F-6)
- [ ] Colored card border stripes? (F-9)
- [ ] True black (#000000) dark mode? (F-8)

*Accessibility*
- [ ] Contrast ≥ 4.5:1 for body text (verify with a contrast checker, not eyeballed)
- [ ] All touch targets ≥ 44×44pt
- [ ] Color not the only error signal
- [ ] All form fields have visible labels (not placeholder-as-label)

*Spacing*
- [ ] All spacing values on 4pt or 8pt grid (check for 5pt, 7pt, 3pt values)

*States*
- [ ] All button states defined: default, hover/active, disabled (with `aria-disabled`, not `disabled`), loading
- [ ] Empty state: explains the situation and provides a next action
- [ ] Loading state: skeleton or spinner, never blank screen
- [ ] Error state: actionable message with recovery path

*Forms*
- [ ] Inline validation present
- [ ] Field-level error placement (adjacent to field, not top of page)
- [ ] Input types match data (number keyboard for phone/zip, email keyboard for email)
- [ ] Required fields marked

*Microcopy*
- [ ] Button labels use action verbs, not "OK" / "Submit"
- [ ] Error messages say what happened and what to do next

**Phase 3: Cross-Screen Consistency Pass**
- [ ] Same component (card, button, input) looks and behaves identically across all screens
- [ ] Color tokens applied from system (no hard-coded hex values in components)
- [ ] Icon set is consistent (one family, one weight)
- [ ] Spacing system applied uniformly (not only on "hero" screens)

**Phase 4: AI Slop Quick-Filter**
Three questions per screen:
1. Is the color palette non-default? (Earth tones, cream-and-pink, high-contrast black-and-bright — anything except lavender/purple passes)
2. Is the typeface intentional? (Not Inter/Roboto/Arial, or Inter used with a defined scale and Inter Display for headings)
3. Is there one repeated structural primitive? (One card variant, not four)

If any question is "no," flag for visual design review before release. ([developersdigest.tech](https://www.developersdigest.tech/blog/ai-design-slop-and-how-to-spot-it))

---

### Severity Summary for Prioritization

| Severity | Patterns |
|----------|----------|
| P0 / Sev 4 (block release) | F-13 (no form validation), F-14 (no error/empty/loading states), F-12 at "critical" tier (disabled button, no explanation, blocks all progress) |
| P1 / Sev 3 (this sprint) | F-5 (card nesting), F-7 (uniform visual weight), F-12 other tiers, F-15 (gestures without haptics/fallback), F-16 (WCAG contrast), F-17 (touch targets), F-18 (color-only error signal), F-20 (placeholder as label) |
| P2 / Sev 2 (next cycle) | F-1 through F-4, F-6, F-9, F-10, F-11, F-19 |
| P3 / Sev 1 (polish) | F-8 (true black dark mode), F-10 at cosmetic tier |