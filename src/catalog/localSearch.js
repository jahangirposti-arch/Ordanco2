/** @param {string} value */
export function searchKey(value) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
}

/**
 * @template {{ title?: string, artist?: string, genre?: string, album?: string }} T
 * @param {T[]} tracks
 * @param {string} query
 */
export function matchLocalTracks(tracks, query) {
  const value = searchKey(query).trim();
  if (!value) return tracks;
  const terms = value.split(/\s+/);
  return tracks.filter(track => {
    const metadata = searchKey([track.title, track.artist, track.genre, track.album].filter(Boolean).join(' '));
    return terms.every(term => metadata.includes(term));
  });
}
