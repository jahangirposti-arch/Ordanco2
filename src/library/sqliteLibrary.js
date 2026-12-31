import { initialLibrary, libraryStorageKey, normalizeLibrary, trackSnapshot } from './listeningLibrary.js';
import { remoteCatalogId } from '../catalog/remoteCatalog.js';

const schemaVersion = 1;
const maxVideoAge = 30 * 24 * 60 * 60 * 1000;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const entityKinds = { 'mb-recording': 'recording', 'mb-album': 'release-group', 'mb-artist': 'artist' };
const stateFields = ['preferences', 'profile', 'totals', 'searchHistory', 'hidden', 'folders'];
const collections = ['saved', 'lists', 'imports', 'onlineTracks', 'savedAlbums', 'followedArtists', 'history'];
const schema = `
  CREATE TABLE library_state (name TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE library_items (
    collection TEXT NOT NULL, id TEXT NOT NULL, position INTEGER NOT NULL, value TEXT NOT NULL,
    PRIMARY KEY (collection, id)
  );
  CREATE INDEX library_order ON library_items(collection, position);
  CREATE TABLE playlist_tracks (playlist_id TEXT NOT NULL, position INTEGER NOT NULL, track_id TEXT NOT NULL,
    PRIMARY KEY (playlist_id, position));
  CREATE INDEX playlists_for_track ON playlist_tracks(track_id);
  CREATE TABLE listening_days (day TEXT PRIMARY KEY, seconds REAL NOT NULL, plays INTEGER NOT NULL);
  CREATE TABLE music_entities (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, mbid TEXT NOT NULL, artist_id TEXT, album_id TEXT, metadata TEXT NOT NULL
  );
  CREATE INDEX entities_by_artist ON music_entities(artist_id, kind);
  CREATE INDEX recordings_by_album ON music_entities(album_id, kind);
  CREATE TABLE youtube_matches (mbid TEXT PRIMARY KEY, video_id TEXT NOT NULL, verified_at INTEGER NOT NULL);
`;

/** A saved YouTube Music album or playlist, or a followed YouTube Music artist, with its details. */
function youtubeEntity(entry) {
  return entry?.providerId === 'youtube' && typeof entry.id === 'string' && /^(?:MPRE|VL|UC)[\w-]{5,}$/.test(entry.id)
    && Boolean(entry.title || entry.name);
}

function validEntity(entry) {
  return entry && Object.hasOwn(entityKinds, entry.kind) && uuid.test(entry.mbid)
    && entry.id === `musicbrainz:${entityKinds[entry.kind]}:${entry.mbid}`;
}

// Only MusicBrainz fields enter this cache. Headers, playback URLs, native asset handles and YouTube
// response data belong to their respective providers and can expire independently.
const entityFields = [
  'id', 'mbid', 'kind', 'name', 'title', 'artist', 'primaryArtist', 'artistId', 'releaseGroupId',
  'providerId', 'album', 'isrc', 'isrcs', 'genres', 'genre', 'duration', 'position', 'releaseYear',
  'releaseDate', 'typeLabel', 'primaryType', 'type', 'country', 'area', 'begin', 'end', 'ended',
  'disambiguation', 'artworkUrl', 'artworkUrls', 'artworkLargeUrls', 'thumbnailUrl', 'thumbnailUrls',
  'links', 'releases', 'releaseId', 'musicBrainzUrl', 'relation', 'credits',
  // YouTube Music albums, playlists and artists.
  'creatorId', 'creditUrl', 'subscribers', 'trackCount', 'description',
];
const childCollections = ['tracks', 'related', 'discography', 'recordings'];
function entityMetadata(entry) {
  const result = {};
  for (const key of entityFields) {
    const value = entry[key];
    if (value != null && value !== '' && !(Array.isArray(value) && !value.length)) result[key] = value;
  }
  for (const key of childCollections) {
    if (Array.isArray(entry[key])) result[key] = entry[key].filter(validEntity).map(entityMetadata);
  }
  return result;
}

