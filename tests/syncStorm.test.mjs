import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import { recordListening, removeImportedTracks } from '../src/library/listeningLibrary.js';
import { alike, sharedOf } from '../src/sync/merge.js';
import { createComputer, createPhone, idOf, libraryWith, song } from './syncDevices.mjs';

/**
 * Many days of a listener who changes things on every device, with the network going at any moment, and more than one phone at once. What
 * they have done is written down apart, and at the end every device has to have it: nothing lost, nothing twice.
 */

/** Numbers that look like chance and are the same every time. */
function dice(seed) {
  const roll = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  return { chance: part => roll() < part, below: limit => Math.floor(roll() * limit), one: items => items[Math.floor(roll() * items.length)] };
}

/** What the listener has done on any of the devices. A song that is taken away does not come back by their hand. */
function createDiary() {
  let count = 0;
  const next = letter => letter + ++count;
  return {
    next, saved: new Set(), lists: new Map(), files: new Set(), returning: new Set(), heard: new Map(), time: 1_000_000, phones: [],
    expected(list) { return [...this.lists.get(list).added].filter(id => !this.lists.get(list).taken.has(id)).sort(); },
  };
}

/** Something the listener does on a device. */
async function act(device, diary, { below, one }) {
  const library = device.library();
  const list = library.lists.length ? one(library.lists) : null;
  const change = (id, more) => device.set(now => ({ ...now, lists: now.lists.map(item => (item.id === id ? { ...item, ...more(item) } : item)) }));
  const what = below(11);
  if (what < 2) {
    const id = idOf(diary.next('s'));
    diary.saved.add(id);
    device.set(now => ({ ...now, saved: below(2) ? [...now.saved, id] : [id, ...now.saved], onlineTracks: [...now.onlineTracks, { ...song('s'), id }] }));
  } else if (what === 2 && library.saved.length) {
    const id = one(library.saved);
    diary.saved.delete(id);
    device.set(now => ({ ...now, saved: now.saved.filter(other => other !== id) }));
  } else if (what === 3) {
    const id = diary.next('lista');
    diary.lists.set(id, { added: new Set(), taken: new Set(), deleted: false });
    device.set(now => ({ ...now, lists: [...now.lists, { id, title: 'Lista ' + id, ids: [] }] }));
  } else if (what < 6 && list) {
    const id = idOf(diary.next('t'));
    diary.lists.get(list.id).added.add(id);
    change(list.id, ({ ids }) => ({ ids: [...ids.slice(0, below(ids.length + 1)), id, ...ids.slice(ids.length)] .concat(ids).filter((item, index, all) => all.indexOf(item) === index) }));
  } else if (what === 6 && list?.ids.length) {
    const id = one(list.ids);
    diary.lists.get(list.id).taken.add(id);
    change(list.id, ({ ids }) => ({ ids: ids.filter(other => other !== id) }));
  } else if (what === 7 && list) {
    if (below(3)) change(list.id, ({ ids }) => (below(2) ? { ids: [...ids].reverse() } : { title: diary.next('Nombre ') }));
    else {
      diary.lists.get(list.id).deleted = true;
      device.set(now => ({ ...now, lists: now.lists.filter(item => item.id !== list.id) }));
    }
  } else if (what === 8) {
    const id = diary.next('f');
    diary.files.add(id);
    await device.files.put('music', id + '.mp3', Buffer.alloc(300 + below(500), id));
    device.set(now => ({ ...now, imports: [...now.imports, { id, filename: id + '.mp3', title: 'Archivo ' + id }] }));
  } else if (what === 9 && library.imports.length) {
    const { id } = one(library.imports);
    diary.files.delete(id);
    // The one phone that gave it to the computer has not heard that it got there: it will give it once more, rather than lose it.
    if (diary.phones.some(phone => phone !== device && !phone.held.includes(id) && phone.library().imports.some(entry => entry.id === id))) diary.returning.add(id);
    device.set(now => removeImportedTracks(now, [id]));
  } else {
    const id = 'h' + below(4);
    const at = diary.time += 1000;
    diary.heard.set(idOf(id), (diary.heard.get(idOf(id)) ?? 0) + 1);
    device.set(now => recordListening(now, { type: 'start', track: song(id), at, id: `${id}:${at}`, seconds: 0 }), 'heard');
  }
}

