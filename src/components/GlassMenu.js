import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, Keyboard, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GlassFill, InsideGlassContext, useFolioTheme, useNativeGlass } from '../theme/appearance.js';
import { curves, durations, menuSize } from '../theme/tokens.js';
import { impact } from './haptics.js';
import { lastPress, menuGutter, menuPlace } from './menuPlace.js';

/**
 * @typedef {{ icon: string, label: string, onPress: () => void, hint?: string, active?: boolean, destructive?: boolean, disabled?: boolean }} MenuItem
 *   `icon` is one of Ionicons
 * @typedef {{ id: number, label: string, items: MenuItem[], at: import('./menuPlace.js').Point | null }} OpenMenu
 */

/** @type {((update: (menu: OpenMenu | null) => OpenMenu | null) => void) | null} */
let present = null;
let opened = 0;
/** @type {(() => void) | null} */
let dismiss = null;

/**
 * Opens a menu by the finger that asked for it. `label` says what it is about, for a screen reader; empty items (a song
 * that cannot be shared) are left out.
 * @param {string} label @param {Array<MenuItem | null | undefined | false>} items
 */
export function showMenu(label, items) {
  const rows = /** @type {MenuItem[]} */ (items.filter(Boolean));
  if (!present || !rows.length) return;
  Keyboard.dismiss();
  impact();
  const menu = { id: ++opened, label, items: rows, at: lastPress() };
  present(() => menu);
}

/** Closes the menu, if there is one open: Android's way back inside the player asks here first. */
export function closeMenu() {
  if (!dismiss) return false;
  dismiss();
  return true;
}

const { row: rowHeight, padding: rowsPadding, width: paneWidth, radius } = menuSize;
const opening = { duration: 340, dampingRatio: .78 };

function MenuRow({ item, height, onChoose }) {
  const { color, styles } = useFolioTheme();
  const { icon, label, hint, active = false, destructive = false, disabled = false } = item;
  const tint = destructive ? color.danger : color.ink;
  return (
    <Pressable accessibilityRole="menuitem" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled, selected: active }}
      disabled={disabled} onPress={() => onChoose(item)}
      style={({ pressed }) => [ui.row, { height }, pressed && { backgroundColor: color.listFill }, disabled && styles.disabled]}>
      <View style={ui.icon}><Ionicons accessible={false} name={icon} size={menuSize.icon} color={active ? color.accent : tint} /></View>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} style={[ui.label, { color: tint }]}>{label}</Text>
    </Pressable>
  );
}

/**
 * The options of a song, an album, a playlist or an artist, over the page they were asked from: a pane of glass that grows
 * out of the finger, with the page dimmed behind. It is drawn in the page and not in a window of its own, so that the
 * glass has the page to bend, and so that a sheet can be opened from it at once.
 *
 * Native glass is not drawn under a parent that fades: there the pane only grows, and what fades is what it holds.
 */
