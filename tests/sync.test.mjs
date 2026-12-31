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
import { createComputer, createPhone, idOf, libraryWith, patient, song, vaultOf } from './syncDevices.mjs';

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
  // The first time it is given its own key, and with it are the rest.
  await client.greet();
  await client.greet();
  await client.ask('library');
  // The greeting too: a new session of the phone would leave out the one it is using.
  for (const [url, body] of sent.slice(-2)) {
    const again = await fetch(url, { method: 'POST', body });
    const seal = createSeal(phone.key);
    const { id } = readMessage(seal.open(Buffer.from(body), 'ask')).head;
    assert.deepEqual(readMessage(seal.open(Buffer.from(await again.arrayBuffer()), 'answer:' + id)).head, { error: 'refused' });
  }
  const [url] = sent.at(-1);
  assert.equal((await fetch(url)).status, 404);
  assert.equal((await fetch(url, { method: 'POST', body: 'hola' })).status, 403);
  await fs.writeFile(computer.root + '/window.json', '{}');
  for (const name of ['../../window.json', '..\\..\\window.json', 'x.exe', 'con/x.mp3', '']) {
    await assert.rejects(client.ask('pull', { kind: 'music', name, at: 0 }), error => error.code === 'refused');
    await assert.rejects(client.ask('push', { kind: 'cover', name, at: 0, size: 4 }, { body: new Uint8Array(4) }), error => error.code === 'refused');
  }
  await assert.rejects(client.ask('push', { kind: '__proto__', name: 'x.mp3', at: 0, size: 4 }, { body: new Uint8Array(4) }), error => error.code === 'refused');
  await assert.rejects(client.ask('greet'), error => error.code === 'refused');
  // Once the computer lets go of it, the key of the phone no longer opens anything.
  await computer.sync.calls.forget();
  await assert.rejects(client.ask('library'), error => error.code === 'key');
  assert.notEqual(computer.link().key, link.key);
});

/** What the computer has on its disk, as whoever finds it would read it. */
const onDisk = computer => JSON.stringify(computer.kept());

test('each phone has a key of its own, that no screen has shown and nothing on the disk tells', async context => {
  const { phone, computer } = await devices(context, libraryWith(), libraryWith({ saved: ['a'] }));
  const code = computer.link();
  const client = phone.connect(code);
  await phone.meet(client);
  assert.match(phone.key, /^[\w-]{43}$/);
  assert.notEqual(phone.key, code.key);
  for (const secret of [phone.key, code.key]) assert.ok(!onDisk(computer).includes(secret));
  assert.equal(computer.kept().key, undefined);
  // The one of the code opened the door once, and nobody else comes in by it.
  await assert.rejects(phone.connect(code).greet(), error => error.code === 'key');
  const other = await createPhone(libraryWith());
  context.after(() => other.close());
  await assert.rejects(other.connect(code).greet(), error => error.code === 'key');
  // Another day both go on with what they have kept, and there is no code to be seen.
  computer.sync.calls.close();
  await computer.restart();
  assert.equal(computer.link().key, null);
  await phone.meet(phone.connect(computer.link()));
  // The key does not change again: it was never on a screen.
  const own = phone.key;
  await phone.connect(computer.link()).greet();
  assert.equal(phone.key, own);
});

test('a code changes by itself while it is on the screen, and the one of before lasts a moment more', async context => {
  const computer = await createComputer(libraryWith(), { times: { code: 150, grace: 150 } });
  const [phone, late] = await Promise.all([createPhone(libraryWith()), createPhone(libraryWith())]);
  context.after(() => Promise.all([phone.close(), late.close(), computer.close()]));
  const first = computer.link();
  await patient(() => computer.link().key !== first.key);
  await phone.connect(first).greet();
  const next = computer.link();
  assert.notEqual(next.key, first.key);
  await patient(() => computer.link().key !== next.key);
  await new Promise(resolve => setTimeout(resolve, 170));
  await assert.rejects(late.connect(next).greet(), error => error.code === 'key');
  assert.deepEqual(computer.told.at(-1).devices.map(device => device.id), [phone.id]);
  // Off the screen there is none, and what was read does not open.
  const last = computer.link();
  computer.sync.calls.close();
  assert.equal(computer.link().key, null);
  await assert.rejects(late.connect(last).greet(), error => error.code === 'key');
});

