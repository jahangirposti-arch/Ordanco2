import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import {
  attachAudioSession, audioClients, forgetAudioLink, getYouTubeAudio, keepToVisiblePlayer, learnVisitorIdentity, makeVisitorData, onVisitorIdentity, pickAudioFormats,
  resetAudioState, resetVisitorData, visitorIdentity, warmYouTube,
} from '../src/services/youtubeAudio.js';
import { throughGate } from '../src/services/youtubeGate.js';

// Cached links and a pause after throttling would carry over from one test to the next.
beforeEach(resetAudioState);

const videoId = 'video123456';
const aac = { itag: 140, mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 130000, averageBitrate: 129000, url: 'https://rr1.googlevideo.com/aac' };
const opus = { itag: 251, mimeType: 'audio/webm; codecs="opus"', bitrate: 150000, url: 'https://rr1.googlevideo.com/opus' };
const video = { itag: 137, mimeType: 'video/mp4; codecs="avc1.640028"', bitrate: 4000000, url: 'https://rr1.googlevideo.com/video' };
const ciphered = { itag: 139, mimeType: 'audio/mp4; codecs="mp4a.40.5"', bitrate: 50000, signatureCipher: 's=abc&url=https%3A%2F%2Frr1' };
const manifestUrl = 'https://manifest.googlevideo.com/api/manifest/hls_variant/id/1/file/index.m3u8';
const audio234 = 'https://manifest.googlevideo.com/api/manifest/hls_playlist/id/1/itag/234/playlist/index.m3u8';
const audio233 = 'https://manifest.googlevideo.com/api/manifest/hls_playlist/id/1/itag/233/playlist/index.m3u8';
const muxed91 = 'https://manifest.googlevideo.com/api/manifest/hls_playlist/id/1/itag/91/playlist/index.m3u8';
const muxed93 = 'https://manifest.googlevideo.com/api/manifest/hls_playlist/id/1/itag/93/playlist/index.m3u8';

// The same clients, with every link tried before it is handed over.
const checked = audioClients.map(client => ({ ...client, unchecked: false }));

function playable(formats = [aac, opus, video], streaming = {}) {
  return { playabilityStatus: { status: 'OK' }, videoDetails: { videoId }, streamingData: { adaptiveFormats: formats, ...streaming } };
}

/** Answers player requests per client and stream requests per URL, recording everything asked. */
function youtube({ players = {}, streams = {} }) {
  const requests = [];
  const fetchImpl = async (url, options = {}) => {
    if (url.includes('/youtubei/v1/player')) {
      const body = JSON.parse(options.body);
      const client = body.context.client.clientName;
      requests.push({ kind: 'player', client, headers: options.headers, body });
      const answer = players[client];
      const value = typeof answer === 'function' ? answer(requests.filter(entry => entry.client === client).length) : answer;
      return value instanceof Response ? value : Response.json(value ?? { playabilityStatus: { status: 'UNPLAYABLE', reason: 'test' } });
    }
    requests.push({ kind: 'stream', url, headers: options.headers });
    const stream = streams[url];
    const answer = typeof stream === 'function' ? stream(options) : stream;
    if (typeof answer === 'number') return new Response(null, { status: answer });
    if (typeof answer === 'string') return new Response(answer, { status: 200 });
    return new Response(null, { status: 404 });
  };
  return { fetchImpl, requests };
}

test('with only the player of YouTube, its audio is not asked for, not even when a link was ready', async t => {
  t.after(() => keepToVisiblePlayer(false));
  const { fetchImpl, requests } = youtube({ players: { ANDROID_VR: playable([aac]) }, streams: { [aac.url]: 206 } });
  const ask = () => getYouTubeAudio(videoId, { platform: 'android', fetchImpl, clients: checked });
  assert.equal((await ask()).uri, aac.url);
  const before = requests.length;
  keepToVisiblePlayer(true);
  // It is the error that opens the visible player, and says that nothing went wrong.
  await assert.rejects(ask(), error => error.name === 'YouTubeAudioUnavailable' && error.chosen && error.reached && !error.videoGone && !error.unreachable);
  assert.equal(requests.length, before);
  keepToVisiblePlayer(false);
  assert.equal((await ask()).uri, aac.url);
});

