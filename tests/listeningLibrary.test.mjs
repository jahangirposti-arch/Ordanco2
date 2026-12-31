import assert from 'node:assert/strict';
import { test } from 'node:test';
import { imagesOfBackup, libraryImages, restorableImages, withRestoredImages } from '../src/library/backupImages.js';
import { playsOffline } from '../src/library/offline.js';
import {
  clearListeningData, exportListeningData, hydrateLibrary, initialLibrary, libraryStorageKey, listeningSummary,
  loadLibrary, normalizeLibrary, recordListening, recordSearch, saveLibrary, searchSuggestions,
  toggleFollowedArtist, toggleSavedAlbum, updatePreferences, updateProfile,
  isNewLibrary, removeImportedTracks, isPrivateSession, setPrivateSession, toggleHiddenTrack, removeHistoryEntry, createLibraryBackup, restoreLibraryBackup,
} from '../src/library/listeningLibrary.js';

const timestamp = Date.UTC(2026, 10, 25, 12);
const track = {
  id: 'audius:AlbumTrack', title: 'Travel Song', artist: 'Night Group', creatorId: 'night',
  genre: 'Ambient', duration: 120, providerId: 'audius', availability: 'public', releaseYear: 2024,
  source: { uri: 'https://transient.example/stream?token=private', headers: { Authorization: 'private' } },
};

test('migrates legacy favorites, playlists and imported files while preserving online references', () => {
  const legacy = {
    saved: [track.id, 'gold'],
    lists: [{ id: 'old-playlist', title: 'Saved mix', ids: ['gold', track.id] }],
    imports: [{ id: 'old-import', filename: 'record.flac', title: 'Record' }],
    onlineTracks: [track],
  };
  const library = normalizeLibrary(JSON.stringify(legacy));
  for (const key of ['saved', 'lists', 'imports']) assert.deepEqual(library[key], legacy[key]);
  assert.deepEqual(library.onlineTracks, [{ id: track.id }]);
  assert.deepEqual(library.history, []);
  assert.deepEqual(library.savedAlbums, []);
  assert.deepEqual(library.followedArtists, []);
  assert.deepEqual(library.preferences, {
    theme: 'system', autoplay: false, radio: true, historyEnabled: true, audioQuality: 'best',
    cellularQuality: 'best', dataSaver: false, haptics: true, ambientPlayer: true, hideUnplayable: false, restoreSession: true,
    reduceMotion: false, libraryView: 'grid', librarySort: 'recent',
    librarySections: ['Playlists', 'Canciones', 'Álbumes', 'Artistas', 'Archivos'], privateUntil: 0,
    normalizeVolume: true, crossfade: 0, pinned: [], swipeRight: 'queue', swipeLeft: 'favorite', welcomed: false, lastBackupAt: 0,
    volume: 1, playerVolume: true, highContrast: false, reduceTransparency: false, largeLyrics: false, bigControls: false, longNotices: false,
    announceSongs: false,
    wave: 'mixed',
    livingCovers: true, tastes: [],
    nightstand: true, nightCover: true, nightTheme: 'dark', emptyIsland: false, officialPlayer: false,
    deskPanel: 'queue',
  });
  assert.deepEqual(library.hidden, []);
  assert.throws(() => normalizeLibrary('not JSON'), SyntaxError);
  assert.throws(() => normalizeLibrary({ saved: [] }), /Invalid collection/);
});