async function upsertEntities(db, entries) {
  const pending = new Map();
  const references = new Map();
  function reference(kind, mbid, details) {
    if (!uuid.test(mbid)) return;
    const id = `musicbrainz:${entityKinds[kind]}:${mbid}`;
    references.set(id, { id, mbid, kind, providerId: 'musicbrainz', ...details });
  }
  function collect(entry) {
    if (!validEntity(entry)) return;
    pending.set(entry.id, { ...pending.get(entry.id), ...entityMetadata(entry) });
    if (entry.artist) reference('mb-artist', entry.artistId, { name: entry.primaryArtist || entry.artist });
    if (entry.album) reference('mb-album', entry.releaseGroupId, { title: entry.album, artistId: entry.artistId, artist: entry.artist });
    for (const key of childCollections) entry[key]?.forEach(collect);
  }
  entries.forEach(collect);
  // A saved song is enough to open its artist/album offline. A later full lookup enriches this
  // reference, while an abbreviated credit on a subsequent search never replaces a full entity.
  for (const entry of references.values()) {
    if (!pending.has(entry.id)) {
      await db.runAsync('INSERT OR IGNORE INTO music_entities(id,kind,mbid,artist_id,metadata) VALUES(?,?,?,?,?)',
        entry.id, entry.kind, entry.mbid, entry.artistId ?? null, JSON.stringify(entry));
    }
  }
  for (const entry of pending.values()) {
    await db.runAsync(`INSERT INTO music_entities(id,kind,mbid,artist_id,album_id,metadata) VALUES(?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET artist_id=COALESCE(excluded.artist_id,music_entities.artist_id),
      album_id=COALESCE(excluded.album_id,music_entities.album_id), metadata=json_patch(music_entities.metadata,excluded.metadata)`,
    entry.id, entry.kind, entry.mbid, entry.artistId ?? null, entry.releaseGroupId ?? null, JSON.stringify(entry));
  }
}

function itemId(collection, value) {
  if (collection === 'saved') return value;
  return collection === 'history' ? value.track.id : value.id;
}
function trackForDisk(track) {
  // Existing Audius entries are public references. Recheck access and labels on reconnection.
  return remoteCatalogId(track.id) === 'audius' ? { id: track.id } : trackSnapshot(track) ?? { id: track.id };
}
function itemForDisk(collection, value) {
  if (collection === 'onlineTracks') return trackForDisk(value);
  if (collection === 'history') return { ...value, track: trackForDisk(value.track) };
  if (collection === 'lists') {
    const { ids: _ids, ...details } = value;
    return details;
  }
  if (collection === 'savedAlbums' || collection === 'followedArtists') {
    if (validEntity(value) || youtubeEntity(value)) return entityMetadata(value);
    return collection === 'savedAlbums' ? { id: value.id, kind: 'album' } : { id: value.id };
  }
  return value;
}

async function updateCollection(db, collection, previous, values) {
  const oldItems = new Map(previous.map((item, index) => [itemId(collection, item), { item, index }]));
  const entities = [];
  for (const [index, item] of values.entries()) {
    const id = itemId(collection, item);
    const old = oldItems.get(id);
    oldItems.delete(id);
    // History is ordered by last activity. Recording one play should touch only its own row.
    if (old?.item === item && (collection === 'history' || old.index === index)) continue;
    const position = collection === 'history' ? -item.lastActivityAt : index;
    await db.runAsync('INSERT OR REPLACE INTO library_items(collection,id,position,value) VALUES(?,?,?,?)',
      collection, id, position, JSON.stringify(itemForDisk(collection, item)));
    if (collection === 'lists' && old?.item.ids !== item.ids) {
      await db.runAsync('DELETE FROM playlist_tracks WHERE playlist_id=?', id);
      for (const [order, trackId] of item.ids.entries()) {
        await db.runAsync('INSERT INTO playlist_tracks(playlist_id,position,track_id) VALUES(?,?,?)', id, order, trackId);
      }
    }
    if (collection === 'history') entities.push(item.track);
    else if (collection === 'onlineTracks' || collection === 'savedAlbums' || collection === 'followedArtists') entities.push(item);
  }
  for (const id of oldItems.keys()) {
    await db.runAsync('DELETE FROM library_items WHERE collection=? AND id=?', collection, id);
    if (collection === 'lists') await db.runAsync('DELETE FROM playlist_tracks WHERE playlist_id=?', id);
  }
  if (entities.length) await upsertEntities(db, entities);
}

