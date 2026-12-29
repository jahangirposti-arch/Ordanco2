import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import test from 'node:test';
import { arcPath, box, circle, coverRadius, level, momentAt, partAt, settled, song } from '../desktop/main/disc/shape.js';
import { createFiles } from '../desktop/main/files.js';
import { createDeskStore, readDesk, sideLimits } from '../src/desk/deskStore.js';
import { firstLink, listName, sortDropped } from '../src/desk/dropped.js';
import { libraryRows } from '../src/desk/libraryRows.js';
import { outputKind, outputName, outputNow, outputsOf } from '../src/desk/outputs.js';
import { inOrder, movedIds, pick } from '../src/desk/picking.js';
import { emptyTrail, placeOf, pruned, visit } from '../src/desk/trail.js';
import { isPlaylistSort, nextSort, placeInList, playlistView, sortTitle } from '../src/library/playlistView.js';

const songs = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id }));
const chosen = picked => inOrder(picked).map(entry => entry.id).join('');

test('songs are chosen as the files of a computer are', () => {
  let picked = pick(null, songs[1], songs);
  assert.equal(chosen(picked), 'b');
  picked = pick(picked, songs[3], songs, { range: true });
  assert.equal(chosen(picked), 'bcd');
  // The other way round, from the same song.
  assert.equal(chosen(pick(picked, songs[0], songs, { range: true })), 'ab');
  picked = pick(picked, songs[0], songs, { many: true });
  assert.equal(chosen(picked), 'abcd');
  assert.equal(chosen(pick(picked, songs[2], songs, { many: true })), 'abd');
  assert.equal(chosen(pick(picked, songs[4], songs)), 'e');
  // In a list where the one before is not, it is chosen alone, beside the others.
  assert.equal(chosen(pick(picked, { id: 'z' }, [{ id: 'z' }], { range: true })).length, 5);
});

test('the songs that are dragged keep their own order', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  assert.equal(movedIds(ids, ['d', 'b'], 'a').join(''), 'bdace');
  assert.equal(movedIds(ids, ['a', 'b'], null).join(''), 'cdeab');
  assert.equal(movedIds(ids, ['b', 'c'], 'c').join(''), 'abcde');
  assert.equal(movedIds(ids, ['a'], 'gone').join(''), 'bcdea');
  assert.equal(movedIds(ids, ids, 'c').join(''), 'abcde');
});

test('a column is in order one way, the other, and then as it was', () => {
  assert.deepEqual([nextSort('added', 'title', 'added'), nextSort('title', 'title', 'added')].map(isPlaylistSort), [true, true]);
  const twice = nextSort('title', 'title', 'added');
  assert.notEqual(twice, 'title');
  assert.equal(nextSort(twice, 'title', 'added'), 'added');
  assert.equal(nextSort(twice, 'artist', 'added'), 'artist');
  assert.match(sortTitle(twice), /al revés/);
  assert.equal(isPlaylistSort('toString'), false);
  const list = [{ id: '1', title: 'Beta', duration: 90 }, { id: '2', title: 'alfa' }, { id: '3', title: 'Óscar', duration: 30 }];
  const order = sort => playlistView(list, { sort }).map(entry => entry.id).join('');
  assert.equal(order('title'), '213');
  assert.equal(order(twice), '312');
  // Those without a length go last, whichever way it goes.
  assert.equal(order('duration'), '312');
  assert.equal(order(nextSort('duration', 'duration', 'added')), '132');
});

test('the way back goes through the pages as in a browser', () => {
  const at = (tab, ...pages) => placeOf(tab, pages.map(page => ({ page })));
  let trail = [at('home'), at('home', 1), at('library')].reduce(visit, emptyTrail);
  assert.equal(trail.list.length, 3);
  assert.equal(visit(trail, trail.list[2]), trail);
  // Coming back by any other way is a step back too, and what is ahead stays.
  trail = visit(trail, at('home', 1));
  assert.deepEqual([trail.at, trail.list.length], [1, 3]);
  trail = visit(trail, at('search'));
  assert.deepEqual(trail.list.map(place => place.key), ['home:', 'home:1', 'search:']);
  const left = pruned(trail, place => place.key !== 'home:1');
  assert.deepEqual([left.at, left.list.map(place => place.key)], [1, ['home:', 'search:']]);
  assert.equal(pruned(trail, () => true), trail);
  for (let page = 0; page < 200; page++) trail = visit(trail, at('home', page + 10));
  assert.equal(trail.list.length, 60);
  assert.equal(trail.at, 59);
});

