import React, { createContext, use, useId, useMemo } from 'react';
import { Platform, Pressable, StyleSheet, View, processColor } from 'react-native';
import { GlassContainer, GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedProps, useAnimatedStyle } from 'react-native-reanimated';
import { useFolioTheme } from '../theme/context.js';
import { alpha, blur, corner, durations, motion, optics, throughGlass } from '../theme/tokens.js';
import { GlassMist, GlassPane, GlassStage, glassLevel } from './androidGlass.js';
import { glide, glideTime } from './glide.js';
import { WindowGlass } from './windowGlass.js';

/**
 * Liquid Glass, in one place. Every glass surface of the app is drawn here and nowhere else.
 *
 * - iOS 26+: Apple's own material (GlassView). Nothing is added to it: no border, glow, shadow or gradient. The dock has a
 *   bed behind its own (FoldingDock), so that a piece never is without a ground.
 * - iOS before 26: a smooth semi-opaque surface with a 1 pt border. No blur imitating glass.
 * - Android: our own (modules/folio-glass). The content behind is drawn again in each pane, live, out of focus and bent at the rim as
 *   by a lens (Android 13), or only out of focus (Android 12). Before, a translucent surface.
 * - Windows: the same lens as on Android, made with a filter of the window (windowGlass.web.js).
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
// The window of Windows shows whatever is behind by itself, as iOS does.
const WINDOW_GLASS = Platform.OS === 'web';
const AnimatedGlass = Animated.createAnimatedComponent(GlassView);
const AnimatedPane = GlassPane && Animated.createAnimatedComponent(GlassPane);

/**
 * What glass shows through itself on Android: the names of the contents behind it (GlassTarget), from back to front. Provided
 * around both the content and its chrome.
 * @typedef {{ stages: string[] }} GlassSight
 */
export const GlassTargetContext = createContext(/** @type {GlassSight | null} */ (null));
/** True below a glass surface: what is drawn there is dense, never more glass. */
export const InsideGlassContext = createContext(false);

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

/** A name for a content that glass can show through itself: for the GlassTarget that holds it and for the context of what floats over it. */
export function useGlassTarget() {
  const name = useId();
  return useMemo(() => ({ name, stages: [name] }), [name]);
}

/** What is seen through glass that floats over several contents, from back to front. @param {...(GlassSight | null)} sights @returns {GlassSight} */
export const seenThrough = (...sights) => ({ stages: sights.flatMap(sight => sight?.stages ?? []) });

/**
 * Which material this place of the tree renders: `liquid` (native glass), `surface` (iOS before 26), `lens` (Android 12+ over a
 * content it can show), `window` (Windows), `tinted` (other Android), `solid` (reduced transparency or increased contrast) or
 * `inside` (already within glass).
 */
export function useGlassTier() {
  const { solidSurfaces } = useFolioTheme();
  const target = use(GlassTargetContext);
  const inside = use(InsideGlassContext);
  if (solidSurfaces) return 'solid';
  if (inside) return 'inside';
  if (NATIVE_GLASS) return 'liquid';
  if (Platform.OS === 'ios') return 'surface';
  if (WINDOW_GLASS) return 'window';
  return glassLevel && target?.stages.length ? 'lens' : 'tinted';
}

export function useNativeGlass() {
  return useGlassTier() === 'liquid';
}

/**
 * Whether the glass here looks at the screen by itself, as that of iOS and that of the window do. It then shows nothing behind through a
 * parent that fades, and goes blind for good if one ever did: what holds it only moves, and what fades is what is on it.
 */
export function useSeeingGlass() {
  const tier = useGlassTier();
  return tier === 'liquid' || tier === 'window';
}

/** What fills a row, a field or a group drawn on a pane of glass, over the solid colour it has on a page: a veil that lets the pane be seen. */
export function useWell() {
  const { color, solidSurfaces } = useFolioTheme();
  const onGlass = use(InsideGlassContext) && !solidSurfaces;
  return useMemo(() => (onGlass ? { backgroundColor: color.listFill } : null), [color.listFill, onGlass]);
}

