## Bottom-line recommendation

For a new Expo app on SDK 52+ with New Architecture: **Unistyles 3 for the theming layer, flat `src/components/ui/` file structure, semantic token hierarchy with four layers, and `tailwind-variants` (tv) for component variant logic.** If you are pre-0.78 or on Old Architecture, use NativeWind v4 with a context-based ThemeProvider. Avoid rolling a plain StyleSheet theme manually unless the project is trivially small.

---

## 1. Token structure

Use four explicit layers, in this cascade order:

1. **Primitives** — raw brand colors (e.g. `brandColors.primary = '#3B6FE8'`) and a per-hue 50–900 tint scale (per NativeBase's reference: `primary.50` through `primary.900`). Source: https://docs.nativebase.io/design-tokens
2. **Semantic colors** — named by function, not appearance: `text`, `textSecondary`, `textTertiary`, `background`, `surface`, `surfaceSecondary`, `border`, `borderSecondary`, `tint`. Changing one primitive propagates to every component automatically. Source: https://atomicrobot.com/blog/react-native-white-labeling-part-2/
3. **Mode variants** — each semantic slot has two *explicitly authored* concrete values, one per mode. Dark mode is not color inversion — `surface` in dark mode is a deliberate elevated neutral, not `white` flipped to `black`. Source: https://atomicrobot.com/blog/react-native-white-labeling-part-2/
4. **Layout tokens** — spacing on a base-4/8 scale (4, 8, 12, 16, 20, 24, 32, 48 px); radii as named keys (`xs`, `sm`, `md`, `lg`, `xl`, `full`).

In Unistyles, numeric keys for spacing (`theme.spacing[4]`), named keys for radii (`theme.radii.md`), and nested objects for typography (`theme.typography.fontSize.base`). TypeScript augmentation via `declare module 'react-native-unistyles'` gives full IntelliSense with no separate type file. Source: https://www.ali-sh.com/posts/why-is-unistyles-goated

The `useTheme()` hook (or Unistyles' StyleSheet factory) must return the *resolved* type — every value guaranteed present, no optionals. Input config uses `Partial<>` for client overrides; the output type is fully concrete. Components never null-check tokens. Source: https://atomicrobot.com/blog/react-native-white-labeling-part-2/

---

## 2. Theming approach comparison

| Approach | Re-render cost | Setup complexity | New Arch required | Expo Go | Breakpoints/variants |
|---|---|---|---|---|---|
| Plain StyleSheet | Zero | Zero | No | Yes | None built-in |
| Context-based | High (tree-wide on toggle) | Low | No | Yes | Manual |
| NativeWind v4 | Medium (Babel transform, Provider) | Medium | No | Yes (managed) | Tailwind v3 |
| Unistyles 3 | Near-zero (C++ ShadowTree patch) | Medium | **Yes (0.78+)** | **No** | Named breakpoints + variants |
| Uniwind | Near-zero (Metro only, no Babel) | Low | Yes | No | Tailwind v4 CSS-first |

**Plain StyleSheet.create** is the zero-overhead baseline but provides nothing — no theming, no responsive values, no variants. Any dynamic styling requires manual conditional logic. Source: https://blog.codeminer42.com/modern-approaches-to-styling-react-native-apps/

**Context-based theming** is the zero-dependency fallback. The core tradeoff is well-understood: any context value change re-renders every subscribed component unless you manually memo. It scales poorly with tree depth and subscriber count. Use it only when native modules are off the table. Source: https://blog.codeminer42.com/modern-approaches-to-styling-react-native-apps/

**NativeWind v4** compiles Tailwind classes to `StyleSheet.create` at build time and uses CSS variables for theming. It targets Tailwind v3 (stable); v5 targeting Tailwind v4 is in preview and not yet stable as of mid-2026. Theme switching requires a `ThemeProvider` wrapper, so propagation goes through the React tree. Requires a Babel plugin in every build. Source: https://blog.codeminer42.com/modern-approaches-to-styling-react-native-apps/

**Unistyles 3** is architecturally distinct from all the above. A Babel plugin maps each StyleSheet to up to 16 tracked dependencies (Theme, Breakpoints, Dimensions, Orientation, ColorScheme, ContentSizeCategory, PixelRatio, Insets, FontScale, and more). When any dependency changes, C++ scans a registry, recomputes only affected styles, and writes directly to the Fabric ShadowTree — no JavaScript re-render. Source: https://www.unistyl.es/v3/start/how-unistyles-works/

Critical Unistyles 3 constraints:
- Requires RN 0.78+ and New Architecture (Fabric). Hard requirement, no fallback. Source: https://www.unistyl.es/v3/start/getting-started/
- Requires `react-native-nitro-modules >= 0.35.2` as a peer dep (provides JSI bindings for synchronous C++↔JS calls). Source: https://www.ali-sh.com/posts/why-is-unistyles-goated
- Incompatible with Expo Go — requires a development build.
- Incompatible with RN's `Appearance` module — it reads device color scheme directly. Source: https://www.unistyl.es/v3/guides/theming/
- The `useUnistyles()` hook is explicitly discouraged because it re-renders on any theme change; use the `StyleSheet.create(theme => ({...}))` factory instead. Source: https://www.unistyl.es/v3/guides/theming/
- `adaptiveThemes: true` and `initialTheme` are mutually exclusive — setting both throws at runtime. Source: https://www.unistyl.es/v3/guides/theming/

**Vendor overhead claim to flag:** Unistyles claims < 0.1ms added StyleSheet processing overhead. This appears only in their own README (v3.2.5, May 27, 2026) — no independent benchmark exists in the findings. Treat as a vendor claim. Source: https://github.com/jpudysz/react-native-unistyles

**Adoption risk to flag (single-source observation):** Unistyles is maintained by a single developer (jpudysz), MIT-licensed, ~2.9k GitHub stars as of late May 2026. Not backed by a company. This is a relevant continuity risk for production systems. Source: https://github.com/jpudysz/react-native-unistyles

**Uniwind** (from the Unistyles team, 2025–2026) replaces NativeWind's API surface (`className` props, same ergonomics) but routes through a Metro plugin only — no Babel changes. Vendor benchmarks claim 2.4–3.2x faster render of 2,000+ native views vs NativeWind v4 (81ms vs 197ms on iOS). These are vendor-published, not independently audited. Source: https://uniwind.dev/vs-nativewind

---

## 3. Light/dark and dynamic theming implementation

**Expo setup:** Set `userInterfaceStyle: "automatic"` in `app.json` — it defaults to `"light"` if omitted. On Android bare/dev builds, also install `expo-system-ui` or the property is silently ignored. Source: https://docs.expo.dev/develop/user-interface/color-themes/

**React Native's `useColorScheme()`** subscribes to Appearance module updates, returns `'light'` or `'dark'` (the TypeScript type allows `null` if native module unavailable). Updates on user Settings change, `setColorScheme()` call, or scheduled day/night transitions. Source: https://reactnative.dev/docs/usecolorscheme

**Expo Router Color API** provides type-safe platform-specific namespaces: `Color.android.*` (Material Design 3 static/dynamic) and `Color.ios.*` (UIKit adaptive colors). The docs flag that `useColorScheme()` must be called so React Compiler does not memoize away the re-render on scheme change. Source: https://docs.expo.dev/router/reference/color/

**NativeWind** abstracts platform differences: `Appearance` API on native, `prefers-color-scheme` on web. Persistence across restarts requires a separate storage layer (e.g. AsyncStorage) — NativeWind does not handle it. Source: https://www.nativewind.dev/docs/core-concepts/dark-mode

**Unistyles adaptive theming** requires exactly two themes named `'light'` and `'dark'`, then `adaptiveThemes: true` in `StyleSheet.configure()`. Runtime API: `setTheme(name)` for manual switching, `updateTheme(name, fn)` for live token mutation (useful for user-customizable palettes — if you update the currently active theme, the change applies immediately). Source: https://www.unistyl.es/v3/guides/theming/

---

## 4. Component library architecture

**Directory structure:** Flat `src/components/ui/` with one file per component. The obytes production starter (widely referenced) uses: `button.tsx`, `checkbox.tsx`, `input.tsx`, `text.tsx`, `modal.tsx`, `select.tsx`, `list.tsx`, `image.tsx`, `progress-bar.tsx`, `icons/`. No atoms/molecules/organisms folder split. Separation of concerns is handled by import relationships, not directory nesting. Source: https://starter.obytes.com/ui-and-theme/components/

**Variant management:** Use `tailwind-variants` (`tv()`) rather than switch statements or StyleSheet arrays. Define named slots (`container`, `label`, `input`) and variants (`focused`, `error`, `disabled`) in a single `tv()` call. gluestack-ui uses the same pattern with a typed variant authority (`tva()`). Source: https://starter.obytes.com/ui-and-theme/components/, https://github.com/gluestack/gluestack-ui/blob/main/src/components/ui/button/index.tsx

**Compound component API:** Export components as `Object.assign(CheckboxBase, { Icon, Root, Label })`, enabling `Checkbox.Icon`, `Checkbox.Root`, `Checkbox.Label` at usage sites. This is the Radix UI pattern brought to React Native via gluestack-ui and RN Reusables. Source: https://starter.obytes.com/ui-and-theme/components/

**gluestack-ui's token implementation** (the NativeBase successor): tokens are CSS custom properties via NativeWind's `vars()` function — not JS objects. `config.ts` defines `--color-primary-500: '51 51 51'` for light mode and flips values in a separate dark config exported to the Provider. Typography, outline, and surface colors all follow a 0–950 scale: `--color-typography-*`, `--color-outline-*`, `--color-background-*`. 50+ components in a flat `src/components/ui/` directory. Source: https://github.com/gluestack/gluestack-ui/blob/main/src/components/ui/gluestack-ui-provider/config.ts

**Three-layer hierarchy (one source, flag accordingly):** One documented team uses: (1) token objects, (2) primitive components (`Box`, `Typography`) that accept only `keyof typeof theme.colors`-typed props — no raw pixel values — and (3) composite components assembled from primitives. TypeScript enforcement of token-keyed props prevents ad-hoc styling at usage sites. *Single source only.* Source: https://dev.to/msaadullah/how-i-set-up-design-system-for-my-react-native-projects-for-10x-faster-development-1k8g

**Wrapper pattern:** Wrap third-party primitives rather than using them directly at feature call sites. The obytes starter wraps Shopify FlashList as `List`, expo-image as `Image`, @gorhom/bottom-sheet as `Modal` and `Select`. This insulates the app from library API churn and enforces consistent defaults (e.g. required `EmptyList` state). Source: https://starter.obytes.com/ui-and-theme/components/

**Build-vs-buy:** Start with gluestack-ui (~80% coverage), override its `config.ts` for brand tokens, build custom components only for brand-specific patterns. Building from scratch is not recommended for teams that need to ship. *Medium confidence — comes from gluestack's own team documentation.* Source: https://market.gluestack.io/blog/react-native-design-system

**Density / responsive scaling:** The findings are thin here. One source mentions `moderateScale()` from `react-native-size-matters` to keep spacing proportional across device densities without per-breakpoint media queries; Unistyles named breakpoints (`xs/sm/md/lg/xl/superLarge/tvLike`) handle viewport-width-based responsive values inline in the StyleSheet factory. Neither approach has comparative benchmarks in the findings. If density adaptation for tablets/tvOS is a core requirement, Unistyles' built-in breakpoint system is better documented than `react-native-size-matters`.

---

## What the findings were thin on

- **Density handling** specifically (dp vs px, tvOS, tablet layouts) — findings cover it superficially.
- **Independent performance benchmarks** — all perf numbers (Unistyles overhead, Uniwind render times) are vendor-published.
- **Monorepo / multi-app token sharing** — not covered. The question asks about it implicitly ("how top apps structure component libraries") but no primary source addressed cross-app token distribution.
- **Reactnatively framework** — one medium-confidence mention of a `reactnatively/theme` package path; not enough to recommend it.