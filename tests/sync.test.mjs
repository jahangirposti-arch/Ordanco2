import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs/promises';
import { test } from 'node:test';
import { addressesOf, createSeal, packMessage, readMessage } from '../desktop/main/sync.js';
import { initialLibrary, removeImportedTracks } from '../src/library/listeningLibrary.js';
import { packFrame, readFrame } from '../src/sync/frame.js';
import { isNearby, parseSyncLink, syncLink } from '../src/sync/link.js';
import { alike, sharedOf } from '../src/sync/merge.js';
import { createSyncer } from '../src/sync/syncer.js';
import { createComputer, createPhone, idOf, libraryWith, patient, song } from './syncDevices.mjs';

const same = (phone, computer) => alike(sharedOf(phone.library()), sharedOf(computer.library()));
const imported = (id, title) => ({ id, filename: id + '.mp3', title });
const withFile = (library, ...entries) => ({ ...library, imports: [...library.imports, ...entries] });

/** Both devices, closed when the test ends. */
async function devices(context, mine, theirs) {
  const [phone, computer] = await Promise.all([createPhone(mine), createComputer(theirs)]);
  context.after(() => Promise.all([phone.close(), computer.close()]));
  return { phone, computer, client: phone.connect(computer.link()) };
}

test('the code says where the computer is, and only a computer at home is believed', () => {
  const key = randomBytes(32).toString('base64url');
  const link = { key, port: 47613, hosts: ['192.168.1.40', 'mi-pc.local'], name: 'Mi PC & yo' };
  assert.deepEqual(parseSyncLink(syncLink(link)), link);
  assert.deepEqual(parseSyncLink(syncLink(link).replace('sync?', 'sync/?')), link);
  assert.deepEqual(parseSyncLink(syncLink({ ...link, hosts: ['8.8.8.8', '10.0.0.4', 'example.com'] })).hosts, ['10.0.0.4']);
  for (const wrong of [null, '', 'ondarco://playlist?t=x&v=abc', syncLink({ ...link, hosts: ['8.8.8.8'] }), syncLink({ ...link, key: key.slice(1) }), syncLink({ ...link, port: 80 }), 'https://x.com/' + syncLink(link)]) assert.equal(parseSyncLink(wrong), null);
  assert.deepEqual(['172.16.0.1', '172.32.0.1', '192.169.1.1', '999.1.1.1', 'pc.local', 'pc.localhost', 'a.b.local'].map(isNearby), [true, false, false, false, true, false, false]);
  assert.ok(syncLink({ ...link, hosts: ['192.168.100.140', '192.168.100.141', '10.10.10.10', '172.20.10.4', 'desktop-0a1b2c3.local'] }).length < 220);
});

test('the addresses of the computer: the network of the house first, and those of its own programs last', () => {
  const at = address => ({ family: 'IPv4', internal: false, address });
  assert.deepEqual(addressesOf({ 'vEthernet (WSL)': [at('172.28.0.1')], Loopback: [{ ...at('127.0.0.1'), internal: true }], 'Wi-Fi': [{ family: 'IPv6', address: 'fe80::1' }, at('192.168.1.40')], Ethernet: [at('169.254.3.3')], Fuera: [at('84.2.3.4')] }, 'DESKTOP-Ñ1'),
    ['192.168.1.40', '172.28.0.1', 'desktop-1.local']);
});