async function writeChanges(db, previous, next) {
  for (const name of stateFields) {
    if (previous?.[name] !== next[name]) {
      await db.runAsync('INSERT OR REPLACE INTO library_state(name,value) VALUES(?,?)', name, JSON.stringify(next[name]));
    }
  }
  for (const name of collections) {
    if (previous?.[name] !== next[name]) await updateCollection(db, name, previous?.[name] ?? [], next[name]);
  }
  if (previous?.listeningDays === next.listeningDays) return;
  const oldDays = previous?.listeningDays ?? {};
  for (const [day, totals] of Object.entries(next.listeningDays)) {
    if (oldDays[day] !== totals) await db.runAsync('INSERT OR REPLACE INTO listening_days(day,seconds,plays) VALUES(?,?,?)', day, totals.seconds, totals.plays);
  }
  for (const day of Object.keys(oldDays)) {
    if (!Object.hasOwn(next.listeningDays, day)) await db.runAsync('DELETE FROM listening_days WHERE day=?', day);
  }
}

async function readLibrary(db) {
  const raw = { ...initialLibrary, listeningDays: {} };
  for (const section of collections) raw[section] = [];
  for (const row of await db.getAllAsync('SELECT name,value FROM library_state')) raw[row.name] = JSON.parse(row.value);
  for (const row of await db.getAllAsync('SELECT collection,value FROM library_items ORDER BY collection,position')) {
    raw[row.collection].push(JSON.parse(row.value));
  }
  const lists = new Map(raw.lists.map(list => { list.ids = []; return [list.id, list]; }));
  for (const row of await db.getAllAsync('SELECT playlist_id,track_id FROM playlist_tracks ORDER BY playlist_id,position')) {
    lists.get(row.playlist_id)?.ids.push(row.track_id);
  }
  for (const { day, seconds, plays } of await db.getAllAsync('SELECT day,seconds,plays FROM listening_days')) raw.listeningDays[day] = { seconds, plays };
  return normalizeLibrary(raw, true);
}

async function clearCatalogCache(db, queueIds) {
  // Follow the same edges as the detail screens so a saved album keeps its tracklist, artist
  // credits and verified video matches even when it is opened with no network connection.
  await db.execAsync('CREATE TEMP TABLE retained_music (id TEXT PRIMARY KEY)');
  await db.runAsync(`WITH RECURSIVE keep(id) AS (
    SELECT value FROM json_each(?)
    UNION SELECT id FROM library_items WHERE collection IN ('saved','history','onlineTracks','savedAlbums','followedArtists')
    UNION SELECT track_id FROM playlist_tracks
    UNION SELECT 'musicbrainz:recording:' || json_extract(value,'$.track.musicBrainzId') FROM library_items
      WHERE collection='history' AND json_extract(value,'$.track.musicBrainzId') IS NOT NULL
    UNION SELECT 'musicbrainz:recording:' || json_extract(value,'$.musicBrainzId') FROM library_items
      WHERE collection IN ('onlineTracks','imports') AND json_extract(value,'$.musicBrainzId') IS NOT NULL
    UNION SELECT 'musicbrainz:artist:' || artist_id FROM keep JOIN music_entities ON keep.id=music_entities.id WHERE artist_id IS NOT NULL
    UNION SELECT 'musicbrainz:release-group:' || album_id FROM keep JOIN music_entities ON keep.id=music_entities.id WHERE album_id IS NOT NULL
    ${childCollections.map(key => `UNION SELECT json_extract(child.value,'$.id')
      FROM keep JOIN music_entities e ON e.id=keep.id, json_each(e.metadata,'$.${key}') child`).join('\n')}
  ) INSERT OR IGNORE INTO retained_music SELECT id FROM keep WHERE id IS NOT NULL`, JSON.stringify(queueIds));
  await db.execAsync(`DELETE FROM music_entities WHERE id NOT IN (SELECT id FROM retained_music);
    DELETE FROM youtube_matches WHERE 'musicbrainz:recording:' || mbid NOT IN (SELECT id FROM retained_music);
    DROP TABLE retained_music;`);
}

