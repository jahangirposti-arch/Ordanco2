import { useEffect, useEffectEvent, useRef } from 'react';

// How far the wheel turns for a step, and how long it has to rest before the next one: a turn, however long, is one step.
const push = 30;
const rest = 160;
const keys = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1, Home: -Infinity, End: Infinity };

/** Whether something under the pointer still has where to scroll that way, inside of `root`. */
function scrolls(target, root, delta) {
  for (let element = target; element && element !== root; element = element.parentElement) {
    const left = element.scrollHeight - element.clientHeight;
    if (left > 1 && /auto|scroll/.test(getComputedStyle(element).overflowY) && (delta > 0 ? element.scrollTop < left - 1 : element.scrollTop > 1)) return true;
  }
  return false;
}

/**
 * The steps through a story with the wheel of the mouse and the keys: `onStep` gets how many, back if it is negative, or an endless
 * number for either end. Gives the ref of the view the wheel is heard on.
 */
export function useSteps(onStep) {
  const root = useRef(null);
  const step = useEffectEvent(by => onStep(by));
  useEffect(() => {
    const element = /** @type {any} */ (root.current);
    let last = 0;
    let turned = 0;
    let spent = false;
    const wheel = event => {
      if (event.ctrlKey) return;
      const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      if (event.timeStamp - last > rest) { spent = false; turned = 0; }
      last = event.timeStamp;
      // What takes a page to its end does not also leave it.
      if (scrolls(event.target, element, event.deltaY)) spent = true;
      if (spent) return;
      turned += delta;
      if (Math.abs(turned) < push) return;
      spent = true;
      step(Math.sign(turned));
    };
    const key = event => {
      if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || keys[event.key] === undefined) return;
      event.preventDefault();
      step(keys[event.key]);
    };
    element.addEventListener('wheel', wheel, { passive: true });
    window.addEventListener('keydown', key);
    return () => {
      element.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', key);
    };
  }, []);
  return root;
}