function GlassMenu({ menu, dock, onGone }) {
  const { color, scheme, reduceMotion, highContrast } = useFolioTheme();
  const native = useNativeGlass();
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const open = useSharedValue(0);
  const leaving = useRef(false);
  const first = useRef(null);
  const scale = Math.max(1, screen.fontScale);
  const height = Math.round(rowHeight * Math.min(1.7, scale));
  const width = Math.min(screen.width - insets.left - insets.right - menuGutter * 2, Math.round(paneWidth * Math.min(1.35, scale)));
  // Where it opened is where it stays, also if the keyboard was still going down.
  const [place] = useState(() => menuPlace(menu.at, { width, height: height * menu.items.length + rowsPadding * 2 }, screen, insets, dock, menuSize));

  const [leave] = useState(() => action => {
    if (leaving.current) return;
    leaving.current = true;
    dismiss = null;
    open.set(withTiming(0, { duration: durations.fast, easing: curves.easeOut }, () => { scheduleOnRN(onGone); }));
    action?.();
  });
  useEffect(() => {
    open.set(reduceMotion ? withTiming(1, { duration: durations.fast }) : withSpring(1, opening));
    const close = () => leave();
    dismiss = close;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    // A screen reader goes on from the first option.
    const focus = setTimeout(() => { if (first.current) AccessibilityInfo.sendAccessibilityEvent?.(first.current, 'focus'); }, 260);
    return () => {
      back.remove();
      clearTimeout(focus);
      if (dismiss === close) dismiss = null;
    };
  }, [leave, open, reduceMotion]);

  const dim = useAnimatedStyle(() => ({ opacity: Math.min(1, open.get()) }));
  const pane = useAnimatedStyle(() => ({
    opacity: native ? 1 : interpolate(open.get(), [0, .35], [0, 1], 'clamp'),
    transform: [{ scale: reduceMotion ? 1 : interpolate(open.get(), [0, 1], [.3, 1]) }],
  }));
  const rows = useAnimatedStyle(() => ({ opacity: interpolate(open.get(), [.25, .8], [0, 1], 'clamp') }));

  return (
    <View style={ui.over} accessibilityViewIsModal onAccessibilityEscape={() => leave()}>
      <Animated.View style={[StyleSheet.absoluteFill, menuSize.dims && { backgroundColor: scheme === 'light' ? 'rgba(8, 24, 23, .3)' : 'rgba(0, 0, 0, .56)' }, dim]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar el menú" tabIndex={-1} style={StyleSheet.absoluteFill} onPress={() => leave()} />
      </Animated.View>
      <Animated.View accessibilityRole="menu" accessibilityLabel={menu.label}
        style={[ui.pane, { left: place.left, top: place.top, width, height: place.height, transformOrigin: [place.origin.x, place.origin.y, 0] },
          highContrast && { borderWidth: 1, borderColor: color.faint }, pane]}>
        <GlassFill role="dialog" radius={radius} appear />
        <InsideGlassContext.Provider value={true}>
          <Animated.View style={[ui.fill, rows]}>
            <ScrollView alwaysBounceVertical={false} showsVerticalScrollIndicator={false} contentContainerStyle={ui.rows} style={ui.fill}>
              {menu.items.map((item, index) => (
                <View key={item.label} ref={index ? undefined : first} collapsable={false}>
                  <MenuRow item={item} height={height} onChoose={chosen => leave(chosen.onPress)} />
                </View>
              ))}
            </ScrollView>
          </Animated.View>
        </InsideGlassContext.Provider>
      </Animated.View>
    </View>
  );
}

/** Where the menus of `showMenu` appear. Drawn over the page and its dock, `dock` points tall, or over the player while it is open. */
export function MenuHost({ dock = 0 }) {
  const [menu, setMenu] = useState(/** @type {OpenMenu | null} */ (null));
  useEffect(() => {
    present = setMenu;
    return () => { if (present === setMenu) present = null; };
  }, []);
  if (!menu) return null;
  return <GlassMenu key={menu.id} menu={menu} dock={dock} onGone={() => setMenu(current => (current?.id === menu.id ? null : current))} />;
}

const ui = StyleSheet.create({
  // The dock (2) and the shade of the status bar (3) rise over their parents to where this is: it has to be over them.
  over: { ...StyleSheet.absoluteFill, zIndex: 4 },
  pane: { position: 'absolute', borderRadius: radius, borderCurve: 'continuous', overflow: 'hidden' },
  fill: { flex: 1 },
  rows: { paddingVertical: rowsPadding },
  row: { flexDirection: 'row', alignItems: 'center', gap: menuSize.gap, paddingStart: menuSize.start, paddingEnd: menuSize.end },
  icon: { width: menuSize.iconBox, alignItems: 'center' },
  label: { flex: 1, fontSize: menuSize.text, lineHeight: menuSize.line, fontWeight: '500' },
});
