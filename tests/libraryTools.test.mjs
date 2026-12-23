import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverIconLabels, coverIcons, coverPalettes, defaultDesign, paletteColors, validDesign } from '../src/library/coverDesign.js';
import { initialPlaybackQueue, playbackQueueReducer, queueSections } from '../src/playback/playbackQueue.js';
import { longTime, resumePoint } from '../src/playback/resumePoint.js';
import { folderOf, forgetPlaylist, normalizeFolders, placePlaylist } from '../src/library/playlistFolders.js';
import { repeatedPositions, withoutRepeats } from '../src/library/playlistDuplicates.js';
import { dayTitle, historyByDay, listeningTime } from '../src/library/historyDays.js';
import { createLibraryBackup, initialLibrary, normalizeLibrary, restoreLibraryBackup } from '../src/library/listeningLibrary.js';
import { lineAt, parseLrc } from '../src/services/syncedLyrics.js';

const song = id => ({ id, title: 'Canción ' + id, artist: 'Artista ' + id, duration: 180 + id.length });
const ids = list => list.map(track => track.id);

test('every icon of a cover has a name to be read aloud', () => {
  for (const icon of coverIcons.filter(Boolean)) assert.ok(coverIconLabels[icon], icon);
});

test('songs queued by hand play before the rest of the playlist, after the others queued by hand', () => {
  let queue = playbackQueueReducer(initialPlaybackQueue, { type: 'play', track: song('a'), tracks: ['a', 'b', 'c'].map(song) });
  queue = playbackQueueReducer(queue, { type: 'enqueue', track: song('x') });
  queue = playbackQueueReducer(queue, { type: 'enqueue', track: song('y') });
  queue = playbackQueueReducer(queue, { type: 'play-next', track: song('z') });
  queue = playbackQueueReducer(queue, { type: 'recommend', track: { ...song('r'), recommended: true } });
  assert.deepEqual(ids(queue.upNext), ['z', 'x', 'y', 'b', 'c', 'r']);
  const sections = queueSections(queue.upNext);
  assert.deepEqual(ids(sections.queued), ['z', 'x', 'y']);
  assert.deepEqual(ids(sections.next), ['b', 'c']);
  assert.deepEqual(ids(sections.recommended), ['r']);
  // Once one of them plays, the next one queued by hand still comes first.
  queue = playbackQueueReducer(queue, { type: 'next' });
  assert.equal(queue.current.id, 'z');
  assert.deepEqual(ids(queueSections(queue.upNext).queued), ['x', 'y']);
});

test('shuffle mixes only what follows of the playlist, and the recommendations of the smart shuffle stay among it', () => {
  const blended = { ...song('m'), recommended: true, blended: true };
  let queue = playbackQueueReducer(initialPlaybackQueue, { type: 'play', track: song('a'), tracks: [song('a'), song('b'), blended, song('c'), song('d')] });
  queue = playbackQueueReducer(queue, { type: 'enqueue', track: song('x') });
  queue = playbackQueueReducer(queue, { type: 'recommend', track: { ...song('r'), recommended: true } });
  assert.deepEqual(ids(queueSections(queue.upNext).next), ['b', 'm', 'c', 'd']);
  const shuffled = playbackQueueReducer(queue, { type: 'toggle-shuffle', seed: 0.3 });
  assert.equal(shuffled.upNext[0].id, 'x');
  assert.equal(shuffled.upNext.at(-1).id, 'r');
  assert.deepEqual(ids(queueSections(shuffled.upNext).next).sort(), ['b', 'c', 'd', 'm']);
  const back = playbackQueueReducer(shuffled, { type: 'toggle-shuffle' });
  assert.deepEqual(ids(back.upNext), ['x', 'b', 'm', 'c', 'd', 'r']);
});

test('a long song picks up where it was left, and a short one or one heard to the end starts again', () => {
  const mix = { id: 'mix', duration: 3600 };
  assert.equal(resumePoint({ position: 1234.6, lastEventType: 'skip' }, mix), 1234);
  assert.equal(resumePoint({ position: 1234, lastEventType: 'complete' }, mix), 0);
  assert.equal(resumePoint({ position: 10 }, mix), 0);
  assert.equal(resumePoint({ position: 3590 }, mix), 0);
  assert.equal(resumePoint({ position: 120 }, { id: 'song', duration: 240 }), 0);
  assert.equal(resumePoint({ position: 900, track: { duration: 1500 } }, { id: 'set' }), 900);
  assert.equal(resumePoint(undefined, mix), 0);
  assert.equal(resumePoint({ position: 900 }, { ...mix, live: true }), 0);
  assert.equal(longTime(2052), '34:12');
  assert.equal(longTime(3725), '1:02:05');
});

test('a playlist is in one folder at most, and leaves it when it is deleted', () => {
  const folders = normalizeFolders([
    { id: 'gym', title: ' Gimnasio ', ids: ['p1', 'p2', 'gone'] },
    { id: 'trip', title: 'Viajes', ids: ['p2', 'p3'] },
    { id: 'gym', title: 'Repetida', ids: [] },
    { id: 'blank', title: '   ', ids: ['p4'] },
  ], ['p1', 'p2', 'p3', 'p4']);
  assert.deepEqual(folders, [{ id: 'gym', title: 'Gimnasio', ids: ['p1', 'p2'] }, { id: 'trip', title: 'Viajes', ids: ['p3'] }]);
  const moved = placePlaylist(folders, 'p1', 'trip');
  assert.deepEqual(moved.map(folder => folder.ids), [['p2'], ['p3', 'p1']]);
  assert.equal(placePlaylist(moved, 'p1', 'trip'), moved);
  assert.equal(folderOf(moved, 'p1').id, 'trip');
  assert.equal(folderOf(placePlaylist(moved, 'p1', null), 'p1'), null);
  assert.deepEqual(forgetPlaylist(moved, 'p3')[1].ids, ['p1']);
  assert.deepEqual(normalizeFolders('nada', []), []);
});