test('the library beside the page folds and pins', () => {
  const list = (id, title, added = 1) => ({ id, title, ids: ['x'], createdAt: added });
  const library = {
    preferences: { pinned: ['l2'] }, lists: [list('l1', 'Viaje'), list('l2', 'Canción lenta'), list('l3', 'Guardada')], folders: [{ id: 'f', title: 'Carpeta', ids: ['l3'] }],
    savedAlbums: [{ id: 'MPREb_1', title: 'Disco', artist: 'Ana' }, { id: 'VLPL1', title: 'De otros' }], followedArtists: [{ id: 'UC1', name: 'Ana' }],
  };
  const titles = open => libraryRows(library, open).map(row => row.title);
  assert.deepEqual(titles(), ['Canción lenta', 'Carpeta', 'Viaje', 'De otros', 'Disco', 'Ana']);
  // What a folder keeps is seen under it, once it is open.
  assert.deepEqual(titles(new Set(['f'])).slice(0, 3), ['Canción lenta', 'Carpeta', 'Guardada']);
});

test('how the window is arranged is kept, and a file that was touched does no harm', () => {
  const kept = new Map();
  const storage = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, value); } };
  const store = createDeskStore(storage);
  let told = 0;
  const stop = store.subscribe(() => { told += 1; });
  store.set({ side: 9000, folded: true, click: 'choose' });
  store.set({ folded: true });
  assert.equal(told, 1);
  stop();
  assert.deepEqual(createDeskStore(storage).get(), store.get());
  assert.equal(store.get().side, sideLimits.widest);
  assert.deepEqual(readDesk({ side: '300', click: 'explode', middle: 7, songSort: 'nothing', more: 1 }), readDesk(null));
  assert.equal(readDesk({ side: 10 }).side, sideLimits.narrowest);
  kept.set('ondarco-desk', '{broken');
  assert.deepEqual(createDeskStore(storage).get(), readDesk(null));
  assert.deepEqual(createDeskStore({ getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } }).get(), readDesk(null));
});

test('what is let go on the window is told apart by what it is', () => {
  const names = ['Uno.MP3', 'dos.flac', 'portada.PNG', 'lista.m3u8', 'songs.csv', 'notas.docx'].map(name => ({ name, uri: name }));
  const found = sortDropped(names);
  assert.deepEqual(Object.values(found).map(list => list.length), [2, 1, 2, 1]);
  assert.equal(listName('mis_canciones-2026.csv'), 'mis canciones 2026');
  assert.equal(listName('.csv'), 'Playlist importada');
  assert.equal(firstLink('# un comentario\r\nhttps://youtu.be/x\r\n'), 'https://youtu.be/x');
  assert.equal(firstLink('  \n'), '');
});

test('a folder brings all the music it has inside, in order, and nothing else', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'ondarco-test-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const files = createFiles(join(folder, 'root'));
  const music = join(folder, 'music');
  await mkdir(join(music, 'cd 2'), { recursive: true });
  for (const name of ['10 diez.mp3', '2 dos.flac', 'cover.jpg', join('cd 2', '1 uno.wav')]) await writeFile(join(music, name), 'x');
  assert.deepEqual((await files.take(music)).map(asset => asset.name), ['2 dos.flac', '10 diez.mp3', '1 uno.wav']);
  const [one] = await files.take(join(music, 'cover.jpg'));
  assert.deepEqual([one.name, one.size, await files.calls.read(one.uri, 'utf8')], ['cover.jpg', 1, 'x']);
  for (const wrong of [basename(music), join(folder, 'nothing'), null, 3]) assert.deepEqual(await files.take(wrong), []);
});

