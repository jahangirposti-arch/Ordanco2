## Mobile UX & IA Best Practices: Decision-Ready Reference

---

### Bottom Line

For an iOS-first React Native app using expo-router: use tab bars for top-level navigation (max 5 tabs, never for actions), stacks for drill-down within tabs, modals only for tasks requiring explicit completion or abandonment, and bottom sheets (`formSheet`) for contextual overlays. Design every tap target at 44×44pt minimum with 8pt spacing. Onboard new users with 3–5 questions max and defer permissions contextually. Adapt IA by user stage using `<Stack.Protected>` and conditional tab visibility in expo-router. Most of these are hard rules from Apple HIG, not preferences.

---

### 1. Navigation Patterns: When to Use Which

**Tab Bar — Top-level sections only**

Tabs are for switching between peer sections of the app, not triggering actions. This is a hard HIG rule. If you need controls that act on current content, use a toolbar instead. ([Apple HIG tabs](https://developer.apple.com/design/human-interface-guidelines/tab-bars))

Concrete rules:
- Keep tabs always visible; hide only behind modals (not stacks, not custom gestures)
- Never disable or hide tab items even when content is unavailable — show inline explanation instead
- Cap at 5 tabs on Android NativeTabs (hard limit); limit to 5 on iOS to avoid "More" collapse
- Each tab must retain its own independent navigation stack and scroll position when switching
- Use filled SF Symbols for tab icons; pair with text labels — icon+label reduces navigation errors by 34% vs icon-only ([OpenReplay](https://blog.openreplay.com/improving-tap-targets-mobile-ux/))
- Badges only for critical, actionable notifications — overuse drains their attention signal

**Stack — Hierarchical drill-down**

Use stack navigation (push/pop) for hierarchical, one-path-to-destination flows: settings, detail views, checkout. Apple calls this "hierarchical navigation" and it appears in Mail, Settings. ([frankrausch.com](https://frankrausch.com/ios-navigation/))

**Modal — Blocking tasks requiring explicit completion**

Use modals only when: (1) user attention is critical, (2) a task must be completed or abandoned before the app continues, or (3) important data must be saved. ([Apple HIG via codershigh mirror](https://codershigh.github.io/guidelines/ios/human-interface-guidelines/interaction/modality/index.html))

Never build deep view hierarchies inside modals. Always provide explicit Cancel and Done buttons — never leave ambiguous exit paths.

Modal presentation styles (choose by task scope):
- `fullScreenModal` — immersive, complex tasks
- `modal` (page sheet) — partial overlay on large devices, full on small
- `formSheet` (bottom sheet) — information gathering; supports snap detents
- `transparentModal` — overlays without dimming background

**Content-driven navigation** (e.g., Games, Books, feeds) is the third Apple pattern — navigation follows content relationships rather than a fixed hierarchy. ([frankrausch.com](https://frankrausch.com/ios-navigation/))

---

### 2. Cognitive Load Reduction

**Progressive disclosure** is the primary pattern: show only what the current step needs. Hide secondary actions behind "More", accordions, or next screens. ([OpenReplay](https://blog.openreplay.com/improving-tap-targets-mobile-ux/))

**Thumb ergonomics drive layout decisions:**
- Bottom third of screen = easy one-handed reach → primary CTA, submit, tab bar
- Middle third = secondary actions
- Top corners = hard reach → destructive actions (delete), settings
- 75% of users use thumb; 49% use one-handed grip — this is the ergonomic basis for bottom tab bars outperforming hamburger menus ([OpenReplay](https://blog.openreplay.com/improving-tap-targets-mobile-ux/))

**Session time ceiling:** Average mobile session is 72 seconds. Any form or flow taking more than ~60 seconds of active interaction needs chunking with "Step X of Y" progress indicators. ([NNGroup](https://www.nngroup.com/articles/mobile-ux/)) *Single source — treat as directional, not precise.*

**Avoid manual entry wherever device sensors suffice:** camera for barcodes, GPS for location, Face ID/Touch ID instead of password fields. Each avoided keypress reduces split-attention on soft keyboards. ([NNGroup](https://www.nngroup.com/articles/mobile-ux/))

**Visual feedback within 100ms of touch** — color change, scale to 0.95–0.98, or haptic. Delays beyond this threshold make UI feel unresponsive and increase uncertainty. ([OpenReplay](https://blog.openreplay.com/improving-tap-targets-mobile-ux/)) *Single source — but aligns with general HCI response-time research.*

---

### 3. Form & Input Design

**Layout:**
- Single-column always. Multi-column layouts complete 15.4 seconds slower on mobile. Exception: short logically related field pairs (city + zip). ([Smashing Magazine](https://www.smashingmagazine.com/2018/08/best-practices-for-mobile-form-design/))
- Top-aligned labels (label above field, not inline placeholder). Placeholder-only labels disappear on focus and increase cognitive load — they are an anti-pattern.

**Keyboard types — match input to keyboard:**

| Field type | `keyboardType` / `inputMode` |
|---|---|
| Email | `email-address` |
| Phone | `phone-pad` |
| Numbers only | `numeric` |
| Decimal | `decimal-pad` |

Pair with `textContentType` (iOS) or `autoComplete` (Android/web) for autofill — cuts completion time ~30% per Google research. ([Smashing Magazine](https://www.smashingmagazine.com/2018/08/best-practices-for-mobile-form-design/))

**Validation:**
- Inline, next to the field, not summarized at top
- Trigger on blur or 500–1000ms after typing stops (not every keystroke)
- Exceptions that can be real-time: password strength, username availability, character counters
- Use icon + text for errors, never color alone (colorblind accessibility)
- Inline validation improved success rate 22% and speed 42% ([Smashing Magazine](https://www.smashingmagazine.com/2018/08/best-practices-for-mobile-form-design/))

**Color contrast:** Small text (<18pt regular, <14pt bold) requires 4.5:1 ratio; large text 3:1. Placeholder text is the most commonly failing element in production forms. ([Smashing Magazine](https://www.smashingmagazine.com/2018/08/best-practices-for-mobile-form-design/))

---

### 4. Tap Target Sizes — Hard Rules

| Control | Minimum | Preferred |
|---|---|---|
| Primary buttons | 44×44pt | 48×48pt |
| Text links | 44pt height | — |
| Icon-only buttons | 44×44pt | 48×48pt |
| Form input fields | 44pt height | 48pt height |
| Spacing between targets | 8pt | — |
| Screen edge buffer | 16pt | — |

These come from Apple HIG (44pt = AAA WCAG 2.5.5) and Material (48dp). Both target 9–12mm physical size. ([Deque](https://docs.deque.com/devtools-mobile/2025.7.2/en/ios-touch-target-size/), [Siteimprove](https://www.siteimprove.com/blog/motor-impairments-and-mobile-ui-the-touch-target-problem/))

Critical: the visual frame AND the hit area must both meet 44pt. Expanding only the gesture recognizer while leaving a small visual element does not pass HIG. In React Native: wrap small icons in a `Pressable` with explicit `style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}`.

Shrinking a button from 44px to 30px roughly doubles tap error rates. High-failure production patterns: dense table headers, floating action buttons near edges, hamburger menus at 36px. ([Siteimprove](https://www.siteimprove.com/blog/motor-impairments-and-mobile-ui-the-touch-target-problem/)) *Tap error rate claim is single-source — directional, not independently verified here.*

---

### 5. Personalization by User Stage

**Core IA hierarchy (applies to all stages):**
1. Show max 3 core options at first exposure
2. Secondary options via conditional expand/dropdown on demand
3. Advanced/expert options deferred to Settings or Help section

Never show advanced → then core. ([Userpilot](https://userpilot.com/blog/progressive-disclosure-examples/))

**New users:**
- Ask 3–5 personalization questions max; tie each answer to immediate, visible value before advancing
- Single task per onboarding screen — one decision, one input, one action
- Stage onboarding into named phases ("Create Account → Set Up Profile → Connect Services") with visible progress
- Defer non-critical permissions — request only at the moment the feature is first needed. This improves grant rates. ([NextNative](https://nextnative.dev/blog/mobile-onboarding-best-practices))
- Apps have a ~15-second impression window in session 1; 25% uninstall after one use. ([Medium/ravi6997](https://ravi6997.medium.com/app-onboarding-best-practices-for-ios-developers-f65e29327a58)) *Both figures single-source — treat as directional.*
- Branched sign-up (role/goal selection → relevant path) is the canonical pattern for segmented onboarding

**Returning users:**
- Restore per-tab navigation state (scroll position, stack depth) on return — HIG requires this ([Apple WWDC 2022](https://developer.apple.com/videos/play/wwdc2022/10001/))
- Introduce new features just-in-time via action-triggered tooltips, not front-loaded tours
- Progressive profiling: collect additional data only after users have mastered core features

**Power users:**
- All features accessible through Settings or a dedicated Help/Learn section — never gated behind onboarding completion
- Easy skip path for any tutorial or walkthrough
- Allow preference updates in Settings at any time ([NextNative](https://nextnative.dev/blog/mobile-onboarding-best-practices))

**When NOT to use progressive disclosure:**
- User needs all information simultaneously for comparison tasks
- Information is safety-critical
- The additional disclosure step creates more friction than the complexity it hides ([UXPin](https://www.uxpin.com/studio/blog/what-is-progressive-disclosure/))

---

### 6. React Native / Expo-Router Implementation

**Tab structure (canonical pattern):**
```
app/
  (tabs)/
    _layout.tsx          ← exports <Tabs> or <NativeTabs>
    feed/
      _layout.tsx        ← exports <Stack /> for per-tab stack
      index.tsx
      [postId].tsx       ← pushed onto feed's stack
    search/
      _layout.tsx
      index.tsx
```

**NativeTabs vs JS Tabs — choose deliberately:**
- `NativeTabs` (SDK 55+): system-native tab bar (Liquid Glass on iOS 26, Material on Android). All screens render eagerly — defer expensive content with `useFocusEffect` + `hasActivated` flag. Android max 5 tabs.
- JS `<Tabs>`: React Navigation's Bottom Tabs. Lazy by default. More customizable. Use `href: null` to hide a route from tab bar while keeping it routable. Use `tabBarHideOnKeyboard: true`.

**Protected routes:**
```tsx
<Stack.Protected guard={isAuthenticated}>
  <Stack.Screen name="dashboard" />
</Stack.Protected>
```
Guard changes trigger automatic redirect. Works for tabs too with `<Tabs.Protected>`. ([Expo docs](https://docs.expo.dev/router/basics/common-navigation-patterns/))

**Bottom sheet modals:**
```tsx
<Stack.Screen
  name="filter"
  options={{
    presentation: 'formSheet',
    sheetAllowedDetents: [0.25, 0.5, 1],
    sheetInitialDetentIndex: 1,
    sheetGrabberVisible: true,
    sheetCornerRadius: 16,
  }}
/>
```
Android: max 3 detents. iOS: unlimited. ([Expo docs](https://docs.expo.dev/router/advanced/modals/))

**Deep linking into nested tab screens:**
```tsx
// In app/(tabs)/feed/_layout.tsx
export const unstable_settings = { initialRouteName: 'index' };
// In navigation:
<Link href="/feed/123" withAnchor>Open Post</Link>
```

**Shared routes across tabs:**
```
app/(feed,search)/users/[username].tsx
```
Accessible from both tabs with separate stacks. On deep link, first group alphabetically wins.

**Stack dismissal:**
- `router.dismiss(count)` — remove N screens
- `router.dismissTo('/path')` — back to specific route
- `router.dismissAll()` — return to stack root
- `router.canDismiss()` — guard before attempting

**iOS 26 / Liquid Glass:** Opt out with `UIDesignRequiresCompatibility` in app config or use `expo-router/js-stack`. Dark mode flash fix: wrap root in `<ThemeProvider value={DarkTheme}>`.

**Floating tab bar content padding** (when `tabBarStyle: { position: 'absolute' }`):
```tsx
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
const tabBarHeight = useBottomTabBarHeight();
// Apply as paddingBottom to scroll content
```

---

### Coverage Gaps

The findings are thin on two things the question explicitly asked about:

1. **Accessibility beyond tap targets and contrast** — screen reader (`accessibilityLabel`, `accessibilityRole`, `accessibilityHint` in React Native), VoiceOver ordering, focus management after modal dismiss, and reduced-motion support were not covered. WCAG 2.2 and Apple's accessibility documentation are the authoritative sources; you should consult those directly.

2. **Nested navigation edge cases** — the question asked about "nested" navigation patterns specifically. Expo-router docs cover tab-within-stack and stack-within-tab, but drawer-within-tab, modal-within-modal, and navigation state persistence across deep links are not fully addressed in the retrieved findings.