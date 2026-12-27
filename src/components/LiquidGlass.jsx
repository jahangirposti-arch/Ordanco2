import React, { createContext, use } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { BlurTargetView, BlurView } from 'expo-blur';
import { GlassContainer, GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useFolioTheme } from '../theme/context.js';
import { blur } from '../theme/tokens.js';
import { glide } from './glide.js';

/**
 * Liquid Glass, in one place. Every glass surface of the app is drawn here and nowhere else.
 *
 * - iOS 26+: Apple's own material (GlassView). Nothing is added to it: no border, glow, shadow or gradient. The dock has a
 *   bed behind its own (FoldingDock), so that a piece never is without a ground.
 * - iOS before 26: a smooth semi-opaque surface with a 1 pt border. No blur imitating glass.
 * - Android: a live blur of the content behind (Android 12+) or a translucent surface.
 * - Windows: the same live blur.
 * - Reduce Transparency or Increase Contrast: an opaque surface, on every platform.
 *
 * Glass never samples glass: a surface inside glass (InsideGlassContext) becomes a dense ListFill instead.
 */
function detectNativeGlass() {
  try {
    return Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
  } catch {
    return false;
  }
}

export const NATIVE_GLASS = detectNativeGlass();
const ANDROID_BLUR = Platform.OS === 'android' && Number(Platform.Version) >= 31;
// The window of Windows blurs whatever is behind by itself, as iOS does.
const WINDOW_BLUR = Platform.OS === 'web';
const AnimatedGlass = Animated.createAnimatedComponent(GlassView);

/** A ref to the content that floating glass blurs on Android. Provided around both the content and its chrome. */
export const GlassTargetContext = createContext(null);
/** True below a glass surface, and "sheet" in a page sheet of the system: what is drawn there is dense, never more glass. */
export const InsideGlassContext = createContext(/** @type {boolean | 'sheet'} */ (false));

/**
 * The materials of the app, by what they are for. A surface asks for one by name (`role`) instead of adjusting the glass
 * itself. The two that are not here are not asked for: inside glass everything becomes the subtle ListFill, and Reduce
 * Transparency or Increase Contrast turn every role into the solid surface.
 *
 * - regular: controls and cards of a page (header buttons, search field).
 * - clear: small controls straight over artwork, which stays the protagonist.
 * - tinted: the one main action of a page; it needs a `tintColor`.
 * - floating: what stays still while the page scrolls under it (tab bar, mini player). Where the material cannot blur, it
 *   is all but opaque, so a title passing below never mixes with its labels.
 * - dialog: sheets, popovers and bars with text to read (the selection bar). Opaque where the material cannot blur.
 *
 * @type {Readonly<Record<string, { variant: 'regular' | 'clear', dense?: boolean, floating?: boolean }>>}
 */
export const glassRoles = Object.freeze({
  regular: { variant: 'regular' },
  clear: { variant: 'clear' },
  tinted: { variant: 'regular' },
  floating: { variant: 'regular', floating: true },
  dialog: { variant: 'regular', dense: true },
});

function hasTarget(target) {
  return Boolean(target) && typeof target === 'object' && 'current' in target;
}

/**
 * Which material this place of the tree renders: `liquid` (native glass), `surface` (iOS before 26),
 * `blur` (Windows, and Android 12+ over a blur target), `tinted` (other Android), `solid` (reduced transparency or increased
 * contrast) or `inside` (already within glass).
 */
export function useGlassTier() {
  const { solidSurfaces } = useFolioTheme();
  const target = use(GlassTargetContext);
  const inside = use(InsideGlassContext);
  if (solidSurfaces) return 'solid';
  if (inside) return 'inside';
  if (NATIVE_GLASS) return 'liquid';
  if (Platform.OS === 'ios') return 'surface';
  return WINDOW_BLUR || (ANDROID_BLUR && hasTarget(target)) ? 'blur' : 'tinted';
}

export function useNativeGlass() {
  return useGlassTier() === 'liquid';
}

/**
 * Whether this is drawn on a pane of native glass: its groups and rows are then translucent wells, so the glass shows
 * through them. A system page sheet (`"sheet"` in the context) is opaque, and keeps solid rows.
 */
export function useOnGlass() {
  const { solidSurfaces } = useFolioTheme();
  return use(InsideGlassContext) === true && NATIVE_GLASS && !solidSurfaces;
}

/** Native glass that changes size: its corners follow `rounded`, a shared value, as it does not make them smaller by itself. */
function MovingGlass({ rounded, style, ...props }) {
  const corners = useAnimatedStyle(() => ({ borderRadius: rounded.get() }));
  return <AnimatedGlass {...props} style={[style, corners]} />;
}

/**
 * The material layer. It fills its parent (which clips it with the same radius) and goes as the parent's first
 * child, under the content. `interactive` lets the native glass answer the finger: the content above it must then
 * ignore touches (pointerEvents="none") so the touch reaches the glass and bubbles to the parent Pressable.
 * `rounded` is a shared value with the radius, for glass that changes size. `role` names the material (see glassRoles); `variant` is Apple's `regular` or `clear` (controls over artwork); `dense` tints it for dialogs with paragraphs.
 */
