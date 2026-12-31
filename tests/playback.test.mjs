import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import * as remoteCatalog from '../src/catalog/remoteCatalog.js';
import * as reducer from '../src/playback/playbackQueue.js';
import * as savedSession from '../src/playback/savedSession.js';
import * as youtubeData from '../src/services/youtubeData.js';
import * as videoListening from '../src/playback/videoListening.js';

const require = createRequire(import.meta.url);
const { transformSync } = require('@babel/core');
const playbackCode = transformSync(readFileSync(new URL('../src/playback/usePlayback.js', import.meta.url), 'utf8'), {
  configFile: false,
  plugins: ['@babel/plugin-transform-modules-commonjs'],
}).code;
const timerCode = transformSync(readFileSync(new URL('../src/services/steadyTimer.js', import.meta.url), 'utf8'), {
  configFile: false,
  plugins: ['@babel/plugin-transform-modules-commonjs'],
}).code;

const local = { id: 'local', title: 'Local', artist: 'Folio', duration: 300, source: 71 };
const remote = {
  id: 'audius:AbC', providerId: 'audius', artist: 'Audius artist', title: 'Fresh metadata',
  artworkUrl: 'https://art.example/cover.jpg', duration: 180,
};
const initialStatus = {
  currentTime: 0, duration: 0, error: null, playbackState: 'idle', playing: false,
  didJustFinish: false, isLoaded: false, isBuffering: false,
};