test('records elapsed time separately from progress and handles completion, skip and duplicate delivery', () => {
  let library = recordListening(initialLibrary, { type: 'start', track, id: 'a', at: timestamp });
  const progress = { type: 'progress', track, id: 'b', position: 80, seconds: 12.5, at: timestamp + 12500 };
  library = recordListening(library, progress);
  assert.equal(recordListening(library, progress), library);
  const listening = listeningSummary(library);
  assert.equal(listening.seconds, 12.5);
  assert.equal(listening.plays, 1);
  assert.equal(listening.continueListening[0].position, 80);
  assert.equal(listening.topArtists[0].seconds, 12.5);
  assert.equal(listening.recent[0].track.source.uri, 'https://api.audius.co/v1/tracks/AlbumTrack/stream?app_name=FolioFM');
  assert.equal(listening.recent[0].track.source.headers, undefined);

  library = recordListening(library, { type: 'complete', track, position: 120, at: timestamp + 40000 });
  assert.equal(library.totals.completed, 1);
  assert.deepEqual(listeningSummary(library).continueListening, []);

  const skipped = { ...track, id: 'audius:Skipped', title: 'Skipped song' };
  library = recordListening(library, { type: 'skipped', track: skipped, at: timestamp + 42000 });
  assert.equal(library.totals.skipped, 1);
  assert.equal(listeningSummary(library).recent.length, 1);
  assert.equal(listeningSummary(normalizeLibrary(JSON.stringify(library))).seconds, 12.5);
});

test('saved playlists retain retired references and rehydrate credits from available catalogs', async () => {
  const audius = {id: 'audius:Sonata1', title: 'Sonata', artist: 'Dúo', providerId: 'audius',
    availability: 'public', license: 'CC BY-SA 3.0', copyright: 'Intérpretes del dúo'};
  const youtube = {...audius, id: 'youtube:sonata00001', providerId: 'youtube', album: 'Sonatas'};
  const archive = {...audius, id: 'archive:test-release:' + 'a'.repeat(32), providerId: 'archive',
    title: 'Otra pista', license: 'CC BY 4.0'};
  const fma = {...audius, id: 'fma:test-fma:' + 'b'.repeat(32), providerId: 'fma',
    title: 'Canción propia', license: 'CC BY 3.0'};
  // Wikimedia Commons and Jamendo are no longer catalogs of the app: their songs stay as retired references.
  const commons = {...audius, id: 'commons:2639415', providerId: 'commons'};
  const jamendo = {...audius, id: 'jamendo:8429', providerId: 'jamendo', license: 'CC BY-NC-ND 3.0'};
  const tracks = [audius, archive, fma, jamendo, youtube, commons];
  const ids = tracks.map(track => track.id);
  let library = {...initialLibrary, saved: ids, onlineTracks: tracks, lists: [{ id: 'mix', title: 'Mix', ids }]};
  library = recordListening(library, { type: 'start', track: audius, at: timestamp });
  assert.equal(library.history[0].track.copyright, audius.copyright);
  let data;
  const storage = {setItem: async (_key, value) => { data = value; }, getItem: async () => data};
  await saveLibrary(storage, library);
  const offline = await loadLibrary(storage);
  assert.deepEqual(offline.lists[0].ids, ids);
  assert.deepEqual(offline.onlineTracks, ids.map(id => ({id})));
  assert.deepEqual(offline.history[0].track, {id: audius.id});
  const partial = hydrateLibrary(offline, {tracks: [archive]});
  assert.deepEqual(partial.onlineTracks[1], { id: archive.id });
  const restored = hydrateLibrary(partial, {tracks: [audius, fma, jamendo, youtube, commons]});
  assert.equal(restored.history[0].track.copyright, audius.copyright);
  assert.equal(restored.onlineTracks.find(track => track.id === youtube.id).album, youtube.album);
  for (const id of [fma.id, jamendo.id, commons.id]) assert.deepEqual(restored.onlineTracks.find(track => track.id === id), { id });
});