test('the phone and the computer write their messages alike, and nobody else can', async () => {
  const [bytes, head] = [new Uint8Array(randomBytes(3000)), { op: 'push', name: 'canción', n: 3 }];
  const frame = packFrame(head, bytes);
  assert.deepEqual(new Uint8Array(packMessage(head, bytes)), frame);
  assert.deepEqual(new Uint8Array(readMessage(Buffer.from(frame)).body), bytes);
  assert.deepEqual(readFrame(frame).head, head);
  const key = randomBytes(32).toString('base64url');
  const seal = createSeal(key);
  // As the systems of the phones do it: the nonce, what is said, and the tag of 16 bytes (expo-crypto, `combined`).
  const web = await crypto.subtle.importKey('raw', Buffer.from(key, 'base64url'), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const about = { additionalData: new TextEncoder().encode('ask'), tagLength: 128 };
  const closed = seal.close(frame, 'ask');
  assert.deepEqual(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: closed.subarray(0, 12), ...about }, web, closed.subarray(12))), frame);
  const iv = randomBytes(12);
  assert.deepEqual(new Uint8Array(seal.open(Buffer.concat([iv, Buffer.from(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, ...about }, web, frame))]), 'ask')), frame);
  assert.throws(() => seal.open(closed, 'answer:1'));
  assert.throws(() => createSeal(randomBytes(32).toString('base64url')).open(closed, 'ask'));
  assert.throws(() => seal.open(closed.subarray(0, 20), 'ask'));
});

test('by reading the code the two have the same, and go on having it', async context => {
  const { phone, computer, client } = await devices(context, libraryWith({ saved: ['a', 'b'], lists: [{ id: 'uno', ids: ['a', 'c'] }], history: [['a', 2, 100]] }),
    libraryWith({ saved: ['b', 'd'], lists: [{ id: 'dos', ids: ['e'] }], history: [['a', 3, 200], ['e', 1, 50]] }));
  await phone.meet(client);
  assert.ok(same(phone, computer));
  assert.deepEqual(phone.library().lists.map(list => list.id), ['uno', 'dos']);
  assert.equal(phone.library().history[0].plays, 5);
  assert.ok([...phone.library().onlineTracks, ...computer.library().onlineTracks].every(track => track.title));
  assert.deepEqual(computer.sync.calls.status().devices.map(device => device.name), ['iPhone']);

  // What changes on each side goes to the other: a new playlist, one that is deleted, a song that is taken off.
  phone.set(library => ({ ...library, saved: library.saved.filter(id => id !== idOf('b')), lists: [...library.lists, { id: 'tres', title: 'Tres', ids: [idOf('f')] }], onlineTracks: [...library.onlineTracks, song('f')] }));
  computer.set(library => ({ ...library, lists: library.lists.filter(list => list.id !== 'uno') }));
  await phone.meet(client);
  assert.ok(same(phone, computer));
  assert.deepEqual(computer.library().lists.map(list => list.id), ['dos', 'tres']);
  assert.ok(!computer.library().saved.includes(idOf('b')));
  assert.equal(computer.library().onlineTracks.find(track => track.id === idOf('f')).title, 'Canción f');

  // With nothing new, nothing is written.
  const [mine, theirs, token] = [phone.library(), computer.library(), phone.kept.token];
  await phone.meet(client);
  assert.deepEqual([phone.library() === mine, computer.library() === theirs, phone.kept.token === token], [true, true, true]);
});

test('an exchange that is cut goes on well the next time, whether it got there or not', async context => {
  for (const arrives of [true, false]) {
    const { phone, computer } = await devices(context, libraryWith({ saved: ['a'], history: [['a', 2, 100]] }), libraryWith({ saved: ['b'], history: [['b', 1, 50]] }));
    const well = phone.connect(computer.link());
    await phone.meet(well);
    phone.set(library => ({ ...library, saved: [...library.saved, idOf('c')], history: library.history.map(entry => ({ ...entry, plays: entry.plays + 1, lastActivityAt: entry.lastActivityAt + 500 })) }));
    computer.set(library => ({ ...library, saved: library.saved.filter(id => id !== idOf('b')), lists: [{ id: 'pc', title: 'PC', ids: [idOf('a')] }] }));
    // The network goes just as the phone says what the two have come to.
    const broken = phone.connect(computer.link(), async (...values) => {
      if (!phone.kept.before) return fetch(...values);
      if (arrives) await fetch(...values);
      throw new TypeError('cut');
    });
    await assert.rejects(phone.meet(broken), error => error.code === 'away');
    assert.equal(computer.library().saved.includes(idOf('c')), arrives);
    assert.ok(phone.kept.before);
    // Both go on by themselves before they meet again.
    phone.set(library => ({ ...library, saved: [...library.saved, idOf('d')] }));
    computer.set(library => ({ ...library, saved: [...library.saved, idOf('e')] }));
    await phone.meet(phone.connect(computer.link()));
    assert.ok(same(phone, computer));
    assert.deepEqual([...phone.library().saved].sort(), ['a', 'c', 'd', 'e'].map(idOf).sort());
    assert.deepEqual(phone.library().history.map(entry => entry.plays), [3, 2]);
    assert.deepEqual(phone.library().lists.map(list => list.id), ['pc']);
  }
});

