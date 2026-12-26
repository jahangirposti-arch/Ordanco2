import { useEffect, useEffectEvent, useState } from 'react';
import { Image } from 'react-native';
import { windows } from '../app/windows.js';
import { splitTitle } from '../catalog/cleanTitle.js';
import { artworkSource, drawnCovers } from '../components/Artwork.js';
import { playbackSeconds } from '../playback/usePlaybackTime.js';
import { usePlayerTheme } from '../playback/usePlayerTheme.js';
import { coverIndex } from '../theme/coverIndex.js';

// The record counts by itself between one report and the next: it is only told what it could not know.
const drift = .7;
const artSize = 480;
/** The whole address of a picture, for a page that is not this one. */
const addressOf = source => {
  const uri = typeof source === 'object' && source?.uri ? source.uri : source ? Image.resolveAssetSource(source)?.uri : null;
  return uri ? new URL(uri, location.href).href : '';
};

/**
 * Tells the record that floats over the other programs (desktop/main/disc.js) what sounds, while it is there, and does what is
 * asked of it. What any of the keys of the app does, it asks for by the name of the key (useDesktop).
 */
export function DiscLink({ audio, sound, saved, editable }) {
  const { color, reduceMotion } = usePlayerTheme(audio.track);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    windows.disc.isOpen().then(setOpen).catch(() => {});
    return windows.disc.onOpen(setOpen);
  }, []);

  const { track, status, session, clock, canNext, canSeek, rate = 1 } = audio;
  const { duration } = status;
  const playing = Boolean(status.playing);
  const waiting = Boolean(status.isBuffering);
  const { level } = sound;
  const { ink, paper, accent } = color;
  const canSkip = Boolean(canNext);
  const seeks = Boolean(canSeek);
  const still = Boolean(reduceMotion);
  const { revision } = session;
  useEffect(() => {
    if (!open) return;
    const spare = track ? addressOf(drawnCovers[coverIndex(track)]) : '';
    windows.disc.tell({
      id: track ? `${track.id}:${revision}` : '', title: track ? splitTitle(track.title).name : '', artist: track?.artist ?? '', art: track ? addressOf(artworkSource(track, artSize)) || spare : '', spare,
      live: Boolean(track?.live), saved, canSave: Boolean(track && editable && !track.live), canSkip, canSeek: seeks, playing, waiting, duration, volume: level, ink, paper, accent, still,
    }).catch(() => {});
  }, [accent, canSkip, duration, editable, ink, level, open, paper, playing, revision, saved, seeks, still, track, waiting]);

  const secondsNow = useEffectEvent(() => playbackSeconds(audio));
  useEffect(() => {
    if (!open) return undefined;
    /** @type {{ seconds: number, at: number, flows: boolean, rate: number } | null} */
    let last = null;
    const tell = () => {
      const seconds = secondsNow();
      const at = Date.now();
      const known = last ? last.seconds + (last.flows ? (at - last.at) / 1000 * last.rate : 0) : NaN;
      if (Math.abs(seconds - known) < drift) return;
      last = { seconds, at, flows: playing, rate };
      windows.disc.time(last).catch(() => {});
    };
    tell();
    return clock?.subscribe(tell);
  }, [clock, open, playing, rate, revision]);

  const doAsked = useEffectEvent((what, value) => {
    if (!Number.isFinite(value)) return;
    if (what === 'volume') sound.set(value);
    else if (!canSeek) return;
    else if (what === 'seek') audio.seekTo(value * duration, revision);
    else if (what === 'jump') audio.seekTo(Math.max(0, playbackSeconds(audio) + value), revision);
  });
  useEffect(() => windows.disc.onAsk((what, value) => doAsked(what, value)), []);
  return null;
}

