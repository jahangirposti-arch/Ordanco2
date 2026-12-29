import { withRequestTimeout } from '../catalog/requestTimeout.js';
import { publicAddress } from './lifeline.js';
import { isSameRecording } from './recordingMatch.js';

/**
 * A song looked for in one of the places that the file of the app names (lifeline.js): each says the address of its search and
 * where, in its answer, are the title, the artist, the length and the audio. Only the same recording is taken.
 *
 * @typedef {import('./lifeline.js').OpenSource} OpenSource
 */
const heaviest = 2_000_000;

/** What is at `path` of an answer, such as `data.0.title`. @param {any} value @param {string | null} path */
export function valueAt(value, path) {
  if (!path) return value;
  for (const key of path.split('.')) {
    if (value === null || typeof value !== 'object' || !Object.hasOwn(value, key)) return undefined;
    value = value[key];
  }
  return value;
}

/** @param {string} template @param {Record<string, string>} values */
const filled = (template, values) => template.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(values, name) ? encodeURIComponent(values[name]) : whole));

/** @param {string} address @param {typeof fetch} fetchImpl @param {AbortSignal | undefined} signal */
function readJson(address, fetchImpl, signal) {
  return withRequestTimeout(signal, 5000, async deadline => {
    const response = await fetchImpl(address, { headers: { Accept: 'application/json' }, signal: deadline });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const text = await response.text();
    if (text.length > heaviest) throw new Error('Respuesta demasiado grande');
    return JSON.parse(text);
  });
}

/**
 * @param {OpenSource} source @param {any} track @param {{ signal?: AbortSignal, fetchImpl?: typeof fetch }} [options]
 * @returns {Promise<{ uri: string, format: string } | null>}
 */
export async function findInSource(source, track, { signal, fetchImpl = (...args) => globalThis.fetch(...args) } = {}) {
  const artist = String(track.primaryArtist || track.artist || '');
  const title = String(track.title ?? '');
  const { fields } = source;
  const found = valueAt(await readJson(filled(source.search, { query: `${title} ${artist}`.trim(), title, artist }), fetchImpl, signal), source.list);
  for (const entry of Array.isArray(found) ? found.slice(0, 60) : []) {
    const candidate = { title: valueAt(entry, fields.title), artist: valueAt(entry, fields.artist),
      duration: Number(valueAt(entry, fields.duration)) / (source.milliseconds ? 1000 : 1) };
    if (!isSameRecording(track, candidate)) continue;
    const id = valueAt(entry, fields.id);
    const address = fields.stream ? valueAt(entry, fields.stream) : source.stream && (typeof id === 'string' || Number.isFinite(id)) ? filled(source.stream, { id: String(id) }) : null;
    const uri = publicAddress(source.link && address && publicAddress(address) ? valueAt(await readJson(address, fetchImpl, signal), source.link) : address);
    if (uri) return { uri, format: source.name };
  }
  return null;
}
