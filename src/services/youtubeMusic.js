import { withRequestTimeout } from '../catalog/requestTimeout.js';
import { audienceText, ownerName, plainAbout, plainTitle } from '../catalog/unbranded.js';
import { hasLifeline, lifeline, refreshLifeline } from './lifeline.js';
import { learnVisitorIdentity, visitorIdentity } from './youtubeAudio.js';
import { isOfRecord, isVideoId, rankYouTubeVideos } from './youtubeData.js';
import { cleanYouTubeCredit } from './youtubeCredit.js';
import { throughGate } from './youtubeGate.js';
import { catalogHealth, pageHealth } from './youtubeHealth.js';
import { readResultsPage } from './youtubePage.js';

/**
 * YouTube Music's own web API (the WEB_REMIX client of youtubei): songs, albums, artists, playlists and radio
 * with clean metadata, no key and no quota. It is unofficial: personal use only. The client values follow
 * youtubei.js 18.3 (October 2026); when YouTube retires them the app finds out the new one by itself (renewClient).
 *
 * Responses are read by renderer name wherever they appear, not by fixed paths, so a reshuffled page
 * layout keeps working.
 */
export const musicClient = Object.freeze({ name: 'WEB_REMIX', id: 67, version: '1.20250219.01.00' });
const endpointBase = 'https://www.youtube.com/youtubei/v1/';
const browserAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36';

// SearchFilter { filters: { musicSearchType: { song | video | album | artist | playlist: true } } }, as YouTube Music sends it.
export const searchFilters = Object.freeze({
  songs: 'EgWKAQIIAQ%3D%3D', videos: 'EgWKAQIQAQ%3D%3D', albums: 'EgWKAQIYAQ%3D%3D', artists: 'EgWKAQIgAQ%3D%3D', playlists: 'EgWKAQIoAQ%3D%3D',
});

export class YouTubeMusicError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'YouTubeMusicError';
    this.status = status;
  }
}

function deviceRegion() {
  try {
    const region = /[-_]([A-Z]{2})\b/.exec(Intl.DateTimeFormat().resolvedOptions().locale)?.[1];
    return region ?? 'US';
  } catch {
    return 'US';
  }
}

// When YouTube Music answers "too many requests", the app stops asking it for a while (2, 5, then 10 minutes)
// and the screens keep what they already show.
const pauses = [2, 5, 10];
let pause = { until: 0, strikes: 0 };

/** Forget the pause, as a fresh launch. */
export function resetMusicPause() {
  pause = { until: 0, strikes: 0 };
}

function limited() {
  const minutes = Math.max(1, Math.ceil((pause.until - Date.now()) / 60_000));
  return new YouTubeMusicError('El catálogo está limitando las consultas. Vuelve a intentarlo en ' + minutes + ' min.', 429);
}

const defaultFetch = (...args) => globalThis.fetch(...args);
// The version YouTube Music's own page says it is, once it has been asked.
let learned = '';
let learnedAt = 0;
const learnEvery = 30 * 60_000;

/** The version the requests say: the newest of the app's, the one of its file (lifeline.js) and the one that was learnt. They are dates, so they sort as text. */
const musicVersion = () => [musicClient.version, lifeline().music ?? '', learned].sort().at(-1);

/** Asked once for all the requests that are refused at the same time. @type {Promise<void> | null} */
let learning = null;

function learnMusicVersion(fetchImpl) {
  if (learning || Date.now() - learnedAt < learnEvery) return learning;
  learnedAt = Date.now();
  learning = withRequestTimeout(undefined, 5000, async deadline => {
    const response = await fetchImpl('https://music.youtube.com/sw.js_data', { headers: { 'User-Agent': browserAgent }, signal: deadline });
    learned = /"(1\.20\d{6}\.\d{2}\.\d{2})"/.exec(response.ok ? await response.text() : '')?.[1] ?? learned;
  }).catch(() => {}).finally(() => { learning = null; });
  return learning;
}

/** Whether the requests can say now that they are a newer YouTube Music than the `refused` one. */
async function renewClient(refused, fetchImpl) {
  if (!hasLifeline()) return false;
  if (musicVersion() === refused) await Promise.all([learnMusicVersion(fetchImpl), refreshLifeline()]);
  return musicVersion() !== refused;
}

// What it answers to a client it no longer knows: a refusal, or something that is not what was asked for.
const isRefusal = error => error?.name === 'SyntaxError' || (error?.name === 'YouTubeMusicError' && error.status >= 400 && error.status < 500 && error.status !== 429);