// One private connection and one queue cover all reads, migrations and mutations. The committed
// snapshot advances only after COMMIT, so a failed save can be retried from the last good state.
export function createLibraryRepository(openDatabase, legacyStorage) {
  let connection;
  let committed;
  let tail = Promise.resolve();
  async function initialize() {
    if (connection) return connection;
    const db = await openDatabase();
    try {
      await db.execAsync('PRAGMA journal_mode=WAL');
      const { user_version: version } = await db.getFirstAsync('PRAGMA user_version');
      if (version > schemaVersion) throw new Error('Esta biblioteca requiere una versión más reciente de Ondarco.');
      const backup = version === 0 ? await legacyStorage.getItem(libraryStorageKey)
        : await legacyStorage.getItem(libraryStorageKey).catch(() => null);
      if (version === 0) {
        const legacy = normalizeLibrary(backup, true);
        await db.withTransactionAsync(async () => {
          await db.execAsync(schema);
          await writeChanges(db, undefined, legacy);
          await db.execAsync('PRAGMA user_version=1');
        });
      }
      // After a crash between SQLite's commit and cleanup, retry the cleanup on the next launch.
      if (backup != null) {
        await readLibrary(db);
        await legacyStorage.removeItem(libraryStorageKey).catch(() => {});
      }
      await db.runAsync('DELETE FROM youtube_matches WHERE verified_at <= ? OR verified_at > ?', Date.now() - maxVideoAge, Date.now());
      connection = db;
      return db;
    } catch (error) {
      await db.closeAsync();
      throw error;
    }
  }
  function run(operation) {
    const result = tail.then(initialize).then(operation);
    tail = result.catch(() => {});
    return result;
  }
  return {
    load: () => run(async db => {
      committed = await readLibrary(db);
      return committed;
    }),
    save: next => run(async db => {
      if (!committed) committed = await readLibrary(db);
      if (committed !== next) await db.withTransactionAsync(() => writeChanges(db, committed, next));
      committed = next;
    }),
    rememberMusicEntities: entries => run(db => db.withTransactionAsync(() => upsertEntities(db, entries))),
    clearDeviceCatalogCache: (queueIds = []) => run(async db => {
      await db.withTransactionAsync(() => clearCatalogCache(db, queueIds));
      // Reclaim pages on this explicit storage-management action. SQLite can still reuse them
      // if the device has too little temporary space to compact the file immediately.
      await db.execAsync('VACUUM').catch(() => {});
      await db.execAsync('PRAGMA wal_checkpoint(TRUNCATE)');
    }),
    getMusicEntity: id => run(async db => {
      const row = await db.getFirstAsync('SELECT metadata FROM music_entities WHERE id=?', id);
      return row ? JSON.parse(row.metadata) : null;
    }),
    getMusicEntities: ids => run(async db => {
      const found = new Map();
      const unique = [...new Set(ids)];
      for (let i = 0; i < unique.length; i += 200) {
        const batch = unique.slice(i, i + 200);
        for (const row of await db.getAllAsync(`SELECT id,metadata FROM music_entities WHERE id IN (${batch.map(() => '?').join(',')})`, ...batch)) {
          found.set(row.id, JSON.parse(row.metadata));
        }
      }
      return ids.map(id => found.get(id)).filter(Boolean);
    }),
    getArtistCatalog: (artistId, kind, limit = 24) => run(async db => (await db.getAllAsync(
      'SELECT metadata FROM music_entities WHERE artist_id=? AND kind=? ORDER BY rowid DESC LIMIT ?',
      artistId, kind, Math.max(0, Math.min(200, Math.trunc(limit))),
    )).map(row => JSON.parse(row.metadata))),
    getVideoMatch: mbid => run(async db => {
      const row = await db.getFirstAsync('SELECT video_id AS videoId,verified_at AS verifiedAt FROM youtube_matches WHERE mbid=?', mbid);
      if (!row) return null;
      const age = Date.now() - row.verifiedAt;
      if (age >= 0 && age < maxVideoAge) return row;
      await db.runAsync('DELETE FROM youtube_matches WHERE mbid=?', mbid);
      return null;
    }),
    saveVideoMatch: (mbid, videoId, verifiedAt = Date.now()) => run(db => {
      if (!uuid.test(mbid) || !/^[A-Za-z0-9_-]{11}$/.test(videoId) || !Number.isFinite(verifiedAt)) throw new Error('Identificadores de vídeo no válidos.');
      return db.runAsync('INSERT OR REPLACE INTO youtube_matches(mbid,video_id,verified_at) VALUES(?,?,?)', mbid, videoId, verifiedAt);
    }),
    removeVideoMatch: mbid => run(db => db.runAsync('DELETE FROM youtube_matches WHERE mbid=?', mbid)),
  };
}
