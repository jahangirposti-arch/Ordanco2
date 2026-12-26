import React, { createContext } from 'react';
import { View } from 'react-native';
import { spacing } from '../theme/tokens.js';

/** Whether a row shares the width of the page with others: it then leaves out what a whole one has room for. */
export const InColumns = createContext(false);

// How wide a song has to be for its title and its artist to be read.
const narrowest = 330;

/** How many songs fit side by side: on a phone and on a tablet, one under the other. */
export const columnsFor = (layout, most = 3) => (layout.desk && !layout.largeText ? Math.max(1, Math.min(most, Math.floor((layout.contentWidth + spacing.xl) / (narrowest + spacing.xl)))) : 1);

/** Rows that share the width of the window of a computer, in as many columns as fit, read from side to side. */
export function Columns({ layout, most, children }) {
  const count = columnsFor(layout, most);
  if (count < 2) return children;
  // Only a page knows of grids: the phones never get here.
  return <InColumns.Provider value><View style={/** @type {any} */ ({ display: 'grid', gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`, columnGap: spacing.xl })}>{children}</View></InColumns.Provider>;
}