/** POST one youtubei endpoint as YouTube Music's web player. If it refuses who the app says it is, the app finds out who to be and asks again. */
export async function musicRequest(endpoint, body, { signal, fetchImpl = defaultFetch, region = deviceRegion() } = {}) {
  if (catalogHealth.resting) throw new YouTubeMusicError('El catálogo no responde.', 503);
  const version = musicVersion();
  try {
    return await askMusic(endpoint, body, { signal, fetchImpl, region, version });
  } catch (error) {
    if (!isRefusal(error) || signal?.aborted || !await renewClient(version, fetchImpl)) throw error;
    return askMusic(endpoint, body, { signal, fetchImpl, region, version: musicVersion() });
  }
}

/** One request, through the app's request gate. */
async function askMusic(endpoint, body, { signal, fetchImpl, region, version }) {
  if (pause.until > Date.now()) throw limited();
  return throughGate(() => withRequestTimeout(signal, 12_000, async deadline => {
    if (pause.until > Date.now()) throw limited();
    const visitor = visitorIdentity();
    const response = await fetchImpl(endpointBase + endpoint + '?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Accept': '*/*',
        'Content-Type': 'application/json',
        'User-Agent': browserAgent,
        'X-Goog-Visitor-Id': visitor,
        'X-Youtube-Client-Name': String(musicClient.id),
        'X-Youtube-Client-Version': version,
      },
      body: JSON.stringify({
        context: { client: { clientName: musicClient.name, clientVersion: version, hl: 'es', gl: region, visitorData: visitor, userAgent: browserAgent } },
        isAudioOnly: true,
        ...body,
      }),
      signal: deadline,
    });
    if (response.status === 429) {
      const minutes = pauses[Math.min(pause.strikes, pauses.length - 1)];
      pause = { until: Date.now() + minutes * 60_000, strikes: pause.strikes + 1 };
      throw limited();
    }
    if (!response.ok) throw new YouTubeMusicError('No se pudo consultar el catálogo.', response.status);
    const data = await response.json();
    pause.strikes = 0;
    learnVisitorIdentity(data?.responseContext?.visitorData);
    return data;
  }), { signal });
}

/** Every value stored under `key`, in document order, without looking inside matches. */
export function collect(node, key, found = []) {
  if (Array.isArray(node)) {
    for (const item of node) collect(item, key, found);
  } else if (node && typeof node === 'object') {
    for (const name of Object.keys(node)) {
      if (name === key) found.push(node[name]);
      else collect(node[name], key, found);
    }
  }
  return found;
}

function findFirst(node, key) {
  if (Array.isArray(node)) {
    for (const item of node) {
      const value = findFirst(item, key);
      if (value !== undefined) return value;
    }
  } else if (node && typeof node === 'object') {
    if (Object.hasOwn(node, key)) return node[key];
    for (const name of Object.keys(node)) {
      const value = findFirst(node[name], key);
      if (value !== undefined) return value;
    }
  }
  return undefined;
}

const runsOf = text => Array.isArray(text?.runs) ? text.runs.filter(run => typeof run?.text === 'string')
  : typeof text?.simpleText === 'string' ? [{ text: text.simpleText }] : [];
const join = list => list.map(run => run.text).join('').replace(/\s+/g, ' ').trim();
const plain = text => join(runsOf(text));
const browseOf = run => run?.navigationEndpoint?.browseEndpoint;
const pageTypeOf = endpoint => endpoint?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType;
const isArtistRun = run => /^UC[\w-]{10,}$/.test(browseOf(run)?.browseId ?? '');
const isAlbumRun = run => (browseOf(run)?.browseId ?? '').startsWith('MPRE');
const durationPattern = /^\d{1,2}(?::\d{2}){1,2}$/;
const yearPattern = /^(?:19|20)\d{2}$/;
// A play or view count, which is never part of the credit.
const countPattern = /\d.*\b(?:reproducciones|visualizaciones|views?|plays?)\b/i;