test('folders survive storage and a backup of the library', () => {
  const stored = { ...initialLibrary, lists: [{ id: 'p1', title: 'Correr', ids: [] }], folders: [{ id: 'f', title: 'Gimnasio', ids: ['p1', 'x'] }] };
  const library = normalizeLibrary(JSON.stringify(stored));
  assert.deepEqual(library.folders, [{ id: 'f', title: 'Gimnasio', ids: ['p1'] }]);
  assert.deepEqual(restoreLibraryBackup(initialLibrary, createLibraryBackup(library)).folders, library.folders);
  assert.deepEqual(normalizeLibrary(JSON.stringify({ saved: [], lists: [] })).folders, []);
});

test('repeated songs of a playlist are found, also the same recording from another catalog, and the first one stays', () => {
  const tracks = new Map([
    ['a', { id: 'a', title: 'Azul', artist: 'Ana', duration: 200, isrc: 'ES1234500001' }],
    ['b', { id: 'b', title: 'Rojo', artist: 'Eva', duration: 180 }],
    ['a2', { id: 'a2', title: 'Azul', artist: 'Ana', duration: 200, isrc: 'ES1234500001' }],
  ]);
  const trackFor = id => tracks.get(id) ?? { id };
  const list = ['a', 'b', 'a', 'pending', 'a2', 'pending'];
  assert.deepEqual(repeatedPositions(list, trackFor), [2, 4, 5]);
  assert.deepEqual(withoutRepeats(list, trackFor), ['a', 'b', 'pending']);
  const clean = ['a', 'b'];
  assert.equal(withoutRepeats(clean, trackFor), clean);
});

test('the history is shown by days, with what each day added up to', () => {
  const now = new Date(2026, 11, 17, 20, 0);
  const at = (day, hour) => new Date(2026, 11, day, hour).getTime();
  const entries = [
    { track: { id: 'a' }, lastPlayedAt: at(17, 9) },
    { track: { id: 'b' }, lastPlayedAt: at(16, 23) },
    { track: { id: 'c' }, lastPlayedAt: at(17, 18) },
    { track: { id: 'd' }, lastPlayedAt: at(12, 10) },
    { track: { id: 'e' }, lastPlayedAt: 0 },
    { track: { id: 'f' }, lastPlayedAt: new Date(2025, 4, 3).getTime() },
  ];
  const days = historyByDay(entries, { '2026-12-17': { seconds: 4320, plays: 18 } }, now);
  assert.deepEqual(days.map(day => day.title), ['Hoy', 'Ayer', 'Sábado', '3 de mayo de 2025']);
  assert.deepEqual(days[0].entries.map(entry => entry.track.id), ['c', 'a']);
  assert.equal(days[0].seconds, 4320);
  assert.equal(days[1].seconds, 0);
  assert.equal(dayTitle(new Date(2026, 10, 2), now), '2 de noviembre');
  assert.equal(listeningTime(4320), '1 h 12 min');
  assert.equal(listeningTime(3600), '1 h');
  assert.equal(listeningTime(20), 'Menos de 1 min');
});

test('lyrics timed word by word keep the moment of each word, and plain timed lyrics keep working', () => {
  const lines = parseLrc('[00:10.00]<00:10.00>Hola <00:10.50>mundo\n[00:12.00][00:30.00]<00:12.00>Otra <00:12.40>vez\n[00:14.00]Sin palabras');
  assert.deepEqual(lines.map(line => line.text), ['Hola mundo', 'Otra vez', 'Sin palabras', 'Otra vez']);
  assert.deepEqual(lines[0].words.map(word => [word.text, word.time]), [['Hola ', 10], ['mundo', 10.5]]);
  assert.deepEqual(lines[3].words.map(word => Math.round(word.time * 10) / 10), [30, 30.4]);
  assert.equal(lines[2].words, undefined);
  assert.equal(lineAt(lines[0].words, 10.7), 1);
  assert.equal(lineAt(lines[0].words, 9), -1);
});

test('playlist cover designs start from the playlist, keep known choices and give readable colours', () => {
  const list = { title: 'Gimnasio' };
  assert.deepEqual(defaultDesign(list, true), { layout: 'collage', palette: 'auto', icon: null, font: 'display', title: 'Gimnasio', subtitle: '' });
  const plain = defaultDesign(list, false);
  assert.equal(plain.layout, 'gradient');
  assert.equal(plain.palette, defaultDesign({ title: 'Gimnasio' }, false).palette, 'the same name gives the same palette');
  assert.ok(coverPalettes.some(palette => palette.id === plain.palette && palette.colors));
  const cleaned = validDesign({ layout: 'spiral', palette: 'ocean', icon: 'not-an-icon', font: 'mono', title: 'x'.repeat(80) }, list, false);
  assert.equal(cleaned.layout, 'gradient');
  assert.equal(cleaned.palette, 'ocean');
  assert.equal(cleaned.icon, plain.icon);
  assert.equal(cleaned.font, 'mono');
  assert.equal(cleaned.title.length, 40);
  assert.ok(coverIcons.includes(null));
  assert.deepEqual(paletteColors('ocean', null), { colors: ['#0EA5E9', '#1E3A8A'], text: '#FFFFFF' });
  assert.deepEqual(paletteColors('auto', { accent: '#112233', paper: '#000000', ink: '#FFFFFF' }), { colors: ['#112233', '#000000'], text: '#FFFFFF' });
  assert.equal(paletteColors('auto', null).text, '#FFFFFF', 'without covers yet, auto falls back to a fixed palette');
});
