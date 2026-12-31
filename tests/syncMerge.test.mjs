import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearListeningData, initialLibrary, recordListening } from '../src/library/listeningLibrary.js';
import { alike, applyMerged, baseOf, cleanImport, cleanShared, detailsOf, isBare, mergeIds, mergeShared, missingDetails, sharedOf, withShared } from '../src/sync/merge.js';
import { addClashes, clashNotice, clashText } from '../src/sync/clash.js';
import { idOf, libraryWith, song } from './syncDevices.mjs';

const merge = (base, mine, theirs) => mergeShared(base && baseOf(sharedOf(base)), sharedOf(mine), sharedOf(theirs));
const letters = ids => ids.map(id => id.slice('youtube:'.length).replace(/_+$/, ''));

test('what only one side has changed is taken from it, and what both have is put together', () => {
  assert.deepEqual(mergeIds(['a', 'b'], ['a', 'b'], ['b']), ['b']);
  assert.deepEqual(mergeIds(['a', 'b'], ['b', 'a'], ['a', 'b']), ['b', 'a']);
  assert.deepEqual(mergeIds(['a', 'b', 'c'], ['a', 'c', 'x'], ['a', 'b', 'c', 'y']), ['a', 'c', 'y', 'x']);
  // An order that only one of the two has changed stays, also when the other has added something meanwhile.
  assert.deepEqual(mergeIds(['a', 'b', 'c'], ['a', 'b', 'c', 'd'], ['c', 'b', 'a']), ['c', 'd', 'b', 'a']);
  assert.deepEqual(mergeIds(['a', 'b', 'c'], ['c', 'b', 'a'], ['a', 'b', 'c', 'd']), ['c', 'd', 'b', 'a']);
  assert.deepEqual(mergeIds(['a', 'b', 'c'], ['b', 'c'], ['c', 'a', 'b', 'x']), ['c', 'b', 'x']);
  // Each new one stays beside the neighbour it had.
  assert.deepEqual(mergeIds(['a', 'b', 'c'], ['c', 'b', 'a'], ['new', 'a', 'b', 'mid', 'c']), ['c', 'b', 'mid', 'new', 'a']);
  assert.deepEqual(mergeIds(null, ['a', 'b'], ['c', 'd']), ['a', 'b', 'c', 'd']);
  assert.deepEqual(mergeIds(null, [], ['c']), ['c']);
  const mine = ['a', 'b'];
  assert.equal(mergeIds(['a'], mine, ['a']), mine);
});

test('the first time nothing is taken away, and a playlist both had made is one', () => {
  const phone = libraryWith({ saved: ['a', 'b'], lists: [{ id: 'p1', title: 'Gimnasio', ids: ['a', 'b', 'c'] }, { id: 'p2', title: 'Viaje', ids: ['d'] }], folders: [{ id: 'f1', title: 'Deporte', ids: ['p1'] }] });
  const computer = libraryWith({ saved: ['b', 'z'], lists: [{ id: 'q1', title: 'gimnasio ', ids: ['b', 'c', 'e'] }, { id: 'q2', title: 'Viaje', ids: ['x', 'y'] }], folders: [{ id: 'f9', title: 'Míos', ids: ['q1', 'q2'] }] });
  computer.preferences = { ...computer.preferences, pinned: ['q1'] };
  const all = merge(null, phone, computer);
  assert.deepEqual(letters(all.saved), ['a', 'b', 'z']);
  assert.deepEqual(all.lists.map(list => [list.id, list.title, letters(list.ids)]), [['p1', 'Gimnasio', ['a', 'b', 'c', 'e']], ['q2', 'Viaje', ['x', 'y']], ['p2', 'Viaje', ['d']]]);
  // The one of the other side goes by the name it has here, also where it is pinned or in a folder.
  assert.deepEqual(all.pinned, ['p1']);
  assert.deepEqual(all.folders, [{ id: 'f1', title: 'Deporte', ids: ['p1'] }, { id: 'f9', title: 'Míos', ids: ['q2'] }]);
});

test('a playlist goes when one side deletes it, unless the other has changed it since', () => {
  const base = libraryWith({ lists: [{ id: 'one', ids: ['a'] }, { id: 'two', ids: ['b'] }] });
  const without = { ...base, lists: base.lists.slice(0, 1) };
  assert.deepEqual(merge(base, base, without).lists.map(list => list.id), ['one']);
  const changed = { ...base, lists: [base.lists[0], { ...base.lists[1], ids: [idOf('b'), idOf('c')] }] };
  assert.deepEqual(merge(base, changed, without).lists.map(list => [list.id, letters(list.ids)]), [['one', ['a']], ['two', ['b', 'c']]]);
  const renamed = { ...base, lists: [{ ...base.lists[0], title: 'Otro nombre' }, base.lists[1]] };
  const longer = { ...base, lists: [{ ...base.lists[0], ids: [idOf('a'), idOf('z')], cover: 'one-1.jpg' }, base.lists[1]] };
  assert.deepEqual(merge(base, renamed, longer).lists[0], { id: 'one', title: 'Otro nombre', ids: [idOf('a'), idOf('z')], cover: 'one-1.jpg' });
});

