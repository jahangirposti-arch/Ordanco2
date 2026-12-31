/** How the songs of a playlist can be shown. `added` is the playlist's own order, which is also the order they were added in. */
export const playlistSorts = Object.freeze([
  { id: 'added', icon: 'list', title: 'Orden de la playlist' },
  { id: 'recent', icon: 'time-outline', title: 'Añadidas hace poco' },
  { id: 'title', icon: 'text-outline', title: 'Título' },
  { id: 'artist', icon: 'person-outline', title: 'Artista' },
]);
/** What the columns of a computer put them in order by (SongColumns.js), and how it is said. Each one also goes the other way round. */
const columns = { title: 'título', artist: 'artista', album: 'álbum', duration: 'duración' };
const otherWay = '-down';

/** @typedef {{ title?: string, artist?: string, album?: string, duration?: number }} Song */

/** An order in its two parts: what it goes by, and whether it goes the other way round. @param {string} sort */
export function sortParts(sort) {
  return sort.endsWith(otherWay) ? { field: sort.slice(0, -otherWay.length), down: true } : { field: sort, down: false };
}

/** Whether a playlist can be kept in this order. @param {unknown} sort @returns {sort is string} */
export function isPlaylistSort(sort) {
  return typeof sort === 'string' && (sort === 'recent' || Object.hasOwn(columns, sortParts(sort).field));
}

/** What a click on the column `field` changes the order to: to it, then the other way round, and then to the one there was. @param {string} sort @param {string} field @param {string} natural */
export function nextSort(sort, field, natural) {
  const now = sortParts(sort);
  return now.field !== field ? field : now.down ? natural : field + otherWay;
}

/** An order in words, for what comes after "Ordenar:". @param {string} sort */
export function sortTitle(sort) {
  const { field, down } = sortParts(sort);
  const named = playlistSorts.find(item => item.id === field)?.title ?? columns[/** @type {keyof typeof columns} */ (field)] ?? '';
  return named && named[0].toUpperCase() + named.slice(1) + (down ? ', al revés' : '');
}

const plain = (/** @type {unknown} */ text) => String(text ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
/** @type {(name: 'title' | 'artist' | 'album') => (a: Song, b: Song) => number} */
const byText = name => (a, b) => collator.compare(a[name] ?? '', b[name] ?? '');
const byTitle = byText('title');
/** @type {Record<string, (a: Song, b: Song) => number>} */
const compare = {
  title: byTitle,
  artist: (a, b) => byText('artist')(a, b) || byTitle(a, b),
  album: (a, b) => byText('album')(a, b) || byTitle(a, b),
  duration: (a, b) => (a.duration ?? 0) - (b.duration ?? 0),
};

/**
 * The songs of a playlist that have every word of `query` in their title, artist or album, in the order asked for. Those that do
 * not say what they are being put in order by go last, whichever way it goes.
 * @template {Song} T
 * @param {T[]} tracks @param {{ query?: string, sort?: string }} [view] @returns {T[]}
 */
export function playlistView(tracks, { query = '', sort = 'added' } = {}) {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const found = words.length ? tracks.filter(track => {
    const text = plain([track.title, track.artist, track.album].filter(Boolean).join(' '));
    return words.every(word => text.includes(word));
  }) : tracks;
  if (sort === 'recent') return [...found].reverse();
  const { field, down } = sortParts(sort);
  const order = compare[field];
  if (!order) return found;
  const name = /** @type {keyof Song} */ (field);
  return [...found].sort((a, b) => Number(!a[name]) - Number(!b[name]) || (down ? order(b, a) : order(a, b)));
}

/**
 * Where in the whole list a song goes when it is moved to a place among the ones in sight: the copies of a song and those still being
 * looked for are in the list and not on the page.
 * @param {string[]} ids @param {{ id: string }[]} shown @param {string} moving @param {number} index
 */
export function placeInList(ids, shown, moving, index) {
  const rest = ids.filter(id => id !== moving);
  const others = shown.filter(({ id }) => id !== moving);
  const next = others[Math.max(0, index)];
  return next ? rest.indexOf(next.id) : others.length ? rest.indexOf(others[others.length - 1].id) + 1 : 0;
}
