import { useCallback, useEffect, useRef, useState } from 'react';
import { youtubeMusicProvider } from '../catalog/providers/youtubeMusic.js';
import { buildRadio, radioServices } from '../library/radio.js';

// YouTube Music's radio first; Deezer with MusicBrainz when it has nothing.
const services = { ...radioServices, youtubeRadio: youtubeMusicProvider.radio, findYouTubeSong: youtubeMusicProvider.findSong };

const idle = { status: 'idle', seedId: null };

/**
 * Keep the queue going with recommendations: when fewer than two songs are left, add songs like the one
 * playing now, one by one as they are confirmed. Each song seeds the radio once, so emptying the queue by
 * hand does not refill it at once; `more()` asks again on purpose. A run stops when the song changes.
 */
export function useRadio({ session, dispatchQueue, enabled, lean = false }) {
  const [state, setState] = useState(idle);
  const [request, setRequest] = useState(0);
  const sessionRef = useRef(session);
  const seeded = useRef(new Set());
  const runs = useRef(new Map());
  const forced = useRef(false);
  useEffect(() => { sessionRef.current = session; }, [session]);

  const current = session.current;
  const seedId = current?.id ?? null;
  const playable = Boolean(enabled && current && !current.live && current.kind !== 'station');
  const needed = playable && session.repeat === 'off' && session.upNext.length < 2;

  useEffect(() => {
    const force = forced.current;
    const active = runs.current;
    const seeds = seeded.current;
    if (!playable || !seedId) return;
    if (active.has(seedId)) { forced.current = false; return; }
    if (!force && (!needed || seeds.has(seedId))) return;
    forced.current = false;
    seeds.add(seedId);
    const controller = new AbortController();
    const run = { controller, added: 0 };
    active.set(seedId, run);
    const { current: seed, heard, upNext } = sessionRef.current;
    setState({ status: 'loading', seedId });
    const finish = status => {
      if (controller.signal.aborted) return;
      active.delete(seedId);
      // A failed attempt may be retried when this song comes back or with more().
      if (status === 'error' && !run.added) seeds.delete(seedId);
      setState({ status: run.added ? 'ready' : status, seedId });
    };
    buildRadio(seed, {
      exclude: [...heard, ...upNext], count: lean ? 6 : 10, similarArtists: lean ? 2 : 3, signal: controller.signal, services,
      onTrack: track => {
        if (controller.signal.aborted) return;
        run.added++;
        dispatchQueue({ type: 'recommend', track: { ...track, recommended: true } });
      },
    }).then(() => finish('empty'), () => finish('error'));
  }, [playable, needed, seedId, request, dispatchQueue, lean]);

  // Stop a run when its song is no longer playing, recommendations are turned off, or the app closes.
  useEffect(() => {
    const active = runs.current;
    const seeds = seeded.current;
    return () => {
      const run = active.get(seedId);
      if (!run) return;
      run.controller.abort();
      active.delete(seedId);
      if (!run.added) seeds.delete(seedId);
    };
  }, [seedId, playable]);

  const more = useCallback(() => {
    forced.current = true;
    setRequest(value => value + 1);
  }, []);

  const visible = state.seedId === seedId ? state : idle;
  return { enabled: Boolean(enabled), status: visible.status, more, canAskMore: playable };
}
