/**
 * How long to wait before trying again something that fails: longer each time it fails soon after the last one, and as the first
 * time once it has held for `calm`.
 * @param {number[]} waits
 * @param {number} calm in milliseconds, as the waits
 * @param {() => number} [now]
 */
export function createPatience(waits, calm, now = Date.now) {
  let times = 0;
  let last = -Infinity;
  return () => {
    if (now() - last > calm) times = 0;
    last = now();
    return waits[Math.min(times++, waits.length - 1)];
  };
}
