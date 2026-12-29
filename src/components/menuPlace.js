/**
 * Where a menu opens: by the finger that asked for it, on the side of the screen where it fits.
 *
 * @typedef {{ x: number, y: number }} Point in the window
 * @typedef {{ left: number, top: number, height: number, origin: Point }} MenuPlace `origin` is the point of the menu it grows from
 */

// A press older than this is not the one that asked for the menu: a screen reader, or an action that took its time.
const fresh = 1600;
// The menu keeps this far from the finger, which would cover its first row, goes this far back over it, and keeps this far from the
// edges of the screen.
const finger = { clearance: 14, over: 30 };
export const menuGutter = 12;

/** @type {(Point & { at: number }) | null} */
let pressed = null;
let touched = 0;

/** Notes where the screen is being touched. @param {{ pageX?: number, pageY?: number } | undefined} touch */
export function notePress(touch, now = Date.now()) {
  const { pageX: x, pageY: y } = touch ?? {};
  touched = now;
  pressed = typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y) ? { x, y, at: now } : null;
}

/** When the screen was last touched. */
export const lastTouch = () => touched;

/** Where the press that is asking for something was, if it was one. @returns {Point | null} */
export function lastPress(now = Date.now()) {
  return pressed && now - pressed.at < fresh ? { x: pressed.x, y: pressed.y } : null;
}

/** @param {number} value @param {number} low @param {number} high */
const within = (value, low, high) => Math.min(Math.max(value, low), Math.max(low, high));

/**
 * Below the finger where there is room, else above it, else as near as it fits. Without a finger, in the middle.
 * It leaves the dock, `dock` points tall, in sight, unless it needs that room to show all it has.
 * @param {Point | null | undefined} at @param {{ width: number, height: number }} size @param {{ width: number, height: number }} screen
 * @param {{ top: number, bottom: number, left: number, right: number }} insets @param {number} [dock]
 * @param {{ clearance: number, over: number }} [pointer] what asks for it, when it is not a finger @returns {MenuPlace}
 */
export function menuPlace(at, size, screen, insets, dock = 0, { clearance, over } = finger) {
  const top = insets.top + menuGutter;
  const overDock = screen.height - Math.max(insets.bottom, dock) - menuGutter;
  const bottom = overDock - top >= size.height ? overDock : screen.height - insets.bottom - menuGutter;
  const start = insets.left + menuGutter;
  const end = screen.width - insets.right - menuGutter - size.width;
  const height = Math.min(size.height, bottom - top);
  if (!at) {
    return { left: within((screen.width - size.width) / 2, start, end), top: top + (bottom - top - height) / 2, height,
      origin: { x: size.width / 2, y: height / 2 } };
  }
  // It opens towards the middle of the screen, with the finger over its near corner.
  const left = within(at.x > screen.width / 2 ? at.x - size.width + over : at.x - over, start, end);
  const below = Math.max(top, at.y + clearance);
  const above = Math.min(bottom - height, at.y - clearance - height);
  const y = below + height <= bottom ? below : above >= top ? above : within(at.y - height / 2, top, bottom - height);
  return { left, top: y, height, origin: { x: within(at.x - left, 0, size.width), y: within(at.y - y, 0, height) } };
}
