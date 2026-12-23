/** @typedef {import('../library/listeningLibrary.js').FolioTrack} FolioTrack */

/** @param {string | undefined} text */
function normalized(text) {
  return typeof text === 'string' ? text.normalize('NFKC').trim().toLowerCase()
    .replace(/[’‘]/g, "'").replace(/[‐‑–—]/g, '-').replace(/\s+/g, ' ') : '';
}

/** @param {FolioTrack} track */
function recordingCode(track) {
  const value = normalized(track.isrc).replace(/[-\s]/g, '');
  return /^[a-z]{2}[a-z0-9]{3}\d{7}$/.test(value) ? value : '';
}

/** @param {FolioTrack} track */
function descriptionKey(track) {
  if (!(typeof track.duration === 'number' && Number.isFinite(track.duration) && track.duration > 0)) return '';
  const artist = normalized(track.artist);
  const title = normalized(track.title);
  // Imported files can share the placeholder artist and filename without being the same recording.
  return artist && artist !== 'tu música' && title ? JSON.stringify([artist, title]) : '';
}

/** @param {FolioTrack} left @param {FolioTrack} right */
export function sameRecording(left, right) {
  if (left.id === right.id) return true;
  const leftCode = recordingCode(left);
  const rightCode = recordingCode(right);
  if (leftCode && rightCode) return leftCode === rightCode;
  const key = descriptionKey(left);
  return !!key && key === descriptionKey(right) && Math.abs((left.duration ?? 0) - (right.duration ?? 0)) <= 2;
}

/** @template {FolioTrack} T @param {T[]} tracks */
export function recordingIndex(tracks) {
  /** @type {Map<string, T>} */
  const byId = new Map();
  /** @type {Map<string, T>} */
  const byCode = new Map();
  /** @type {Map<string, T[]>} */
  const byDescription = new Map();

  /** @param {FolioTrack} track */
  function find(track) {
    const code = recordingCode(track);
    const direct = byId.get(track.id) ?? byCode.get(code);
    if (direct) return direct;
    const group = byDescription.get(descriptionKey(track));
    if (!group) return undefined;
    // An untagged copy must never bridge two different known recording codes.
    if (code && group.some(item => recordingCode(item) && Math.abs((item.duration ?? 0) - (track.duration ?? 0)) <= 2)) return undefined;
    return group.find(item => sameRecording(item, track));
  }

  /** @param {T} track */
  function add(track) {
    byId.set(track.id, track);
    const code = recordingCode(track);
    if (code) byCode.set(code, track);
    const key = descriptionKey(track);
    if (key) {
      const group = byDescription.get(key);
      if (group) group.push(track);
      else byDescription.set(key, [track]);
    }
  }
  for (const track of tracks) add(track);
  return { find, add };
}

/** @template {FolioTrack} T @param {T[]} tracks @param {FolioTrack[]} [exclude] @returns {T[]} */
export function uniqueRecordings(tracks, exclude = []) {
  const index = recordingIndex(exclude);
  const result = [];
  for (const track of tracks) {
    if (!track?.id) continue;
    const existing = index.find(track);
    if (!existing) result.push(track);
    if (existing?.id === track.id) continue;
    index.add(track);
  }
  return result;
}
