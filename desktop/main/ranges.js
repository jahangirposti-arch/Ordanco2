/** The first byte a player asks for and the last, if it says it: `{ start, end }`, or null when it asks for all of it. */
export function parseRange(header) {
  const [, first, last] = /^bytes=(\d*)-(\d*)$/.exec(String(header ?? '').trim()) ?? [];
  if (first === undefined || (!first && !last)) return null;
  if (!first) return { start: -Number(last) };
  return last ? { start: Number(first), end: Number(last) } : { start: Number(first) };
}

/** That range over something `size` bytes long: `{ start, end }` with both, or null when there is nothing there. */
export function rangeOf(range, size) {
  if (!range) return size ? { start: 0, end: size - 1 } : null;
  const start = range.start < 0 ? Math.max(0, size + range.start) : range.start;
  const end = Math.min(size - 1, range.end ?? size - 1);
  return start <= end ? { start, end } : null;
}

/** What an answer says it carries: `{ start, end, size }`, or null when it is not a part of something of a known size. */
export function contentRange(header) {
  const [, start, end, size] = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(String(header ?? '').trim()) ?? [];
  return size ? { start: Number(start), end: Number(end), size: Number(size) } : null;
}

// YouTube's links answer short pieces at once and long ones slowly, or not at all: the first is short, so that the music
// starts, and the rest long enough not to be asking all the time.
const firstPiece = 384 * 1024;
const nextPiece = 1536 * 1024;

/** The last byte of the piece to ask for from `position`, or undefined to ask for the rest at once. */
export function pieceEnd(url, position, begun, end = Infinity) {
  const { hostname } = new URL(url);
  if (!/(?:^|\.)googlevideo\.com$/.test(hostname)) return Number.isFinite(end) ? end : undefined;
  return Math.min(end, position + (begun ? nextPiece : firstPiece) - 1);
}
