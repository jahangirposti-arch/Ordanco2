import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createLibraryRepository } from '../src/library/sqliteLibrary.js';
import { initialLibrary, recordListening, recordSearch } from '../src/library/listeningLibrary.js';

const mbid = '0dc5cad9-1640-477b-88f2-fc536ddc379e';
const artistId = '00da1476-0d3c-4d85-9133-af8ddfc84843';
const releaseGroupId = 'f16b696b-157d-4a4e-84db-09e1b1878c16';
const song = { id: 'musicbrainz:recording:' + mbid, mbid, kind: 'mb-recording', providerId: 'musicbrainz',
  title: 'Dream Culture', artist: 'Kevin MacLeod', primaryArtist: 'Kevin MacLeod', artistId, releaseGroupId, duration: 214 };
const album = { id: 'musicbrainz:release-group:' + releaseGroupId, mbid: releaseGroupId, kind: 'mb-album',
  title: 'Calming', artist: song.artist, artistId, tracks: [song] };

function fixture(t, legacyValue) {
  const filename = join(tmpdir(), 'velason-test-' + randomUUID() + '.sqlite');
  let db;
  let nextFailure = '';
  let raw = legacyValue;
  function close() {
    db?.close();
    db = undefined;
  }
  t.after(() => { close(); unlinkSync(filename); });
  const legacy = { getItem: async () => raw, removeItem: async () => { raw = null; } };
  function open() {
    close();
    return createLibraryRepository(async () => {
      db = new DatabaseSync(filename);
      return {
        execAsync: async sql => db.exec(sql),
        getFirstAsync: async (sql, ...args) => db.prepare(sql).get(...args) ?? null,
        getAllAsync: async (sql, ...args) => {
          if (nextFailure && sql.includes(nextFailure)) { nextFailure = ''; throw new Error('read failed'); }
          return db.prepare(sql).all(...args);
        },
        runAsync: async (sql, ...args) => {
          if (nextFailure && sql.includes(nextFailure)) { nextFailure = ''; throw new Error('write failed'); }
          db.prepare(sql).run(...args);
        },
        withTransactionAsync: async operation => {
          db.exec('BEGIN');
          try { await operation(); db.exec('COMMIT'); }
          catch (error) { db.exec('ROLLBACK'); throw error; }
        },
        closeAsync: async () => close(),
      };
    }, legacy);
  }
  return { open, filename, close, legacyValue: () => raw, fail: pattern => { nextFailure = pattern; } };
}

test('SQLite migrates once, keeps the old copy on failure and reopens offline with ordered playlists and metadata', async t => {
  const legacy = JSON.stringify({ saved: ['gold'], lists: [{ id: 'mix', title: 'Mi lista', ids: ['gold', 'blue'] }],
    imports: [{ id: 'mine', filename: 'mine.mp3' }], preferences: { theme: 'light' }, totals: { plays: 6, seconds: 180 } });
  const files = fixture(t, legacy);
  let library = files.open();
  files.fail('INTO playlist_tracks');
  await assert.rejects(library.load(), /write failed/);
  assert.equal(files.legacyValue(), legacy);
  const old = await library.load();
  assert.equal(files.legacyValue(), null);
  assert.equal(old.totals.plays, 6);
  assert.equal(old.preferences.theme, 'light');
  assert.deepEqual(old.listeningDays, {});
  const withSong = { ...old, saved: [...old.saved, song.id], onlineTracks: [song], savedAlbums: [album],
    lists: [{ ...old.lists[0], ids: [song.id, 'blue', 'gold'] }] };
  const listened = recordListening(recordSearch(withSong, 'Dream'), { type: 'start', track: song, at: Date.now() });
  await library.save(listened);
  library = files.open();
  const again = await library.load();
  assert.deepEqual(again.lists[0].ids, [song.id, 'blue', 'gold']);
  assert.equal(again.onlineTracks[0].title, song.title);
  assert.equal(again.savedAlbums[0].tracks[0].duration, 214);
  assert.equal(again.history[0].track.artistId, artistId);
  assert.equal(again.history[0].track.musicBrainzId, mbid);
  assert.deepEqual(again.listeningDays, listened.listeningDays);
  assert.deepEqual(again.imports, old.imports);
  assert.equal(again.totals.plays, 7);
});

test('erasing everything empties the database, and the file itself no longer says what was in it', async t => {
  const files = fixture(t, null);
  const repo = files.open();
  const before = await repo.load();
  const lived = recordListening(recordSearch({ ...before, saved: [song.id], onlineTracks: [song], savedAlbums: [album], profile: { name: 'Nombre propio' },
    lists: [{ id: 'mix', title: 'Lista muy mía', ids: [song.id] }] }, 'Búsqueda secreta'), { type: 'start', track: song, at: Date.now() });
  await repo.save(lived);
  await repo.rememberMusicEntities([album]);
  await repo.saveVideoMatch(mbid, 'abcdef01234');
  await repo.save(initialLibrary);
  await repo.clearDeviceCatalogCache();
  assert.equal(await repo.getMusicEntity(album.id), null);
  assert.equal(await repo.getVideoMatch(mbid), null);
  const after = await files.open().load();
  assert.deepEqual([after.saved, after.lists, after.history, after.searchHistory, after.listeningDays, after.profile.name], [[], [], [], [], {}, '']);
  files.close();
  const text = readFileSync(files.filename).toString('utf8');
  for (const word of ['Nombre propio', 'Lista muy mía', 'Búsqueda secreta', song.title, album.title]) assert.ok(!text.includes(word), word);
});

