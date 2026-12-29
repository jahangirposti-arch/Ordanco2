/**
 * Modo mesilla: what its clock says, how large it is, and when the app turns into it by itself. Pure, for its screen (NightstandMode.js)
 * and for the watch the app keeps (useNightstand.js).
 */

// The serif of the app, in parts of its size: the widest time there is, "00:00", and how tall its figures are.
const widest = 2.06;
const figure = .75;
// The day over the clock and the song under it, with their air.
const around = 128;
const gap = 36;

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

/**
 * The size of the figures and the side of the cover in the room there is, `width` by `height`: side by side when it lies down, else one over
 * the other. Without the cover the clock has all of it.
 * @param {{ width: number, height: number, covered: boolean }} room @returns {{ lying: boolean, cover: number, font: number, gap: number }}
 */
export function nightFace({ width, height, covered }) {
  const lying = width > height;
  const cover = !covered ? 0 : Math.round(lying ? Math.min(height * .72, width * .34, 420) : Math.min(width * .72, height * .36, 420));
  const across = lying && cover ? width - cover - gap : width;
  const down = height - around - (lying || !cover ? 0 : cover + gap);
  return { lying, cover, font: Math.max(48, Math.floor(Math.min(across / widest, down / figure))), gap };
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
