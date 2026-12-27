const step = 60;

/**
 * The pictures of an artist for a place of this size, best first. YouTube Music cuts any of its images to the shape it is asked for, around
 * the face; sizes go by steps, so that the same picture serves places that are nearly the same.
 * @param {{ artworkLargeUrls?: string[], artworkUrls?: string[], artworkUrl?: string }} artist
 * @param {number} width @param {number} height @param {number} [density] the pixels of a point
 * @returns {string[]}
 */
export function pictureAt(artist, width, height, density = 1) {
  const urls = /** @type {string[]} */ ([...artist.artworkUrls ?? [], artist.artworkUrl, ...artist.artworkLargeUrls ?? []].filter(Boolean));
  const across = Math.min(1200, Math.max(1, Math.ceil(width * density / step)) * step);
  const down = Math.min(1500, Math.round(across * height / width));
  const cut = urls.filter(url => /googleusercontent\.com\/[^?]*=w\d+-h\d+[^/]*$/.test(url)).map(url => url.replace(/=w\d+-h\d+[^/]*$/, `=w${across}-h${down}-p-l90-rj`));
  return [...new Set([...cut, ...urls])];
}