function seconds(text) {
  return text.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

/** Runs split at the " • " separators YouTube Music puts between credit, album, year and length. */
function segments(runs) {
  const parts = [[]];
  for (const run of runs) {
    if (/^\s*[•·]\s*$/.test(run.text)) parts.push([]);
    else parts.at(-1).push(run);
  }
  return parts.filter(part => join(part));
}

function unique(list) {
  return [...new Set(list.filter(Boolean))];
}

/** Square covers in the sizes the app asks for, from YouTube Music's resizable image links. */
export function artworkFrom(node) {
  const list = findFirst(node, 'thumbnails');
  const thumbnails = Array.isArray(list) ? list.filter(item => /^https:\/\//.test(item?.url ?? '')) : [];
  if (!thumbnails.length) return {};
  const best = thumbnails.reduce((a, b) => ((b.width ?? 0) > (a.width ?? 0) ? b : a));
  const sized = size => /=w\d+-h\d+[^/]*$/.test(best.url) ? best.url.replace(/=w\d+-h\d+[^/]*$/, `=w${size}-h${size}-l90-rj`)
    : /=s\d+[^/]*$/.test(best.url) ? best.url.replace(/=s\d+[^/]*$/, `=s${size}`) : best.url;
  const [small, medium, large] = [226, 544, 1200].map(sized);
  return {
    artworkUrl: medium, artworkUrls: unique([medium, large, small]), artworkLargeUrls: unique([large, medium]),
    thumbnailUrl: small, thumbnailUrls: unique([small, medium]),
  };
}

function makeSong({ videoId, title, details, extra = [], cover, videoType, context = {} }) {
  if (!isVideoId(videoId) || !title || videoType === 'MUSIC_VIDEO_TYPE_PODCAST_EPISODE') return null;
  const parts = segments(details);
  const artistRuns = details.filter(isArtistRun);
  const credit = parts.find(part => part.some(isArtistRun));
  const albumRun = details.find(isAlbumRun);
  const durationText = [...details, ...extra].map(run => run.text.trim()).filter(text => durationPattern.test(text)).at(-1);
  // Without linked artists, the first part is the credit unless it is the album, a year or a length.
  const loose = parts.find(part => !part.some(isAlbumRun) && !durationPattern.test(join(part)) && !yearPattern.test(join(part))
    && !countPattern.test(join(part)));
  const artist = cleanYouTubeCredit((credit ? join(credit) : context.artist ?? (loose ? join(loose) : '')) || 'Varios artistas');
  const covers = artworkFrom(cover);
  return {
    id: 'youtube:' + videoId,
    providerId: 'youtube',
    externalId: videoId,
    kind: 'youtube-song',
    title,
    artist,
    creatorId: artistRuns.length ? browseOf(artistRuns[0]).browseId : context.creatorId,
    // The first credited artist, whose page creatorId opens; listening stats count the song for them.
    primaryArtist: artistRuns.length ? artistRuns[0].text.trim() : undefined,
    album: albumRun?.text ?? context.album,
    albumId: browseOf(albumRun)?.browseId ?? context.albumId,
    duration: durationText ? seconds(durationText) : undefined,
    availability: 'public',
    musicVideoType: videoType,
    ...(covers.artworkUrl ? covers : context.covers ?? {}),
    youtubeUrl: 'https://music.youtube.com/watch?v=' + videoId,
  };
}

/** A song row of a search, album, playlist or artist page. Greyed-out (unavailable) rows are skipped. */
export function songFromItem(item, context) {
  if (!item || item.musicItemRendererDisplayPolicy === 'MUSIC_ITEM_RENDERER_DISPLAY_POLICY_GREY_OUT') return null;
  const columns = (item.flexColumns ?? []).map(column => runsOf(column?.musicResponsiveListItemFlexColumnRenderer?.text));
  const fixed = (item.fixedColumns ?? []).flatMap(column => runsOf(column?.musicResponsiveListItemFixedColumnRenderer?.text));
  const watch = columns[0]?.[0]?.navigationEndpoint?.watchEndpoint ?? findFirst(item.overlay, 'watchEndpoint');
  return makeSong({
    videoId: item.playlistItemData?.videoId ?? watch?.videoId,
    title: join(columns[0] ?? []),
    // Each column is its own part: credit, play count, album. Album pages and artists' popular songs give no
    // " • " between them, so without a separator the credit would run into the play count and the album.
    details: columns.slice(1).filter(column => column.length).flatMap((column, index) => (index ? [{ text: ' • ' }, ...column] : column)),
    extra: fixed,
    cover: item.thumbnail,
    videoType: watch?.watchEndpointMusicSupportedConfigs?.watchEndpointMusicConfig?.musicVideoType,
    context,
  });
}

function itemColumns(item) {
  return (item.flexColumns ?? []).map(column => runsOf(column?.musicResponsiveListItemFlexColumnRenderer?.text));
}

function albumEntry({ id, title, details, cover, artist, creatorId }) {
  if (!id?.startsWith('MPRE') || !title) return null;
  const parts = segments(details);
  const credit = parts.find(part => part.some(isArtistRun));
  const artistRun = details.find(isArtistRun);
  const year = details.map(run => run.text.trim()).find(text => yearPattern.test(text)) ?? /\b(?:19|20)\d{2}\b/.exec(join(details))?.[0];
  const type = parts.find(part => part !== credit && !yearPattern.test(join(part)));
  return {
    id, providerId: 'youtube', kind: 'album', title,
    artist: credit ? join(credit) : artist,
    creatorId: artistRun ? browseOf(artistRun).browseId : creatorId,
    typeLabel: type ? join(type) : undefined,
    releaseYear: year ? Number(year) : undefined,
    description: '',
    ...artworkFrom(cover),
    creditUrl: 'https://music.youtube.com/browse/' + id,
  };
}

export function albumFromItem(item) {
  const columns = itemColumns(item);
  return albumEntry({ id: item.navigationEndpoint?.browseEndpoint?.browseId, title: join(columns[0] ?? []), details: columns.slice(1).flat(), cover: item.thumbnail });
}

function artistEntry({ id, name, details, cover }) {
  if (!/^UC[\w-]{10,}$/.test(id ?? '') || !name) return null;
  // How many hear them.
  const subscribers = segments(details).map(join).find(text => /\d/.test(text) && !yearPattern.test(text));
  return { id, providerId: 'youtube', name, subscribers: audienceText(subscribers), ...artworkFrom(cover), creditUrl: 'https://music.youtube.com/channel/' + id };
}

export function artistFromItem(item) {
  const columns = itemColumns(item);
  return artistEntry({ id: item.navigationEndpoint?.browseEndpoint?.browseId, name: join(columns[0] ?? []), details: columns.slice(1).flat(), cover: item.thumbnail });
}

export function playlistFromItem(item) {
  const columns = itemColumns(item);
  const id = item.navigationEndpoint?.browseEndpoint?.browseId;
  const title = join(columns[0] ?? []);
  if (!/^VL[\w-]{10,}$/.test(id ?? '') || !title) return null;
  const parts = segments(columns.slice(1).flat());
  const author = parts.find(part => part.some(isArtistRun)) ?? parts.find(part => !/\d/.test(join(part)));
  return { id, providerId: 'youtube', kind: 'playlist', title: plainTitle(title), artist: author ? ownerName(cleanYouTubeCredit(join(author))) : undefined, description: '', ...artworkFrom(item.thumbnail),
    creditUrl: 'https://music.youtube.com/playlist?list=' + id.slice(2) };
}

function continuationOf(data) {
  const next = findFirst(data, 'nextContinuationData')?.continuation ?? findFirst(data, 'continuationCommand')?.token;
  return typeof next === 'string' && next ? next : null;
}

function uniqueById(list) {
  return [...new Map(list.filter(Boolean).map(entry => [entry.id, entry])).values()];
}

const readers = { songs: item => songFromItem(item), videos: item => songFromItem(item), albums: albumFromItem, artists: artistFromItem, playlists: playlistFromItem };

/** One page of a filtered search, and the token of the next page. */
export function parseSearch(data, mode) {
  const read = readers[mode] ?? readers.songs;
  return { entries: uniqueById(collect(data, 'musicResponsiveListItemRenderer').map(read)), continuation: continuationOf(data) };
}

export async function searchMusic(query, mode, { continuation, ...options } = {}) {
  const body = continuation ? { continuation } : { query: String(query).trim().slice(0, 150), params: searchFilters[mode] ?? searchFilters.songs };
  return parseSearch(await musicRequest('search', body, options), mode);
}

/** The songs of YouTube's ordinary page of results: uploads, with the channel for an artist. For when the search of YouTube Music fails. */
export async function searchYouTubePage(query, { signal, fetchImpl = defaultFetch } = {}) {
  if (pageHealth.resting) return [];
  const asked = Date.now();
  try {
    const html = await throughGate(() => withRequestTimeout(signal, 9000, async deadline => {
      const response = await fetchImpl('https://www.youtube.com/results?hl=es&sp=EgIQAQ%253D%253D&search_query=' + encodeURIComponent(String(query).trim().slice(0, 150)),
        { headers: { 'Accept-Language': 'es-ES,es;q=0.9', 'User-Agent': browserAgent }, signal: deadline });
      if (!response.ok) throw new YouTubeMusicError('No se pudo consultar el catálogo.', response.status);
      return response.text();
    }), { signal });
    pageHealth.answered();
    return uniqueById(readResultsPage(html).map(video => makeSong({ videoId: video.videoId, title: plain(video.title), details: runsOf(video.longBylineText ?? video.ownerText),
      extra: runsOf(video.lengthText), cover: video.thumbnail })));
  } catch (error) {
    if (!signal?.aborted) pageHealth.failed(Date.now() - asked);
    throw error;
  }
}

/** An album or playlist page: its details and songs, which share the album cover and credit when they have none. */
export function parseCollectionPage(data, id) {
  const header = findFirst(data, 'musicResponsiveHeaderRenderer') ?? findFirst(data, 'musicDetailHeaderRenderer')
    ?? findFirst(data, 'musicEditablePlaylistDetailHeaderRenderer');
  const album = id.startsWith('MPRE');
  const title = album ? plain(header?.title) : plainTitle(plain(header?.title));
  const headerRuns = [...runsOf(header?.straplineTextOne), ...runsOf(header?.subtitle)];
  const artistRun = headerRuns.find(isArtistRun);
  const year = runsOf(header?.subtitle).map(run => run.text.trim()).find(text => yearPattern.test(text));
  const covers = artworkFrom(header?.thumbnail);
  const credit = artistRun?.text ?? (plain(header?.straplineTextOne) || undefined);
  const artist = album ? credit : ownerName(credit);
  const description = plainAbout(plain(findFirst(header?.description, 'description') ?? header?.description) || '');
  const context = { artist, creatorId: artistRun ? browseOf(artistRun).browseId : undefined, album: album ? title : undefined,
    albumId: album ? id : undefined, covers: covers.artworkUrl ? covers : undefined };
  const tracks = uniqueById(collect(data, 'musicResponsiveListItemRenderer').map(item => songFromItem(item, context)));
  // The album as audio: its rows play the videos of its songs, but all of them name the list that has the songs of the record.
  const audioList = album ? collect(collect(data, 'musicShelfRenderer'), 'playlistId').find(value => /^OLAK5uy_[\w-]+$/.test(value)) : undefined;
  const collection = title ? {
    id, providerId: 'youtube', kind: album ? 'album' : 'playlist', title, artist, creatorId: context.creatorId,
    releaseYear: year ? Number(year) : undefined, description, ...covers, trackCount: tracks.length || undefined,
    creditUrl: album ? 'https://music.youtube.com/browse/' + id : 'https://music.youtube.com/playlist?list=' + id.replace(/^VL/, ''),
  } : null;
  return { collection, tracks, continuation: continuationOf(data), audioList };
}

/** Songs of a playlist continuation page. */
export function parseContinuation(data) {
  return { tracks: uniqueById(collect(data, 'musicResponsiveListItemRenderer').map(item => songFromItem(item))), continuation: continuationOf(data) };
}

export async function getCollectionPage(id, { continuation, ...options } = {}) {
  if (continuation) return parseContinuation(await musicRequest('browse', { continuation }, options));
  return parseCollectionPage(await musicRequest('browse', { browseId: id }, options), id);
}

/** An artist page: profile, top songs (and the playlist with all of them), albums and singles, and related artists. */
export function parseArtistPage(data, id) {
  const header = findFirst(data, 'musicImmersiveHeaderRenderer') ?? findFirst(data, 'musicVisualHeaderRenderer')
    ?? findFirst(data, 'musicResponsiveHeaderRenderer');
  const name = plain(header?.title);
  const creator = name ? {
    id, providerId: 'youtube', name, bio: plain(header?.description) || undefined,
    subscribers: audienceText(plain(header?.monthlyListenerCount)) || audienceText(plain(findFirst(header, 'subscriberCountText')), 'seguidores') || undefined,
    ...artworkFrom(header?.foregroundThumbnail ?? header?.thumbnail), creditUrl: 'https://music.youtube.com/channel/' + id,
  } : null;
  const shelves = collect(data, 'musicShelfRenderer');
  const context = { artist: name || undefined, creatorId: id };
  const tracks = uniqueById(shelves.flatMap(shelf => collect(shelf.contents, 'musicResponsiveListItemRenderer')).map(item => songFromItem(item, context)));
  const songsBrowseId = shelves.map(shelf => shelf.bottomEndpoint?.browseEndpoint?.browseId ?? browseOf(runsOf(shelf.title)[0])?.browseId)
    .find(value => /^VL[\w-]{10,}$/.test(value ?? ''));
  const albums = [];
  const related = [];
  for (const card of collect(data, 'musicTwoRowItemRenderer')) {
    const endpoint = card.navigationEndpoint?.browseEndpoint;
    const type = pageTypeOf(endpoint);
    if (type === 'MUSIC_PAGE_TYPE_ALBUM') {
      albums.push(albumEntry({ id: endpoint.browseId, title: plain(card.title), details: runsOf(card.subtitle), cover: card.thumbnailRenderer, artist: name, creatorId: id }));
    } else if (type === 'MUSIC_PAGE_TYPE_ARTIST' && endpoint.browseId !== id) {
      related.push(artistEntry({ id: endpoint.browseId, name: plain(card.title), details: runsOf(card.subtitle), cover: card.thumbnailRenderer }));
    }
  }
  // The artist's radio ("Radio" on YouTube Music): a watch endpoint whose playlist starts with RDEM.
  const radio = collect(header, 'watchEndpoint').find(endpoint => /^RDEM/.test(endpoint?.playlistId ?? ''));
  return { creator, tracks, songsBrowseId, albums: uniqueById(albums), related: uniqueById(related),
    radio: radio ? { videoId: radio.videoId, playlistId: radio.playlistId } : null };
}

export async function getArtistPage(id, options) {
  return parseArtistPage(await musicRequest('browse', { browseId: id }, options), id);
}

function songFromPanel(item) {
  const watch = item?.navigationEndpoint?.watchEndpoint;
  return makeSong({
    videoId: item?.videoId ?? watch?.videoId,
    title: plain(item?.title),
    details: runsOf(item?.longBylineText).length ? runsOf(item.longBylineText) : runsOf(item?.shortBylineText),
    extra: runsOf(item?.lengthText),
    cover: item?.thumbnail,
    videoType: watch?.watchEndpointMusicSupportedConfigs?.watchEndpointMusicConfig?.musicVideoType,
  });
}

/** The songs of a "next" answer: the song itself first, then its radio. */
export function parseUpNext(data) {
  return uniqueById(collect(data, 'playlistPanelVideoRenderer').map(songFromPanel));
}

/** The words of a title or a name, to compare: without brackets, accents, case or punctuation. */
export const matchWords = value => String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/\s*[([][^)\]]*[)\]]/g, ' ').replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Whether a YouTube Music song is the same song as `track`: same title words, a credited artist, a close length. */
export function isSameSong(track, candidate) {
  if (!candidate?.title || matchWords(candidate.title) !== matchWords(track?.title)) return false;
  const artist = matchWords(track.primaryArtist || String(track.artist ?? '').split(/\s*(?:&|,|\bfeat\.?|\bft\.?)\s*/i)[0]);
  if (!artist || !matchWords(candidate.artist).includes(artist)) return false;
  return !(track.duration && candidate.duration) || Math.abs(track.duration - candidate.duration) <= 10;
}

