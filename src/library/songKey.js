/** The words of a name, without accents, marks or case. @param {unknown} value */
export function words(value) {
  return String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/['’‘`´]/g, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const nobody = new Set(['', 'tu musica', 'unknown', 'unknown artist', 'desconocido', 'artista desconocido', 'various artists', 'varios artistas']);

/** What stands where an artist should be, and is none. @param {unknown} name */
export const isNobody = name => nobody.has(words(name));

/** The title without notes: "Yellow (2000 remaster)", "Yellow - Live" and "Yellow" read "yellow". @param {unknown} title */
export function titleWords(title) {
  return words(String(title ?? '').replace(/\s*[([][^)\]]*[)\]]/g, ' ').replace(/\s[-–—]\s.*$/, ''));
}

/** The song regardless of recording, so two recordings of one song never both reach the queue. @param {{ title?: string, artist?: string, primaryArtist?: string } | null | undefined} track */
export function songKey(track) {
  const title = titleWords(track?.title);
  const artist = words(track?.primaryArtist || String(track?.artist ?? '').split(/\s*(?:&|,|\bfeat\.?|\bft\.?|\bx\b)\s*/i)[0]);
  return title && artist ? artist + '|' + title : '';
}
