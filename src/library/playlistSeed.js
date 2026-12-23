/**
 * The songs a new playlist starts with: any mix of the listener's own sources, cut to a size and put in an order.
 * Pure, so the sheet can preview the result as the choices change.
 */

/** Where the first songs can come from. `id` names a pool the caller passes in. */
export const seedSources = [
  { id: 'favorites', title: 'Favoritas', icon: 'heart' },
  { id: 'recent', title: 'Recientes', icon: 'clock' },
  { id: 'replay', title: 'En bucle', icon: 'repeat' },
  { id: 'daily', title: 'Mix del día', icon: 'sun' },
  { id: 'weekly', title: 'Descubrimiento semanal', icon: 'compass' },
  { id: 'queue', title: 'La cola', icon: 'list' },
  { id: 'device', title: 'Archivos', icon: 'folder' },
];

export const seedLimits = [
  { id: '25', label: '25' }, { id: '50', label: '50' }, { id: '100', label: '100' }, { id: 'all', label: 'Todas' },
];

export const seedOrders = [
  { id: 'original', label: 'Como vienen' }, { id: 'shuffle', label: 'Aleatorio' },
  { id: 'title', label: 'Título' }, { id: 'artist', label: 'Artista' },
];

export function songCount(count) {
  return count === 1 ? '1 canción' : `${count} canciones`;
}

const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

/**
 * The chosen sources in the order they were chosen, each song once, cut to `limit` and then put in `order`.
 * @param {Record<string, any[]>} pools
 * @param {{sources?: string[], limit?: string, order?: string, random?: () => number}} [choice]
 */
export function buildPlaylistSeed(pools, { sources = [], limit = 'all', order = 'original', random = Math.random } = {}) {
  const seen = new Set();
  let tracks = [];
  for (const source of sources) {
    for (const track of pools?.[source] ?? []) {
      if (!track?.id || seen.has(track.id)) continue;
      seen.add(track.id);
      tracks.push(track);
    }
  }
  if (limit !== 'all') tracks = tracks.slice(0, Number(limit));
  if (order === 'shuffle') {
    for (let index = tracks.length - 1; index > 0; index--) {
      const other = Math.floor(random() * (index + 1));
      [tracks[index], tracks[other]] = [tracks[other], tracks[index]];
    }
  } else if (order === 'title') {
    tracks.sort((a, b) => collator.compare(a.title ?? '', b.title ?? ''));
  } else if (order === 'artist') {
    tracks.sort((a, b) => collator.compare(a.artist ?? '', b.artist ?? '') || collator.compare(a.title ?? '', b.title ?? ''));
  }
  return tracks;
}
