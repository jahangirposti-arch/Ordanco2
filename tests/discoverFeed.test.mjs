import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFeed, clipOf, withMore, withSimilar } from '../src/library/discoverFeed.js';

const song = (id, artist = 'Artista ' + id, extra = {}) => ({ id, title: 'Canción ' + id, artist, duration: 200, ...extra });
const many = (prefix, count) => Array.from({ length: count }, (_, index) => song(prefix + index));
const ids = feed => feed.map(card => card.track.id);
/** The same numbers in every run. */
function steady(seed = 1) {
  let value = seed;
  return () => { value = (value * 16807) % 2147483647; return value / 2147483647; };
}

test('the feed only has songs the listener does not know, whichever recording they have of them', () => {
  const fresh = [...many('n', 8), song('saved'), song('video', 'Artista heard', { title: 'Canción heard (Official Video)', duration: 260 }), song('hidden'), song('n3')];
  const feed = buildFeed({ fresh, known: [song('saved'), song('heard')], hidden: ['hidden'], random: steady() });
  assert.deepEqual(ids(feed).sort(), ids(many('n', 8).map(track => ({ track }))));
});

test('the first ones Home found come out near the start, never in the same order', () => {
  const fresh = many('n', 60);
  const one = ids(buildFeed({ fresh, random: steady(3) }));
  assert.notDeepEqual(one, ids(buildFeed({ fresh, random: steady(9) })));
  assert.ok(one.slice(0, 10).every(id => Number(id.slice(1)) < 20));
});

test('what came out already waits until there is hardly anything else, and then the oldest comes first', () => {
  const fresh = many('n', 10);
  const seen = ['n7', 'n2', 'n0', 'n1'];
  assert.deepEqual(ids(buildFeed({ fresh, seen, random: steady() })).filter(id => seen.includes(id)), []);
  const nearly = [...seen, 'n3', 'n4', 'n5', 'n6'];
  const feed = ids(buildFeed({ fresh, seen: nearly, random: steady() }));
  assert.deepEqual(feed.slice(0, 2).sort(), ['n8', 'n9']);
  assert.deepEqual(feed.slice(2), nearly);
});

test('a singer rests between two of their songs while there are others', () => {
  const fresh = ['x', 'y', 'z'].flatMap(name => Array.from({ length: 4 }, (_, index) => song(name + index, name)));
  for (let seed = 1; seed < 30; seed++) {
    const feed = buildFeed({ fresh, random: steady(seed) });
    assert.equal(feed.length, 12);
    assert.ok(feed.slice(0, 6).every(({ track }, at) => !at || track.artist !== feed[at - 1].track.artist));
  }
});

test('a liked song brings others like it, after the card that is already loaded, and says why', () => {
  const feed = buildFeed({ fresh: many('n', 6), random: () => 0 });
  const next = withSimilar(feed, 1, 'Canción n1', [song('n4'), song('s1'), song('known'), song('s2'), song('gone'), song('s3'), song('s4')], { known: [song('known')], seen: ['gone'] });
  assert.deepEqual(ids(next), ['n0', 'n1', 'n2', 's1', 'n3', 's2', 'n4', 's3', 'n5']);
  assert.deepEqual(next.filter(card => card.because).map(card => [card.track.id, card.because]), [['s1', 'Canción n1'], ['s2', 'Canción n1'], ['s3', 'Canción n1']]);
  assert.equal(withSimilar(feed, 1, 'Canción n1', [song('n0')]), feed);
  assert.equal(withSimilar(feed, 9, 'Canción n1', [song('s1')]), feed);
});

test('on the last card, those like it are what comes next', () => {
  const feed = buildFeed({ fresh: many('n', 2), random: () => 0 });
  assert.deepEqual(ids(withSimilar(feed, 1, 'Canción n1', many('s', 5))), ['n0', 'n1', 's0', 's1', 's2']);
});

test('the feed goes on with what is new to it', () => {
  const feed = buildFeed({ fresh: many('n', 3), random: () => 0 });
  assert.deepEqual(ids(withMore(feed, [song('n1'), song('m1'), song('m2'), song('old')], { seen: ['old'] })), ['n0', 'n1', 'n2', 'm1', 'm2']);
  assert.equal(withMore(feed, [song('n1')]), feed);
});

test('a song starts just before its first chorus and is heard until it is over, for about half a minute', () => {
  assert.deepEqual(clipOf([{ start: 50, end: 66 }, { start: 110, end: 126 }], 200), { start: 48.6, end: 76.6, from: 'chorus' });
  assert.equal(clipOf([{ start: 50, end: 88 }], 200).end, 88.4);
  assert.equal(clipOf([{ start: 50, end: 190 }], 200).end, 48.6 + 48);
  assert.deepEqual(clipOf([{ start: .5, end: 12 }], 200), { start: 0, end: 28, from: 'chorus' });
  assert.equal(clipOf([{ start: 90, end: 105, name: 'lo más repetido' }], 200).from, 'replayed');
});

test('without a chorus it starts well under way, and a short song is heard whole', () => {
  assert.deepEqual(clipOf([], 200), { start: 54, end: 82, from: 'middle' });
  assert.equal(clipOf([], 900).start, 70);
  assert.deepEqual(clipOf([], 40), { start: 0, end: 28, from: 'middle' });
  assert.deepEqual(clipOf([], 20), { start: 0, end: 20, from: 'middle' });
  assert.deepEqual(clipOf([], 0), { start: 0, end: 28, from: 'middle' });
  // A chorus that is not in this recording.
  assert.equal(clipOf([{ start: 198, end: 210 }], 200).from, 'middle');
});
