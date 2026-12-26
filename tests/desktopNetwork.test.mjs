import assert from 'node:assert/strict';
import test from 'node:test';
import { contentRange, parseRange, pieceEnd, rangeOf } from '../desktop/main/ranges.js';
import { proxied, publicUrl, streamed } from '../desktop/main/requests.js';

const page = 'app://ondarco';
const song = 'https://r1---sn-a.googlevideo.com/videoplayback?id=1';

test('the window can only ask for addresses of the web', () => {
  assert.equal(publicUrl('https://api.deezer.com/chart?limit=5'), 'https://api.deezer.com/chart?limit=5');
  for (const wrong of ['http://api.deezer.com/', 'file:///C:/a', 'https://localhost/', 'https://127.0.0.1/', 'https://192.168.1.1/', 'https://[::1]/', 'https://nas.local/',
    'https://me:secret@api.deezer.com/', 'nothing', null]) assert.equal(publicUrl(wrong), null, String(wrong));
});

test('a request goes out with what the app says of itself and without what belongs to a browser', async () => {
  let sent;
  const fetchImpl = async (url, init) => {
    sent = { url, ...init };
    return new Response('{"a":1}', { status: 201, headers: { 'content-type': 'application/json', 'content-encoding': 'gzip', 'content-length': '3', etag: 'x' } });
  };
  const asked = encodeURIComponent(JSON.stringify({ 'user-agent': 'Ondarco/1.0 (música)', origin: 'https://a.es', cookie: 'a=1', accept: 'application/json' }));
  const response = await proxied(new Request(page + '/net?u=' + encodeURIComponent('https://musicbrainz.org/ws/2'), { method: 'POST', body: 'hola', headers: { 'x-ondarco-headers': asked } }), fetchImpl);
  assert.equal(sent.url, 'https://musicbrainz.org/ws/2');
  assert.deepEqual(sent.headers, { 'user-agent': 'Ondarco/1.0 (música)', accept: 'application/json' });
  assert.equal(sent.credentials, 'omit');
  assert.equal(new TextDecoder().decode(sent.body), 'hola');
  assert.equal(response.status, 201);
  assert.equal(response.headers.get('etag'), 'x');
  assert.equal(response.headers.get('content-encoding'), null);
  assert.deepEqual(await response.json(), { a: 1 });
  assert.equal((await proxied(new Request(page + '/net?u=' + encodeURIComponent('http://127.0.0.1/')), fetchImpl)).status, 400);
  const empty = await proxied(new Request(page + '/net?u=' + encodeURIComponent('https://a.es/')), async () => new Response(null, { status: 204 }));
  assert.equal(empty.status, 204);
});

test('ranges are read as they are written', () => {
  assert.equal(parseRange(null), null);
  assert.equal(parseRange('bytes=-'), null);
  assert.deepEqual(parseRange('bytes=5-'), { start: 5 });
  assert.deepEqual(rangeOf(parseRange('bytes=-4'), 10), { start: 6, end: 9 });
  assert.deepEqual(rangeOf(null, 10), { start: 0, end: 9 });
  assert.equal(rangeOf(null, 0), null);
  assert.deepEqual(contentRange('bytes 5-9/20'), { start: 5, end: 9, size: 20 });
  assert.equal(contentRange('bytes 5-9/*'), null);
  assert.ok(pieceEnd(song, 0, false) < pieceEnd(song, 0, true));
  assert.equal(pieceEnd('https://example.org/a.mp3', 0, false), undefined);
  assert.equal(pieceEnd(song, 0, false, 99), 99);
});

/** A server with a song in it, which answers a part each time; `trouble` may answer in its place, by the number of the request. */
function server(size, trouble = {}) {
  const bytes = Uint8Array.from({ length: size }, (_, at) => at % 251);
  const asked = [];
  return {
    bytes, asked,
    async fetchImpl(url, { headers }) {
      asked.push(headers.Range);
      const failure = trouble[asked.length];
      const range = rangeOf(parseRange(headers.Range), size);
      if (typeof failure === 'function') return failure(range, bytes);
      if (failure) throw failure;
      return new Response(bytes.slice(range.start, range.end + 1), { status: 206, headers: { 'content-type': 'audio/mp4', 'content-range': `bytes ${range.start}-${range.end}/${size}` } });
    },
  };
}
const listen = (range, fetchImpl) => streamed(new Request(page + '/stream?' + new URLSearchParams({ u: song, a: 'Ondarco' }), range ? { headers: { range } } : {}), fetchImpl);
const bodyOf = async response => new Uint8Array(await response.arrayBuffer());

test('a song arrives whole though it is asked for in pieces', async () => {
  const { bytes, asked, fetchImpl } = server(4_000_000);
  const response = await listen(null, fetchImpl);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-length'), '4000000');
  assert.deepEqual(await bodyOf(response), bytes);
  assert.ok(asked.length > 2);
  const later = await listen('bytes=3900000-', fetchImpl);
  assert.equal(later.status, 206);
  assert.equal(later.headers.get('content-range'), 'bytes 3900000-3999999/4000000');
  assert.deepEqual(await bodyOf(later), bytes.slice(3_900_000));
});

test('a cut of the network is waited for, and the song goes on from the same byte', async () => {
  const cut = (range, bytes) => {
    let sent = false;
    return new Response(new ReadableStream({ pull(controller) {
      if (sent) controller.error(new TypeError('network'));
      else { sent = true; controller.enqueue(bytes.slice(range.start, range.start + 1000)); }
    } }, { highWaterMark: 0 }), { status: 206, headers: { 'content-range': `bytes ${range.start}-${range.end}/${bytes.length}` } });
  };
  const { bytes, asked, fetchImpl } = server(900_000, { 1: new TypeError('network'), 2: cut, 4: () => new Response(null, { status: 503 }) });
  assert.deepEqual(await bodyOf(await listen(null, fetchImpl)), bytes);
  assert.ok(asked[2].startsWith('bytes=1000-'));
});

test('a link that is over says so, and a broadcast has no length', async () => {
  const refused = await listen(null, async () => new Response('no', { status: 403 }));
  assert.equal(refused.status, 403);
  const { fetchImpl } = server(900_000, { 2: () => new Response(null, { status: 403 }) });
  await assert.rejects(bodyOf(await listen(null, fetchImpl)));
  const radio = await listen('bytes=0-', async () => new Response('sound', { status: 200, headers: { 'content-type': 'audio/aac' } }));
  assert.equal(radio.status, 200);
  assert.equal(radio.headers.get('content-length'), null);
  assert.equal(await radio.text(), 'sound');
});

test("YouTube's page has the name of the app, and nothing else is at that address", async () => {
  const { answerEmbed, embedOrigin, embedPage } = await import('../desktop/main/embed.js');
  const address = embedPage('<script>origin = "https://fm.folio.listener"</script>', 'https://fm.folio.listener');
  assert.ok(address.startsWith(embedOrigin + '/'));
  const ask = (url, method = 'GET') => answerEmbed(new Request(url, { method }));
  const page = ask(address);
  assert.equal(page.status, 200);
  assert.equal(await page.text(), `<script>origin = "${embedOrigin}"</script>`);
  for (const [url, method] of [[embedOrigin + '/'], [embedOrigin + '/other'], ['http://example.org' + new URL(address).pathname], [address, 'POST']]) assert.equal(ask(url, method).status, 404, url);
  for (let at = 0; at < 4; at++) embedPage('', 'x');
  assert.equal(ask(address).status, 404);
});
