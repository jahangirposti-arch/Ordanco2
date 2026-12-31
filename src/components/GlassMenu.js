import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { interpolate, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHandlers } from '../app/useHandlers.js';
import { GlassFill, InsideGlassContext, useFolioTheme, useGlassTier, useSeeingGlass } from '../theme/appearance.js';
import { curves, durations, menuSize, springs, type } from '../theme/tokens.js';
import { impact, selection } from './haptics.js';
import { lastPress, menuGutter, menuPlace, menuTurn } from './menuPlace.js';
import { menuGroups, menuMeasure } from './menuShape.js';
import { useOver } from './overlaid.js';

/**
 * @typedef {import('./menuShape.js').MenuItem} MenuItem
 * @typedef {{ title: string, detail?: string, cover: (size: number) => React.ReactNode }} MenuHead what the menu is about
 * @typedef {{ id: number, label: string, head?: MenuHead, quick: MenuItem[], groups: MenuItem[][], at: import('./menuPlace.js').Point | null,
 *   back?: OpenMenu, from?: import('./menuPlace.js').MenuPlace & { width: number }, place?: import('./menuPlace.js').MenuPlace }} OpenMenu
 *   `back` is the menu it was opened from, `from` where the one it takes the place of is, and `place` where it was, for one that is gone back to
 */

/** @type {((update: (menu: OpenMenu | null) => OpenMenu | null) => void) | null} */
let present = null;
let opened = 0;
/** A number that no menu has had. */
const another = () => ++opened;
/** @type {(() => void) | null} */
let dismiss = null;

/**
 * Opens a menu by the finger that asked for it: the only kind of menu there is in the app, whatever it is of. `label` says what it is
 * about, for a screen reader; empty items (a song that has no album) are left out, and a list inside the list is a group of its own.
 *
 * One about a song or a list has it at its `head`, and what is asked for the most of it, `quick`, in up to three keys. On a computer, where
 * a menu is small and beside what it is about, nothing heads it and those are its first rows.
 * @param {string} label @param {import('./menuShape.js').MenuEntries} entries
 * @param {{ head?: MenuHead, quick?: Array<MenuItem | null | undefined | false> }} [about]
 */
export function showMenu(label, entries, { head, quick = [] } = {}) {
  const fast = /** @type {MenuItem[]} */ (quick.filter(Boolean));
  const groups = menuGroups(menuSize.tiles ? entries : [fast, ...entries]);
  if (!present || (!groups.length && !fast.length)) return;
  Keyboard.dismiss();
  impact();
  const menu = { id: another(), label, head: menuSize.tiles ? head : undefined, quick: menuSize.tiles ? fast : [], groups, at: lastPress() };
  present(() => menu);
}

/** Closes the menu, if there is one open, or goes back to the one it came from: Android's way back inside the player asks here first. */
export function closeMenu() {
  if (!dismiss) return false;
  dismiss();
  return true;
}

// How small a menu starts: one that comes out of the finger, and one that takes the place of another, which was that size already.
const starts = { finger: .3, turn: .94 };
// What the keys of a computer look for, to go into a menu and out of it with the arrows (src/desk/DeskTools.js).
const opens = { dataSet: { menuopens: '' } };
const returns = { dataSet: { menuback: '' } };

function MenuRow({ item, height, onChoose, ref = undefined }) {
  const { color, styles } = useFolioTheme();
  const { icon, label, value, hint, items, active = false, chosen = false, destructive = false, disabled = false } = item;
  const tint = destructive ? color.danger : color.ink;
  return (
    <Pressable ref={ref} accessibilityRole="menuitem" accessibilityLabel={value ? `${label}, ${value}` : label} accessibilityHint={hint}
      accessibilityState={{ disabled, selected: active || chosen }} disabled={disabled} onPress={() => onChoose(item)} {...(items ? opens : null)}
      style={({ pressed }) => [ui.row, { height }, pressed && { backgroundColor: color.listFill }, disabled && styles.disabled]}>
      <View style={ui.icon}><Ionicons accessible={false} name={icon} size={menuSize.icon} color={active || chosen ? color.accent : tint} /></View>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} style={[ui.label, { color: tint }]}>{label}</Text>
      {value ? <Text numberOfLines={1} style={[ui.value, { color: color.soft }]}>{value}</Text> : null}
      {chosen ? <Ionicons accessible={false} name="checkmark" size={menuSize.icon - 1} color={color.accent} />
        : items ? <Ionicons accessible={false} name="chevron-forward" size={menuSize.icon - 5} color={color.faint} /> : null}
    </Pressable>
  );
}