test('the music files and the covers go too, whole, and go on from where they were cut', async context => {
  const big = randomBytes(2_600_000);
  const small = randomBytes(900);
  const cover = randomBytes(40_000);
  const photo = randomBytes(20_000);
  const { phone, computer, client } = await devices(context, withFile(libraryWith(), imported('movil-1', 'Del móvil')), withFile(libraryWith(), imported('pc-1', 'Del PC')));
  phone.set(library => ({ ...library, lists: [{ id: 'uno', title: 'Uno', ids: ['movil-1'], cover: 'uno-1.jpg' }] }));
  computer.set(library => ({ ...library, profile: { name: 'Ana', photo: 'profile-1.png' }, lists: [{ id: 'dos', title: 'Dos', ids: ['pc-1'], cover: 'perdida.jpg' }] }));
  await Promise.all([phone.files.put('music', 'movil-1.mp3', big), phone.files.put('cover', 'uno-1.jpg', cover), computer.files.put('music', 'pc-1.mp3', big), computer.files.put('cover', 'profile-1.png', photo),
    // Half of each was already there from another time.
    phone.files.put('music', 'pc-1.mp3.part', big.subarray(0, 1_000_000)), computer.files.put('music', 'movil-1.mp3.part', big.subarray(0, 2_000_000))]);
  const steps = [];
  await phone.meet(client, { onStep: step => steps.push(step && `${step.done}/${step.total}`) });
  assert.deepEqual(await phone.files.get('music', 'pc-1.mp3'), big);
  assert.deepEqual(await computer.files.get('music', 'movil-1.mp3'), big);
  assert.deepEqual(phone.written.filter(([name]) => name === 'pc-1.mp3').map(([, at]) => at), [1_000_000, 2_048_576]);
  assert.deepEqual(await computer.files.get('cover', 'uno-1.jpg'), cover);
  assert.deepEqual(await phone.files.get('cover', 'profile-1.png'), photo);
  assert.deepEqual(phone.library().profile, { name: 'Ana', photo: 'profile-1.png' });
  assert.deepEqual(steps, ['0/2', '1/2', null]);
  assert.deepEqual(phone.library().imports.map(entry => entry.id).sort(), computer.library().imports.map(entry => entry.id).sort());
  // A cover that is nowhere is not promised to the other.
  assert.equal(phone.library().lists.find(list => list.id === 'dos').cover, undefined);

  // A new cover takes the place of the one before, which is deleted; and so is a song deleted on the other side.
  await computer.files.put('cover', 'uno-2.jpg', small);
  computer.set(library => ({ ...library, lists: library.lists.map(list => (list.id === 'uno' ? { ...list, cover: 'uno-2.jpg' } : list)) }));
  phone.set(library => removeImportedTracks(library, ['pc-1']));
  computer.set(library => removeImportedTracks(library, ['movil-1']));
  await phone.meet(client);
  assert.deepEqual([phone.library().imports, computer.library().imports, phone.gone], [[], [], ['movil-1']]);
  assert.deepEqual([await phone.files.get('music', 'movil-1.mp3'), await computer.files.get('music', 'pc-1.mp3'), await phone.files.get('cover', 'uno-1.jpg')], [null, null, null]);
  assert.deepEqual(await phone.files.get('cover', 'uno-2.jpg'), small);
  assert.deepEqual(phone.library().lists.map(list => list.ids), [[], []]);
});

