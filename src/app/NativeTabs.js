import React, { useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Tabs } from 'react-native-screens';
import { NATIVE_GLASS } from '../components/LiquidGlass.jsx';
import { FolioTheme, useFolioTheme } from '../theme/appearance.js';
import { spacing } from '../theme/tokens.js';
import { NoticeHost } from './DockNotice.js';
import { tabs, tabSymbols } from './Navigation.js';
import { createHold } from './scrollFold.js';
import { selectionBarHeight } from './SelectionBar.js';

export { tabSymbols };

const symbol = name => ({ type: /** @type {'sfSymbol'} */ ('sfSymbol'), name });

/**
 * Reports the bottom inset of the tab on screen: the system bar, its accessory and the home indicator. The page keeps the
 * largest it has had in this shape (`shape`): a bar that minimizes must not shorten the list that is being scrolled.
 * The inset changes all along the bar's own animation, and the page is drawn again only when its room does: a page that
 * rendered at every step would hold the JavaScript thread, and with it the bar, until the end.
 */
function TabInset({ active, shape, onInset, window, children }) {
  const { bottom } = useSafeAreaInsets();
  const [room, setRoom] = useState({ shape, bottom });
  const current = room.shape === shape && room.bottom >= bottom ? room : { shape, bottom };
  if (current !== room) setRoom(current);
  useLayoutEffect(() => {
    if (active) onInset(bottom);
  }, [active, bottom, onInset]);
  // Only this reads the tab's own insets, which change at every step of the bar's animation. The page reads the
  // window's, which do not: otherwise every part of it that knows the insets (each shelf, through useLayout) would
  // render again at each step, and the accessory, which takes its new size on the JavaScript thread, would wait for
  // them in its old place.
  const drawn = useMemo(() => children(current.bottom), [children, current.bottom]);
  return <SafeAreaInsetsContext.Provider value={window}>{drawn}</SafeAreaInsetsContext.Provider>;
}

/** What floats `above` the bar stands on it wherever it is now. Only this follows the bar: the tabs do not render again. */
function OverBar({ inset, above, style, children, ...props }) {
  const bottom = useSyncExternalStore(inset.subscribe, inset.get);
  return <View pointerEvents="box-none" {...props} style={[ui.overlay, style, { bottom: bottom + above }]}>{children}</View>;
}

/**
 * The system tab bar, minimizing on scroll. `hold` is set for a moment to open it (see createOpening), in the middle of a
 * scroll, so it is read here: the tabs and the two mini players of the accessory arrive as they were and do not render
 * again.
 */
function TabHost({ hold, ios, children, ...props }) {
  const { reduceMotion } = useFolioTheme();
  const held = useSyncExternalStore(hold.subscribe, hold.get);
  const minimizes = parseInt(Platform.Version, 10) >= 26;
  const draw = ios.bottomAccessory;
  const accessory = useMemo(() => {
    const drawn = draw && { regular: draw('regular'), inline: draw('inline') };
    return drawn && (environment => drawn[environment]);
  }, [draw]);
  return (
    <Tabs.Host {...props} ios={{ ...ios, bottomAccessory: accessory, tabBarMinimizeBehavior: !minimizes ? undefined : reduceMotion || held ? 'never' : 'onScrollDown' }}>
      {children}
    </Tabs.Host>
  );
}

/**
 * iPhone navigation: the system's own tab bar and nothing drawn over it. On iOS 26 the mini player is the bar's
 * bottom accessory, in the system's glass; before that it floats above the bar. As the page scrolls down the system
 * minimizes its own bar and brings the accessory into it, and scrolling up restores both (see tabScroll.js and
 * scrollReopen). Buscar is the system's search tab: a circle of its own that stays beside the minimized bar.
 *
 * Tab state stays in the listener: `tab` is requested from the native bar, and every selection it reports goes back
 * through `onSelect`, also a repeated tap. `renderTab(id, bottomInset)` draws a tab; `accessory(environment)` the mini
 * player, if any: 'regular' or 'inline' in the system accessory, 'floating' above the bar before iOS 26. `barTheme`
 * is the theme of what floats (the page's own, when it has one) and `bar` what can be done with the songs being chosen.
 */
