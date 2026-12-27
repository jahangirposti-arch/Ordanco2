import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearListeningData, initialLibrary, recordListening, recordSearch } from '../src/library/listeningLibrary.js';
import { listeningPeriods, normalizeListeningDays, rankedArtists, rankedListening, recapTotals } from '../src/library/listeningStats.js';
import { covering, uncovered } from '../src/app/covering.js';
import { fitting, minutes, minutesWord, playsText, recapBars, recapDays, tallest } from '../src/screens/recapFigures.js';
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

test('the bars of the recap are the months of the year, or the days of its only month', () => {
  assert.equal(recapBars(undefined, 2026), null);
  // One day alone has nothing to be compared with, and those of other years do not count.
  assert.equal(recapBars({ '2026-12-26': { plays: 3, seconds: 600 }, '2025-12-26': { plays: 3, seconds: 600 } }, 2026), null);
  const month = recapBars({ '2026-02-01': { plays: 2, seconds: 120 }, '2026-02-28': { plays: 5, seconds: 900 }, '2026-02-10': { plays: 1, seconds: 0 } }, 2026);
  assert.equal(month?.unit, 'day');
  assert.equal(month?.bars.length, 28);
  assert.deepEqual(month?.bars.filter(bar => bar.seconds).map(bar => [bar.key, bar.plays]), [['1', 2], ['28', 5]]);
  assert.equal(new Date(month?.bars[27].at ?? 0).getDate(), 28);
  const year = recapBars({ '2026-02-01': { plays: 2, seconds: 120 }, '2026-02-02': { plays: 1, seconds: 60 }, '2026-12-31': { plays: 5, seconds: 900 } }, 2026);
  assert.equal(year?.unit, 'month');
  assert.deepEqual(year?.bars.map(bar => bar.seconds), [0, 180, 0, 0, 0, 0, 0, 0, 0, 0, 0, 900]);
  assert.equal(tallest(year?.bars ?? []).key, '12');
  assert.equal(new Date(tallest(year?.bars ?? []).at).getMonth(), 11);
});

test('the recap knows the longest run of days with music, across the end of a month', () => {
  const heard = { plays: 1, seconds: 60 };
  assert.deepEqual(recapDays(undefined, 2026), { count: 0, streak: 0 });
  assert.deepEqual(recapDays({ '2026-03-01': heard, '2026-01-31': heard, '2026-02-01': heard, '2026-02-02': heard, '2025-12-31': heard, '2026-02-03': { plays: 0, seconds: 0 }, '2026-02-04': heard }, 2026), { count: 5, streak: 3 });
  // The clocks change in between.
  assert.equal(recapDays({ '2026-03-28': heard, '2026-03-29': heard, '2026-03-30': heard }, 2026).streak, 3);
});

test('the words of the recap agree with their figures, and its titles fit where they go', () => {
  assert.deepEqual([minutes(119), minutesWord(119), minutes(4_560_000), minutesWord(0)], ['1', 'minuto', '76.000', 'minutos']);
  assert.deepEqual([playsText(1), playsText(2)], ['1 reproducción', '2 reproducciones']);
  const place = { width: 600, most: 150, least: 40 };
  assert.equal(fitting('Wham!', place), 150);
  const long = fitting('Los Fabulosos Cadillacs', place);
  assert.ok(long < 150 && long > 40);
  // A word is not cut in two, however few there are.
  assert.ok(fitting('Supercalifragilistico', place) * 21 * .43 <= 602);
  assert.equal(fitting('Una canción con un título que no se acaba nunca, de los que hay en los discos en directo (versión extendida)', place), 40);
});

test('the player waits for what covers the app to have gone', () => {
  const told = [];
  uncovered(() => told.push('at once'));
  let then = null;
  const free = covering(next => { then = next; });
  uncovered(() => told.push('after it'));
  assert.deepEqual(told, ['at once']);
  then();
  assert.deepEqual(told, ['at once', 'after it']);
  // One that says it late does not take away the word of the one that came next.
  const later = covering(next => next());
  free();
  uncovered(() => told.push('through the next one'));
  later();
  uncovered(() => told.push('free'));
  assert.deepEqual(told.slice(2), ['through the next one', 'free']);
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
