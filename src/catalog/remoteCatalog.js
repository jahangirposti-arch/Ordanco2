import { keepCover } from '../library/videoThumbnails.js';

/** @param {unknown} id */
export function remoteCatalogId(id) {
  if (typeof id !== 'string') return null;
  if (/^audius:[a-z0-9]{1,64}$/i.test(id)) return 'audius';
  // Keep stable references to catalogs Ondarco no longer uses (Wikimedia Commons, Jamendo, Internet
  // Archive, Free Music Archive), so saved songs show as unavailable instead of disappearing.
  if (/^(?:commons|jamendo):[1-9]\d{0,11}$/.test(id)) return 'retired';
  if (/^(?:archive|fma):[A-Za-z0-9._-]{1,128}:[a-f0-9]{32}$/.test(id)) return 'retired';
  if (/^radio:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) return 'radio';
  if (/^youtube:[\w-]{11}$/.test(id)) return 'youtube';
  if (/^deezer:\d{1,15}$/.test(id)) return 'deezer';
  return null;
}

/** @param {string} id */
export function remoteCatalogName(id) {
  switch (remoteCatalogId(id)) {
    case 'retired': return 'Catálogo retirado';
    case 'radio': return 'Radio';
    case 'youtube': return 'Catálogo';
    case 'deezer': return 'Deezer';
    default: return 'Audius';
  }
}

/** @param {string} id @param {boolean} pending */
export function remotePlaceholder(id, pending) {
  const name = remoteCatalogName(id);
  const providerId = remoteCatalogId(id);
  const waiting = pending && providerId !== 'retired';
  const station = providerId === 'radio';
  return {
    id, providerId: providerId ?? undefined, artist: name,
    ...(station ? { live: true, kind: 'station' } : {}),
    title: station ? (waiting ? 'Emisora de radio' : 'Emisora no disponible') : waiting ? `Pista de ${name}` : 'Pista no disponible',
    metadataPending: waiting,
    availability: waiting ? 'unknown' : 'unavailable',
    isPlayable: waiting ? undefined : false,
  };
}

/**
 * A song of a restored session: as the catalog returns it now; when it does not answer, as the library remembers it, so
 * the song you left half way keeps its title and cover without a connection; and a placeholder when nobody knows it. A song
 * left with the cover of its album comes back with it.
 * @template {import('../library/videoThumbnails.js').Covered & { id: string, title?: string, metadataPending?: boolean }} T
 * @param {string} id @param {T | undefined} remote @param {T | undefined} known @param {boolean} pending
 */
export function restoredTrack(id, remote, known, pending) {
  if (remote && !remote.metadataPending) return keepCover(remote, known);
  return known?.title ? known : remote ?? remotePlaceholder(id, pending);
}
