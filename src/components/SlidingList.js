import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { I18nManager, Platform } from 'react-native';
import Animated from 'react-native-reanimated';
import { FlashList } from '@shopify/flash-list';
import { useFolioTheme } from '../theme/appearance.js';
import { durations, motion, spacing } from '../theme/tokens.js';
import { usePageArrived } from './arrival.js';
import { rowChange, still } from './rowChange.js';

const at = (x, y, opacity = 1) => ({ opacity, transform: [{ translateX: x }, { translateY: y }] });

/** The way to its place of something that starts `x` and `y` away from it, or unseen. */
function wayFrom(x, y, opacity) {
  const start = at(x, y, opacity);
  return { start, run: { animationName: { from: start, to: at(0, 0) }, animationDuration: durations.emphasis, animationTimingFunction: motion.cssEaseOut } };
}

/** All of them at once, for a list that takes the place of the same one laid out in another way. */
const together = { ...still, together: true };

/** How far past the screen its rows are drawn, in points, for a scroll to find them there: what FlashList does by itself. */
const ahead = Platform.OS === 'web' ? 500 : 250;

/** How long after the first of its rows is in place, in ms, those that a new list draws still come with it: it measures itself, and then draws them in turns. */
const firstRows = 120;

/** What the rows of one list share: the list, the size of a row, and the last change that all of them have shown. */
function createShared() {
  let list = null;
  let size = { width: 0, height: 0 };
  let shown = still;
  let settled = Infinity;
  return {
    size: () => size,
    measure: layout => {
      size = layout;
      if (settled === Infinity) settled = performance.now() + firstRows;
    },
    drew: (current, change) => { list = current; shown = change; },
    isNew: change => (change.together ? performance.now() < settled : change !== shown),
    firstInSight: () => (list?.getLayout?.(0) ? Math.max(0, list.getFirstVisibleIndex()) : 0),
  };
}

/** The change that the rows are to show, for each of them to find its own way. */
function useSlidingRows({ list, data, keyOf, view, holds, arrives }) {
  const { reduceMotion } = useFolioTheme();
  const [shared] = useState(createShared);
  const [drawn, setDrawn] = useState({ data, view, change: /** @type {import('./rowChange.js').RowChange & { together?: boolean }} */ (arrives && !reduceMotion ? together : still) });
  if (drawn.data !== data || drawn.view !== view) {
    setDrawn({ data, view, change: reduceMotion || drawn.view !== view ? still
      : rowChange(drawn.data, data, keyOf, { held: holds ? shared.firstInSight() : -1 }) ?? drawn.change });
  }
  const { change } = drawn;
  // For a row the list draws later, as it scrolls, the change is over.
  useLayoutEffect(() => shared.drew(list?.current, change));
  return useMemo(() => ({ change, shared }), [change, shared]);
}

/**
 * The style of something on its way. Where it starts is drawn together with the list, which has already put its cells in
 * place: a value set afterwards would let them be seen there for a frame. The run follows, and then nothing is left of it.
 */
function useWay(way) {
  const [step, setStep] = useState({ way: null, style: null });
  useEffect(() => {
    if (!way) return undefined;
    let arrival;
    const frame = requestAnimationFrame(() => {
      setStep({ way, style: way.run });
      arrival = setTimeout(() => setStep({ way, style: null }), durations.emphasis + 60);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(arrival);
    };
  }, [way]);
  if (!way) return null;
  return step.way === way ? step.style : way.start;
}

/** The way of a row after a change, from what its cell held before (nothing, if it is a new one). */
function wayOf({ change, shared }, before, id, index, columns) {
  const same = before?.id === id;
  if (!shared.isNew(change)) return same ? before.way : null;
  if (change.together) return wayFrom(0, spacing.sm, 0);
  if (change.added.includes(id)) return wayFrom(0, 0, 0);
  if (!change.slides || !same) return null;
  if (before.index === index) return before.way;
  const { width, height } = shared.size();
  const across = (before.index % columns - index % columns) * (I18nManager.isRTL ? -width : width);
  return wayFrom(across, (Math.floor(before.index / columns) - Math.floor(index / columns)) * height);
}

/**
 * A row, or a tile of a grid. The list uses its cells again for other rows as it scrolls, so what moves is what a cell
 * holds (FLIP): a row slides from where it was, and one that has just come fades in.
 */
function SlidingRow({ rows, id, index, columns, style, children }) {
  const { change, shared } = rows;
  const [drawn, setDrawn] = useState(() => ({ id, index, change, way: wayOf(rows, null, id, index, columns) }));
  if (drawn.id !== id || drawn.index !== index || drawn.change !== change) {
    setDrawn({ id, index, change, way: wayOf(rows, drawn, id, index, columns) });
  }
  const moving = useWay(drawn.way);
  return <Animated.View onLayout={event => shared.measure(event.nativeEvent.layout)} style={[style, moving]}>{children}</Animated.View>;
}

/** What follows the rows, in a list of one column, slides with them. */
function SlidingFooter({ rows, style, children }) {
  const { change, shared } = rows;
  const [drawn, setDrawn] = useState({ change, way: null });
  if (drawn.change !== change) setDrawn({ change, way: change.by ? wayFrom(0, -change.by * shared.size().height) : null });
  const moving = useWay(drawn.way);
  return <Animated.View style={[style, moving]}>{children}</Animated.View>;
}

/**
 * A FlashList of the listener's own things, with the same props. Its rows make room for one that comes and close the gap
 * of one that goes. `view` says which of them are shown (a section, a search): with another, nothing moves, as nothing was
 * added or taken away. One that `arrives` takes the place of the same rows laid out in another way: they show together, a little
 * under their place. `rowStyle` is the style of each row; `footer`, with its `footerStyle`, is what follows them. In a page that opens
 * only the rows in sight are drawn until it is in its place.
 * @param {any} props
 */
export function SlidingList({ ref, data, view, arrives = false, keyExtractor, renderItem, numColumns = 1, rowStyle, footer, footerStyle, ...props }) {
  // FlashList keeps the first row in sight where it is when something changes above it, unless it is told not to.
  const holds = !props.maintainVisibleContentPosition?.disabled;
  const rows = useSlidingRows({ list: ref, data, keyOf: keyExtractor, view, holds, arrives });
  const arrived = usePageArrived();
  return (
    <FlashList drawDistance={arrived ? ahead : 0} {...props} ref={ref} data={data} keyExtractor={keyExtractor} numColumns={numColumns}
      renderItem={info => (
        <SlidingRow rows={rows} id={keyExtractor(info.item)} index={info.index} columns={numColumns} style={rowStyle}>{renderItem(info)}</SlidingRow>
      )}
      ListFooterComponent={<SlidingFooter rows={rows} style={footerStyle}>{footer}</SlidingFooter>} />
  );
}
