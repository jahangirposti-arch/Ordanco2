/** The sizes of the dock: the mini player in full, everything once it is folded, and what the pieces leave between them. */
export const dockSizes = Object.freeze({ player: 60, folded: 50, gap: 8 });

function mix(from, to, at) {
  'worklet';
  return from + (to - from) * at;
}

/** How far `at` is on its way from `from` to `to`, from 0 to 1. It sets off and arrives softly: nothing stops against a wall. */
function part(at, from, to) {
  'worklet';
  const on = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return on * on * (3 - 2 * on);
}

/**
 * How closed the pill of the tabs is, from 0 to 1: because the dock is folded, or because the field of Buscar is open.
 * @param {number} folded @param {number} searching
 */
export function dockClosed(folded, searching) {
  'worklet';
  return 1 - (1 - part(folded, 0, .62)) * (1 - searching);
}

/**
 * Where the three pieces of the dock are: the pill of the tabs at its start, the circle of Buscar at its end, and the mini
 * player over both. `folded` runs from 0 (in full) to 1 (all in one row), and `searching` from 0 (the tabs) to 1 (the field
 * of Buscar, which the circle opens into while the pill closes into the way back). Folded it is the same in every tab.
 *
 * The pill and the field have closed before the mini player is down in their row, so that they never cross.
 * @param {number} width the room there is @param {number} row how tall the tabs are @param {number} folded @param {number} searching
 */
export function dockShape(width, row, folded, searching) {
  'worklet';
  const small = dockSizes.folded;
  const wide = Math.max(row, width - row - dockSizes.gap);
  const closed = part(folded, 0, .62);
  const down = part(folded, .32, 1);
  const beside = (small + dockSizes.gap) * closed;
  const height = mix(row, small, closed);
  const over = mix(dockSizes.player, small, down);
  return {
    start: { width: mix(mix(wide, row, searching), small, closed), height },
    end: { width: mix(mix(row, wide, searching), small, closed), height },
    player: { left: beside, width: Math.max(0, width - beside * 2), height: over, bottom: mix(row + dockSizes.gap, 0, down) },
  };
}
