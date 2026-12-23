import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearListeningData, initialLibrary, recordListening, recordSearch } from '../src/library/listeningLibrary.js';
import { listeningPeriods, normalizeListeningDays, rankedArtists, rankedListening, recapTotals } from '../src/library/listeningStats.js';
import { discoverySeeds, relatedToFavorites } from '../src/library/recommendations.js';

const track = { id: 'import-x', title: 'Niebla', artist: 'Alba', album: 'Norte', genre: 'Ambient' };
const monday = new Date(2026, 1, 2, 11).getTime();
const sunday = new Date(2026, 1, 1, 22).getTime();

test('calendar listens count real starts and elapsed time, separate radio time, and reset with history', () => {
  let library = recordSearch(initialLibrary, 'Alba');
  assert.deepEqual(library.listeningDays, {});
  library = recordListening(library, { type: 'start', track, at: sunday, id: 'play1' });
  library = recordListening(library, { type: 'listen', track, at: sunday, seconds: 25, id: 'interval1' });
  library = recordListening(library, { type: 'listen', track, at: sunday, seconds: 25, id: 'interval1' });
  library = recordListening(library, { type: 'start', track, at: monday, id: 'play2' });
  const station = { ...track, id: 'radio:66faf0ee-63d0-4fa1-8120-2dafe2d88129' };
  library = recordListening(library, { type: 'start', track: station, at: monday });
  library = recordListening(library, { type: 'listen', track: station, seconds: 37, at: monday });
  assert.deepEqual(library.listeningDays, { '2026-02-01': { plays: 1, seconds: 25 }, '2026-02-02': { plays: 1, seconds: 37 } });
  assert.deepEqual(listeningPeriods(library.listeningDays, 'week', monday, 2).map(p => [p.key, p.plays]),
    [['2026-02-02', 1], ['2026-01-26', 1]]);
  assert.equal(listeningPeriods(library.listeningDays, 'month', monday, 2)[0].seconds, 62);
  assert.deepEqual(clearListeningData(library).listeningDays, {});
  const privateSession = { ...initialLibrary, preferences: { ...initialLibrary.preferences, privateUntil: monday + 60_000 } };
  assert.deepEqual(recordListening(privateSession, { type: 'start', track, at: monday }).listeningDays, {});
});

test('ignores invalid days and preserves separate albums by different artists', () => {
  assert.deepEqual(normalizeListeningDays({ '2026-02-30': { plays: 2 }, '2026-02-01': { plays: 1.8, seconds: -1 } }),
    { '2026-02-01': { plays: 1, seconds: 0 } });
  const ranks = rankedListening([{ track, seconds: 62, plays: 1 },
    { track: { ...track, artist: 'Vega', id: 'other', genres: ['Rock', 'Indie'] }, seconds: 125, plays: 2 }]);
  assert.deepEqual(ranks.albums.map(entry => entry.detail), ['Vega', 'Alba']);
  assert.deepEqual(ranks.genres.map(entry => entry.name), ['Indie', 'Rock', 'Ambient']);
});

/** Songs by their artist fields, each heard for its own number of seconds. */
const heard = songs => songs.map(({ seconds, plays = 1, ...fields }, index) => ({ track: { id: 'song' + index, title: 'Canción', ...fields }, seconds, plays }));

test('an artist heard from several places counts once, and two of the same name in one catalog stay two', () => {
  const channel = 'UC0123456789abcdef';
  const mbid = '0a1b2c3d-0000-4000-8000-000000000009';
  const artists = rankedArtists(heard([
    { artist: 'Rosalia', seconds: 500 },
    { artist: 'Rosalía', artistId: mbid, seconds: 900 },
    { artist: 'ROSALÍA y Travis Scott', primaryArtist: 'ROSALÍA', creatorId: channel, seconds: 100, plays: 3 },
    { artist: 'Rosalía feat. Tokischa', seconds: 10 },
    { artist: 'Rosalía', creatorId: 'UCfedcba9876543210', seconds: 40 },
  ]));
  assert.deepEqual(artists, [
    { id: channel, name: 'ROSALÍA', seconds: 1510, plays: 6 },
    { id: 'UCfedcba9876543210', name: 'Rosalía', seconds: 40, plays: 1 },
  ]);
  assert.deepEqual(rankedArtists(heard([{ artist: 'Rosalía', artistId: mbid, seconds: 9 }])),
    [{ id: 'musicbrainz:artist:' + mbid, mbid, kind: 'mb-artist', name: 'Rosalía', seconds: 9, plays: 1 }]);
});

