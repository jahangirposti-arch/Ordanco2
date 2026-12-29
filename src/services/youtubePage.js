/**
 * The page of results of YouTube, as a browser gets it, for when the internal requests of YouTube Music stop answering: it
 * carries its own data, and its videos are found by their name wherever they are.
 */
const opening = /ytInitialData"?\]?\s*=\s*/;

/** The first JSON object of `text` from `from` on, read to its last brace. @param {string} text @param {number} from */
function objectAt(text, from) {
  const start = text.indexOf('{', from);
  if (start === -1) return null;
  // The end of its script is the end of the object: a brace inside a title would not be one.
  const end = text.indexOf('</script>', start);
  const body = text.slice(start, end === -1 ? undefined : end).trimEnd();
  const last = body.lastIndexOf('}');
  try { return JSON.parse(body.slice(0, last + 1)); } catch { return null; }
}

/** @param {any} node @param {any[]} found */
function videosIn(node, found) {
  if (Array.isArray(node)) {
    for (const item of node) videosIn(item, found);
  } else if (node && typeof node === 'object') {
    for (const name of Object.keys(node)) {
      if (name === 'videoRenderer') found.push(node[name]);
      else videosIn(node[name], found);
    }
  }
  return found;
}

/** The videos of a page of results, without what is on the air: each as YouTube describes it. @param {string} html @returns {any[]} */
export function readResultsPage(html) {
  const mark = opening.exec(html);
  const data = mark ? objectAt(html, mark.index + mark[0].length) : null;
  return data ? videosIn(data, []).filter(video => video?.videoId && video.lengthText) : [];
}
