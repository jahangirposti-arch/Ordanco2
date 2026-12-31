import AsyncStorage from '@react-native-async-storage/async-storage';
import { isRunningInExpoGo } from 'expo';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { getRemoteTracks, getMusicProvider, localMusicProvider, PlaybackUnavailableError, recallTracks, resolvePlayback } from '../catalog/musicProvider.js';
import { canAdvanceQueue, canContinueQueue, initialPlaybackQueue, playbackQueueReducer } from './playbackQueue.js';
import { getMusicEntities, rememberMusicEntities } from '../library/deviceLibrary.js';
import { orReserve } from '../services/reserveAudio.js';
import { asHeard, findHeard, onSongsFound } from '../services/songVersions.js';
import { after, beat, every } from '../services/steadyTimer.js';
import { isMatchedSong, isYouTubeRecording, playsFromYouTube, youtubeVideoId } from '../services/youtubeData.js';
import { forgetAudioLink, prepareYouTubeAudio, resolveYouTubeAudio } from '../services/youtubePlayback.js';
import { clearAnimatedArtwork, showAnimatedArtwork } from './animatedArtwork.js';
import { packSession, readSongs, refreshMetadata, sessionKey, sessionSongsKey, songsToAsk, songsToKeep, unpackSession } from './savedSession.js';
import { sampleVideoListening } from './videoListening.js';
import { getRecording } from '../services/musicBrainzService.js';

