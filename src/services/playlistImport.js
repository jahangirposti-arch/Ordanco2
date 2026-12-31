import { withRequestTimeout } from '../catalog/requestTimeout.js';
import { plainTitle } from '../catalog/unbranded.js';
import { getCollectionPage } from './youtubeMusic.js';

/**
 * Import a playlist by its link, as people do when they move to a new app:
 * - YouTube Music and YouTube playlists (and albums) are read directly.
 * - Spotify playlists and albums are read from their public embed page, and each song is then found on
 *   YouTube Music with the same title, a credited artist and a close length (see importRun.js). That page is not an
 *   API: if Spotify changes it, this part stops working while YouTube links keep working. It shows 100 songs at most:
 *   a longer playlist is imported from a file (see songList.js).
 */
const browserAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36';
// YouTube's own limit for a playlist.
const maxSongs = 5000;
/** How many songs of a playlist Spotify's public page shows at most. */
export const spotifyLimit = 100;

/** What a pasted link points to, or null. */
export function parsePlaylistLink(text) {
  const value = String(text ?? '').trim();
  const spotify = /(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?|spotify:)(playlist|album)[/:]([A-Za-z0-9]{10,40})/.exec(value);
  if (spotify) return { source: 'spotify', kind: spotify[1], id: spotify[2] };
  const browse = /music\.youtube\.com\/browse\/(VL[\w-]{10,}|MPRE[\w-]{5,})/.exec(value);
  if (browse) return { source: 'youtube', id: browse[1] };
  const list = /[?&]list=([\w-]{10,})/.exec(value);
  if (list && /(?:youtube\.com|youtu\.be)/.test(value)) return { source: 'youtube', id: 'VL' + list[1] };
  return null;
}

/** The link of what `parsePlaylistLink` read, always written the same way. */
export function playlistUrl({ source, kind, id }) {
  if (source === 'spotify') return `https://open.spotify.com/${kind}/${id}`;
  return id.startsWith('VL') ? 'https://www.youtube.com/playlist?list=' + id.slice(2) : 'https://music.youtube.com/browse/' + id;
}

/** A Spotify title without the edition suffix YouTube Music writes in brackets: "Song - Remastered 2011" → "Song". */
export function plainSpotifyTitle(title) {
  return String(title ?? '').replace(/\s+-\s+(?:.*\b(?:remaster(?:ed)?|remix|version|versión|live|en vivo|edit|mono|stereo|acoustic|feat\.?)\b.*)$/i, '').trim();
}

/** What to tell the listener when a playlist does not come: the app's own words, never those of the network or the parser. */
export function importFailure(error) {
  const ours = error?.message && !['TypeError', 'SyntaxError', 'RangeError', 'AbortError'].includes(error.name);
  return ours ? error.message : 'No se pudo importar la playlist. Comprueba tu conexión e inténtalo de nuevo.';
}

/** The songs of a public Spotify playlist or album: title, artists and length. */
export async function readSpotify({ kind, id }, { signal, fetchImpl = (...args) => globalThis.fetch(...args) } = {}) {
  const html = await withRequestTimeout(signal, 15_000, async deadline => {
    const response = await fetchImpl(`https://open.spotify.com/embed/${kind}/${id}`, { headers: { 'User-Agent': browserAgent, 'Accept-Language': 'es-ES,es;q=0.9' }, signal: deadline });
    if (!response.ok) throw new Error(response.status === 404 ? 'Esa playlist no existe o es privada.' : 'La página de esa playlist no respondió. Inténtalo en un momento.');
    return response.text();
  });
  const data = /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/.exec(html)?.[1];
  const entity = data ? JSON.parse(data)?.props?.pageProps?.state?.data?.entity : null;
  if (!entity?.trackList?.length) throw new Error('No se pudo leer esa playlist. Comprueba que es pública.');
  return {
    title: plainTitle(entity.name || entity.title || 'Playlist importada'),
    songs: entity.trackList.filter(item => item?.title).slice(0, maxSongs).map(item => ({
      title: plainSpotifyTitle(item.title), artist: item.subtitle ?? '', duration: Number(item.duration) > 0 ? Math.round(item.duration / 1000) : undefined,
    })),
  };
}

/**
 * The playlist behind a link: `{ title, tracks }` from YouTube, whose songs are ready to play, or `{ title, songs }` from
 * Spotify, whose songs have to be found. `onProgress(count)` reports the songs read.
 */
export async function readPlaylist(link, { signal, onProgress } = {}) {
  const target = parsePlaylistLink(link);
  if (!target) throw new Error('Pega el enlace de una playlist o un álbum compatible.');
  if (target.source === 'spotify') return readSpotify(target, { signal });
  const first = await getCollectionPage(target.id, { signal });
  const tracks = [...first.tracks];
  let continuation = first.continuation;
  while (continuation && tracks.length < maxSongs && !signal?.aborted) {
    const token = continuation;
    const read = () => getCollectionPage(null, { signal, continuation: token });
    const page = await read().catch(read);
    if (!page.tracks.length) break;
    tracks.push(...page.tracks);
    continuation = page.continuation;
    onProgress?.(tracks.length);
  }
  if (!tracks.length) throw new Error('Esa playlist está vacía o no es pública.');
  return { title: first.collection?.title ?? 'Playlist importada', tracks: tracks.slice(0, maxSongs) };
}
