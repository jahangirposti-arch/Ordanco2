import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { isLoaded } from 'expo-font';
import { LinearGradient } from 'expo-linear-gradient';
import Animated from 'react-native-reanimated';
import { durations } from '../theme/tokens.js';

/** As long as a page takes to arrive or to leave: its colours and those of the dock over it change together. */
export const glideTime = durations.glide;

/**
 * For a view, a text or an icon whose colours come from the page on screen: they pass from one page's to the next one's
 * instead of jumping. It is a fade, so it stays with Reduce Motion.
 */
export const glide = { transitionProperty: ['color', 'backgroundColor', 'borderColor'], transitionDuration: glideTime, transitionTimingFunction: 'ease-in-out' };

const sets = { ionicons: Ionicons, feather: Feather, material: MaterialCommunityIcons };
const dissolve = { animationName: { from: { opacity: 1 }, to: { opacity: 0 } }, animationDuration: glideTime, animationTimingFunction: 'ease-in-out', animationFillMode: /** @type {'forwards'} */ ('forwards') };

/**
 * An icon whose colour glides, of Ionicons unless `set` says otherwise. It writes the glyph itself: the icons of the
 * library give no text of theirs to animate, and change it for another once their font is there.
 */
export function GlideIcon({ set = 'ionicons', name, size, color, style = undefined }) {
  const icons = /** @type {any} */ (sets[set]);
  const fontFamily = icons.getFontFamily();
  const [ready, setReady] = useState(() => isLoaded(fontFamily));
  useEffect(() => {
    if (ready) return undefined;
    let wanted = true;
    icons.loadFont().then(() => { if (wanted) setReady(true); }).catch(() => {});
    return () => { wanted = false; };
  }, [icons, ready]);
  return (
    <Animated.Text accessible={false} selectable={false} allowFontScaling={false}
      style={[{ fontSize: size, fontFamily, fontWeight: 'normal', fontStyle: 'normal', color }, style, glide]}>
      {ready ? String.fromCodePoint(icons.glyphMap[name]) : ''}
    </Animated.Text>
  );
}

/** A gradient that dissolves into the next one when its colours change. It fills what holds it unless `style` says where it goes. */
export function GlideGradient({ colors, style = StyleSheet.absoluteFill, ...props }) {
  const name = colors.join();
  const [drawn, setDrawn] = useState({ name, colors, before: null });
  if (drawn.name !== name) setDrawn({ name, colors, before: drawn.colors });
  const { before } = drawn;
  useEffect(() => {
    if (!before) return undefined;
    const timer = setTimeout(() => setDrawn(current => ({ ...current, before: null })), glideTime);
    return () => clearTimeout(timer);
  }, [before]);
  return (
    <>
      <LinearGradient pointerEvents="none" {...props} colors={colors} style={style} />
      {before ? <Animated.View key={name} pointerEvents="none" style={[style, dissolve]}>
        <LinearGradient {...props} colors={before} style={StyleSheet.absoluteFill} />
      </Animated.View> : null}
    </>
  );
}
