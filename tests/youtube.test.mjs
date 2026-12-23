import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { runInNewContext } from 'node:vm';
import { matchYouTubeVideo, rankYouTubeVideos } from '../src/services/youtubeData.js';
import { findOnYouTubeMusic, resetMusicPause, searchFilters } from '../src/services/youtubeMusic.js';
import { sampleVideoListening } from '../src/playback/videoListening.js';
import { youtubeDocument } from '../src/playback/youtubeEmbed.js';

// A pause after "too many requests" would carry over from one test to the next.
beforeEach(resetMusicPause);

const recording = { title: 'Dream Culture', artist: 'Kevin MacLeod', duration: 214 };
const video = {
  id: 'video123456', snippet: { title: 'Dream Culture', channelTitle: 'Kevin MacLeod - Topic', liveBroadcastContent: 'none' },
  status: { privacyStatus: 'public', embeddable: true, uploadStatus: 'processed' }, contentDetails: { duration: 'PT3M34S' },
};

function upload(id, title, channelTitle, duration = 'PT3M34S') {
  return { ...video, id, snippet: { ...video.snippet, title, channelTitle }, contentDetails: { duration } };
}

test('YouTube matching verifies credits, duration, version, public status and embedding', () => {
  assert.equal(matchYouTubeVideo(recording, [video]), video.id);
  const official = { ...video, snippet: { ...video.snippet, title: 'Kevin MacLeod – Dream Culture (Official Audio)', channelTitle: 'Publisher' } };
  assert.equal(matchYouTubeVideo(recording, [official]), video.id);
  for (const candidate of [
    { ...video, snippet: { ...video.snippet, title: 'Dream Culture (Live)' } },
    { ...video, snippet: { ...video.snippet, channelTitle: 'Kevin MacLeod Tribute' } },
    { ...video, snippet: { ...video.snippet, channelTitle: 'Other Singer - Topic' } },
    { ...video, status: { ...video.status, embeddable: false } },
    { ...video, status: { ...video.status, privacyStatus: 'private' } },
    { ...video, contentDetails: { duration: 'PT4M10S' } },
    { ...video, snippet: { ...video.snippet, liveBroadcastContent: 'upcoming' } },
  ]) assert.equal(matchYouTubeVideo(recording, [candidate]), null);
  // A music video a few seconds longer is still the same recording.
  assert.equal(matchYouTubeVideo(recording, [{ ...video, contentDetails: { duration: 'PT3M44S' } }]), video.id);
  // The artist's own Topic channel carries a song credited with a guest.
  assert.equal(matchYouTubeVideo({ ...recording, artist: 'Kevin MacLeod & Guest', primaryArtist: 'Kevin MacLeod' }, [video]), video.id);
  assert.equal(matchYouTubeVideo({ ...recording, disambiguation: 'remastered 2018' }, [video]), video.id);
  // Equal uploads keep YouTube's relevance order.
  assert.equal(matchYouTubeVideo(recording, [official, { ...official, id: 'video123457' }]), video.id);
});

test('YouTube matching reads real upload titles and ranks cover-only uploads first', () => {
  const song = { title: 'Con calma', artist: 'Daddy Yankee & Snow', primaryArtist: 'Daddy Yankee', duration: 193 };
  assert.deepEqual(rankYouTubeVideos(song, [
    upload('lyrics00001', 'Con Calma - Daddy Yankee (Letra/Lyrics)', 'Lyrics Hub', 'PT3M14S'),
    upload('remix000001', 'Daddy Yankee - Con Calma (Remix) ft. Katy Perry', 'DaddyYankeeVEVO', 'PT3M13S'),
    upload('cover000001', 'Con Calma - Daddy Yankee | Piano Cover', 'Pianist', 'PT3M13S'),
    upload('vevo0000001', 'Daddy Yankee & Snow - Con Calma (Video Oficial)', 'DaddyYankeeVEVO', 'PT3M18S'),
    upload('topic000001', 'Con Calma', 'Daddy Yankee - Topic', 'PT3M13S'),
  ]), ['topic000001', 'vevo0000001', 'lyrics00001']);
  const quoted = { title: "Don't Stop Me Now", artist: 'Queen', duration: 209 };
  assert.equal(matchYouTubeVideo(quoted, [upload('queen000001', 'Queen - Don&#39;t Stop Me Now (Official Video)', 'Queen Official', 'PT3M36S')]), 'queen000001');
  const album = { title: 'Tití me preguntó', artist: 'Bad Bunny', duration: 243 };
  assert.equal(matchYouTubeVideo(album, [upload('bunny000001', 'Bad Bunny - Tití Me Preguntó (Video Oficial) | Un Verano Sin Ti', 'Bad Bunny', 'PT4M5S')]), 'bunny000001');
  const titled = { title: 'Live Forever', artist: 'Oasis', duration: 276 };
  assert.deepEqual(rankYouTubeVideos(titled, [
    upload('knebworth01', 'Live Forever (Live at Knebworth)', 'Oasis - Topic', 'PT4M40S'),
    upload('studio00001', 'Oasis - Live Forever (Official HD Remastered Video)', 'Oasis', 'PT4M38S'),
  ]), ['studio00001']);
  // Without a length from MusicBrainz, only the artist's own channel is trusted.
  const unknownLength = { title: 'Dream Culture', artist: 'Kevin MacLeod' };
  assert.equal(matchYouTubeVideo(unknownLength, [video]), video.id);
  assert.equal(matchYouTubeVideo(unknownLength, [official(video)]), null);
  function official(item) { return { ...item, snippet: { ...item.snippet, title: 'Kevin MacLeod - Dream Culture', channelTitle: 'Publisher' } }; }
});

