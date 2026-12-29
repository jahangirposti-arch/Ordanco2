/**
 * Plays the song from a line. One that is not loaded yet (the app has just been opened with it on pause) cannot be moved:
 * it starts there instead.
 * @param {{ canSeek: boolean, videoMode?: boolean, seekTo: (seconds: number) => void, dispatchQueue: (action: { type: 'restart', seconds: number }) => void }} audio
 * @param {number} seconds
 */
export function playFrom(audio, seconds) {
  if (audio.canSeek || audio.videoMode) audio.seekTo(seconds);
  else audio.dispatchQueue({ type: 'restart', seconds });
}

/** Whether a song may have lyrics to look for: not a station or a broadcast. @param {{ kind?: string, live?: boolean, artist?: string } | null} track */
export const mayHaveLyrics = track => Boolean(track?.artist) && track?.kind !== 'station' && !track?.live;

// A song that takes at least this long to be sung starts with a break.
const introFrom = 4;

/**
 * The lines with the introduction of the song as a first break, when it is long enough to be waited for.
 * @template {{ time: number, text: string }} Line @param {Line[]} lines @returns {(Line | { time: number, text: string })[]}
 */
export function withIntro(lines) {
  return lines[0]?.text && lines[0].time >= introFrom ? [{ time: 0, text: '' }, ...lines] : lines;
}

const noBeats = [];

/**
 * The three beats of an instrumental break, one third of it each, as if they were the words of the line. None for a line
 * that is sung, or for the end of the song.
 * @param {{ time: number, text: string }[]} lines @param {number} index @returns {{ time: number, text: string }[]}
 */
export function breakBeats(lines, index) {
  const line = lines[index];
  const next = lines[index + 1];
  if (!line || line.text || !next) return noBeats;
  const beat = (next.time - line.time) / 3;
  return [0, 1, 2].map(count => ({ time: line.time + count * beat, text: '' }));
}

/** How many lines of a song fit on a card. */
export const cardLines = 6;

/**
 * The lines chosen for a card after tapping one: always a run, `[first, last]`, or null. A tap beside the run makes it
 * longer, one on its end makes it shorter, and one anywhere else starts again there.
 * @param {number[] | null} range @param {number} line @returns {number[] | null}
 */
export function pickLine(range, line) {
  if (!range) return [line, line];
  const [first, last] = range;
  if (first === last && line === first) return null;
  if (line === first) return [first + 1, last];
  if (line === last) return [first, last - 1];
  const room = last - first + 1 < cardLines;
  if (room && line === first - 1) return [line, last];
  if (room && line === last + 1) return [first, line];
  return [line, line];
}