test('audio formats keep direct audio URLs the platform plays, original language and full range first', () => {
  assert.deepEqual(pickAudioFormats({ adaptiveFormats: [video, opus, ciphered, aac] }, 'android').map(format => format.itag), [140, 251]);
  assert.deepEqual(pickAudioFormats({ adaptiveFormats: [video, opus, ciphered, aac] }, 'ios').map(format => format.itag), [140]);
  const dubbed = { ...aac, itag: 1401, url: 'https://rr1.googlevideo.com/dubbed', audioTrack: { audioIsDefault: false } };
  const original = { ...aac, audioTrack: { audioIsDefault: true } };
  const compressed = { ...original, itag: 1402, url: 'https://rr1.googlevideo.com/drc', isDrc: true };
  assert.deepEqual(pickAudioFormats({ adaptiveFormats: [dubbed, compressed, original] }, 'ios').map(format => format.itag), [140, 1402]);
  assert.deepEqual(pickAudioFormats({ adaptiveFormats: [{ ...aac, drmFamilies: ['WIDEVINE'] }] }, 'ios'), []);
  assert.deepEqual(pickAudioFormats(undefined, 'ios'), []);
});

test('clients are asked in turn, the next one when the previous fails, and only a direct link that answers reaches the player', async () => {
  resetVisitorData();
  const refused = { ...aac, url: 'https://rr1.googlevideo.com/refused' };
  const { fetchImpl, requests } = youtube({
    players: {
      ANDROID_VR: { playabilityStatus: { status: 'LOGIN_REQUIRED', reason: 'Sign in to confirm you’re not a bot' } },
      VISIONOS: playable([refused, opus]),
      IOS: playable([aac, opus]),
    },
    streams: { [refused.url]: 403, [aac.url]: 206 },
  });
  const source = await getYouTubeAudio(videoId, { platform: 'android', fetchImpl, clients: checked });
  assert.deepEqual(requests.map(request => request.client ?? request.url),
    ['VISIONOS', refused.url, 'ANDROID_VR', 'IOS', aac.url], 'one bot refusal is not enough to pause');
  assert.equal(requests[0].body.videoId, videoId);
  const probes = requests.filter(request => request.kind === 'stream');
  assert.deepEqual(probes.map(request => request.url), [refused.url, aac.url]);
  assert.equal(probes[1].headers.Range, 'bytes=0-1');
  assert.equal(probes[1].headers['User-Agent'], audioClients[2].userAgent);
  assert.deepEqual(source, {
    uri: aac.url, headers: { 'User-Agent': audioClients[2].userAgent }, format: 'AAC 129 kbps', client: 'IOS',
    fallbackUri: opus.url, fallbackFormat: 'Opus 150 kbps',
  });
});

test('links are checked with an open-ended range, as ExoPlayer requests them, so bounded-only links never reach Android', async () => {
  resetVisitorData();
  // ANDROID_VR and IOS links answer bytes=0-1 but refuse open-ended ranges; VISIONOS links answer both.
  const bounded = { ...aac, contentLength: '3840729', url: 'https://rr1.googlevideo.com/bounded?clen=3840729' };
  const open = { ...aac, contentLength: '3840729', url: 'https://rr1.googlevideo.com/open?clen=3840729' };
  const { fetchImpl, requests } = youtube({
    players: { ANDROID_VR: playable([bounded]), VISIONOS: playable([open]), IOS: playable([bounded]) },
    streams: { [bounded.url]: options => (/^bytes=0-\d+$/.test(options.headers.Range) ? 206 : 403), [open.url]: 206 },
  });
  const source = await getYouTubeAudio(videoId, { platform: 'android', fetchImpl, clients: checked });
  assert.equal(source.uri, open.url);
  const probes = requests.filter(request => request.kind === 'stream');
  assert.equal(probes[0].headers.Range, 'bytes=3840727-');

  const onlyBounded = youtube({ players: { ANDROID_VR: playable([bounded]) }, streams: { [bounded.url]: options => (/^bytes=0-\d+$/.test(options.headers.Range) ? 206 : 403) } });
  await assert.rejects(getYouTubeAudio(videoId, { platform: 'android', fetchImpl: onlyBounded.fetchImpl, clients: [audioClients[1]] }),
    error => error.name === 'YouTubeAudioUnavailable' && /HTTP 403/.test(error.message));
});

