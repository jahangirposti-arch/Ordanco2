import { useEffect, useEffectEvent, useState } from 'react';
import { emptyTrail, placeOf, pruned, visit } from './trail.js';

/** The step of the mouse and of the keyboard, which the window tells (desktop/bridge/device.js). */
const stepEvent = 'ondarco-step';

/**
 * The way back and forth among the pages. `alive` is whether a page can still be opened, and `onGo` opens a place.
 */
export function useTrail({ tab, stack, alive, onGo }) {
  const [trail, setTrail] = useState(emptyTrail);
  const now = visit(trail, placeOf(tab, stack));
  if (now !== trail) setTrail(now);
  const { list, at } = now;
  const step = delta => {
    const clean = pruned(now, place => place.stack.every(alive));
    if (clean !== now) setTrail(clean);
    const place = clean.list[clean.at + delta];
    if (place) onGo(place);
    return Boolean(place);
  };
  const onStep = useEffectEvent(event => { if (step(event.detail)) event.preventDefault(); });
  useEffect(() => {
    const go = event => onStep(event);
    window.addEventListener(stepEvent, go);
    return () => window.removeEventListener(stepEvent, go);
  }, []);
  return { canBack: at > 0, canForward: at < list.length - 1, step };
}