test('what both sides have changed, each in its own way, does not go without saying it', () => {
  const base = { ...libraryWith({ lists: [{ id: 'one', ids: ['a'] }, { id: 'two', ids: ['b'] }], folders: [{ id: 'f', title: 'Casa', ids: ['one', 'two'] }] }), profile: { name: 'Ada', photo: null } };
  const change = (library, list, more = {}) => ({ ...library, ...more, lists: [{ ...library.lists[0], ...list }, library.lists[1]] });
  const told = (mine, theirs, from = base) => {
    const found = [];
    const merged = mergeShared(from && baseOf(sharedOf(from)), sharedOf(mine), sharedOf(theirs), clash => found.push(clash));
    return { found, merged };
  };
  const phone = change(base, { title: 'Del móvil', description: 'Uno', cover: 'one-1.jpg' }, { folders: [{ ...base.folders[0], title: 'Hogar' }], profile: { name: 'Ada L.', photo: null } });
  const computer = change(base, { title: 'Del PC', description: 'Otro', cover: 'one-2.jpg' }, { folders: [{ ...base.folders[0], title: 'Piso' }], profile: { name: 'Ada Byron', photo: null } });
  const { found, merged } = told(phone, computer);
  assert.deepEqual(found, [{ what: 'title', kept: 'Del móvil', lost: 'Del PC' }, { what: 'description', of: 'Del móvil', kept: 'Uno', lost: 'Otro' }, { what: 'cover', of: 'Del móvil' },
    { what: 'folder', kept: 'Hogar', lost: 'Piso' }, { what: 'name', kept: 'Ada L.', lost: 'Ada Byron' }]);
  assert.equal(merged.lists[0].title, 'Del móvil');
  for (const clash of found) for (const text of Object.values(clashText(clash))) assert.ok(text.length > 5 && !/undefined|«»/.test(text), text);
  assert.match(clashNotice(found.slice(0, 1)), /Del PC/);
  assert.match(clashNotice(found), /^5 cosas/);
  // Changed on one side only, or on both alike: nothing is lost.
  for (const [mine, theirs] of [[phone, base], [base, computer], [phone, phone]]) assert.deepEqual(told(mine, theirs).found, []);
  // Without a past in common there is also only place for one of each. What is only on one side stays, and a capital letter is not worth telling.
  assert.deepEqual(told(phone, computer, null).found, found);
  assert.deepEqual(told(change(base, { title: 'one ' }, { profile: { name: '', photo: null } }), computer, null).found.map(clash => clash.what), ['title', 'folder']);
  assert.deepEqual(told(change(base, { title: 'Del pc' }), computer).found, []);
  // Both had put the songs of a playlist in another order.
  const long = libraryWith({ lists: [{ id: 'one', title: 'Una', ids: ['a', 'b', 'c'] }] });
  const ordered = ids => ({ ...long, lists: [{ ...long.lists[0], ids: ids.map(idOf) }] });
  assert.deepEqual(told(ordered(['c', 'b', 'a']), ordered(['b', 'a', 'c']), long).found, [{ what: 'order', of: 'Una' }]);
  assert.deepEqual(told(ordered(['c', 'b', 'a']), ordered(['a', 'b', 'c', 'd']), long).found, []);
  assert.match(clashNotice([{ what: 'order', of: 'Una' }]), /^Orden de «Una»\. .+móvil\.$/);
  // What is found again after an exchange that was cut is not said twice.
  assert.deepEqual(addClashes(found, found.slice(1)), found);
});

test('what was heard on each side is added up, once', () => {
  const base = libraryWith({ history: [['a', 3, 1000], ['b', 1, 900]] });
  const at = 5000;
  const listen = (library, id, time) => recordListening(library, { type: 'start', track: song(id), at: time, id: `${id}:${time}`, seconds: 10 });
  const phone = listen(base, 'a', at);
  const computer = listen(listen(base, 'a', at + 10), 'c', at + 20);
  const { listening } = merge(base, phone, computer);
  assert.deepEqual(listening.entries.map(entry => [letters([entry.id])[0], entry.plays, entry.seconds, entry.lastPlayedAt]), [['c', 1, 10, at + 20], ['a', 5, 320, at + 10], ['b', 1, 100, 900]]);
  assert.equal(listening.totals.plays, base.totals.plays + 3);
  // Put together again with what came out of it, nothing grows.
  const both = withShared(phone, merge(base, phone, computer), detailsOf(computer, [idOf('c')]));
  assert.ok(alike(merge(both, both, both).listening, listening));
  assert.equal(merge(null, both, both).listening.totals.plays, both.totals.plays);
  // A library that began as a copy of the other does not count twice what the two had.
  assert.equal(merge(null, phone, base).listening.totals.plays, phone.totals.plays);
  // Two that never met are added.
  assert.equal(merge(null, libraryWith({ history: [['a', 2, 10]] }), libraryWith({ history: [['a', 5, 20]] })).listening.entries[0].plays, 7);
});

