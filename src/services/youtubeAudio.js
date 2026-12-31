import { withRequestTimeout } from '../catalog/requestTimeout.js';
import { lifeline, refreshLifeline } from './lifeline.js';
import { isVideoId } from './youtubeData.js';
import { after } from './steadyTimer.js';
import { throughGate } from './youtubeGate.js';
import { audioHealth } from './youtubeHealth.js';

/**
 * Audio-only playback of a YouTube upload through Expo Audio, so it continues in the background and on
 * the lock screen. It asks YouTube's player endpoint as one of its own apps whose responses carry
 * direct stream URLs, so no signature deciphering is needed.
 *
 * Personal use only: this is not allowed by YouTube's terms. The client identities follow
 * youtubei.js 18.3 (October 2026). When YouTube retires one, update its version here and, for the apps already
 * installed, in the file they read from the repository (remote/lifeline.json).
 *
 * VISIONOS comes first: its direct links answer open-ended ranges, so they play on Android (ExoPlayer)
 * as well as iOS, and it also hands out the HLS manifest iOS prefers. The links of ANDROID_VR and IOS
 * only answer short bounded ranges (checked November 2026), which AVPlayer sends but ExoPlayer does not.
 * `unchecked` marks the clients whose links are handed to the native player without trying them first.
 */
export const audioClients = Object.freeze([
  {
    name: 'VISIONOS', id: 101, version: '1.02', unchecked: true,
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
    context: { deviceMake: 'Apple', deviceModel: 'RealityDevice17,1', platform: 'MOBILE', osName: 'visionOS', osVersion: '26.5.23O471' },
  },
  {
    name: 'ANDROID_VR', id: 28, version: '1.65.10',
    userAgent: 'com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
    context: { androidSdkVersion: 32, osName: 'Android', osVersion: '12L', platform: 'MOBILE', deviceMake: 'Oculus',
      deviceModel: 'Quest 3', clientFormFactor: 'SMALL_FORM_FACTOR' },
  },
  {
    name: 'IOS', id: 5, version: '20.11.6',
    userAgent: 'com.google.ios.youtube/20.11.6 (iPhone10,4; U; CPU iOS 16_7_7 like Mac OS X)',
    context: { deviceMake: 'Apple', deviceModel: 'iPhone10,4', platform: 'MOBILE', osName: 'iOS', osVersion: '16.7.7.20H330' },
  },
]);

/** The audio could not be extracted. The visible YouTube player may still play the upload. */
export class YouTubeAudioUnavailable extends Error {
  constructor(message, { videoGone = false, details = [], throttled = false, reached = throttled, unreachable = false, chosen = false } = {}) {
    super(message);
    this.name = 'YouTubeAudioUnavailable';
    // YouTube is slowing this connection down: the app pauses its audio requests for a few minutes.
    this.throttled = throttled;
    // YouTube says the upload itself is gone, private or blocked, so another match should be tried.
    this.videoGone = videoGone;
    // YouTube answered, whatever it said: its visible player should open too.
    this.reached = reached;
    // Nobody answered at all: there is no connection, and the visible player would not open either.
    this.unreachable = unreachable;
    // It was not even asked for: the listener wants YouTube's own player.
    this.chosen = chosen;
    // What each client answered, shown on the fallback player so a failure can be diagnosed.
    this.details = details;
  }
}

const base64Alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function base64Url(bytes) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const chunk = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    text += base64Alphabet[(chunk >> 18) & 63] + base64Alphabet[(chunk >> 12) & 63]
      + (i + 1 < bytes.length ? base64Alphabet[(chunk >> 6) & 63] : '=') + (i + 2 < bytes.length ? base64Alphabet[chunk & 63] : '=');
  }
  return text;
}

/**
 * A visitor identity as YouTube's apps send it (protobuf: 1 = id, 5 = timestamp). Requests without
 * one are often answered with "Sign in to confirm you're not a bot".
 */
export function makeVisitorData(id, timestamp) {
  const bytes = [0x0a, id.length, ...Array.from(id, char => char.charCodeAt(0) & 0x7f), 0x28];
  for (let value = timestamp >>> 0; ; value >>>= 7) {
    if (value < 0x80) { bytes.push(value); break; }
    bytes.push((value & 0x7f) | 0x80);
  }
  return encodeURIComponent(base64Url(bytes));
}

