import { createContext, use, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useSharedValue } from 'react-native-reanimated';
import { scrollFold, unfolded } from './scrollFold.js';

export const ChromeContext = createContext(null);

/** The scroll props of a page. Pass the page's own list ref, or spread the one returned here. */
export function useChromeScroll(listRef) {
  const context = use(ChromeContext);
  const bindPage = context?.bindPage;
  const localRef = useRef(null);
  const ref = listRef ?? localRef;
  // Cached tabs retain their native ref. Register it again when the page becomes active.
  useLayoutEffect(() => bindPage?.(ref), [bindPage, ref]);
  return { ...context?.props, ref };
}

/**
 * What floats over the page follows its offset: `edge` is the status bar's blur, and `fold` (0 or 1) whether the dock is
 * folded.
 */
export function useChromeController(scope) {
  const edge = useSharedValue(0);
  const fold = useSharedValue(0);
  const scroll = useRef(unfolded);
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
    scroll.current = unfolded;
  }, [edge, fold, scope]);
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
  }, [edge, fold]);
  const context = useMemo(() => ({ bindPage, props: { onScroll, scrollEventThrottle: 16 } }), [bindPage, onScroll]);
  return { context, edge, fold, scrollToTop };
}
