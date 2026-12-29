import { artistFaces } from '../theme/artistFaces.js';
import { useArtistFont } from '../theme/artistFonts.js';

/** @param {string} font @returns {string | undefined} */
const fileOf = font => (Object.hasOwn(artistFaces, font) ? 'Artist' + font : undefined);

/** The type face a cover can be drawn with now: one of those that come in a file is read first (`ready`), and the one of the titles takes the place of one that could not be. */
export function useCoverFont(font) {
  const state = useArtistFont(fileOf(font));
  return { font: state === 'failed' ? 'display' : font, ready: state !== 'waiting' };
}
