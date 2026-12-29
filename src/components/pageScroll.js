import React, { createContext, use, useCallback, useMemo } from 'react';
import { ScrollView } from 'react-native';
import Animated, { useDerivedValue, useSharedValue } from 'react-native-reanimated';

/**
 * How far a page has scrolled, for the long lists in it to draw only the rows near the screen (DraggableList). They are shared
 * values, so nothing is drawn again as it moves: its `offset`, the `height` of what is seen of it, and the `top` where the part
 * that asks begins in it.
 */
export const PageScroll = createContext(null);

/** The page as seen from something in it, which passes on where it is with its `onLayout`. */
export function usePagePart() {
  const page = use(PageScroll);
  const y = useSharedValue(0);
  const top = useDerivedValue(() => (page ? page.top.get() : 0) + y.get());
  const part = useMemo(() => (page ? { ...page, top } : null), [page, top]);
  const onLayout = useCallback(event => { y.set(event.nativeEvent.layout.y); }, [y]);
  return { part, onLayout };
}

/** A view of the page with a long list somewhere in it. Each one between the page and the list has to be one of these. */
export function PagePart({ children, ...props }) {
  const { part, onLayout } = usePagePart();
  return <PageScroll.Provider value={part}><Animated.View {...props} onLayout={onLayout}>{children}</Animated.View></PageScroll.Provider>;
}

/** The values of a page: set `offset` and `height` as it scrolls and is laid out, and give it to what is in it with PageScroll. */
export function usePageScroll() {
  const offset = useSharedValue(0);
  const height = useSharedValue(0);
  const top = useSharedValue(0);
  return useMemo(() => ({ offset, height, top }), [height, offset, top]);
}

/** A ScrollView that says where it is. */
export function PageScrollView({ ref, onScroll, onLayout, children, ...props }) {
  const page = usePageScroll();
  return (
    <PageScroll.Provider value={page}>
      <ScrollView scrollEventThrottle={16} {...props} ref={ref}
        onLayout={event => {
          page.height.set(event.nativeEvent.layout.height);
          onLayout?.(event);
        }}
        onScroll={event => {
          page.offset.set(event.nativeEvent.contentOffset.y);
          onScroll?.(event);
        }}>
        {children}
      </ScrollView>
    </PageScroll.Provider>
  );
}