test('a side that is empty all of a sudden does not empty the other', async context => {
  const { phone, computer, client } = await devices(context, withFile(libraryWith({ saved: ['a'], lists: [{ id: 'uno', ids: ['a'] }] }), imported('f1', 'Una')), libraryWith({ saved: ['b'] }));
  await phone.files.put('music', 'f1.mp3', randomBytes(500));
  await phone.meet(client);
  computer.set(initialLibrary);
  await phone.meet(client);
  assert.ok(same(phone, computer));
  assert.equal(computer.library().saved.length, 2);
  assert.equal(phone.library().imports.length, 1);
  // Nor does a backup of before, put back on the computer, take away what it does not have.
  computer.sync.calls.startOver();
  computer.set(libraryWith({ saved: ['z'] }));
  await phone.meet(client);
  assert.deepEqual([...computer.library().saved].sort(), ['a', 'b', 'z'].map(idOf).sort());
  assert.ok(same(phone, computer));
});

test('nobody gets in without the key, with a message that was already said, or to other files', async context => {
  const { phone, computer } = await devices(context, libraryWith(), libraryWith({ saved: ['a'] }));
  const link = computer.link();
  const stranger = phone.connect({ ...link, key: randomBytes(32).toString('base64url') });
  await assert.rejects(stranger.ask('library'), error => error.code === 'key');
  const sent = [];
  const client = phone.connect(link, (url, options) => { sent.push([url, options.body]); return fetch(url, options); });
  await client.ask('library');
  const [url, body] = sent.at(-1);
  const again = await fetch(url, { method: 'POST', body });
  const seal = createSeal(link.key);
  const { id } = readMessage(seal.open(Buffer.from(body), 'ask')).head;
  assert.deepEqual(readMessage(seal.open(Buffer.from(await again.arrayBuffer()), 'answer:' + id)).head, { error: 'refused' });
  assert.equal((await fetch(url)).status, 404);
  assert.equal((await fetch(url, { method: 'POST', body: 'hola' })).status, 403);
  await fs.writeFile(computer.root + '/window.json', '{}');
  for (const name of ['../../window.json', '..\\..\\window.json', 'x.exe', 'con/x.mp3', '']) {
    await assert.rejects(client.ask('pull', { kind: 'music', name, at: 0 }), error => error.code === 'refused');
    await assert.rejects(client.ask('push', { kind: 'cover', name, at: 0, size: 4 }, { body: new Uint8Array(4) }), error => error.code === 'refused');
  }
  await assert.rejects(client.ask('push', { kind: '__proto__', name: 'x.mp3', at: 0, size: 4 }, { body: new Uint8Array(4) }), error => error.code === 'refused');
  await assert.rejects(client.ask('greet'), error => error.code === 'refused');
  // With another key on the computer, the one of the phone no longer opens anything.
  await computer.sync.calls.forget();
  await assert.rejects(client.ask('library'), error => error.code === 'key');
  assert.notEqual(computer.link().key, link.key);
});

test('the computer listens only while its code is on the screen or a phone is expected', async context => {
  const { phone, computer } = await devices(context, libraryWith(), libraryWith());
  assert.equal(computer.sync.calls.status().on, true);
  computer.sync.calls.close();
  await patient(() => !computer.sync.calls.status().on);
  await computer.sync.calls.open();
  const client = phone.connect(computer.link());
  await phone.meet(client);
  computer.sync.calls.close();
  // It opens again with the program, in the same place and with the same key.
  const link = computer.link();
  await computer.restart();
  assert.deepEqual(computer.link(), link);
  await client.greet();
  await phone.meet(client);
  await client.ask('bye');
  await patient(() => !computer.sync.calls.status().on);
});

/** A phone that keeps itself in step, with the hurry of a test. */
function follower(context, phone, request) {
  const rows = new Map();
  const told = [];
  const syncer = createSyncer({ shelf: phone.shelf, files: phone.device, newToken: () => crypto.randomUUID(), tell: status => told.push(status), connect: async link => phone.connect(link, request),
    store: { get: async name => JSON.parse(rows.get(name) ?? 'null'), set: async (name, value) => { rows.set(name, JSON.stringify(value)); }, clear: async () => { for (const name of ['link', 'base', 'files']) rows.delete(name); } },
    times: { soon: 20, calm: 80, held: 5, pauses: [20, 40], pairing: 300, again: 20 } });
  context.after(() => syncer.setActive(false));
  phone.listen(syncer.noticed);
  syncer.noticed(phone.library());
  return { syncer, rows, told };
}