test('fresh details and another play never change the cover of an album for the still of a video', () => {
  const cover = 'https://lh3.googleusercontent.com/album=w544-h544-l90-rj';
  const still = 'https://i.ytimg.com/vi/abcdefghijk/hq720.jpg';
  const song = { id: 'youtube:abcdefghijk', title: 'Una', artist: 'Alguien', availability: 'public', artworkUrl: cover };
  const video = { ...song, title: 'Una (Vídeo)', artworkUrl: still };
  const played = recordListening({ ...initialLibrary, onlineTracks: [song] }, { type: 'start', track: song, at: timestamp });
  const refreshed = hydrateLibrary(played, { tracks: [video] });
  assert.deepEqual([refreshed.onlineTracks[0].title, refreshed.onlineTracks[0].artworkUrl], [video.title, cover]);
  assert.equal(recordListening(played, { type: 'start', track: video, at: timestamp + 1 }).history[0].track.artworkUrl, cover);
  // One that had already lost it gets it back from the history.
  assert.equal(hydrateLibrary({ ...played, onlineTracks: [video] }, { tracks: [video] }).onlineTracks[0].artworkUrl, cover);
});

test('saves albums, follows artists, deduplicates searches, and exports no playback location', () => {
  const artist = { id: 'night', name: 'Night Group' };
  const album = { id: 'record', title: 'Night Record', artist: 'Night Group', kind: 'album' };
  const local = { id: 'local', title: 'Local File', artist: 'Your music', source: { uri: 'file:///private/music.wav' } };
  let library = toggleSavedAlbum(toggleFollowedArtist(initialLibrary, artist), album);
  library = recordSearch(recordSearch(recordSearch(library, ' Night Group '), 'Track'), 'night group');
  assert.deepEqual(library.searchHistory, ['night group', 'Track']);
  assert.deepEqual(searchSuggestions(library, '  Night '), ['night group']);
  library = recordListening(library, { type: 'start', track: local, at: timestamp });
  library = updateProfile(library, { name: ' My profile ' });
  assert.equal(updatePreferences(library, { theme: 'silver' }).preferences.theme, 'silver');
  assert.equal(updatePreferences(library, { theme: 'coral' }).preferences.theme, 'system');
  // The dark theme of the automatic one: only a dark one, and it is kept when the theme itself changes.
  assert.equal(updatePreferences(library, { nightTheme: 'silver' }).preferences.nightTheme, 'silver');
  assert.equal(updatePreferences(library, { nightTheme: 'light' }).preferences.nightTheme, 'dark');
  assert.equal(updatePreferences(updatePreferences(library, { nightTheme: 'amoled' }), { theme: 'light', nightTheme: undefined }).preferences.nightTheme, 'amoled');
  library = updatePreferences(library, { theme: 'amoled', historyEnabled: false });
  assert.equal(recordListening(library, { type: 'listen', track: local, seconds: 10 }), library);
  assert.equal(recordSearch(library, 'Private query'), library);
  const exported = exportListeningData(library);
  assert.equal(exported.profile.name, 'My profile');
  assert.deepEqual(exported.followedArtists.map(item => item.id), [artist.id]);
  assert.deepEqual(exported.savedAlbums.map(item => item.id), [album.id]);
  assert.equal(exported.history[0].track.title, local.title);
  assert.doesNotMatch(JSON.stringify(exported), /file:\/\/|source|Authorization/i);
  const cleared = clearListeningData(library);
  assert.deepEqual(cleared.history, []);
  assert.deepEqual(cleared.searchHistory, []);
  assert.equal(cleared.totals.plays, 0);
  assert.deepEqual(cleared.savedAlbums, library.savedAlbums);
  assert.deepEqual(cleared.followedArtists, library.followedArtists);
});