function randomId(length) {
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  return Array.from({ length }, () => characters[Math.floor(Math.random() * characters.length)]).join('');
}

// YouTube's own visitor identity replaces the local one as soon as a response carries it. The app keeps it between
// launches (src/services/youtubeSession.js), so YouTube sees the same device coming back, as a browser would be.
let visitorData = null;
let identityListener = null;

function setVisitor(value) {
  if (value === visitorData) return;
  visitorData = value;
  identityListener?.(value);
}

export function resetVisitorData() {
  visitorData = null;
}

/** Called with every new visitor identity, to keep it for the next launch. */
export function onVisitorIdentity(listener) {
  identityListener = listener;
}

/** The visitor identity every YouTube request of the app shares: audio, YouTube Music search and radio. */
export function visitorIdentity() {
  if (!visitorData) setVisitor(makeVisitorData(randomId(11), Math.floor(Date.now() / 1000)));
  return visitorData;
}

export function learnVisitorIdentity(value) {
  // YouTube's own are some 560 characters long.
  if (typeof value === 'string' && /^[\w%-]{10,2000}$/.test(value)) setVisitor(value);
}

/**
 * Open the connection to YouTube before the first song asks for it. Without an identity from an earlier launch one
 * is asked for, as the first song would otherwise be refused once just to learn it.
 */
export async function warmYouTube({ fetchImpl = fetch } = {}) {
  if (lifeline().off) return;
  const [client] = clientsNow();
  if (visitorData) {
    await fetchImpl('https://www.youtube.com/generate_204', { headers: { 'User-Agent': client.userAgent } });
    return;
  }
  const response = await fetchImpl('https://www.youtube.com/youtubei/v1/visitor_id?prettyPrint=false', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': client.userAgent },
    body: JSON.stringify({ context: { client: { clientName: client.name, clientVersion: client.version, hl: 'es', gl: 'ES' } } }),
  });
  const data = await response.json();
  if (!visitorData) learnVisitorIdentity(data?.responseContext?.visitorData);
}

function codec(format) {
  return /codecs="([^".]+)/.exec(format.mimeType ?? '')?.[1] ?? '';
}

/**
 * Audio-only formats with a direct URL, best first. AAC in MP4 plays everywhere; Android and Windows also
 * play Opus in WebM. The original language track wins over dubbed ones, and full dynamic range over "DRC". With `light` the best
 * is the one that weighs least.
 */
export function pickAudioFormats(streamingData, platform, light = false) {
  const formats = (streamingData?.adaptiveFormats ?? []).filter(format => typeof format?.url === 'string'
    && /^https:\/\//.test(format.url) && format.mimeType?.startsWith('audio/') && !format.drmFamilies
    && (codec(format) === 'mp4a' || (platform !== 'ios' && codec(format) === 'opus' && format.mimeType.startsWith('audio/webm'))));
  const hasDefaultTrack = formats.some(format => format.audioTrack?.audioIsDefault === true);
  return formats
    .filter(format => !hasDefaultTrack || !format.audioTrack || format.audioTrack.audioIsDefault === true)
    .sort((a, b) => Number(Boolean(a.isDrc)) - Number(Boolean(b.isDrc))
      || Number(codec(b) === 'mp4a') - Number(codec(a) === 'mp4a')
      || ((Number(b.bitrate) || 0) - (Number(a.bitrate) || 0)) * (light ? -1 : 1));
}

function label(format) {
  const kbps = Math.round((Number(format.averageBitrate) || Number(format.bitrate) || 0) / 1000);
  return (codec(format) === 'opus' ? 'Opus' : 'AAC') + (kbps ? ' ' + kbps + ' kbps' : '');
}

async function requestPlayer(client, videoId, visitor, fetchImpl, signal) {
  return throughGate(() => withRequestTimeout(signal, 10000, async deadline => {
    const response = await fetchImpl('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Accept': '*/*',
        'Accept-Language': 'es-ES,es;q=0.9',
        'Content-Type': 'application/json',
        'User-Agent': client.userAgent,
        'X-Goog-Visitor-Id': visitor,
        'X-Youtube-Client-Name': String(client.id),
        'X-Youtube-Client-Version': client.version,
      },
      body: JSON.stringify({
        context: { client: { clientName: client.name, clientVersion: client.version, userAgent: client.userAgent,
          hl: 'es', gl: 'ES', visitorData: visitor, ...client.context } },
        playbackContext: { contentPlaybackContext: { html5Preference: 'HTML5_PREF_WANTS' } },
        videoId, contentCheckOk: true, racyCheckOk: true,
      }),
      signal: deadline,
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.json();
  }), { signal, urgent: true });
}