/** The network goes in one of the questions, before it gets there or before its answer comes back. */
function cutting(at, arrives) {
  let asked = 0;
  return async (...values) => {
    if (++asked === at) {
      if (arrives) await (await fetch(...values)).arrayBuffer();
      throw new TypeError('cut');
    }
    // Once it has gone, it does not come back until they meet again.
    if (asked > at) throw new TypeError('cut');
    return fetch(...values);
  };
}

const plays = library => Object.fromEntries(library.history.map(entry => [entry.track.id, entry.plays]).sort());

/** What the diary says is what a device has. */
function check(device, diary, about) {
  const library = device.library();
  assert.deepEqual([...library.saved].sort(), [...diary.saved].sort(), about + ': favoritos');
  assert.equal(new Set(library.saved).size, library.saved.length, about + ': favoritos repetidos');
  for (const [id, { deleted }] of diary.lists) {
    const list = library.lists.find(item => item.id === id);
    // One that was deleted on a device while the other was changing it stays, as that other one left it.
    if (deleted) continue;
    assert.ok(list, `${about}: falta la lista ${id}`);
    assert.deepEqual([...list.ids].sort(), diary.expected(id), `${about}: canciones de ${id}`);
  }
  assert.deepEqual(library.imports.map(entry => entry.id).filter(id => !diary.returning.has(id)).sort(), [...diary.files].sort(), about + ': archivos');
  assert.deepEqual(plays(library), Object.fromEntries([...diary.heard].sort()), about + ': escuchas');
}

async function storm(context, seed, phones, rounds) {
  const luck = dice(seed);
  const diary = createDiary();
  const computer = await createComputer(libraryWith());
  const mobiles = diary.phones;
  context.after(() => Promise.all([computer, ...mobiles].map(device => device.close())));
  for (let count = 0; count < phones; count++) {
    const phone = await createPhone(libraryWith());
    mobiles.push(phone);
    await phone.meet(phone.connect(computer.link()));
  }
  const again = () => ({ ...computer.link(), key: null });
  let cuts = 0;
  for (let round = 0; round < rounds; round++) {
    for (let deeds = luck.below(5); deeds >= 0; deeds--) await act(luck.one([computer, ...mobiles]), diary, luck);
    if (luck.chance(0.1)) await computer.restart();
    // Sometimes both phones at the same time.
    const meeting = phones > 1 && luck.chance(0.5) ? mobiles : [luck.one(mobiles)];
    await Promise.all(meeting.map(phone => {
      const cut = luck.chance(0.55);
      const client = phone.connect(again(), cut ? cutting(1 + luck.below(9), luck.chance(0.5)) : undefined);
      return phone.meet(client).catch(error => {
        assert.ok(['away', 'busy', 'stale'].includes(error.code), String(error.stack));
        cuts++;
      });
    }));
  }
  // The network is back: a round for what each has, and another for what the others have brought.
  for (let times = 0; times < 2; times++) for (const phone of mobiles) await phone.meet(phone.connect(again()));
  for (const phone of mobiles) {
    assert.ok(alike(sharedOf(phone.library()), sharedOf(computer.library())), `semilla ${seed}: no son iguales`);
    assert.deepEqual(phone.library().imports.map(entry => entry.id).sort(), computer.library().imports.map(entry => entry.id).sort(), `semilla ${seed}: no tienen los mismos archivos`);
    check(phone, diary, `semilla ${seed}, móvil`);
  }
  check(computer, diary, `semilla ${seed}, PC`);
  for (const id of diary.files) {
    const bytes = await computer.files.get('music', id + '.mp3');
    for (const phone of mobiles) assert.deepEqual(await phone.files.get('music', id + '.mp3'), bytes, `semilla ${seed}: el archivo ${id}`);
  }
  // Once more, and nothing moves.
  const before = [computer, ...mobiles].map(device => device.library());
  for (const phone of mobiles) await phone.meet(phone.connect(again()));
  [computer, ...mobiles].forEach((device, index) => assert.equal(device.library(), before[index], `semilla ${seed}: algo se escribió sin haber nada nuevo`));
  return cuts;
}

test('a phone and its computer, with the network going at any moment: nothing is lost and nothing is twice', async context => {
  let cuts = 0;
  for (let seed = 1; seed <= 12; seed++) cuts += await storm(context, seed, 1, 25);
  assert.ok(cuts > 60, String(cuts));
});

test('two phones with the same computer, at the same time and with cuts: the three end up with the same', async context => {
  let cuts = 0;
  for (let seed = 101; seed <= 110; seed++) cuts += await storm(context, seed, 2, 25);
  assert.ok(cuts > 60, String(cuts));
});
