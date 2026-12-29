import { withRequestTimeout } from '../catalog/requestTimeout.js';
import { visitorIdentity } from './youtubeAudio.js';
import { isVideoId } from './youtubeData.js';
import { throughGate } from './youtubeGate.js';

/**
 * How much each moment of an upload is played again, which YouTube draws over the timeline of its web page. Only its web client is
 * told, in an answer some 75 KB long, so it is asked for the songs whose lyrics do not say where the chorus is.
 */
const webClient = Object.freeze({ name: 'WEB', id: 1, version: '2.20251201.01.00' });

/**
 * The moments in the answer, each with its heat from 0 to 1, or an empty list. It is read as text: only that list is worth parsing.
 * @param {string} text @returns {{ time: number, heat: number }[]}
 */
export function parseHeat(text) {
  const mark = text.indexOf('"MARKER_TYPE_HEATMAP"');
  const from = mark < 0 ? -1 : text.indexOf('"markers":[', mark);
  const to = from < 0 ? -1 : text.indexOf(']', from);
  if (to < 0) return [];
  try {
    return JSON.parse(text.slice(from + '"markers":'.length, to + 1))
      .map((/** @type {any} */ marker) => ({ time: Number(marker?.startMillis) / 1000, heat: Number(marker?.intensityScoreNormalized ?? 0) }))
      .filter((/** @type {{ time: number, heat: number }} */ { time, heat }) => Number.isFinite(time) && Number.isFinite(heat));
  } catch {
    return [];
  }
}

/** @param {string} videoId @param {{ signal?: AbortSignal, fetchImpl?: typeof fetch }} [options] */
export async function getMostReplayed(videoId, { signal, fetchImpl = fetch } = {}) {
  if (!isVideoId(videoId)) return [];
  return throughGate(() => withRequestTimeout(signal, 10_000, async deadline => {
    const visitorData = visitorIdentity();
    const response = await fetchImpl('https://www.youtube.com/youtubei/v1/next?prettyPrint=false', {
      method: 'POST',
      headers: { Accept: '*/*', 'Content-Type': 'application/json', 'X-Goog-Visitor-Id': visitorData, 'X-Youtube-Client-Name': String(webClient.id), 'X-Youtube-Client-Version': webClient.version },
      body: JSON.stringify({ context: { client: { clientName: webClient.name, clientVersion: webClient.version, hl: 'es', gl: 'ES', visitorData } }, videoId }),
      signal: deadline,
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return parseHeat(await response.text());
  }), { signal });
}
