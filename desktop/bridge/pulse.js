/**
 * How the music is beating, for the covers that move with it (livingCover.js). It listens to a copy of the sound, only while
 * someone asks: what is heard goes on by its own way, with or without it.
 */
const bins = 256;
let context = null;
let analyser = null;
let source = null;
let heard = null;
let deck = null;
let watchers = 0;
let read = 0;
const levels = new Uint8Array(bins);
const beat = { bass: 0, level: 0 };
let usual = 0;

function stop() {
  source?.disconnect();
  source = null;
  heard = null;
}

function tune() {
  if (!watchers || !deck || heard === deck.address || deck.audio.readyState < 2) return;
  stop();
  try {
    context ??= new AudioContext({ latencyHint: 'playback' });
    if (!analyser) {
      analyser = context.createAnalyser();
      analyser.fftSize = bins * 2;
      analyser.smoothingTimeConstant = .55;
    }
    context.resume().catch(() => {});
    source = context.createMediaStreamSource(deck.audio.captureStream());
    source.connect(analyser);
    heard = deck.address;
  } catch {
    // The covers move by themselves, without the beat.
    source = null;
    heard = deck.address;
  }
}

/** The player that sounds now. @param {{ address: string | null, audio: any }} next */
export function hear(next) {
  deck = next;
  tune();
}

/** Listens until what it returns is called. */
export function watchPulse() {
  watchers += 1;
  tune();
  let watching = true;
  return () => {
    if (!watching) return;
    watching = false;
    watchers -= 1;
    if (watchers) return;
    stop();
    context?.suspend().catch(() => {});
  };
}

/** The beat of the bass over what is usual in the song, and how loud it all is: both from 0 to 1. @param {number} now milliseconds */
export function pulse(now) {
  if (now - read < 12) return beat;
  read = now;
  if (!source || !analyser) {
    beat.bass *= .92;
    beat.level *= .92;
    return beat;
  }
  analyser.getByteFrequencyData(levels);
  let low = 0;
  for (let at = 1; at < 5; at++) low += levels[at];
  let all = 0;
  for (let at = 0; at < 120; at++) all += levels[at];
  low /= 4 * 255;
  usual += (low - usual) * .02;
  const kick = Math.max(0, Math.min(1, (low - usual) * 4.5));
  beat.bass += (kick - beat.bass) * (kick > beat.bass ? .55 : .1);
  beat.level += (Math.min(1, all / (120 * 255) * 1.7) - beat.level) * .08;
  return beat;
}
