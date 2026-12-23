## Bottom line

No production-grade tool outputs React Native directly from a screenshot or AI-generated mockup. Every major screenshot-to-code tool (abi/screenshot-to-code, Replifine, Builder.io, Locofy, Anima, v0, Bolt.new) targets web stacks only. For a mobile pipeline today, the practical workflow is: generate a structured Figma mockup, run it through a web-stack screenshot-to-code tool with Claude Opus or Gemini 3.1 Pro as the backend, then translate the React (web) output to React Native primitives manually or via Claude. Budget for roughly 10-20% of elements being dropped or misplaced even in best-case conditions, and plan for manual correction of layout, animations, and business logic wiring regardless.

---

## The concrete workflow

**Stage 1: Mockup generation**

Use UI-vocabulary prompting ("interface layout, component, design system, card, navigation bar") rather than art terms when generating in Midjourney or similar tools — UI vocabulary produces functional-looking output the vision model can parse (designcode.io/midjourney-apps). Minimum input resolution for any downstream vision model: 1920x1080 or equivalent mobile equivalent with clearly distinguishable component boundaries (dev.to/atforeveryoung).

The key upstream constraint: your mockup must use Figma Auto Layout and named components if you want any design-to-code tool to produce clean output. Builder.io, Locofy, and every other tool in this class treats the design as structured data, not static art — freehand mockups without Auto Layout produce broken output, and Locofy explicitly breaks without it (banani.co). Auto Layout also maps directly to Flexbox, which is what React Native uses. Designs without it give the translation model no signal for responsive behavior, causing it to fall back to absolute pixel positioning — a silent failure that breaks across device sizes (rapidnative.com/blogs/app-design-to-code).

**Stage 2: Screenshot-to-code translation**

Run the Figma export or AI-generated mockup screenshot through abi/screenshot-to-code (open source, 1,315+ commits, actively maintained) or Replifine (commercial). Use Claude Opus 4.x or Gemini 3.1 Pro as the backend — these are the recommended models; Ollama and other open-source models are explicitly flagged as producing poor results in the abi repo. Both tools output React+Tailwind, not React Native.

The FLAME paper (arXiv 2503.01619, March 2025) identifies the single highest-leverage technique for accuracy: an "interpretation-before-coding" intermediate step — generating a layout description in prose before emitting code. FLAME, trained on 3.3M synthesized React component instances, achieves 52.6% pass@1 versus GPT-4o's 4.9% on UI-to-code benchmarks. This is a research artifact, not yet in a shipping tool, but the technique is replicable by prompting: ask the model to describe the layout in structured prose first, then generate code in a second pass.

**Stage 3: React (web) to React Native translation**

No tool automates this step reliably. The translation is mostly mechanical: `div` → `View`, `span`/`p` → `Text`, `img` → `Image`, CSS class strings → StyleSheet objects. Claude handles this translation competently when given the React output directly. The RN-specific issues to fix manually:

- Convert all px dimensions to unitless dp values, accounting for device DPI (rapidnative.com). This is a silent failure — runs without errors, renders wrong.
- Replace absolute positioning with Flexbox throughout.
- Strip hardcoded color/spacing values and map them to your design token/theme variables. AI output defaults to one-off hardcoded values (rapidnative.com).
- Flatten excessive View nesting — models systematically over-wrap components (rapidnative.com).

---

## What makes mockup-to-code translation accurate

The research literature converges on three factors:

**1. Stage decomposition over end-to-end generation.** ScreenCoder (arXiv 2507.22827, 2025) shows that splitting the task into Grounding (visual element detection) → Planning (layout structure) → Generation (code synthesis) outperforms single-model end-to-end generation on layout accuracy and structural coherence. The FLAME "interpret then code" technique is the same principle applied at the prompting level.

**2. Training data specificity.** Models trained on web screenshot/HTML pairs do not generalize to mobile UI screenshots without mobile-specific training data (arXiv 2507.22827). GPT-4V and Claude can be prompted to output RN JSX, but layout fidelity is lower than web output because there is no specialized fine-tuned model for RN as of May 2026.

**3. Input design discipline.** Auto Layout, named components, and design tokens upstream are the highest-leverage quality lever available to a practitioner today — more than model choice for the translation step.

---

## The fidelity gap: what the benchmarks actually say

Element omission is the dominant failure mode, accounting for 85.34% of all errors (1,450 of 1,699 elements) in GPT-4o direct screenshot-to-code evaluation, with only 2.35% of elements correctly reproduced and a CLIP similarity score of 69.94% (arXiv 2406.16386). The three error categories: omission (85.34%), misarrangement/wrong relative positioning (12.71%), distortion/wrong shape-size-color (2.56%).

The best academic result under fine-tuned conditions (ViCT, 2023, arXiv 2305.14637) achieves IoU 0.79 versus a baseline of 0.64 — meaning roughly 20% of layout area is still misaligned in best-case conditions. These numbers are for web HTML, not React Native; RN fidelity is lower given the training data gap.

Full-page complexity drives omission: when screenshots are cropped to isolated regions, models successfully generate elements they previously omitted, and image similarity improves from 73.7% to 76.0% (arXiv 2406.16386). Practical implication: for complex screens, split into sections and generate code per section, then assemble.

Cascade risk: a single wrong container assumption early in generated output cascades into compounding misalignments downstream (arXiv 2406.16386). Fix structural errors before styling errors.

Section-wise evaluation (F1=0.78) detects spacing misalignments, overlapping titles, and low-contrast elements that full-page evaluation misses (F1=0.46) (arXiv 2510.15306). When reviewing AI output, check section by section, not just the full render.

---

## Tooling map

| Tool | Output | RN support | Notes |
|---|---|---|---|
| abi/screenshot-to-code | React+Tailwind, HTML, Vue, Ionic, SVG | No | Best open-source option; use Claude Opus or Gemini 3.1 Pro backend |
| Replifine | React, Vue, Svelte, HTML | No | Claims 99% accuracy with Gemini 3.1 Pro; extracts hex/padding/border-radius explicitly |
| Builder.io | React, Vue, Angular | No | Figma plugin; requires Auto Layout |
| Locofy | React, Next.js | No | Breaks without strict Figma Auto Layout |
| Anima | React, HTML | No | Figma plugin; flagged as sometimes unstable during sync |
| FLAME (research) | React | No | 52.6% pass@1; not a shipping product |
| Claude / GPT-4V prompted | React Native (ad hoc) | Partial | No fine-tuned pipeline; lower fidelity than web tools |

The imagegen-frontend-mobile skill in this Claude Code installation is the closest available tool for the AI mockup generation stage — it is a prompting/generation skill, not a screenshot-to-code translation layer.

---

## What the sources are thin on

The internal mechanics of specific image-generation skills (e.g. `imagegen-frontend-mobile`) are
not documented in the public sources — only the general category (AI image generation for UI
mockups) is covered. Treat a generator as a black box that emits a mockup image; whether it can
emit RN code directly is not assumed here.

There is also no peer-reviewed benchmark for the full end-to-end pipeline (AI image generation →
screenshot-to-code → RN translation) as a composed workflow. Benchmarks cover individual stages;
practical end-to-end accuracy will be lower than any single-stage number suggests.

**Single-source claims to flag:** The dp-conversion silent failure and the 80-90% structural coverage estimate both come from a single practitioner source (rapidnative.com), not peer-reviewed benchmarks. The directional claims are credible but not independently verified.