test('external labels and media are session-only, while failed hydration preserves user actions', async () => {
  const thumbnailUrl = 'https://example.com/external-artwork.jpg';
  const publicTrack = { ...track, thumbnailUrl };
  const artist = { id: 'night', name: 'Night Group', artworkUrl: thumbnailUrl };
  const album = { id: 'record', title: 'Night Record', artist: 'Night Group', kind: 'album', artworkUrl: thumbnailUrl };
  const local = { id: 'local', title: 'Local File', artist: 'Local Artist', source: 123 };
  let library = { ...initialLibrary, saved: [track.id], onlineTracks: [publicTrack] };
  library = toggleSavedAlbum(toggleFollowedArtist(library, artist), album);
  library = recordListening(library, { type: 'start', track: publicTrack, at: timestamp });
  library = recordListening(library, { type: 'progress', track: publicTrack, position: 70, seconds: 14, at: timestamp + 14000 });
  library = recordListening(library, { type: 'start', track: local, at: timestamp + 15000 });
  let snapshot;
  const storage = {
    setItem(_key, value) { snapshot = value; },
    getItem() { return snapshot; },
  };
  await saveLibrary(storage, library);
  assert.doesNotMatch(snapshot, /Travel Song|Night Group|Night Record|external-artwork|token=private/);
  assert.doesNotMatch(JSON.stringify(exportListeningData(library)), /Travel Song|Night Group|Night Record|external-artwork|token=private/);
  const offline = await loadLibrary(storage);
  assert.deepEqual(offline.onlineTracks, [{ id: track.id }]);
  assert.deepEqual(offline.followedArtists, [{ id: artist.id }]);
  assert.deepEqual(offline.savedAlbums, [{ id: album.id, kind: 'album' }]);
  assert.equal(listeningSummary(offline).recent[0].track.title, local.title);
  assert.equal(listeningSummary(offline).seconds, 14);
  assert.equal(hydrateLibrary(offline, {}), offline);
  assert.equal(hydrateLibrary(offline, { tracks: [{ ...publicTrack, availability: 'private' }] }), offline);
  await saveLibrary(storage, updateProfile(offline, { name: 'Edited offline' }));
  const reopened = await loadLibrary(storage);
  const online = hydrateLibrary(reopened, { tracks: [publicTrack], artists: [artist], collections: [album] });
  assert.equal(online.profile.name, 'Edited offline');
  assert.equal(online.onlineTracks[0].title, publicTrack.title);
  assert.equal(online.followedArtists[0].name, artist.name);
  assert.equal(online.savedAlbums[0].title, album.title);
  assert.equal(listeningSummary(online).continueListening[0].position, 70);
  assert.equal(hydrateLibrary(toggleFollowedArtist(offline, artist), { artists: [artist] }).followedArtists.length, 0);
});

test('serializes overlapping writes and recovers the queue after a persistence error', async () => {
  let releaseFirst;
  let persisted = null;
  const calls = [];
  const storage = {
    getItem(key) {
      assert.equal(key, libraryStorageKey);
      return Promise.resolve(persisted);
    },
    setItem(key, value) {
      assert.equal(key, libraryStorageKey);
      calls.push(value);
      if (calls.length === 1) return new Promise(resolve => { releaseFirst = resolve; });
      if (calls.length === 3) return Promise.reject(new Error('Storage error'));
      persisted = value;
      return Promise.resolve();
    },
  };
  const first = recordSearch(initialLibrary, 'First');
  const second = recordSearch(first, 'Second');
  const latest = recordSearch(second, 'Latest');
  const firstWrite = saveLibrary(storage, first);
  const secondWrite = saveLibrary(storage, second);
  const reading = loadLibrary(storage);
  await Promise.resolve();
  assert.equal(calls.length, 1);
  releaseFirst();
  await Promise.all([firstWrite, secondWrite]);
  assert.deepEqual((await reading).searchHistory, ['Second', 'First']);
  const failure = saveLibrary(storage, first);
  const recovery = saveLibrary(storage, latest);
  await assert.rejects(failure, /Storage error/);
  await recovery;
  assert.deepEqual((await loadLibrary(storage)).searchHistory, ['Latest', 'Second', 'First']);
});

