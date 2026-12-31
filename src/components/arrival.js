import { createContext, use } from 'react';

/** Whether the page that something is in has come to its place (RouteScreen). What is not in one that comes has been there all along. */
export const PageArrived = createContext(true);

/**
 * Whether what cannot be seen of a page yet, as it is under its foot, can be drawn now. A page is of hundreds of views, and making all of them
 * at once would hold it still as it opens: it comes with those that fill the screen, and the rest follow when nothing moves.
 */
export const usePageArrived = () => use(PageArrived);

/** What is under the foot of a page that opens: it is drawn once the page is in its place. */
export function OnceArrived({ children }) {
  return usePageArrived() ? children : null;
}
