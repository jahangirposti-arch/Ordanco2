/** @typedef {{ key: string, at: number, seconds: number, plays: number }} RecapBar */

const whole = new Intl.NumberFormat('es');

/** @param {number} seconds */
export const minutes = seconds => whole.format(Math.floor(seconds / 60));

/** "minuto", "minutos". @param {number} seconds */
export const minutesWord = seconds => (Math.floor(seconds / 60) === 1 ? 'minuto' : 'minutos');

/** "1 reproducción", "2 reproducciones". @param {number} plays */
export const playsText = plays => `${whole.format(plays)} ${plays === 1 ? 'reproducción' : 'reproducciones'}`;

/**
 * The music of a year, in bars: its twelve months, or the days of the month while there is only one with music in it. A single day
 * has nothing to be compared with, and gives none.
 * @param {Record<string, { seconds: number, plays: number }> | undefined} days @param {number} year
 * @returns {{ unit: 'month' | 'day', bars: RecapBar[] } | null}
 */
export function recapBars(days, year) {
  const heard = Object.entries(days ?? {}).filter(([key, { seconds }]) => key.startsWith(year + '-') && seconds > 0);
  if (heard.length < 2) return null;
  const months = new Set(heard.map(([key]) => Number(key.slice(5, 7))));
  const [first] = months;
  const byMonth = months.size > 1;
  const bars = Array.from({ length: byMonth ? 12 : new Date(year, first, 0).getDate() }, (_, index) => {
    const date = byMonth ? new Date(year, index, 1, 12) : new Date(year, first - 1, index + 1, 12);
    return { key: String(index + 1), at: date.getTime(), seconds: 0, plays: 0 };
  });
  for (const [key, { seconds, plays }] of heard) {
    const bar = bars[Number(byMonth ? key.slice(5, 7) : key.slice(8, 10)) - 1];
    bar.seconds += seconds;
    bar.plays += plays;
  }
  return { unit: byMonth ? 'month' : 'day', bars };
}

/**
 * How many days of a year had music, and the most of them in a row.
 * @param {Record<string, { seconds: number, plays: number }> | undefined} days @param {number} year
 */
export function recapDays(days, year) {
  const heard = Object.entries(days ?? {}).filter(([key, { seconds }]) => key.startsWith(year + '-') && seconds > 0).map(([key]) => Math.round(Date.parse(key + 'T00:00:00Z') / 86_400_000)).sort((a, b) => a - b);
  let streak = 0;
  let run = 0;
  for (const [index, day] of heard.entries()) {
    run = day === heard[index - 1] + 1 ? run + 1 : 1;
    streak = Math.max(streak, run);
  }
  return { count: heard.length, streak };
}

/** The bar with the most music, the first one if there are several. @param {RecapBar[]} bars */
export const tallest = bars => bars.reduce((best, bar) => (bar.seconds > best.seconds ? bar : best));

/**
 * How large a text can be in the place it has: `lines` of it `width` wide, and no word of it wider than one. The letters of the display
 * face are about this wide for their size.
 * @param {string} text @param {{ width: number, most: number, least?: number, lines?: number }} place
 */
export function fitting(text, { width, most, least = 28, lines = 2 }) {
  const letter = .43;
  const longest = Math.max(...text.split(/\s+/).map(word => word.length), 1);
  // Lines are not filled to the end: words do not break.
  const whole = width * lines * (lines > 1 ? .86 : 1) / Math.max(1, text.length * letter);
  return Math.round(Math.max(least, Math.min(most, whole, width / (longest * letter))));
}