test('on iPhone the audio-only HLS rendition wins, or the lightest muxed variant when there is none', async () => {
  const manifest = ['#EXTM3U',
    `#EXT-X-MEDIA:URI="${audio233}",TYPE=AUDIO,GROUP-ID="233",NAME="Default",AUTOSELECT=YES`,
    `#EXT-X-MEDIA:URI="${audio234}",TYPE=AUDIO,GROUP-ID="234",NAME="Default",DEFAULT=YES,AUTOSELECT=YES`,
    '#EXT-X-STREAM-INF:BANDWIDTH=300000,CODECS="avc1.4d400c,mp4a.40.5",AUDIO="233"', muxed91].join('\n');
  const { fetchImpl, requests } = youtube({
    players: { IOS: playable([aac], { hlsManifestUrl: manifestUrl }) },
    streams: { [manifestUrl]: manifest, [audio234]: '#EXTM3U\n#EXTINF:5.0,\nhttps://rr1.googlevideo.com/segment' },
  });
  const source = await getYouTubeAudio(videoId, { platform: 'ios', fetchImpl });
  assert.deepEqual(source, { uri: audio234, format: 'AAC 128 kbps · HLS', headers: { 'User-Agent': audioClients[2].userAgent }, client: 'IOS' });
  assert.equal(requests.some(request => request.url === aac.url), false);

  const muxed = ['#EXTM3U', '#EXT-X-STREAM-INF:BANDWIDTH=900000', muxed93, '#EXT-X-STREAM-INF:BANDWIDTH=250000', muxed91].join('\n');
  const second = youtube({
    players: { IOS: playable([], { hlsManifestUrl: manifestUrl }) },
    streams: { [manifestUrl]: muxed, [muxed91]: '#EXTM3U' },
  });
  assert.equal((await getYouTubeAudio(videoId, { platform: 'ios', fetchImpl: second.fetchImpl })).uri, muxed91);
});

test('the light audio is the one that weighs least, and its links are kept apart from the best ones', async () => {
  const thin = { itag: 139, mimeType: 'audio/mp4; codecs="mp4a.40.5"', bitrate: 50000, averageBitrate: 48800, url: 'https://rr1.googlevideo.com/thin' };
  const manifest = '#EXTM3U\n'
    + `#EXT-X-MEDIA:URI="${audio233}",TYPE=AUDIO,GROUP-ID="233",NAME="Default",DEFAULT=YES\n`
    + `#EXT-X-MEDIA:URI="${audio234}",TYPE=AUDIO,GROUP-ID="234",NAME="Default",DEFAULT=YES\n`;
  const { fetchImpl, requests } = youtube({
    players: { VISIONOS: playable([aac, thin, opus], { hlsManifestUrl: manifestUrl }) },
    streams: { [manifestUrl]: manifest, [audio233]: '#EXTM3U\n', [audio234]: '#EXTM3U\n', [aac.url]: 206, [thin.url]: 206 },
  });
  const ask = (platform, light) => getYouTubeAudio(videoId, { platform, light, fetchImpl, clients: checked });
  assert.equal((await ask('ios', true)).format, 'AAC 48 kbps · HLS');
  assert.equal((await ask('ios', false)).uri, audio234, 'the light link is not given to who wants the best');
  const direct = await ask('android', true);
  assert.deepEqual([direct.uri, direct.format, direct.fallbackUri], [thin.url, 'AAC 49 kbps', aac.url]);
  assert.equal((await ask('android', false)).uri, aac.url);
  const players = requests.filter(request => request.kind === 'player').length;
  assert.equal((await ask('ios', true)).uri, audio233, 'and it is reused when it is asked for again');
  assert.equal(requests.filter(request => request.kind === 'player').length, players);
});

test('a refused HLS stream falls back to a checked direct link on iPhone', async () => {
  const { fetchImpl } = youtube({
    players: { IOS: playable([aac], { hlsManifestUrl: manifestUrl }) },
    streams: { [manifestUrl]: 403, [aac.url]: 200 },
  });
  const source = await getYouTubeAudio(videoId, { platform: 'ios', fetchImpl });
  assert.equal(source.uri, aac.url);
});

