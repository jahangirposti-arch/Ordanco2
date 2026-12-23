import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { minutesLeft, runImport } from '../services/importRun.js';
import { findSameSong } from '../services/youtubeMusic.js';

const storageKey = 'ondarco.import.v1';
// Songs reach the playlist in groups: each change rewrites it on the device.
const groupSize = 15;

/** @typedef {{ listId: string, title: string, songs: Array<{ title: string, artist: string, duration?: number }>, update?: boolean, next: number,
 *   found: number, missing: string[], status: 'running' | 'limited' | 'offline' | 'paused' | 'done' }} ImportJob */

function keep(job) {
  (job ? AsyncStorage.setItem(storageKey, JSON.stringify(job)) : AsyncStorage.removeItem(storageKey)).catch(() => {});
}

/**
 * The import under way, one at a time: the songs of a list are looked for and added to their playlist as they appear.
 * It survives a closed app, picking up where it was, and can be paused. `onTracks(listId, tracks)` adds the songs;
 * `onDone(job)` hears of the end. A playlist that is deleted takes its import with it.
 */
export function useImportJob({ ready, lists, onTracks, onDone }) {
  const [job, setJob] = useState(/** @type {ImportJob | null} */ (null));
  const running = useRef(/** @type {AbortController | null} */ (null));
  const callbacks = useRef({ onTracks, onDone });
  useLayoutEffect(() => { callbacks.current = { onTracks, onDone }; }, [onTracks, onDone]);

  const run = useCallback(/** @param {ImportJob} start */ async start => {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    let current = { ...start, status: /** @type {ImportJob['status']} */ ('running') };
    let group = [];
    let saved = current;
    const show = patch => {
      current = { ...current, ...patch };
      if (running.current === controller) setJob(current);
    };
    const flush = () => {
      if (group.length) callbacks.current.onTracks(start.listId, group);
      group = [];
      saved = current;
      keep(current);
    };
    show({});
    keep(current);
    const end = await runImport({
      songs: start.songs, next: start.next, signal: controller.signal, find: song => findSameSong(song, { signal: controller.signal }),
      onWait: reason => { flush(); show({ status: reason }); },
      onBatch: ({ next, tracks, missing }) => {
        group.push(...tracks);
        show({ next, status: 'running', found: current.found + tracks.length, missing: [...current.missing, ...missing.map(song => `${song.title} — ${song.artist}`)] });
        if (current.next - saved.next >= groupSize) flush();
      },
    });
    if (running.current !== controller) return;
    // What was found before stopping stays in the playlist.
    show({ status: end === 'done' ? 'done' : 'paused' });
    flush();
    running.current = null;
    if (end !== 'done') return;
    callbacks.current.onDone(current);
    if (!current.missing.length) {
      keep(null);
      setJob(null);
    }
  }, []);

  useEffect(() => {
    if (!ready) return undefined;
    let active = true;
    AsyncStorage.getItem(storageKey).then(raw => {
      const stored = raw ? JSON.parse(raw) : null;
      if (!active || running.current || !Array.isArray(stored?.songs) || typeof stored.listId !== 'string') return;
      if (stored.status === 'paused' || stored.status === 'done') setJob(stored);
      else run(stored);
    }).catch(() => {});
    return () => { active = false; };
  }, [ready, run]);

  const pause = useCallback(() => running.current?.abort(), []);
  const resume = useCallback(() => { if (job && !running.current) run(job); }, [job, run]);
  const dismiss = useCallback(() => {
    const controller = running.current;
    running.current = null;
    controller?.abort();
    keep(null);
    setJob(null);
  }, []);
  /** `update` is an import that brings the new songs of a playlist the library already had. */
  const start = useCallback((listId, title, songs, update = false) => run({ listId, title, songs, update, next: 0, found: 0, missing: [], status: 'running' }), [run]);

  // The playlist it was filling is gone.
  const orphan = Boolean(job) && ready && !lists.some(list => list.id === job.listId);
  useEffect(() => {
    if (!orphan) return undefined;
    // A playlist just created reaches the library a moment after its import begins.
    const timer = setTimeout(dismiss, 1500);
    return () => clearTimeout(timer);
  }, [orphan, dismiss]);

  return { job, busy: Boolean(job) && job.status !== 'done', start, pause, resume, dismiss };
}

/** What an import says of itself, in one line. */
export function importStatus(job) {
  const left = job.songs.length - job.next;
  if (job.status === 'done') return job.missing.length === 1 ? 'No se encontró 1 canción' : `No se encontraron ${job.missing.length} canciones`;
  const progress = `${job.next} de ${job.songs.length}`;
  if (job.status === 'paused') return `En pausa · ${progress}`;
  if (job.status === 'limited') return `${progress} · esperando a que YouTube deje seguir`;
  if (job.status === 'offline') return `${progress} · esperando conexión`;
  return `Importando · ${progress}` + (left > 40 ? ` · unos ${minutesLeft(job.songs.length, job.next)} min` : '');
}
