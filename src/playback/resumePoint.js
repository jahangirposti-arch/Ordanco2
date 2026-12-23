/** From this length on (a mix, a DJ set, an album in one piece) a song picks up where it was left, as a podcast does. */
export const longSong = 20 * 60;
// Too near either end there is nothing to pick up: it starts again.
const margin = 30;

/**
 * Where a long song was left, in seconds, or 0 to start it from the beginning: the last moment the history kept of it,
 * unless it was heard to the end.
 * @param {{ position?: number, lastEventType?: string, track?: { duration?: number } } | undefined} entry its history entry
 * @param {{ duration?: number, live?: boolean } | undefined} track
 */
export function resumePoint(entry, track) {
  const duration = track?.duration || entry?.track?.duration || 0;
  const position = entry?.position ?? 0;
  if (!entry || track?.live || duration < longSong || entry.lastEventType === 'complete') return 0;
  return position >= margin && position <= duration - margin ? Math.floor(position) : 0;
}

/** "1:02:05" past an hour, "34:12" under it. */
export function longTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole % 3600 / 60);
  const rest = String(whole % 60).padStart(2, '0');
  return whole < 3600 ? `${minutes}:${rest}` : `${Math.floor(whole / 3600)}:${String(minutes).padStart(2, '0')}:${rest}`;
}
