/**
 * For the listener there is one catalogue, whoever answers behind it: what a service writes of itself in the texts of a playlist or a
 * shelf is left out. Songs, albums and artists keep their names, which are their own.
 */
const services = 'you ?tube(?: ?music)?|audius|deezer|spotify|apple music|amazon music|sound ?cloud|itunes|musicbrainz';
const named = new RegExp(`\\b(?:${services})\\b`, 'i');
// With what joins it to the rest: "Éxitos de X", "Pop | X", "X playlist".
const mention = new RegExp(`(?:\\s*[-–—|·•:,/+]\\s*)?(?:\\s*\\b(?:en|de|on|from|by|for|in|of|via|para)\\s+)?\\b(?:${services})\\b(?:['’]s\\b)?(?:\\s+playlists?\\b)?`, 'gi');

/** Who made a playlist, unless it was a service. @param {string | undefined} name */
export const ownerName = name => (name && named.test(name) ? undefined : name);

/** The title of a playlist or of a shelf. @param {string} title */
export function plainTitle(title) {
  if (!named.test(title ?? '')) return title;
  const left = title.replace(mention, ' ').replace(/\(\s*\)|\[\s*\]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–—|·•:,/+.]+|[\s\-–—|·•:,/+.]+$/g, '');
  return left || 'Playlist';
}

/** What is said of a playlist, without the sentences that name a service. @param {string} text */
export function plainAbout(text) {
  if (!named.test(text ?? '')) return text;
  return text.split(/(?<=[.!?…])\s+|\n+/).filter(sentence => !named.test(sentence)).join(' ').trim();
}

/**
 * How many hear or follow an artist, said in one way whoever counts them. `bare` is what is counted when the text is only the amount.
 * @param {string | undefined} text @param {'seguidores' | 'oyentes al mes'} [bare]
 */
export function audienceText(text, bare = 'oyentes al mes') {
  const amount = /^\d[\d.,]*(?:\s?(?:mil|M|K|millones))?(?=\s|$)/.exec(text ?? '')?.[0];
  if (!text || !amount) return text;
  const people = /suscri|subscri|fans?\b|seguidor/i.test(text) ? 'seguidores' : /mensual|al mes|monthly|oyente|listener/i.test(text) ? 'oyentes al mes' : bare;
  return `${amount}${/M|millones/.test(amount) ? ' de' : ''} ${people}`;
}