test('every request carries a visitor identity, and YouTube’s own identity is retried once after a refusal', async () => {
  resetVisitorData();
  assert.equal(makeVisitorData('CgtBQkNERUZ', 1764200000), 'CgtDZ3RCUWtORVJVWijAnJ7JBg%3D%3D');
  const { fetchImpl, requests } = youtube({
    players: {
      VISIONOS: count => count === 1
        ? { responseContext: { visitorData: 'CgtyZWFsVmlzaXRvcg%3D%3D' }, playabilityStatus: { status: 'LOGIN_REQUIRED', reason: 'bot' } }
        : playable(),
    },
    streams: { [aac.url]: 206 },
  });
  const source = await getYouTubeAudio(videoId, { platform: 'ios', fetchImpl, clients: [audioClients[0]] });
  assert.equal(source.uri, aac.url);
  const players = requests.filter(request => request.kind === 'player');
  assert.equal(players.length, 2);
  // Field 1 (0x0a) holding an 11-character ID always encodes as "Cg" followed by s–v.
  assert.match(players[0].headers['X-Goog-Visitor-Id'], /^Cg[s-v]/);
  assert.equal(players[0].headers['X-Goog-Visitor-Id'], players[0].body.context.client.visitorData);
  assert.equal(players[1].headers['X-Goog-Visitor-Id'], 'CgtyZWFsVmlzaXRvcg%3D%3D');
  assert.equal(players[1].body.context.client.visitorData, 'CgtyZWFsVmlzaXRvcg%3D%3D');
});

