import { useEffect, useState } from 'react';
import { requireOptionalNativeModule } from 'expo';

/** @typedef {{ charging: boolean | null, level: number | null }} Battery what it does not say is null */

// By itself and not through its package (expo-battery), which cannot be loaded where the app was built without it.
const native = requireOptionalNativeModule('ExpoBattery');
// Its states: 0 is unknown and 1 on battery; the others are of a phone that is plugged in, charging or full.
const plugged = state => (state ? state !== 1 : null);
const share = level => (level >= 0 ? level : null);
/** @type {Battery} */
const unknown = { charging: null, level: null };

/** Whether the phone is charging and how full it is, from 0 to 1, while `active`. @returns {Battery} */
export function useBattery(active) {
  const [battery, setBattery] = useState(unknown);
  useEffect(() => {
    if (!active || !native) return undefined;
    let here = true;
    Promise.all([native.getBatteryStateAsync(), native.getBatteryLevelAsync()]).then(([state, level]) => {
      if (here) setBattery({ charging: plugged(state), level: share(level) });
    }).catch(() => {});
    const states = native.addListener('Expo.batteryStateDidChange', ({ batteryState }) => setBattery(before => ({ ...before, charging: plugged(batteryState) })));
    const levels = native.addListener('Expo.batteryLevelDidChange', ({ batteryLevel }) => setBattery(before => ({ ...before, level: share(batteryLevel) })));
    return () => {
      here = false;
      states.remove();
      levels.remove();
    };
  }, [active]);
  return active ? battery : unknown;
}
