## Mobile Animation Best Practices: Decision-Ready Reference

### Bottom Line

Use short, transform/opacity-only animations (100–300ms, ease-out or critically-damped spring) for interactive UI. Reserve springs for gesture-driven or expressive moments. Default everything to your platform's native transition. Animate sparingly — the best animation is often none at all.

---

## 1. Duration Ranges

| Interaction type | Range | Rationale |
|---|---|---|
| Tooltip appear/disappear | 125ms | Emil Kowalski, [7 Practical Tips](https://emilkowal.ski/ui/7-practical-animation-tips) |
| Dropdown, popover | 150–180ms | Kowalski: 180ms preferred vs 400ms (too slow) |
| General UI feedback | 100–300ms | Kowalski ceiling: ["usually shorter than 300ms"](https://emilkowal.ski/ui/great-animations) |
| Screen transitions | 300–400ms | M3 medium tokens; RN native stack default 350ms |
| Shared-element transition | 500ms | Reanimated default; [docs](https://docs.swmansion.com/react-native-reanimated/docs/shared-element-transitions/overview/) |
| Complex/expressive | 450–600ms | M3 long1–long4; use only for onboarding/modals |

M3's full token scale (50ms–1000ms in 12 named steps) is sourced directly from the [material-tokens JSON](https://raw.githubusercontent.com/material-foundation/material-tokens/json/json/motion.json) — use it as a reference lattice, not a mandate.

---

## 2. Easing Curves

**M3 cubic-bezier values** (from [material-tokens](https://raw.githubusercontent.com/material-foundation/material-tokens/json/json/motion.json)):

```
standard:               cubic-bezier(0.2, 0, 0, 1)
standard.accelerate:    cubic-bezier(0.3, 0, 1, 1)
standard.decelerate:    cubic-bezier(0, 0, 0, 1)
emphasized.accelerate:  cubic-bezier(0.3, 0, 0.8, 0.15)
emphasized.decelerate:  cubic-bezier(0.05, 0.7, 0.1, 1)
legacy (M2):            cubic-bezier(0.4, 0, 0.2, 1)
```

**Practitioner mapping:**

- Ease-out (`standard.decelerate`) for most UI responses — element enters fast, settles naturally. Kowalski's default ([great-animations](https://emilkowal.ski/ui/great-animations)).
- Ease-in (`standard.accelerate`) for elements leaving the screen.
- Symmetric ease (linear or legacy) for continuous/looping motion only.
- Two-phase emphasized (accelerate out + decelerate in) for elements traversing the full screen — M3's recommendation for cross-screen transitions.

**In Reanimated v3/v4:**

```js
// Reanimated equivalents
Easing.out(Easing.cubic)           // ~standard.decelerate
Easing.inOut(Easing.quad)          // withTiming default — symmetric, use for layout shifts
Easing.bezier(0.05, 0.7, 0.1, 1)  // emphasized.decelerate
```

---

## 3. Spring Physics

### Apple (SwiftUI, iOS 17+)

API: `duration` (perceptual settling time) + `bounce` (-1.0 to +1.0). Source: [WWDC23 session 10158](https://developer.apple.com/videos/play/wwdc2023/10158/).

| Preset | Bounce | Use case |
|---|---|---|
| `.smooth` | 0 | Functional UI, no overshoot |
| `.snappy` | small | Brisk/responsive feel |
| `.bouncy` | larger | Playful, expressive moments |

Rules: `bounce=0` is critically damped and Apple's recommended default. Keep bounce below ~0.30 for UI; above 0.40 is almost always too much. Gesture transitions use `.interactiveSpring` during pan `.changed` and `.spring` on `.ended` — velocity carries across automatically ([WWDC24 session 10145](https://developer.apple.com/videos/play/wwdc2024/10145/)).

### Reanimated v3 `withSpring`

Two mutually exclusive modes (source: [withSpring docs](https://docs.swmansion.com/react-native-reanimated/docs/animations/withSpring/)):

```js
// Physics-based (default)
withSpring(value, {
  damping: 120,    // default — heavily damped
  stiffness: 900,  // default — very stiff
  mass: 4,         // default
})

// Duration-based (use this for predictable timing)
withSpring(value, {
  duration: 550,        // perceptual; actual runtime ~825ms (1.5x)
  dampingRatio: 1,      // critically damped
})
```

The physics defaults (damping 120, stiffness 900) produce a nearly linear feel — they exist for backward compat. For expressive springs, lower stiffness (50–150) and damping (8–15).

Marc Rousavy's shared-element starting point: `{ mass: 1, stiffness: 100, damping: 200 }` — described as "butter-smooth." [Single source only — treat as a starting point, not a standard.] ([mrousavy.com](https://mrousavy.com/blog/Shared-Element-Transitions-in-React-Native))

### Reanimated v4 `withSpring` — Breaking Change

Duration is now **perceptual duration**: actual runtime = 1.5x the value. Migrate v3 duration values by dividing by 1.5. ([freeCodeCamp](https://www.freecodecamp.org/news/how-to-create-fluid-animations-with-react-native-reanimated-v4/))

### Layout animation `.springify()` defaults (different from `withSpring`)

```js
// Entering/exiting + layout transition .springify() defaults
{ mass: 1, damping: 10, stiffness: 100 }
// Duration-based:
FadeInDown.springify().dampingRatio(0.5).duration(300)
```

These are significantly softer than `withSpring` standalone defaults. Don't mix them up.

---

## 4. React Native Reanimated v3/v4 Implementation

### Version requirements

- v3: Old Architecture (Paper) supported; New Architecture has issues.
- v4: Requires RN 0.76+, New Architecture (Fabric) mandatory. Babel plugin path changed: `react-native-worklets/plugin` (not `react-native-reanimated/plugin`), must be last in array. ([freeCodeCamp](https://www.freecodecamp.org/news/how-to-create-fluid-animations-with-react-native-reanimated-v4/))

### Core patterns

```js
// Entering/exiting
<Animated.View entering={FadeInDown.duration(200).easing(Easing.out(Easing.cubic))} />

// Define builders outside components (prevents recreation each render)
const enterAnim = FadeInDown.springify().dampingRatio(0.7).duration(300);
<Animated.View entering={enterAnim} />

// Layout transitions
<Animated.View layout={LinearTransition.springify().dampingRatio(0.8)} />

// Performance: pre-compute in useDerivedValue, not inside useAnimatedStyle
const derivedOpacity = useDerivedValue(() => someSharedValue.value * 0.5);
const style = useAnimatedStyle(() => ({ opacity: derivedOpacity.value }));
```

### v4 CSS animation system (new)

```js
// State-driven transitions without useAnimatedStyle
<Animated.View
  style={{
    transitionProperty: ['opacity', 'transform'],
    transitionDuration: 200,
    transitionTimingFunction: 'ease-out',
    opacity: isVisible ? 1 : 0,
  }}
/>
```

### Deprecated in v4

| Old | New |
|---|---|
| `useAnimatedGestureHandler` | Gesture API from `gesture-handler` 2.x |
| `useWorkletCallback` | `useCallback` with `'worklet'` directive |
| `useScrollViewOffset` | `useScrollOffset` |

### Reduce Motion

Pass `reduceMotion: ReduceMotion.System` (already the default) on any `withTiming`, `withSpring`, or entering/exiting preset. This automatically respects the device Accessibility setting. ([docs](https://docs.swmansion.com/react-native-reanimated/docs/layout-animations/entering-exiting-animations/))

---

## 5. Screen Transitions

### Native stack options

Use `@react-navigation/native-stack` backed by `react-native-screens`. Animation options: `default`, `fade`, `fade_from_bottom`, `flip` (modal-only iOS), `simple_push`, `slide_from_bottom`, `slide_from_right`, `slide_from_left`, `none`. ([React Navigation docs](https://reactnavigation.org/docs/native-stack-navigator/))

```js
<Stack.Screen
  options={{
    animation: 'slide_from_bottom',    // iOS and Android
    animationDuration: 350,            // iOS only; no effect on 'default' or 'flip'
    gestureEnabled: true,              // default true
    fullScreenGestureEnabled: false,   // expand swipe target to full screen (iOS)
    animationMatchesGesture: false,    // scrubbing feel during swipe (iOS)
  }}
/>
```

Default platform animation (`animation: 'default'`) is almost always the right choice. It uses the OS's built-in spring physics, respects system animations, and is free. Only override when product design demands it.

---

## 6. Shared-Element Transitions

### Hard constraints first

- **Only works with native stack navigator** — JS stack, tabs, and all other navigators produce nothing. ([React Navigation docs](https://reactnavigation.org/docs/shared-element-transitions/))
- **Minimum versions**: `react-native-reanimated` 3.0.2+ and `react-native-screens` 3.19+.
- **Architecture split**: v3 = Old Architecture only. v4 = New Architecture only, behind `ENABLE_SHARED_ELEMENT_TRANSITIONS` feature flag (available since Reanimated 4.2.0).
- **Web**: unsupported entirely.
- **Status**: explicitly experimental — known iOS vertical positioning bugs with headers and modal transparency.

### Implementation

```js
// Source screen
<Animated.Image
  source={imageSource}
  sharedTransitionTag="heroImage"
  style={styles.thumbnail}
/>

// Destination screen (identical tag)
<Animated.Image
  source={imageSource}
  sharedTransitionTag="heroImage"
  style={styles.fullImage}
/>

// Custom timing (v3 + v4)
SharedTransition.duration(400).springify()
// Apply via sharedTransitionStyle prop
```

Default animates: width, height, originX, originY, transform, backgroundColor, opacity at 500ms. Custom worklet functions (`SharedTransition.custom()`) are available in v3 only — removed in v4.

### When to use

Reserve for primary content that provides genuine visual continuity: hero images, card-to-detail, photo galleries. Rousavy's explicit rule: "use them sparingly as you don't want to overwhelm the user with moving things." ([mrousavy.com](https://mrousavy.com/blog/Shared-Element-Transitions-in-React-Native))

---

## 7. When NOT to Animate

These are hard stops, not style preferences:

**Frequency test (Kowalski, [you-dont-need-animations](https://emilkowal.ski/ui/you-dont-need-animations)):** Before animating anything, ask how often a user will see it. If the answer is "multiple times per day," default to no animation. The initial delight fades; the friction stays.

**Specific no-animation zones:**

- **Keyboard-initiated actions** — search inputs, command palettes, text entry. Raycast has zero entry animation — this is intentional and correct. ([Kowalski](https://emilkowal.ski/ui/great-animations))
- **Tab switches in high-frequency apps** — toolbar buttons, bottom nav.
- **Any state change with no spatial or functional meaning** — if you can't name why the animation helps, it's decorative noise.
- **Anything where animation is the sole information channel** — users with Reduce Motion or visual impairments will miss it. ([Apple HIG](https://codershigh.github.io/guidelines/ios/human-interface-guidelines/visual-design/animation/index.html))

**Apple HIG categorical prohibitions under Reduce Motion** ([App Store Connect criteria](https://developer.apple.com/help/app-store-connect/manage-app-accessibility/reduced-motion-evaluation-criteria/)):

1. Parallax, animated blur, depth-of-field effects.
2. Multi-axis motion, spinning, vortex effects.
3. Auto-advancing carousels and looping/ongoing motion.

Purely decorative motion: disable entirely. Motion that conveys meaning (item added, hierarchical context): replace with dissolve, highlight fade, or color shift — do not remove outright.

---

## 8. Anti-Patterns (Consolidated)

| Anti-pattern | Fix | Source |
|---|---|---|
| Duration > 300ms for interactive UI | Cap at 300ms; 125–180ms for tooltips/dropdowns | [Kowalski](https://emilkowal.ski/ui/great-animations) |
| Animating `padding`, `margin`, `width`, `height` | Animate `transform` + `opacity` only | [Kowalski](https://emilkowal.ski/ui/great-animations); [freeCodeCamp](https://www.freecodecamp.org/news/how-to-create-fluid-animations-with-react-native-reanimated-v4/) |
| Creating animation builders in render | Define outside component or in `useMemo` | [Reanimated docs](https://docs.swmansion.com/react-native-reanimated/docs/layout-animations/entering-exiting-animations/) |
| Expensive logic in `useAnimatedStyle` | Pre-compute with `useDerivedValue` | [freeCodeCamp](https://www.freecodecamp.org/news/how-to-create-fluid-animations-with-react-native-reanimated-v4/) |
| Sequential shared value updates | Batch with `runOnUI()` | [freeCodeCamp](https://www.freecodecamp.org/news/how-to-create-fluid-animations-with-react-native-reanimated-v4/) |
| Shared elements on JS stack / tabs | Native stack only | [React Navigation docs](https://reactnavigation.org/docs/shared-element-transitions/) |
| Animating every state change | Reserve animation for orientation, feedback, spatial continuity | [Kowalski](https://emilkowal.ski/ui/you-dont-need-animations) |
| Breaking directional consistency | Slide down to reveal = slide up to dismiss | [Apple HIG](https://codershigh.github.io/guidelines/ios/human-interface-guidelines/visual-design/animation/index.html) |
| Overriding v3 durations in v4 without adjusting | v4 duration is perceptual; divide v3 values by 1.5 | [freeCodeCamp](https://www.freecodecamp.org/news/how-to-create-fluid-animations-with-react-native-reanimated-v4/) |
| Bounce > 0.30 in Apple spring API | Keep bounce near 0 for UI; 0.15 max for most cases | [WWDC23](https://developer.apple.com/videos/play/wwdc2023/10158/) |

---

## Coverage gaps

The findings are thin on two things the question asked:

1. **Concrete Reanimated v4 spring presets for common mobile patterns** (bottom sheets, drawers, cards) — the docs give defaults, but practitioner-tested parameter sets for each pattern aren't well documented publicly yet. Marc Rousavy's `{ mass: 1, stiffness: 100, damping: 200 }` is the only concrete named example, and it comes from a single blog post.

2. **`react-native-screens` direct API** beyond what backs the native stack navigator — the findings focus on the navigator layer, not low-level `react-native-screens` primitives, because most practitioners interact through React Navigation.