test('a withheld audio explains what each client and link answered', async () => {
  const { fetchImpl } = youtube({
    players: {
      ANDROID_VR: { playabilityStatus: { status: 'LOGIN_REQUIRED', reason: 'Sign in to confirm you’re not a bot' } },
      VISIONOS: playable([ciphered]),
      IOS: playable([aac]),
    },
    streams: { [aac.url]: 403 },
  });
  await assert.rejects(getYouTubeAudio(videoId, { platform: 'ios', fetchImpl }), error => {
    assert.deepEqual(error.details, [
      'VISIONOS: audio con firma cifrada', 'ANDROID_VR: LOGIN_REQUIRED – Sign in to confirm you’re not a bot', 'IOS: enlace AAC 129 kbps HTTP 403',
    ]);
    assert.match(error.message, /^No llegó el audio \(VISIONOS: audio con firma cifrada/);
    return true;
  });
});

test('a gone upload is reported as such, while a withheld or mismatched answer only withholds the audio', async () => {
  const everyone = answer => youtube({ players: Object.fromEntries(audioClients.map(client => [client.name, answer])) }).fetchImpl;
  await assert.rejects(getYouTubeAudio(videoId, { platform: 'ios', fetchImpl: everyone({ playabilityStatus: { status: 'ERROR', reason: 'Video unavailable' } }) }),
    error => error.name === 'YouTubeAudioUnavailable' && error.videoGone === true);
  await assert.rejects(getYouTubeAudio(videoId, { platform: 'ios', fetchImpl: everyone({ ...playable(), videoDetails: { videoId: 'placeholder1' } }) }),
    error => error.name === 'YouTubeAudioUnavailable' && error.videoGone === false);
  await assert.rejects(getYouTubeAudio(videoId, { platform: 'ios', fetchImpl: everyone(playable([opus, ciphered])) }),
    error => error.name === 'YouTubeAudioUnavailable' && error.videoGone === false);
  await assert.rejects(getYouTubeAudio(videoId, { platform: 'ios', fetchImpl: async () => new Response('', { status: 429 }) }),
    error => error.name === 'YouTubeAudioUnavailable' && error.details.every(detail => detail.endsWith('HTTP 429')));
  await assert.rejects(getYouTubeAudio('not a video', { platform: 'ios', fetchImpl: async () => assert.fail('no request') }),
    error => error.videoGone === true);
});

test('an audio nobody answers about is told from one that is withheld', async () => {
  const ask = answer => getYouTubeAudio(videoId, { platform: 'ios', fetchImpl: async () => answer(), clients: audioClients });
  await assert.rejects(ask(() => { throw new TypeError('Network request failed'); }), error => error.unreachable === true && !error.reached && !error.videoGone);
  for (const answer of [() => new Response('', { status: 403 }), () => new Response('<html>'), () => Response.json({ playabilityStatus: { status: 'LOGIN_REQUIRED' } })]) {
    await assert.rejects(ask(answer), error => error.name === 'YouTubeAudioUnavailable' && error.unreachable === false);
  }
});

test('a working link from the first client plays without asking the other clients at all', async () => {
  const { fetchImpl, requests } = youtube({ players: { VISIONOS: playable([aac]), ANDROID_VR: playable([aac]), IOS: playable([aac]) },
    streams: { [aac.url]: 206 } });
  const source = await getYouTubeAudio(videoId, { platform: 'android', fetchImpl });
  assert.equal(source.client, 'VISIONOS');
  assert.equal(source.loudness, undefined);
  assert.equal(source.unchecked, true);
  assert.deepEqual(requests.map(request => request.client ?? request.url), ['VISIONOS'], 'its link is not tried first');
  await new Promise(resolve => setTimeout(resolve, 1700));
  assert.equal(requests.length, 1, 'no client is asked after the link was found');
});

test('the first client’s links are not tried before playing, until one does not open: then they are for a while', async () => {
  const other = { ...aac, url: 'https://rr1.googlevideo.com/other' };
  const { fetchImpl, requests } = youtube({ players: { VISIONOS: playable([aac]), ANDROID_VR: playable([other]) }, streams: { [aac.url]: 403, [other.url]: 206 } });
  const first = await getYouTubeAudio(videoId, { platform: 'android', fetchImpl });
  assert.deepEqual([first.uri, first.unchecked, requests.length], [aac.url, true, 1]);
  // The native player reports it did not open.
  forgetAudioLink(first.uri);
  const again = await getYouTubeAudio(videoId, { platform: 'android', fetchImpl });
  assert.equal(again.uri, other.url, 'the refused link is found out, and the next client asked');
  assert.equal(again.unchecked, undefined);
  assert.deepEqual(requests.slice(1).map(request => request.client ?? request.url), ['VISIONOS', aac.url, 'ANDROID_VR', other.url]);

  resetAudioState();
  const apple = youtube({ players: { VISIONOS: playable([], { hlsManifestUrl: manifestUrl }) },
    streams: { [manifestUrl]: ['#EXTM3U', `#EXT-X-MEDIA:URI="${audio234}",TYPE=AUDIO,GROUP-ID="234"`].join('\n') } });
  assert.equal((await getYouTubeAudio(videoId, { platform: 'ios', fetchImpl: apple.fetchImpl })).uri, audio234);
  assert.deepEqual(apple.requests.map(request => request.client ?? request.url), ['VISIONOS', manifestUrl], 'only the manifest is read');
});

test('opening the app connects to YouTube: with a kept identity nothing is learned, without one it is asked for', async () => {
  const asked = [];
  const identity = 'Cg' + 'a'.repeat(554) + '%3D';
  const fetchImpl = async url => { asked.push(new URL(url).pathname); return Response.json({ responseContext: { visitorData: identity } }); };
  await warmYouTube({ fetchImpl });
  assert.equal(visitorIdentity(), identity, 'YouTube’s identities are some 560 characters long');
  await warmYouTube({ fetchImpl });
  assert.deepEqual(asked, ['/youtubei/v1/visitor_id', '/generate_204']);
});

test('a slow client is overtaken: the next one is asked after a short wait, and its link plays', async () => {
  let release;
  const slow = new Promise(resolve => { release = resolve; });
  const loud = { ...playable([aac]), playerConfig: { audioConfig: { loudnessDb: 6 } } };
  const base = youtube({ players: { VISIONOS: loud, ANDROID_VR: playable([aac]), IOS: playable([aac]) }, streams: { [aac.url]: 206 } });
  const fetchImpl = async (url, options) => {
    if (url.includes('/youtubei/v1/player') && JSON.parse(options.body).context.client.clientName === 'VISIONOS') await slow;
    return base.fetchImpl(url, options);
  };
  let timer;
  const source = await Promise.race([
    getYouTubeAudio(videoId, { platform: 'android', fetchImpl, hedge: 20 }),
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('waited for the slow client')), 2000); }),
  ]).finally(() => clearTimeout(timer));
  assert.equal(source.client, 'ANDROID_VR');
  assert.equal(base.requests.some(request => request.client === 'IOS'), false, 'the third client is not needed');
  release();
  assert.equal(await source.loudness, 6, 'the slow client still reports the loudness');
});