// YouTube Music search rows (musicResponsiveListItemRenderer): a song or a music video.
const musicItem = (videoId, title, artist, length) => ({ musicResponsiveListItemRenderer: {
  flexColumns: [
    { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: title, navigationEndpoint: { watchEndpoint: { videoId } } }] } } },
    { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: artist, navigationEndpoint: { browseEndpoint: { browseId: 'UCkevinMacLeod000000000a' } } },
      { text: ' • ' }, { text: '1,2 M de reproducciones' }, { text: ' • ' }, { text: length }] } } },
  ],
  playlistItemData: { videoId },
} });

/** Answers YouTube Music searches by filter ("songs" or "videos"), recording each one. */
function youtubeMusic(answer) {
  const requests = [];
  const fetchImpl = async (url, options) => {
    const body = JSON.parse(options.body);
    assert.equal(body.context.client.clientName, 'WEB_REMIX', 'only YouTube Music is asked');
    const mode = Object.keys(searchFilters).find(key => searchFilters[key] === body.params);
    const request = { url, mode, query: body.query };
    requests.push(request);
    const contents = answer(request, requests);
    return contents instanceof Response ? contents : Response.json({ contents });
  };
  return { fetchImpl, requests };
}

test('YouTube Music songs and music videos are searched at once: the same song first, then matching videos', async () => {
  const { fetchImpl, requests } = youtubeMusic(request => (request.mode === 'songs'
    ? [musicItem(video.id, 'Dream Culture', 'Kevin MacLeod', '3:34'), musicItem('another0001', 'Dream Culture', 'Somebody Else', '3:34')]
    : [musicItem('official001', 'Kevin MacLeod - Dream Culture (Official Video)', 'Kevin MacLeod', '3:35'),
      musicItem('cover000001', 'Dream Culture (Guitar Cover)', 'Kevin MacLeod', '3:34')]));
  assert.deepEqual(await findOnYouTubeMusic(recording, { fetchImpl }), [video.id, 'official001']);
  assert.deepEqual(requests.map(request => request.mode).sort(), ['songs', 'videos']);
  assert.ok(requests.every(request => request.url.startsWith('https://www.youtube.com/youtubei/v1/search') && request.query === 'Dream Culture Kevin MacLeod'));
});

test('without a match, YouTube Music is searched again by the title alone', async () => {
  const { fetchImpl, requests } = youtubeMusic((request, all) => (all.length > 2 && request.mode === 'songs'
    ? [musicItem(video.id, 'Dream Culture', 'Kevin MacLeod', '3:34')]
    : [musicItem('cover000001', 'Dream Culture | Guitar Cover', 'Somebody', '3:34')]));
  assert.deepEqual(await findOnYouTubeMusic(recording, { fetchImpl }), [video.id]);
  assert.equal(requests.length, 4);
  assert.deepEqual(requests.slice(2).map(request => request.query), ['Dream Culture', 'Dream Culture']);
});

test('a YouTube Music search that fails explains why, and one answering filter is enough', async () => {
  await assert.rejects(findOnYouTubeMusic(recording, { fetchImpl: youtubeMusic(() => new Response('', { status: 429 })).fetchImpl }), /limitando/);
  resetMusicPause();
  const halfway = youtubeMusic(request => (request.mode === 'songs' ? new Response('', { status: 500 })
    : [musicItem('official001', 'Kevin MacLeod - Dream Culture (Official Video)', 'Kevin MacLeod', '3:35')]));
  assert.deepEqual(await findOnYouTubeMusic(recording, { fetchImpl: halfway.fetchImpl }), ['official001']);
  await assert.rejects(findOnYouTubeMusic({ title: 'Untitled' }, { fetchImpl: halfway.fetchImpl }), /Faltan/);
});

