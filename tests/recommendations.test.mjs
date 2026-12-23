import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialLibrary, recordListening, toggleFollowedArtist, updatePreferences } from '../src/library/listeningLibrary.js';
import { buildRecommendations, listeningSeeds } from '../src/library/recommendations.js';

const now = new Date(2026, 10, 25, 12).getTime();
const day = 24 * 60 * 60 * 1000;

function track(id, artist, genre = 'Ambient', fields = {}) {
  return {
    id: `audius:${id}`, title: `Song ${id}`, artist, creatorId: artist,
    creatorHandle: artist, genre, providerId: 'audius', availability: 'public',
    source: { uri: `https://api.audius.co/v1/tracks/${id}/stream?app_name=FolioFM` },
    ...fields,
  };
}

test('uses only playable provider catalog tracks and excludes recent skips and heard weekly candidates', () => {
  const available = track('Release1', 'artist-a');
  const heard = track('Release2', 'artist-b');
  const skipped = track('Release3', 'artist-c');
  const locked = track('Locked', 'artist-d', 'Ambient', { availability: 'restricted' });
  const nonPlayable = track('Withdrawn', 'artist-e', 'Ambient', { isPlayable: false });
  const localDemo = { id: 'gold', title: 'Gold Hour', artist: 'Folio Studio', source: 1 };
  const imposter = track('Other', 'artist-f', 'Ambient', { availability: undefined, source: { uri: 'https://example.com/unknown.mp3' } });
  let library = recordListening(initialLibrary, { type: 'start', track: heard, at: now - day });
  library = recordListening(library, { type: 'complete', track: heard, seconds: 100, at: now - day });
  library = recordListening(library, { type: 'skip', track: skipped, at: now - 1000 });
  const result = buildRecommendations(library, [available, available, heard, skipped, locked, nonPlayable, localDemo, imposter], { now });
  assert.deepEqual(new Set(result.daily.map(item => item.id)), new Set([available.id, heard.id]));
  assert.deepEqual(result.weekly, [available]);
  assert.deepEqual(result.replay, [heard]);
  assert.deepEqual(result.discoverArtists.map(artist => artist.id), [available.creatorId]);
  assert.deepEqual(buildRecommendations(library, [], { now }).daily, []);
});

test('uses real favorites, follows and listening genres without mutating playback or candidate data', () => {
  const favorite = track('Fav', 'ArtistA');
  const followed = track('Followed', 'ArtistB');
  const similar = track('Similar', 'ArtistC');
  const unfamiliar = track('Unfamiliar', 'ArtistD', 'Metal');
  let library = { ...initialLibrary, saved: [favorite.id], onlineTracks: [favorite] };
  library = toggleFollowedArtist(library, { id: followed.creatorId, name: followed.artist });
  library = recordListening(library, { type: 'start', track: favorite, at: now - day });
  library = recordListening(library, { type: 'listen', track: favorite, seconds: 90, at: now - day });
  const candidates = Object.freeze([unfamiliar, favorite, followed, similar]);
  const result = buildRecommendations(library, candidates, { now });
  assert.deepEqual(result.favorites, [favorite]);
  assert.deepEqual(result.similar, [followed, similar]);
  assert.deepEqual(result.replay, [favorite]);
  assert.deepEqual(result.preferredGenres, ['Ambient']);
  assert.ok(result.discoverArtists.every(artist => artist.id !== followed.creatorId));
  assert.deepEqual(candidates, [unfamiliar, favorite, followed, similar]);
});

test('rotates mixes on local day and week boundaries and gives different artists room', () => {
  const candidates = Array.from({ length: 18 }, (_, index) => track(
    `Track${index}`, `Artist${Math.floor(index / 3)}`, 'Rock', { playCount: 100 },
  ));
  const first = buildRecommendations(initialLibrary, candidates, { now, limit: 8 });
  const repeated = buildRecommendations(initialLibrary, candidates, { now, limit: 8 });
  const tomorrow = buildRecommendations(initialLibrary, candidates, { now: now + day, limit: 8 });
  const nextWeek = buildRecommendations(initialLibrary, candidates, { now: now + day * 7, limit: 8 });
  assert.deepEqual(first, repeated);
  assert.notDeepEqual(first.daily, tomorrow.daily);
  assert.deepEqual(first.weekly, tomorrow.weekly);
  assert.notDeepEqual(first.weekly, nextWeek.weekly);
  assert.ok(new Set(first.daily.map(item => item.creatorId)).size >= 4);
  assert.equal(first.daily.length, 8);
  assert.equal(new Set(first.daily.map(item => item.id)).size, 8);
});

test('filters duplicate recordings from mixes and recognizes history and saved aliases across services', () => {
  const original = track('Original', 'Kevin MacLeod', 'Ambient', { isrc: 'USUAN1300046', duration: 196 });
  const alias = { ...original, id: 'commons:108', providerId: 'commons' };
  const fresh = track('Fresh', 'Artist');
  let library = { ...initialLibrary, saved: [alias.id, original.id], onlineTracks: [alias, original] };
  library = recordListening(library, { type: 'complete', track: alias, at: now - day, seconds: 196 });
  const mixes = buildRecommendations(library, [original, alias, fresh], { now });
  assert.deepEqual(mixes.weekly, [fresh]);
  assert.deepEqual(mixes.replay, [original]);
  assert.deepEqual(mixes.favorites, [alias]);
  assert.equal(mixes.daily.length, 2);
  const otherSourceOnly = buildRecommendations(library, [original, fresh], { now });
  assert.deepEqual(otherSourceOnly.weekly, [fresh]);
  assert.deepEqual(otherSourceOnly.replay, [original]);
});

test('For You uses meaningful listens across catalogs and stops using history when disabled', () => {
  const listened = { id: 'import-1', title: 'Introducción', artist: 'Kimiko Ishizaka', genre: 'Classical' };
  const skipped = track('Skip', 'Metal Artist', 'Metal');
  const related = { ...track('Aria', 'Kímiko Ishizaka', 'Clásica'), id: 'commons:110910555', providerId: 'commons' };
  const sameGenre = { ...track('Sonata', 'Alton', 'Clásica'), id: 'commons:2639415', providerId: 'commons' };
  let library = recordListening(initialLibrary, { type: 'listen', track: listened, seconds: 35, at: now });
  library = recordListening(library, { type: 'start', track: skipped, at: now });
  library = recordListening(library, { type: 'skip', track: skipped, seconds: 5, at: now });
  assert.deepEqual(listeningSeeds(library, now), {
    artists: [{ name: 'Kimiko Ishizaka', creatorId: undefined, providerId: '' }], genre: 'clasica',
  });
  assert.deepEqual(buildRecommendations(library, [sameGenre, skipped, related], { now }).forYou, [related, sameGenre]);
  const privateLibrary = updatePreferences(library, { historyEnabled: false });
  assert.deepEqual(listeningSeeds(privateLibrary, now), { artists: [], genre: '' });
  assert.deepEqual(buildRecommendations(privateLibrary, [related, sameGenre], { now }).forYou, []);
});
