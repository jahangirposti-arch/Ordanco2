## Gestures, Touch, and Haptics in React Native: Decision-Ready Reference

### Bottom line

44pt/48dp minimum hit areas, 0.5s long-press threshold, `impactAsync` on gesture start, `notificationAsync` on completion, `selectionAsync` for mid-drag thresholds. Use `performAndroidHapticsAsync` on Android instead of the Vibrator API. Never fire haptics from render cycles. Pair every haptic with a visual change — the haptic is a supplement, not the only signal.

---

## Touch Targets and Hit Areas

**Minimums (non-negotiable):**
- iOS: 44×44 pt (https://developer.apple.com/design/tips/)
- Android: 48×48 dp (https://developer.android.com/guide/topics/ui/accessibility/apps)
- WCAG 2.1 AAA: 44×44 CSS px; WCAG 2.2 AA: 24×24 px with no overlapping spacing boundary

**The visual frame must meet the minimum, not just the gesture recognizer.** Deque's axe DevTools for Mobile audits the element's `frame` property directly — a 20pt icon with an expanded gesture recognizer is still a FAIL (https://docs.deque.com/devtools-mobile/2025.7.2/en/ios-touch-target-size/).

**React Native-specific:** Custom `GestureDetector` wrappers and `Button` components render at exactly their visual size. You must explicitly add `minWidth`/`minHeight` or padding to reach 44pt. This is not automatic.

```js
// Correct: pad to hit area minimum
<Pressable style={{ minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' }}>
  <Icon size={20} />
</Pressable>
```

**Spacing:** Maintain at least 8pt between adjacent interactive elements to prevent accidental co-activation (Apple HIG accessibility guidance, https://developer.apple.com/design/human-interface-guidelines/accessibility).

**Zone-dependent precision:** Screen center is most accurate (~7mm / ~20pt natural contact area); bottom is least accurate (~12mm / ~34pt). The 44pt floor is conservative specifically to cover thumb-reach extremes (Hoober research via https://www.smashingmagazine.com/2023/04/accessible-tap-target-sizes-rage-taps-clicks/).

**Anti-patterns:**
- Icon grids where items can't each get ~27×27pt: use a two-step tap (tap opens a selection sheet) rather than cramming direct selection
- Action icons that appear only on long-press in dense list rows: they produce high misclick rates on adjacent rows; use a persistent "Actions" button opening an overlay menu instead

---

## Gesture Thresholds

**Long press:**
- Platform default: 0.5s (500ms), allowable movement 10pt before cancellation — true for both UILongPressGestureRecognizer (https://developer.apple.com/documentation/uikit/uilongpressgesturerecognizer/minimumpressduration) and SwiftUI's `onLongPressGesture` (https://developer.apple.com/documentation/swiftui/view/onlongpressgesture)
- In RNGH: `.minDuration(500)` — you can go 700ms for stricter intent detection. The exact RNGH default is not documented numerically; 500ms is from community examples matching platform defaults (medium confidence, single source: https://blog.logrocket.com/react-native-gesture-handler-tutorial-examples/)

**Pan/drag activation:**
- `minDistance`: points to move before the gesture activates
- `activeOffsetX/Y`: range where movement does NOT activate — `activeOffsetX: [-10, 10]` blocks accidental horizontal pan on a vertical scroll
- `failOffsetX/Y`: movement past this before activation cancels the gesture

**Swipe-to-dismiss heuristic (medium confidence, derived from RNGH docs):** Use `velocityX` in `onEnd`. A fast fling (`velocityX > 800 pts/s`) should complete even with modest translation; a slow drag with `translationX < 40%` screen width should spring back. The 800 pts/s and 40% thresholds are practitioner conventions, not platform specs.

**Conflict resolution in RNGH:**
- Same-component gestures: `Gesture.Simultaneous()` (pan + pinch concurrently), `Gesture.Exclusive()` (first defined wins), `Gesture.Race()` (first to recognize wins, cancels rest)
- Cross-component: `requireToFail(other)`, `block(gestureRef)`, `simultaneousWith(other)`
- Rule: same component → composition hooks; different components → relation properties (https://docs.swmansion.com/react-native-gesture-handler/docs/fundamentals/gesture-composition/)

**System gesture conflicts:** Never cancel or block iOS's edge-swipe-to-go-back gesture without providing an equivalent. Custom navigation that overrides this is a flagged App Store review risk. Also avoid multi-finger gestures that conflict with system-level interactions (Apple HIG, https://developer.apple.com/design/human-interface-guidelines/inputs/touchscreen-gestures/).

---

## Haptic Feedback: When and Which

### The semantic map (iOS, always match semantic not feel)

| Event type | expo-haptics call | iOS maps to |
|---|---|---|
| Physical collision / snap into place | `impactAsync(Medium)` | UIImpactFeedbackGenerator |
| Small UI element tap / toggle / checkbox | `impactAsync(Light)` | UIImpactFeedbackGenerator.light |
| Significant action confirm (delete, submit) | `impactAsync(Heavy)` | UIImpactFeedbackGenerator.heavy |
| Picker value changing mid-scroll | `selectionAsync()` | UISelectionFeedbackGenerator |
| Carousel/segmented control change | `selectionAsync()` | UISelectionFeedbackGenerator |
| Form submit success / login success | `notificationAsync(Success)` | UINotificationFeedbackGenerator.success |
| Validation failure / form error | `notificationAsync(Error)` | UINotificationFeedbackGenerator.error |
| Non-fatal warning outcome | `notificationAsync(Warning)` | UINotificationFeedbackGenerator.warning |
| Long-press recognized | `impactAsync(Heavy)` | UIImpactFeedbackGenerator |
| Pull-to-refresh trigger threshold crossed | `selectionAsync()` once | UISelectionFeedbackGenerator |
| Swipe-to-delete snap point | `selectionAsync()` once | UISelectionFeedbackGenerator |

Sources: Apple HIG (https://developer.apple.com/design/human-interface-guidelines/playing-haptics), expo-haptics docs (https://docs.expo.dev/versions/latest/sdk/haptics/).

### When in the gesture lifecycle to fire

Fire in `onStart` (gesture recognized), not `onBegin` (gesture may still fail). Fire `notificationAsync` in `onEnd` after the action completes. Never fire in `onBegin`.

```js
const longPress = Gesture.LongPress()
  .minDuration(500)
  .onStart(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  });

const pan = Gesture.Pan()
  .activeOffsetX([-10, 10])
  .onUpdate((e) => {
    if (!hasFiredThresholdHaptic && e.translationY > 80) {
      hasFiredThresholdHaptic = true;
      Haptics.selectionAsync();
    }
  })
  .onEnd(() => {
    hasFiredThresholdHaptic = false;
    if (actionCompleted) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  });
```

### Android-specific

Use `performAndroidHapticsAsync()` instead of `impactAsync`/`notificationAsync` on Android. It maps directly to `HapticFeedbackConstants` with no `VIBRATE` permission required. Key semantic types: `Drag_Start`, `Long_Press`, `Toggle_On`, `Toggle_Off`, `Confirm`, `Reject`, `Gesture_Start`, `Gesture_End`, `Segment_Tick` (scrollable increments), `Segment_Frequent_Tick` (dense/soft increments). These are semantically named, not just intensity levels (https://docs.expo.dev/versions/latest/sdk/haptics/).

Do not use `Vibrator.vibrate(long)`, `createOneShot()`, or `createWaveform()` for routine touch feedback — they produce long-ringing buzzy effects especially bad on low-end actuators. Android docs: "given the choice of buzzy haptics or no haptics for touch feedback, choose no haptics" (https://developer.android.com/develop/ui/views/haptics/haptics-principles).

Many budget Android devices use ERM motors that ignore amplitude entirely — custom amplitude parameters have no effect. Use predefined effects (`EFFECT_CLICK`, `EFFECT_TICK`) which are tuned per-device (https://developer.android.com/develop/ui/views/haptics/haptics-apis). Single source for ERM budget-device caveat (newly.app), high confidence claim based on hardware fundamentals.

---

## React Native Setup (required)

```js
// App root — required or gestures silently fail on Android
import { GestureHandlerRootView } from 'react-native-gesture-handler';

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <NavigationContainer>...</NavigationContainer>
    </GestureHandlerRootView>
  );
}
```

- RNGH v3.0.0+ requires React Native 0.82+. v2.x supports RN 0.63–0.79 (https://github.com/software-mansion/react-native-gesture-handler).
- `GestureDetector` requires Reanimated 2+ (`useSharedValue` / `useAnimatedStyle`). The React Native `Animated` API does not work with it.
- Memoize gesture instances with `useMemo` or `useRef` — the same gesture instance cannot be shared across multiple `GestureDetector` components.
- Inside `ScrollView` / `FlatList`, use Touchable components from `react-native-gesture-handler`, not React Native's built-ins.

---

## Anti-Patterns, Consolidated

**Haptics:**
- Firing haptics in a render cycle or `useEffect`. Trigger from event handlers only.
- Reusing one haptic pattern for semantically opposite events (fail = buzz, success = same buzz = confusion). Apple HIG is explicit on this.
- Notification-type haptics (`Success`/`Warning`/`Error`) on micro-interactions like individual field focus. Reserve them for completing full flows.
- Sustained continuous haptics in non-game apps — dilutes meaning and distracts.
- Firing more than ~5–10 per second sustained (medium confidence, single source: newly.app).
- Assuming Android haptic quality matches iPhone — test on representative low-end hardware.

**Touch targets:**
- Relying on gesture recognizer expansion instead of actual frame expansion.
- Dense icon grids with direct single-tap selection below ~27pt per item.
- Inline hover-only action icons in list rows.
- Bottom nav bars exceeding five items (forces gesture disambiguation failures near the home indicator).

**Gestures:**
- Overriding iOS edge-swipe-back without an equivalent.
- Sharing a single gesture instance across multiple `GestureDetector` components.
- Using JS-thread callbacks (`.runOnJS(true)`) when native-thread performance is needed.

---

## Silent Failure Conditions (design around these)

iOS Taptic Engine auto-disables in: Low Power Mode, `Settings > Sounds & Haptics` off, Camera active, Dictation active. expo-haptics calls silently no-op — no error thrown. Design every haptic-accompanied state change to also communicate visually; haptics are enhancement only (https://docs.expo.dev/versions/latest/sdk/haptics/).

Android: Haptic feedback constants used via `performAndroidHapticsAsync` respect the system haptic feedback setting and require no `VIBRATE` permission.

---

## What the findings were thin on

- Pull-to-refresh threshold distance: the 80–100pt figure cited is a practitioner convention from RNGH docs context, not a platform specification. Apple and Google do not specify a numeric distance threshold for pull-to-refresh.
- Swipe velocity thresholds (800 pts/s, 40% width): practitioner conventions, not HIG/Material specs.
- The RNGH `LongPress` numeric default is not documented in RNGH's own docs; 500ms is inferred from matching platform defaults, confirmed by community sources only (medium confidence).
- Android haptic-strength scaling rules (frequency of interaction → haptic intensity) are documented in principle at https://developer.android.com/develop/ui/views/haptics/haptics-principles but no numeric boundaries are given.