// The first points of a page always show the dock in full, and a finger resting on the list never folds it.
const topZone = 24;
const foldAfter = 24;
const unfoldAfter = 14;

export const unfolded = Object.freeze({ offset: 0, travel: 0, folded: false });

/**
 * Whether the dock is folded after the page scrolls to `offset`, as the tab bar of iOS 26 decides it: down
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
