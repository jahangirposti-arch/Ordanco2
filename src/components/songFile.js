/**
 * What there is to say of a song under its name: one line with what everybody asks, and the rest for whoever looks for it.
 *
 * @typedef {{ releaseDate?: string, album?: string, label?: string, genres?: string[], tempo?: number, isrc?: string }} Facts
 * @typedef {{ firstReleaseYear?: number, isrc?: string }} Record
 * @typedef {{ title: string, album?: string, year?: number, releaseYear?: number, genre?: string, genres?: string[], contributors?: string[], isrc?: string,
 *   license?: string, copyright?: string, recordingCopyright?: string }} Entry
 */

const dayFormat = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthFormat = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric', timeZone: 'UTC' });
// An album with a name as long as this has a line for itself: the year and the length would go on alone under it.
const long = 32;
const same = (/** @type {string | undefined} */ a, /** @type {string | undefined} */ b) => a?.trim().toLowerCase() === b?.trim().toLowerCase();

/** When something came out, as it is said: of an old one only the month may be known, or the year. @param {string} date "1959-08-17", "1959-08" or "1959" */
export function releaseDay(date) {
  if (date.length < 7) return date;
  return date.length < 10 ? monthFormat.format(new Date(`${date.slice(0, 7)}-01`)) : dayFormat.format(new Date(date));
}

/**
 * @param {Entry} entry @param {{ facts?: Facts | null, record?: Record | null, length?: string, format?: string, code?: string }} [known] `length` is how long it is
 *   as it is said, `format` what sounds of it, and `code` the one its catalogue gives it
 * @returns {{ line: string, details: Array<[string, string]> }} `line` is two of them when the name of the album is a long one
 */
export function songFile(entry, { facts, record, length, format, code } = {}) {
  const released = facts?.releaseDate;
  const year = released ? Number(released.slice(0, 4)) : entry.releaseYear ?? entry.year;
  const first = record?.firstReleaseYear;
  const album = entry.album ?? facts?.album;
  const genre = entry.genre ?? (entry.genres?.length ? entry.genres : facts?.genres)?.join(', ');
  /** @type {Array<[string, string | number | undefined | null]>} */
  const details = [
    // The year alone is said already, under the name.
    ['Publicación', released ? releaseDay(released) : undefined],
    // Of a song that came out before the record it is in here.
    ['Primera vez', first && !(year && first >= year) ? first : undefined],
    ['Con', entry.contributors?.join(', ')],
    ['Sello', facts?.label],
    ['Género', genre],
    ['Tempo', facts?.tempo ? `${facts.tempo} por minuto` : undefined],
    ['Formato', format],
    ['ISRC', entry.isrc ?? facts?.isrc ?? record?.isrc],
    ['Código', code],
    ['Licencia', entry.license],
    ['Derechos', entry.copyright],
    ['Fonograma', entry.recordingCopyright],
  ];
  // A single is called as its song.
  const from = same(album, entry.title) ? undefined : album;
  const when = [year, length].filter(Boolean).join(' · ');
  return {
    line: [from, when].filter(Boolean).join((from?.length ?? 0) > long ? '\n' : ' · '),
    details: details.flatMap(([label, value]) => (value ? [/** @type {[string, string]} */ ([label, String(value)])] : [])),
  };
}

// More than these in one thing are read as a paragraph: a line for each musician of an orchestra would be a page of its own.
const apart = 6;

/** Whether each of the people who did one thing goes in a line of their own. @param {unknown[]} people */
export const oneByOne = people => people.length <= apart;
