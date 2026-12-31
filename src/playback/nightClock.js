/**
 * Modo coche y mesilla: what its clock says, where everything goes, and when the app turns into it by itself. Pure, for its screen
 * (StandMode.js) and for the watch the app keeps (useNightstand.js).
 */

// The serif of the app, in parts of its size: the widest time there is, "00:00", and how tall its figures are.
const widest = 2.06;
export const figure = .75;
// The lines of the song in points, before the listener's own size of text: its name, who it is by and what comes next.
const nameLine = 33;
const byLine = 26;
const nextLine = 26;
// The day, over the clock when there is nothing else.
const dayLine = 24;
const dayGap = 14;
// The other buttons in the place of the cover: no taller than this, two rows of them with the phone upright.
const tallest = 124;

/** @param {number} low @param {number} value @param {number} high */
const between = (low, value, high) => Math.min(high, Math.max(low, value));

/** @param {Date} date @returns {{ hours: string, minutes: string }} "9" and "05" */
export function clockParts(date) {
  return { hours: String(date.getHours()), minutes: String(date.getMinutes()).padStart(2, '0') };
}

/** When it is dark, and a screen that shines beside the bed is too much. @param {number} hour */
export const isNight = hour => hour >= 22 || hour < 7;

/** How far everything is from its place at a `minute` of the day: a few points, never twice the same in a row, so that no part of a screen is worn by it. @param {number} minute */
export function drift(minute) {
  return { x: minute * 4 % 15 - 7, y: minute * 3 % 11 - 5 };
}

/** @typedef {{ x: number, y: number, width: number, height: number }} Frame from the corner of the room */
/** @typedef {{ x: number, y: number, font: number }} ClockPlace its middle, and how large it is written */

/**
 * Where everything goes in the room there is, `width` by `height`, in points from its corner. At the foot, the big keys, which never move: in
 * a car they are found without looking. Over them the clock, the cover and the song, one under the other in a phone that stands up, and the
 * cover beside the rest in one that lies down. The other buttons (`panel`) take the place of the cover while they are wanted, and what closes
 * it (`top`) that of the day. `lone` is the clock when it is all there is. `scale` is how much larger the listener has the text, and `empty`
 * whether there is no song: the clock then has what is over the keys.
 * @param {{ width: number, height: number, scale?: number, empty?: boolean }} room
 * @returns {{ lying: boolean, gap: number, top: Frame, day: Frame, clock: ClockPlace, lone: ClockPlace & { day: number }, cover: Frame, panel: Frame, words: Frame & { lines: number }, keys: Frame }}
 */
export function standFace({ width, height, scale = 1, empty = false }) {
  const lying = width > height;
  const gap = height < (lying ? 330 : 620) ? 10 : 14;
  const keys = Math.round(between(lying ? 72 : 88, height * (lying ? .25 : .18), 190));
  // What is over the keys.
  const room = height - keys - gap;
  const foot = { x: 0, y: height - keys, width, height: keys };
  const loneFont = Math.floor(between(48, Math.min(width / widest, (height - (dayLine + dayGap) * 2) / figure), 480));
  const middle = (height + dayLine + dayGap) / 2;
  const lone = { x: width / 2, y: middle, font: loneFont, day: middle - loneFont * figure / 2 - dayGap - dayLine };
  if (empty) {
    const font = Math.floor(Math.min(loneFont, (room - 44) / figure));
    const none = { x: 0, y: 0, width: 0, height: 0 };
    return { lying, gap, top: { x: 0, y: 0, width, height: 44 }, day: { x: 0, y: 0, width, height: 44 }, clock: { x: width / 2, y: (room + 44) / 2, font }, lone,
      cover: none, panel: none, words: { ...none, lines: 1 }, keys: foot };
  }
  if (lying) {
    const cover = Math.round(Math.min(room, width * .36, 560));
    const x = cover + Math.round(between(18, width * .035, 48));
    const column = width - x;
    const head = 34;
    const words = Math.ceil((nameLine + byLine) * scale);
    const font = Math.floor(between(64, Math.min(column / widest, (room - head - words - gap) / figure), 360));
    const start = Math.max(0, (room - head - font * figure - gap - words) / 2);
    const under = start + head + font * figure + gap;
    const beside = { x: 0, y: (room - cover) / 2, width: cover, height: cover };
    return { lying, gap, top: { x, y: -5, width: column, height: 44 }, day: { x, y: start, width: column, height: head },
      clock: { x: x + column / 2, y: start + head + font * figure / 2, font }, lone, cover: beside, panel: beside,
      words: { x, y: under, width: column, height: words, lines: 1 }, keys: foot };
  }
  const head = 44;
  const free = room - head - gap * 2;
  let font = Math.min(width / widest, height * .2 / figure, 360);
  let lines = 2;
  const written = () => Math.ceil((nameLine * lines + byLine + nextLine) * scale);
  const left = () => free - font * figure - written();
  // A small phone gives up the second line of a long name first, and then some of the clock.
  if (left() < 200) lines = 1;
  if (left() < 168) font = Math.max(64, font - (168 - left()) / figure);
  font = Math.floor(font);
  const down = left();
  const cover = Math.round(Math.min(down, width, 560));
  const panel = Math.round(Math.min(down, tallest * 2 + 10));
  const from = head + font * figure + gap;
  return { lying, gap, top: { x: 0, y: 0, width, height: head }, day: { x: 0, y: 0, width, height: head }, clock: { x: width / 2, y: head + font * figure / 2, font }, lone,
    cover: { x: (width - cover) / 2, y: from + (down - cover) / 2, width: cover, height: cover }, panel: { x: 0, y: from + (down - panel) / 2, width, height: panel },
    words: { x: 0, y: from + down + gap, width, height: written(), lines }, keys: foot };
}

const sleeps = [15, 30, 60];
/** What the button of the sleep timer sets next: 15, 30 and 60 minutes, and then none, as after one that was set elsewhere. @param {{ mode: string, minutes?: number } | null} sleep @returns {number | null} */
export function nextSleep(sleep) {
  if (!sleep) return sleeps[0];
  const at = sleeps.indexOf(sleep.minutes ?? 0);
  return at < 0 ? null : sleeps[at + 1] ?? null;
}

/**
 * Tells when to open it: the phone has been lying and charging, with nothing else on it (`free`), and nobody has touched it for `wait`. If it
 * is closed by hand (`refuse`), it does not come back until the phone is lifted or unplugged.
 * @param {{ open: () => void, touchedAt: () => number, wait?: number, now?: () => number }} does
 */
export function createNightWatch({ open, touchedAt, wait = 12_000, now = Date.now }) {
  let waiting = false;
  let refused = false;
  let since = 0;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  const check = () => {
    const rested = now() - Math.max(since, touchedAt());
    if (rested >= wait) open();
    else timer = setTimeout(check, wait - rested);
  };
  const stop = () => {
    waiting = false;
    clearTimeout(timer);
  };
  return {
    /** @param {{ placed: boolean, free: boolean }} state */
    set({ placed, free }) {
      if (!placed) refused = false;
      const ready = placed && free && !refused;
      if (ready === waiting) return;
      stop();
      if (!ready) return;
      waiting = true;
      since = now();
      check();
    },
    refuse() {
      refused = true;
      stop();
    },
    stop,
  };
}