/**
 * The YouTube Music song that is the same recording as a track from another catalog (MusicBrainz, Deezer…).
 * Its catalogued songs are the official audio, so they are tried before any other upload.
 */
export async function findSameSong(track, options) {
  if (!track?.title || !(track.primaryArtist || track.artist)) return null;
  const page = await searchMusic(`${track.title} ${track.primaryArtist || track.artist}`, 'songs', options);
  return page.entries.find(candidate => isSameSong(track, candidate)) ?? null;
}

/** A YouTube Music result as the Data API describes an upload, so `rankYouTubeVideos` can check it. Its credit stands in for the channel. */
function asUpload(song) {
  return {
    id: song.externalId, snippet: { title: song.title, channelTitle: song.artist ?? '', liveBroadcastContent: 'none' },
    contentDetails: { duration: song.duration > 0 ? 'PT' + song.duration + 'S' : '' },
    status: { privacyStatus: 'public', embeddable: true, uploadStatus: 'processed' },
  };
}

/**
 * Every YouTube Music upload of a recording from another catalog (MusicBrainz, Deezer…), best first, with no
 * key and no quota. Its songs and its music videos are searched at once: a song with the same title, artist and
 * length is the official audio and comes first; then songs and videos whose title, credit, length and edition
 * pass the same checks as any upload ("Artista - Título (Video oficial)", remasters…). Without a match, both are
 * searched again by the title alone, which finds songs credited differently.
 */
