import { splitTitle } from '../catalog/cleanTitle.js';
import { hasAlternateVersionLabel } from '../catalog/recordingVersions.js';
import { isVideoStill } from '../library/videoThumbnails.js';
import { isSameSong, matchWords, searchMusic } from './youtubeMusic.js';

/** The key of these covers among the answers that are kept. */
export const albumCoverQuery = 'album-cover';

/** The title of a song without what its video adds to it: the artist before a dash and the notes in brackets. */
function plainTitle({ title, primaryArtist, artist }) {
  const { name } = splitTitle(title);
  const dash = /^(.{1,80}?)\s+[-–—]\s+(.+)$/.exec(name);
  const by = matchWords(primaryArtist || artist);
  return dash && by && matchWords(dash[1]) === by ? dash[2] : name;
}

/**
 * Whether a song has no cover but a still of its video, and enough is known of it to look for the one of its record.
 * @param {{ title?: string, artist?: string, primaryArtist?: string, artworkUrl?: string, artworkAsset?: any, kind?: string, live?: boolean } | null | undefined} track
 */
export function lacksAlbumCover(track) {
  return Boolean(track?.title && (track.primaryArtist || track.artist) && track.kind !== 'station' && !track.live && !track.artworkAsset && isVideoStill(track.artworkUrl));
}

/**
 * The cover of the record a song is in, for one that came with a still of its video: the one of the same song in the catalogue, by the
 * same artist, which is a square picture and much larger. A live take or a remix never gets the cover of the studio one. Null without it.
 * @param {any} track @param {any} [options]
 */
export async function findAlbumCover(track, options) {
  if (!lacksAlbumCover(track)) return null;
  // A video lasts what it wants: its story may go on without music, so its length says nothing here.
  const wanted = { ...track, title: plainTitle(track), duration: undefined };
  const other = hasAlternateVersionLabel(track.title);
  const { entries } = await searchMusic(`${wanted.title} ${track.primaryArtist || track.artist}`, 'songs', options);
  const song = entries.find(entry => entry.artworkUrl && !isVideoStill(entry.artworkUrl) && hasAlternateVersionLabel(entry.title) === other && isSameSong(wanted, entry));
  if (!song) return null;
  const { artworkUrl, artworkUrls, artworkLargeUrls, thumbnailUrl, thumbnailUrls } = song;
  return { artworkUrl, artworkUrls, artworkLargeUrls, thumbnailUrl, thumbnailUrls };
}
