import { createContext } from 'react';

/** Whether this is a copy of a cover that is on the screen already (Artwork): it comes at once, and with square corners, as what holds it rounds them. */
export const CoverCopy = createContext(false);

/** The cover a page has come out of (coverLift.js), for its picture to be there from the start: the page's own comes over it. Null for any other page. */
export const CoverBefore = createContext(/** @type {import('./coverLift.js').Lift | null} */ (null));

/** Whether there is a cover under this one already: while its picture is on its way it lets that be seen. */
export const OverCover = createContext(false);