// Drive the hook's effects with deterministic storage, lifecycle and native-player events.
function createHarness({ saved = null, savedSongs = null, getTracks = async () => [], recall = async () => [], knownTracks = [], resolve, sourceError, onEvent, openVideo,
  entities = [], getRecording = async () => null, now = Date.now, platform = 'android', youtubeAudio, crossfade = 0, volume, forgotten = [], reserve,
  versions, speed = 1 } = {}) {
  // Android stops every timer of JavaScript while the app is not on the screen: `awake` false does the same. With a `speed` the
  // timers run that many times as fast.
  let awake = true;
  const timers = {
    setTimeout: (run, ms, ...values) => setTimeout(() => { if (awake) run(...values); }, ms / speed),
    setInterval: (run, ms, ...values) => setInterval(() => { if (awake) run(...values); }, ms / speed),
    clearTimeout, clearInterval,
  };
  const listeners = new Set();
  const replacements = [];
  const slots = [];
  let index = 0;
  let dirty = true;
  let effects = [];
  let rendered;
  // Two native players ("decks"), as the hook creates them. The tests drive the first as the main player.
  function createDeck(replaced) {
    const deck = { status: initialStatus, event: initialStatus, volume: 1, rates: [], sampling: false, listeners: new Set(), samples: new Set() };
    // Each update is reported to the hook as a native status event, as Expo Audio does.
    deck.update = (patch, eventOnly = false) => {
      deck.event = { ...deck.status, ...patch };
      if (!eventOnly) deck.status = deck.event;
      deck.listeners.forEach(listener => listener(deck.event));
      dirty = true;
    };
    deck.player = {
      addListener(name, listener) {
        if (name === 'audioSampleUpdate') {
          deck.samples.add(listener);
          return { remove: () => deck.samples.delete(listener) };
        }
        if (name !== 'playbackStatusUpdate') return { remove() {} };
        deck.listeners.add(listener);
        return { remove: () => deck.listeners.delete(listener) };
      },
      get currentStatus() { return deck.status; },
      get currentTime() { return deck.status.currentTime; },
      get duration() { return deck.status.duration; },
      get isLoaded() { return deck.status.isLoaded; },
      get playing() { return deck.status.playing; },
      get volume() { return deck.volume; },
      set volume(value) { deck.volume = value; },
      pause() { deck.update({ playing: false, timeControlStatus: 'paused' }); },
      play() { deck.update({ playing: true, timeControlStatus: 'playing' }); },
      replace(source) {
        replaced.push(source);
        const error = sourceError?.(source);
        deck.update({
          ...initialStatus,
          duration: source === local.source ? 300 : source ? 180 : 0,
          isLoaded: source != null && !error,
          playbackState: source && !error ? 'ready' : 'idle',
          error,
        });
      },
      seekTo: async currentTime => deck.update({ currentTime }),
      setPlaybackRate(rate) {
        deck.rates.push(rate);
        deck.update({ playbackRate: rate });
      },
      setAudioSamplingEnabled(enabled) { deck.sampling = enabled; },
      setActiveForLockScreen(active, metadata) { lockScreen.push(metadata); },
      clearLockScreenControls() {},
      updateLockScreenMetadata(metadata) { lockScreen.push(metadata); },
    };
    return deck;
  }
  const standbyReplacements = [];
  const lockScreen = [];
  const deckOptions = [];
  const decks = [createDeck(replacements), createDeck(standbyReplacements)];
  const update = decks[0].update;
  const sameDependencies = (previous, next) => previous?.length === next.length
    && next.every((value, i) => Object.is(value, previous[i]));
  const react = {
    useState(initial) {
      const key = index++;
      const slot = slots[key] ??= { value: typeof initial === 'function' ? initial() : initial };
      return [slot.value, value => {
        if (!Object.is(value, slot.value)) {
          slot.value = value;
          dirty = true;
        }
      }];
    },
    useRef(initial) {
      const key = index++;
      return slots[key] ??= { current: initial };
    },
    useCallback(callback, deps) {
      const key = index++;
      if (!sameDependencies(slots[key]?.deps, deps)) slots[key] = { callback, deps };
      return slots[key].callback;
    },
    useEffect(effect, deps) {
      const key = index++;
      if (!sameDependencies(slots[key]?.deps, deps)) effects.push(() => {
        slots[key]?.cleanup?.();
        slots[key] = { deps, cleanup: effect() };
      });
    },
  };
  const appState = {
    currentState: 'active',
    addEventListener(_, listener) {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
  };
  const localMusicProvider = {};
  const audiusProvider = { getTracks };
  let audioPlayerCalls = 0;
  const dependencies = {
    expo: { isRunningInExpoGo: () => false },
    'expo-audio': {
      // The hook creates both decks, in order, on every render.
      useAudioPlayer: (_source, options) => { deckOptions.push(options); return decks[audioPlayerCalls++ % 2].player; },
      setAudioModeAsync: async mode => {
        assert.equal(mode.shouldPlayInBackground, true);
        assert.equal(mode.interruptionMode, 'doNotMix');
      },
    },
    'react-native': { AppState: appState, Platform: { OS: platform } },
    react,
    '@react-native-async-storage/async-storage': {
      getItem: async key => (key === savedSession.sessionSongsKey ? savedSongs : saved),
      setItem: async (key, value) => { if (key === savedSession.sessionSongsKey) savedSongs = value; else saved = value; },
      removeItem: async key => { if (key === savedSession.sessionSongsKey) savedSongs = null; else saved = null; },
    },
    '../catalog/remoteCatalog.js': remoteCatalog,
    '../library/deviceLibrary.js': {
      getMusicEntities: async ids => entities.filter(track => ids.includes(track.id)),
      rememberMusicEntities: async tracks => entities.push(...tracks),
    },
    '../services/youtubeData.js': youtubeData,
    '../services/reserveAudio.js': { orReserve: reserve ?? ((_track, _signal, ask) => ask()) },
    // Which recording is heard of the songs that come by their videos: the same one, unless a test says otherwise.
    '../services/songVersions.js': { asHeard: track => track, findHeard: async () => null, onSongsFound: () => () => {}, ...versions },
    '../services/youtubePlayback.js': {
      forgetAudioLink: uri => forgotten.push(uri),
      prepareYouTubeAudio: async () => null,
      resolveYouTubeAudio: youtubeAudio ?? (async () => { throw Object.assign(new Error('withheld'), { name: 'YouTubeAudioUnavailable' }); }),
    },
    '../services/musicBrainzService.js': { getRecording },
    './animatedArtwork.js': { showAnimatedArtwork() {}, clearAnimatedArtwork() {} },
    './videoListening.js': videoListening,
    './playbackQueue.js': reducer,
    './savedSession.js': savedSession,
    '../catalog/musicProvider.js': {
      audiusProvider, getRemoteTracks: getTracks, recallTracks: recall,
      localMusicProvider,
      getMusicProvider: track => remoteCatalog.remoteCatalogId(track.id) ? {} : localMusicProvider,
      PlaybackUnavailableError: class extends Error {
        constructor(code) {
          super(code);
          this.name = 'PlaybackUnavailableError';
        }
      },
      resolvePlayback: resolve ?? (async track => track.source ?? track.id),
    },
  };
  const steadyTimer = {};
  runInNewContext(timerCode, { exports: steadyTimer, Date: { now }, ...timers }, { filename: 'steadyTimer.js' });
  dependencies['../services/steadyTimer.js'] = steadyTimer;
  const exports = {};
  runInNewContext(playbackCode, {
    exports, require: name => dependencies[name], Date: { now }, AbortController, ...timers,
  }, { filename: 'usePlayback.js' });
  const props = { localTracks: [local], knownTracks, libraryReady: true, onEvent, openVideo, crossfade, volume };
  async function settle(rounds = 20) {
    for (let attempt = 0; attempt < rounds; attempt++) {
      if (dirty) {
        dirty = false;
        index = 0;
        rendered = exports.usePlayback(props);
        const pending = effects;
        effects = [];
        pending.forEach(effect => effect());
      }
      await new Promise(resolve => setImmediate(resolve));
    }
    if (rounds >= 20) assert.equal(dirty, false, 'Effects quiesce after playback updates');
  }
  return {
    get playback() { return rendered; },
    module: exports,
    get saved() { return saved; },
    /** The songs whose details are kept with the session. */
    get savedSongs() { return savedSongs; },
    /** The app draws the hook again with other options. */
    setProps(next) { Object.assign(props, next); dirty = true; },
    replacements, standbyReplacements, lockScreen, deckOptions, settle,
    /** The screen goes off, or on again. */
    setAwake(next) { awake = next; },
    decks: decks.map(deck => ({ get player() { return deck.player; }, get volume() { return deck.volume; }, status: deck.update,
      // Changes with no report of it, as a native player that stopped reporting.
      quietly: patch => { deck.status = { ...deck.status, ...patch }; },
      rates: deck.rates, get sampling() { return deck.sampling; }, sample: data => deck.samples.forEach(listener => listener(data)) })),
    fireState(state) {
      appState.currentState = state;
      listeners.forEach(listener => listener(state));
    },
    status: update,
    cleanup() { slots.forEach(slot => slot.cleanup?.()); },
  };
}

test('the lock screen gets the cover the app draws for a song without a picture', async t => {
  const app = createHarness();
  t.after(app.cleanup);
  app.setProps({ coverAddress: track => track.artworkUrl ?? 'file:///covers/' + track.id + '.png' });
  await app.settle();
  app.playback.play({ ...local, artworkUrl: undefined }, [local]);
  await app.settle();
  assert.ok(app.lockScreen.length > 0);
  assert.ok(app.lockScreen.every(metadata => metadata.artworkUrl === 'file:///covers/' + local.id + '.png' && metadata.title === local.title));
});

test('a cover that cannot be found never keeps a song from playing', async t => {
  const app = createHarness();
  t.after(app.cleanup);
  app.setProps({ coverAddress() { throw new Error('no cover'); } });
  await app.settle();
  assert.doesNotThrow(() => app.playback.play({ ...local, artworkUrl: undefined }, [local]));
  await app.settle();
  assert.equal(app.playback.track?.id, local.id);
  assert.ok(app.lockScreen.length > 0);
  assert.ok(app.lockScreen.every(metadata => metadata.artworkUrl === undefined && metadata.title === local.title));
});

test('a player that stops reporting while it waits for data does not leave the app saying that it loads', async t => {
  const app = createHarness({ platform: 'ios' });
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(local, [local]);
  await app.settle();
  assert.equal(app.playback.playbackNotice, '');
  app.status({ playing: false, isBuffering: true, timeControlStatus: 'waitingToPlayAtSpecifiedRate' });
  await app.settle();
  assert.equal(app.playback.status.isBuffering, true);
  // The ring around the button says it: a notice is only for what goes wrong.
  assert.equal(app.playback.playbackNotice, '');
  // The data arrives and nothing is reported: the player is asked.
  app.decks[0].quietly({ playing: true, isBuffering: false, timeControlStatus: 'playing' });
  await new Promise(resolve => setTimeout(resolve, 1100));
  await app.settle();
  assert.equal(app.playback.status.isBuffering, false);
  assert.equal(app.playback.status.playing, true);
  // Paused with nothing loaded ahead, an iPhone still says that it buffers, but nobody is waiting for it.
  app.status({ playing: false, isBuffering: true, timeControlStatus: 'paused' });
  await app.settle();
  assert.equal(app.playback.status.isBuffering, false);
  assert.equal(app.playback.playIcon, 'play');
  assert.equal(app.playback.playbackNotice, '');
});

test('MusicBrainz plays the YouTube audio through Expo Audio, keeps playing in the background, and restores its queue', async t => {
  const track = { id: 'musicbrainz:recording:bcb812c7-1311-4141-b520-0dfa0dd6ef49', title: 'Cloud atlas', artist: 'Folio', duration: 180 };
  const source = { uri: 'https://rr1.googlevideo.com/videoplayback?itag=140', headers: { 'User-Agent': 'client' }, format: 'AAC 128 kbps' };
  const events = [], entities = [], opened = [], requested = [];
  const youtubeAudio = async recording => { requested.push(recording.id); return source; };
  const app = createHarness({ entities, youtubeAudio, onEvent: event => events.push(event), openVideo: () => opened.push(true) });
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(track, [track, local]);
  await app.settle();
  assert.deepEqual(requested, [track.id]);
  assert.deepEqual(opened, []);
  const loaded = app.replacements.filter(Boolean);
  assert.equal(loaded.length, 1);
  assert.deepEqual(Object.keys(loaded[0]).sort(), ['headers', 'uri']);
  assert.equal(loaded[0].uri, source.uri);
  assert.equal(loaded[0].headers['User-Agent'], 'client');
  assert.equal(app.playback.videoMode, false);
  assert.equal(app.playback.status.playing, true);
  assert.equal(app.playback.format.label, 'AAC 128 kbps');
  assert.deepEqual(events.map(event => event.type), ['start']);
  app.fireState('background');
  await app.settle();
  assert.equal(app.playback.status.playing, true);
  assert.ok(entities.some(entry => entry.id === track.id));
  const restored = createHarness({ saved: app.saved, entities, youtubeAudio, openVideo: () => assert.fail('restoring cannot open a video') });
  t.after(restored.cleanup);
  await restored.settle();
  assert.equal(restored.playback.track.id, track.id);
  assert.equal(restored.playback.session.upNext[0].id, local.id);
  assert.equal(restored.playback.status.playing, false);
  restored.playback.togglePlayback();
  await restored.settle();
  assert.equal(restored.playback.status.playing, true);
  assert.equal(restored.replacements.filter(Boolean).at(-1).uri, source.uri);
});

test('what sounds may be the song of the record and not the video it came by: the app and the lock screen say it, and nothing starts again', async t => {
  const video = { id: 'youtube:tqgVideo000', providerId: 'youtube', title: 'KAROL G, Shakira - TQG (Official Video)', artist: 'KAROL G', duration: 217 };
  const waiting = { id: 'youtube:titiVideo00', providerId: 'youtube', title: 'Bad Bunny - Tití Me Preguntó (Video Oficial)', artist: 'Bad Bunny', duration: 291 };
  const records = new Map();
  const listeners = new Set();
  const asked = [], events = [];
  const app = createHarness({
    onEvent: event => events.push(event),
    // The provider looks for the song of the record while it resolves the audio.
    resolve: async track => {
      if (track.id === video.id) records.set(video.id, { heardId: 'tqgSong0000', title: 'TQG', artist: 'KAROL G y Shakira', duration: 198 });
      return { uri: 'https://rr1.googlevideo.com/' + track.id, format: 'AAC' };
    },
    versions: {
      asHeard: track => (records.has(track.id) && track.heardId !== records.get(track.id).heardId ? { ...track, ...records.get(track.id) } : track),
      findHeard: async track => { asked.push(track.id); return null; },
      onSongsFound: listener => { listeners.add(listener); return () => listeners.delete(listener); },
    },
  });
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(video, [video, waiting, local]);
  await app.settle();
  assert.deepEqual([app.playback.track.id, app.playback.track.title, app.playback.track.artist, app.playback.track.duration],
    [video.id, 'TQG', 'KAROL G y Shakira', 198]);
  assert.equal(app.lockScreen.at(-1).title, 'TQG');
  assert.equal(app.replacements.filter(Boolean).length, 1);
  assert.deepEqual(events.map(event => [event.type, event.track.id, event.track.title]), [['start', video.id, 'TQG']]);
  // A moment into the song, the version of the next one is found out, and the queue says it as soon as it is known.
  app.status({ currentTime: 12 });
  await app.settle();
  assert.deepEqual(asked, [waiting.id]);
  records.set(waiting.id, { heardId: 'titiSong000', title: 'Tití Me Preguntó', artist: 'Bad Bunny', duration: 244 });
  listeners.forEach(listener => listener());
  await app.settle();
  assert.deepEqual(app.playback.session.upNext.map(track => [track.id, track.title]), [[waiting.id, 'Tití Me Preguntó'], [local.id, local.title]]);
  assert.equal(app.replacements.filter(Boolean).length, 1);
  assert.equal(app.playback.status.playing, true);
  app.cleanup();
  assert.equal(listeners.size, 0);
});

test('without a connection the song says so and can be tried again: it does not go to a video that would not open either', async t => {
  const track = { id: 'youtube:dQw4w9WgXcQ', providerId: 'youtube', title: 'Una', artist: 'Alguien', duration: 180 };
  let connected = false;
  const app = createHarness({ openVideo: () => assert.fail('there is nothing to see'), resolve: async () => {
    if (!connected) throw Object.assign(new Error('No llegó el audio'), { name: 'YouTubeAudioUnavailable', unreachable: true });
    return { uri: 'https://rr1.googlevideo.com/ok', format: 'AAC' };
  } });
  t.after(app.cleanup);
  await app.settle();
  app.playback.dispatchQueue({ type: 'play', track, seconds: 40 });
  await app.settle();
  assert.equal(app.playback.videoMode, false);
  assert.equal(app.playback.status.playing, false);
  assert.match(app.playback.playbackNotice, /Comprueba tu conexión/);
  assert.equal(app.playback.playIcon, 'rotate-ccw');
  connected = true;
  app.playback.togglePlayback();
  await app.settle();
  assert.equal(app.playback.status.playing, true);
  assert.equal(app.playback.status.currentTime, 40);
  assert.equal(app.playback.playbackNotice, '');
});

test('a YouTube recording without a match reports why, and a withheld audio hands over to the visible player', async t => {
  const track = { id: 'musicbrainz:recording:bcb812c7-1311-4141-b520-0dfa0dd6ef49', title: 'Cloud atlas', artist: 'Folio', duration: 180 };
  const message = 'No encontramos esta canción en YouTube Music con el mismo título, artista y duración.';
  const missing = createHarness({ youtubeAudio: async () => { throw Object.assign(new Error(message), { name: 'PlaybackUnavailableError' }); },
    openVideo: () => assert.fail('a missing match has no video') });
  t.after(missing.cleanup);
  await missing.settle();
  missing.playback.play(track);
  await missing.settle();
  assert.equal(missing.playback.playbackNotice, message);
  assert.equal(missing.playback.playIcon, 'rotate-ccw');
  // A stream that loads no audio also hands over before playback starts.
  const opened = [];
  const broken = createHarness({ youtubeAudio: async () => ({ uri: 'https://rr1.googlevideo.com/blocked', format: 'AAC' }),
    sourceError: source => source?.uri?.endsWith('/blocked') ? 'HTTP 403' : null, openVideo: () => opened.push(true) });
  t.after(broken.cleanup);
  await broken.settle();
  broken.playback.play(track);
  await broken.settle();
  assert.equal(broken.playback.videoMode, true);
  assert.deepEqual(opened, [true]);
});

test('when YouTube withholds the audio, the visible player takes over and never supplies a video to Expo Audio', async t => {
  const track = { id: 'musicbrainz:recording:bcb812c7-1311-4141-b520-0dfa0dd6ef49', title: 'Cloud atlas', artist: 'Folio', duration: 180 };
  const events = [], entities = [], opened = [];
  const app = createHarness({ entities, onEvent: event => events.push(event), openVideo: () => opened.push(true) });
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(track, [track, local]);
  await app.settle();
  assert.equal(app.playback.videoMode, true);
  assert.equal(opened.length, 1);
  assert.equal(app.replacements.filter(Boolean).length, 0);
  assert.deepEqual(events, []);
  const revision = app.playback.session.revision;
  app.playback.sampleVideo(revision, { state: 1, position: 0, duration: 180, rate: 1 });
  app.fireState('background');
  app.playback.sampleVideo(revision, { state: 1, position: 40, duration: 180, rate: 1 });
  await app.settle();
  assert.deepEqual(events, []);
  assert.ok(entities.some(entry => entry.id === track.id));
  const restored = createHarness({ saved: app.saved, entities, openVideo: () => assert.fail('restoring cannot open a video') });
  t.after(restored.cleanup);
  await restored.settle();
  assert.equal(restored.playback.track.id, track.id);
  assert.equal(restored.playback.session.upNext[0].id, local.id);
  assert.equal(restored.playback.status.playing, false);
});

test('half a minute from the reserve starts at its beginning and says that it is only a piece', async t => {
  const told = [];
  const app = createHarness({ youtubeAudio: async () => { throw new Error('not asked'); },
    reserve: async () => ({ uri: 'https://piece.example/a.mp3', format: 'Fragmento de 30 s', reserve: { excerpt: true } }) });
  t.after(app.cleanup);
  app.setProps({ onReserve: reserve => told.push(reserve) });
  await app.settle();
  const song = { id: 'deezer:12', title: 'Una canción', artist: 'Alguien', duration: 200, availability: 'public' };
  app.playback.play(song, [song], 0, { position: 120 });
  await app.settle();
  assert.equal(app.replacements.at(-1).uri, 'https://piece.example/a.mp3');
  assert.equal('reserve' in app.replacements.at(-1), false, 'the player gets only what it knows');
  assert.equal(app.playback.format.label, 'Fragmento de 30 s');
  assert.equal(app.playback.format.excerpt, true);
  assert.ok(app.playback.status.currentTime < 1);
  assert.deepEqual(told, [{ excerpt: true }]);
});

test('actual video progress enriches recording genres and advances a mixed queue once on completion', async t => {
  const id = 'musicbrainz:recording:bcb812c7-1311-4141-b520-0dfa0dd6ef49';
  const track = { id, mbid: id.split(':').pop(), title: 'Cloud atlas', artist: 'Folio', duration: 2 };
  const events = [];
  let time = 1000;
  const app = createHarness({ now: () => time, onEvent: event => events.push(event),
    getRecording: async () => ({ ...track, genres: ['Ambient'] }) });
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(track, [track, local]);
  await app.settle();
  const revision = app.playback.session.revision;
  app.playback.sampleVideo(revision, { state: 1, position: 0, duration: 2, rate: 1 });
  time += 1000;
  app.playback.sampleVideo(revision, { state: 1, position: 1, duration: 2, rate: 1 });
  await app.settle();
  assert.deepEqual(Array.from(app.playback.track.genres), ['Ambient']);
  time += 1000;
  app.playback.sampleVideo(revision, { state: 0, position: 2, duration: 2, rate: 1 });
  await app.settle();
  assert.equal(app.playback.track.id, local.id);
  assert.deepEqual(events.filter(event => event.track.id === id).map(event => event.type), ['start', 'progress', 'completed']);
  assert.equal(events.find(event => event.type === 'progress').seconds, 2);
  assert.deepEqual(events.find(event => event.type === 'progress').track.genres, ['Ambient']);
});

test('the player retries the canonical audio once if the direct origin fails to start', async t => {
  const uri = 'https://audio.example/full.mp3';
  const fallbackUri = 'https://api.audius.co/v1/tracks/AbC/stream';
  const harness = createHarness({
    resolve: async () => ({ uri, fallbackUri }),
    sourceError: source => source?.uri === uri ? 'Cannot connect' : null,
  });
  t.after(harness.cleanup);
  await harness.settle();
  harness.playback.play(remote);
  await harness.settle();
  assert.deepEqual(harness.replacements.filter(Boolean).map(source => source.uri), [uri, fallbackUri]);
  assert.equal(harness.playback.status.playing, true);
  assert.equal(harness.playback.playbackNotice, '');
});

test('the playback format follows the source the native player actually loads', async t => {
  const uri = 'https://upload.wikimedia.org/wikipedia/commons/original.flac';
  const fallbackUri = 'https://upload.wikimedia.org/wikipedia/commons/standard.mp3';
  const headers = { 'User-Agent': 'FolioFM' };
  let rejectFlac = false;
  const harness = createHarness({
    resolve: async (_track, _signal, settings) => {
      assert.equal(settings.quality, 'best');
      return { uri, headers, format: 'FLAC', lossless: true, fallbackUri, fallbackFormat: 'MP3' };
    },
    sourceError: source => rejectFlac && source?.uri === uri ? 'Unsupported' : null,
  });
  t.after(harness.cleanup);
  await harness.settle();
  harness.playback.play(remote);
  await harness.settle();
  assert.equal(harness.playback.format?.label, 'FLAC');
  assert.equal(harness.playback.format?.lossless, true);
  rejectFlac = true;
  harness.playback.play({ ...remote, id: 'audius:next' });
  await harness.settle();
  assert.equal(harness.replacements.at(-1).uri, fallbackUri);
  assert.equal(harness.replacements.at(-1).headers, headers);
  assert.equal(harness.playback.format?.label, 'MP3');
  assert.equal(harness.playback.format?.lossless, false);
});

test('seeking from an old timeline cannot change the position of the next track', async t => {
  const harness = createHarness();
  t.after(harness.cleanup);
  await harness.settle();
  harness.playback.play(local);
  await harness.settle();
  const revision = harness.playback.session.revision;
  harness.playback.seekTo(75, revision);
  await harness.settle();
  assert.equal(harness.playback.status.currentTime, 75);
  harness.playback.play(remote);
  await harness.settle();
  harness.playback.seekTo(75, revision);
  await harness.settle();
  assert.equal(harness.playback.status.currentTime, 0);
  harness.playback.seekTo(250, harness.playback.session.revision);
  await harness.settle();
  assert.equal(harness.playback.status.currentTime, 180);
});

test('Restores an Audius session offline and refreshes metadata without loading paused audio', async t => {
  const current = remote.id;
  const unavailable = 'audius:Missing';
  let connected = false;
  const requestedAudio = [];
  const harness = createHarness({
    saved: JSON.stringify({
      current, history: [unavailable], order: [current, local.id], upNext: [local.id],
      seconds: 42, repeat: 'all', remote: { [current]: { title: 'Stale title' } },
    }),
    async getTracks(ids) {
      assert.deepEqual(Array.from(ids), [current, unavailable]);
      if (!connected) throw new Error('Offline');
      return [remote];
    },
    async resolve(track) {
      requestedAudio.push(track.id);
      return track.id;
    },
  });
  t.after(harness.cleanup);
  await harness.settle();
  assert.equal(harness.playback.restored, true);
  assert.equal(harness.playback.status.playing, false);
  assert.equal(harness.playback.track.title, 'Pista del catálogo');
  assert.equal(harness.playback.session.upNext[0].source, local.source);
  assert.equal(JSON.parse(harness.saved).current, current);
  assert.equal('remote' in JSON.parse(harness.saved), false);
  assert.deepEqual(requestedAudio, []);

  connected = true;
  harness.fireState('active');
  await harness.settle();
  assert.equal(harness.playback.track.artworkUrl, remote.artworkUrl);
  assert.equal(harness.playback.session.history[0].title, 'Pista no disponible');
  assert.equal(harness.playback.status.currentTime, 42);
  assert.deepEqual(requestedAudio, []);

  harness.playback.togglePlayback();
  await harness.settle();
  assert.deepEqual(requestedAudio, [current]);
  assert.equal(harness.playback.status.currentTime, 42);
  assert.equal(harness.playback.status.playing, true);
  harness.playback.clearSession();
  await harness.settle();
  assert.equal(harness.saved, null);
});

// Songs of a playlist that is not in the library, which only the catalogue knows.
const playlist = Array.from({ length: 30 }, (_, index) => ({ id: 'youtube:list' + String(index).padStart(7, '0'), providerId: 'youtube',
  title: 'Canción ' + index, artist: 'Artista', duration: 180, artworkUrl: 'https://art.example/' + index + '.jpg' }));
const silent = () => new Promise(() => {});

test('the song you left is there when the app opens, whole and with its queue, although the network does not answer', async t => {
  const app = createHarness({ getTracks: silent });
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(playlist[0], playlist);
  await app.settle();
  app.status({ currentTime: 33 });
  await app.settle();
  app.fireState('background');
  await app.settle();

  let asked = 0;
  const opened = createHarness({ saved: app.saved, savedSongs: app.savedSongs, getTracks: () => { asked++; return silent(); } });
  t.after(opened.cleanup);
  await opened.settle();
  assert.equal(opened.playback.ready, true);
  assert.equal(opened.playback.restored, true);
  assert.deepEqual([opened.playback.track.title, opened.playback.track.artworkUrl], [playlist[0].title, playlist[0].artworkUrl]);
  assert.equal(opened.playback.status.currentTime, 33);
  assert.deepEqual(Array.from(opened.playback.session.upNext, track => track.title), playlist.slice(1).map(track => track.title));
  assert.equal(asked, 0, 'there is nothing to ask');
});

test('a session kept without its details shows at once, loses none of its songs and has them the next time', async t => {
  const ids = playlist.map(track => track.id);
  const saved = JSON.stringify({ current: ids[0], history: [], heard: [ids[0]], order: ids, upNext: ids.slice(1), shuffle: false, seconds: 5, duration: 180 });
  let answer;
  const app = createHarness({ saved, getTracks: asked => {
    assert.deepEqual(Array.from(asked), ids, 'the song that is there goes first, then the ones that follow it');
    return new Promise(resolve => { answer = resolve; });
  } });
  t.after(app.cleanup);
  await app.settle();
  assert.equal(app.playback.track.id, ids[0]);
  assert.equal(app.playback.track.metadataPending, true);
  assert.equal(app.playback.session.upNext.length, 29);
  answer(playlist);
  await app.settle();
  assert.equal(app.playback.track.title, playlist[0].title);
  assert.equal(app.playback.status.currentTime, 5);
  assert.equal(app.playback.session.upNext.length, 29);
  app.fireState('background');
  await app.settle();

  const again = createHarness({ saved: app.saved, savedSongs: app.savedSongs, getTracks: () => assert.fail('they are already here') });
  t.after(again.cleanup);
  await again.settle();
  assert.equal(again.playback.track.title, playlist[0].title);
  assert.ok(again.playback.session.upNext.every(track => track.title.startsWith('Canción')));
});

test('the songs of the session are erased with it, and with "Reanudar al abrir" off the app opens empty', async t => {
  const app = createHarness();
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(playlist[0], playlist);
  await app.settle();
  app.fireState('background');
  await app.settle();
  assert.equal(JSON.parse(app.savedSongs).length, 30);

  const empty = createHarness({ saved: app.saved, savedSongs: app.savedSongs });
  empty.setProps({ restoreSession: false });
  t.after(empty.cleanup);
  await empty.settle();
  assert.equal(empty.playback.track, null);
  assert.equal(empty.playback.ready, true);

  app.playback.clearSession();
  await app.settle();
  assert.deepEqual([app.saved, app.savedSongs], [null, null]);
});

test('A new queue selection rejects out-of-order authorizations and plays at its requested position', async t => {
  let oldSignal;
  let resolveEarlier;
  const harness = createHarness({ resolve(track, signal) {
    if (track.id === local.id) return Promise.resolve(local.source);
    oldSignal = signal;
    return new Promise(resolve => { resolveEarlier = resolve; });
  } });
  t.after(harness.cleanup);
  await harness.settle();
  harness.playback.play(remote);
  await harness.settle();
  harness.playback.dispatchQueue({ type: 'play', track: local, seconds: 22 });
  await harness.settle();
  assert.equal(oldSignal.aborted, true);
  resolveEarlier('late-audio-url');
  await harness.settle();
  assert.equal(harness.replacements.includes('late-audio-url'), false);
  assert.equal(harness.playback.track.id, local.id);
  assert.equal(harness.playback.status.playing, true);
  assert.equal(harness.playback.status.currentTime, 22);
});

test('a restored queue skips retired tracks and waits for available metadata before advancing on iOS', async t => {
  const first = { id: 'audius:Prelude1', providerId: 'audius', title: 'Prelude', artist: 'Pianist', duration: 180 };
  const second = { ...first, id: 'youtube:prelude0002', providerId: 'youtube', duration: 181 };
  // Songs from catalogs Ondarco no longer uses are skipped like any retired reference.
  const former = ['commons:108', 'jamendo:12345'];
  const retired = 'archive:concert:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  const withdrawn = 'audius:Withdrawn';
  const staleURI = 'https://stale.example/recording.ogg';
  const verifiedSource = { uri: 'https://upload.wikimedia.org/example/prelude.mp3' };
  const requested = [];
  let connectivity = 'offline';
  const harness = createHarness({
    platform: 'ios',
    saved: JSON.stringify({ current: first.id, history: [], repeat: 'one', shuffle: true, seconds: 3,
      upNext: [retired, ...former, withdrawn, second.id, local.id], order: [first.id, retired, ...former, withdrawn, second.id, local.id],
      remote: { [first.id]: { source: { uri: staleURI } } } }),
    async getTracks(ids) {
      if (connectivity === 'offline') throw new Error('Offline');
      if (connectivity === 'partial') {
        assert.deepEqual(new Set(ids), new Set([first.id, withdrawn, second.id]));
        return [first, remoteCatalog.remotePlaceholder(second.id, true)];
      }
      assert.deepEqual(Array.from(ids), [second.id]);
      return [second];
    },
    async resolve(track) {
      requested.push(track.id);
      return track.id === first.id ? verifiedSource : track.source;
    },
  });
  t.after(harness.cleanup);
  await harness.settle();
  assert.equal(harness.playback.track.metadataPending, true);
  assert.equal(harness.playback.session.upNext.length, 3);
  assert.deepEqual(JSON.parse(harness.saved).heard, [first.id]);
  assert.ok(!harness.saved.includes(staleURI));
  assert.ok(!('repeat' in JSON.parse(harness.saved)));

  connectivity = 'partial';
  harness.fireState('active');
  await harness.settle();
  assert.equal(harness.playback.track.title, first.title);
  assert.deepEqual(Array.from(harness.playback.session.upNext, track => track.id), [second.id, local.id]);
  assert.equal(harness.playback.status.playing, false);
  harness.playback.togglePlayback();
  await harness.settle();
  assert.equal(harness.playback.status.playing, true);
  assert.deepEqual(harness.replacements.filter(Boolean), [verifiedSource]);
  harness.status({ didJustFinish: true, playing: false, currentTime: 180 });
  await harness.settle();
  assert.equal(harness.playback.track.id, first.id);
  assert.ok(harness.playback.playbackNotice.includes('Esperando al catálogo'));
  assert.deepEqual(requested, [first.id]);

  connectivity = 'online';
  harness.fireState('active');
  await harness.settle();
  assert.equal(harness.playback.track.id, local.id);
  assert.deepEqual(requested, [first.id, local.id]);
  assert.deepEqual(harness.replacements.filter(Boolean), [verifiedSource, local.source]);
  assert.deepEqual(Array.from(harness.playback.session.heard, track => track.id), [first.id, local.id]);
});

test('restores heard IDs after going back and excludes them from the next automatic recommendation', async t => {
  const harness = createHarness();
  t.after(harness.cleanup);
  await harness.settle();
  harness.playback.play(local, [local, remote]);
  await harness.settle();
  harness.playback.skip(1);
  await harness.settle();
  harness.playback.skip(-1);
  await harness.settle();
  harness.fireState('background');
  await harness.settle();
  const stored = JSON.parse(harness.saved);
  assert.deepEqual(stored.heard, [local.id, remote.id]);
  assert.deepEqual(stored.history, []);
  assert.equal(stored.current, local.id);
  assert.ok(!harness.saved.includes(remote.title));

  const restored = createHarness({ saved: harness.saved, savedSongs: harness.savedSongs, getTracks: async () => [remote] });
  t.after(restored.cleanup);
  await restored.settle();
  const session = restored.playback.session;
  assert.deepEqual(Array.from(session.heard, track => track.id), [local.id, remote.id]);
  restored.playback.dispatchQueue({ type: 'continue', track: remote, revision: session.revision });
  await restored.settle();
  assert.equal(restored.playback.session, session);
  assert.equal(restored.playback.status.playing, false);
});

test('History and pending local tracks resolve against the current library asset handles', async t => {
  const authorized = [];
  const harness = createHarness({ async resolve(track) {
    authorized.push(track);
    return track.source ?? track.id;
  } });
  t.after(harness.cleanup);
  await harness.settle();

  const pastLocal = { ...local, source: 41 };
  harness.playback.play(pastLocal);
  await harness.settle();
  assert.equal(harness.playback.status.playing, true);
  assert.deepEqual(authorized, [local]);
  assert.equal(harness.replacements.includes(pastLocal.source), false);

  harness.playback.play(remote, [remote, pastLocal]);
  await harness.settle();
  harness.playback.skip(1);
  await harness.settle();
  assert.deepEqual(authorized, [local, remote, local]);

  harness.playback.play({ ...pastLocal, id: 'removed-local-track' });
  await harness.settle();
  assert.deepEqual(authorized, [local, remote, local]);
  assert.equal(harness.playback.status.playing, false);
  assert.equal(harness.playback.playLabel, 'Reintentar reproducción');
});

test('Cancelling an in-progress load stays paused and seeking is disabled until ready', async t => {
  let signal;
  let requests = 0;
  const harness = createHarness({ resolve(_, abortSignal) {
    signal = abortSignal;
    if (requests++ !== 0) return Promise.resolve(local.source);
    return new Promise((_, reject) => {
      abortSignal.addEventListener('abort', () => reject(Object.assign(new Error('Cancelled'), { name: 'AbortError' })));
    });
  } });
  t.after(harness.cleanup);
  await harness.settle();
  harness.playback.play(local);
  await harness.settle();
  assert.equal(harness.playback.canSeek, false);
  assert.equal(harness.playback.playLabel, 'Cancelar carga');
  harness.playback.seekTo(50);
  harness.playback.togglePlayback();
  await harness.settle();
  assert.equal(signal.aborted, true);
  assert.equal(harness.playback.playbackNotice, '');
  assert.equal(harness.playback.status.playing, false);
  assert.deepEqual(harness.replacements.filter(Boolean), []);
  harness.playback.togglePlayback();
  await harness.settle();
  assert.equal(harness.playback.status.playing, true);
  assert.equal(harness.playback.status.currentTime, 0);
});

test('the next song is loaded in advance on the other player and starts at once, without resolving it again', async t => {
  const first = { id: 'audius:First', providerId: 'audius', title: 'First', artist: 'Folio', duration: 180 };
  const second = { ...first, id: 'audius:Second', title: 'Second' };
  const requested = [];
  const app = createHarness({ resolve: async track => { requested.push(track.id); return { uri: 'https://audio.example/' + track.id }; } });
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(first, [first, second]);
  await app.settle();
  app.status({ currentTime: 120 });
  await app.settle();
  assert.deepEqual(requested, [first.id], 'a minute before the end is too early');
  app.status({ currentTime: 155 });
  await app.settle();
  assert.deepEqual(requested, [first.id, second.id]);
  assert.deepEqual(app.standbyReplacements.filter(Boolean), [{ uri: 'https://audio.example/' + second.id }]);
  assert.equal(app.decks[1].player.playing, false);
  assert.equal(app.decks[1].volume, 0);

  app.status({ didJustFinish: true, playing: false, currentTime: 180 });
  await app.settle();
  assert.equal(app.playback.track.id, second.id);
  assert.deepEqual(requested, [first.id, second.id]);
  assert.equal(app.replacements.at(-1), null);
  assert.equal(app.decks[1].player.playing, true);
  assert.equal(app.decks[1].volume, 1);
  assert.equal(app.playback.status.playing, true);
});

test('a crossfade overlaps the ending song, still playing on its player, with the next one already loaded', async t => {
  let clock = 1_000_000;
  const first = { id: 'audius:First', providerId: 'audius', title: 'First', artist: 'Folio', duration: 180 };
  const second = { ...first, id: 'audius:Second', title: 'Second' };
  const requested = [], events = [];
  const app = createHarness({ crossfade: 6, now: () => clock, onEvent: event => events.push(event.type + ':' + event.track.id),
    resolve: async track => { requested.push(track.id); return { uri: 'https://audio.example/' + track.id }; } });
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(first, [first, second]);
  await app.settle();
  app.status({ currentTime: 150 });
  await app.settle();
  assert.equal(app.standbyReplacements.filter(Boolean).length, 1, 'loaded before the crossfade starts');
  assert.equal(app.playback.track.id, first.id);

  app.status({ currentTime: 175 });
  await app.settle();
  assert.equal(app.playback.track.id, second.id);
  assert.equal(app.decks[0].player.playing, true, 'the ending song keeps playing while it fades out');
  assert.equal(app.decks[1].player.playing, true);
  assert.ok(app.decks[0].volume > .9 && app.decks[1].volume < .1);
  assert.deepEqual(requested, [first.id, second.id]);
  assert.ok(events.includes('completed:' + first.id));
  assert.ok(!events.includes('skipped:' + first.id));

  clock += 5000;
  await new Promise(resolve => setTimeout(resolve, 150));
  await app.settle();
  assert.equal(app.decks[0].player.playing, false);
  assert.equal(app.replacements.at(-1), null);
  assert.equal(app.decks[1].volume, 1);
  assert.equal(app.playback.status.playing, true);
  assert.ok(events.includes('start:' + second.id));
});

const pair = [
  { id: 'audius:First', providerId: 'audius', title: 'First', artist: 'Folio', duration: 180 },
  { id: 'audius:Second', providerId: 'audius', title: 'Second', artist: 'Folio', duration: 180 },
];
const waitFor = ms => new Promise(resolve => setTimeout(resolve, ms));

/** The app with the first song of `pair` sounding, a clock that the test moves, and the second song loaded when `at` is near the end. */
async function playPair(t, options = {}, at = 150) {
  const time = { now: 1_000_000 };
  const app = createHarness({ now: () => time.now, resolve: async track => ({ uri: 'https://audio.example/' + track.id }), ...options });
  t.after(app.cleanup);
  if (options.resumeAt) app.setProps({ resumeAt: options.resumeAt });
  await app.settle();
  app.playback.play(pair[0], options.songs ?? pair);
  await app.settle();
  app.status({ currentTime: at });
  await app.settle();
  return { app, time };
}

test('with the screen off a crossfade goes on with what the players report', async t => {
  const { app, time } = await playPair(t, { crossfade: 6 });
  app.setAwake(false);
  app.fireState('background');
  app.status({ currentTime: 175 });
  await app.settle();
  assert.equal(app.playback.track.id, pair[1].id);
  for (let step = 1; step <= 5; step++) {
    time.now += 500;
    app.decks[1].status({ currentTime: step / 2 });
    await app.settle();
  }
  assert.ok(app.decks[1].volume > .4 && app.decks[1].volume < .6, 'half the way: ' + app.decks[1].volume);
  assert.ok(app.decks[0].volume > .4 && app.decks[0].volume < .6, 'half the way: ' + app.decks[0].volume);
  time.now += 2600;
  app.decks[1].status({ currentTime: 5.1 });
  await app.settle();
  assert.equal(app.decks[1].volume, 1, 'the next song is heard');
  assert.equal(app.decks[0].player.playing, false);
  assert.equal(app.replacements.at(-1), null, 'the ending song is over');
});

test('with the screen off the sleep timer lowers the music and stops it', async t => {
  const { app, time } = await playPair(t, {}, 10);
  app.playback.setSleepTimer(1);
  await app.settle();
  app.setAwake(false);
  app.fireState('background');
  time.now += 56_000;
  app.status({ currentTime: 66 });
  await app.settle();
  time.now += 500;
  app.status({ currentTime: 66.5 });
  await app.settle();
  assert.ok(app.decks[0].volume < .5, 'the last seconds go down: ' + app.decks[0].volume);
  time.now += 4000;
  app.status({ currentTime: 70.5 });
  await app.settle();
  assert.equal(app.decks[0].player.playing, false);
  assert.equal(app.playback.sleep, null);
  assert.equal(app.decks[0].volume, 1, 'and the music that is asked for later is whole');
});

test('the sleep timer also stops the song another app interrupted, which would go on by itself afterwards', async t => {
  const { app, time } = await playPair(t, {}, 10);
  app.playback.setSleepTimer(1);
  await app.settle();
  app.setAwake(false);
  app.fireState('background');
  // A video opens in another app: the system stops the music, and gives it back when it ends.
  app.status({ playing: false, timeControlStatus: 'paused' });
  await app.settle();
  assert.equal(app.playback.playIcon, 'play');
  const told = [];
  const { pause } = app.decks[0].player;
  app.decks[0].player.pause = () => { told.push('pause'); pause(); };
  time.now += 61_000;
  app.status({ currentTime: 10 });
  await app.settle();
  assert.deepEqual(told, ['pause'], 'the player hears that it is not to go on');
  assert.equal(app.playback.sleep, null);
});

test('a song goes on where it was after another app interrupts it, without counting the wait', async t => {
  const events = [];
  const { app, time } = await playPair(t, { onEvent: event => events.push(event) }, 10);
  app.fireState('background');
  app.status({ playing: false, timeControlStatus: 'paused' });
  await app.settle();
  const seconds = () => events.filter(event => event.type === 'progress').reduce((sum, event) => sum + event.seconds, 0);
  const heard = seconds();
  time.now += 20_000;
  app.status({ playing: true, timeControlStatus: 'playing' });
  await app.settle();
  assert.equal(app.playback.track.id, pair[0].id);
  assert.equal(app.playback.status.playing, true);
  assert.equal(app.playback.status.currentTime, 10);
  time.now += 500;
  app.status({ currentTime: 10.5 });
  await app.settle();
  app.playback.togglePlayback();
  await app.settle();
  assert.ok(seconds() - heard < 1, 'half a second more, not twenty: ' + (seconds() - heard));
});

test('on an iPhone a pause keeps the place of the app that plays; elsewhere the sound is let go as before', async t => {
  for (const [platform, keeps] of [['ios', true], ['android', false], ['web', false]]) {
    const app = createHarness({ platform });
    t.after(app.cleanup);
    await app.settle();
    assert.ok(app.deckOptions.length >= 2);
    assert.ok(app.deckOptions.every(options => options.keepAudioSessionActive === keeps), platform);
  }
});

test('with the screen off the second of the song is still written down', async t => {
  const { app, time } = await playPair(t, {}, 10);
  await waitFor(250);
  app.setAwake(false);
  for (let second = 11; second <= 21; second++) {
    time.now += 1000;
    app.status({ currentTime: second });
    await app.settle();
  }
  assert.ok(JSON.parse(app.saved).seconds >= 18, app.saved);
});

test('a long song that goes on where it was left waits for its turn instead of sounding under the one before', async t => {
  const { app } = await playPair(t, { crossfade: 6, resumeAt: track => (track.id === pair[1].id ? 100 : 0) });
  app.status({ currentTime: 175 });
  await app.settle();
  assert.equal(app.playback.track.id, pair[0].id);
  assert.equal(app.decks[1].player.playing, false);
  app.status({ didJustFinish: true, playing: false, currentTime: 180 });
  await app.settle();
  assert.equal(app.playback.track.id, pair[1].id);
  assert.equal(app.playback.status.playing, true);
  assert.equal(app.playback.status.currentTime, 100);
  assert.equal(app.decks.filter(deck => deck.player.playing).length, 1, 'only one of the players sounds');
});

test('nothing is left sounding when a crossfade is stopped as it starts', async t => {
  const third = { ...pair[1], id: 'audius:Third', title: 'Third' };
  for (const [stop, sounding] of [
    [app => app.playback.togglePlayback(), 0],
    [app => app.playback.beginPreview(), 0],
    [app => app.playback.skip(1), 1],
    [app => app.playback.play(third, [third]), 1],
  ]) {
    const { app } = await playPair(t, { crossfade: 6, songs: [...pair, third] });
    app.status({ currentTime: 175 });
    // The next song sounds already, and the app has not taken it over yet.
    await app.settle(1);
    assert.equal(app.decks[1].player.playing, true);
    stop(app);
    await app.settle();
    assert.equal(app.decks.filter(deck => deck.player.playing).length, sounding, String(stop));
  }
});

test('the sleep timer lowers a crossfade as a whole, and the next song too', async t => {
  const { app, time } = await playPair(t, { crossfade: 6 });
  app.playback.setSleepTimer(1);
  await app.settle();
  time.now += 56_000;
  app.setAwake(false);
  app.status({ currentTime: 175 });
  await app.settle();
  time.now += 500;
  app.decks[1].status({ currentTime: .5 });
  await app.settle();
  const [ending, rising] = app.decks.map(deck => deck.volume);
  assert.ok(ending < .5 && rising < .1, `${ending} and ${rising}`);
  time.now += 1500;
  app.decks[1].status({ currentTime: 2 });
  await app.settle();
  assert.ok(app.decks.every(deck => deck.volume < .26), 'neither goes back up');
  time.now += 2500;
  app.decks[1].status({ currentTime: 4.5 });
  await app.settle();
  assert.equal(app.decks.filter(deck => deck.player.playing).length, 0);
});

test('where a long song was left is said once, when it goes on from there', async t => {
  const said = [];
  const app = createHarness({ crossfade: 6, resolve: async track => ({ uri: 'https://audio.example/' + track.id }) });
  t.after(app.cleanup);
  app.setProps({ resumeAt: track => (track.id === pair[1].id ? 100 : 0), onResume: seconds => said.push(seconds) });
  await app.settle();
  app.playback.play(pair[0], pair);
  await app.settle();
  for (const currentTime of [150, 170, 175, 177]) {
    app.status({ currentTime });
    await app.settle();
  }
  assert.deepEqual(said, [], 'looking at what comes next says nothing');
  app.playback.skip(1);
  await app.settle();
  assert.deepEqual(said, [100]);
});

test('what is heard in a private session is not in what the app finds when it opens again', async t => {
  const third = { ...pair[1], id: 'audius:Third', title: 'Third' };
  let privately = false;
  const catalog = [...pair, third];
  const options = { resolve: async track => ({ uri: 'https://audio.example/' + track.id }), getTracks: async ids => catalog.filter(track => ids.includes(track.id)) };
  const app = createHarness(options);
  t.after(app.cleanup);
  app.setProps({ isPrivate: () => privately });
  await app.settle();
  app.playback.play(pair[0], [pair[0]]);
  await app.settle();
  app.fireState('background');
  await app.settle();
  const before = app.saved;
  const songsBefore = app.savedSongs;
  assert.equal(JSON.parse(before).current, pair[0].id);

  privately = true;
  app.playback.play(pair[1], [pair[1], third]);
  await app.settle();
  app.status({ currentTime: 60 });
  app.fireState('background');
  await app.settle();
  assert.equal(app.saved, before, 'the player is found as it was before the session');
  assert.equal(app.savedSongs, songsBefore);
  assert.equal(app.playback.track.id, pair[1].id);

  privately = false;
  app.playback.skip(1);
  await app.settle();
  app.fireState('background');
  await app.settle();
  const after = JSON.parse(app.saved);
  assert.equal(after.current, third.id);
  assert.ok(![...after.history, ...after.heard].includes(pair[1].id), app.saved);
  assert.ok(app.playback.session.history.some(track => track.id === pair[1].id), 'the button for the one before still finds it');

  privately = true;
  app.playback.clearSession();
  await app.settle();
  assert.equal(app.saved, null, 'an empty player is kept as it is');
});

test('a kept YouTube link that no longer opens is forgotten and a fresh one plays, without the video player', async t => {
  const track = { id: 'musicbrainz:recording:bcb812c7-1311-4141-b520-0dfa0dd6ef49', title: 'Cloud atlas', artist: 'Folio', duration: 180 };
  const stale = { uri: 'https://rr1.googlevideo.com/stale', format: 'AAC', cached: true };
  const fresh = { uri: 'https://rr1.googlevideo.com/fresh', format: 'AAC' };
  const forgotten = [], opened = [];
  let calls = 0;
  const app = createHarness({ forgotten, youtubeAudio: async () => (calls++ ? fresh : stale),
    sourceError: source => (source?.uri === stale.uri ? 'HTTP 403' : null), openVideo: () => opened.push(true) });
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(track);
  await app.settle();
  assert.deepEqual(forgotten, [stale.uri]);
  assert.deepEqual(app.replacements.filter(Boolean).map(source => source.uri), [stale.uri, fresh.uri]);
  assert.ok(app.replacements.filter(Boolean).every(source => !('cached' in source)), 'the flag never reaches the native player');
  assert.equal(app.playback.videoMode, false);
  assert.deepEqual(opened, []);
  assert.equal(app.playback.status.playing, true);
});

test('a player report re-renders the app only when its state changes, time jumps, the interval passes or a crossfade is near', () => {
  const { statusWorthRendering } = createHarness().module;
  const shown = { ...initialStatus, playing: true, isLoaded: true, playbackState: 'ready', duration: 180, currentTime: 10 };
  const at = (seconds, patch = {}) => ({ ...shown, currentTime: seconds, ...patch });
  assert.equal(statusWorthRendering(null, shown, 0), true);
  assert.equal(statusWorthRendering(shown, shown, 0), false);
  // Time running with the clock waits for the interval.
  assert.equal(statusWorthRendering(shown, at(10.5), 500), false);
  assert.equal(statusWorthRendering(shown, at(11.5), 1500), false);
  assert.equal(statusWorthRendering(shown, at(12), 2000), true);
  // A change of state is rendered at once.
  assert.equal(statusWorthRendering(shown, at(10.5, { playing: false }), 500), true);
  assert.equal(statusWorthRendering(shown, at(10.5, { isBuffering: true }), 500), true);
  assert.equal(statusWorthRendering(shown, at(180, { didJustFinish: true }), 500), true);
  assert.equal(statusWorthRendering(shown, at(10.5, { error: 'HTTP 403' }), 500), true);
  // A seek moves the time much more, or less, than the clock.
  assert.equal(statusWorthRendering(shown, at(90), 500), true);
  assert.equal(statusWorthRendering(shown, at(0), 500), true);
  // The last seconds before a crossfade follow every report.
  assert.equal(statusWorthRendering(at(170), at(170.5), 500, 8), false);
  assert.equal(statusWorthRendering(at(172), at(172.5), 500, 8), true);
  assert.equal(statusWorthRendering(at(172), at(172.5), 500, 0), false);
  // At 2× the song runs twice as fast as the clock, and that is not a jump.
  const fast = { playbackRate: 2 };
  assert.equal(statusWorthRendering(at(10, fast), at(13.6, fast), 1800), false);
  assert.equal(statusWorthRendering(at(10), at(10.5, fast), 500), true, 'a change of speed is rendered at once');
});

test('the playback speed follows the songs, keeps the crossfade on time and counts the time really listened', async t => {
  let clock = 1_000_000;
  const first = { id: 'audius:First', providerId: 'audius', title: 'First', artist: 'Folio', duration: 180 };
  const second = { ...first, id: 'audius:Second', title: 'Second' };
  const progress = [];
  const app = createHarness({ crossfade: 6, now: () => clock, resolve: async track => ({ uri: 'https://audio.example/' + track.id }),
    onEvent: event => { if (event.type === 'progress') progress.push(event.seconds); } });
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(first, [first, second]);
  await app.settle();
  assert.deepEqual(app.decks[0].rates, [], 'at normal speed the player is left alone');

  app.playback.setRate(3);
  await app.settle();
  assert.equal(app.playback.rate, 1, 'only the offered speeds are accepted');
  app.playback.setRate(2);
  await app.settle();
  assert.equal(app.playback.rate, 2);
  assert.equal(app.decks[0].rates.at(-1), 2);

  clock += 10_000;
  app.status({ currentTime: 20 });
  await app.settle();
  assert.deepEqual(progress, [10], 'twenty seconds of the song at 2x are ten seconds of listening');

  // 36 s of clock before the end: 72 s of the song.
  app.status({ currentTime: 110 });
  await app.settle();
  assert.equal(app.standbyReplacements.filter(Boolean).length, 1);
  app.status({ currentTime: 167 });
  await app.settle();
  assert.equal(app.playback.track.id, first.id, '6.5 s of clock remain');
  app.status({ currentTime: 168.5 });
  await app.settle();
  assert.equal(app.playback.track.id, second.id, 'the overlap starts with six seconds of clock left');
  assert.equal(app.decks[1].rates.at(-1), 2, 'the next song plays at the same speed');

  app.playback.setRate(1);
  await app.settle();
  assert.equal(app.decks[1].rates.at(-1), 1);
});

test('a live broadcast plays at its own speed', async t => {
  const station = { id: 'audius:Live', providerId: 'audius', title: 'Radio', artist: 'Folio', live: true };
  const app = createHarness();
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(local, [local]);
  await app.settle();
  app.playback.setRate(1.5);
  await app.settle();
  assert.equal(app.playback.canSetRate, true);
  app.playback.play(station, [station]);
  await app.settle();
  assert.equal(app.playback.track.id, station.id);
  assert.equal(app.playback.canSetRate, false);
  assert.equal(app.playback.rate, 1);
  assert.equal(app.decks[0].rates.at(-1), 1);
});

test('the sound reaches a visualizer only from the player of the current song, and only while it is asked for', async t => {
  const app = createHarness();
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(local, [local]);
  await app.settle();
  const heard = [];
  const stop = app.playback.sampleAudio(sample => heard.push(sample));
  assert.deepEqual(app.decks.map(deck => deck.sampling), [true, true]);
  app.decks[0].sample('current');
  app.decks[1].sample('next');
  assert.deepEqual(heard, ['current']);
  stop();
  app.decks[0].sample('late');
  assert.deepEqual(heard, ['current']);
  assert.deepEqual(app.decks.map(deck => deck.sampling), [false, false]);
});

test('the playback clock carries every report while the app re-renders at its slower pace', async t => {
  let time = 1_000_000;
  const app = createHarness({ now: () => time });
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(local, [local]);
  await app.settle();
  assert.equal(app.playback.status.playing, true);
  time += 500;
  app.status({ currentTime: 0.5 });
  await app.settle();
  assert.equal(app.playback.clock.get().currentTime, 0.5);
  assert.equal(app.playback.status.currentTime, 0, 'half a second of playback does not re-render the app');
  time += 1500;
  app.status({ currentTime: 2 });
  await app.settle();
  assert.equal(app.playback.clock.get().currentTime, 2);
  assert.equal(app.playback.status.currentTime, 2);
  time += 500;
  app.playback.togglePlayback();
  await app.settle();
  assert.equal(app.playback.status.playing, false, 'pausing is rendered at once');
});

// What each system reports in the middle of a song whose data stop arriving.
const cuts = {
  ios: { playing: false, isBuffering: true, timeControlStatus: 'waitingToPlayAtSpecifiedRate' },
  android: { playing: false, isBuffering: true, isLoaded: false, timeControlStatus: 'playing' },
};

for (const [platform, cut] of Object.entries(cuts)) {
  test('a song waiting for the network can be paused, and stays paused when the data arrive: ' + platform, async t => {
    const app = createHarness({ platform });
    t.after(app.cleanup);
    await app.settle();
    app.playback.play(local, [local]);
    await app.settle();
    app.status({ currentTime: 40 });
    await app.settle();
    app.status(cut);
    await app.settle();
    assert.equal(app.playback.playIcon, 'pause');
    assert.equal(app.playback.playLabel, 'Pausar');

    app.playback.togglePlayback();
    await app.settle();
    assert.equal(app.decks[0].player.playing, false);
    assert.equal(app.playback.playIcon, 'play');
    assert.equal(app.playback.status.isBuffering, false);
    // The data arrive: a paused player only has them ready.
    app.status({ isBuffering: false, isLoaded: true });
    await app.settle();
    assert.equal(app.playback.status.playing, false);
    assert.equal(app.playback.playIcon, 'play');

    app.playback.togglePlayback();
    await app.settle();
    assert.equal(app.playback.status.playing, true);
    assert.equal(app.playback.playIcon, 'pause');
  });
}

test('the level of the app lowers every song, and moves with the finger before it is kept', async t => {
  const app = createHarness({ volume: .5 });
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(local, [local, { ...local, id: 'local-2' }]);
  await app.settle();
  assert.equal(app.decks[0].volume, .5);
  app.playback.previewVolume(.2);
  assert.equal(app.decks[0].volume, .2);
  app.setProps({ volume: .8 });
  await app.settle();
  assert.equal(app.decks[0].volume, .8);
  // Out of range, or not a number, never silences or breaks the sound.
  app.playback.previewVolume(7);
  assert.equal(app.decks[0].volume, 1);
  app.playback.previewVolume(undefined);
  assert.equal(app.decks[0].volume, 1);
});

/** An app whose songs of the network get a new link each time they are asked for, with a clock of its own. */
function createStalling(options = {}) {
  const time = { now: 1_000_000 };
  const events = [];
  let links = 0;
  const app = createHarness({ now: () => time.now, speed: 50, onEvent: event => events.push(event),
    resolve: async track => track.source ?? { uri: 'https://audio.example/' + ++links }, ...options });
  return Object.assign(Object.create(app, Object.getOwnPropertyDescriptors(app)), {
    time, events,
    /** The seconds go by, and the timers of the app have the time to see it. */
    async wait(seconds) {
      time.now += seconds * 1000;
      await new Promise(resolve => setTimeout(resolve, 45));
      await app.settle();
    },
    /** The player is at this second and stops there, waiting for data. */
    async stopAt(currentTime) {
      app.status({ currentTime });
      await app.settle();
      app.status(cuts.ios);
      await app.settle();
    },
    starts: () => events.filter(event => event.type === 'start').length,
    links: () => app.replacements.filter(Boolean).map(source => source.uri),
  });
}

test('a song that waits too long for its data is asked for again where it was, with a new link, and is heard once', async t => {
  const forgotten = [];
  const app = createStalling({ forgotten });
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(remote, [remote]);
  await app.settle();
  await app.stopAt(40);
  await app.wait(10);
  assert.equal(app.links().length, 1, 'ten seconds are a slow connection');
  await app.wait(6);
  assert.deepEqual(app.links(), ['https://audio.example/1', 'https://audio.example/2']);
  assert.deepEqual(forgotten, ['https://audio.example/1']);
  assert.equal(app.decks[0].player.currentTime, 40);
  assert.equal(app.playback.status.playing, true);
  assert.equal(app.playback.playbackNotice, '');
  assert.equal(app.starts(), 1);
});

test('a song that stops again in the same place says so instead of waiting for ever', async t => {
  const app = createStalling();
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(remote, [remote]);
  await app.settle();
  await app.stopAt(40);
  await app.wait(16);
  await app.stopAt(41);
  await app.wait(16);
  assert.equal(app.links().length, 2);
  assert.equal(app.playback.status.isBuffering, false);
  assert.equal(app.playback.playIcon, 'rotate-ccw');
  assert.match(app.playback.playbackNotice, /conexión/);
  // Further on it is another stop, with its own chance.
  app.playback.togglePlayback();
  await app.settle();
  assert.equal(app.playback.status.playing, true);
  await app.stopAt(90);
  await app.wait(16);
  assert.equal(app.playback.status.playing, true);
  assert.equal(app.decks[0].player.currentTime, 90);
});

test('a jump in the song gives its data the whole time again', async t => {
  const app = createStalling();
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(remote, [remote]);
  await app.settle();
  await app.stopAt(40);
  await app.wait(12);
  app.playback.seekTo(120);
  await app.settle();
  await app.wait(12);
  assert.equal(app.links().length, 1);
  await app.wait(4);
  assert.equal(app.links().length, 2);
  assert.equal(app.decks[0].player.currentTime, 120);
});

test('a song of the device that stops where its file cannot be read starts from the beginning', async t => {
  const app = createStalling();
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(local, [local]);
  await app.settle();
  await app.stopAt(40);
  await app.wait(16);
  assert.equal(app.decks[0].player.currentTime, 0);
  assert.equal(app.playback.status.playing, true);
  assert.equal(app.starts(), 1);
  // At the beginning there is nowhere else to go: the next stop is the last one.
  await app.stopAt(1);
  await app.wait(16);
  assert.equal(app.playback.playIcon, 'rotate-ccw');
});

test('a song the connection takes away waits for it, says so, and goes on where it was', async t => {
  const app = createStalling();
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(remote, [remote]);
  await app.settle();
  app.setProps({ online: false });
  await app.stopAt(40);
  await app.wait(60);
  assert.equal(app.links().length, 1, 'nothing is asked for without a connection');
  app.status({ error: 'connection lost' });
  await app.settle();
  assert.match(app.playback.playbackNotice, /Sin conexión/);
  await app.wait(60);
  app.setProps({ online: true });
  await app.settle();
  assert.equal(app.playback.status.playing, true);
  assert.equal(app.decks[0].player.currentTime, 40);
  assert.equal(app.playback.playbackNotice, '');
  assert.equal(app.starts(), 1);
});

test('a song still waiting when the connection is back gets a new link sooner', async t => {
  const app = createStalling();
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(remote, [remote]);
  await app.settle();
  app.setProps({ online: false });
  await app.stopAt(40);
  await app.wait(30);
  app.setProps({ online: true });
  await app.settle();
  await app.wait(6);
  assert.equal(app.links().length, 2);
  assert.equal(app.playback.status.playing, true);
});

test('nothing starts to sound by itself when the connection comes back much later, or after a failure of the song itself', async t => {
  const app = createStalling();
  t.after(app.cleanup);
  await app.settle();
  app.playback.play(remote, [remote]);
  await app.settle();
  app.setProps({ online: false });
  await app.stopAt(40);
  app.status({ error: 'connection lost' });
  await app.settle();
  await app.wait(6 * 60);
  app.setProps({ online: true });
  await app.settle();
  assert.equal(app.playback.status.playing, false);
  assert.equal(app.playback.playIcon, 'rotate-ccw');

  app.playback.togglePlayback();
  await app.settle();
  app.status({ error: 'bad file' });
  await app.settle();
  app.setProps({ online: false });
  await app.settle();
  app.setProps({ online: true });
  await app.settle();
  assert.equal(app.playback.status.playing, false);
});
