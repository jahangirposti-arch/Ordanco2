import React, { useImperativeHandle, useLayoutEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { CoverFlight as Flight } from '../../desktop/bridge/coverFlight.js';

/**
 * In the window of a computer a page does not grow out of its cover: the cover (`lift`, see coverLift) goes to the head of the
 * page by itself, over it, beside the page in the box that both fill. `handle` gives `back()`, which takes it to its tile again
 * and says whether it goes.
 * @param {{ lift: import('./coverLift.js').Lift, handle: React.Ref<{ back: () => boolean }> }} props
 */
export function CoverFlight({ lift, handle }) {
  const box = useRef(null);
  const flight = useRef(/** @type {Flight | null} */ (null));
  // Before the page is seen, or its picture would be in its place already.
  useLayoutEffect(() => {
    const now = new Flight(/** @type {any} */ (box.current), lift.view);
    flight.current = now;
    now.out();
    return () => now.end();
  }, [lift]);
  useImperativeHandle(handle, () => ({ back: () => Boolean(flight.current?.back()) }), []);
  return <View ref={box} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[ui.box, { width: lift.place.width, height: lift.place.height, borderRadius: lift.place.radius }]} />;
}

const ui = StyleSheet.create({
  box: { position: 'absolute', top: 0, left: 0, opacity: 0, overflow: 'hidden', transformOrigin: 'top left', boxShadow: '0px 10px 28px rgba(0, 0, 0, .3)' },
});