test('a key that did not get to the phone, or that it could not keep, leaves nobody out', async context => {
  const { phone, computer } = await devices(context, libraryWith(), libraryWith({ saved: ['a'] }));
  const code = computer.link();
  // The answer that carried the new key is lost, and that of the second time too: it is offered again, and it is the same.
  const offered = [];
  let cuts = 2;
  const broken = phone.connect(code, async (...values) => {
    const answer = await fetch(...values);
    const asked = readMessage(createSeal(code.key).open(Buffer.from(values[1].body), 'ask')).head;
    const bytes = Buffer.from(await answer.arrayBuffer());
    offered.push(readMessage(createSeal(code.key).open(bytes, 'answer:' + asked.id)).head.key);
    if (cuts-- > 0) throw new TypeError('cut');
    return new Response(bytes);
  });
  await assert.rejects(broken.greet(), error => error.code === 'away');
  await computer.restart();
  await broken.greet();
  assert.equal(new Set(offered).size, 1);
  assert.equal(phone.key, offered[0]);
  await phone.meet(phone.connect(computer.link()));

  // One that has nowhere to keep it goes on with the one of the code, also when the computer starts again.
  const other = await createPhone(libraryWith());
  context.after(() => other.close());
  await computer.sync.calls.open();
  const link = computer.link();
  const nowhere = async () => { throw new Error('full'); };
  await other.meet(other.connect(link, undefined, nowhere));
  await computer.restart();
  await other.meet(other.connect({ ...computer.link(), key: link.key }, undefined, nowhere));
  assert.ok(same(other, computer));
});

test('phones and computers with an older Ondarco go on together, and change the key when both can', async context => {
  const key = randomBytes(32).toString('base64url');
  const [phone, second] = await Promise.all([createPhone(libraryWith({ saved: ['a'] })), createPhone(libraryWith())]);
  // As it was left: one key for all, in sight.
  const agreed = { key, devices: { [phone.id]: { name: 'iPhone', at: 5, token: null }, [second.id]: { name: 'iPhone', at: 6, token: null } } };
  const computer = await createComputer(libraryWith({ saved: ['b'] }), { sync: agreed });
  context.after(() => Promise.all([phone.close(), second.close(), computer.close()]));
  assert.equal(computer.kept().key, undefined);
  assert.ok(!onDisk(computer).includes(key));
  assert.deepEqual(Object.keys(computer.kept().devices), [phone.id, second.id]);
  assert.notEqual(computer.link().key, key);
  const link = { ...computer.link(), key };
  // The phones, still as they were.
  await phone.meet(phone.connectAsBefore(link));
  await computer.restart();
  await phone.meet(phone.connectAsBefore({ ...computer.link(), key }));
  assert.ok(same(phone, computer));
  // An old one comes in with a code too, and its key is the one it read.
  await computer.sync.calls.open();
  const old = await createPhone(libraryWith());
  context.after(() => old.close());
  const code = computer.link();
  await old.meet(old.connectAsBefore(code));
  await old.meet(old.connectAsBefore(code));
  // That key is not good for a phone it does not know, although it has been seen on a screen.
  await assert.rejects(phone.connect(link, undefined).greet().then(() => old.connect({ ...link, id: 'otro-movil-00' }).greet()), error => error.code === 'key');
  // Each changes it when it is brought up to date: the one of before goes on while somebody has it.
  assert.notEqual(phone.key, key);
  await phone.meet(phone.connect({ ...computer.link(), key: null }));
  await second.meet(second.connectAsBefore({ ...computer.link(), key }));
  await second.meet(second.connect({ ...computer.link(), key }));
  assert.notEqual(second.key, phone.key);
  for (const one of [phone, second]) await assert.rejects(one.connectAsBefore({ ...computer.link(), key }).greet(), error => error.code === 'key');
});

test('a phone only speaks for itself, and one can be let go without the others', async context => {
  const { phone, computer, client } = await devices(context, libraryWith({ saved: ['a'] }), libraryWith());
  await phone.meet(client);
  const other = await createPhone(libraryWith());
  context.after(() => other.close());
  const mine = [];
  const second = other.connect(computer.link(), (url, options) => { mine.push(options.body); return fetch(url, options); });
  await other.meet(second);
  assert.equal(computer.sync.calls.status().devices.length, 2);
  // With its key, and the name of the first one.
  const { port } = computer.link();
  await assert.rejects(other.connect({ ...computer.link(), key: other.key, id: phone.id }).greet(), error => error.code === 'key');
  // With its key, and the session of the first one.
  const say = async (key, head) => {
    const id = randomBytes(12).toString('hex');
    const answer = await fetch(`http://127.0.0.1:${port}/sync`, { method: 'POST', body: createSeal(key).close(packMessage({ ...head, id }), 'ask') });
    return answer.ok ? readMessage(createSeal(key).open(Buffer.from(await answer.arrayBuffer()), 'answer:' + id)).head : answer.status;
  };
  const { session } = await say(phone.key, { op: 'hello', v: 2, device: phone.id, name: 'iPhone' });
  assert.deepEqual(await say(other.key, { op: 'library', session, n: 1 }), { error: 'refused' });
  assert.ok((await say(phone.key, { op: 'library', session, n: 1 })).shared);

  await computer.sync.calls.remove(phone.id);
  assert.deepEqual(computer.sync.calls.status().devices.map(device => device.id), [other.id]);
  assert.equal(await say(phone.key, { op: 'library', session, n: 2 }), 403);
  await other.meet(second);
  await computer.restart();
  await assert.rejects(phone.connect(computer.link()).greet(), error => error.code === 'key');
  await other.meet(other.connect({ ...computer.link(), key: null }));
});