test('playlists keep a description and a local cover name, and preferences reject unknown values', () => {
  const stored = {
    saved: [],
    lists: [
      { id: 'a', title: '  Noches  ', ids: ['gold'], description: 'Para leer', cover: 'a-1.jpg', injected: { evil: true } },
      { id: 'b', title: 'Viaje', ids: [], description: 42, cover: '../../escape.png' },
    ],
    preferences: { theme: 'amoled', reduceMotion: true, libraryView: 'list', librarySort: 'alpha' },
  };
  const library = normalizeLibrary(stored);
  assert.deepEqual(library.lists, [
    { id: 'a', title: 'Noches', ids: ['gold'], description: 'Para leer', cover: 'a-1.jpg' },
    { id: 'b', title: 'Viaje', ids: [] },
  ]);
  assert.equal(library.preferences.reduceMotion, true);
  assert.equal(library.preferences.libraryView, 'list');
  const unchanged = updatePreferences(library, { libraryView: 'carousel', librarySort: 'random', reduceMotion: 'yes' });
  assert.equal(unchanged, library);
  assert.equal(updatePreferences(library, { librarySort: 'recent' }).preferences.librarySort, 'recent');
  assert.equal(updatePreferences(library, { librarySort: 'plays' }).preferences.librarySort, 'plays');
});

test('deleting an imported file removes it from favourites, playlists and history but nothing else', () => {
  const stored = {
    saved: ['file-a', 'gold'],
    lists: [{ id: 'mix', title: 'Mix', ids: ['file-a', 'gold', 'file-b'] }, { id: 'other', title: 'Otra', ids: ['gold'] }],
    imports: [{ id: 'file-a', filename: 'file-a.mp3', title: 'A' }, { id: 'file-b', filename: 'file-b.flac', title: 'B' }],
    history: [
      { track: { id: 'file-a', title: 'A', artist: 'Yo' }, lastPlayedAt: 2, seconds: 30, plays: 1 },
      { track: { id: 'gold', title: 'Gold Hour', artist: 'Folio Studio' }, lastPlayedAt: 1, seconds: 10, plays: 1 },
    ],
  };
  const library = normalizeLibrary(stored);
  const next = removeImportedTracks(library, ['file-a']);
  assert.deepEqual(next.imports.map(entry => entry.id), ['file-b']);
  assert.deepEqual(next.saved, ['gold']);
  assert.deepEqual(next.lists[0].ids, ['gold', 'file-b']);
  assert.equal(next.lists[1], library.lists[1]);
  assert.deepEqual(next.history.map(entry => entry.track.id), ['gold']);
  assert.equal(removeImportedTracks(library, ['gold']), library);
  assert.equal(removeImportedTracks(next, ['file-b']).imports.length, 0);
});

test('a private session records nothing until it ends, and hidden songs and photos are validated', () => {
  const start = 1_800_000_000_000;
  const track = { id: 'gold', title: 'Gold Hour', artist: 'Folio Studio' };
  const privateLibrary = setPrivateSession(initialLibrary, 6, start);
  assert.equal(isPrivateSession(privateLibrary, start + 60_000), true);
  assert.equal(recordListening(privateLibrary, { type: 'start', track, at: start + 60_000, id: 'p' }), privateLibrary);
  assert.equal(isPrivateSession(privateLibrary, start + 6 * 3_600_000 + 1), false);
  const after = recordListening(privateLibrary, { type: 'start', track, at: start + 7 * 3_600_000, id: 'q' });
  assert.equal(after.history.length, 1);
  assert.equal(isPrivateSession(setPrivateSession(privateLibrary, 0, start), start), false);

  const hidden = toggleHiddenTrack(initialLibrary, 'audius:abc');
  assert.deepEqual(hidden.hidden, ['audius:abc']);
  assert.deepEqual(toggleHiddenTrack(hidden, 'audius:abc').hidden, []);
  assert.equal(removeHistoryEntry(after, 'gold').history.length, 0);
  assert.equal(removeHistoryEntry(after, 'other'), after);

  const withPhoto = updateProfile(initialLibrary, { photo: 'profile-1.jpg' });
  assert.equal(withPhoto.profile.photo, 'profile-1.jpg');
  assert.equal(updateProfile(initialLibrary, { photo: '../escape.jpg' }), initialLibrary);
  assert.equal('photo' in updateProfile(withPhoto, { photo: null }).profile, false);

  const sections = updatePreferences(initialLibrary, { librarySections: ['Archivos', 'Artistas', 'Nope'] });
  assert.deepEqual(sections.preferences.librarySections, ['Artistas', 'Archivos']);
  // A library kept from before "Canciones" shows it where the favourites and the history were.
  assert.deepEqual(updatePreferences(initialLibrary, { librarySections: ['Playlists', 'Favoritos', 'Historial'] }).preferences.librarySections, ['Playlists', 'Canciones']);
  assert.equal(updatePreferences(initialLibrary, { librarySections: [] }), initialLibrary);
  assert.equal(updatePreferences(sections, { cellularQuality: 'ultra', dataSaver: 'yes' }), sections);
  // What older versions kept was never heard: nobody gets a lighter sound without having asked for it.
  assert.equal(updatePreferences(initialLibrary, { audioQuality: 'standard', cellularQuality: 'lossless' }), initialLibrary);
  assert.equal(updatePreferences(initialLibrary, { cellularQuality: 'light' }).preferences.cellularQuality, 'light');
});

