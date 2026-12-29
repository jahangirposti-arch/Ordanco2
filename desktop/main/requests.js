import { contentRange, parseRange, pieceEnd } from './ranges.js';

/**
 * What the window asks of the network goes through here. A page may not say who it is to a catalogue (User-Agent) nor read
 * the answer of one that does not expect web pages; the app on a phone may, and this is the same app.
 */
const headersName = 'x-ondarco-headers';
// They belong to the connection of the window with this process, or to a browser.
const apart = /^(?:host|origin|referer|cookie|connection|content-length|accept-encoding|sec-.*|x-ondarco-.*)$/i;
// They speak of the body as it came through the network: what is handed over is already open.
const spent = new Set(['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie', 'alt-svc', 'strict-transport-security']);
const pauses = [400, 1200, 3000, 6000, 10_000, 15_000];

const later = (ms, signal) => new Promise((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
});

/** Asks again, twice, when there was no answer at all: a connection that is changing over. */
async function patiently(ask, signal) {
  for (let at = 0; ; at++) {
    try {
      return await ask();
    } catch (error) {
      if (signal.aborted || at === 2) throw error;
      await later(pauses[at], signal);
    }
  }
}

const homeAddress = /^(?:0|10|127)\.|^169\.254\.|^172\.(?:1[6-9]|2\d|3[01])\.|^192\.168\.|^100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./;
const homeName = /(?:^|\.)(?:local|internal|localhost|home|lan)$/;