test('the outputs of Windows are told by their names', () => {
  const device = (deviceId, label, kind = 'audiooutput') => ({ kind, deviceId, label });
  const { list, system } = outputsOf([
    device('default', 'Predeterminado - Altavoces (Realtek(R) Audio)'), device('communications', 'Comunicaciones - Altavoces (Realtek(R) Audio)'),
    device('1', 'Altavoces (Realtek(R) Audio)'), device('2', 'Auriculares (AirPods Pro de Ana)'), device('3', 'LG TV (NVIDIA High Definition Audio)'), device('4', 'Cascos USB (046d:0a44)'),
    device('5', 'Micrófono', 'audioinput'), device('6', ''),
  ]);
  assert.equal(system, 'Altavoces (Realtek(R) Audio)');
  assert.deepEqual(list.map(({ id, kind }) => id + ' ' + kind), ['1 phone', '2 airpods', '3 tv', '4 headphones']);
  assert.equal(outputName('Cascos USB (046d:0a44)'), 'Cascos USB');
  assert.equal(outputKind('Altavoces (JBL Flip 6)'), 'speaker');
  assert.equal(outputNow({ list, system, chosen: '2', away: false }).kind, 'airpods');
  // The chosen one is not there: the music comes out of the one of Windows.
  assert.equal(outputNow({ list, system, chosen: '9', away: true }).name, system);
  assert.equal(outputNow({ list: [], system: '', chosen: '', away: false }).kind, 'phone');
});

test('the record that floats is pressed where it is drawn', () => {
  const at = (radius, degrees) => [box / 2 + radius * Math.sin(degrees * Math.PI / 180), box / 2 - radius * Math.cos(degrees * Math.PI / 180)];
  for (const arc of [song, level]) {
    const [, x, y] = /^M([\d.]+) ([\d.]+)A/.exec(arcPath(arc)).map(Number);
    const [startX, startY] = at(arc.radius, arc.from);
    assert.ok(Math.hypot(x - startX, y - startY) < .1);
    for (const share of [0, .25, .5, .99]) assert.ok(Math.abs(momentAt(arc, ...at(arc.radius, arc.from + arc.sweep * share)) - share) < .001);
    // In the gap it is the end that is closer.
    assert.equal(momentAt(arc, ...at(arc.radius, arc.from - 5)), 0);
    assert.equal(momentAt(arc, ...at(arc.radius, arc.from + arc.sweep + 5)), 1);
  }
  assert.equal(partAt(...at(song.radius, 40)), 'song');
  assert.equal(partAt(...at(level.radius, 40)), 'level');
  assert.equal(partAt(box / 2, box / 2 - coverRadius + 1), 'cover');
  assert.equal(partAt(0, 0), null);
});

test('its window is round, and stays on the screen', () => {
  const size = 244;
  const rows = circle(size);
  const area = rows.reduce((sum, row) => sum + row.width * row.height, 0);
  assert.ok(Math.abs(area / (Math.PI * (size / 2) ** 2) - 1) < .02);
  assert.ok(rows.every(row => row.x >= 0 && row.x + row.width <= size && row.y + row.height <= size && Number.isInteger(row.x)));
  const screen = { x: -1920, y: 0, width: 1920, height: 1040 };
  assert.deepEqual(settled({ x: -3000, y: 5000 }, size, screen), { x: -1920, y: 1040 - size });
  assert.deepEqual(settled({ x: -1900, y: 12 }, size, screen), { x: -1920, y: 0 });
  assert.deepEqual(settled({ x: -1000.4, y: 300 }, size, screen), { x: -1000, y: 300 });
  // On a screen where it does not fit, its corner is seen.
  assert.deepEqual(settled({ x: 50, y: 50 }, size, { x: 0, y: 0, width: 200, height: 200 }), { x: 0, y: 0 });
});

test('a song that is moved lands where it was let go, whatever the page does not show', () => {
  // `b2` is a copy of `b` and `x` is still being looked for: both are in the list and not in sight.
  const ids = ['a', 'b', 'b2', 'x', 'c', 'd', 'e'];
  const shown = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id }));
  const after = (id, index) => { const rest = ids.filter(other => other !== id); rest.splice(placeInList(ids, shown, id, index), 0, id); return rest.filter(other => shown.some(entry => entry.id === other)).join(''); };
  assert.equal(after('a', 3), 'bcdae');
  assert.equal(after('a', 4), 'bcdea');
  assert.equal(after('e', 0), 'eabcd');
  assert.equal(after('d', 2), 'abdce');
  assert.equal(after('c', 2), 'abcde');
  assert.equal(after('c', 99), 'abdec');
  assert.equal(placeInList(['a'], [{ id: 'a' }], 'a', 0), 0);
});
