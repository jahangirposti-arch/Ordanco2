/** How large the cover at the head of a page is: beside its title on a computer and a tablet, and over it on a phone (`over`, at most). */
export const heroSize = (layout, over = 260) => Math.round(layout.desk && layout.wide ? Math.min(264, layout.contentWidth * .36)
  : Math.min(layout.wide ? 240 : over, layout.contentWidth * (layout.wide ? .3 : .64)));