test('what was heard counts as it was heard, though it is written down after the private session begins or ends', () => {
  const start = Date.UTC(2026, 10, 20, 9);
  // The last seconds of the session wait for their turn, and it is over when it comes.
  const ended = setPrivateSession(setPrivateSession(initialLibrary, 6, start), 0, start + 60_000);
  assert.equal(recordListening(ended, { type: 'progress', track, seconds: 8, at: start + 50_000, id: 'a', private: true }), ended);
  // Those of before it are of the listener's history.
  const begun = setPrivateSession(initialLibrary, 6, start);
  assert.equal(recordListening(begun, { type: 'progress', track, seconds: 8, at: start - 5000, id: 'b', private: false }).totals.seconds, 8);
});

test('a backup with details that are not what they should be is put back without them', () => {
  const backup = createLibraryBackup(initialLibrary);
  const sound = { id: 'MPREb_soundalbum', kind: 'album', title: 'Night Record', artist: 'Night Group', artworkUrls: ['https://a.example/1.jpg'], year: 2020 };
  Object.assign(backup.library, {
    savedAlbums: [sound, { id: 'MPREb_brokenalbum', kind: 'album', title: { toString: 'x' }, artist: ['Night Group'], artworkUrl: 7, artworkUrls: 'https://a.example', year: 2021 }, null, 4],
    followedArtists: [{ id: 'UC1234567890ab', name: { text: 'Night' }, handle: 'night' }],
  });
  const restored = restoreLibraryBackup(initialLibrary, JSON.stringify(backup));
  assert.deepEqual(restored.savedAlbums, [sound, { id: 'MPREb_brokenalbum', kind: 'album', year: 2021 }]);
  assert.deepEqual(restored.followedArtists, [{ id: 'UC1234567890ab', handle: 'night' }]);
});

test('a playlist of the catalogue saved with what a service wrote of itself loses only that', () => {
  const backup = createLibraryBackup(initialLibrary);
  const own = { id: 'VLPLofaperson01', kind: 'playlist', title: 'Para conducir', artist: 'Ana Pérez', description: 'De noche.' };
  Object.assign(backup.library, {
    savedAlbums: [own, { id: 'VLRDCLAK5uy_one', kind: 'playlist', title: 'Éxitos de YouTube Music', artist: 'YouTube Music', description: 'Lo que suena. Solo en YouTube Music.' },
      { id: 'MPREb_soundalbum', kind: 'album', title: 'Live at YouTube', artist: 'Night Group' }],
  });
  const { savedAlbums } = restoreLibraryBackup(initialLibrary, JSON.stringify(backup));
  assert.deepEqual(savedAlbums[0], own);
  assert.deepEqual(savedAlbums[1], { id: 'VLRDCLAK5uy_one', kind: 'playlist', title: 'Éxitos', artist: undefined, description: 'Lo que suena.' });
  // The name of a record is its own.
  assert.equal(savedAlbums[2].title, 'Live at YouTube');
});