test('an artist keeps the whole of its name, and songs without an artist are nobody’s', () => {
  const names = songs => rankedArtists(heard(songs)).map(artist => artist.name);
  const tyler = { artist: 'Tyler, The Creator', creatorId: 'UCtylertyler' };
  assert.deepEqual(names([{ ...tyler, seconds: 9 }, { artist: 'Tyler, The Creator', seconds: 20 }]), ['Tyler, The Creator']);
  // A joint album is credited to both; any song of the artist alone gives the name.
  assert.deepEqual(names([{ artist: 'Vega y Luna', creatorId: 'UCvegavegavega', seconds: 9 }, { artist: 'Vega', creatorId: 'UCvegavegavega', seconds: 9 }]), ['Vega']);
  assert.deepEqual(names([{ artist: 'Vega, Luna', seconds: 9 }, { artist: 'Vega y Alba', seconds: 9 }, { artist: 'Guns N’ Roses', seconds: 5 }, { artist: "Guns N' Roses", seconds: 1 }]),
    ['Vega', 'Guns N’ Roses']);
  assert.deepEqual(names([{ artist: 'Tu música', seconds: 9 }, { artist: 'Varios artistas', seconds: 9 }, { artist: '', seconds: 9 }, { artist: '†††', seconds: 1 }]), ['†††']);
});

test('an album keeps its songs with guests, and is one from every catalog', () => {
  const artist = { creatorId: 'UCkarolkarol', album: 'Tropicoqueta' };
  const { albums } = rankedListening(heard([
    { ...artist, artist: 'KAROL G', primaryArtist: 'KAROL G', seconds: 50 },
    { ...artist, artist: 'KAROL G y Feid', primaryArtist: 'KAROL G', seconds: 40 },
    { artist: 'Karol G', artistId: '0a1b2c3d-0000-4000-8000-000000000009', releaseGroupId: 'rg', album: 'Tropicoqueta', seconds: 5 },
    // The songs of a compilation are by many, and MusicBrainz knows that they are one album.
    { artist: 'Alba', releaseGroupId: 'compilation', album: 'Verano', seconds: 30 },
    { artist: 'Vega', releaseGroupId: 'compilation', album: 'Verano', seconds: 30 },
  ]));
  assert.deepEqual(albums.map(({ name, seconds }) => [name, seconds]), [['Tropicoqueta', 95], ['Verano', 60]]);
});

test('the recap is of this year, or of the last one with music until the new one has some', () => {
  const days = { '2026-02-01': { plays: 2, seconds: 120 }, '2026-03-05': { plays: 5, seconds: 900 }, '2026-12-31': { plays: 1, seconds: 60 } };
  const december = new Date(2026, 11, 31, 20).getTime();
  assert.deepEqual(recapTotals(days, december),
    { year: 2026, current: true, yearSeconds: 1080, yearPlays: 8, monthSeconds: 60, peak: { key: '2026-03-05', seconds: 900 } });
  const january = new Date(2027, 0, 1, 9).getTime();
  assert.deepEqual(recapTotals(days, january),
    { year: 2026, current: false, yearSeconds: 1080, yearPlays: 8, monthSeconds: 0, peak: { key: '2026-03-05', seconds: 900 } });
  assert.equal(recapTotals({ ...days, '2027-01-01': { plays: 1, seconds: 30 } }, january).yearSeconds, 30);
  assert.deepEqual(recapTotals({}, january), { year: 2027, current: true, yearSeconds: 0, yearPlays: 0, monthSeconds: 0, peak: null });
});

test('saved albums, favorites and meaningful repeated listening seed discovery without searches or private listening', () => {
  let library = recordSearch(initialLibrary, 'Unrelated artist');
  assert.deepEqual(discoverySeeds(library, [], monday), { artists: [], genre: '' });
  library = { ...library, savedAlbums: [{ id: 'album1', artist: 'Vega', artistId: 'artist-mbid' }] };
  assert.ok(discoverySeeds(library, [], monday).artists.some(seed => seed.artistId === 'artist-mbid'));
  for (let i = 0; i < 4; i++) {
    library = recordListening(library, { type: 'start', track, at: monday - i * 180_000 });
    library = recordListening(library, { type: 'complete', track, seconds: 170, at: monday - i * 180_000 + 170_000 });
  }
  const favorite = { ...track, artist: 'Luna', genre: 'Rock', id: 'fav1' };
  const seeds = discoverySeeds(library, [favorite], monday);
  assert.ok(seeds.artists.some(seed => seed.name === 'Alba'));
  assert.ok(seeds.artists.some(seed => seed.name === 'Luna' && seed.favoriteSong));
  const related = { ...track, title: 'Amanecer', artist: 'Luna', id: 'song2' };
  assert.deepEqual(relatedToFavorites([favorite, related, { ...track, genre: 'Pop' }], [favorite]), [related]);
});
