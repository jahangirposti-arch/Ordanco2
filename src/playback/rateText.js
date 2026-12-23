/** A playback speed as Spanish writes it: 1.25 is "1,25×". */
export const rateText = rate => String(rate).replace('.', ',') + '×';
