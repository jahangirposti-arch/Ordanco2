/**
 * The artist credit of a YouTube Music song, without what YouTube Music lists after it in the same row: play or
 * view counts ("540 M reproducciones", "1,2 M de visualizaciones", "3.4M plays") and the album that follows them.
 * Album pages and artists' popular songs put those in their own columns, which once ran into the credit as
 * "Bad Bunny540 M reproducciones" or "KAROL G2363 M reproduccionesTropicoqueta".
 *
 * @param {unknown} credit
 * @returns {string}
 */
export function cleanYouTubeCredit(credit) {
  const text = typeof credit === 'string' ? credit : '';
  const count = /\s*\d[\d.,\s]*(?:\s*(?:k|K|M|B|mil|mill\.?|millones|bill\.?))?\s*(?:de\s+)?(?:reproducciones|reproducción|visualizaciones|visualización|views?|plays?|escuchas)/i.exec(text);
  const cut = count ? text.slice(0, count.index) : text;
  const cleaned = cut.replace(/\s*[•·|]\s*$/, '').trim() || text.trim();
  // The catalog's own editorial lists are credited to the app: the source is never named in the interface.
  return /^youtube(?:\s+music)?$/i.test(cleaned) ? editorialCredit : cleaned;
}

/** Who the catalog's editorial playlists and mixes are shown as coming from. */
export const editorialCredit = 'Ondarco';

/**
 * The first artist of a credit such as "Quevedo y Elvis Crespo" or "KAROL G, Judeline y rusowsky".
 *
 * @param {unknown} credit
 * @returns {string}
 */
export function firstCredit(credit) {
  const text = typeof credit === 'string' ? credit : '';
  return text.split(/\s*(?:,|&|\s+y\s+|\s+x\s+|\bfeat\.?|\bft\.?|\bcon\s)\s*/i)[0] || text;
}
