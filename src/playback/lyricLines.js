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

// A chorus is told by its repetition: at least this many lines in a row, and no more than so many are compared.
const chorusFrom = 2;
const chorusUpTo = 8;
const noParts = [];
// The start of the first line is heard whole.
const chorusLead = .3;
// Sung twice over, it is one part.
const chorusJoin = .5;

/** What a line says, whatever its accents, its case and its punctuation. */
const said = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * The parts of the song where the chorus is sung, in seconds: the run of lines that fills most of the song by repeating, up
 * to the line that follows it. None for a song where no two lines in a row come back, or without timed lyrics.
 * @param {{ time: number, text: string }[]} lines @returns {{ start: number, end: number }[]}
 */
export function chorusParts(lines) {
  const sung = lines.map(({ time, text }, at) => ({ time, at, words: said(text ?? '') })).filter(line => line.words);
  let best = { score: 0, size: 0, starts: /** @type {number[]} */ ([]) };
  for (let size = chorusFrom; size <= chorusUpTo; size++) {
    const runs = new Map();
    for (let start = 0; start + size <= sung.length; start++) {
      const run = sung.slice(start, start + size);
      // One line over and over is a hook inside something longer, not a part of the song.
      if (new Set(run.map(line => line.words)).size < 2) continue;
      const key = run.map(line => line.words).join('\n');
      const starts = runs.get(key) ?? [];
      if (!starts.length || start - starts.at(-1) >= size) runs.set(key, [...starts, start]);
    }
    for (const starts of runs.values()) {
      const score = starts.length * size;
      if (starts.length > 1 && score >= best.score && (score > best.score || starts[0] <= best.starts[0])) best = { score, size, starts };
    }
  }
  if (!best.size) return noParts;
  const parts = [];
  for (const from of best.starts) {
    const first = sung[from];
    const last = sung[from + best.size - 1];
    // The last line of the song lasts as long as the others.
    const end = lines[last.at + 1]?.time ?? last.time + (last.time - first.time) / (best.size - 1);
    const before = parts.at(-1);
    if (before && first.time - before.end < chorusJoin) before.end = end;
    else parts.push({ start: Math.max(0, first.time - chorusLead), end });
  }
  return parts;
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
