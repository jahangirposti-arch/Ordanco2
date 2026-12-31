import React, { useEffect, useSyncExternalStore } from 'react';
import { View } from 'react-native';

// The menus, cards and sheets that are over the page now. They are drawn in it and not in windows of their own, so that their glass has
// it to bend: the system does not know that what is behind them is out of reach.
let over = 0;
const listeners = new Set();

function change(by) {
  over += by;
  for (const listener of listeners) listener();
}

function subscribe(listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** For what is over the page, for as long as it is `there`. */
export function useOver(there) {
  useEffect(() => {
    if (!there) return undefined;
    change(1);
    return () => change(-1);
  }, [there]);
}

/** What menus, cards and sheets are drawn over: while there is one, a screen reader stays in it and does not go on to this. */
export function Under({ children, ...view }) {
  const hidden = useSyncExternalStore(subscribe, () => over > 0);
  return <View {...view} accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}>{children}</View>;
}
