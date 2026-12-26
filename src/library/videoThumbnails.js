// Video stills come as 4:3 frames with black bands above and below a 16:9 picture (hqdefault, sddefault, default).
// The widescreen stills of the same video have no bands: cropped to a square, they fill the cover.
const still = /^https:\/\/i\d?\.ytimg\.com\/vi(?:_webp)?\/([\w-]{11})\/[^/?#]+/;

/**
 * The widescreen stills to try before a banded video still, largest first; [] for any other image.
 * @param {string | undefined} url
 * @param {boolean} [large] the 1280 px still first, for covers shown large; else the 320 px one first
 * @returns {string[]}
 */
export function widescreenStills(url, large = false) {
  if (typeof url !== 'string') return [];
  const match = url.match(still);
  if (!match) return [];
  if (/\/(?:hq720|mqdefault|maxresdefault)\.\w+/.test(url)) return [];
  const id = match[1];
  const hd = `https://i.ytimg.com/vi/${id}/hq720.jpg`;
  const small = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
  return large ? [hd, small] : [small, hd];
}

/**
 * The cover links in order, each banded video still preceded by its widescreen stills (the banded one stays last,
 * in case a video has none).
 * @param {string[]} urls
 * @param {boolean} [large]
 * @returns {string[]}
 */
export function withoutBands(urls, large = false) {
  return [...new Set(urls.flatMap(url => [...widescreenStills(url, large), url]))];
}

/**
 * The cover links of a picture shown at the best quality there is: the original of YouTube Music's resizable images (a
 * size over the original's serves the original) and the largest stills of a video come first, and the links as given
 * stay behind them in case those do not exist.
 * @param {string[]} urls largest first
 * @returns {string[]}
 */
export function fullResolution(urls) {
  return [...new Set([...urls.flatMap(url => {
    const id = url.match(still)?.[1];
    if (id) return ['maxresdefault', 'hq720'].map(name => `https://i.ytimg.com/vi/${id}/${name}.jpg`);
    return /^https:\/\/[\w.-]+\.(?:googleusercontent|ggpht)\.com\//.test(url) && /=[ws]\d+[^/]*$/.test(url)
      ? [url.replace(/=[ws]\d+[^/]*$/, '=w3000-h3000-l90-rj')] : [];
  }), ...withoutBands(urls, true)])];
}

/**
 * Whether a cover is a still from a video. Music videos are often shot wider than 16:9 and letterboxed inside the
 * frame, so the large cover crops a little closer to keep the bands out.
 * @param {string | undefined} url
 */
export function isVideoStill(url) {
  return typeof url === 'string' && still.test(url);
}

/** @typedef {{ artworkUrl?: string, artworkUrls?: string[], artworkLargeUrls?: string[], thumbnailUrl?: string, thumbnailUrls?: string[], album?: string, albumId?: string }} Covered */

/**
 * The same song with the cover it was known by, when what comes now has only a still of its video. An album lists some of its
 * songs by their music video: the album page gives them its cover, and whatever asks for that video later (a radio, the
 * details of the library) gets the still.
 * @template {Covered} T
 * @param {T} track the song as it comes now @param {Covered | null | undefined} known the same one, as it was known
 * @returns {T}
 */
export function keepCover(track, known) {
  if (!known?.artworkUrl || isVideoStill(known.artworkUrl) || (track.artworkUrl && !isVideoStill(track.artworkUrl))) return track;
  const { artworkUrl, artworkUrls, artworkLargeUrls, thumbnailUrl, thumbnailUrls } = known;
  return { ...track, artworkUrl, artworkUrls, artworkLargeUrls, thumbnailUrl, thumbnailUrls,
    album: track.album ?? known.album, albumId: track.albumId ?? known.albumId };
}