test('once joined, what changes on one side is on the other a moment later', async context => {
  const { phone, computer } = await devices(context, libraryWith({ saved: ['a'] }), libraryWith({ saved: ['b'] }));
  const { syncer, rows, told } = follower(context, phone);
  syncer.setActive(true);
  assert.equal(await syncer.pair(computer.link()), true);
  await patient(() => syncer.status().state === 'idle' && same(phone, computer));
  assert.deepEqual([...new Set(told.map(status => status.state))], ['off', 'pairing', 'working', 'idle']);
  computer.set(library => ({ ...library, saved: [...library.saved, idOf('c')], onlineTracks: [...library.onlineTracks, song('c')] }));
  await patient(() => phone.library().saved.includes(idOf('c')));
  phone.set(library => ({ ...library, saved: library.saved.filter(id => id !== idOf('a')) }));
  await patient(() => !computer.library().saved.includes(idOf('a')));
  // What is heard goes too, though without hurry.
  phone.set(library => ({ ...library, history: libraryWith({ history: [['c', 1, 900]] }).history, totals: { ...library.totals, plays: 1 } }));
  await patient(() => computer.library().history.length === 1);

  // Behind other apps it is still, and in front again it catches up.
  await patient(() => syncer.status().state === 'idle');
  syncer.setActive(false);
  computer.set(library => ({ ...library, saved: [...library.saved, idOf('d')] }));
  await new Promise(resolve => setTimeout(resolve, 120));
  assert.ok(!phone.library().saved.includes(idOf('d')));
  syncer.setActive(true);
  await patient(() => phone.library().saved.includes(idOf('d')));

  // The computer goes and comes back.
  await patient(() => syncer.status().state === 'idle');
  await computer.sync.stop();
  await patient(() => syncer.status().state === 'away');
  phone.set(library => ({ ...library, saved: [...library.saved, idOf('e')] }));
  await computer.restart();
  await patient(() => computer.library().saved.includes(idOf('e')) && syncer.status().state === 'idle');
  syncer.setActive(false);

  // Opened another day, it goes on with the same computer.
  const other = follower(context, phone);
  for (const [name, value] of rows) other.rows.set(name, value);
  other.syncer.setActive(true);
  await other.syncer.load();
  await patient(() => other.syncer.status().state === 'idle' && other.syncer.status().at > 0);
  await other.syncer.forget();
  assert.deepEqual([other.syncer.status().state, [...other.rows.keys()]], ['off', ['device']]);
  await patient(() => !computer.sync.calls.status().devices.length);
  // Back with it, it is the same phone.
  await computer.sync.calls.open();
  for (let times = 0; times < 2; times++) assert.equal(await other.syncer.pair(computer.link()), true);
  assert.deepEqual(computer.sync.calls.status().devices.map(device => device.id), [JSON.parse(other.rows.get('device'))]);
});

test('a code of before, or a computer that is not there, is said', async context => {
  const { phone, computer } = await devices(context, libraryWith({ saved: ['a'] }), libraryWith());
  const { syncer } = follower(context, phone);
  syncer.setActive(true);
  const old = computer.link();
  await computer.sync.calls.forget();
  assert.equal(await syncer.pair(old), false);
  assert.deepEqual([syncer.status().state, syncer.status().trouble], ['off', 'old']);
  await computer.sync.stop();
  assert.equal(await syncer.pair(computer.link()), false);
  assert.deepEqual([syncer.status().state, syncer.status().trouble], ['off', 'unseen']);
  // One that forgets the phone later is told apart from one that is off.
  await computer.restart();
  await computer.sync.calls.open();
  assert.equal(await syncer.pair(computer.link()), true);
  await patient(() => syncer.status().state === 'idle');
  await computer.sync.calls.forget();
  await patient(() => syncer.status().state === 'lost');
  assert.equal(phone.library().saved.length, 1);
});