test('a greeting that somebody in the network sends again does not leave out the session in use', async context => {
  const { phone, computer, client } = await devices(context, libraryWith({ saved: ['a'] }), libraryWith());
  await phone.meet(client);
  const seal = createSeal(phone.key);
  const { port } = computer.link();
  const send = async head => {
    const id = randomBytes(12).toString('hex');
    const answer = await fetch(`http://127.0.0.1:${port}/sync`, { method: 'POST', body: seal.close(packMessage({ ...head, id }), 'ask') });
    return readMessage(seal.open(Buffer.from(await answer.arrayBuffer()), 'answer:' + id)).head;
  };
  const { session } = await send({ op: 'hello', v: 2, device: phone.id, name: 'iPhone' });
  assert.ok((await send({ op: 'library', session, n: 1 })).shared);
  // As many as one could have kept, of when the computer does not remember them any more.
  for (let times = 0; times < 40; times++) assert.ok((await send({ op: 'hello', v: 2, device: phone.id, name: 'iPhone' })).session);
  assert.ok((await send({ op: 'library', session, n: 2 })).shared);
});

test('the keys of another user of Windows are of no use, and those that cannot be closed are not left in sight', async context => {
  const { phone, computer, client } = await devices(context, libraryWith({ saved: ['a'] }), libraryWith());
  await phone.meet(client);
  computer.sync.calls.close();
  computer.use(vaultOf('otra'));
  await computer.restart();
  assert.deepEqual(computer.sync.calls.status().devices, []);
  assert.equal(computer.sync.calls.status().on, false);
  // If it was only this time that Windows could not open them, the phone is still there the next.
  computer.use(vaultOf());
  await computer.restart();
  assert.deepEqual(computer.sync.calls.status().devices.map(device => device.id), [phone.id]);
  await phone.meet(phone.connect(computer.link()));
  computer.use(vaultOf('otra'));
  await computer.restart();

  await computer.sync.calls.open();
  computer.use({ close: async () => { throw new Error('No'); }, open: async () => { throw new Error('No'); } });
  await phone.meet(phone.connect(computer.link()));
  await phone.meet(phone.connect({ ...computer.link(), key: null }));
  assert.ok(!onDisk(computer).includes(phone.key));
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
  // It opens again with the program, in the same place, and without any code.
  const link = computer.link();
  await computer.restart();
  assert.deepEqual(computer.link(), { ...link, key: null });
  await client.greet();
  await phone.meet(client);
  await client.ask('bye');
  await patient(() => !computer.sync.calls.status().on);
});

/** A phone that keeps itself in step, with the hurry of a test. */
function follower(context, phone, request) {
  const rows = new Map();
  const told = [];
  const refused = [];
  const syncer = createSyncer({ shelf: phone.shelf, files: phone.device, newToken: () => crypto.randomUUID(), tell: status => told.push(status), onKept: why => refused.push(why), connect: async (link, takeKey) => phone.connect(link, request, takeKey),
    store: { get: async name => JSON.parse(rows.get(name) ?? 'null'), set: async (name, value) => { rows.set(name, JSON.stringify(value)); }, clear: async () => { for (const name of ['link', 'base', 'files', 'key']) rows.delete(name); } },
    times: { soon: 20, calm: 80, held: 5, pauses: [20, 40], pairing: 300, again: 20 } });
  context.after(() => syncer.setActive(false));
  phone.listen(syncer.noticed);
  syncer.noticed(phone.library());
  return { syncer, rows, told, refused };
}