export function GlassFill({ radius = 22, interactive = false, role = 'regular', variant = glassRoles[role].variant, tintColor,
  dense = Boolean(glassRoles[role].dense), appear = false, rounded }) {
  const { scheme, appScheme, color, highContrast, reduceMotion } = useFolioTheme();
  const target = use(GlassTargetContext);
  const tier = useGlassTier();
  const light = scheme === 'light';
  // What floats over the pages takes the colours of each one: it passes from one's to the next one's.
  const { floating } = glassRoles[role];
  const Layer = floating ? Animated.View : View;
  const shape = [StyleSheet.absoluteFill, { borderRadius: radius, borderCurve: /** @type {'continuous'} */ ('continuous'), overflow: /** @type {'hidden'} */ ('hidden') }];
  if (tier === 'inside') return <ListFill radius={radius} />;
  if (tier === 'liquid') {
    const style = variant === 'clear' && !dense ? 'clear' : 'regular';
    // Glass in a group takes the appearance of the window, whatever its own is: over a dark page of a light app it is its tint
    // that makes the dock as dark as it is by night.
    const tint = dense ? color.glassDense : floating && !light && appScheme === 'light' ? color.glassVeil : undefined;
    const material = {
      pointerEvents: /** @type {'auto' | 'none'} */ (interactive ? 'auto' : 'none'), style: shape, isInteractive: interactive,
      glassEffectStyle: appear && !reduceMotion ? { style, animate: true, animationDuration: 0.35 } : style,
      colorScheme: /** @type {'light' | 'dark'} */ (light ? 'light' : 'dark'), tintColor: tintColor ?? tint,
    };
    return rounded ? <MovingGlass rounded={rounded} {...material} /> : <GlassView {...material} />;
  }
  if (tier === 'blur') {
    return (
      <View pointerEvents="none" style={[shape, { borderWidth: StyleSheet.hairlineWidth, borderColor: color.glassEdge }]}>
        <BlurView blurTarget={target} blurMethod="dimezisBlurViewSdk31Plus" blurReductionFactor={2.5}
          intensity={dense ? blur.sheet : variant === 'clear' ? blur.clear : blur.chrome} tint={light ? 'light' : 'dark'}
          style={StyleSheet.absoluteFill} />
        <Layer style={[StyleSheet.absoluteFill, { backgroundColor: tintColor ?? (variant === 'clear' && !dense ? color.glassClearVeil : color.glassVeil) }, floating && glide]} />
      </View>
    );
  }
  const solid = tier === 'solid';
  // A dialog that cannot blur what is behind it is opaque: text under its text would show through.
  const opaque = solid || dense;
  const background = tintColor ?? (opaque ? (light ? color.elevated : color.wash)
    : floating ? color.glass : color.glassSurface);
  const edge = tintColor ?? (solid ? (highContrast ? color.faint : color.lineStrong) : color.glassStroke);
  return <Layer pointerEvents="none" style={[shape, { backgroundColor: background, borderWidth: 1, borderColor: edge }, floating && glide]} />;
}

// Where the system has no glass, how light bends in a drop of it, by day and by night: clear in the middle, a bright line at the
// rim, brighter where the light comes in and where it goes out, and the shadow of what is over the bar. `still` is what it has at
// rest, never one flat colour.
const crystal = {
  light: { still: /** @type {const} */ (['rgba(10, 36, 35, .075)', 'rgba(10, 36, 35, .02)', 'rgba(10, 36, 35, .05)']), boxShadow: 'inset 0 0 0 .75px rgba(255, 255, 255, .85), inset 0 1.5px 1.5px rgba(255, 255, 255, 1), inset 0 -1.5px 1.5px rgba(255, 255, 255, .9), inset 0 0 9px rgba(10, 36, 35, .13), 0 3px 12px rgba(10, 36, 35, .2)' },
  dark: { still: /** @type {const} */ (['rgba(255, 255, 255, .12)', 'rgba(255, 255, 255, .035)', 'rgba(255, 255, 255, .08)']), boxShadow: 'inset 0 0 0 .75px rgba(255, 255, 255, .2), inset 0 1.5px 1.5px rgba(255, 255, 255, .6), inset 0 -1.5px 1.5px rgba(255, 255, 255, .32), inset 0 0 9px rgba(255, 255, 255, .12), 0 3px 14px rgba(0, 0, 0, .42)' },
};

/**
 * The lens over the open tab: a drop of clear glass on a bar that is glass already. On iOS 26 it is the system's own, the
 * clear one, with nothing under it; it cannot be in the group of the bar, where it would melt into it. Elsewhere it is
 * drawn: at rest a faint veil, and clear with a bright rim as it is raised (`lift`, a shared value from 0 to 1). `rounded` is a shared value with its radius, if it changes.
 */