test('entity cache merges partial responses, indexes artist relations, and expires YouTube IDs', async t => {
  const files = fixture(t, null);
  const repo = files.open();
  await repo.rememberMusicEntities([album]);
  await repo.rememberMusicEntities([{ ...album, tracks: undefined, title: 'Calming (updated)' }]);
  assert.equal((await repo.getMusicEntity(album.id)).tracks[0].id, song.id);
  assert.equal((await repo.getMusicEntities(['absent', song.id, album.id]))[1].title, 'Calming (updated)');
  assert.equal((await repo.getArtistCatalog(artistId, 'mb-recording'))[0].title, song.title);
  assert.equal((await repo.getMusicEntity('musicbrainz:artist:' + artistId)).name, song.artist);
  await repo.saveVideoMatch(mbid, 'abcdef01234', Date.now() - 31 * 86400000);
  assert.equal(await repo.getVideoMatch(mbid), null);
  await repo.saveVideoMatch(mbid, 'abcdef01234');
  const reopened = files.open();
  assert.equal((await reopened.getVideoMatch(mbid)).videoId, 'abcdef01234');
  await reopened.removeVideoMatch(mbid);
  assert.equal(await reopened.getVideoMatch(mbid), null);
  assert.equal((await reopened.load()).history.length, 0);
});

test('an interrupted SQLite write rolls back and a queued retry commits the complete next version', async t => {
  const files = fixture(t, null);
  const repo = files.open();
  const initial = await repo.load();
  const changed = { ...initial, saved: ['blue'], lists: [{ id: 'mix', title: 'List', ids: ['blue'] }] };
  files.fail('INTO playlist_tracks');
  await assert.rejects(repo.save(changed), /write failed/);
  assert.deepEqual((await repo.load()).saved, []);
  await Promise.all([repo.save(changed), repo.save({ ...changed, saved: ['gold'] })]);
  const restored = await files.open().load();
  assert.deepEqual(restored.saved, ['gold']);
  assert.deepEqual(restored.lists, changed.lists);
});

test('a damaged legacy value survives retries and a committed migration is read before removing the original', async t => {
  const damaged = fixture(t, '{incomplete');
  const badRepo = damaged.open();
  await assert.rejects(badRepo.load(), SyntaxError);
  await assert.rejects(badRepo.load(), SyntaxError);
  assert.equal(damaged.legacyValue(), '{incomplete');
  const backup = JSON.stringify({ saved: ['a'], lists: [] });
  const files = fixture(t, backup);
  const repo = files.open();
  files.fail('FROM library_items ORDER BY');
  await assert.rejects(repo.load(), /read failed/);
  assert.equal(files.legacyValue(), backup);
  assert.deepEqual((await repo.load()).saved, ['a']);
  assert.equal(files.legacyValue(), null);
});

test('clearing the catalog releases unrelated entries and retains an offline album, its tracks, queued videos and their matches', async t => {
  const repo = fixture(t, null).open();
  const library = await repo.load();
  function otherSong(id) {
    return { id: 'musicbrainz:recording:' + id, mbid: id, kind: 'mb-recording', title: id, artist: 'Otro' };
  }
  const queued = otherSong(randomUUID());
  const orphan = otherSong(randomUUID());
  const playlistOnly = otherSong(randomUUID());
  await repo.rememberMusicEntities([album, queued, orphan, playlistOnly]);
  await repo.save({ ...library, savedAlbums: [album], lists: [{ id: 'list', title: 'Mi lista', ids: [playlistOnly.id] }] });
  for (const item of [song, queued, playlistOnly, orphan]) await repo.saveVideoMatch(item.mbid, 'abcDEF01234');
  await repo.clearDeviceCatalogCache([queued.id]);
  for (const item of [song, queued, playlistOnly]) {
    assert.equal((await repo.getMusicEntity(item.id)).id, item.id);
    assert.ok(await repo.getVideoMatch(item.mbid));
  }
  assert.ok(await repo.getMusicEntity(album.id));
  assert.ok(await repo.getMusicEntity('musicbrainz:artist:' + artistId));
  assert.equal(await repo.getMusicEntity(orphan.id), null);
  assert.equal(await repo.getVideoMatch(orphan.mbid), null);
  assert.equal((await repo.load()).savedAlbums[0].title, album.title);
});