test('once joined, what changes on one side is on the other a moment later', async context => {
  const { phone, computer } = await devices(context, libraryWith({ saved: ['a'] }), libraryWith({ saved: ['b'] }));
  const { syncer, rows, told } = follower(context, phone);
  syncer.setActive(true);
  assert.equal(await syncer.pair(computer.link()), true);
  await patient(() => syncer.status().state === 'idle' && same(phone, computer));
  assert.deepEqual([...new Set(told.map(status => status.state))], ['pairing', 'working', 'idle']);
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

  // Opened another day, it goes on with the same computer. What was agreed does not tell the key, which has its own place.
  const other = follower(context, phone);
  for (const [name, value] of rows) other.rows.set(name, value);
  assert.ok(!rows.get('link').includes(JSON.parse(rows.get('key'))));
  assert.equal(JSON.parse(rows.get('link')).key, undefined);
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

test('the key an older Ondarco had left in sight is put away, and a phone without its key asks for a code', async context => {
  const { phone, computer } = await devices(context, libraryWith({ saved: ['a'] }), libraryWith({ saved: ['b'] }));
  await phone.meet(phone.connect(computer.link()));
  const { port, hosts, name } = computer.link();
  const old = follower(context, phone);
  old.rows.set('link', JSON.stringify({ key: phone.key, port, hosts, name, id: phone.id, at: 7 }));
  old.syncer.setActive(true);
  await old.syncer.load();
  await patient(() => old.syncer.status().state === 'idle' && old.syncer.status().at > 7);
  assert.equal(JSON.parse(old.rows.get('key')), phone.key);
  assert.ok(!old.rows.get('link').includes(phone.key));
  old.syncer.setActive(false);

  // Restored from a backup, where the key does not go.
  const restored = follower(context, phone);
  restored.rows.set('link', old.rows.get('link'));
  restored.syncer.setActive(true);
  await restored.syncer.load();
  assert.deepEqual([restored.syncer.status().state, restored.syncer.status().trouble, restored.syncer.status().name], ['lost', 'key', name]);
  // And with one, it is joined again as the phone it was.
  assert.equal(await restored.syncer.pair(computer.link()), true);
  await patient(() => restored.syncer.status().state === 'idle' && same(phone, computer));
});

test('a phone that comes back with a new code goes on where the two had left it, and with another computer it does not', async context => {
  const { phone, computer } = await devices(context, libraryWith({ saved: ['a', 'b'] }), libraryWith());
  const { syncer, rows } = follower(context, phone);
  syncer.setActive(true);
  await syncer.pair(computer.link());
  await patient(() => syncer.status().state === 'idle' && same(phone, computer));
  syncer.setActive(false);
  // The key is lost, and in the meantime something is taken away on the computer: it does not come back when they meet.
  rows.delete('key');
  computer.set(library => ({ ...library, saved: [idOf('a')] }));
  const later = follower(context, phone);
  for (const [name, value] of rows) later.rows.set(name, value);
  later.syncer.setActive(true);
  await later.syncer.load();
  assert.equal(later.syncer.status().state, 'lost');
  await computer.sync.calls.open();
  assert.equal(await later.syncer.pair(computer.link()), true);
  await patient(() => later.syncer.status().state === 'idle' && same(phone, computer));
  assert.deepEqual(phone.library().saved, [idOf('a')]);
  later.syncer.setActive(false);

  // Another computer has never had what is missing in it: nothing is taken away here for that.
  const other = await createComputer(libraryWith({ saved: ['z'] }));
  context.after(() => other.close());
  const elsewhere = follower(context, phone);
  const base = JSON.parse(later.rows.get('base'));
  for (const [name, value] of later.rows) if (name !== 'key') elsewhere.rows.set(name, value);
  // As it stays when it was cut in the first exchange: the one of before had none.
  elsewhere.rows.set('base', JSON.stringify({ ...base, before: { token: null, base: base.base } }));
  elsewhere.syncer.setActive(true);
  await elsewhere.syncer.load();
  assert.equal(await elsewhere.syncer.pair(other.link()), true);
  await patient(() => elsewhere.syncer.status().state === 'idle' && same(phone, other));
  assert.deepEqual([...phone.library().saved].sort(), ['a', 'z'].map(idOf).sort());
});

test('a code that comes to nothing leaves the phone with the computer it had', async context => {
  const { phone, computer } = await devices(context, libraryWith({ saved: ['a'] }), libraryWith({ saved: ['b'] }));
  const { syncer, rows, refused } = follower(context, phone);
  syncer.setActive(true);
  const spent = computer.link();
  assert.equal(await syncer.pair(spent), true);
  const inStep = () => patient(() => syncer.status().state === 'idle' && same(phone, computer));
  await inStep();
  const key = rows.get('key');
  const goesOn = async (one, id) => {
    one.set(library => ({ ...library, saved: [id, ...library.saved] }));
    await patient(() => phone.library().saved.includes(id) && computer.library().saved.includes(id));
    await inStep();
    assert.equal(rows.get('key'), key);
  };
  assert.equal(await syncer.pair(spent), false);
  assert.deepEqual(refused, ['old']);
  await goesOn(phone, 'c');
  // Nor does one that is not there, nor one the listener does not wait for.
  const absent = { ...spent, port: 9, name: 'Otro' };
  assert.equal(await syncer.pair(absent), false);
  assert.deepEqual(refused, ['old', 'unseen']);
  await goesOn(computer, 'd');
  const waiting = syncer.pair(absent);
  await patient(() => syncer.status().state === 'pairing');
  await syncer.cancel();
  assert.equal(await waiting, false);
  assert.notEqual(syncer.status().name, 'Otro');
  await goesOn(phone, 'e');
  assert.equal(refused.length, 2);
  // The one that leaves its computer while it tries another leaves the two.
  const leaving = syncer.pair(absent);
  await patient(() => syncer.status().state === 'pairing');
  await syncer.forget();
  assert.equal(await leaving, false);
  assert.equal(syncer.status().state, 'off');
  assert.equal(rows.has('key'), false);
});

test('a code goes on being tried while the listener goes to the settings of the phone for the Wi-Fi', async context => {
  const { phone, computer } = await devices(context, libraryWith({ saved: ['a'] }), libraryWith({ saved: ['b'] }));
  let near = false;
  const { syncer } = follower(context, phone, (url, options) => (near ? fetch(url, options) : Promise.reject(new TypeError('Network request failed'))));
  syncer.setActive(true);
  const joining = syncer.pair(computer.link());
  await patient(() => syncer.status().state === 'pairing');
  syncer.setActive(false);
  near = true;
  syncer.setActive(true);
  assert.equal(await joining, true);
  await patient(() => syncer.status().state === 'idle' && same(phone, computer));
});

test('a phone without a safe place for its key is not joined, and the key is not left anywhere else', async context => {
  const { phone, computer } = await devices(context, libraryWith({ saved: ['a'] }), libraryWith());
  const { syncer, rows } = follower(context, phone);
  const { set } = rows;
  rows.set = (name, value) => { if (name === 'key') throw new Error('No'); return set.call(rows, name, value); };
  syncer.setActive(true);
  assert.equal(await syncer.pair(computer.link()), false);
  assert.deepEqual([syncer.status().state, syncer.status().trouble], ['off', 'vault']);
  assert.deepEqual([...rows.keys()], ['device']);
  // And the computer does not wait for it.
  await patient(() => !computer.sync.calls.status().devices.length);
});

test('a key that could not be read when the app opened is looked for again when it comes to the front', async context => {
  const { phone, computer } = await devices(context, libraryWith({ saved: ['a'] }), libraryWith());
  const { syncer, rows } = follower(context, phone);
  await phone.meet(phone.connect(computer.link()));
  const { key: _key, ...place } = computer.link();
  rows.set('link', JSON.stringify({ ...place, id: phone.id, at: 7 }));
  await syncer.load();
  assert.equal(syncer.status().state, 'lost');
  rows.set('key', JSON.stringify(phone.key));
  syncer.setActive(true);
  await patient(() => syncer.status().state === 'idle' && syncer.status().at > 7);
});

test('what had changed on both sides is said, once, until it is read', async context => {
  const { phone, computer } = await devices(context, libraryWith({ lists: [{ id: 'uno', title: 'Viaje', ids: ['a'] }] }), libraryWith());
  const { syncer, rows, told } = follower(context, phone);
  syncer.setActive(true);
  await syncer.pair(computer.link());
  await patient(() => syncer.status().state === 'idle' && same(phone, computer));
  syncer.setActive(false);
  const rename = title => library => ({ ...library, lists: library.lists.map(list => ({ ...list, title })) });
  phone.set(rename('Viaje 2026'));
  computer.set(rename('Viaje a Roma'));
  syncer.setActive(true);
  await patient(() => syncer.status().state === 'idle' && same(phone, computer) && syncer.status().clashes.length);
  assert.equal(computer.library().lists[0].title, 'Viaje 2026');
  assert.deepEqual(syncer.status().clashes, [{ what: 'title', kept: 'Viaje 2026', lost: 'Viaje a Roma' }]);
  assert.equal(told.filter(status => status.clashes.length === 1).length > 0, true);
  await patient(() => JSON.parse(rows.get('link')).clashes?.length === 1);
  syncer.readClashes();
  assert.deepEqual(syncer.status().clashes, []);
  await patient(() => !JSON.parse(rows.get('link')).clashes.length);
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