export function NativeTabs({ tab, visited, onSelect, renderTab, accessory, notice, bar, barTheme, gutter, hold }) {
  const { color, styles } = useFolioTheme();
  const [provenance, setProvenance] = useState(0);
  const windowInsets = useSafeAreaInsets();
  const { bottom } = windowInsets;
  const { width, height } = useWindowDimensions();
  const [barInset] = useState(() => createHold(bottom));
  const [playerHeight, setPlayerHeight] = useState(0);
  const floatingPlayer = Boolean(accessory) && !NATIVE_GLASS;
  const extra = (floatingPlayer ? playerHeight + spacing.xs : 0) + (bar ? selectionBarHeight + spacing.sm : 0);

  const onTabSelected = event => {
    const { selectedScreenKey, provenance: next, isRepeated, actionOrigin } = event.nativeEvent;
    setProvenance(next);
    // A change the listener asked for comes back as a programmatic selection of the current tab: nothing to do.
    if (selectedScreenKey !== tab || (isRepeated && actionOrigin === 'user')) onSelect(selectedScreenKey);
  };

  return (
    <View style={styles.grow}>
      <TabHost hold={hold} navStateRequest={{ selectedScreenKey: tab, baseProvenance: provenance }} rejectStaleNavStateUpdates
        onTabSelected={onTabSelected} colorScheme={barTheme.scheme === 'light' ? 'light' : 'dark'}
        nativeContainerStyle={{ backgroundColor: color.paper }}
        ios={{
          tabBarTintColor: barTheme.color.accent,
          // iOS 27 sets the search tab apart only when asked to.
          prominentScreenKey: 'search',
          bottomAccessory: NATIVE_GLASS && accessory ? accessory : undefined,
        }}>
        {tabs.map(item => (
          <Tabs.Screen key={item.id} screenKey={item.id} title={item.label} tabBarItemAccessibilityLabel={item.label}
            style={{ backgroundColor: color.paper }}
            specialEffects={{ repeatedTabSelection: { popToRoot: false, scrollToTop: true } }}
            ios={{
              role: item.id === 'search' ? 'search' : undefined,
              icon: symbol(tabSymbols[item.id][0]),
              selectedIcon: symbol(tabSymbols[item.id][1]),
              // Screens pad themselves for the status bar and the bar: the system must not inset them again.
              overrideScrollViewContentInsetAdjustmentBehavior: false,
            }}>
            {visited.includes(item.id) ? (
              <SafeAreaProvider style={styles.grow}>
                <TabInset active={item.id === tab} shape={`${width}x${height}:${Boolean(accessory)}`} onInset={barInset.set} window={windowInsets}>
                  {inset => renderTab(item.id, inset + extra)}
                </TabInset>
              </SafeAreaProvider>
            ) : null}
          </Tabs.Screen>
        ))}
      </TabHost>
      <FolioTheme.Provider value={barTheme}>
      {floatingPlayer ? (
        <OverBar inset={barInset} above={spacing.xs} onLayout={event => setPlayerHeight(event.nativeEvent.layout.height)}
          style={{ paddingHorizontal: gutter - 4 }}>
          {accessory('floating')}
        </OverBar>
      ) : null}
      {bar ? (
        <OverBar inset={barInset} above={extra - selectionBarHeight} style={{ paddingHorizontal: gutter - 4 }}>{bar}</OverBar>
      ) : null}
      <OverBar inset={barInset} above={extra + spacing.sm} style={ui.notice}><NoticeHost notice={notice} /></OverBar>
      </FolioTheme.Provider>
    </View>
  );
}

const ui = StyleSheet.create({
  overlay: { position: 'absolute', left: 0, right: 0 },
  notice: { alignItems: 'center' },
});
