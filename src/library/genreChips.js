/**
 * The catalog's genre chips that match what the listener plays most. Genres come from the listening history (often
 * MusicBrainz tags, in English); chips come from the catalog's Home in Spanish, so both are reduced to plain words
 * and a few names are translated.
 */
const translations = new Map([
  ['electronic', 'electronica'], ['electro', 'electronica'], ['edm', 'electronica'], ['house', 'electronica'], ['techno', 'electronica'],
  ['latin', 'latin'], ['latino', 'latin'], ['latina', 'latin'], ['urbano latino', 'reggaeton'], ['reggaeton', 'reggaeton'],
  ['hip hop', 'hip hop'], ['hiphop', 'hip hop'], ['rap', 'hip hop'], ['trap', 'hip hop'],
  ['classical', 'clasica'], ['clasica', 'clasica'], ['r b', 'r b'], ['rnb', 'r b'], ['soul', 'r b'],
  ['heavy metal', 'metal'], ['alternative', 'indie'], ['alternativa', 'indie'], ['indie rock', 'indie'],
  ['singer songwriter', 'cantautor'], ['flamenco', 'flamenco'], ['k pop', 'k pop'], ['kpop', 'k pop'],
]);
const known = new Set(translations.values());

/** @param {unknown} value */
export function plainWords(value) {
  return String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** @param {string} words */
function canonical(words) {
  if (translations.has(words)) return /** @type {string} */ (translations.get(words));
  for (const [name, genre] of translations) if (words.includes(name)) return genre;
  return words;
}

/**
 * @param {string} chipTitle
 * @param {string} genre
 */
export function genreMatchesChip(chipTitle, genre) {
  const chip = plainWords(chipTitle);
  const wanted = plainWords(genre);
  if (!chip || !wanted) return false;
  const a = canonical(chip);
  const b = canonical(wanted);
  if (a === b) return true;
  // Named genres must match by name: "k-pop" is not "pop".
  if (known.has(a) || known.has(b)) return false;
  const chipWords = chip.split(' ');
  return chipWords.includes(b) || wanted.split(' ').includes(a) || chipWords.some(word => word.length > 3 && b.startsWith(word));
}

/**
 * Up to `limit` chips for the listener's top genres, in order of listening, each once.
 * @param {{ title: string, params: string }[]} chips
 * @param {{ name: string }[]} genres ranked, most listened first
 */
export function chipsForGenres(chips, genres, limit = 2) {
  /** @type {{ chip: { title: string, params: string }, genre: string }[]} */
  const found = [];
  for (const { name } of genres) {
    const chip = chips.find(item => item?.params && genreMatchesChip(item.title, name) && !found.some(entry => entry.chip.params === item.params));
    if (chip) found.push({ chip, genre: name });
    if (found.length >= limit) break;
  }
  return found;
}
