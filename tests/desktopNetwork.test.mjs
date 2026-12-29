import assert from 'node:assert/strict';
import test from 'node:test';
import { contentRange, parseRange, pieceEnd, rangeOf } from '../desktop/main/ranges.js';
import { leavesHome, proxied, publicUrl, streamed } from '../desktop/main/requests.js';

const page = 'app://ondarco';
const song = 'https://r1---sn-a.googlevideo.com/videoplayback?id=1';

test('the window can only ask for addresses of the web', () => {
  assert.equal(publicUrl('https://api.deezer.com/chart?limit=5'), 'https://api.deezer.com/chart?limit=5');
  for (const wrong of ['http://api.deezer.com/', 'file:///C:/a', 'https://localhost/', 'https://127.0.0.1/', 'https://192.168.1.1/', 'https://[::1]/', 'https://nas.local/',
    'https://localhost./', 'https://nas.local./', 'https://router.lan/', 'https://[::ffff:192.168.1.1]/', 'https://8.8.8.8/',
    'https://me:secret@api.deezer.com/', 'nothing', null]) assert.equal(publicUrl(wrong), null, String(wrong));
});

test('an answer that sends elsewhere does not reach what the listener has at home', () => {
  for (const home of ['http://192.168.1.1/admin', 'http://127.0.0.1:47613/', 'http://2130706433/', 'http://0x7f.1/', 'http://10.0.0.2/', 'http://172.20.0.1/', 'http://169.254.169.254/latest',
    'http://100.100.1.1/', 'http://[::1]/', 'http://[fe80::1]/', 'http://[fd12::1]/', 'http://[::ffff:10.0.0.1]/', 'http://nas/', 'http://LOCALHOST/', 'http://printer.local/', 'not an address']) {
    assert.equal(leavesHome(home), false, home);
  }
  // Many a station of the radio is at a number, and without https.
  for (const away of ['http://185.33.21.112:8000/stream', 'https://api.deezer.com/', 'http://172.15.0.1/', 'http://100.128.0.1/', 'http://[2a00:1450:4003::200e]/', 'http://fm.folio.listener/x',
    'https://localhost.example.org/']) assert.equal(leavesHome(away), true, away);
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

test('a server that answers with nothing is waited for, and not asked without rest', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let asked = 0;
  const size = 900_000;
  const nothing = async (_, { headers }) => {
    asked++;
    const { start } = parseRange(headers.Range);
    return new Response(new Uint8Array(asked === 1 ? 1000 : 0), { status: 206, headers: { 'content-range': `bytes ${start}-${size - 1}/${size}` } });
  };
  const reading = bodyOf(await listen(null, nothing));
  let over = false;
  const ended = assert.rejects(reading, /Sin datos/).then(() => { over = true; });
  for (let at = 0; at < 200; at++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(asked, 2, 'it waits before asking again');
  for (let at = 0; at < 40 && !over; at++) {
    t.mock.timers.tick(15_000);
    for (let turn = 0; turn < 20; turn++) await new Promise(resolve => setImmediate(resolve));
  }
  await ended;
  assert.ok(asked < 10, String(asked));
});

test('a piece that starts at another byte is not taken for the one that was asked for', async () => {
  const { fetchImpl } = server(4_000_000, { 2: (_, bytes) => new Response(bytes.slice(0, 1000), { status: 206, headers: { 'content-range': 'bytes 0-999/4000000' } }) });
  await assert.rejects(bodyOf(await listen(null, fetchImpl)));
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
