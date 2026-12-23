// The first points of a page always show the dock in full, and a finger resting on the list never folds it.
const topZone = 24;
const foldAfter = 24;
const unfoldAfter = 14;
// The system bar takes .7 s to open once it is asked to: it is asked as soon as the finger clearly turns back.
const reopenAfter = 12;
const turnAfter = 4;
// Long enough for the request to reach the bar on its own, and over before the next swipe.
const requestFor = 160;

export const unfolded = Object.freeze({ offset: 0, travel: 0, folded: false });
/** A swipe that has not moved yet: where it starts is where the page is first seen. */
export const still = Object.freeze({ offset: null, travel: 0, steps: 0, opens: false });

/**
 * Whether the dock of Android is folded after the page scrolls to `offset`, as the system bar of iOS 26 decides it: down
 * folds it and up brings it back, once the page has moved some way without turning. `travel` is that way.
 * @param {{ offset: number, travel: number, folded: boolean }} state
 * @param {number} offset
 */
export function scrollFold(state, offset) {
  const step = offset - state.offset;
  const travel = step * state.travel < 0 ? step : state.travel + step;
  const folded = offset <= topZone ? false : travel > foldAfter ? true : travel < -unfoldAfter ? false : state.folded;
  return { offset, travel, folded };
}

/**
 * Whether this swipe opens the system bar of iOS 26, which left alone only opens when a throw reaches the top of the
 * page: not halfway up, nor at the top if the finger takes the page there. `opens` is set once the page goes up, and
 * stays so until it turns down. Near the top any way up is enough, as there may not be more of it.
 *
 * One step up is not yet a turn: a list that corrects the height of the rows it had guessed jumps once, also in the
 * middle of a throw down.
 * @param {{ offset: number | null, travel: number, steps: number, opens: boolean }} state
 * @param {number} position
 */
export function scrollReopen(state, position) {
  const offset = Math.max(0, position);
  const step = offset - (state.offset ?? offset);
  if (!step) return state.offset === offset ? state : { ...state, offset };
  const turned = step * state.travel < 0;
  const travel = turned ? step : state.travel + step;
  const steps = turned ? 1 : state.steps + 1;
  const up = offset === 0 ? travel < 0 : offset <= topZone ? travel < -turnAfter : steps > 1 && travel < -reopenAfter;
  return { offset, travel, steps, opens: up || (state.opens && travel <= turnAfter) };
}

/** A value that changes outside React, for `useSyncExternalStore`: only what reads it renders again. */
export function createHold(initial = false) {
  let held = initial;
  const listeners = new Set();
  return {
    get: () => held,
    set(next) {
      if (next === held) return;
      held = next;
      listeners.forEach(listener => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

/**
 * Asks the system bar to open: `hold` forbids it to minimize for a moment, which opens it with its own animation, and
 * then lets it again. UIKit minimizes it with the finger, in the first 20 to 40 points of a swipe, so the bar must be
 * free before the next one starts: held until the page goes down, it would hear of a quick swipe when it is over.
 */
export function createOpening(hold) {
  let timer;
  const release = () => {
    clearTimeout(timer);
    hold.set(false);
  };
  return {
    request() {
      clearTimeout(timer);
      hold.set(true);
      timer = setTimeout(release, requestFor);
    },
    release,
  };
}