test('a link from the last hours is reused after one check of the stream, and asked again when it no longer answers', async () => {
  const expire = Math.floor(Date.now() / 1000) + 6 * 3600;
  const link = { ...aac, url: 'https://rr1.googlevideo.com/videoplayback?expire=' + expire + '&itag=140' };
  let status = 206;
  const { fetchImpl, requests } = youtube({ players: { VISIONOS: playable([link]) }, streams: { [link.url]: () => status } });
  const first = await getYouTubeAudio(videoId, { platform: 'android', fetchImpl, clients: checked });
  assert.equal(requests.length, 2);
  const again = await getYouTubeAudio(videoId, { platform: 'android', fetchImpl });
  assert.deepEqual(again, { ...first, cached: true });
  assert.deepEqual(requests.slice(2).map(request => request.kind), ['stream'], 'replaying asks YouTube nothing');
  const players = () => requests.filter(request => request.kind === 'player').length;
  assert.equal(players(), 1);
  assert.equal((await getYouTubeAudio(videoId, { platform: 'ios', fetchImpl })).uri, link.url);
  assert.ok(players() > 1, 'each platform keeps its own links');
  // On another network the link is refused: the player is asked again.
  const before = players();
  status = 403;
  await assert.rejects(getYouTubeAudio(videoId, { platform: 'android', fetchImpl, clients: checked }), error => error.name === 'YouTubeAudioUnavailable');
  assert.ok(players() > before);
});

test('when every client says YouTube is slowing the connection down, audio requests pause and the visible player takes over', async () => {
  const bot = { playabilityStatus: { status: 'LOGIN_REQUIRED', reason: 'Inicia sesión para confirmar que no eres un bot' } };
  const { fetchImpl, requests } = youtube({ players: { VISIONOS: bot, ANDROID_VR: bot, IOS: bot } });
  await assert.rejects(getYouTubeAudio(videoId, { platform: 'android', fetchImpl }), error => error.throttled === true && !error.videoGone);
  const asked = requests.length;
  await assert.rejects(getYouTubeAudio('another0001', { platform: 'android', fetchImpl }),
    error => error.name === 'YouTubeAudioUnavailable' && error.throttled && /demasiadas peticiones.*5 min/.test(error.message));
  assert.equal(requests.length, asked, 'nothing is sent while paused');

  resetAudioState();
  const ageGated = { playabilityStatus: { status: 'LOGIN_REQUIRED', reason: 'Sign in to confirm your age' } };
  const other = youtube({ players: { VISIONOS: ageGated, ANDROID_VR: ageGated, IOS: ageGated } });
  await assert.rejects(getYouTubeAudio(videoId, { platform: 'android', fetchImpl: other.fetchImpl }), error => error.throttled === false);
  const tooMany = youtube({ players: {} }).fetchImpl;
  const limited = async (url, options) => (url.includes('/youtubei/v1/player') ? new Response('', { status: 429 }) : tooMany(url, options));
  await assert.rejects(getYouTubeAudio(videoId, { platform: 'android', fetchImpl: limited }), error => error.throttled === true);
});

/** A storage like AsyncStorage, in memory. */
function memoryStorage(values = new Map()) {
  return { values, getItem: async key => values.get(key) ?? null, setItem: async (key, value) => { values.set(key, value); } };
}