/** One of the things that are asked for the most, on a key of its own. */
function QuickKey({ item, height, onChoose, ref = undefined }) {
  const { color, styles } = useFolioTheme();
  const { icon, label, short = label, hint, active = false, disabled = false } = item;
  return (
    <Pressable ref={ref} accessibilityRole="menuitem" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled, selected: active }}
      disabled={disabled} onPress={() => onChoose(item)}
      style={({ pressed }) => [ui.key, { height, backgroundColor: color.listFill }, pressed && { backgroundColor: color.ink + '2B' }, disabled && styles.disabled]}>
      <Ionicons accessible={false} name={icon} size={menuSize.icon} color={active ? color.accent : color.ink} />
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} maxFontSizeMultiplier={1.35} style={[ui.keyLabel, { color: color.ink }]}>{short}</Text>
    </Pressable>
  );
}

/** What the menu is about, at the head of it. */
function Head({ head, height }) {
  const { color } = useFolioTheme();
  const { title, detail, cover } = head;
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={[title, detail].filter(Boolean).join(', ')} style={[ui.head, { height }]}>
      {cover(menuSize.cover)}
      <View style={ui.words}>
        <Text numberOfLines={detail ? 1 : 2} style={[ui.title, { color: color.ink }]}>{title}</Text>
        {detail ? <Text numberOfLines={1} style={[ui.detail, { color: color.soft }]}>{detail}</Text> : null}
      </View>
    </View>
  );
}

function Rule() {
  const { color } = useFolioTheme();
  return <View style={ui.rule}><View style={[ui.line, { backgroundColor: color.lineStrong }]} /></View>;
}

/**
 * The options of a song, an album, a playlist or an artist, over the page they were asked from: a pane of glass that grows
 * out of the finger, with the page dimmed behind. It is drawn in the page and not in a window of its own, so that the
 * glass has the page to bend, and so that a sheet can be opened from it at once.
 *
 * Glass that looks at the screen by itself shows nothing under a parent that fades (useSeeingGlass): there the pane only grows, and what
 * fades is what it holds.
 */