/** Whether a host, as `URL` writes it, is this computer or something of its own network: a router, a printer. @param {string} hostname */
export function isHome(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$|\.$/g, '');
  // An address of the old kind inside one of the new.
  const [, high, low] = /^::(?:ffff:)?([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(host) ?? [];
  if (high) return homeAddress.test([parseInt(high, 16) >> 8, parseInt(high, 16) & 255, parseInt(low, 16) >> 8, parseInt(low, 16) & 255].join('.'));
  if (host.includes(':')) return /^::1?$|^f[cd]|^fe[89ab]/.test(host);
  return !host.includes('.') || homeAddress.test(host) || homeName.test(host);
}

/** An address of the network that can be asked for: https, by its name, and nothing of this computer or its network. */
export function publicUrl(value) {
  let url;
  try { url = new URL(value); } catch { return null; }
  const { protocol, hostname, username, password } = url;
  if (protocol !== 'https:' || username || password || isHome(hostname) || /^[\d.]+$|^\[/.test(hostname)) return null;
  return url.href;
}

/**
 * A server may answer that something is somewhere else, and that place is not looked at by `publicUrl`: it could be the router of
 * the listener. Said to Electron for every request of the app, it holds for those too. @param {string} address
 */
export function leavesHome(address) {
  try { return !isHome(new URL(address).hostname); } catch { return false; }
}

/** @param {(input: string, init?: object) => Promise<Response>} fetchImpl */
export async function proxied(request, fetchImpl) {
  const target = publicUrl(new URL(request.url).searchParams.get('u'));
  if (!target) return new Response(null, { status: 400 });
  let asked = {};
  try { asked = JSON.parse(decodeURIComponent(request.headers.get(headersName) ?? '%7B%7D')); } catch { /* It goes without them. */ }
  const headers = Object.fromEntries(Object.entries(asked).filter(([name]) => !apart.test(name)));
  const hasBody = !['GET', 'HEAD'].includes(request.method);
  const response = await fetchImpl(target, {
    method: request.method, headers, credentials: 'omit', signal: request.signal,
    ...(hasBody ? { body: await request.arrayBuffer() } : {}), ...(asked['cache-control'] === 'no-cache' ? { cache: 'no-store' } : {}),
  });
  const answer = new Headers();
  response.headers.forEach((value, name) => { if (!spent.has(name)) answer.append(name, value); });
  const empty = [101, 204, 205, 304].includes(response.status) || request.method === 'HEAD';
  return new Response(empty ? null : response.body, { status: response.status, statusText: response.statusText, headers: answer });
}

/**
 * The sound of a song, for the player of the window. It is asked for in the pieces its server answers well, and a cut of
 * the network is waited for from the byte where it was, so the song goes on by itself when the connection is back.
 * @param {(input: string, init?: object) => Promise<Response>} fetchImpl
 */
export async function streamed(request, fetchImpl) {
  const { searchParams } = new URL(request.url);
  const target = publicUrl(searchParams.get('u'));
  if (!target) return new Response(null, { status: 400 });
  const agent = searchParams.get('a');
  const range = parseRange(request.headers.get('range'));
  const abort = new AbortController();
  const stop = () => abort.abort();
  request.signal?.addEventListener('abort', stop, { once: true });
  const ask = (from, begun, last) => {
    const end = pieceEnd(target, from, begun, last);
    return fetchImpl(target, { credentials: 'omit', signal: abort.signal, cache: 'no-store',
      headers: { ...(agent ? { 'User-Agent': agent } : {}), Accept: '*/*', Range: `bytes=${from}-${end ?? ''}` } });
  };

  // A player only counts from the end of what it knows the size of, and then it can say the byte.
  let position = Math.max(0, range?.start ?? 0);
  let response = await patiently(() => ask(position, position > 0, range?.end), abort.signal);
  const part = response.status === 206 ? contentRange(response.headers.get('content-range')) : null;
  const headers = { 'Content-Type': response.headers.get('content-type') ?? 'audio/mpeg', 'Cache-Control': 'no-store' };
  // A broadcast has no end and no pieces.
  if (!part) {
    const length = response.headers.get('content-length');
    if (length && response.ok) headers['Content-Length'] = length;
    return new Response(response.ok ? response.body : null, { status: response.ok ? 200 : response.status, headers });
  }

  const last = Math.min(part.size - 1, range?.end ?? part.size - 1);
  let reader = response.body.getReader();
  // Whether what is being read has given anything: a server that answers with nothing, once and again, is one that fails.
  let gave = false;
  let failures = 0;
  const body = new ReadableStream({
    async pull(controller) {
      for (;;) {
        try {
          if (!reader) {
            response = await ask(position, true, last);
            if (response.status >= 500 || response.status === 429) {
              response.body?.cancel().catch(() => {});
              throw new Error('HTTP ' + response.status);
            }
            // A link that is refused half way is over (it expired, or belongs to another connection), and one that starts again
            // from the first byte cannot go on from this one.
            const start = contentRange(response.headers.get('content-range'))?.start ?? position;
            if (response.status !== 206 || start !== position) {
              response.body?.cancel().catch(() => {});
              controller.error(new Error('HTTP ' + response.status));
              return;
            }
            reader = response.body.getReader();
            gave = false;
          }
          const { done, value } = await reader.read();
          if (value?.length) {
            gave = true;
            failures = 0;
            const bytes = value.length > last - position + 1 ? value.subarray(0, last - position + 1) : value;
            position += bytes.length;
            controller.enqueue(bytes);
            if (position > last) { reader.cancel().catch(() => {}); controller.close(); }
            return;
          }
          if (done && !gave) throw new Error('Sin datos');
          if (done) reader = null;
        } catch (error) {
          if (abort.signal.aborted) return;
          reader = null;
          if (failures >= pauses.length) { controller.error(error); return; }
          await later(pauses[failures++], abort.signal).catch(() => {});
          if (abort.signal.aborted) return;
        }
      }
    },
    cancel() { stop(); },
  }, { highWaterMark: 0 });
  headers['Accept-Ranges'] = 'bytes';
  headers['Content-Length'] = String(last - position + 1);
  if (range) headers['Content-Range'] = `bytes ${position}-${last}/${part.size}`;
  return new Response(body, { status: range ? 206 : 200, headers });
}
