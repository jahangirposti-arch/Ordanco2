import { coverIndex } from '../theme/coverIndex.js';

/** What tells one cover from another: the album, else the image itself whatever size it is asked for in. */
function coverKey(track) {
  if (track.albumId) return 'album:' + track.albumId;
  const url = track.artworkUrl ?? track.artworkUrls?.[0] ?? track.thumbnailUrl ?? track.thumbnailUrls?.[0];
  // Google's image links end in their size: "…=w120-h120-l90-rj".
  if (url) return url.replace(/=[whs]\d+[\w-]*$/, '');
  // Songs without a picture share the drawn covers.
  return track.artworkAsset ? 'asset:' + track.artworkAsset : 'drawn:' + coverIndex(track);
}

/**
 * The first songs with a cover of their own, up to `count`: for a collage, where two songs of one album would show the
 * same picture twice.
 * @template {{ id?: string }} T
 * @param {Iterable<T>} tracks
 * @returns {T[]}
 */
export function distinctCovers(tracks, count = 4) {
  const seen = new Set();
  const covers = [];
  for (const track of tracks) {
    const key = coverKey(track);
    if (seen.has(key)) continue;
    seen.add(key);
    covers.push(track);
    if (covers.length === count) break;
  }
  return covers;
}
