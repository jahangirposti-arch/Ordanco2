import { joinOutput } from '../../src/desk/outputs.js';
import { hear } from './pulse.js';
import { streamAddress } from './windows.js';

const errors = { 1: 'Se canceló la carga.', 2: 'Se cortó la conexión.', 3: 'No se pudo leer el audio.', 4: 'El audio no está disponible.' };
// A jump to a moment that never arrives does not hold whoever waits for it.
const seekLimit = 12_000;
const sampleRate = 44_100;
const sampleBlock = 4096;

/** The address of what a player is given: an address, a file of the app (`require`) or `{ uri, headers }`. */
export function addressOf(source) {
  if (!source) return null;
  if (typeof source === 'string') return streamAddress(source);
  return typeof source.uri === 'string' && source.uri ? streamAddress(source.uri, source.headers) : null;
}

/**
 * A player with the manners of expo-audio's on a phone, over the one of the page: it says when it is waiting for data, what it
 * is about to do, when the song is over and what went wrong. The player expo-audio has for web pages says none of it, and
 * the engine of the app (src/playback/usePlayback.js) goes by it to load the next song, to cross them and to wait for the network.
 */
export class Deck {
  constructor(updateInterval = 500, createAudio = () => new Audio()) {
    this.audio = createAudio();
    this.audio.preload = 'auto';
    this.audio.preservesPitch = true;
    this.leaveOutput = joinOutput(this.audio);
    this.updateInterval = updateInterval;
    this.address = null;
    this.failure = null;
    this.listeners = new Map();
    this.timer = null;
    this.sampler = null;
    this.sampling = false;
    this.onPlay = null;
    const tell = () => this.report();
    for (const event of ['play', 'playing', 'waiting', 'stalled', 'loadedmetadata', 'canplay', 'canplaythrough', 'seeking', 'seeked', 'durationchange', 'ratechange', 'emptied']) {
      this.audio.addEventListener(event, tell);
    }
    // At the end of a song the player stops and then says that it is over: only that is told.
    this.audio.addEventListener('pause', () => { if (!this.audio.ended) this.report(); });
    this.audio.addEventListener('ended', () => this.report({ didJustFinish: true }));
    this.audio.addEventListener('error', () => {
      if (!this.address) return;
      const { code, message } = this.audio.error ?? {};
      this.failure = [errors[code] ?? 'No se pudo abrir el audio.', message].filter(Boolean).join(' ');
      this.report();
    });
    // The covers beat with the one that sounds (livingCover.js).
    this.audio.addEventListener('playing', () => hear(this));
    this.audio.addEventListener('loadeddata', () => { if (this.sampling) this.listenIn(); });
  }

  get wanted() { return Boolean(this.address) && !this.audio.paused && !this.audio.ended && !this.failure; }

  get flowing() { return this.wanted && this.audio.readyState >= 3 && !this.audio.seeking; }

  get isLoaded() { return Boolean(this.address) && !this.failure && this.audio.readyState >= 2; }

  get playing() { return this.flowing; }

  get isBuffering() { return Boolean(this.address) && !this.failure && !this.audio.ended && !this.flowing && (this.wanted || this.audio.readyState < 3); }

  get currentTime() { return this.address ? this.audio.currentTime : 0; }

  /** A broadcast has no end, and says so as on a phone: with no length. */
  get duration() { return this.address && Number.isFinite(this.audio.duration) ? this.audio.duration : 0; }

  get volume() { return this.audio.volume; }

  set volume(value) { this.audio.volume = Math.max(0, Math.min(1, Number(value) || 0)); }

  get currentStatus() {
    return {
      playing: this.playing, isLoaded: this.isLoaded, isBuffering: this.isBuffering, didJustFinish: false,
      playbackState: this.failure ? 'failed' : this.isLoaded ? 'readyToPlay' : 'unknown',
      timeControlStatus: this.flowing ? 'playing' : this.wanted ? 'waitingToPlayAtSpecifiedRate' : 'paused',
      error: this.failure, duration: this.duration, currentTime: this.currentTime, playbackRate: this.playing ? this.audio.playbackRate : 0,
    };
  }

  addListener(event, listener) {
    const list = this.listeners.get(event) ?? new Set();
    this.listeners.set(event, list.add(listener));
    return { remove: () => { list.delete(listener); } };
  }

  emit(event, value) {
    for (const listener of [...this.listeners.get(event) ?? []]) listener(value);
  }

  report(extra) {
    this.emit('playbackStatusUpdate', { ...this.currentStatus, ...extra });
    const running = this.wanted;
    if (running && !this.timer) this.timer = setInterval(() => this.report(), this.updateInterval);
    else if (!running && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  replace(source) {
    const { audio } = this;
    const address = addressOf(source);
    audio.pause();
    this.failure = null;
    this.address = address;
    if (address) audio.src = address;
    else audio.removeAttribute('src');
    audio.load();
    this.report();
  }

  play() {
    if (!this.address || this.failure) return;
    this.onPlay?.();
    this.audio.play().catch(error => {
      // Another song took its place, or it was paused before it could start: nothing went wrong.
      if (error?.name === 'AbortError' || !this.address || this.failure) return;
      if (error?.name === 'NotAllowedError') {
        this.failure = 'NotAllowedError';
        this.report();
        this.failure = null;
      }
    });
  }

  pause() { this.audio.pause(); }

  seekTo(seconds) {
    const { audio } = this;
    if (!this.address || !Number.isFinite(seconds)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const events = ['seeked', 'error', 'emptied'];
      const finish = event => {
        clearTimeout(timer);
        for (const name of events) audio.removeEventListener(name, finish);
        if (event?.type === 'error') reject(new Error(this.failure ?? 'No se pudo ir a ese momento.'));
        else resolve(undefined);
      };
      const timer = setTimeout(finish, seekLimit);
      for (const name of events) audio.addEventListener(name, finish);
      audio.currentTime = Math.max(0, seconds);
    });
  }

  setPlaybackRate(rate) {
    // The first is what the next song starts at.
    this.audio.defaultPlaybackRate = rate;
    this.audio.playbackRate = rate;
  }

  /** The sound as it plays, for the visualizer. It is a copy: what is heard goes on by its own way, with or without it. */
  setAudioSamplingEnabled(on) {
    this.sampling = Boolean(on);
    if (this.sampling) this.listenIn();
    else this.stopListening();
  }

  listenIn() {
    this.stopListening();
    if (!this.address || this.audio.readyState < 2) return;
    try {
      const context = new AudioContext({ sampleRate });
      const input = context.createMediaStreamSource(/** @type {any} */ (this.audio).captureStream());
      const block = context.createScriptProcessor(sampleBlock, 2, 1);
      block.onaudioprocess = ({ inputBuffer }) => {
        if (!this.playing) return;
        const channels = Array.from({ length: inputBuffer.numberOfChannels }, (_, at) => ({ frames: Float32Array.from(inputBuffer.getChannelData(at)) }));
        this.emit('audioSampleUpdate', { channels, timestamp: this.currentTime });
      };
      input.connect(block);
      block.connect(context.destination);
      this.sampler = context;
    } catch {
      // The song plays on; there is nothing to draw.
    }
  }

  stopListening() {
    this.sampler?.close().catch(() => {});
    this.sampler = null;
  }

  release() {
    this.leaveOutput();
    this.setAudioSamplingEnabled(false);
    this.replace(null);
    clearInterval(this.timer);
    this.timer = null;
    this.listeners.clear();
  }
}
