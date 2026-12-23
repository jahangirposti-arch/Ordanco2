import { createContext, use, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSharedValue } from 'react-native-reanimated';
import { createHold, createOpening, scrollFold, scrollReopen, still, unfolded } from './scrollFold.js';
import { followWithTabBar } from './tabScroll.js';

export const ChromeContext = createContext(null);

/** The scroll props of a page. Pass the page's own list ref, or spread the one returned here. */
export function useChromeScroll(listRef) {
  const context = use(ChromeContext);
  const bindPage = context?.bindPage;
  const localRef = useRef(null);
  const ref = listRef ?? localRef;
  // Cached tabs retain their native ref. Register it again when the page becomes active.
  useLayoutEffect(() => bindPage?.(ref), [bindPage, ref]);
  // The system bar follows the list itself, and a page can change lists (columns, or putting a playlist in order).
  const followed = useRef(null);
  useLayoutEffect(() => {
    const list = bindPage ? ref.current : null;
    if (followed.current === list) return;
    followed.current = list;
    followWithTabBar(list);
  });
  return { ...context?.props, ref };
}

/**
 * What floats over the page follows its offset: `edge` is the status bar's blur, and `fold` (0 or 1) whether the dock of
 * Android is folded. The system tab bar of iOS folds by itself, and `hold` opens it again (see scrollReopen).
 */
export function useChromeController(scope) {
  const edge = useSharedValue(0);
  const fold = useSharedValue(0);
  const [hold] = useState(createHold);
  const [opening] = useState(() => createOpening(hold));
  const scroll = useRef(unfolded);
  const swipe = useRef(still);
  const activePage = useRef(null);
  const bindPage = useCallback(ref => {
    activePage.current = ref;
    return () => { if (activePage.current === ref) activePage.current = null; };
  }, []);
  const scrollToTop = useCallback(() => {
    const page = activePage.current?.current;
    if (page?.scrollToOffset) page.scrollToOffset({ offset: 0, animated: true });
    else page?.scrollTo({ y: 0, animated: true });
  }, []);
  // A screen that opens starts at its top, with the dock in full.
  useEffect(() => {
    edge.set(0);
    fold.set(0);
    // A bar that the page before may have left minimized opens with this one.
    if (scroll.current.folded || swipe.current.travel > 0) opening.request();
    scroll.current = unfolded;
    swipe.current = still;
  }, [edge, fold, opening, scope]);
  useEffect(() => opening.release, [opening]);
  // Each swipe finds the bar free to minimize, and asks for it again: asking an open bar to open changes nothing.
  const onScrollBeginDrag = useCallback(() => {
    opening.release();
    swipe.current = { ...still, offset: swipe.current.offset };
  }, [opening]);
  const onScroll = useCallback(event => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    // The bounce past the end of the list is not the listener going back up.
    const end = contentSize && layoutMeasurement ? Math.max(0, contentSize.height - layoutMeasurement.height) : Infinity;
    const offset = Math.min(contentOffset.y, end);
    const under = offset > 4 ? 1 : 0;
    if (edge.get() !== under) edge.set(under);
    // Opened by hand: it takes another scroll down to fold it.
    const byHand = scroll.current.folded && fold.get() === 0;
    const before = byHand ? { ...scroll.current, travel: 0, folded: false } : scroll.current;
    scroll.current = scrollFold(before, offset);
    if (scroll.current.folded !== before.folded) fold.set(scroll.current.folded ? 1 : 0);
    const { opens } = swipe.current;
    swipe.current = scrollReopen(swipe.current, offset);
    if (swipe.current.opens === opens) return;
    if (opens) opening.release();
    else opening.request();
  }, [edge, fold, opening]);
  const context = useMemo(() => ({ bindPage, props: { onScroll, onScrollBeginDrag, scrollEventThrottle: 16 } }), [bindPage, onScroll, onScrollBeginDrag]);
  return { context, edge, fold, hold, scrollToTop };
}