export async function findOnYouTubeMusic(track, options) {
  const artist = track?.primaryArtist || track?.artist;
  if (!track?.title || !artist) throw new Error('Faltan el título o el artista necesarios para buscar la canción.');
  async function search(query) {
    const [songs, videos] = await Promise.allSettled([searchMusic(query, 'songs', options), searchMusic(query, 'videos', options)]);
    if (songs.status === 'rejected' && videos.status === 'rejected') {
      // Asked to slow down, the app does: its other page is not a way round that.
      const uploads = songs.reason?.status === 429 || options?.signal?.aborted || !hasLifeline() ? [] : await searchYouTubePage(query, options).catch(() => []);
      if (!uploads.length) throw songs.reason;
      return rankYouTubeVideos(track, uploads.map(asUpload));
    }
    const entries = [songs, videos].flatMap(result => (result.status === 'fulfilled' ? result.value.entries : []));
    const exact = songs.status === 'fulfilled' ? songs.value.entries.filter(song => isSameSong(track, song)) : [];
    const ranked = rankYouTubeVideos(track, entries.map(asUpload));
    // A song of the record goes before any video, which may have more than the song: people talking, a story, a pause.
    const ofRecord = new Set(entries.filter(isOfRecord).map(song => song.externalId));
    return [...new Set([...exact.map(song => song.externalId), ...ranked.filter(id => ofRecord.has(id)), ...ranked])];
  }
  const found = await search(`${track.title} ${artist}`);
  if (found.length || options?.signal?.aborted) return found;
  return search(track.title);
}

