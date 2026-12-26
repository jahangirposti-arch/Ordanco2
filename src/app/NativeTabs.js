import React, { useState } from 'react';
import { Tabs } from 'react-native-screens';
import { useFolioTheme } from '../theme/appearance.js';
import { tabs } from './Navigation.js';

/**
 * iPhone navigation: the system's own tabs, each one a screen of its own that UIKit keeps and takes off the window while
 * another is open. Their bar is never shown: the app has one dock, the same on every page and on every phone (BottomDock),
 * which the system's bar could not turn into the field of Buscar nor give the mini player its size.
 *
 * Tab state stays in the listener: `tab` is requested from the system, and a selection of its own, if there is any, goes back
 * through `onSelect`. `renderTab(id)` draws a tab.
 */
export function NativeTabs({ tab, visited, onSelect, renderTab }) {
  const { color } = useFolioTheme();
  const [provenance, setProvenance] = useState(0);
  const onTabSelected = event => {
    const { selectedScreenKey, provenance: next } = event.nativeEvent;
    setProvenance(next);
    // A change the listener asked for comes back as a selection of the current tab: nothing to do.
    if (selectedScreenKey !== tab) onSelect(selectedScreenKey);
  };
  return (
    <Tabs.Host navStateRequest={{ selectedScreenKey: tab, baseProvenance: provenance }} rejectStaleNavStateUpdates onTabSelected={onTabSelected}
      tabBarHidden nativeContainerStyle={{ backgroundColor: color.paper }}>
      {tabs.map(item => (
        <Tabs.Screen key={item.id} screenKey={item.id} title={item.label} style={{ backgroundColor: color.paper }}
          // Pages pad themselves for the status bar and the dock: the system must not inset them again.
          ios={{ overrideScrollViewContentInsetAdjustmentBehavior: false }}>
          {visited.includes(item.id) ? renderTab(item.id) : null}
        </Tabs.Screen>
      ))}
    </Tabs.Host>
  );
}