const saveInterval = 8000;
const listenInterval = 8;
const loadDeadline = 20000;
const alternateSourceDelay = 6000;
// The songs nobody on the device knew are asked for with the app already open: nothing waits for them.
const metadataDeadline = 15000;
const metadataRetry = 15000;
const nativeError = 'No se pudo reproducir. Inténtalo de nuevo.';
const connectionError = 'No se pudo conectar para cargar la canción. Comprueba tu conexión e inténtalo de nuevo.';
const emptyPhase = { revision: 0, name: 'idle', message: '', seconds: 0, format: null };
const webPlayPermission = /user (agent|didn't interact)|user gesture|not allowed|notallowederror/i;
const customMediaControls = Platform.OS !== 'android' || !isRunningInExpoGo();
const sleepFade = 8000;
const sleepFadeStep = 250;
// Volume ramps (normalisation, crossfade) move in 50 ms steps; with the screen off, with each report of the players.
const rampStep = 50;
// The next song is resolved and loaded, paused, into the second player this long before the current one ends
// (or before its crossfade starts), so it starts at once and the crossfade overlaps two loaded songs.
const standbyLead = 30;
// Seconds of the current song after which the links of the next songs are resolved, one after the other.
const warmAfter = 3;
const warmAhead = 2;
// A link resolved longer ago than this is resolved again.
const warmLifetime = 9 * 60_000;
// The native players report every 500 ms. The app re-renders for a report only when something it shows or acts on
// changes (see `statusWorthRendering`), and at least this often while time simply runs; the playback clock carries
// every report to the few views that show the time.
const statusRenderInterval = 2000;
// A move this much larger or smaller than the time elapsed is a seek or a jump, not playback running.
const timeJump = 1.5;
// While a crossfade is due, every report is rendered in its last seconds so the fade starts on time.
const crossfadeMargin = 2;
// While a player waits for data it is asked how it is this often.
const askInterval = 1000;
// A song that has been waiting this long is asked for again, once: its link can die with the connection it came from, and a player
// can wait for ever. If it stops in the same place again, that is said. Back from having no connection, sooner.
const stallDeadline = 15_000;
const stallAfterReturn = 5000;
const samePlace = 5;
// A song the connection took away goes on by itself when it is back, if that is soon enough for somebody to be still waiting for it.
const waitForConnection = 5 * 60_000;
const lostError = 'Sin conexión. La canción seguirá cuando vuelva.';
// On an iPhone the app that is paused keeps its place, as the one that plays: its song waits in the island and on the lock
// screen to be played again, and what sounded before it does not start by itself.
const deckOptions = { updateInterval: 500, downloadFirst: false, keepAudioSessionActive: Platform.OS === 'ios' };
const statusFields = ['playing', 'isLoaded', 'isBuffering', 'didJustFinish', 'playbackState', 'timeControlStatus', 'error', 'duration', 'playbackRate'];

/** The speeds the player offers. The native players go no faster than 2×, and both keep the pitch of the music. */
export const playbackRates = [.5, .75, 1, 1.25, 1.5, 1.75, 2];

/**
 * Whether a report from a native player should re-render the app, after `elapsedMs` since the one last rendered:
 * a change of state (playing, loaded, buffering, finished, error, duration), a jump in time, the regular interval,
 * or the last `fineWithin` seconds of the song.
 */
export function statusWorthRendering(shown, next, elapsedMs, fineWithin = 0) {
  if (!shown || shown === next) return shown !== next;
  if (statusFields.some(key => !Object.is(shown[key], next[key]))) return true;
  if (elapsedMs >= statusRenderInterval) return true;
  const moved = validSeconds(next.currentTime) - validSeconds(shown.currentTime);
  const speed = next.playbackRate > 0 ? next.playbackRate : 1;
  if (Math.abs(moved - elapsedMs / 1000 * speed) > timeJump) return true;
  const duration = validSeconds(next.duration);
  return fineWithin > 0 && duration > 0 && duration - validSeconds(next.currentTime) <= fineWithin;
}

/**
 * The latest report of the deck playing the current song, for the views that show the time (see
 * `usePlaybackTime`). It changes every 500 ms without re-rendering the rest of the app.
 */
function createPlaybackClock(decks) {
  const latest = [null, null];
  const listeners = new Set();
  const notify = () => listeners.forEach(listener => listener());
  return {
    publish(index, status) {
      latest[index] = status;
      if (index === decks.index) notify();
    },
    // The current song moved to the other deck.
    refresh: notify,
    get: () => latest[decks.index],
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * A deck's status, re-rendered only for the reports `statusWorthRendering` lets through; every report reaches the clock.
 * With it comes a function that asks the player how it is now, for when it may have stopped reporting.
 */
function useDeckStatus(target, index, clock, fineWithin) {
  const [status, setStatus] = useState(() => target.currentStatus);
  const shown = useRef(null);
  const receive = useCallback(next => {
    // With the screen off this is all that runs: what was left for later has its turn.
    beat();
    clock.publish(index, next);
    const now = Date.now();
    if (!statusWorthRendering(shown.current.status, next, now - shown.current.at, fineWithin())) return;
    shown.current = { status: next, at: now };
    setStatus(next);
  }, [index, clock, fineWithin]);
  useEffect(() => {
    shown.current ??= { status: target.currentStatus, at: Date.now() };
    clock.publish(index, target.currentStatus);
    const subscription = target.addListener?.('playbackStatusUpdate', receive);
    return () => subscription?.remove();
  }, [target, index, clock, receive]);
  const ask = useCallback(() => {
    try { receive(target.currentStatus); } catch { /* released */ }
  }, [receive, target]);
  return /** @type {const} */ ([status, ask]);
}

/** Whether a player is waiting for data to go on. One that is paused with nothing loaded ahead says it is buffering, too. */
function isWaiting(status) {
  return Boolean(status.isBuffering) && status.timeControlStatus !== 'paused';
}

/** Whether a player sounds, or will as soon as its data arrive: what the listener sees as playing, and can pause. */
function isUnderWay(target) {
  return target.playing || isWaiting(target.currentStatus ?? {});
}

/** A volume between silence and full. */
function volumeLevel(value) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 1;
}

/**
 * The volume that brings a song mastered `loudnessDb` above YouTube's reference down to it, as Spotify's
 * "Normalize volume" does. Quieter songs stay at full volume: raising them would clip.
 */
export function normalizedGain(loudnessDb, enabled = true) {
  return enabled && Number.isFinite(loudnessDb) && loudnessDb > 0 ? Math.max(.1, 10 ** (-loudnessDb / 20)) : 1;
}

/**
 * The hook plays through two native players ("decks") that swap roles: one plays the current song while the
 * other holds the next one, loaded in advance, or lets the previous one fade out during a crossfade.
 * `player` always acts on the deck playing the current song, `index` names it and `at` reaches either deck.
 *
 * Every volume goes through here: a deck's own (`setGain`: the song's gain, or where its fade is) under the level the
 * listener chose for the app (`setLevel`) and what the sleep timer leaves of it (`setDim`), so moving the level or falling
 * asleep in the middle of a crossfade keeps the crossfade.
 */
function createDecks(players) {
  let list = players;
  let index = 0;
  let level = 1;
  let dim = 1;
  const gains = [1, 1];
  const current = () => list[index];
  const write = position => {
    try { list[position].volume = gains[position] * level * dim; } catch { /* released */ }
  };
  const writeBoth = () => { write(0); write(1); };
  return {
    get index() { return index; },
    setGain(position, value) {
      gains[position] = volumeLevel(value);
      write(position);
    },
    setLevel(next) {
      if (next === level) return;
      level = next;
      writeBoth();
    },
    setDim(next) {
      if (next === dim) return;
      dim = next;
      writeBoth();
    },
    select(next) { index = next; },
    at: position => list[position],
    use(next) { list = next; },
    player: {
      get currentStatus() { return current().currentStatus; },
      get currentTime() { return current().currentTime; },
      get duration() { return current().duration; },
      get isLoaded() { return current().isLoaded; },
      get playing() { return current().playing; },
      play: () => current().play(),
      pause: () => current().pause(),
      replace: source => current().replace(source),
      seekTo: seconds => current().seekTo(seconds),
      setActiveForLockScreen: (...args) => current().setActiveForLockScreen(...args),
      clearLockScreenControls: () => current().clearLockScreenControls(),
      updateLockScreenMetadata: metadata => current().updateLockScreenMetadata(metadata),
    },
  };
}

/** What the native player loads, apart from the details the app reads: format, fallback link, loudness and, when it is not from the main catalogue, where it is from. */
function splitSource(source) {
  if (!source || typeof source !== 'object') return { nativeSource: source };
  const { format, lossless, fallbackUri, fallbackFormat, client, loudnessDb, loudness, cached, unchecked, reserve, ...rest } = source;
  const described = [format, lossless, fallbackUri, fallbackFormat, client, loudnessDb, loudness, cached, unchecked, reserve].some(value => value !== undefined);
  return { nativeSource: described ? rest : source, format, lossless, fallbackUri, fallbackFormat, client, reserve,
    loudnessDb: Number.isFinite(loudnessDb) ? loudnessDb : undefined, loudness, untried: cached === true || unchecked === true };
}

/** Whether the audio of a song is on the device, and needs no connection. */
const isOnDevice = track => !isMatchedSong(track) && getMusicProvider(track) === localMusicProvider;

/** The audio of a track, as `splitSource` describes it, with the track it was resolved for. */
export async function resolveSource(track, signal, { localTracks, audioQuality }) {
  const matched = isMatchedSong(track);
  const isLocal = isOnDevice(track);
  // Native asset handles can change after an app update. Resolve local history by its stable ID.
  const playbackTrack = isLocal ? localTracks.find(entry => entry.id === track.id) : asHeard(track);
  if (!playbackTrack) throw new PlaybackUnavailableError('missing_source');
  const ask = () => (matched ? resolveYouTubeAudio(playbackTrack, signal, { light: audioQuality === 'light' })
    : resolvePlayback(playbackTrack, signal, { quality: audioQuality }));
  const source = await (playsFromYouTube(playbackTrack) ? orReserve(playbackTrack, signal, ask, { localTracks }) : ask());
  if (source == null) throw new Error(nativeError);
  return { ...splitSource(source), isLocal, playbackTrack };
}

/** Whether a song that starts now goes on from where it was left, which no player has ready. */
function startsLater(track, { resumeAt }) {
  return validSeconds(resumeAt?.(track)) > 0;
}

/** The recording that follows when the current one ends by itself, or null when playback stops or repeats it. */
function upcomingTrack(state) {
  const next = playbackQueueReducer(state, { type: 'next', automatic: true, revision: state.revision });
  return next !== state && next.current && next.current.id !== state.current?.id ? next.current : null;
}

/** The next recordings, in order, up to `count`. */
function upcomingTracks(state, count) {
  const tracks = [];
  for (let at = state; tracks.length < count;) {
    const track = upcomingTrack(at);
    if (!track) break;
    tracks.push(track);
    at = playbackQueueReducer(at, { type: 'next', automatic: true, revision: at.revision });
  }
  return tracks;
}
// YouTube recordings play as audio through Expo Audio. These phases mean the visible player took over.
const videoPhases = ['video', 'video-paused'];

function validSeconds(value) {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

const readSession = () => Promise.all([AsyncStorage.getItem(sessionKey), AsyncStorage.getItem(sessionSongsKey).catch(() => null)]);
/** The session as it was when the app opened, read while the app gets ready, for the first player that asks for it. @type {ReturnType<typeof readSession> | null} */
let early = readSession();
early.catch(() => {});

function takeSession() {
  const read = early ?? readSession();
  early = null;
  return read;
}

async function fetchRestoredMetadata(ids, controller) {
  const timeout = setTimeout(() => controller.abort(), metadataDeadline);
  try {
    return await getRemoteTracks(ids, controller.signal, { all: true });
  } finally {
    clearTimeout(timeout);
  }
}

function metadataFor(track, coverAddress) {
  let artworkUrl = track.artworkUrl;
  try {
    artworkUrl = coverAddress(track);
  } catch {
    // The song plays all the same: the lock screen goes without that cover.
  }
  return {
    title: track.title,
    artist: track.artist,
    albumTitle: track.albumTitle ?? track.album ?? undefined,
    artworkUrl,
  };
}

const trackArtwork = track => track.artworkUrl;
const never = () => false;

function tellListener(onEvent, type, observation, seconds = 0) {
  onEvent?.({
    type,
    track: observation.track,
    at: Date.now(),
    position: observation.position,
    seconds,
    id: `${observation.id}:${type}:${observation.eventIndex++}`,
  });
}

function flushListening(onEvent, observation) {
  if (!observation || observation.unreported <= 0) return;
  const seconds = observation.unreported;
  observation.unreported = 0;
  tellListener(onEvent, 'progress', observation, seconds);
}

export function usePlayback({
  localTracks = [],
  // Songs of the library and the history, whose details a restored session can use when the catalog does not answer.
  knownTracks = [],
  libraryReady,
  onEvent,
  openVideo,
  autoplay = false,
  audioQuality = 'best',
  recommendNext,
  restoreSession = true,
  normalizeVolume = true,
  crossfade = 0,
  volume = 1,
  // The second where a long song was left, or 0; and told when one goes on from there.
  resumeAt,
  onResume,
  // Whether nothing of what sounds now is to be written down.
  isPrivate = never,
  // Where the lock screen finds the cover of a song.
  coverAddress = trackArtwork,
  // Told when a song sounds from the reserve, and from where.
  onReserve,
  // Whether there is a connection.
  online = true,
}) {
  // The audio engine runs exactly as it is written: the React Compiler leaves it alone.
  'use no memo';
  const deckA = useAudioPlayer(null, deckOptions);
  const deckB = useAudioPlayer(null, deckOptions);
  const [decks] = useState(() => createDecks([deckA, deckB]));
  const [clock] = useState(() => createPlaybackClock(decks));
  const options = useRef(null);
  // The playback speed, kept while the app is open, and the one each player was last asked for.
  const [rate, setRateState] = useState(1);
  const rateRef = useRef(1);
  const deckRates = useRef([1, 1]);
  const fineWithin = useCallback(() => {
    const seconds = options.current?.crossfade;
    return seconds > 0 ? (seconds + crossfadeMargin) * Math.max(1, rateRef.current) : 0;
  }, []);
  const [statusA, askA] = useDeckStatus(deckA, 0, clock, fineWithin);
  const [statusB, askB] = useDeckStatus(deckB, 1, clock, fineWithin);
  const player = decks.player;
  // Which deck plays the current song, for rendering its status; callbacks read `decks.index`.
  const [deck, setDeck] = useState(0);
  // The next song, loaded paused into the other deck: { deck, trackId, controller, promise, resolved, loaded, playing }. It
  // stays here until its deck is the one of the current song, so whatever stops the music in between stops it as well.
  const standbyRef = useRef(null);
  // The other deck while the previous song fades out on it: { deck }.
  const fadeOutRef = useRef(null);
  // A song that could not be loaded in advance is not tried again while the same song plays: "<revision>:<id>".
  const standbyMiss = useRef(null);
  // What stops the volume ramp of each deck, while it has one.
  const ramps = useRef([null, null]);
  const nativeStatus = deck ? statusB : statusA;
  const [session, setSession] = useState(initialPlaybackQueue);
  const [phase, setPhase] = useState(emptyPhase);
  const [ready, setReady] = useState(false);
  const [finishedRevision, setFinishedRevision] = useState(null);
  const [sleep, setSleep] = useState(null);
  const [videoStatus, setVideoStatus] = useState(null);
  const [videoReason, setVideoReason] = useState(null);
  const sleepRef = useRef(null);
  const pauseRef = useRef(() => {});
  const waitingForCatalog = finishedRevision === session.revision && (
    session.upNext[0]?.metadataPending
    // YouTube's songs are played by their id, whatever they are called: the music never stops for one that was already heard.
    || ((session.upNext.length > 0 || autoplay) && session.heard.some(track => track.metadataPending && track.providerId !== 'youtube'))
  );
  const playbackRevision = session.revision;
  // A player reports as its time runs, so one that waits and is stopped meanwhile (from the Lock Screen, by a call) says
  // nothing when the data arrives: its last report would go on saying that it is loading.
  const waiting = phase.name === 'ready' && phase.revision === session.revision && Boolean(nativeStatus.isBuffering);
  const ask = deck ? askB : askA;
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setInterval(ask, askInterval);
    return () => clearInterval(timer);
  }, [ask, waiting]);
  // Waiting to sound, and not only paused with nothing loaded ahead.
  const stalled = waiting && isWaiting(nativeStatus);
  const nativeStatusRef = useRef(nativeStatus);
  const queue = useRef(initialPlaybackQueue);
  const phaseRef = useRef(emptyPhase);
  const audioMode = useRef(null);
  const request = useRef(null);
  const observation = useRef(null);
  const resume = useRef(null);
  const recommendation = useRef(null);
  const readyRef = useRef(false);
  const mounted = useRef(false);
  const lastEnqueued = useRef(undefined);
  const storedVideoQueue = useRef(null);
  // The songs whose details are kept with the session, those to look at again once there is a connection, and when the
  // catalogues were last asked about them.
  const keptSongs = useRef(new Set());
  const toCheck = useRef(new Set());
  const metadataAskedAt = useRef(0);
  // What calls off the next save, while there is one.
  const saveTimeout = useRef(null);
  const writes = useRef(Promise.resolve());
  // Where the last song that was asked for again had stopped, the one that waits for the connection, and when this one came back
  // (null while there is none).
  const stall = useRef(null);
  const cutOff = useRef(null);
  const returnedAt = useRef(/** @type {number | null} */ (0));
  // The songs that sounded in a private session, for as long as the app is open.
  const unseen = useRef(new Set());
  const prepareAudioMode = useCallback(() => {
    audioMode.current ??= setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch(error => {
      audioMode.current = null;
      throw error;
    });
    return audioMode.current;
  }, []);
  useEffect(() => {
    nativeStatusRef.current = nativeStatus;
  }, [nativeStatus]);

  useEffect(() => {
    decks.use([deckA, deckB]);
  }, [decks, deckA, deckB]);

  // The app's own level. While a finger is on its slider `previewVolume` moves it, and `volume` follows when it lets go.
  const previewVolume = useCallback(next => decks.setLevel(volumeLevel(next)), [decks]);
  useEffect(() => previewVolume(volume), [previewVolume, volume]);

  useEffect(() => {
    options.current = { localTracks, knownTracks, onEvent, openVideo, autoplay, audioQuality, recommendNext, normalizeVolume, crossfade, resumeAt, onResume, isPrivate, coverAddress, onReserve, online };
  }, [localTracks, knownTracks, onEvent, openVideo, autoplay, audioQuality, recommendNext, normalizeVolume, crossfade, resumeAt, onResume, isPrivate, coverAddress, onReserve, online]);

  const stopRamp = useCallback(index => {
    ramps.current[index]?.();
    ramps.current[index] = null;
  }, []);

  /** Move one deck's volume from `from` to `to` over `ms`, replacing any ramp already running on it. */
  const ramp = useCallback((index, from, to, ms, done) => {
    stopRamp(index);
    const start = Date.now();
    const set = value => decks.setGain(index, value);
    set(from);
    ramps.current[index] = every(rampStep, () => {
      const progress = ms > 0 ? Math.min(1, (Date.now() - start) / ms) : 1;
      set(from + (to - from) * progress);
      if (progress >= 1) {
        stopRamp(index);
        done?.();
      }
    });
  }, [decks, stopRamp]);

  /**
   * Give one deck the chosen speed; a live broadcast always plays at its own. A deck that never left normal speed is
   * not touched. It is asked for again with every song, because iOS keeps the pitch correction with the song.
   */
  const applyRate = useCallback((index, live = false) => {
    const wanted = live ? 1 : rateRef.current;
    if (wanted === 1 && deckRates.current[index] === 1) return;
    try {
      decks.at(index).setPlaybackRate?.(wanted, 'high');
      deckRates.current[index] = wanted;
    } catch { /* released */ }
  }, [decks]);

  const releaseDeck = useCallback(index => {
    stopRamp(index);
    try { decks.at(index).pause(); decks.at(index).replace(null); } catch { /* released */ }
  }, [decks, stopRamp]);

  /** Stop the previous song if it is still fading out after a crossfade. */
  const stopFadeOut = useCallback(() => {
    const fading = fadeOutRef.current;
    if (!fading) return;
    fadeOutRef.current = null;
    releaseDeck(fading.deck);
  }, [releaseDeck]);

  /** Forget the song loaded in advance and empty its deck. */
  const clearStandby = useCallback(() => {
    const standby = standbyRef.current;
    if (!standby) return;
    standbyRef.current = null;
    standby.controller.abort();
    releaseDeck(standby.deck);
  }, [releaseDeck]);

  /** Silence the next song of a crossfade that is stopped before its deck is the one of the current song. */
  const stopFadeIn = useCallback(() => {
    if (standbyRef.current?.playing) clearStandby();
  }, [clearStandby]);

  /** Resolve the next song and load it, paused and silent, into the deck the current song does not use. */
  const loadStandby = useCallback(track => {
    clearStandby();
    const index = 1 - decks.index;
    const miss = queue.current.revision + ':' + track.id;
    const controller = new AbortController();
    const standby = { deck: index, trackId: track.id, controller, resolved: null, loaded: false, playing: false };
    standby.promise = resolveSource(track, controller.signal, options.current);
    standby.promise.catch(() => {});
    standbyRef.current = standby;
    standby.promise.then(resolved => {
      if (standbyRef.current !== standby || controller.signal.aborted) return;
      standby.resolved = resolved;
      resolved.loudness?.then(value => {
        if (Number.isFinite(value)) resolved.loudnessDb = value;
      }).catch(() => {});
      const target = decks.at(index);
      decks.setGain(index, 0);
      target.replace(resolved.nativeSource);
      decks.setGain(index, 0);
      applyRate(index);
      standby.loaded = true;
    }).catch(() => {
      // The song is resolved again when it starts, and reports its error then.
      if (standbyRef.current !== standby) return;
      standbyMiss.current = miss;
      clearStandby();
    });
  }, [applyRate, clearStandby, decks]);

  // "Normalizar volumen" switched while a song plays applies to it at once.
  useEffect(() => {
    const active = observation.current;
    if (!active || active.video || ramps.current[decks.index]) return;
    active.gain = normalizedGain(active.loudnessDb, normalizeVolume);
    decks.setGain(decks.index, active.gain);
  }, [normalizeVolume, decks]);

  const updatePhase = useCallback((revision, name, seconds = 0, message = '', format = null) => {
    const next = { revision, name, message, seconds, format };
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const saveSession = useCallback(() => {
    saveTimeout.current?.();
    saveTimeout.current = null;
    if (!readyRef.current) return;
    const current = queue.current;
    const active = observation.current;
    const isObserved = active?.revision === current.revision;
    // Read the last measured position, even if the player was unloaded by an error.
    const seconds = isObserved ? active.position : phaseRef.current.seconds;
    const duration = (isObserved && active.duration) || validSeconds(current.current?.duration);
    const ended = isObserved && active.ended;
    const payload = packSession(current, seconds, duration, ended, unseen.current);
    // In a private session what was kept stays as it was before it. An empty player leaves nothing to tell.
    if (payload !== null && options.current.isPrivate()) return;
    const songs = payload === null ? null : songsToKeep(current, unseen.current, options.current.knownTracks, keptSongs.current);
    if (lastEnqueued.current === payload && !songs) return;
    lastEnqueued.current = payload;
    if (songs || payload === null) keptSongs.current = new Set(songs?.map(track => track.id));
    writes.current = writes.current.then(async () => {
      try {
        if (payload === null) {
          await AsyncStorage.removeItem(sessionKey);
          await AsyncStorage.removeItem(sessionSongsKey);
        } else {
          if (storedVideoQueue.current !== current) {
            const videos = [...current.order, ...current.upNext, ...current.history, ...current.heard, current.current].filter(isYouTubeRecording);
            if (videos.length) await rememberMusicEntities([...new Map(videos.map(entry => [entry.id, entry])).values()]);
            storedVideoQueue.current = current;
          }
          // What the songs are goes first, so that the session never comes back with one the device does not know. Without room
          // for them the session is kept all the same.
          if (songs) await AsyncStorage.setItem(sessionSongsKey, JSON.stringify(songs)).catch(() => {});
          await AsyncStorage.setItem(sessionKey, payload);
        }
      } catch {
        if (lastEnqueued.current === payload) lastEnqueued.current = undefined;
      }
    });
  }, []);

  const scheduleSave = useCallback((delay = saveInterval) => {
    if (!readyRef.current) return;
    if (saveTimeout.current !== null && delay === saveInterval) return;
    saveTimeout.current?.();
    saveTimeout.current = after(delay, saveSession);
  }, [saveSession]);

  const cancelRecommendation = useCallback(() => {
    recommendation.current?.abort();
    recommendation.current = null;
  }, []);

  const dispatchQueue = useCallback(action => {
    const previous = queue.current;
    if (action.type === 'refresh-metadata' || action.type === 'describe') {
      const refreshed = action.type === 'describe' ? playbackQueueReducer(previous, action) : refreshMetadata(previous, action.tracks, action.ids);
      if (refreshed === previous) return;
      queue.current = refreshed;
      const active = observation.current;
      if (active && active.track.id === refreshed.current?.id) {
        active.track = refreshed.current;
        if (!active.video) player.updateLockScreenMetadata(metadataFor(active.track, options.current.coverAddress));
      }
      setSession(refreshed);
      scheduleSave(200);
      return;
    }
    const next = playbackQueueReducer(previous, action);
    if (next === previous) return;
    if (action.type !== 'restore') cancelRecommendation();

    if (next.revision !== previous.revision || observation.current?.advanceHandled) setFinishedRevision(null);
    if (next.revision !== previous.revision) {
      setVideoStatus(null);
      const active = observation.current;
      active?.enrichment?.abort();
      if (active && action.type !== 'clear-session') {
        flushListening(options.current.onEvent, active);
        if (active.started && !active.ended && previous.current?.id !== next.current?.id) {
          tellListener(options.current.onEvent, 'skipped', active);
        }
      }
      observation.current = null;
      request.current?.abort();
      request.current = null;
      // A crossfade leaves the previous song playing on its deck, fading out, while the next one rises on the other.
      if (!action.crossfade) {
        stopFadeOut();
        stopFadeIn();
        releaseDeck(decks.index);
      }
      if (action.type === 'clear-session') clearStandby();
      // The previous song's moving cover leaves with it; the new one arrives once its audio is ready.
      clearAnimatedArtwork();
      if (next.current) player.updateLockScreenMetadata(metadataFor(next.current, options.current.coverAddress));
      else player.clearLockScreenControls();
      if (next.current && action.type !== 'restore') unseen.current[options.current.isPrivate() ? 'add' : 'delete'](next.current.id);
      if (action.type === 'restore' && next.current) {
        updatePhase(next.revision, 'restored', action.seconds);
      } else {
        // A long song started again picks up where it was left (resumeAt), unless a moment was asked for.
        const changed = next.current && next.current.id !== previous.current?.id && action.type !== 'clear-session';
        const left = changed && !next.current.live && !validSeconds(action.seconds) ? validSeconds(options.current.resumeAt?.(next.current)) : 0;
        if (left) options.current.onResume?.(left);
        const seconds = validSeconds(action.seconds) || left;
        resume.current = { revision: next.revision, seconds, goesOn: action.goesOn === true };
        updatePhase(next.revision, next.current ? 'resolving' : 'idle', seconds);
      }
    }

    queue.current = next;
    setSession(next);
    if (action.type !== 'restore') scheduleSave(200);
  }, [cancelRecommendation, player, scheduleSave, updatePhase, stopFadeOut, stopFadeIn, releaseDeck, clearStandby, decks]);

  useEffect(() => {
    mounted.current = true;
    const handles = ramps.current;
    return () => {
      mounted.current = false;
      observation.current?.enrichment?.abort();
      request.current?.abort();
      standbyRef.current?.controller.abort();
      handles.forEach(stop => stop?.());
      cancelRecommendation();
      flushListening(options.current.onEvent, observation.current);
      saveSession();
    };
  }, [cancelRecommendation, saveSession]);

  useEffect(() => {
    if (!libraryReady || readyRef.current) return undefined;
    let active = true;
    // Only what is on the device: the song you left is there as soon as the app is, with the network slow or gone.
    takeSession().then(async ([raw, kept]) => {
      if (!active) return;
      lastEnqueued.current = raw;
      const songs = readSongs(kept);
      keptSongs.current = new Set(songs.map(track => track.id));
      // With "Reanudar al abrir" off, the app starts with an empty player.
      if (!raw || !restoreSession) return;
      const { localTracks, knownTracks } = options.current;
      const restored = await unpackSession(raw, { songs, localTracks, knownTracks, findRecordings: getMusicEntities, recall: recallTracks });
      if (!active || !restored) return;
      toCheck.current = new Set(restored.toCheck);
      dispatchQueue({ type: 'restore', session: restored.session, seconds: restored.seconds });
    }).catch(() => {
      // A storage error or an invalid saved session still allows new playback.
    }).finally(() => {
      if (!active) return;
      readyRef.current = true;
      setReady(true);
      saveSession();
    });
    return () => { active = false; };
  }, [dispatchQueue, libraryReady, saveSession, restoreSession]);

  useEffect(() => {
    if (!autoplay) cancelRecommendation();
  }, [autoplay, cancelRecommendation]);

  useEffect(() => {
    const ids = songsToAsk(session, toCheck.current);
    if (!ids.length) return undefined;
    let disposed = false;
    let controller = null;
    let timer = null;
    function retry() {
      if (disposed || controller || (!waitingForCatalog && AppState.currentState && AppState.currentState !== 'active')) return;
      clearTimeout(timer);
      controller = new AbortController();
      metadataAskedAt.current = Date.now();
      fetchRestoredMetadata(ids, controller).then(tracks => {
        controller = null;
        if (disposed) return;
        toCheck.current = new Set();
        dispatchQueue({ type: 'refresh-metadata', tracks, ids: new Set(ids) });
      }).catch(() => {
        controller = null;
        if (!disposed) timer = setTimeout(retry, metadataRetry);
      });
    }
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') retry();
    });
    // At once when the app opens; what could not be answered, a while later.
    const wait = metadataAskedAt.current + metadataRetry - Date.now();
    if (wait > 0) timer = setTimeout(retry, wait);
    else retry();
    return () => {
      disposed = true;
      if (controller) {
        // The queue changed before the answer came: it is asked for again with the new one.
        controller.abort();
        metadataAskedAt.current = 0;
      }
      clearTimeout(timer);
      subscription.remove();
    };
  }, [dispatchQueue, session, waitingForCatalog]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') return;
      flushListening(options.current.onEvent, observation.current);
      saveSession();
    });
    return () => subscription.remove();
  }, [saveSession]);

  // A MusicBrainz search result has no genres. Fetch them once listening starts, for the listening profile.
  const enrichRecording = useCallback(active => {
    if (!isYouTubeRecording(active.track) || active.track.genres?.length || active.track.genre) return;
    const controller = new AbortController();
    active.enrichment = controller;
    getRecording(active.track.mbid ?? active.track.id.split(':').pop(), controller.signal).then(detail => {
      if (!mounted.current || controller.signal.aborted || observation.current !== active || !detail?.title) return;
      const enriched = { ...active.track, ...Object.fromEntries(Object.entries(detail).filter(([, value]) => value != null)) };
      active.track = enriched;
      const updated = { ...queue.current, current: enriched };
      queue.current = updated;
      setSession(updated);
      if (!options.current.isPrivate()) rememberMusicEntities([enriched]).catch(() => {});
    }).catch(() => {});
  }, []);

  // When YouTube withholds the audio or its stream will not load, its visible player takes over.
  const fallBackToVideo = useCallback((revision, seconds, reason) => {
    request.current?.abort();
    player.pause();
    player.replace(null);
    player.clearLockScreenControls();
    observation.current = null;
    // Nothing went wrong, and nothing is said, when YouTube's player is what the listener wants.
    setVideoReason({ revision, text: reason ?? 'No llegó el audio de la canción.' });
    updatePhase(revision, 'video', validSeconds(seconds));
    if (AppState.currentState === 'active') options.current.openVideo?.();
  }, [player, updatePhase]);

  /** The song cannot go on: its player is emptied, and why is said. One of the network without a connection is not over: it goes on when there is one. */
  const giveUp = useCallback((revision, seconds, message, goesOn = false) => {
    request.current?.abort();
    player.pause();
    player.replace(null);
    player.clearLockScreenControls();
    const lost = options.current.online === false && !isOnDevice(queue.current.current);
    cutOff.current = lost ? { revision, at: Date.now(), goesOn } : null;
    updatePhase(revision, 'failed', seconds, lost ? lostError : message);
  }, [player, updatePhase]);

  /** The same, for a song that was already in the player. */
  const breakOff = useCallback((active, message) => {
    active.clearDeadline?.();
    flushListening(options.current.onEvent, active);
    giveUp(active.revision, active.position, message, active.started || active.goesOn);
    saveSession();
  }, [giveUp, saveSession]);

  /** The song that waits for data that does not come is asked for again where it was, with a new link; one of the device, from its start. */
  const unstall = useCallback(() => {
    const active = observation.current;
    if (!active || active.video || active.revision !== queue.current.revision || phaseRef.current.name !== 'ready' || !isWaiting(player.currentStatus ?? {})) return;
    const { position: seconds, track } = active;
    const again = stall.current?.id === track.id && Math.abs(stall.current.seconds - seconds) < samePlace;
    if (again) {
      stall.current = null;
      breakOff(active, active.isLocal ? nativeError : connectionError);
      return;
    }
    const from = active.isLocal || track.live ? 0 : seconds;
    stall.current = { id: track.id, seconds: from };
    if (active.uri) forgetAudioLink(active.uri);
    dispatchQueue({ type: 'restart', seconds: from, goesOn: active.started || active.goesOn });
  }, [breakOff, dispatchQueue, player]);

  useEffect(() => {
    if (!online) {
      returnedAt.current = null;
      return;
    }
    returnedAt.current ??= Date.now();
    const cut = cutOff.current;
    cutOff.current = null;
    if (cut && cut.revision === queue.current.revision && phaseRef.current.name === 'failed' && Date.now() - cut.at < waitForConnection) {
      dispatchQueue({ type: 'restart', seconds: phaseRef.current.seconds, goesOn: cut.goesOn });
    }
  }, [dispatchQueue, online]);

  useEffect(() => {
    if (!stalled || !online) return undefined;
    const since = Date.now();
    const patience = since - (returnedAt.current ?? 0) < stallDeadline ? stallAfterReturn : stallDeadline;
    // A jump in the song starts the wait again.
    return every(askInterval, () => {
      if (Date.now() - Math.max(since, observation.current?.soughtAt ?? 0) >= patience) unstall();
    });
  }, [online, playbackRevision, stalled, unstall]);

  useEffect(() => {
    const { current: track, revision } = queue.current;
    if (!track || playbackRevision !== revision || phaseRef.current.name !== 'resolving') return undefined;

    const controller = new AbortController();
    request.current = controller;
    // A live broadcast always joins at the current moment.
    const seconds = !track.live && resume.current?.revision === revision ? resume.current.seconds : 0;
    const isCurrent = () => mounted.current && request.current === controller && queue.current.revision === revision;
    let stopAlternate = () => {};
    let adopted = null;
    const stopDeadline = after(loadDeadline, () => {
      if (!isCurrent() || !['resolving', 'preparing'].includes(phaseRef.current.name)) return;
      stopAlternate();
      if (playsFromYouTube(track) && phaseRef.current.name === 'preparing' && !observation.current?.started) {
        fallBackToVideo(revision, seconds, 'El audio no empezó a cargar en ' + loadDeadline / 1000 + ' s.');
        return;
      }
      giveUp(revision, seconds, 'La canción tardó demasiado en cargar. Inténtalo de nuevo.', resume.current?.goesOn);
    });

    async function prepare() {
      try {
        // The song loaded in advance into the other deck (or still resolving there) is used as it is.
        const standby = standbyRef.current?.trackId === track.id && seconds === 0 ? standbyRef.current : null;
        adopted = standby;
        const [resolved] = await Promise.all([
          standby ? standby.promise : resolveSource(track, controller.signal, options.current),
          prepareAudioMode(),
        ]);
        if (!isCurrent() || controller.signal.aborted) return;
        if (standby) {
          standbyRef.current = null;
          decks.select(standby.deck);
          setDeck(standby.deck);
          clock.refresh();
        }
        const { nativeSource, format, lossless, fallbackUri, fallbackFormat, client: sourceClient, loudnessDb, loudness, untried, isLocal, playbackTrack, reserve } = resolved;
        // What sounds may be the song of its record, and not the video it came by: that is what is shown, here and in the controls of the system.
        const heard = asHeard(queue.current.current);
        if (heard !== queue.current.current) dispatchQueue({ type: 'describe', songs: [heard] });
        const selectedTrack = isLocal ? playbackTrack : queue.current.current;
        // Half a minute of a song has nothing at the second the whole one was left.
        const from = reserve?.excerpt ? 0 : seconds;
        const active = {
          revision, track: selectedTrack, position: from, duration: validSeconds(selectedTrack.duration), sampleAt: 0, samplePosition: from,
          unreported: 0, started: false, ended: false, playing: false,
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, eventIndex: 0,
          priorStatus: standby ? null : nativeStatusRef.current,
          format: format ? { label: format, lossless: lossless === true, ...(reserve?.excerpt ? { excerpt: true } : {}) } : null, client: sourceClient,
          clearDeadline: () => { stopDeadline(); stopAlternate(); },
          loudnessDb,
          gain: normalizedGain(loudnessDb, options.current.normalizeVolume !== false),
          tryFallback: undefined,
          isLocal, uri: nativeSource?.uri,
          // The same song that was sounding, asked for again: it is not heard twice.
          goesOn: resume.current?.revision === revision && resume.current.goesOn,
          // A link nobody tried (kept from earlier, or just received): if it does not open, a fresh one is asked for.
          untriedUri: untried ? nativeSource?.uri : undefined,
        };
        observation.current = active;
        if (loudness && !Number.isFinite(loudnessDb)) {
          // A slower YouTube client reports the loudness after playback starts.
          loudness.then(value => {
            if (observation.current !== active || !Number.isFinite(value)) return;
            active.loudnessDb = value;
            active.gain = normalizedGain(value, options.current.normalizeVolume !== false);
            if (!ramps.current[decks.index]) decks.setGain(decks.index, active.gain);
          }).catch(() => {});
        }

        if (fallbackUri) {
          active.tryFallback = () => {
            if (!isCurrent() || controller.signal.aborted || observation.current !== active || active.started || active.seeking) return false;
            active.tryFallback = undefined;
            active.priorStatus = nativeStatusRef.current;
            stopAlternate();
            try {
              active.format = fallbackFormat ? { label: fallbackFormat, lossless: false } : null;
              player.replace({ ...nativeSource, uri: fallbackUri });
              applyRate(decks.index, selectedTrack.live);
              updatePhase(revision, 'preparing', seconds);
              if (seconds === 0) player.play();
              return true;
            } catch {
              return false;
            }
          };
          stopAlternate = after(alternateSourceDelay, () => {
            if (!player.isLoaded) active.tryFallback?.();
          });
        }
        if (!standby?.loaded) {
          try {
            player.replace(nativeSource);
          } catch (error) {
            if (!active.tryFallback?.()) throw error;
          }
        }
        applyRate(decks.index, selectedTrack.live);
        // After a crossfade the song is already playing on this deck, rising as the previous one fades out.
        if (!standby?.playing) decks.setGain(decks.index, active.gain);
        if (customMediaControls) {
          // Next and previous on the lock screen, headphones and car reach the app's own queue (patches/expo-audio).
          player.setActiveForLockScreen(true, metadataFor(selectedTrack, options.current.coverAddress), selectedTrack.live
            ? { isLiveStream: true, showNextTrack: true, showPreviousTrack: true }
            : { showSeekBackward: true, showSeekForward: true, showNextTrack: true, showPreviousTrack: true });
          // iOS 26: the cover moves on the Lock Screen, as in Apple Music.
          showAnimatedArtwork(selectedTrack);
        }
        updatePhase(revision, 'preparing', from);
        if (from === 0) player.play();
        if (reserve) options.current.onReserve?.(reserve);
      } catch (error) {
        if (!isCurrent() || controller.signal.aborted) return;
        stopDeadline();
        stopAlternate();
        // Without a connection there is no video to go to: it is said, and the song can be tried again.
        if (playsFromYouTube(track) && error?.name === 'YouTubeAudioUnavailable' && !error.unreachable) {
          fallBackToVideo(revision, seconds, error.chosen ? '' : error.message);
          return;
        }
        const message = error?.name === 'PlaybackUnavailableError' ? error.message : error?.unreachable ? connectionError : nativeError;
        giveUp(revision, seconds, message, resume.current?.goesOn);
      }
    }

    prepare();
    return () => {
      stopDeadline();
      stopAlternate();
      controller.abort();
      if (adopted && standbyRef.current === adopted) clearStandby();
      else adopted?.controller.abort();
    };
  }, [playbackRevision, player, prepareAudioMode, updatePhase, fallBackToVideo, applyRate, clearStandby, decks, clock, giveUp, dispatchQueue]);

  // The songs that wait get the title, the cover and the length of their records as soon as those are found.
  useEffect(() => onSongsFound(() => {
    const { current, upNext } = queue.current;
    const songs = upNext.filter(track => track.id !== current?.id && asHeard(track) !== track).map(asHeard);
    if (songs.length) dispatchQueue({ type: 'describe', songs });
  }), [dispatchQueue]);

  useEffect(() => {
    const active = observation.current;
    const current = queue.current;
    const currentPhase = phaseRef.current;
    if (!active || active.revision !== current.revision || (currentPhase.name !== 'preparing' && currentPhase.name !== 'ready')) return;

    // A delivered update can belong to a source that was just replaced.
    const latest = player.currentStatus;
    const fresh = nativeStatus !== active.priorStatus;
    const error = fresh && nativeStatus.playbackState === latest.playbackState && nativeStatus.error;
    if (error && Platform.OS === 'web' && webPlayPermission.test(error)) {
      active.clearDeadline();
      updatePhase(active.revision, 'needs-gesture', active.position, 'Pulsa reproducir para iniciar el audio en este navegador.');
      return;
    }
    if (error || latest.error) {
      if (active.untriedUri && !active.started) {
        forgetAudioLink(active.untriedUri);
        dispatchQueue({ type: 'restart', seconds: active.position });
        return;
      }
      if (active.tryFallback?.()) return;
      active.clearDeadline();
      if (playsFromYouTube(active.track) && !active.started) {
        fallBackToVideo(active.revision, active.position, 'El reproductor no pudo abrir el audio'
          + (active.format?.label ? ' (' + [active.format.label, active.client].filter(Boolean).join(', ') + ')' : '') + ': ' + String(error || latest.error).slice(0, 160));
        return;
      }
      breakOff(active, nativeError);
      return;
    }
    if (currentPhase.name === 'preparing') {
      if (!latest.isLoaded || !player.isLoaded || active.seeking) return;
      if (currentPhase.seconds === 0) {
        active.clearDeadline();
        updatePhase(active.revision, 'ready', 0, '', active.format);
      } else {
        active.seeking = true;
        const duration = validSeconds(latest.duration);
        const target = duration ? Math.min(currentPhase.seconds, Math.max(0, duration - 0.25)) : 0;
        Promise.resolve(player.seekTo(target)).then(() => {
          if (observation.current !== active || request.current?.signal.aborted || !mounted.current) return;
          active.clearDeadline();
          active.position = target;
          active.samplePosition = target;
          updatePhase(active.revision, 'ready', target, '', active.format);
          player.play();
        }).catch(() => {
          if (observation.current !== active || request.current?.signal.aborted || !mounted.current) return;
          active.clearDeadline();
          request.current?.abort();
          player.pause();
          player.replace(null);
          player.clearLockScreenControls();
          updatePhase(active.revision, 'failed', active.position, nativeError);
        });
        return;
      }
    }

    const settings = options.current;
    const finished = fresh && nativeStatus.didJustFinish && !latest.playing && active.started;
    const duration = validSeconds(latest.duration) || active.duration;
    const position = finished
      ? validSeconds(nativeStatus.currentTime) || duration || active.position
      : validSeconds(latest.currentTime);
    const now = Date.now();
    const delta = position - active.samplePosition;
    const elapsed = (now - active.sampleAt) / 1000;
    const speed = current.current?.live ? 1 : rateRef.current;
    if (active.playing && active.sampleAt && delta > 0 && delta <= elapsed * speed + 0.75) {
      // Time spent listening, whatever the speed: a song at 2× counts for half its length.
      active.unreported += delta / speed;
    }
    active.position = position;
    active.duration = duration;
    active.samplePosition = position;
    active.sampleAt = now;
    const playing = latest.playing && !latest.isBuffering;
    // A speed chosen while the audio was still arriving is asked for again once it plays.
    if (playing && latest.playbackRate > 0 && Math.abs(latest.playbackRate - speed) > .01) applyRate(decks.index, current.current?.live);
    const stopped = active.playing && !playing;
    active.playing = playing;
    if (playing && !active.started) {
      active.started = true;
      if (!active.goesOn) tellListener(settings.onEvent, 'start', active);
      enrichRecording(active);
    }
    if (active.unreported >= listenInterval || stopped) flushListening(settings.onEvent, active);
    if (playing) scheduleSave();
    else if (stopped) saveSession();

    // A finish notification is transient on some native implementations.
    if (!finished || active.ended) return;
    active.ended = true;
    flushListening(settings.onEvent, active);
    tellListener(settings.onEvent, 'completed', active);
    saveSession();
    if (sleepRef.current?.mode === 'track') {
      // The sleep timer was set to stop at the end of this recording.
      sleepRef.current = null;
      setSleep(null);
      return;
    }
    if (canContinueQueue(current) || (settings.autoplay && settings.recommendNext)) setFinishedRevision(active.revision);
  }, [nativeStatus, phase, player, saveSession, scheduleSave, updatePhase, fallBackToVideo, enrichRecording, dispatchQueue, applyRate, decks, breakOff]);

  /**
   * Skip without waiting: once the current song has really played for a moment, the links of the next ones are
   * resolved, one after the other (nothing is downloaded). It is the request each song needs anyway, made earlier;
   * skipping on quickly makes none. The standby deck and the next button then find them ready. Of a song of YouTube Music
   * that comes by its video it is only found out which recording is to be heard (songVersions.js).
   */
  const warmed = useRef(new Map());
  useEffect(() => {
    const active = observation.current;
    const current = queue.current;
    if (!active?.started || active.video || active.revision !== current.revision || !nativeStatus.playing
      || validSeconds(nativeStatus.currentTime) < warmAfter) return;
    const upcoming = upcomingTracks(current, warmAhead).filter(track => !track.live && !track.metadataPending
      && (isYouTubeRecording(track) || youtubeVideoId(track)) && standbyRef.current?.trackId !== track.id && !(warmed.current.get(track.id) > Date.now() - warmLifetime));
    if (!upcoming.length) return;
    for (const track of upcoming) warmed.current.set(track.id, Date.now());
    upcoming.reduce((done, track) => done.then(() => (youtubeVideoId(track) ? findHeard(track)
      : prepareYouTubeAudio(track, { light: options.current.audioQuality === 'light' }))).catch(() => {}), Promise.resolve());
  }, [nativeStatus]);

  /**
   * Load the next song in advance: `standbyLead` seconds before the current one ends (or before its crossfade
   * starts) it is resolved and loaded, paused and silent, into the other deck. When the queue moves on to it,
   * by itself or with the next button, it starts at once; a crossfade overlaps it with the ending song.
   */
  useEffect(() => {
    const active = observation.current;
    const current = queue.current;
    if (!active || active.video || active.revision !== current.revision || phaseRef.current.name !== 'ready'
      || current.current?.live || fadeOutRef.current) return;
    const duration = validSeconds(nativeStatus.duration);
    if (!duration) return;
    const remaining = duration - validSeconds(nativeStatus.currentTime);
    if (remaining > (Math.max(0, options.current.crossfade) + standbyLead) * Math.max(1, rateRef.current)) return;
    const upcoming = upcomingTrack(current);
    if (!upcoming || upcoming.live || upcoming.metadataPending || upcoming.isPlayable === false
      || standbyRef.current?.trackId === upcoming.id || standbyMiss.current === current.revision + ':' + upcoming.id
      || startsLater(upcoming, options.current)) return;
    loadStandby(upcoming);
  }, [nativeStatus, loadStandby]);

  /**
   * Crossfade, as Spotify's: when `crossfade` seconds remain, the next song, already loaded on the other deck,
   * starts silent and rises while the ending song keeps playing on its own deck and fades out. The ending song
   * counts as heard to the end, not skipped. If the next song is not loaded yet the crossfade starts as soon as
   * it is, with a shorter overlap, or the song simply ends. Live broadcasts, "repeat one", "stop at the end of
   * the song", songs too short to fade and long ones that go on from where they were left are left alone.
   */
  useEffect(() => {
    const seconds = options.current.crossfade;
    const active = observation.current;
    const current = queue.current;
    if (!(seconds > 0) || !active || active.video || active.ended || !active.started || active.revision !== current.revision
      || phaseRef.current.name !== 'ready' || !nativeStatus.playing || current.current?.live || current.repeat === 'one'
      || sleepRef.current?.mode === 'track' || fadeOutRef.current) return;
    // In seconds of the clock, not of the song: the overlap lasts the same at any speed.
    const speed = rateRef.current;
    const duration = validSeconds(nativeStatus.duration) / speed;
    if (duration <= seconds * 3) return;
    const remaining = duration - validSeconds(nativeStatus.currentTime) / speed;
    if (remaining > seconds || remaining < 1) return;
    const standby = standbyRef.current;
    const incoming = standby && decks.at(standby.deck);
    const upcoming = upcomingTrack(current);
    if (!standby?.loaded || !upcoming || standby.trackId !== upcoming.id || !incoming.isLoaded || startsLater(upcoming, options.current)) return;

    const outgoing = decks.index;
    const fade = remaining * 1000;
    fadeOutRef.current = { deck: outgoing };
    ramp(outgoing, active.gain ?? 1, 0, fade, () => {
      if (fadeOutRef.current?.deck === outgoing) stopFadeOut();
    });
    standby.playing = true;
    decks.setGain(standby.deck, 0);
    try { incoming.play(); } catch { /* released */ }
    ramp(standby.deck, 0, normalizedGain(standby.resolved.loudnessDb, options.current.normalizeVolume !== false), fade);
    active.ended = true;
    flushListening(options.current.onEvent, active);
    tellListener(options.current.onEvent, 'completed', active);
    dispatchQueue({ type: 'next', automatic: true, revision: active.revision, crossfade: true });
  }, [nativeStatus, ramp, stopFadeOut, dispatchQueue, decks]);

  useEffect(() => {
    const active = observation.current;
    if (finishedRevision !== session.revision || !active?.ended || active.advanceHandled || active.revision !== session.revision) return;
    const settings = options.current;
    // On reconnect a remote reference may resolve to a recording already played from another catalog.
    // Leave the pending transition attached to this revision until its identity can be checked.
    if (waitingForCatalog) return;
    active.advanceHandled = true;
    if (canContinueQueue(session)) {
      dispatchQueue({ type: 'next', automatic: true, revision: session.revision });
      return;
    }
    if (!settings.autoplay || !settings.recommendNext) return;

    const controller = new AbortController();
    recommendation.current = controller;
    Promise.resolve().then(() => settings.recommendNext({
      track: active.track, session, signal: controller.signal,
    })).then(track => {
      if (!mounted.current || controller.signal.aborted || recommendation.current !== controller
        || !options.current.autoplay || track?.id === active.track.id || !track?.id) return;
      dispatchQueue({ type: 'continue', track, revision: active.revision });
    }).catch(() => {
      // The last track remains visible if no recommendation is available.
    }).finally(() => {
      if (recommendation.current === controller) recommendation.current = null;
    });
  }, [autoplay, dispatchQueue, finishedRevision, session, waitingForCatalog]);

  // The lock screen, headphones and car ask for the next or previous song; the queue decides, as the in-app buttons do.
  // Previous restarts the song after its first three seconds, as on Spotify and Apple Music.
  useEffect(() => {
    const onCommand = event => {
      if (event?.command === 'next') dispatchQueue({ type: 'next' });
      else if (event?.command === 'previous') {
        if (phaseRef.current.name === 'ready' && validSeconds(player.currentTime) > 3) {
          Promise.resolve(player.seekTo(0)).catch(() => {});
        } else dispatchQueue({ type: 'previous' });
      }
    };
    // Either deck may be the one on the lock screen.
    const subscriptions = [deckA, deckB].map(target => target.addListener?.('remoteCommand', onCommand));
    return () => subscriptions.forEach(subscription => subscription?.remove());
  }, [dispatchQueue, player, deckA, deckB]);

  const play = useCallback((track, tracks) => {
    dispatchQueue({ type: 'play', track, tracks, seed: Math.random() });
  }, [dispatchQueue]);

  const skip = useCallback(delta => {
    dispatchQueue({ type: delta < 0 ? 'previous' : 'next' });
  }, [dispatchQueue]);

  const suspendVideo = useCallback(revision => {
    const active = observation.current;
    if (!active?.video || active.revision !== revision || (!active.sampleAt && !active.unreported)) return;
    active.playing = false;
    active.sampleAt = 0;
    flushListening(options.current.onEvent, active);
    setVideoStatus({ revision, position: active.position, playing: false, duration: active.duration });
    saveSession();
  }, [saveSession]);

  const sampleVideo = useCallback((revision, data) => {
    const current = queue.current;
    // Control Center and the app switcher leave the player on screen; only the background stops it.
    if (current.revision !== revision || !playsFromYouTube(current.current) || !videoPhases.includes(phaseRef.current.name)
      || AppState.currentState === 'background') return;
    if (observation.current?.ended && data.state === 1) observation.current = null;
    const active = observation.current ??= {
      video: true, revision, track: current.current, position: phaseRef.current.seconds, duration: validSeconds(current.current.duration),
      sampleAt: 0, unreported: 0, started: false, ended: false, playing: false,
      id: `video-${Date.now()}-${revision}`, eventIndex: 0,
    };
    const change = sampleVideoListening(active, data, Date.now());
    if (!change) return;
    const callback = options.current.onEvent;
    if (change.started) {
      tellListener(callback, 'start', active);
      enrichRecording(active);
    }
    if (active.unreported >= listenInterval || change.stopped || change.ended) flushListening(callback, active);
    if (change.ended) {
      tellListener(callback, 'completed', active);
      if (sleepRef.current?.mode === 'track') { sleepRef.current = null; setSleep(null); }
      else setFinishedRevision(revision);
    }
    setVideoStatus({ revision, position: active.position, duration: active.duration, playing: active.playing });
    if (active.playing) scheduleSave();
    else saveSession();
  }, [saveSession, scheduleSave, enrichRecording]);

  const pause = useCallback(() => {
    stopFadeOut();
    stopFadeIn();
    const active = observation.current;
    const current = phaseRef.current;
    if (videoPhases.includes(current.name) && current.revision === queue.current.revision) {
      suspendVideo(queue.current.revision);
      updatePhase(queue.current.revision, 'video-paused', active?.position ?? current.seconds);
      return;
    }
    if (current.name === 'resolving' || current.name === 'preparing') {
      request.current?.abort();
      active?.clearDeadline();
      player.pause();
      player.replace(null);
      player.clearLockScreenControls();
      updatePhase(queue.current.revision, 'paused', current.seconds);
      saveSession();
      return;
    }
    if (current.name !== 'ready') return;
    // In the middle of a cut of the network the player does not sound, and would go on by itself: that is paused too. So does
    // the one another app's video stopped: it is told to stay so, when the sleep timer comes in the middle of it.
    const underWay = isUnderWay(player);
    player.pause();
    if (!underWay) return;
    if (active) active.position = validSeconds(player.currentTime);
    flushListening(options.current.onEvent, active);
    saveSession();
  }, [player, saveSession, suspendVideo, updatePhase, stopFadeOut, stopFadeIn]);

  const togglePlayback = useCallback(() => {
    if (!queue.current.current) {
      dispatchQueue({ type: 'next' });
      return;
    }
    const active = observation.current;
    const current = phaseRef.current;
    if (videoPhases.includes(current.name) && current.revision === queue.current.revision) {
      if (active?.ended) dispatchQueue({ type: 'restart' });
      else {
        updatePhase(queue.current.revision, 'video', active?.position ?? current.seconds);
        options.current.openVideo?.();
      }
      return;
    }
    if (current.name === 'restored' || current.name === 'paused' || current.name === 'failed' || active?.ended) {
      dispatchQueue({ type: 'restart', seconds: active?.ended ? 0 : current.seconds });
      return;
    }
    if (current.name === 'needs-gesture') {
      active.priorStatus = nativeStatusRef.current;
      updatePhase(active.revision, 'ready', active.position, '', active.format);
      player.play();
      return;
    }
    if (current.name === 'resolving' || current.name === 'preparing' || isUnderWay(player)) pause();
    else if (current.name === 'ready') player.play();
  }, [dispatchQueue, pause, player, updatePhase]);

  /** Change the speed of what plays, of the song loaded in advance and of the ones after it. */
  const setRate = useCallback(next => {
    if (!playbackRates.includes(next)) return;
    rateRef.current = next;
    setRateState(next);
    applyRate(decks.index, queue.current.current?.live);
    applyRate(1 - decks.index);
  }, [applyRate, decks]);

  /**
   * Hand `listener` the sound as it plays, sample by sample, until the returned function is called. Only the players
   * that analyse audio send anything: on iOS, files and direct streams, not HLS.
   */
  const sampleAudio = useCallback(listener => {
    const subscriptions = [0, 1].map(index => {
      const target = decks.at(index);
      try { target.setAudioSamplingEnabled?.(true); } catch { /* released */ }
      return target.addListener?.('audioSampleUpdate', sample => { if (index === decks.index) listener(sample); });
    });
    return () => {
      subscriptions.forEach(subscription => subscription?.remove());
      for (const index of [0, 1]) {
        try { decks.at(index).setAudioSamplingEnabled?.(false); } catch { /* released */ }
      }
    };
  }, [decks]);

  const beginPreview = useCallback(() => {
    pause();
    return prepareAudioMode();
  }, [pause, prepareAudioMode]);

  const seekTo = useCallback((seconds, revision) => {
    if (phaseRef.current.name !== 'ready' || !player.isLoaded || !Number.isFinite(seconds)
      || (revision !== undefined && revision !== queue.current.revision)) return;
    const duration = validSeconds(player.duration);
    if (!duration) return;
    const target = Math.max(0, Math.min(duration, seconds));
    const active = observation.current;
    if (active) {
      active.sampleAt = 0;
      active.position = target;
      active.soughtAt = Date.now();
    }
    Promise.resolve(player.seekTo(target)).then(() => {
      if (active === observation.current) saveSession();
    }).catch(() => {
      // Keep the current position if the source cannot seek.
    });
  }, [player, saveSession]);

  useEffect(() => { pauseRef.current = pause; }, [pause]);

  const setSleepTimer = useCallback(option => {
    const next = option === 'track' ? { mode: 'track' }
      : Number.isFinite(option) && option > 0 ? { mode: 'time', minutes: option, endsAt: Date.now() + option * 60_000 } : null;
    sleepRef.current = next;
    setSleep(next);
  }, []);

  useEffect(() => {
    if (sleep?.mode !== 'time') return undefined;
    /** @type {(() => void) | null} */
    let stopFade = null;
    const restoreVolume = () => {
      stopFade?.();
      stopFade = null;
      decks.setDim(1);
    };
    const fire = () => {
      if (sleepRef.current !== sleep) return;
      sleepRef.current = null;
      pauseRef.current();
      restoreVolume();
      setSleep(null);
    };
    const startFade = () => {
      if (stopFade || sleepRef.current !== sleep) return;
      // Lower the volume over the last seconds instead of cutting the music abruptly.
      stopFade = every(sleepFadeStep, () => {
        const remaining = sleep.endsAt - Date.now();
        if (remaining <= 0) { fire(); return; }
        decks.setDim(Math.min(1, Math.max(.05, remaining / sleepFade)));
      });
    };
    const untilFade = sleep.endsAt - sleepFade - Date.now();
    const stopWaiting = after(Math.max(0, untilFade), startFade);
    const stopDeadline = after(Math.max(0, sleep.endsAt - Date.now()), fire);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active' && Date.now() >= sleep.endsAt) fire();
    });
    return () => {
      stopWaiting();
      stopDeadline();
      subscription.remove();
      restoreVolume();
    };
  }, [decks, sleep]);

  const cycleRepeat = useCallback(() => dispatchQueue({ type: 'cycle-repeat' }), [dispatchQueue]);
  const toggleShuffle = useCallback(() => dispatchQueue({ type: 'toggle-shuffle', seed: Math.random() }), [dispatchQueue]);
  const playShuffled = useCallback(tracks => dispatchQueue({ type: 'play', tracks, shuffle: true, seed: Math.random() }), [dispatchQueue]);

  const clearSession = useCallback(() => {
    dispatchQueue({ type: 'clear-session' });
    saveSession();
  }, [dispatchQueue, saveSession]);

  const track = session.current;
  const currentPhase = phase.revision === session.revision ? phase : emptyPhase;
  const nativeReady = currentPhase.name === 'ready';
  const failed = currentPhase.name === 'failed';
  const loading = currentPhase.name === 'resolving' || currentPhase.name === 'preparing';
  const restored = currentPhase.name === 'restored';
  const videoMode = videoPhases.includes(currentPhase.name);
  const status = {
    ...nativeStatus,
    duration: (nativeReady ? validSeconds(nativeStatus.duration) : 0) || validSeconds(track?.duration),
    currentTime: nativeReady ? validSeconds(nativeStatus.currentTime) : currentPhase.seconds,
    isBuffering: loading || (nativeReady && isWaiting(nativeStatus)),
    isLoaded: nativeReady && nativeStatus.isLoaded,
    playing: nativeReady && nativeStatus.playing,
  };
  if (videoMode && videoStatus?.revision === session.revision) {
    status.duration = videoStatus.duration || validSeconds(track.duration);
    status.currentTime = videoStatus.position;
    status.playing = videoStatus.playing;
  }
  const progress = status.duration ? Math.min(100, status.currentTime / status.duration * 100) : 0;

  return {
    session, dispatchQueue, track, status, progress, clock, restored, sampleVideo, suspendVideo, videoMode,
    videoReason: videoMode && videoReason?.revision === session.revision ? videoReason.text : '',
    videoSuspended: currentPhase.name === 'video-paused',
    format: status.isLoaded ? currentPhase.format : null,
    canNext: canAdvanceQueue(session),
    canSeek: status.isLoaded && status.duration > 0,
    playIcon: failed ? 'rotate-ccw' : (status.playing || status.isBuffering) ? 'pause' : 'play',
    playLabel: failed ? 'Reintentar reproducción' : loading ? 'Cancelar carga' : (status.playing || status.isBuffering) ? 'Pausar' : 'Reproducir',
    playbackNotice: currentPhase.message || (waitingForCatalog ? 'Esperando al catálogo para continuar…' : ''),
    play, playShuffled, beginPreview, skip, togglePlayback, seekTo, ready, clearSession,
    shuffle: session.shuffle, repeat: session.repeat, cycleRepeat, toggleShuffle, sleep, setSleepTimer,
    // YouTube's visible player and live broadcasts play at their own speed.
    rate: videoMode || track?.live ? 1 : rate, canSetRate: !videoMode && !track?.live, setRate, sampleAudio,
    // YouTube's visible player keeps its own volume.
    previewVolume, canSetVolume: !videoMode,
  };
}