test('radio stations add listening time but never count as songs or artists', () => {
  const station = { id: 'radio:00526b4f-47a3-432d-baca-f914c1273f0b', title: 'KEXP', artist: 'The United States Of America' };
  const song = { id: 'gold', title: 'Gold Hour', artist: 'Folio Studio' };
  let library = recordListening(initialLibrary, { type: 'start', track: station, at: 1, id: 'a' });
  library = recordListening(library, { type: 'progress', track: station, at: 2, seconds: 600, id: 'b' });
  library = recordListening(library, { type: 'start', track: song, at: 3, id: 'c' });
  library = recordListening(library, { type: 'progress', track: song, at: 4, seconds: 30, id: 'd' });
  const summary = listeningSummary(library);
  assert.equal(summary.seconds, 630);
  assert.equal(summary.plays, 1);
  assert.deepEqual(summary.topTracks.map(entry => entry.track.id), ['gold']);
  assert.deepEqual(summary.topArtists.map(artist => artist.name), ['Folio Studio']);
  assert.equal(summary.recent.length, 2);
});

test('the welcome is only for a library nobody has used', () => {
  assert.equal(isNewLibrary(initialLibrary), true);
  assert.equal(isNewLibrary(updatePreferences(initialLibrary, { welcomed: true })), false);
  assert.equal(isNewLibrary(normalizeLibrary({ saved: ['a'], lists: [] })), false, 'whoever already used the app does not see it');
  assert.equal(normalizeLibrary({ saved: [], lists: [], preferences: { welcomed: true, lastBackupAt: 5 } }).preferences.lastBackupAt, 5);
});

test('a backup carries the covers and the photo, and only sound pictures come back', () => {
  const library = normalizeLibrary({ saved: [], lists: [{ id: 'mix', title: 'Coche', ids: [], cover: 'mix-1.jpg', sort: 'title' }, { id: 'big', title: 'Grande', ids: [], cover: 'big-1.png' }],
    profile: { name: 'Ana', photo: 'profile-1.jpg' } }, true);
  assert.deepEqual(libraryImages(library), ['profile-1.jpg', 'mix-1.jpg', 'big-1.png']);
  // The cover of "big" did not fit.
  const images = imagesOfBackup(library, new Map([['mix-1.jpg', 'QUJD'], ['profile-1.jpg', 'REVG']]));
  const backup = JSON.parse(JSON.stringify(createLibraryBackup(library, timestamp, images)));
  const restored = restoreLibraryBackup(initialLibrary, backup);
  assert.equal(restored.lists[0].sort, 'title');
  const found = restorableImages(backup, restored);
  assert.deepEqual(found, [{ owner: 'mix', extension: 'jpg', data: 'QUJD' }, { owner: null, extension: 'jpg', data: 'REVG' }]);
  const done = withRestoredImages(restored, [{ owner: 'mix', filename: 'mix-2r.jpg' }, { owner: null, filename: 'profile-2r.jpg' }]);
  assert.equal(done.lists[0].cover, 'mix-2r.jpg');
  assert.equal(done.lists[1].cover, undefined);
  assert.equal(done.profile.photo, 'profile-2r.jpg');

  assert.deepEqual(restorableImages(createLibraryBackup(library), restored), [], 'copies made before had no pictures');
  const damaged = { images: { files: { '../x.jpg': 'QUJD', 'a.jpg': '<html>' }, covers: { mix: '../x.jpg', big: 'a.jpg', gone: 'a.jpg' }, photo: 'none.jpg' } };
  assert.deepEqual(restorableImages(damaged, restored), []);
});

test('only the files of the device and the songs of the app sound offline', () => {
  assert.equal(playsOffline({ id: 'file-1', source: { uri: 'file:///a.mp3' } }), true);
  assert.equal(playsOffline({ id: 'cc-dream-culture', source: 3 }), true);
  assert.equal(playsOffline({ id: 'youtube:redEyes0001', source: { uri: 'https://x' } }), false);
  assert.equal(playsOffline({ id: 'file-1' }), false);
});