function short(text, limit = 90) {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim();
  return value.length > limit ? value.slice(0, limit - 1) + '…' : value;
}

/** Why a player response cannot play at all, in a few words, or null when it can. */
function refusal(data, videoId) {
  const status = data?.playabilityStatus?.status;
  if (status !== 'OK') return (status || 'sin estado') + (data?.playabilityStatus?.reason ? ' – ' + short(data.playabilityStatus.reason) : '');
  if (data.videoDetails?.videoId && data.videoDetails.videoId !== videoId) return 'respondió con otro vídeo';
  if (data.videoDetails?.isLive) return 'es una emisión en directo';
  return null;
}

function missingAudio(data) {
  const audio = (data.streamingData?.adaptiveFormats ?? []).filter(format => format?.mimeType?.startsWith('audio/'));
  if (!audio.length) return data.streamingData?.serverAbrStreamingUrl ? 'solo ofrece streaming SABR' : 'sin formatos de audio';
  return audio.some(format => format.signatureCipher || format.cipher) ? 'audio con firma cifrada' : 'sin audio compatible';
}

/**
 * One client's player response. A first refusal often hands out YouTube's own visitor identity; one retry uses it.
 * `throttled` says YouTube is slowing this connection down: HTTP 429, or "Sign in to confirm you're not a bot".
 */
async function askClient(client, videoId, fetchImpl, signal) {
  let data = null;
  let failure = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const sent = visitorData;
    try {
      data = await requestPlayer(client, videoId, sent, fetchImpl, signal);
    } catch (error) {
      if (signal?.aborted) throw error;
      return { client, data: null, failure: error?.name === 'AbortError' ? 'sin respuesta en 10 s' : short(error?.message || 'error de red'),
        throttled: error?.message === 'HTTP 429', silent: !/^HTTP \d/.test(error?.message ?? '') && error?.name !== 'SyntaxError' };
    }
    const received = data?.responseContext?.visitorData;
    if (typeof received === 'string' && received) setVisitor(received);
    failure = refusal(data, videoId);
    if (!failure || received === sent || !received || data?.playabilityStatus?.status === 'ERROR') break;
  }
  const throttled = data?.playabilityStatus?.status === 'LOGIN_REQUIRED' && /\bbot\b/i.test(data.playabilityStatus.reason ?? '');
  return { client, data, failure, throttled };
}

async function getText(url, headers, fetchImpl, signal) {
  return withRequestTimeout(signal, 8000, async deadline => {
    const response = await fetchImpl(url, { headers, signal: deadline });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.text();
  });
}

