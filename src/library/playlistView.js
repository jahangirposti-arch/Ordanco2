/** How the songs of a playlist can be shown. `added` is the playlist's own order, which is also the order they were added in. */
export const playlistSorts = Object.freeze([
  { id: 'added', icon: 'list', title: 'Orden de la playlist' },
  { id: 'recent', icon: 'clock', title: 'Añadidas hace poco' },
  { id: 'title', icon: 'type', title: 'Título' },
  { id: 'artist', icon: 'user', title: 'Artista' },
]);

const plain = text => String(text ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

/** The songs of a playlist that have every word of `query` in their title, artist or album, in the order asked for. */
export function playlistView(tracks, { query = '', sort = 'added' } = {}) {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const found = words.length ? tracks.filter(track => {
    const text = plain([track.title, track.artist, track.album].filter(Boolean).join(' '));
    return words.every(word => text.includes(word));
  }) : tracks;
  if (sort === 'recent') return [...found].reverse();
  if (sort === 'title') return [...found].sort((a, b) => collator.compare(a.title ?? '', b.title ?? ''));
  if (sort === 'artist') return [...found].sort((a, b) => collator.compare(a.artist ?? '', b.artist ?? '') || collator.compare(a.title ?? '', b.title ?? ''));
  return found;
}