test('a library backup keeps every song detail, restores without going online and leaves device files alone', () => {
  const song = { id: 'youtube:redEyes0001', providerId: 'youtube', externalId: 'redEyes0001', title: 'Red Eyes', artist: 'Karan Aujla',
    duration: 162, availability: 'public', artworkUrl: 'https://lh3.googleusercontent.com/red=w544-h544' };
  let library = normalizeLibrary({
    saved: [song.id], lists: [{ id: 'mix', title: 'Coche', ids: [song.id], cover: 'cover-mix.jpg' }],
    onlineTracks: [song], imports: [{ id: 'file-1', filename: 'song.mp3' }],
    followedArtists: [{ id: 'UCkaranAujla00000000000a', name: 'Karan Aujla' }],
    preferences: { crossfade: 6, theme: 'dark' }, profile: { name: 'Jehan' },
  }, true);
  library = recordListening(library, { type: 'completed', track: song, at: timestamp, seconds: 162, id: 'event-1' });
  const backup = JSON.parse(JSON.stringify(createLibraryBackup(library, timestamp)));
  assert.equal(backup.kind, 'velason-library-backup');
  assert.equal(backup.createdAt, '2026-11-25T12:00:00.000Z');
  assert.equal(backup.library.onlineTracks[0].title, 'Red Eyes', 'song details travel with the copy');
  assert.equal(backup.library.history[0].track.artworkUrl, song.artworkUrl);
  assert.equal(backup.library.imports, undefined, 'imported files stay on the device');
  assert.equal(backup.library.lists[0].cover, undefined);
  assert.equal(backup.library.profile.photo, undefined);

  // Another phone with its own imported music, cover and photo.
  const other = normalizeLibrary({ saved: [], lists: [{ id: 'mix', title: 'Old', ids: [], cover: 'cover-local.jpg' }],
    imports: [{ id: 'file-9', filename: 'mine.flac' }], profile: { name: 'Otro', photo: 'profile-1.jpg' } }, true);
  const restored = restoreLibraryBackup(other, JSON.stringify(backup));
  assert.deepEqual(restored.saved, [song.id]);
  assert.equal(restored.onlineTracks.find(entry => entry.id === song.id).title, 'Red Eyes');
  assert.equal(restored.history[0].track.title, 'Red Eyes');
  assert.equal(restored.history[0].plays, library.history[0].plays);
  assert.equal(restored.preferences.crossfade, 6);
  assert.equal(restored.profile.name, 'Jehan');
  assert.equal(restored.profile.photo, 'profile-1.jpg');
  assert.deepEqual(restored.imports, other.imports);
  assert.equal(restored.lists[0].cover, 'cover-local.jpg');
  assert.equal(restored.followedArtists[0].name, 'Karan Aujla');

  assert.throws(() => restoreLibraryBackup(other, '{"saved":[]}'), /no es una copia/);
  assert.throws(() => restoreLibraryBackup(other, 'not json'), /no es una copia/);
});

test('volume and accessibility preferences are kept, and nonsense is not', () => {
  const chosen = updatePreferences(initialLibrary, { volume: .4, playerVolume: false, highContrast: true, reduceTransparency: true, largeLyrics: true,
    bigControls: true, longNotices: true, announceSongs: true });
  const { preferences } = normalizeLibrary(JSON.stringify(chosen));
  assert.equal(preferences.volume, .4);
  assert.equal(preferences.playerVolume, false);
  for (const key of ['highContrast', 'reduceTransparency', 'largeLyrics', 'bigControls', 'longNotices', 'announceSongs']) assert.equal(preferences[key], true, key);
  const broken = updatePreferences(chosen, { volume: 'loud', bigControls: 'yes' }).preferences;
  assert.equal(broken.volume, .4);
  assert.equal(broken.bigControls, true);
  assert.equal(updatePreferences(chosen, { volume: 7 }).preferences.volume, 1);
  assert.equal(updatePreferences(chosen, { volume: -1 }).preferences.volume, 0);
});