test('two devices that have heard the same song as many times each do not count as one', () => {
  const base = libraryWith({ history: [['a', 1, 1000]] });
  // The last to hear it was a third one, and both already know: they say the same without being the same.
  const more = libraryWith({ history: [['a', 3, 9000]] });
  assert.equal(merge(base, more, more).listening.entries[0].plays, 5);
  assert.equal(merge(null, more, more).listening.entries[0].plays, 3);
  assert.equal(merge(more, more, more).listening.entries[0].plays, 3);
});

test('a history erased on one side is erased on the other, and one that is not kept there is left alone', () => {
  const base = libraryWith({ history: [['a', 3, 1000], ['b', 1, 900]] });
  const erased = clearListeningData(base);
  const { listening } = merge(base, base, erased);
  assert.deepEqual([listening.entries, listening.totals.plays], [[], 0]);
  const off = { ...erased, preferences: { ...erased.preferences, historyEnabled: false } };
  assert.equal(sharedOf(off).listening, null);
  const all = merge(base, base, off);
  assert.equal(all.listening, null);
  assert.equal(withShared(base, all).history, base.history);
});

test('a song arrives with its details, and without where its file is on the other device', () => {
  const computer = libraryWith({ saved: ['a'], history: [['a', 1, 10]] });
  computer.history = [...computer.history, { ...computer.history[0], track: { id: 'file-1', title: 'Mi maqueta', artist: 'Yo', source: { uri: 'file:///C:/x.mp3' }, filename: 'file-1.mp3', artworkUrl: 'app://ondarco/files/x.jpg' }, lastEventId: 'x' }];
  const phone = libraryWith();
  const all = mergeShared(null, sharedOf(phone), sharedOf(computer));
  assert.deepEqual(missingDetails(phone, all).sort(), [idOf('a'), 'file-1'].sort());
  const details = JSON.parse(JSON.stringify(detailsOf(computer, missingDetails(phone, all))));
  assert.ok(!JSON.stringify(details).includes('C:/') && !JSON.stringify(details).includes('app://'));
  const next = withShared(phone, all, details);
  assert.equal(next.onlineTracks[0].title, 'Canción a');
  assert.deepEqual(next.history.map(entry => entry.track.title), ['Canción a', 'Mi maqueta']);
  assert.deepEqual(missingDetails(next, all), []);
});

test('what does not change stays the same thing, so that nothing is written or drawn again', () => {
  const library = libraryWith({ saved: ['a'], lists: [{ id: 'one', ids: ['a', 'b'] }], history: [['a', 1, 10]] });
  const copy = JSON.parse(JSON.stringify(sharedOf(library)));
  assert.equal(withShared(library, mergeShared(baseOf(cleanShared(copy)), sharedOf(library), cleanShared(copy))), library);
  assert.equal(applyMerged(library, sharedOf(library), cleanShared(copy)), library);
  const one = applyMerged(library, sharedOf(library), cleanShared({ ...copy, saved: [] }));
  assert.equal(one.lists, library.lists);
  assert.equal(one.history, library.history);
});

test('what changes here while the two are being put together is kept', () => {
  const given = libraryWith({ saved: ['a'], lists: [{ id: 'one', ids: ['a'] }] });
  const merged = sharedOf(libraryWith({ saved: ['a', 'b'], lists: [{ id: 'one', ids: ['a', 'x'] }] }));
  const now = { ...given, saved: [idOf('a'), idOf('mine')] };
  const next = applyMerged(now, sharedOf(given), merged, { details: [song('b'), song('x')] });
  assert.deepEqual(letters(next.saved), ['a', 'b', 'mine']);
  assert.deepEqual(letters(next.lists[0].ids), ['a', 'x']);
});

test('only what the app understands comes in', () => {
  const clean = cleanShared({ saved: ['a', 7, null], lists: [{ id: 'one', title: 'Una', ids: ['a', {}], cover: '../../x.jpg', evil: 1 }, { title: 'sin id' }], folders: 'x', hidden: null, albums: [{ id: '../x' }], pinned: [1, 'one'],
    name: 4, photo: 'C:\\x.jpg', listening: { entries: [{ id: 'a', plays: -4, seconds: 'x', lastEventType: 'boom' }, { id: 'a' }, 3], totals: { plays: 1e999 }, days: { nope: 1 } } });
  assert.deepEqual(clean.lists, [{ id: 'one', title: 'Una', ids: ['a'] }]);
  assert.deepEqual([clean.saved, clean.folders, clean.hidden, clean.albums, clean.pinned, clean.name, clean.photo], [['a'], [], [], [], ['one'], '', null]);
  assert.deepEqual([clean.listening.entries.length, clean.listening.entries[0].plays, clean.listening.totals.plays], [1, 0, 0]);
  assert.throws(() => cleanShared(null));
  assert.equal(cleanImport({ id: 'x', filename: '../x.mp3' }), null);
  assert.equal(cleanImport({ id: 'x', filename: 'x.exe' }), null);
  assert.equal(cleanImport({ id: 'x', filename: 'x.mp3' }).title, 'Pista sin título');
  assert.ok(isBare(sharedOf(initialLibrary)) && !isBare(sharedOf(libraryWith({ saved: ['a'] }))));
});