/** YouTube Music's radio for a song (the song itself comes first). */
export async function getRadio(videoId, options) {
  if (!isVideoId(videoId)) return [];
  return parseUpNext(await musicRequest('next', {
    videoId, playlistId: 'RDAMVM' + videoId, params: 'wAEB', enablePersistentPlaylistPanel: true, tunerSettingValue: 'AUTOMIX_SETTING_NORMAL',
    watchEndpointMusicSupportedConfigs: { watchEndpointMusicConfig: { hasPersistentPlaylistPanel: true, musicVideoType: 'MUSIC_VIDEO_TYPE_ATV' } },
  }, options));
}

/** The details of one song, to restore a queue or a favourite saved before its details were known. */
export async function getSong(videoId, options) {
  if (!isVideoId(videoId)) return null;
  const songs = parseUpNext(await musicRequest('next', { videoId, enablePersistentPlaylistPanel: true }, options));
  return songs.find(song => song.externalId === videoId) ?? null;
}

/** How many songs are asked for at once. */
export const songsPerRequest = 100;

/**
 * One request for many songs. YouTube Music refuses all of them when a single one does not exist, so then each half is asked
 * for on its own, until it is found; `left.splits` is how many times that is done.
 */
async function askSongs(ids, options, left) {
  try {
    return parseUpNext(await musicRequest('music/get_queue', { videoIds: ids }, options));
  } catch (error) {
    // It says 404 or, for the very same songs, 500.
    if (error?.status !== 404 && error?.status !== 500) throw error;
    if (ids.length === 1 || left.splits <= 0) return [];
    left.splits--;
    const half = Math.ceil(ids.length / 2);
    return [...await askSongs(ids.slice(0, half), options, left), ...await askSongs(ids.slice(half), options, left)];
  }
}