/**
 * The glass of Android as its module takes it: the `optics` of what it is for and the colours of the page it is on. What floats over
 * the pages passes from the colours of one to those of the next one.
 */
function lookOf(name, { color, scheme }, gliding = false) {
  const { veil, ...optic } = optics[name];
  const day = scheme === 'light';
  return {
    ...optic, ...(name === 'drop' ? { hold: 1, limit: 1 } : throughGlass[day ? 'day' : 'night']), day, glide: gliding ? glideTime : 0,
    tint: processColor(alpha(color.glassTint, veil)), rim: processColor(color.glassRim), ground: processColor(color.paper), plain: processColor(color.glass),
  };
}

/** Which of the `optics` a pane is. */
const opticOf = (dense, floating, variant) => (dense ? 'dialog' : floating ? 'floating' : variant === 'clear' ? 'clear' : 'regular');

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
 * `shown` is a shared value from 0 to 1, for glass that appears over the page: that of Windows fades by itself, with its shadow (useSeeingGlass).
 */
export function GlassFill({ radius = 22, interactive = false, role = 'regular', variant = glassRoles[role].variant, tintColor,
  dense = Boolean(glassRoles[role].dense), appear = false, rounded, shown }) {
  const theme = useFolioTheme();
  const { scheme, appScheme, color, highContrast, reduceMotion } = theme;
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
      glassEffectStyle: appear && !reduceMotion ? { style, animate: true, animationDuration: durations.sheet / 1000 } : style,
      colorScheme: /** @type {'light' | 'dark'} */ (light ? 'light' : 'dark'), tintColor: tintColor ?? tint,
    };
    return rounded ? <MovingGlass rounded={rounded} {...material} /> : <GlassView {...material} />;
  }
  // The main action of a page is its colour: there is nothing to see through it.
  if (tier === 'lens' && !tintColor) {
    return <GlassPane pointerEvents="none" style={StyleSheet.absoluteFill} stages={target.stages} radius={radius}
      look={lookOf(opticOf(dense, floating, variant), theme, floating)} />;
  }
  if (tier === 'window' && !tintColor) {
    const { veil, ...optic } = optics[opticOf(dense, floating, variant)];
    return <WindowGlass radius={radius} look={{ ...optic, ...throughGlass[light ? 'day' : 'night'], day: light }} tint={alpha(color.glassTint, veil)} rim={color.glassRim}
      gliding={floating} shown={shown} shadow={shown ? color.glassShadow : undefined} />;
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

/** A drop of glass over a bar on Android: what is under it, the bar and its icons, larger and bent at its rim, as much as it is raised. */
function Drop({ stages, radius, lift }) {
  const theme = useFolioTheme();
  const up = useAnimatedProps(() => ({ lift: lift.get() }));
  return <AnimatedPane pointerEvents="none" style={StyleSheet.absoluteFill} stages={stages} radius={radius} look={lookOf('drop', theme, true)} animatedProps={up} />;
}

/**
 * The lens over the open tab: a drop of clear glass on a bar that is glass already. On iOS 26 it is the system's own, the
 * clear one, with nothing under it; it cannot be in the group of the bar, where it would melt into it. Elsewhere it is
 * drawn: at rest a faint veil, and clear with a bright rim as it is raised (`lift`, a shared value from 0 to 1); on Android, over a
 * bar it can show (GlassTargetContext), it is a true lens. `rounded` is a shared value with its radius, if it changes.
 */
export function CrystalLens({ radius, rounded, lift }) {
  const { scheme, color } = useFolioTheme();
  const target = use(GlassTargetContext);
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
      {tier === 'lens' && target ? <Drop stages={target.stages} radius={corner.round} lift={lift} /> : null}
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
  const { color } = useFolioTheme();
  // What floats casts a shadow, which on iOS 26 is the system's. The glass itself never does: it would be seen through it.
  const tier = useGlassTier();
  const raised = (tier === 'lens' || tier === 'window') && role === 'floating';
  return (
    <View style={[style, { borderRadius: radius, borderCurve: 'continuous', overflow: 'hidden' }, raised && { boxShadow: color.glassShadow }]}>
      <GlassFill radius={radius} interactive={interactive} role={role} variant={variant} tintColor={tintColor} dense={prominent || undefined} appear={appear} rounded={rounded} />
      <InsideGlassContext.Provider value={true}>{children}</InsideGlassContext.Provider>
    </View>
  );
}

const pressing = { transitionProperty: ['opacity', 'transform'], transitionDuration: durations.press, transitionTimingFunction: motion.cssEaseOut };

/**
 * A control made of glass. The Pressable is the parent, so it receives the press; the glass is its first child
 * and answers the finger natively on iOS 26; the content ignores touches so they reach the glass. Native glass
 * gives its own press response, so there is no scale or fade: the parent of glass must stay opaque. Elsewhere the
 * content dims and gives a little under the finger. `contentStyle` lays out the content (centred by default).
 */
export function GlassPressable({ radius, variant, tintColor, style, contentStyle, children, disabled = false, ...pressable }) {
  const { styles, reduceMotion } = useFolioTheme();
  const native = useNativeGlass();
  return (
    <Pressable {...pressable} disabled={disabled}
      style={[style, { borderRadius: radius, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: 'transparent', borderWidth: 0 }]}>
      {({ pressed }) => <>
        <GlassFill radius={radius} interactive={!disabled} variant={variant} tintColor={tintColor} />
        <Animated.View pointerEvents="none" style={[ui.content, contentStyle, !native && { opacity: 1, transform: [{ scale: pressed && !reduceMotion ? .94 : 1 }] },
          (disabled && styles.disabled) || (pressed && !native && styles.pressed), !native && pressing]}>
          <InsideGlassContext.Provider value={true}>{children}</InsideGlassContext.Provider>
        </Animated.View>
      </>}
    </Pressable>
  );
}

/**
 * A content that glass can show through itself, under the name of its `target` (useGlassTarget). On Android 12+ its drawing is kept,
 * and every pane over it draws it again, live; elsewhere it is an ordinary view, because iOS and Windows see the screen on their own.
 * With `through`, a touch on none of its children goes on to what is behind.
 */
export function GlassTarget({ target, style, through = false, children }) {
  const around = use(GlassTargetContext);
  // Glass inside a content never shows it: it would be drawing itself. It can show what is behind them both.
  const beyond = useMemo(() => (around ? { stages: around.stages.filter(name => name !== target.name) } : null), [around, target]);
  if (!GlassStage) return <View pointerEvents={through ? 'box-none' : 'auto'} style={style}>{children}</View>;
  return <GlassStage name={target.name} through={through} style={style}><GlassTargetContext.Provider value={beyond}>{children}</GlassTargetContext.Provider></GlassStage>;
}

/**
 * The page going out of sight under the edge of the screen on Android, little by little out of focus and into its own colour: `foot`
 * for the edge below. What holds it says how tall it is. Where the page cannot be shown it only goes into its colour.
 */
export function EdgeMist({ foot = false, strength = .5 }) {
  const { color, scheme } = useFolioTheme();
  const target = use(GlassTargetContext);
  const tier = useGlassTier();
  if (tier !== 'lens') {
    const shades = /** @type {const} */ ([alpha(color.paper, .94), alpha(color.paper, .7), alpha(color.paper, 0)]);
    return <LinearGradient pointerEvents="none" colors={foot ? [shades[2], shades[1], shades[0]] : shades} locations={foot ? [0, .5, 1] : [0, .5, 1]} style={StyleSheet.absoluteFill} />;
  }
  const day = scheme === 'light';
  const look = { foot, blur: blur.mist, day, ...throughGlass[day ? 'day' : 'night'], tint: processColor(alpha(color.paper, strength)), ground: processColor(color.paper), glide: glideTime };
  return <GlassMist pointerEvents="none" style={StyleSheet.absoluteFill} stages={target?.stages ?? []} look={look} />;
}

const ui = StyleSheet.create({
  content: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
