import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { attachLifeline, detachLifeline, hasLifeline, lifeline, lifelineAddresses, onLifeline, publicAddress, readLifeline, refreshLifeline } from '../src/services/lifeline.js';

const storage = (kept = {}) => ({ kept, getItem: async key => kept[key] ?? null, setItem: async (key, value) => { kept[key] = value; } });
const answer = body => ({ ok: true, status: 200, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
const settle = () => new Promise(resolve => setTimeout(resolve, 20));
const file = { schema: 1, notice: null, youtube: { off: false, music: null, audio: null }, sources: [], addresses: [] };
const source = { id: 'sitio', name: 'Un sitio', search: 'https://api.ejemplo.org/songs?q={query}', list: 'data', fields: { title: 'title', artist: 'user.name', duration: 'length', id: 'id' },
  stream: 'https://api.ejemplo.org/songs/{id}/audio' };
const client = { name: 'ANDROID_VR', id: 28, version: '1.70.1', userAgent: 'com.google.android/1.70.1', context: { osName: 'Android', androidSdkVersion: 32 } };

test.afterEach(() => detachLifeline());

test('the file of the repository is one the app understands, and changes nothing of it', () => {
  const read = readLifeline(JSON.parse(readFileSync(new URL('../remote/lifeline.json', import.meta.url), 'utf8')));
  assert.deepEqual(read, { off: false, music: null, audio: null, sources: [], notice: null, addresses: [] });
});

test('only what is as expected is taken, and the rest of the file is still good', () => {
  const read = readLifeline({ ...file, youtube: { off: 'yes', music: '1.20270101.01.00', audio: [client, { ...client, id: 'x' }, { ...client, context: { osName: 'Android', clientName: 'OTHER', deep: {} } }] },
    sources: [source, { ...source, search: 'http://api.ejemplo.org/{query}' }, { ...source, search: 'https://192.168.1.1/{query}' }, { ...source, stream: null }, { ...source, search: 'https://api.ejemplo.org/all' }],
    notice: { id: 'uno', text: '  Hoy   va por Deezer. ' }, addresses: ['https://ejemplo.org/a.json', 'file:///etc/passwd', 'https://localhost/a.json', 4] });
  assert.equal(read.off, false);
  assert.equal(read.music, '1.20270101.01.00');
  assert.equal(read.audio.length, 2);
  assert.deepEqual(read.audio[1].context, { osName: 'Android' });
  assert.deepEqual(read.sources.map(entry => entry.id), ['sitio']);
  assert.deepEqual(read.notice, { id: 'uno', text: 'Hoy va por Deezer.' });
  assert.deepEqual(read.addresses, ['https://ejemplo.org/a.json']);
  for (const wrong of [null, 'x', [], {}, { schema: 2 }]) assert.equal(readLifeline(wrong), null);
});

test('an address is of the public network, by https and without a user or a port', () => {
  assert.equal(publicAddress('https://api.ejemplo.org/a?b=c'), 'https://api.ejemplo.org/a?b=c');
  for (const wrong of ['http://ejemplo.org', 'https://user@ejemplo.org/', 'https://ejemplo.org:8080/', 'https://10.0.0.1/', 'https://[::1]/', 'https://router.local/', 'https://ejemplo.org/a b', 'javascript:alert(1)', '', null])
    assert.equal(publicAddress(wrong), null, String(wrong));
});

test('nothing is asked until the app plugs in its storage', async () => {
  let asked = 0;
  assert.equal(hasLifeline(), false);
  assert.equal(await refreshLifeline({ every: 0, fetchImpl: async () => { asked++; return answer(file); } }), false);
  assert.equal(asked, 0);
});

test('what was read last time is there from the start, and is not asked for again in half a day', async () => {
  let asked = 0;
  const fetchImpl = async () => { asked++; return answer(file); };
  await attachLifeline({ storage: storage({ 'folio.lifeline.v1': JSON.stringify({ at: Date.now() - 3600_000, raw: { ...file, youtube: { music: '1.20270101.01.00' } } }) }), fetchImpl });
  assert.equal(lifeline().music, '1.20270101.01.00');
  await settle();
  assert.equal(asked, 0);
});

test('an old copy is read again, and whoever listens knows of what changes, once', async () => {
  let told = 0;
  const stop = onLifeline(() => { told++; });
  const kept = storage();
  const body = { ...file, youtube: { off: true } };
  await attachLifeline({ storage: kept, fetchImpl: async () => answer(body) });
  await settle();
  assert.equal(lifeline().off, true);
  assert.equal(told, 1);
  assert.equal(await refreshLifeline({ every: 0, fetchImpl: async () => answer(body) }), false);
  assert.equal(told, 1);
  assert.equal(JSON.parse(kept.kept['folio.lifeline.v1']).raw.youtube.off, true);
  stop();
});

test('without an answer from one address the next is asked, and with none everything stays as it was', async () => {
  const asked = [];
  await attachLifeline({ storage: storage({ 'folio.lifeline.v1': JSON.stringify({ at: Date.now(), raw: file }) }) });
  assert.equal(await refreshLifeline({ every: 0, fetchImpl: async url => { asked.push(url); if (asked.length === 1) throw new Error('offline'); return answer({ ...file, youtube: { music: '2.0' } }); } }), true);
  assert.deepEqual(asked, [...lifelineAddresses]);
  assert.equal(lifeline().music, '2.0');
  for (const wrong of ['<html>', 'x'.repeat(70_000), { schema: 9 }]) assert.equal(await refreshLifeline({ every: 0, fetchImpl: async () => answer(wrong) }), false);
  assert.equal(lifeline().music, '2.0');
  assert.equal(await refreshLifeline({ fetchImpl: async () => { throw new Error('too soon to be asked'); } }), false);
});