test('live and acoustic editions must appear in the YouTube title; a remaster need not', () => {
  const live = { ...recording, disambiguation: 'live, 2004-05-01: Madrid' };
  const shown = upload('liveshow001', 'Kevin MacLeod – Dream Culture (Live in Madrid)', 'Publisher');
  assert.equal(matchYouTubeVideo(live, [video]), null);
  assert.equal(matchYouTubeVideo(live, [shown]), shown.id);
  const version = { ...recording, disambiguation: '2011 remaster' };
  const credited = { ...video, snippet: { ...video.snippet, channelTitle: 'Publisher',
    title: 'Kevin MacLeod – Dream Culture (2011 remaster) [Official Audio]' } };
  assert.equal(matchYouTubeVideo(version, [credited]), video.id);
  assert.equal(matchYouTubeVideo(version, [video]), video.id);
  assert.equal(matchYouTubeVideo(version, [{ ...credited, snippet: { ...credited.snippet,
    title: 'Kevin MacLeod – Dream Culture (2014 remaster)' } }]), null);
  assert.equal(matchYouTubeVideo(version, [{ ...credited, snippet: { ...credited.snippet,
    title: 'Other Singer – Dream Culture (2011 remaster)' } }]), null);
  assert.equal(matchYouTubeVideo(version, [{ ...credited, contentDetails: { duration: 'PT2M50S' } }]), null);
});

test('IFrame listening excludes seeks, buffering and suspension, and counts wall time at different playback speeds', () => {
  const active = { position: 0, duration: 214, sampleAt: 0, playing: false, unreported: 0, started: false, ended: false };
  const sample = (state, position, time, rate = 1) => sampleVideoListening(active, { state, position, duration: 214, rate }, time);
  assert.equal(sample(5, 0, 1000).started, false);
  assert.equal(sample(1, 0, 2000).started, false);
  assert.equal(sample(1, 1, 3000).started, true);
  sample(1, 70, 4000);
  sample(3, 70, 5000);
  sample(1, 70, 9000, 2);
  sample(1, 72, 10000, 2);
  sample(2, 73, 10500, 2);
  assert.equal(active.unreported, 2.5);
  sample(1, 212, 14000);
  assert.equal(sample(0, 214, 16000).ended, true);
  assert.equal(active.unreported, 4.5);
  assert.equal(sample(0, 214, 17000), null);
});

test('the official IFrame takes the app transport, reports real player state and excludes unrelated video navigation', () => {
  const messages = [];
  const calls = [];
  let options, timer, watched = video.id;
  const source = youtubeDocument(video.id, 12.4, 'https://fm.folio.listener');
  assert.match(source, /https:\/\/www\.youtube\.com\/iframe_api/);
  const inline = source.match(/<script>([\s\S]*?)<\/script>/)[1];
  const Player = class {
    constructor(element, config) { assert.equal(element, 'player'); options = config; }
    getVideoUrl() { return 'https://www.youtube.com/watch?v=' + watched; }
    getPlayerState() { return 1; }
    getCurrentTime() { return 13; }
    getDuration() { return 214; }
    getPlaybackRate() { return 1; }
    playVideo() { calls.push('play'); }
    pauseVideo() { calls.push('pause'); }
    seekTo(seconds, allowSeekAhead) { calls.push(['seek', seconds, allowSeekAhead]); }
  };
  const window = { ReactNativeWebView: { postMessage: json => messages.push(JSON.parse(json)) } };
  runInNewContext(inline + '\nonYouTubeIframeAPIReady()', {
    YT: { Player }, URL, window, isFinite,
    clearInterval: () => { timer = null; }, setInterval: fn => { timer = fn; return 1; },
  });
  assert.equal(options.playerVars.controls, 0);
  assert.equal(options.playerVars.start, 12);
  assert.equal(options.videoId, video.id);
  options.events.onReady();
  assert.deepEqual(messages.pop(), { ready: true, videoId: video.id });
  window.folioCommand('pause');
  window.folioCommand('play');
  window.folioCommand('seek', 90);
  window.folioCommand('seek', -4);
  assert.deepEqual(calls, ['pause', 'play', ['seek', 90, true]]);
  assert.equal(messages.pop().position, 13);
  options.events.onStateChange({ data: 1 });
  assert.equal(messages.pop().position, 13);
  watched = 'another1234';
  timer();
  assert.deepEqual(messages.pop(), { videoId: video.id, otherVideo: true });
  options.events.onStateChange({ data: 2 });
  assert.equal(timer, null);
});
