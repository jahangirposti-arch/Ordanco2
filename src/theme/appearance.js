import { useEffect, useState } from 'react';
import { AccessibilityInfo, Appearance, Platform, useColorScheme } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { palettes, schemeFor } from './tokens.js';

export { palettes };
export { FolioTheme, useFolioTheme } from './context.js';
// The glass engine lives in components/LiquidGlass.jsx; these names stay available here for existing screens.
export {
  CrystalLens, EdgeMist, GlassFill, GlassGroup, GlassPressable, GlassSurface, GlassTarget, GlassTargetContext, InsideGlassContext, ListFill,
  NATIVE_GLASS, glassRoles, seenThrough, useGlassTarget, useGlassTier, useNativeGlass, useSeeingGlass, useWell,
} from '../components/LiquidGlass.jsx';

/**
 * Resolve the visual scheme and the accessibility settings that change rendering. The theme that follows the system is, while this is
 * dark, the one that was chosen for it (`nightTheme`).
 * `asked` is what the listener asks for inside the app even when the system does not (Ajustes › Accesibilidad).
 * @param {string} preference @param {{ nightTheme?: string, reduceMotion?: boolean, reduceTransparency?: boolean, highContrast?: boolean }} [asked]
 */
export function useAppearance(preference, asked = {}) {
  const system = useColorScheme();
  const followsSystem = preference === 'system' || !palettes[preference];
  const scheme = schemeFor(preference, system, asked.nightTheme);
  const nativeScheme = followsSystem ? 'auto' : scheme === 'light' ? 'light' : 'dark';
  const initialReduceMotion = useReducedMotion();
  const [systemReduceMotion, setReduceMotion] = useState(initialReduceMotion);
  const [systemReduceTransparency, setReduceTransparency] = useState(false);
  const [systemHighContrast, setHighContrast] = useState(false);
  const [screenReaderEnabled, setScreenReaderEnabled] = useState(false);

  useEffect(() => {
    // The native glass container inherits the window appearance, including inside modals.
    if (Platform.OS === 'ios') Appearance.setColorScheme(nativeScheme);
  }, [nativeScheme]);

  useEffect(() => {
    const subscriptions = [];
    let active = true;
    function subscribe(event, read, set) {
      let reported = false;
      const subscription = AccessibilityInfo.addEventListener(event, value => {
        reported = true;
        if (active) set(value);
      });
      subscriptions.push(subscription);
      read().then(value => { if (active && !reported) set(value); }).catch(() => {});
    }
    if (Platform.OS !== 'web') {
      subscribe('reduceMotionChanged', () => AccessibilityInfo.isReduceMotionEnabled(), setReduceMotion);
      subscribe('screenReaderChanged', () => AccessibilityInfo.isScreenReaderEnabled(), setScreenReaderEnabled);
    }
    if (Platform.OS === 'ios') {
      subscribe('reduceTransparencyChanged', () => AccessibilityInfo.isReduceTransparencyEnabled(), setReduceTransparency);
      subscribe('darkerSystemColorsChanged', () => AccessibilityInfo.isDarkerSystemColorsEnabled(), setHighContrast);
    } else if (Platform.OS === 'android') {
      subscribe('highTextContrastChanged', () => AccessibilityInfo.isHighTextContrastEnabled(), setHighContrast);
    }
    const media = Platform.OS === 'web' ? globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') : null;
    const onWebMotion = event => setReduceMotion(event.matches);
    media?.addEventListener?.('change', onWebMotion);
    return () => {
      active = false;
      subscriptions.forEach(subscription => subscription?.remove());
      media?.removeEventListener?.('change', onWebMotion);
    };
  }, []);

  const reduceTransparency = systemReduceTransparency || asked.reduceTransparency === true;
  const highContrast = systemHighContrast || asked.highContrast === true;
  return {
    scheme,
    reduceMotion: systemReduceMotion || asked.reduceMotion === true,
    systemReduceMotion,
    systemReduceTransparency,
    systemHighContrast,
    solidSurfaces: reduceTransparency || highContrast,
    highContrast,
    screenReaderEnabled,
  };
}
