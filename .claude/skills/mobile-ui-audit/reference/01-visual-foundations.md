## Visual UI Foundations for Premium iOS-First Mobile Apps

**Bottom line:** Build on Apple's semantic type scale and semantic color system exactly as specified—no approximations. Use an 8pt spacing grid with 4pt half-steps. Express everything in React Native dp using token objects, never magic numbers. Meet 4.5:1 contrast for normal text, 3:1 for UI components. The three most common premium app mistakes are soft-coded pixel values that break across densities, hardcoded hex colors that fail dark mode, and type hierarchies with too many competing levels.

---

### 1. Type Scale and Font Pairing

**The authoritative iOS scale at default Dynamic Type "Large" size** (Apple HIG, https://developer.apple.com/design/human-interface-guidelines/typography):

| Style | Size | Line Height | Weight |
|-------|------|-------------|--------|
| Large Title | 34pt | 41pt | Regular |
| Title 1 | 28pt | 34pt | Regular |
| Title 2 | 22pt | 28pt | Regular |
| Title 3 | 20pt | 25pt | Regular |
| Headline | 17pt | 22pt | **Semibold** |
| Body | 17pt | 22pt | Regular |
| Callout | 16pt | 21pt | Regular |
| Subhead | 15pt | 20pt | Regular |
| Footnote | 13pt | 18pt | Regular |
| Caption 1 | 12pt | 16pt | Regular |
| Caption 2 | 11pt | 13pt | Regular |

Use these verbatim. The jump from 15pt → 13pt (skipping 14pt) is intentional—it creates perceptual tier separation (learnui.design, https://www.learnui.design/blog/ios-font-size-guidelines.html).

**SF Pro optical size boundary:** SF Pro Text is used at 19pt and below; SF Pro Display kicks in at 20pt and above. Apple handles this automatically via `UIFont.preferredFont`, but custom font stacks must implement the switch manually. Tracking values differ on each side of this boundary—don't interpolate across it. Tracking (letterSpacing in RN dp) at key sizes: 34pt bold = +0.382dp, 17pt = -0.408dp, 15pt = -0.24dp, 13pt = -0.078dp. Source: react-native-typography (https://github.com/hectahertz/react-native-typography/blob/master/src/helpers/sanFranciscoSpacing.js).

**Weight usage:** Avoid Ultralight, Thin, Light at small sizes. Apple recommends Regular, Medium, Semibold, Bold only. Emphasized styles map to Bold (Large Title, Title 1–2) or Semibold (everything else).

**Font pairing:** SF Pro + New York (Apple's system serif companion) is the only officially sanctioned pairing on iOS. Both are variable fonts (Ultralight through Black). SF Symbols weights match SF Pro weights exactly—use this alignment for icon+text combinations. Linear's use of Inter + Inter Display (https://linear.app/now/how-we-redesigned-the-linear-ui) is a credible third-party precedent for custom font pairing, chosen for "increased expression while maintaining readability."

---

### 2. Color Systems and Contrast

**Use semantic system colors, never hardcoded hex.** Apple explicitly warns: "avoid hard-coding system color values—the actual values may fluctuate from release to release" (https://developer.apple.com/design/human-interface-guidelines/color).

**iOS semantic color hierarchy:**
- Backgrounds: `systemBackground` → `secondarySystemBackground` → `tertiarySystemBackground`
- Text: `label` → `secondaryLabel` → `tertiaryLabel` → `quaternaryLabel`
- Secondary text on light = `#3C3C43` at 60% opacity; on dark = `#EBEBF5` at 70% opacity. This opacity-based approach is how iOS achieves subdued hierarchy without a separate gray palette (learnui.design, https://www.learnui.design/blog/ios-design-guidelines-templates.html).

**Contrast thresholds** (WCAG 2.2, https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum):
- Normal text: **4.5:1 minimum** (AA). Do not round—4.499:1 fails.
- Large text (≥18pt regular or ≥14pt bold): **3:1 minimum**
- Non-text UI components (buttons, borders, icons): **3:1** against adjacent colors (SC 1.4.11)
- AAA targets: 7:1 normal text, 4.5:1 large text

**Dark mode:** Pure white (#fff) on pure black (#000) yields 21:1 but causes halation in ~50% of users with astigmatism. Use off-white (#e0e0e0) on near-black (#1a1a1a) for ~13:1. *Single source (catdoes.com)—treat as practitioner guidance, not primary research.*

**Wide color:** Use Display P3 at 16 bits per pixel for imagery; supply per-color-space variants in Xcode asset catalogs.

**Liquid Glass (iOS 26):** Takes color from content behind it; apply accent color only to a single primary action control, not multiple toolbar buttons.

**Increase Contrast accessibility:** System colors automatically include high-contrast variants. For any custom colors, supply increased-contrast variants—`systemBlue` accessible-light shifts from `RGB(0,136,255)` to `RGB(30,110,244)`.

---

### 3. Spacing and Grid Systems

**8pt grid with 4pt half-steps** is the industry-standard floor for premium iOS apps (designsystems.com, https://www.designsystems.com/space-grids-and-layouts/). The logic: 8pt = 16 physical pixels at @2x, 24 at @3x—losslessly pixel-perfect across all current iPhone densities.

**Token scale:**

```js
const Spacing = {
  none: 0,
  xs: 4,
  s: 8,
  m: 16,
  l: 24,
  xl: 32,
  xxl: 48,
};
```

Use `4` only for icon-adjacent and tight inline gaps. `8` is the minimum for interactive element padding.

**Content margins:** Apple HIG defers to system-defined margins via `UILayoutGuide`—it does not publish a universal fixed value. Observed practice from Apple's own UI components: **16pt on compact width (all iPhones in portrait), 20pt on regular width (iPad)**. *Confidence: medium—Apple doesn't formalize this in the HIG.*

**Layout grid:** 12 columns (divisible by halves, thirds, fourths, sixths). Element-first sizing for interactive controls (buttons snap to fixed sizes); content-first for lists (fixed internal padding, flexible width). *Single source (designsystems.com)—industry standard but not Apple-primary.*

**Typography baseline grid:** Use a 4pt baseline grid so line heights stay divisible by 4 (Body: 22pt doesn't divide by 4, but leading values are Apple-mandated and take precedence over grid purity—follow Apple's values).

---

### 4. Visual Hierarchy

**One focal point per screen.** Linear's design principle: "Don't compete for attention you haven't earned" (https://linear.app/now/behind-the-latest-design-refresh). Navigation chrome (tab bar, sidebar, separators) should recede so main content leads.

**Hierarchy levels:** Maximum 3 visible font weights per screen. Maximum 3 distinct font sizes. Size difference between adjacent levels must be at least 4–6pt to create perceptual separation. *Source: developerux.com (https://developerux.com/2025/02/12/typography-in-ux-best-practices-guide/)—medium confidence, cites a Dropbox 17% conversion lift from reducing to 3 hierarchy levels, but no primary Dropbox citation.*

**Every screen needs exactly one most-prominent action.** Over-emphasizing multiple elements collapses hierarchy effectiveness—when everything is highlighted, nothing is.

---

### 5. Component Sizing

**Touch target minimum: 44×44pt** — Apple's hard floor, not a recommendation (HIG Layout, https://developer.apple.com/design/human-interface-guidelines/layout). Below this, tap error rates are ~3× higher. Inline text links are the only documented exception.

**Key component dimensions:**
- Tab bar bottom inset: 21pt; home indicator reserved height: 21pt
- Most common iPhone design canvas: 390pt wide (iPhone 12–16e)
- iPhone 16 Pro Max: 440×956pt; iPhone SE (4-inch): 320×568pt

**Size class rules:** All iPhones are Compact Width in portrait. iPhone Plus/Pro Max gain Regular Width in landscape only. All iPads are Regular Width. This distinction drives adaptive layout—not device model detection.

**visionOS note:** Minimum button center spacing raises to 60pt due to spatial input imprecision. Not an iOS floor, but worth noting for future-proofing.

---

### 6. Iconography and Imagery

**SF Symbols weights must match SF Pro text weight exactly.** Since both use the same optical weight axis, a Semibold text label should pair with a Semibold SF Symbol. Mismatching weights (e.g., Bold icon with Regular label) creates visual dissonance.

**Linear's 2025 icon reduction:** Eliminated colored icon backgrounds from team icons; reduced icon density across UI. This aligns with the "receding chrome" principle—icons should not compete with content.

**Images:** Display P3 wide color at 16bpc. Supply @1x, @2x, @3x variants. For text over images: test contrast at the lowest-contrast region of any gradient or image—WCAG has no formula for gradients, so manual spot-testing at worst-case areas is the only method (webaim.org, https://webaim.org/articles/contrast/).

---

### 7. React Native Implementation

**Units:** All RN StyleSheet values are density-independent pixels (dp). Physical pixels = dp × `PixelRatio.get()`. iPhone SE/6S/7/8 = @2x (PixelRatio 2); all modern Pro/X/11+ = @3x (PixelRatio 3). A 375dp canvas on iPhone 7 = 750 physical pixels.

**System font on iOS:**

```js
// Correct — resolves to SF Pro automatically
fontFamily: Platform.OS === 'ios' ? 'system-ui' : undefined,

// Do NOT hardcode 'San Francisco' or '.SFUI-Text'
```

**Full type scale with letterSpacing:**

```js
const Typography = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '400', letterSpacing: 0.382 },
  title1:     { fontSize: 28, lineHeight: 34, fontWeight: '400', letterSpacing: 0.355 },
  title2:     { fontSize: 22, lineHeight: 28, fontWeight: '400', letterSpacing: 0.344 },
  title3:     { fontSize: 20, lineHeight: 25, fontWeight: '400', letterSpacing: 0.361 },
  headline:   { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.408 },
  body:       { fontSize: 17, lineHeight: 22, fontWeight: '400', letterSpacing: -0.408 },
  callout:    { fontSize: 16, lineHeight: 21, fontWeight: '400', letterSpacing: -0.32 },
  subhead:    { fontSize: 15, lineHeight: 20, fontWeight: '400', letterSpacing: -0.24 },
  footnote:   { fontSize: 13, lineHeight: 18, fontWeight: '400', letterSpacing: -0.078 },
  caption1:   { fontSize: 12, lineHeight: 16, fontWeight: '400', letterSpacing: 0 },
  caption2:   { fontSize: 11, lineHeight: 13, fontWeight: '400', letterSpacing: 0 },
};

// Apply letterSpacing only on iOS
const applyPlatformSpacing = (style) =>
  Platform.OS === 'ios' ? style : { ...style, letterSpacing: 0 };
```

**Dynamic Type support:**

```js
import { PixelRatio } from 'react-native';

const fontScale = PixelRatio.getFontScale(); // respect user's text size setting
// Never clamp fontSize to a fixed value — let it scale
```

**Hairline borders:**

```js
StyleSheet.hairlineWidth  // = 1/PixelRatio — do NOT hardcode 0.5
```

**Pixel-snapping for borders/images:**

```js
PixelRatio.roundToNearestPixel(8.4) // → 8.333 on @3x (= 25 physical px exactly)
```

**Spacing discipline (RN University, https://www.reactnative.university/blog/rethinking-layout-practices):**
- Content components carry zero margin
- Layout wrapper components (Stack, Row) own all spacing via `gap`/`rowGap`/`columnGap`
- Never put margin on a reusable content component

**Numeric columns:**

```js
fontVariant: ['tabular-nums']  // monospaced numerals for financial/data displays
```

**StyleSheet.create():** In the New Architecture (Fabric/JSI), it is an identity function for type safety only. It does not optimize or bridge-batch styles. Use it for IDE autocompletion and TypeScript inference, not performance.

---

### 8. Anti-Patterns

| Anti-Pattern | Threshold / Consequence |
|---|---|
| `#767676` on white for gray text | 4.54:1—barely passes; `#595959` is the safer floor |
| `#999` placeholder text on white | ~2.85:1—fails 4.5:1, not just "subtle" |
| Borderless form inputs | Fails 3:1 UI component contrast (SC 1.4.11) |
| Color-only error state | Fails SC 1.4.1 independently of contrast |
| Pure black/white dark mode | 21:1 causes halation; use #1a1a1a/#e0e0e0 |
| Hardcoded hex over semantic colors | Breaks dark mode and high-contrast automatically |
| >3 font weights or sizes per screen | Hierarchy collapse; scanning fails |
| Adjacent type sizes <4pt apart | Perceptual tier separation fails |
| Clamping `fontSize` instead of scaling | Dynamic Type accessibility violation |
| Margin on content components | Breaks layout composition in RN |
| `letterSpacing` applied cross-platform | Android fonts don't use SF optical values |
| Fixed-height nav components | At AX5 Dynamic Type, can consume 25% of screen height |
| Text over complex imagery without contrast testing | WCAG has no formula—must manually spot-test worst area |

---

### Gaps in the Findings

The research is thin on **iconography spec beyond SF Symbols**—there is no primary-source data on custom icon sizing grids, stroke weights, or corner radius conventions for third-party icon systems. Practitioners commonly use a 24dp container with 2dp stroke at 1.5pt, but this has no Apple HIG citation. If you use a custom icon library (Phosphor, Lucide, etc.), you will need to validate sizing against the 44pt touch target floor separately.

The research is also thin on **imagery composition conventions** (aspect ratios for cards, hero images, avatar sizing) beyond the Display P3 color profile guidance. These are design-system-specific and were not covered by any primary source in the findings.