function attributes(text) {
  const values = {};
  for (const [, key, raw] of text.matchAll(/([A-Z0-9-]+)=("[^"]*"|[^,]*)/g)) values[key] = raw.replace(/^"|"$/g, '');
  return values;
}

const hlsAudioRates = { 233: 48, 234: 128, 139: 48, 140: 128 };
// Of a rendition that does not say its rate, only that it is not known to be light.
const unknownRate = 1000;

/**
 * The audio-only rendition of a YouTube HLS manifest, or its lightest variant when the audio is muxed.
 * Apple's player streams HLS natively, and YouTube's HLS links play without the token direct links now ask for.
 * With `check` the rendition itself is fetched too, to know that it answers; with `light` it is the one of the lowest rate.
 */
export async function hlsAudio(manifestUrl, headers, fetchImpl, signal, { check = true, light = false } = {}) {
  const manifest = await getText(manifestUrl, headers, fetchImpl, signal);
  if (!manifest.startsWith('#EXTM3U')) throw new Error('manifiesto no válido');
  const lines = manifest.split(/\r?\n/);
  const rate = rendition => hlsAudioRates[/\/itag\/(\d+)\//.exec(rendition.URI)?.[1] ?? rendition['GROUP-ID']] ?? 0;
  const byRate = light ? (a, b) => (rate(a) || unknownRate) - (rate(b) || unknownRate) : (a, b) => rate(b) - rate(a);
  const renditions = lines.filter(line => line.startsWith('#EXT-X-MEDIA:')).map(line => attributes(line.slice(13)))
    .filter(rendition => rendition.TYPE === 'AUDIO' && /^https:\/\//.test(rendition.URI ?? ''))
    .sort((a, b) => Number(b.DEFAULT === 'YES') - Number(a.DEFAULT === 'YES') || byRate(a, b));
  let uri;
  let format;
  if (renditions.length) {
    uri = renditions[0].URI;
    format = 'AAC' + (rate(renditions[0]) ? ' ' + rate(renditions[0]) + ' kbps' : '') + ' · HLS';
  } else {
    const variants = [];
    lines.forEach((line, index) => {
      if (!line.startsWith('#EXT-X-STREAM-INF:')) return;
      const next = lines.slice(index + 1).find(entry => entry && !entry.startsWith('#'));
      if (/^https:\/\//.test(next ?? '')) variants.push({ uri: next, bandwidth: Number(attributes(line.slice(18)).BANDWIDTH) || Infinity });
    });
    variants.sort((a, b) => a.bandwidth - b.bandwidth);
    if (!variants.length) throw new Error('sin audio en el manifiesto');
    uri = variants[0].uri;
    format = 'HLS';
  }
  if (check && !(await getText(uri, headers, fetchImpl, signal)).startsWith('#EXTM3U')) throw new Error('lista de audio no válida');
  return { uri, format };
}

/** The size of a stream in bytes, from its format or the `clen` parameter of its link. */
export function streamLength(format) {
  const value = Number(format?.contentLength) || Number(/[?&]clen=(\d+)/.exec(format?.url ?? '')?.[1]);
  return Number.isFinite(value) && value > 2 ? value : 0;
}

/**
 * The HTTP status of a stream requested as the native players request it: an open-ended range.
 * Some clients' links only answer short bounded ranges (`bytes=0-1` works, `bytes=0-` is HTTP 403);
 * Android's ExoPlayer always opens with an open-ended range, so those links fail there. Starting the
 * open range two bytes before the end checks exactly that while downloading two bytes.
 */
async function probeStream(format, headers, fetchImpl, signal) {
  const length = streamLength(format);
  return withRequestTimeout(signal, 8000, async deadline => {
    const response = await fetchImpl(format.url, { headers: { ...headers, Range: length ? 'bytes=' + (length - 2) + '-' : 'bytes=0-1' }, signal: deadline });
    return response.status;
  });
}

/**
 * How much louder than YouTube's reference the song is mastered, for "Normalizar volumen". The IOS client
 * reports it on its audio formats; others may report it for the whole player.
 */
function loudnessOf(data) {
  return Number(data?.playerConfig?.audioConfig?.loudnessDb
    ?? data?.streamingData?.adaptiveFormats?.find(format => format?.mimeType?.startsWith('audio/') && Number.isFinite(Number(format.loudnessDb)))?.loudnessDb);
}

/** The clients that are asked: those of the app, or the ones its file says once these are retired. */
const clientsNow = () => lifeline().audio ?? audioClients;

// The next client is asked only if the previous one fails or has not answered in this time.
const hedgeDelay = 1500;
// The links of the last songs, kept until shortly before YouTube expires them (about six hours), also between
// launches: replaying a song asks YouTube's player nothing. A link checked in the last half hour on the same
// connection plays at once; otherwise one request to the stream itself checks it first.
const links = new Map();
const linkLimit = 200;
const linkMargin = 20 * 60_000;
const linkFallbackLifetime = 60 * 60_000;
const trustedFor = 30 * 60_000;
const linkStoreKey = 'folio.youtube.links.v1';
// What the app plugs in on the device (src/services/youtubeSession.js): the identity of the current connection
// (links only play from the connection they were issued to) and a place to keep links between launches.
let currentNetwork = async () => '';
let linkStore = null;
let saveTimer = null;
// While YouTube is slowing this connection down, the app stops asking for audio for a while: 5, 15, then 30 minutes.
const pauses = [5, 15, 30];
let pause = { until: 0, strikes: 0 };
// When a link the native player was given does not open, every link is tried before it is handed over for a while.
const checkingFor = 10 * 60_000;
let checkUntil = 0;

/** Forget cached links, the pause and the visitor identity, as a fresh install. The connection and the storage have to be plugged in again. */
export function resetAudioState() {
  links.clear();
  pause = { until: 0, strikes: 0 };
  checkUntil = 0;
  visitorData = null;
  currentNetwork = async () => '';
  linkStore = null;
  clearTimeout(saveTimer);
}

/** Plug in the connection identity and the storage for links, and load the links kept from the last launches. */
export async function attachAudioSession({ networkIdentity, storage } = {}) {
  if (networkIdentity) currentNetwork = networkIdentity;
  if (!storage) return;
  linkStore = storage;
  try {
    const now = Date.now();
    for (const [key, entry] of JSON.parse(await storage.getItem(linkStoreKey) ?? '[]')) {
      if (entry?.expires > now && entry.source?.uri && entry.check?.url && !links.has(key)) links.set(key, entry);
    }
  } catch {
    // A damaged copy only costs a request per song.
  }
}

function saveLinks() {
  const store = linkStore;
  if (!store) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (linkStore === store) store.setItem(linkStoreKey, JSON.stringify([...links])).catch(() => {});
  }, 2000);
}

/** When a stream link stops working: its `expire` parameter (seconds), or an hour from now. */
function linkExpiry(uri, now) {
  const seconds = Number(/[?&/]expire[=/](\d{9,11})(?:[&/]|$)/.exec(uri ?? '')?.[1]);
  return seconds ? Math.min(seconds * 1000 - linkMargin, now + 6 * 3600_000) : now + linkFallbackLifetime;
}

/** Whether a kept link still answers: its HLS playlist, or two bytes of the stream as the native player asks. */
function verify(check, fetchImpl, signal) {
  return check.kind === 'hls'
    ? getText(check.url, check.headers, fetchImpl, signal).then(text => text.startsWith('#EXTM3U'))
    : probeStream({ url: check.url, contentLength: check.length }, check.headers, fetchImpl, signal).then(code => code === 200 || code === 206);
}

function remember(key, source, check, network) {
  const now = Date.now();
  const expires = linkExpiry(source.uri, now);
  if (expires <= now) return;
  const { loudness, unchecked, ...kept } = source;
  const entry = { source: kept, check, expires, network, checkedAt: now };
  links.delete(key);
  links.set(key, entry);
  if (links.size > linkLimit) links.delete(links.keys().next().value);
  // A loudness that arrives later is kept with the link.
  loudness?.then(value => {
    if (Number.isFinite(value) && links.get(key) === entry) entry.source = { ...entry.source, loudnessDb: value };
    saveLinks();
  }).catch(() => {});
  saveLinks();
}

/** A kept link that still plays here, or null. A link from another connection is refused by YouTube, so it is checked. */
async function cachedLink(key, network, fetchImpl, signal) {
  const entry = links.get(key);
  if (!entry) return null;
  links.delete(key);
  const now = Date.now();
  const trusted = Boolean(network) && entry.network === network && now - entry.checkedAt < trustedFor;
  if (entry.expires <= now || (!trusted && !await verify(entry.check, fetchImpl, signal).catch(() => false))) {
    saveLinks();
    return null;
  }
  links.set(key, trusted ? entry : { ...entry, network, checkedAt: now });
  saveLinks();
  return { ...entry.source, cached: true };
}

/** Forget a link the native player could not open (refused, expired early, or from another connection). */
export function forgetAudioLink(uri) {
  if (!uri) return;
  checkUntil = Date.now() + checkingFor;
  for (const [key, entry] of links) {
    if (entry.source.uri === uri || entry.source.fallbackUri === uri) links.delete(key);
  }
  saveLinks();
}

let visibleOnly = false;

/**
 * Whether the songs of YouTube sound only in its own player, which is always in sight (Ajustes › Fuentes de música). Their audio is then
 * not asked for at all.
 * @param {boolean} on
 */
export function keepToVisiblePlayer(on) {
  visibleOnly = on;
}
export const keepsToVisiblePlayer = () => visibleOnly;

/**
 * A playable audio source for Expo Audio: `{ uri, headers, format, client, fallbackUri?, fallbackFormat?,
 * loudnessDb? | loudness?, cached?, unchecked? }`. `loudness` is a promise of the loudness when only a slower client
 * reports it. `light` asks for the audio that weighs least, some 48 kbps, to spend less data. The first client's links go straight to the native player (`unchecked`): if one does not open, the
 * caller forgets it with `forgetAudioLink` and asks again. The other clients' links are checked first, so a refused
 * one moves on to the next; so are all of them for some minutes after one failed.
 *
 * To ask YouTube as little as possible: a link from the last hours is reused once checked; otherwise the clients
 * are asked one after another, the next one only when the previous fails or is slow (`hedge` ms); and while
 * YouTube says it is slowing this connection down, no player request is sent at all for a few minutes.
 *
 * When no client gives the audio, the file of the app may know of others (lifeline.js): it is looked at, and they are asked.
 */
export async function getYouTubeAudio(videoId, options = {}) {
  if (visibleOnly) throw new YouTubeAudioUnavailable('Suena en el reproductor de vídeo, como has elegido en Ajustes.', { reached: true, chosen: true });
  const clients = clientsNow();
  try {
    return await askForAudio(videoId, { clients, ...options });
  } catch (error) {
    if (error?.name !== 'YouTubeAudioUnavailable' || error.videoGone || error.throttled || options.clients || options.signal?.aborted) throw error;
    if (!await refreshLifeline() || clientsNow() === clients || options.signal?.aborted) throw error;
    return askForAudio(videoId, { ...options, clients: clientsNow() });
  }
}

async function askForAudio(videoId, { platform, light = false, fetchImpl = fetch, signal, clients, hedge = hedgeDelay }) {
  if (!isVideoId(videoId)) throw new YouTubeAudioUnavailable('El identificador del vídeo no es válido.', { videoGone: true });
  const abort = () => Object.assign(new Error('Se canceló la reproducción.'), { name: 'AbortError' });
  const key = platform + (light ? ':light:' : ':') + videoId;
  const network = await currentNetwork().catch(() => '');
  const cached = await cachedLink(key, network, fetchImpl, signal);
  if (signal?.aborted) throw abort();
  if (cached) return cached;
  if (audioHealth.resting) throw new YouTubeAudioUnavailable('El catálogo no da el sonido ahora mismo.');
  if (pause.until > Date.now()) {
    const minutes = Math.max(1, Math.ceil((pause.until - Date.now()) / 60_000));
    throw new YouTubeAudioUnavailable('Hay demasiadas peticiones de audio desde esta conexión. La app vuelve a intentarlo en '
      + minutes + ' min; mientras, suena en el reproductor de vídeo.', { throttled: true });
  }
  visitorIdentity();
  const trusts = client => client.unchecked === true && checkUntil < Date.now();
  const started = [];
  const settled = [];
  const timers = [];
  let finished = false;
  // Resolves whenever another client is asked, so the loop below also waits for it.
  let wake = () => {};
  let woken = new Promise(resolve => { wake = resolve; });
  // Ask one client. The next starts when this one fails or has not answered within `hedge` ms.
  function start(index) {
    if (index >= clients.length || started[index] || finished) return;
    started[index] = askClient(clients[index], videoId, fetchImpl, signal).then(answer => {
      settled[index] = answer;
      if (answer.failure) start(index + 1);
      return answer;
    });
    started[index].catch(() => {});
    timers.push(after(hedge, () => { if (!settled[index]) start(index + 1); }));
    wake();
    woken = new Promise(resolve => { wake = resolve; });
  }
  let gone = 0;
  const details = [];
  const read = [];
  // A client's answer, read once and in client order so the details list each client in turn.
  function answer(index) {
    start(index);
    read[index] ??= started[index].then(({ client, data, failure }) => {
      if (failure) {
        if (data?.playabilityStatus?.status === 'ERROR') gone++;
        details.push(client.name + ': ' + failure);
        return null;
      }
      const formats = pickAudioFormats(data.streamingData, platform, light);
      const manifest = data.streamingData?.hlsManifestUrl;
      if (!formats.length && typeof manifest !== 'string') details.push(client.name + ': ' + missingAudio(data));
      return { client, formats, manifest: typeof manifest === 'string' && /^https:\/\//.test(manifest) ? manifest : null };
    });
    return read[index];
  }
  async function fromHls(index) {
    const entry = await answer(index);
    if (!entry?.manifest) return null;
    const { client, manifest } = entry;
    const headers = { 'User-Agent': client.userAgent };
    try {
      const trusted = trusts(client);
      const source = { ...await hlsAudio(manifest, headers, fetchImpl, signal, { check: !trusted, light }), headers, client: client.name, ...(trusted ? { unchecked: true } : {}) };
      return { source, check: { kind: 'hls', url: source.uri, headers } };
    } catch (error) {
      if (signal?.aborted) throw abort();
      details.push(client.name + ' HLS: ' + short(error?.message));
      return null;
    }
  }
  async function fromDirect(index) {
    const entry = await answer(index);
    if (!entry?.formats.length) return null;
    const { client, formats } = entry;
    const headers = { 'User-Agent': client.userAgent };
    const [best, second] = formats;
    const trusted = trusts(client);
    let status = 200;
    try {
      if (!trusted) status = await probeStream(best, headers, fetchImpl, signal);
    } catch (error) {
      if (signal?.aborted) throw abort();
      status = error?.name === 'AbortError' ? 'sin respuesta' : short(error?.message || 'error de red');
    }
    if (status === 200 || status === 206) {
      const source = { uri: best.url, headers, format: label(best), client: client.name,
        ...(second ? { fallbackUri: second.url, fallbackFormat: label(second) } : {}), ...(trusted ? { unchecked: true } : {}) };
      return { source, check: { kind: 'direct', url: best.url, headers, length: streamLength(best) } };
    }
    details.push(client.name + ': enlace ' + label(best) + ' ' + (typeof status === 'number' ? 'HTTP ' + status : status));
    return null;
  }
  // Apple's player prefers HLS; Android plays the direct AAC link best. The preferred kind of link is tried with
  // each client as it answers, so a slow client is overtaken by the next; the other kind only when none works.
  const [preferred, other] = platform === 'ios' ? [fromHls, fromDirect] : [fromDirect, fromHls];
  let found = null;
  try {
    const tried = new Set();
    start(0);
    while (!found) {
      const waiting = clients.map((_, index) => index).filter(index => started[index] && !tried.has(index));
      if (!waiting.length) {
        const next = clients.findIndex((_, index) => !started[index]);
        if (next === -1) break;
        start(next);
        continue;
      }
      const ready = await Promise.race([woken.then(() => -1), ...waiting.map(index => started[index].then(() => index, () => index))]);
      if (ready === -1) continue;
      tried.add(ready);
      found = await preferred(ready);
      if (signal?.aborted) throw abort();
    }
    for (let index = 0; !found && index < clients.length; index++) {
      found = await other(index);
      if (signal?.aborted) throw abort();
    }
  } finally {
    finished = true;
    timers.forEach(stop => stop());
  }
  if (found) {
    pause = { until: 0, strikes: 0 };
    const asked = started.filter(Boolean);
    const known = settled.map(entry => loudnessOf(entry?.data)).find(Number.isFinite);
    let source = found.source;
    if (Number.isFinite(known)) source = { ...source, loudnessDb: known };
    else if (asked.length > settled.filter(Boolean).length) {
      // A slower client may still report it: the player applies it when it arrives.
      source = { ...source, loudness: Promise.allSettled(asked)
        .then(results => results.map(result => (result.status === 'fulfilled' ? loudnessOf(result.value.data) : NaN)).find(Number.isFinite)) };
    }
    remember(key, source, found.check, network);
    return source;
  }
  if (signal?.aborted) throw abort();
  // Every client that answered says YouTube is slowing this connection down: stop asking for a while.
  const answered = settled.filter(Boolean);
  const throttled = answered.length > 0 && answered.every(entry => entry.throttled);
  if (throttled) {
    const minutes = pauses[Math.min(pause.strikes, pauses.length - 1)];
    pause = { until: Date.now() + minutes * 60_000, strikes: pause.strikes + 1 };
  }
  throw new YouTubeAudioUnavailable('No llegó el audio (' + details.join(' · ') + ').', { videoGone: gone > 0, details, throttled, reached: answered.some(entry => entry.data),
    unreachable: answered.length > 0 && answered.every(entry => entry.silent) });
}
