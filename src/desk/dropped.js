/**
 * The files that come into the window, by what is done with each: the music goes to the library, a picture is a cover or a code,
 * and a list of songs becomes a playlist.
 * @typedef {{ uri: string, name: string, size?: number, mimeType?: string }} Asset
 */
const kinds = { music: /\.(?:mp3|m4a|aac|wav|flac)$/i, pictures: /\.(?:jpe?g|png|webp)$/i, lists: /\.(?:csv|txt|m3u8?)$/i };

/** @param {Asset[]} assets @returns {{ music: Asset[], pictures: Asset[], lists: Asset[], others: Asset[] }} */
export function sortDropped(assets) {
  /** @type {{ music: Asset[], pictures: Asset[], lists: Asset[], others: Asset[] }} */
  const found = { music: [], pictures: [], lists: [], others: [] };
  for (const asset of assets) {
    const kind = Object.entries(kinds).find(([, pattern]) => pattern.test(asset.name))?.[0] ?? 'others';
    found[/** @type {keyof typeof found} */ (kind)].push(asset);
  }
  return found;
}

/** The name of a file as that of a playlist. @param {string} name */
export const listName = name => name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Playlist importada';

/** The address in what a program hands over with a link, which can come with notes. @param {string} text */
export const firstLink = text => text.split(/\r?\n/).map(line => line.trim()).find(line => line && !line.startsWith('#')) ?? '';
