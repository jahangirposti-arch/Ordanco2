/**
 * Compare successive playback positions with the elapsed clock so seeking and buffering add no listening time.
 * @param {{ sampleAt: number, position: number, duration: number, unreported: number, playing: boolean,
 *   started: boolean, ended: boolean, [key: string]: any }} active The listening observation, updated in place.
 * @param {{ state: number, position: number, duration?: any, rate?: any }} sample A report of the YouTube player (from its web view: any value).
 * @param {number} now
 */
export function sampleVideoListening(active, sample, now) {
  const { state, position, duration, rate } = sample;
  if (![-1, 0, 1, 2, 3, 5].includes(state) || !Number.isFinite(position) || position < 0 || active.ended) return null;
  const elapsed = (now - active.sampleAt) / 1000;
  const advance = position - active.position;
  // A running player posts at least once per second. Ignore stale gaps after suspension.
  const speed = active.rate || 1;
  const continuous = active.playing && elapsed > 0 && elapsed < 3 && advance > 0 && advance <= elapsed * speed + .35;
  if (continuous) active.unreported += Math.min(elapsed, advance / speed);
  const started = Boolean(continuous && !active.started);
  const stopped = active.playing && state !== 1;
  active.started ||= started;
  active.ended = state === 0 && active.started;
  active.playing = state === 1;
  active.sampleAt = now;
  active.position = position;
  if (Number.isFinite(duration) && duration > 0) active.duration = duration;
  active.rate = Number.isFinite(rate) && rate >= .25 && rate <= 4 ? rate : 1;
  return { started, stopped, ended: active.ended };
}