test('a link checked a moment ago on the same connection plays at once, asking nothing at all', async () => {
  let network = 'wifi:192.168.1.20';
  await attachAudioSession({ networkIdentity: async () => network });
  const { fetchImpl, requests } = youtube({ players: { VISIONOS: playable([aac]) }, streams: { [aac.url]: 206 } });
  await getYouTubeAudio(videoId, { platform: 'android', fetchImpl });
  const asked = requests.length;
  assert.equal((await getYouTubeAudio(videoId, { platform: 'android', fetchImpl })).cached, true);
  assert.equal(requests.length, asked, 'no request on the same connection');
  network = 'cellular:10.20.30.40';
  await getYouTubeAudio(videoId, { platform: 'android', fetchImpl });
  assert.deepEqual(requests.slice(asked).map(request => request.kind), ['stream'], 'another connection checks the stream first');
  // A link the native player could not open is forgotten: the player is asked again.
  forgetAudioLink(aac.url);
  await getYouTubeAudio(videoId, { platform: 'android', fetchImpl });
  assert.equal(requests.filter(request => request.kind === 'player').length, 2);
});

test('links are kept between launches and the loudness that arrives later is kept with them', async () => {
  const storage = memoryStorage();
  await attachAudioSession({ networkIdentity: async () => 'wifi:1', storage });
  const loud = { ...playable([aac]), playerConfig: { audioConfig: { loudnessDb: 4 } } };
  const first = youtube({ players: { VISIONOS: loud }, streams: { [aac.url]: 206 } });
  await getYouTubeAudio(videoId, { platform: 'android', fetchImpl: first.fetchImpl });
  await new Promise(resolve => setTimeout(resolve, 2100));
  assert.match(storage.values.get('folio.youtube.links.v1'), /"loudnessDb":4/);

  // A new launch: nothing in memory, the kept copy is read back.
  resetAudioState();
  await attachAudioSession({ networkIdentity: async () => 'wifi:1', storage });
  const second = youtube({ players: {}, streams: { [aac.url]: 206 } });
  const source = await getYouTubeAudio(videoId, { platform: 'android', fetchImpl: second.fetchImpl });
  assert.equal(source.uri, aac.url);
  assert.equal(source.loudnessDb, 4);
  assert.equal(second.requests.some(request => request.kind === 'player'), false);
});

test('the visitor identity is reported for keeping, and a kept one is used after a launch', () => {
  const kept = [];
  onVisitorIdentity(value => kept.push(value));
  const first = visitorIdentity();
  assert.deepEqual(kept, [first]);
  assert.equal(visitorIdentity(), first, 'the same identity while the app runs');
  resetVisitorData();
  learnVisitorIdentity('CgtyZWFsVmlzaXRvcg%3D%3D');
  assert.equal(visitorIdentity(), 'CgtyZWFsVmlzaXRvcg%3D%3D');
  onVisitorIdentity(null);
});

test('the request gate runs a lone request at once, at most two together, and spaces the rest', async () => {
  let running = 0;
  let most = 0;
  const starts = [];
  const task = () => new Promise(resolve => {
    running++;
    most = Math.max(most, running);
    starts.push(Date.now());
    setTimeout(() => { running--; resolve(); }, 20);
  });
  const lone = Date.now();
  await throughGate(task);
  assert.ok(starts[0] - lone < 15, 'a lone request is not delayed');
  starts.length = 0;
  await Promise.all([task, task, task, task].map(run => throughGate(run)));
  assert.equal(most, 2);
  assert.ok(starts[2] - starts[0] >= 100, 'a waiting request starts after a pause');
  const controller = new AbortController();
  const blockers = [throughGate(task), throughGate(task)];
  const waiting = throughGate(task, { signal: controller.signal });
  controller.abort();
  await assert.rejects(waiting, error => error.name === 'AbortError');
  await Promise.all(blockers);
});

test('a song goes through the gate as soon as there is a place, whatever else waits', async () => {
  const order = [];
  const task = name => () => new Promise(resolve => { order.push(name); setTimeout(resolve, 30); });
  const all = ['shelf 1', 'shelf 2', 'shelf 3', 'shelf 4'].map(name => throughGate(task(name)));
  const song = throughGate(task('song'), { urgent: true });
  await Promise.race(all);
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.deepEqual(order, ['shelf 1', 'shelf 2', 'song'], 'without the pause that the shelves wait for');
  await Promise.all([...all, song]);
  assert.deepEqual(order.slice(3), ['shelf 3', 'shelf 4']);
});