/** The details of many songs at once, in the order of `videoIds`; a song YouTube Music no longer has is left out. */
export async function getSongs(videoIds, options) {
  const ids = [...new Set(videoIds.filter(isVideoId))];
  const songs = new Map();
  for (let start = 0; start < ids.length; start += songsPerRequest) {
    for (const song of await askSongs(ids.slice(start, start + songsPerRequest), options, { splits: 40 })) songs.set(song.externalId, song);
  }
  return ids.map(id => songs.get(id)).filter(Boolean);
}

/** A carousel card (musicTwoRowItemRenderer): an album, a playlist, an artist or a song (or its video). */
export function entryFromCard(card) {
  const endpoint = card?.navigationEndpoint;
  const browse = endpoint?.browseEndpoint;
  const title = plain(card?.title);
  const details = runsOf(card?.subtitle);
  const cover = card?.thumbnailRenderer;
  if (browse?.browseId) {
    const type = pageTypeOf(browse);
    if (type === 'MUSIC_PAGE_TYPE_ALBUM' || browse.browseId.startsWith('MPRE')) return albumEntry({ id: browse.browseId, title, details, cover });
    if (type === 'MUSIC_PAGE_TYPE_ARTIST' || /^UC[\w-]{10,}$/.test(browse.browseId)) return artistEntry({ id: browse.browseId, name: title, details, cover });
    if (/^VL[\w-]{10,}$/.test(browse.browseId) && title) {
      // "Playlist • YouTube Music" or the artists it mixes; neither the type word nor the service is a credit.
      const credit = segments(details).map(join).filter(text => !/^(?:playlist|lista|mix)$/i.test(text)).join(' · ');
      return { id: browse.browseId, providerId: 'youtube', kind: 'playlist', title: plainTitle(title), artist: credit ? ownerName(cleanYouTubeCredit(credit)) : undefined, description: '',
        ...artworkFrom(cover), creditUrl: 'https://music.youtube.com/playlist?list=' + browse.browseId.slice(2) };
    }
    return null;
  }
  const watch = endpoint?.watchEndpoint;
  if (!watch?.videoId) return null;
  return makeSong({ videoId: watch.videoId, title, details, cover,
    videoType: watch.watchEndpointMusicSupportedConfigs?.watchEndpointMusicConfig?.musicVideoType });
}