export function CrystalLens({ radius, rounded, lift }) {
  const { scheme, color } = useFolioTheme();
  const tier = useGlassTier();
  const corners = useAnimatedStyle(() => ({ borderRadius: rounded ? rounded.get() : radius }));
  const raised = useAnimatedStyle(() => ({ opacity: lift.get() }));
  const lowered = useAnimatedStyle(() => ({ opacity: 1 - lift.get() * .8 }));
  const light = scheme === 'light';
  const { still, boxShadow } = crystal[light ? 'light' : 'dark'];
  const shape = [StyleSheet.absoluteFill, { borderCurve: /** @type {'continuous'} */ ('continuous') }];
  const glass = { pointerEvents: /** @type {'none'} */ ('none'), glassEffectStyle: /** @type {'clear'} */ ('clear'), colorScheme: /** @type {'light' | 'dark'} */ (light ? 'light' : 'dark') };
  if (tier === 'solid') return <Animated.View pointerEvents="none" style={[shape, { backgroundColor: color.listFill, borderWidth: 1, borderColor: color.faint }, corners]} />;
  if (tier === 'liquid') return rounded ? <MovingGlass rounded={rounded} {...glass} style={shape} /> : <GlassView {...glass} style={[shape, { borderRadius: radius }]} />;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[shape, { overflow: 'hidden' }, corners, lowered]}><LinearGradient colors={still} locations={[0, .55, 1]} style={StyleSheet.absoluteFill} /></Animated.View>
      <Animated.View style={[shape, /** @type {any} */ ({ boxShadow }), corners, raised]} />
    </View>
  );
}

/** The dense fill of a row or well inside a glass card: never glass on glass. */
export function ListFill({ radius = 12 }) {
  const { color } = useFolioTheme();
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, borderCurve: 'continuous', backgroundColor: color.listFill }]} />;
}

/**
 * Glass controls that sit together share one native container on iOS 26, so their glass blends and merges and no
 * pane ever samples another. Elsewhere it is an ordinary view.
 */
export function GlassGroup({ children, style, spacing }) {
  if (useNativeGlass()) {
    return <GlassContainer pointerEvents="box-none" style={style} spacing={spacing}>{children}</GlassContainer>;
  }
  return <View pointerEvents="box-none" style={style}>{children}</View>;
}

/**
 * A card or panel of glass that is not itself a control: GlassFill under its content. Whatever is inside draws
 * dense surfaces instead of more glass. `prominent` makes a denser pane for dialogs and popovers with text.
 */
export function GlassSurface({ children, style, radius = 22, interactive = false, tintColor, prominent = false, appear = false,
  role = prominent ? 'dialog' : 'regular', variant, rounded }) {
  return (
    <View style={[style, { borderRadius: radius, borderCurve: 'continuous', overflow: 'hidden' }]}>
      <GlassFill radius={radius} interactive={interactive} role={role} variant={variant} tintColor={tintColor} dense={prominent || undefined} appear={appear} rounded={rounded} />
      <InsideGlassContext.Provider value={true}>{children}</InsideGlassContext.Provider>
    </View>
  );
}

/**
 * A control made of glass. The Pressable is the parent, so it receives the press; the glass is its first child
 * and answers the finger natively on iOS 26; the content ignores touches so they reach the glass. Native glass
 * gives its own press response, so there is no scale or fade: the parent of glass must stay opaque. Elsewhere the
 * content dims while pressed. `contentStyle` lays out the content (centred by default).
 */
export function GlassPressable({ radius, variant, tintColor, style, contentStyle, children, disabled = false, ...pressable }) {
  const { styles } = useFolioTheme();
  const native = useNativeGlass();
  return (
    <Pressable {...pressable} disabled={disabled}
      style={[style, { borderRadius: radius, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: 'transparent', borderWidth: 0 }]}>
      {({ pressed }) => <>
        <GlassFill radius={radius} interactive={!disabled} variant={variant} tintColor={tintColor} />
        <View pointerEvents="none" style={[ui.content, contentStyle, (disabled && styles.disabled) || (pressed && !native && styles.pressed)]}>
          <InsideGlassContext.Provider value={true}>{children}</InsideGlassContext.Provider>
        </View>
      </>}
    </Pressable>
  );
}

/**
 * The content behind floating glass. On Android 12+ it is a blur target the glass samples live; elsewhere it is an
 * ordinary view, because iOS materials sample the screen on their own.
 */
export function GlassTarget({ targetRef, style, children }) {
  // Glass inside the target must never sample it: a blur that contains itself crashes the render thread.
  const content = <GlassTargetContext.Provider value={null}>{children}</GlassTargetContext.Provider>;
  if (ANDROID_BLUR) return <BlurTargetView ref={targetRef} style={style}>{content}</BlurTargetView>;
  return <View style={style}>{content}</View>;
}

const ui = StyleSheet.create({
  content: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
