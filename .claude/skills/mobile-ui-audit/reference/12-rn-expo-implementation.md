## React Native / Expo UI Best Practices: Decision-Ready Synthesis

### Bottom line

The RN ecosystem has matured to the point where most web/CSS intuitions work — but the defaults are different, the cross-platform gaps are real, and the "obvious" built-ins (built-in SafeAreaView, KeyboardAvoidingView, FlatList, TouchableOpacity) all have better community replacements. Invest in the right primitives once, and the rest of the UI follows naturally.

---

## 1. StyleSheet, Theming, and Typography

**What StyleSheet.create actually does (and doesn't do)**

As of RN 0.71, `StyleSheet.create()` is essentially an identity function — it does not serialize styles to integer IDs or batch them to native. Its value is static TypeScript type-checking against `ViewStyle`/`TextStyle`/`ImageStyle` and reference-stable objects that avoid unnecessary re-renders in `React.memo` trees. Moving styles outside render functions is still the right call, but the reason is preventing object allocation per render — not a native optimization. ([RN docs](https://reactnative.dev/docs/stylesheet))

Useful StyleSheet utilities worth knowing:
- `StyleSheet.compose(base, override)` — merges two styles, returns the non-null one directly if either is falsy (no array allocation). Good for conditional overrides.
- `StyleSheet.absoluteFill` — shorthand for `{position:'absolute', left:0, right:0, top:0, bottom:0}`.
- `StyleSheet.hairlineWidth` — one physical pixel; varies by screen density and may be invisible on scaled simulators.

**Theming architecture**

The three-layer pattern from the Obytes RN starter ([starter.obytes.com](https://starter.obytes.com/ui-and-theme/ui-theming/)) is solid and matches practitioner consensus, though the source is a single community reference rather than official docs:

1. Raw color scales with numeric intensities: `primary[200]`, `charcoal[950]`
2. Semantic tokens per variant: `background`, `text`, `border`, `card`, mapped to those scales
3. A `useSelectedTheme()` hook persisting user choice (light/dark/system) to MMKV

For system dark mode, set `userInterfaceStyle: 'automatic'` in `app.json` and use `useColorScheme()` from react-native. On Android development builds, you also need `expo-system-ui` installed or change events may be suppressed. ([Expo docs](https://docs.expo.dev/develop/user-interface/color-themes/))

The Expo-docs-recommended theming idiom is plain: define separate StyleSheet objects for light and dark, select between them at render time based on `colorScheme`. No runtime style object allocation, no abstraction overhead.

**Fonts**

Two strategies, each with a hard tradeoff:

| Strategy | Works in Expo Go? | Flash of unstyled text? | Dev build required? |
|---|---|---|---|
| `useFonts` hook (runtime) | Yes | Yes — needs SplashScreen guard | No |
| Config plugin (`app.json`) | No | No | Yes |

Canonical `useFonts` pattern:
```js
SplashScreen.preventAutoHideAsync(); // module level, outside component

const [loaded, error] = useFonts({ MyFont: require('./assets/fonts/MyFont.otf') });
useEffect(() => { if (loaded || error) SplashScreen.hideAsync(); }, [loaded, error]);
if (!loaded && !error) return null;
```
([Expo docs](https://docs.expo.dev/develop/user-interface/fonts/))

Cross-platform gotcha: Android uses the **filename** as the font family name; iOS uses the **PostScript name** embedded in the font file. Name your font files to match their PostScript name (check macOS Font Book or fontdrop.info). Mismatch = different family names on each platform.

Include `Ionicons.font` (or equivalent) in the same `useFonts` call, or icons will be invisible on first render.

Variable fonts: not reliably supported. Use static fonts or extract axis configs with fontTools. Prefer OTF over TTF (smaller, renders better in some contexts).

**Typography props**

- `fontWeight` accepts `'100'`–`'900'` on iOS; Android only reliably handles `'normal'` and `'bold'`. Fix: bundle explicit weight files and reference by `fontFamily` name, or `Platform.select()` to `'bold'`.
- `includeFontPadding: false` (Android only, defaults to true) removes baseline padding that causes vertical misalignment inside buttons. Pair with `textAlignVertical: 'center'`.
- `allowFontScaling` defaults to `true`. Use `maxFontSizeMultiplier` (e.g., `1.3`) to cap scaling on display text rather than disabling it entirely.
- `textDecorationColor`, `textDecorationStyle`, `writingDirection` — iOS only, no Android equivalent.
- `textAlign: 'justify'` on Android requires API 26+; silently falls back to `'left'` below that.
- iOS accepts `fontFamily: 'ui-rounded'` etc. to request system font variants (SF Pro Rounded) without hardcoding names. ([RN docs](https://reactnative.dev/docs/text-style-props))

---

## 2. Layout: Flexbox and Safe Areas

**Flexbox defaults that will bite you**

Three CSS defaults that RN changes:

| Property | CSS default | RN default |
|---|---|---|
| `flexDirection` | `row` | `column` |
| `flexShrink` | `1` | `0` |
| `alignContent` | `stretch` | `flex-start` |

The `flex` prop takes a single number, not the CSS shorthand. For granular control use `flexGrow`, `flexShrink`, `flexBasis` as separate props. RN supports `gap`, `rowGap`, and `columnGap` directly on flex containers — use these instead of per-child margin math. ([RN docs](https://reactnative.dev/docs/flexbox))

`alignItems: 'stretch'` (the default) is silently ignored on children that have an explicit width on the cross axis. Remove the fixed dimension to make stretch effective.

**Safe areas**

The built-in `SafeAreaView` from `react-native` is deprecated as of April 2026. Migrate to `react-native-safe-area-context`. ([RN docs](https://reactnative.dev/docs/safeareaview))

Setup: wrap your root in `<SafeAreaProvider>`. In Expo Router, this is included automatically. For modals and RN Navigation stacks, add `SafeAreaProvider` at the root of each modal too — the root-level provider doesn't reach into modal contexts.

Component vs. hook:
- `<SafeAreaView>` is implemented natively on iOS — no async delay when rotating.
- `useSafeAreaInsets()` may show a brief layout flash on rotation, but works fine for static screens.

Never hardcode status bar height — it varies per device (Dynamic Island changes it on iPhone 14 Pro+). ([Expo docs](https://docs.expo.dev/develop/user-interface/safe-areas/))

---

## 3. Lists: ScrollView, FlatList, FlashList

**The decision rule**

- `ScrollView`: under ~20 items or fully static content only. It mounts every child immediately — a 1,000-item ScrollView creates 1,000 native views.
- `FlatList`: medium-to-large dynamic lists. Virtualizes (renders visible + buffer, destroys off-screen). Memory stays bounded.
- `FlashList`: production default for any performance-sensitive list.

**FlashList v2 (2025) specifics**

FlashList v2 is a complete rewrite. Key changes from v1 ([Shopify engineering blog](https://shopify.engineering/flashlist-v2)):
- `estimatedItemSize` prop is gone — uses progressive rendering + `useLayoutEffect` correction loop to measure.
- Up to 50% less blank area while scrolling via native cell recycling rather than destroy/remount.
- All native module dependencies removed (AutoLayoutView is gone). Works via New Architecture synchronous JS measurements.

Critical FlashList idioms ([FlashList docs](https://shopify.github.io/flash-list/docs/usage/)):
- Provide a valid `keyExtractor`. Without it, upward scrolling and layout changes glitch.
- Implement `getItemType` for heterogeneous feeds — keeps same-type cells in the same recycling pool.
- Use `useRecyclingState` (FlashList's hook) instead of `useState` for per-item local state — recycled cells carry stale state from prior items otherwise.
- In `renderItem`, check `target === 'Measurement'` and skip analytics/side effects. FlashList fires `renderItem` an extra time purely to measure.
- Memoization is still required: `React.memo` on the item component + `useCallback` for callbacks. FlashList is not a substitute for memoization.
- **Never benchmark in JS dev mode** — validation overhead is so significant it doesn't reflect production behavior.

---

## 4. Pressable, Animations, and Gestures

**Pressable**

`Pressable` is the correct base for all tappable elements. Key advantages over `TouchableOpacity`:
- `hitSlop` — expands the touch activation zone without changing visual bounds. Use on small targets (icons, chips) to meet the 44pt Apple minimum.
- `pressRetentionOffset` — how far a finger can slide while keeping the press active.
- `android_ripple` — proper Android ripple feedback.

**Important platform idiom**: iOS users expect opacity fade; Android users expect ripple. Using opacity-only everywhere looks wrong on Android. Either use `Platform.OS` to switch, or a thin wrapper component.

**Animated press feedback (the right way)**

Bind Reanimated to `onPressIn`/`onPressOut` — not `onPress`. `onPressIn` fires at touch engagement; `onPress` fires at lift. The user sees no response for the full press duration if you animate on `onPress`. ([guisantos.dev](https://www.guisantos.dev/blog/supercharging-your-pressables-in-react-native))

```js
const pressed = useSharedValue(false);
const animatedStyle = useAnimatedStyle(() => ({
  transform: [{ scale: withTiming(pressed.value ? 0.92 : 1, { duration: 100 }) }]
}));
// In Pressable: onPressIn={() => (pressed.value = true)} onPressOut={() => (pressed.value = false)}
```

This runs entirely on the native UI thread — no JS bridge per frame. The `pressto` package (npm) wraps this pattern as a drop-in if you want to skip the boilerplate.

**Gesture handling (Gesture Handler + Reanimated)**

Pattern for pan/swipe/pinch ([Reanimated docs](https://docs.swmansion.com/react-native-reanimated/docs/3.x/fundamentals/handling-gestures/)):
```js
const gesture = Gesture.Pan()
  .onChange(event => { translateX.value += event.changeX; })
  .onFinalize(event => { translateX.value = withDecay({ velocity: event.velocityX, clamp: [0, MAX] }); });
// Wrap in <GestureDetector gesture={gesture}>
```

`GestureHandlerRootView` must wrap the entire app — not just the screen with gestures. Lower placement breaks cross-subtree gesture interaction.

`withDecay({ clamp: [...] })` is the right call for momentum-based release (fling-to-dismiss, swipeable drawers). It produces iOS-native momentum feel without custom physics.

**Haptics**

Use `expo-haptics`. Match haptic weight to the visual action:
- `impactAsync(Light)` — small UI elements, chip taps
- `impactAsync(Heavy)` — large or destructive actions
- `notificationAsync(Success/Warning/Error)` — task completion states
- `selectionAsync()` — picker/segmented control changes only

iOS disables haptics in Low Power Mode, user Settings, and when camera/dictation runs. Haptics must never be the sole feedback signal — always pair with a visual animation. ([Expo docs](https://docs.expo.dev/versions/latest/sdk/haptics/))

On Android, use `performAndroidHapticsAsync()` (not the old Vibrator API) — it maps to 23 semantic effects that feel native.

Note on timing precision: `expo-haptics` called from JS lags behind UI-thread Reanimated animations because of the bridge round-trip. `react-native-nitro-haptics` solves this by exposing haptic calls as Nitro worklets callable from the UI thread — but it requires New Architecture. This is a single-source finding; verify before adopting in production.

**Haptics only fire on physical devices.** Simulators don't trigger the Taptic Engine. Test timing feel exclusively on device.

---

## 5. iOS-Specific Polish and Common Pitfalls

**Keyboard avoidance**

The built-in `KeyboardAvoidingView` is unreliable. Use `react-native-keyboard-controller` instead — it has cross-platform consistency, a `translate-with-padding` mode for best performance, and auto-detects header/modal offsets. ([keyboard-controller docs](https://kirillzyusko.github.io/react-native-keyboard-controller/docs/api/components/keyboard-avoiding-view))

If you must use the built-in: `behavior='padding'` on iOS, `behavior='height'` on Android. When inside a React Navigation screen, pass `keyboardVerticalOffset={useHeaderHeight()}`.

Critical Reanimated + keyboard bug (iOS): updating React state immediately before a keyboard event (e.g., in `onFocus`) can cause the keyboard-avoidance animation to be skipped entirely, because a React commit blocks Reanimated in the same frame. Fix: enable `DISABLE_COMMIT_PAUSING_MECHANISM` in Reanimated config. (Single source — [keyboard-controller docs](https://kirillzyusko.github.io/react-native-keyboard-controller/docs/api/components/keyboard-avoiding-view); verify against your Reanimated version.)

**Shadows**

iOS and Android use completely different shadow systems:
```js
Platform.select({
  ios: { shadowColor: '#000', shadowOffset: {width: 0, height: 2}, shadowOpacity: 0.15, shadowRadius: 4 },
  android: { elevation: 4 }
})
```

RN 0.77 regression: `elevation` + `borderRadius` on Android produces distorted shadows — shadow renders as if borderRadius is much smaller. Workaround: multiply borderRadius by ~3 when elevation is present. This is a confirmed regression ([issue #48874](https://github.com/facebook/react-native/issues/48874)) — single source, but it's the official tracker.

**Summary of common pitfalls**

| Pitfall | Fix |
|---|---|
| Using built-in `SafeAreaView` | Migrate to `react-native-safe-area-context` |
| `KeyboardAvoidingView` layout jumps | Use `react-native-keyboard-controller` |
| Font weight only works on iOS | Bundle explicit weight files per platform |
| `includeFontPadding` misaligns button text on Android | Set `includeFontPadding: false` on Android |
| Same press feedback on both platforms | Opacity on iOS, ripple on Android |
| `ScrollView` for long lists | Use FlashList |
| `useState` in FlashList `renderItem` | Use `useRecyclingState` |
| Animating on `onPress` instead of `onPressIn` | Bind to `onPressIn`/`onPressOut` |
| Small touch targets without `hitSlop` | Set `hitSlop` on icon buttons and chips |
| Testing FlashList perf in dev mode | Test in release/production mode only |
| Hardcoding status bar height | Use `useSafeAreaInsets()` |
| Font name mismatch iOS vs Android | Name files to match PostScript name |

**Where the findings are thin:** The question asked about Reanimated in depth (e.g., `useAnimatedScrollHandler`, `useAnimatedRef`, shared element transitions) — the findings cover press animation and pan gestures well but don't cover scroll-linked animations or shared element transitions. Consult the [Reanimated 3.x docs](https://docs.swmansion.com/react-native-reanimated/docs/3.x/) directly for those. Similarly, the findings don't cover `react-navigation` + `react-native-screens` native stack interplay, which is another common iOS polish concern.