import { Platform } from 'react-native';
import { askAudius } from '../catalog/providers/audius.js';
import { radioProvider } from '../catalog/providers/radio.js';
import { withRequestTimeout } from '../catalog/requestTimeout.js';
import { askDeezer } from './deezerService.js';
import { refreshLifeline } from './lifeline.js';
import { isMusicBrainzConfigured, musicBrainzRequest } from './musicBrainzService.js';
import { askSource, sourceState } from './sourceHealth.js';
import { getSyncedLyrics } from './syncedLyrics.js';
import { getYouTubeAudio, keepsToVisiblePlayer } from './youtubeAudio.js';
import { audioHealth, catalogHealth, forgiveYouTube } from './youtubeHealth.js';
import { searchMusic } from './youtubeMusic.js';

// An artist that has been there for ever, asked for by its number: a search is what the service turns away most when it is full.
const knownArtist = 'artist/83d91898-7763-47d7-b03b-b92132375c47';
// An album whose cover has been in the archive for years ("The Dark Side of the Moon"): the smallest thing it can be asked for is what it has of it.
const knownCovers = 'https://coverartarchive.org/release-group/f5093c06-23e3-404f-aeaa-40f72885ee3a';

/**
 * A real question to each source, as small as it can be, in the way the app asks them: what it finds out is what the listener would
 * have found. Each writes down by itself how it went (sourceHealth.js).
 * @type {Record<import('./sourceHealth.js').SourceId, () => Promise<unknown>>}
 */
const questions = {
  audius: () => askAudius(),
  radio: () => radioProvider.ask(),
  musicbrainz: () => musicBrainzRequest(knownArtist, {}, { fresh: true }),
  coverart: () => askSource('coverart', () => withRequestTimeout(undefined, 10_000, async signal => {
    const response = await globalThis.fetch(knownCovers, { headers: { Accept: 'application/json' }, signal });
    if (!response.ok) throw Object.assign(new Error('HTTP ' + response.status), { status: response.status });
  })),
  deezer: () => askDeezer('genre/0', { fresh: true }),
  lrclib: () => getSyncedLyrics({ title: 'Time', artist: 'Pink Floyd' }),
};

/** Asks them all at once, except those that have answered since `after`. A browser cannot ask MusicBrainz (musicBrainzService.js). */
export function checkSources(after = Infinity) {
  return Promise.all(Object.entries(questions).map(([id, ask]) => {
    const known = sourceState(/** @type {import('./sourceHealth.js').SourceId} */ (id));
    if ((known?.state === 'works' && known.at > after) || (id === 'musicbrainz' && !isMusicBrainzConfigured())) return null;
    return ask().catch(() => {});
  }));
}

/** Asks the main catalogue for a search and for the audio of what it finds, unless it is not to be asked for it, and remembers what it answered. */
export async function checkCatalog() {
  forgiveYouTube();
  await refreshLifeline({ every: 0 });
  const song = await searchMusic('éxitos', 'songs').then(page => page.entries[0], () => null);
  if (song) catalogHealth.answered();
  else catalogHealth.failed(0);
  if (!song || keepsToVisiblePlayer()) return;
  await getYouTubeAudio(song.externalId, { platform: Platform.OS }).then(() => audioHealth.answered(), () => audioHealth.failed(0));
}
