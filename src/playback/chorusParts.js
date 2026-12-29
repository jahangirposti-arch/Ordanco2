/**
 * Where the chorus of a song is sung: told by its timed lyrics, or, when they do not say, by the part of it that people play again
 * most. Both were tried on sixty known songs, where they agree within some three seconds.
 *
 * @typedef {{ time: number, text: string }} Line
 * @typedef {{ start: number, end: number, name?: string }} Part a part of the song, in seconds; `name` when it is not a chorus for sure
 * @typedef {{ time: number, words: string[], next: number }} Sung a line that is sung, and when the following one starts
 */

/** @type {Part[]} */
const noParts = [];
// The start of the first line is heard whole.
const lead = .3;
// Sung twice over, it is one part.
const join = .5;
// A chorus is sung in this many seconds, or it is only a hook, or it carries a verse with it.
const shortest = 5;
const usual = 30;
const longest = 42;
const mostLines = 14;
// Two lines are the same one when they share this much of their words, and two runs when they share this much of their lines.
const sameLine = .75;
const sameRun = .72;
// Under this score what comes back is hardly a chorus, and under the other one it is none.
const unsure = 10;
const least = 3;

/** A text without accents, case nor punctuation. @param {string} text */
const plainWords = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/['’´`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The words of a line. The voices behind, in brackets, only count when they are alone. @param {string} text */
const wordsOf = text => (plainWords(text.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')) || plainWords(text)).split(' ').filter(Boolean);

/** The words of the title: without what comes in brackets or after a dash. @param {string} title */
const titleWords = title => wordsOf(title.replace(/\s*[([].*$/, '').replace(/\s+[-–—|]\s+.*$/, '') || title);

// "Oh, oh", "la la la", "yeah": sung in any part of a song.
const sound = /^(?:[aeou]+h*|h[aeou]+h*|w+h?o+[ah]*|(?:[hy]?[ae]+y+)+|y+[aeiou]+h*|(?:la|na|da|ra|ba|do|du|pa|ta)+h?|m+h*m*|h+m+)$/;

/** Whether a line sings the title, or most of it ("wanna" for "want to"). @param {string[]} words @param {string[]} title */
function singsTitle(words, title) {
  const found = title.filter(word => words.includes(word)).length;
  return found > 0 && (found === title.length || (title.length > 3 && found / title.length >= .6));
}

/** How much of two lines is the same: 1 when they are, 0 when they are two different ones. @param {string[]} one @param {string[]} other */
function likeness(one, other) {
  if (one.join(' ') === other.join(' ')) return 1;
  if (Math.min(one.length, other.length) < 3) return 0;
  const left = [...other];
  let common = 0;
  for (const word of one) {
    const at = left.indexOf(word);
    if (at < 0) continue;
    left.splice(at, 1);
    common++;
  }
  const share = 2 * common / (one.length + other.length);
  return share >= sameLine ? share : 0;
}

/** @param {number[]} values */
const middle = values => [...values].sort((a, b) => a - b)[values.length >> 1] ?? 0;

/** The lines that say something, unless the song is hardly more than "la la la". @param {Line[]} lines @param {string[]} title @returns {Sung[]} */
function sungLines(lines, title) {
  const every = lines.map(({ time, text }, at) => ({ time, words: wordsOf(text ?? ''), next: lines[at + 1]?.time ?? Infinity, broken: at > 0 && !lines[at - 1].text?.trim() }))
    .filter(line => line.words.length);
  const spoken = every.filter(line => singsTitle(line.words, title) || !line.words.every(word => sound.test(word)));
  return spoken.length >= every.length / 3 ? spoken : every;
}

/** What is known of the lines of a song to look for its chorus. @param {Line[]} lines @param {string} title */
function readSong(lines, title) {
  const named = titleWords(title);
  const sung = sungLines(lines, named);
  const count = sung.length;
  const pace = middle(sung.slice(1).map((line, index) => line.time - sung[index].time)) || 3;
  const alike = sung.map(() => new Float32Array(count));
  for (let one = 0; one < count; one++) for (let other = one; other < count; other++) alike[one][other] = alike[other][one] = likeness(sung[one].words, sung[other].words);
  return {
    sung, count, pace, alike,
    // A line of a word or two says less.
    weight: sung.map(line => (line.words.length < 3 ? .7 : 1)),
    titled: sung.map(line => singsTitle(line.words, named)),
    // Where the song breathes before a line: a break, or a wait longer than those between its lines.
    breathes: sung.map((line, index) => !index || /** @type {any} */ (line).broken || line.time - sung[index - 1].time > pace * 1.7),
    /** When a line is over: at the next one, or after what a line takes when a break without words follows. @param {number} index */
    endOf: index => Math.min(sung[index].next, sung[index].time + Math.max(pace * 2.5, 8)),
  };
}

/** @typedef {ReturnType<typeof readSong>} Song */

/** Where the run of `size` lines from `first` is sung again, each with how much it is the same. @param {Song} song @param {number} first @param {number} size @param {number[]} back */
function runsLike({ alike, weight, count }, first, size, back) {
  const starts = [];
  let same = 0;
  for (const at of back) {
    if (at + size > count || (starts.length && at - starts[starts.length - 1] < size) || !alike[first + size - 1][at + size - 1]) continue;
    let shared = 0;
    let whole = 0;
    for (let line = 0; line < size; line++) {
      shared += alike[first + line][at + line] * weight[first + line];
      whole += weight[first + line];
    }
    if (shared / whole < sameRun) continue;
    starts.push(at);
    same += shared / whole;
  }
  return { starts, same: starts.length ? same / starts.length : 0 };
}

/** How much of a chorus the run of `size` lines sung at `starts` is. @param {Song} song @param {number[]} starts @param {number} size @param {number} same */
function scoreOf({ sung, count, alike, weight, titled, breathes, endOf }, starts, size, same) {
  const [first] = starts;
  const run = Array.from({ length: size }, (_, line) => first + line);
  const title = run.some(line => titled[line]);
  // One line over and over is a chorus only when it is the title.
  if (new Set(run.map(line => alike[line].findIndex(value => value > 0))).size < 2 && (size < 2 || !title || starts.length < 3)) return 0;
  const lines = run.reduce((sum, line) => sum + weight[line], 0);
  const lasts = endOf(first + size - 1) - sung[first].time;
  let score = (Math.min(lines, 5) + Math.min(Math.max(0, lines - 5), 4) * .4) * same * Math.min(starts.length, 4) ** 1.1;
  if (title) score *= titled[first] ? 1.8 : 1.5;
  if (lasts < shortest) score *= .6;
  if (lasts > usual) score *= 1 - (lasts - usual) / 40;
  score *= 1 + .25 * starts.filter(at => breathes[at]).length / starts.length;
  // What is only sung at the end is how the song goes out, and what opens it and comes back once is its verse.
  if (sung[first].time > sung[count - 1].time * .55) score *= .35;
  if (first === 0 && starts.length < 3) score *= .6;
  return score;
}

/** The run of lines that is most of a chorus. @param {Song} song */
function bestRun(song) {
  const { sung, count, alike, endOf } = song;
  let best = { score: 0, size: 0, starts: /** @type {number[]} */ ([]) };
  for (let first = 0; first < count; first++) {
    const back = [];
    for (let at = 0; at < count; at++) if (alike[first][at]) back.push(at);
    // Each run is only looked for from the first time it is sung.
    if (back.length < 2 || back[0] !== first) continue;
    for (let size = 1; size <= mostLines && first + size <= count && endOf(first + size - 1) - sung[first].time <= longest; size++) {
      const { starts, same } = runsLike(song, first, size, back);
      if (starts.length < 2) continue;
      const score = scoreOf(song, starts, size, same);
      if (score > best.score) best = { score, size, starts };
    }
  }
  return best;
}

/** Every time that run is sung: also with another first line, or cut short. @param {Song} song @param {{ size: number, starts: number[] }} run @returns {Part[]} */
function everyTime({ sung, count, alike, weight, endOf }, { size, starts }) {
  const parts = [];
  for (let at = 0; at < count; at++) {
    let shared = 0;
    let whole = 0;
    let lines = 0;
    for (let line = 0; line < size && at + line < count; line++) {
      const same = alike[starts[0] + line][at + line];
      shared += same * weight[starts[0] + line];
      whole += weight[starts[0] + line];
      if (same && (starts.includes(at) || shared / whole >= sameRun)) lines = line + 1;
    }
    if (lines < Math.max(Math.min(2, size), size * .4)) continue;
    parts.push({ start: Math.max(0, sung[at].time - lead), end: endOf(at + lines - 1) });
    at += lines - 1;
  }
  return parts;
}

/** The chorus of which only the line that sings the title comes back: what follows it each time, up to where the song breathes. @param {Song} song @returns {Part[]} */
function afterTitle({ sung, count, alike, titled, breathes, endOf }) {
  const first = titled.findIndex((sings, line) => sings && alike[line].filter(value => value > 0).length > 2);
  /** @type {Part[]} */
  const parts = [];
  for (let at = 0; first >= 0 && at < count; at++) {
    if (!alike[first][at] || (parts.length && sung[at].time < parts[parts.length - 1].end)) continue;
    let last = at;
    while (last + 1 < count && (!breathes[last + 1] || sung[last + 1].time - sung[at].time < 10) && endOf(last + 1) - sung[at].time <= 20) last++;
    parts.push({ start: Math.max(0, sung[at].time - lead), end: endOf(last) });
  }
  return parts;
}

/**
 * The parts of the song where the chorus is sung, in seconds, up to the line that follows each one. It is the run of lines that comes
 * back most, be it with a word or a line changed, and rather the one that sings the `title` than a verse that is sung twice. None for
 * a song where nothing comes back, or without timed lyrics.
 * @param {Line[]} lines @param {string} [title] @returns {Part[]}
 */
export function chorusParts(lines, title = '') {
  const song = readSong(lines, title);
  if (song.count < 4) return noParts;
  const best = bestRun(song);
  let found = best.score < unsure ? afterTitle(song) : noParts;
  if (!found.length && best.score < least) return noParts;
  if (!found.length) found = everyTime(song, best);
  /** @type {Part[]} */
  const parts = [];
  for (const part of found) {
    const before = parts[parts.length - 1];
    if (before && part.start + lead - before.end < Math.max(join, song.pace * 1.4)) before.end = part.end;
    else parts.push(part);
  }
  return parts;
}

/**
 * The part of a song that people play again most, from how much each moment of it is played (`heat`, from 0 to 1): what stands out from
 * the rest, without the start, which everybody hears, nor the end. None when no part does.
 * @param {{ time: number, heat: number }[]} moments @returns {Part[]}
 */
export function replayedPart(moments) {
  if (moments.length < 20) return noParts;
  const step = moments[1].time - moments[0].time;
  const smooth = moments.map((_, at) => { const near = moments.slice(Math.max(0, at - 1), at + 2); return near.reduce((sum, { heat }) => sum + heat, 0) / near.length; });
  const from = Math.ceil(moments.length * .08);
  const to = Math.floor(moments.length * .85);
  let top = from;
  for (let at = from; at < to; at++) if (smooth[at] > smooth[top]) top = at;
  const rest = middle(smooth.slice(from, to));
  if (smooth[top] - rest < .06) return noParts;
  // People go back to right where it starts, so the highest moment is that one, and it goes on while it stands out.
  const above = (/** @type {number} */ at, /** @type {number} */ share) => smooth[at] >= rest + (smooth[top] - rest) * share;
  let first = top;
  while (first > from && above(first - 1, .92) && (top - first + 1) * step <= 6) first--;
  let last = top;
  while (last < to && above(last + 1, .5) && (last - first + 1) * step <= usual) last++;
  const start = Math.max(0, moments[first].time - lead);
  return [{ start, end: Math.max(start + 15, moments[last].time + step), name: 'lo más repetido' }];
}