function shelfEntry(item) {
  if (item?.musicTwoRowItemRenderer) return entryFromCard(item.musicTwoRowItemRenderer);
  const row = item?.musicResponsiveListItemRenderer;
  if (!row) return null;
  const browseId = row.navigationEndpoint?.browseEndpoint?.browseId ?? '';
  if (/^UC[\w-]{10,}$/.test(browseId)) return artistFromItem(row);
  if (browseId.startsWith('MPRE')) return albumFromItem(row);
  if (/^VL[\w-]{10,}$/.test(browseId)) return playlistFromItem(row);
  return songFromItem(row);
}

/** Every titled carousel of a page ("Selecciones rápidas", "Últimos lanzamientos"…) with its entries. */
export function parseShelves(data) {
  return collect(data, 'musicCarouselShelfRenderer').map(shelf => {
    const title = plainTitle(plain(shelf.header?.musicCarouselShelfBasicHeaderRenderer?.title));
    const entries = uniqueById((shelf.contents ?? []).map(shelfEntry));
    return title && entries.length ? { title, entries } : null;
  }).filter(Boolean);
}

/** YouTube Music's home: its shelves and its mood chips (Relax, Fiesta, Entrenamiento…), without podcasts. */
export function parseHome(data) {
  const chips = collect(data, 'chipCloudChipRenderer')
    .map(chip => ({ title: plain(chip.text), params: chip.navigationEndpoint?.browseEndpoint?.params }))
    .filter(chip => chip.title && chip.params && !/p[oó]dcast/i.test(chip.title));
  return { chips, shelves: parseShelves(data) };
}

export async function getMusicHome(params, options) {
  return parseHome(await musicRequest('browse', { browseId: 'FEmusic_home', ...(params ? { params } : {}) }, options));
}

export async function getNewReleases(options) {
  return parseShelves(await musicRequest('browse', { browseId: 'FEmusic_new_releases' }, options));
}

export async function getCharts(options) {
  return parseShelves(await musicRequest('browse', { browseId: 'FEmusic_charts' }, options));
}

/** An ARGB integer as #RRGGBB. */
function argbHex(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? '#' + (number >>> 0).toString(16).padStart(8, '0').slice(2).toUpperCase() : null;
}

/** "Ánimos y géneros": each with its colour and the page of playlists it opens. */
export function parseMoods(data) {
  return collect(data, 'musicNavigationButtonRenderer').map(button => ({
    title: plain(button.buttonText), color: argbHex(button.solid?.leftStripeColor),
    browseId: button.clickCommand?.browseEndpoint?.browseId, params: button.clickCommand?.browseEndpoint?.params,
  })).filter(mood => mood.title && mood.browseId);
}

export async function getMoods(options) {
  return parseMoods(await musicRequest('browse', { browseId: 'FEmusic_moods_and_genres' }, options));
}

export async function getBrowseShelves(browseId, params, options) {
  return parseShelves(await musicRequest('browse', { browseId, ...(params ? { params } : {}) }, options));
}

/** An artist's radio: songs by the artist and artists like them, as YouTube Music's "Radio" button plays it. */
export async function getArtistRadio(radio, options) {
  if (!radio?.playlistId) return [];
  return parseUpNext(await musicRequest('next', { videoId: radio.videoId, playlistId: radio.playlistId, params: 'wAEB' }, options));
}

/** A song's lyrics as YouTube Music shows them (plain text and its source, such as LyricFind), or null. */
export function parseLyrics(data) {
  const shelf = findFirst(data, 'musicDescriptionShelfRenderer');
  // Line breaks are the lyrics' own structure, so the runs are joined as they are, not collapsed.
  const text = runsOf(shelf?.description).map(run => run.text).join('').replace(/\r\n/g, '\n').trim();
  return text ? { text, source: plain(shelf?.footer) || undefined } : null;
}

export async function getLyrics(videoId, options) {
  if (!isVideoId(videoId)) return null;
  const next = await musicRequest('next', { videoId }, options);
  const tab = collect(next, 'tabRenderer').find(entry => (entry?.endpoint?.browseEndpoint?.browseId ?? '').startsWith('MPLY'));
  if (!tab) return null;
  return parseLyrics(await musicRequest('browse', { browseId: tab.endpoint.browseEndpoint.browseId }, options));
}

