import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitsInQr, parsePlaylistShare, playlistLink } from '../src/library/playlistLink.js';
import { playlistView } from '../src/library/playlistView.js';
import { minutesLeft, runImport } from '../src/services/importRun.js';
import { parseSongList } from '../src/services/songList.js';

const tube = (id, title = id) => ({ id: 'youtube:' + id, title, artist: 'Ana' });

test('a playlist survives the trip through its link, whatever its songs come from', () => {
  const tracks = [tube('abcdefghij1'), { id: 'mb', title: 'Ñandú & cía = #1', artist: 'Luz', duration: 181.6 }, tube('-_cdefghij2'),
    { id: 'radio:1', title: 'Onda', artist: 'ES', kind: 'station' }];
  const { url, count } = playlistLink('Viaje & playa', tracks);
  assert.equal(count, 3);
  assert.ok(fitsInQr(url));
  assert.deepEqual(parsePlaylistShare(`Escucha esto\n${url}\nCópialo`), {
    title: 'Viaje & playa', ids: ['abcdefghij1', '-_cdefghij2'], songs: [{ title: 'Ñandú & cía = #1', artist: 'Luz', duration: 182 }],
  });
  assert.equal(playlistLink('Vacía', [{ id: 'radio:1', title: 'Onda', kind: 'station' }]), null);
});

test('a playlist link is read as Windows hands it over', () => {
  assert.deepEqual(parsePlaylistShare('ondarco://playlist/?t=Una%20lista&v=abcdefghij1'), { title: 'Una lista', ids: ['abcdefghij1'], songs: [] });
});

test('a text that is not a playlist link is refused', () => {
  for (const text of ['', 'hola', 'ondarco://playlist?t=X', 'ondarco://playlist?t=X&v=abc', 'ondarco://playlist?t=%E0%A4%A&v=abcdefghij1', null]) {
    assert.equal(parsePlaylistShare(text), null);
  }
  assert.ok(!fitsInQr(playlistLink('Larga', Array.from({ length: 200 }, (_, n) => tube('abcdefgh' + String(n).padStart(3, '0')))).url));
});

test('a playlist can be searched and sorted without touching its own order', () => {
  const tracks = [{ title: 'Canción 10', artist: 'Zoe' }, { title: 'Árbol', artist: 'Luz', album: 'Verano' }, { title: 'cancion 9', artist: 'Ana' }];
  const titles = view => playlistView(tracks, view).map(track => track.title);
  assert.deepEqual(titles({}), ['Canción 10', 'Árbol', 'cancion 9']);
  assert.deepEqual(titles({ sort: 'recent' }), ['cancion 9', 'Árbol', 'Canción 10']);
  assert.deepEqual(titles({ sort: 'title' }), ['Árbol', 'cancion 9', 'Canción 10']);
  assert.deepEqual(titles({ sort: 'artist' }), ['cancion 9', 'Árbol', 'Canción 10']);
  assert.deepEqual(titles({ query: 'CANCIÓN zoe' }), ['Canción 10']);
  assert.deepEqual(titles({ query: 'verano' }), ['Árbol']);
  assert.deepEqual(titles({ query: 'nada' }), []);
});

test('song lists are read from CSV files and from plain lines', () => {
  const csv = '﻿"Track URI","Track Name","Album Name","Artist Name(s)","Track Duration (ms)"\r\n"x","Uno, dos","A","Ana;Luz","181000"\r\n"y","Dijo ""sí""","B","Zoe","90500"\r\n"y","Uno, dos","A","Ana;Luz","181000"\r\n';
  assert.deepEqual(parseSongList(csv), [{ title: 'Uno, dos', artist: 'Ana, Luz', duration: 181 }, { title: 'Dijo "sí"', artist: 'Zoe', duration: 91 }]);
  assert.deepEqual(parseSongList('title;artist;duration\nSol;Ana;3:05\n'), [{ title: 'Sol', artist: 'Ana', duration: 185 }]);
  assert.deepEqual(parseSongList('Mi lista\n\n1. Sol — Ana https://x.test/a\nLuz - Mar\n'), [{ title: 'Sol', artist: 'Ana' }, { title: 'Mar', artist: 'Luz' }]);
  assert.deepEqual(parseSongList('#EXTM3U\r\n#EXTINF:214 tvg-id="1",Rick Astley - Never Gonna Give You Up\r\nC:\\Música\\x.mp3\r\n#EXTINF:-1,Ana - Sol\r\ny.mp3\r\n\r\nD:/a/03 - Luz - Mar.flac\r\n#EXTINF:9,Sin artista\r\nz.mp3\r\n'),
    [{ title: 'Never Gonna Give You Up', artist: 'Rick Astley', duration: 214 }, { title: 'Sol', artist: 'Ana' }, { title: 'Mar', artist: 'Luz' }]);
  assert.deepEqual(parseSongList('nada que ver'), []);
});

const songs = count => Array.from({ length: count }, (_, index) => ({ title: 'S' + index, artist: 'A' }));
const failure = status => Object.assign(new Error('x'), { status });

test('an import waits when YouTube asks it to, and loses no song', async () => {
  const asked = [];
  const waits = [];
  const batches = [];
  let limited = true;
  const end = await runImport({
    songs: songs(5), wait: async ms => { waits.push(ms); limited = false; }, onWait: reason => waits.push(reason), onBatch: batch => batches.push(batch),
    find: async song => {
      asked.push(song.title);
      if (song.title === 'S1' && limited) throw failure(429);
      if (song.title === 'S3') throw failure(404);
      return song.title === 'S2' ? null : { id: song.title };
    },
  });
  assert.equal(end, 'done');
  assert.deepEqual(waits, ['limited', 130_000]);
  // Songs already answered are not asked for again.
  assert.deepEqual(asked, ['S0', 'S1', 'S2', 'S1', 'S3', 'S4']);
  assert.deepEqual(batches.flatMap(batch => batch.tracks.map(track => track.id)), ['S0', 'S1', 'S4']);
  assert.deepEqual(batches.flatMap(batch => batch.missing.map(song => song.title)), ['S2', 'S3']);
  assert.deepEqual(batches.map(batch => batch.next), [3, 5]);
});

test('an import can be resumed, stopped, and gives up for now without a connection', async () => {
  const batches = [];
  await runImport({ songs: songs(5), next: 3, find: async song => song, onBatch: batch => batches.push(batch) });
  assert.deepEqual(batches.flatMap(batch => batch.tracks.map(track => track.title)), ['S3', 'S4']);
  assert.equal(await runImport({ songs: songs(3), wait: async () => {}, find: async () => { throw new TypeError('Network request failed'); }, onBatch: assert.fail }), 'stuck');
  const controller = new AbortController();
  const stopped = runImport({ songs: songs(9), signal: controller.signal, find: async song => { controller.abort(); return song; }, onBatch: assert.fail });
  assert.equal(await stopped, 'stopped');
});

test('a long import is spread out and says how long it takes', async () => {
  const waits = [];
  await runImport({ songs: songs(301), next: 294, wait: async ms => { waits.push(ms); }, find: async song => song, onBatch: () => {} });
  assert.deepEqual(waits, [9000, 9000]);
  assert.equal(minutesLeft(1000, 0), 57);
  assert.equal(minutesLeft(100, 0), 1);
});
