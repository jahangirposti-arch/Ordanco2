import { useEffect, useEffectEvent, useRef } from 'react';
import { useWindowDimensions } from 'react-native';
import { lastTouch } from '../components/menuPlace.js';
import { createNightWatch } from '../playback/nightClock.js';
import { useBattery } from '../playback/useBattery.js';

// A tablet that lies down is being used as it is made to be: only a phone turns into a clock by itself.
const phone = 600;

/**
 * Opens Modo coche y mesilla by itself (`onOpen`) when the phone is left lying and charging with the app in front. `enabled` is whether the
 * listener wants it to, and `free` whether there is nothing else on the screen that is being looked at.
 * @returns {() => void} to be told that it was closed by hand
 */
export function useNightstand({ enabled, free, onOpen }) {
  const { width, height } = useWindowDimensions();
  const { charging } = useBattery(enabled);
  const placed = enabled && charging === true && width > height && height < phone;
  const open = useEffectEvent(() => onOpen());
  const watch = useRef(/** @type {ReturnType<typeof createNightWatch> | null} */ (null));
  useEffect(() => {
    const started = createNightWatch({ open: () => open(), touchedAt: lastTouch });
    watch.current = started;
    return () => started.stop();
  }, []);
  useEffect(() => { watch.current?.set({ placed, free }); }, [free, placed]);
  return () => watch.current?.refuse();
}