function GlassMenu({ menu, dock, onGone }) {
  const { color, scheme, reduceMotion, highContrast } = useFolioTheme();
  const seeing = useSeeingGlass();
  const lens = useGlassTier() === 'lens';
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { head, quick, groups, back, from } = menu;
  const open = useSharedValue(0);
  const smallest = useSharedValue(from ? starts.turn : starts.finger);
  // One that takes the place of another is there from the first moment, and so is the shade behind it: only what it holds is new.
  const turned = useSharedValue(Boolean(from));
  const leaving = useRef(false);
  const first = useRef(null);
  const scroll = useRef(/** @type {ScrollView | null} */ (null));
  const scale = Math.max(1, screen.fontScale);
  const size = menuMeasure({ head: Boolean(head), quick: quick.length > 0, back: Boolean(back), groups: groups.map(group => group.length) }, menuSize, scale);
  const width = Math.min(screen.width - insets.left - insets.right - menuGutter * 2, Math.round((head || quick.length ? menuSize.wide : menuSize.width) * Math.min(1.35, scale)));
  // Where it opened is where it stays, also if the keyboard was still going down.
  const [place] = useState(() => menu.place ?? (from ? menuTurn(from, { width, height: size.height }, screen, insets)
    : menuPlace(menu.at, { width, height: size.height }, screen, insets, dock, menuSize)));
  const cut = place.height < size.height;

  const [away, setAway] = useState(false);
  useOver(!away);
  const { leave, turn, close, choose } = useHandlers({
    leave: action => {
      if (leaving.current) return;
      leaving.current = true;
      // The page answers again from this moment, and not once the menu has gone.
      setAway(true);
      dismiss = null;
      smallest.set(starts.finger);
      turned.set(false);
      open.set(withTiming(0, { duration: durations.fast, easing: curves.easeOut }, () => { scheduleOnRN(onGone); }));
      action?.();
    },
    /** Another menu in place of this one. */
    turn: next => {
      if (leaving.current) return;
      leaving.current = true;
      selection();
      present?.(() => ({ ...next, id: another(), at: menu.at, from: { ...place, width } }));
    },
    close: () => (back ? turn(back) : leave()),
    choose: item => (item.items ? turn({ label: item.label, quick: [], groups: menuGroups(item.items()), back: { ...menu, place } }) : leave(item.onPress)),
  });
  useEffect(() => {
    open.set(reduceMotion || from ? withTiming(1, { duration: from ? durations.base : durations.fast, easing: curves.easeOut }) : withSpring(1, springs.sheet));
    dismiss = close;
    const goBack = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    // A screen reader goes on from the first option, and one that goes on under its edge says so.
    const settled = setTimeout(() => {
      if (first.current) AccessibilityInfo.sendAccessibilityEvent?.(first.current, 'focus');
      if (cut) scroll.current?.flashScrollIndicators?.();
    }, 260);
    return () => {
      goBack.remove();
      clearTimeout(settled);
      if (dismiss === close) dismiss = null;
    };
  }, [close, cut, from, open, reduceMotion]);

  const dim = useAnimatedStyle(() => ({ opacity: turned.get() ? 1 : Math.min(1, open.get()) }));
  const shown = useDerivedValue(() => (turned.get() ? 1 : interpolate(open.get(), [0, .35], [0, 1], 'clamp')));
  const pane = useAnimatedStyle(() => ({
    opacity: seeing ? 1 : shown.get(),
    transform: [{ scale: reduceMotion ? 1 : interpolate(open.get(), [0, 1], [smallest.get(), 1]) }],
  }));
  const held = useAnimatedStyle(() => ({ opacity: interpolate(open.get(), turned.get() ? [0, .7] : [.25, .8], [0, 1], 'clamp') }));
  const crowned = Boolean(head) || quick.length > 0;

  return (
    <View pointerEvents={away ? 'none' : 'auto'} style={ui.over} accessibilityViewIsModal={!away} onAccessibilityEscape={close}>
      <Animated.View style={[StyleSheet.absoluteFill, menuSize.dims && { backgroundColor: scheme === 'light' ? 'rgba(8, 24, 23, .3)' : 'rgba(0, 0, 0, .56)' }, dim]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar el menú" tabIndex={-1} style={StyleSheet.absoluteFill} onPress={() => leave()} />
      </Animated.View>
      <Animated.View accessibilityRole="menu" accessibilityLabel={menu.label}
        style={[ui.pane, { left: place.left, top: place.top, width, height: place.height, transformOrigin: [place.origin.x, place.origin.y, 0] },
          highContrast && { borderWidth: 1, borderColor: color.faint }, lens && { boxShadow: color.glassShadow }, pane]}>
        <GlassFill role="dialog" radius={menuSize.radius} appear={!from} shown={shown} />
        <InsideGlassContext.Provider value={true}>
          <Animated.View style={[ui.held, held]}>
            <ScrollView ref={scroll} alwaysBounceVertical={false} scrollEnabled={cut} showsVerticalScrollIndicator={cut} persistentScrollbar={cut} indicatorStyle={scheme === 'light' ? 'black' : 'white'}
              contentContainerStyle={[ui.rows, crowned && ui.crowned]} style={ui.fill}>
              {head ? <Head head={head} height={size.words} /> : null}
              {quick.length ? <View style={[ui.keys, head && ui.under]}>
                {quick.map((item, index) => <QuickKey key={item.label} ref={index ? undefined : first} item={item} height={size.tile} onChoose={choose} />)}
              </View> : null}
              {back ? <Pressable ref={first} accessibilityRole="menuitem" accessibilityLabel={`Volver, ${menu.label}`} onPress={close} {...returns}
                style={({ pressed }) => [ui.row, { height: size.row }, pressed && { backgroundColor: color.listFill }]}>
                <View style={ui.icon}><Ionicons accessible={false} name="chevron-back" size={menuSize.icon - 2} color={color.soft} /></View>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} style={[ui.label, ui.strong, { color: color.ink }]}>{menu.label}</Text>
              </Pressable> : null}
              {groups.map((group, at) => (
                <React.Fragment key={at}>
                  {at || crowned || back ? <Rule /> : null}
                  {group.map((item, index) => <MenuRow key={index} ref={at || index || crowned || back ? undefined : first} item={item} height={size.row} onChoose={choose} />)}
                </React.Fragment>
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
  pane: { position: 'absolute', borderRadius: menuSize.radius, borderCurve: 'continuous' },
  // The glass has corners of its own, and a shadow that would be cut with them.
  held: { flex: 1, borderRadius: menuSize.radius, borderCurve: 'continuous', overflow: 'hidden' },
  fill: { flex: 1 },
  rows: { paddingVertical: menuSize.padding },
  crowned: { paddingTop: menuSize.side },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: menuSize.side + 4 },
  words: { flex: 1, gap: 2 },
  title: { ...type.headline },
  detail: { ...type.footnote },
  keys: { flexDirection: 'row', gap: 8, paddingHorizontal: menuSize.side },
  under: { marginTop: menuSize.under },
  // The pane is this far from them: their corners follow its own.
  key: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 2, borderRadius: Math.max(0, menuSize.radius - menuSize.side), borderCurve: 'continuous' },
  // As much as lets the longest of them, "A continuación", be written at the size of the others.
  keyLabel: { ...type.caption, fontSize: 11.5, letterSpacing: -.1, fontWeight: '600', textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: menuSize.gap, paddingStart: menuSize.start, paddingEnd: menuSize.end },
  icon: { width: menuSize.iconBox, alignItems: 'center' },
  label: { flex: 1, fontSize: menuSize.text, lineHeight: menuSize.line, fontWeight: '500' },
  strong: { fontWeight: '700' },
  value: { flexShrink: 1, maxWidth: '38%', fontSize: menuSize.text - 3, lineHeight: menuSize.line },
  rule: { height: menuSize.rule, justifyContent: 'center', paddingHorizontal: Platform.OS === 'web' ? 0 : menuSize.end },
  line: { height: StyleSheet.hairlineWidth },
});
