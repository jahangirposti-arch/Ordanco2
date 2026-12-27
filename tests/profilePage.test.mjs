import assert from 'node:assert/strict';
import { test } from 'node:test';
import { haloCounts, haloMeasures, latestHeard, onRays, rayAngle, rayAt, rayLength, rayName } from '../src/components/haloShape.js';
import { pictureAt } from '../src/components/pictureAt.js';
import { phoneWall, spinesFrom, spinesOf, wallOf } from '../src/components/wallShape.js';
import { rankedListening } from '../src/library/listeningStats.js';

/** Where the middle of a ray is, from the centre of the halo. */
const middleOf = (index, count, far) => {
  const angle = rayAngle(index, count) * Math.PI / 180;
  return [Math.sin(angle) * far, -Math.cos(angle) * far];
};

test('the rays go round the photo from the start of the foot to its end, and a touch finds the one under it', () => {
  for (const count of Object.values(haloCounts)) {
    const { photo, inner, longest, thick } = haloMeasures(312, count);
    assert.ok(inner > photo / 2 + 8, 'the rays start clear of the photo');
    assert.ok(inner + longest <= 156, 'and do not go out of the halo');
    const between = Math.hypot(...middleOf(1, count, inner).map((value, axis) => value - middleOf(0, count, inner)[axis]));
    assert.ok(between > thick + 1.5, `${count} rays have air between them`);
    assert.equal(rayAngle(0, count), -rayAngle(count - 1, count));
    for (let index = 0; index < count; index++) {
      const at = middleOf(index, count, inner + longest / 2);
      assert.equal(rayAt(...at, count), index);
      assert.ok(onRays(...at, inner, 156));
    }
  }
  // Under the foot a finger that goes round stays at the nearest end; a touch there, on the photo or out of the halo is of no ray.
  assert.equal(rayAt(-10, 120, 60), 0);
  assert.equal(rayAt(10, 120, 60), 59);
  assert.ok(!onRays(0, 120, 80, 156) && !onRays(10, -20, 80, 156) && !onRays(0, -190, 80, 156));
});

test('a ray is as long as what was heard, and a silent day is a dot that cannot be taken for a short one', () => {
  const measures = haloMeasures(312, 60);
  assert.equal(rayLength(0, 3600, measures), measures.thick);
  assert.equal(rayLength(0, 0, measures), measures.thick);
  assert.equal(rayLength(3600, 3600, measures), measures.longest);
  assert.ok(Math.abs(rayLength(1800, 3600, measures) - measures.longest / 2) <= .5);
  assert.ok(rayLength(1, 36_000, measures) > measures.thick * 2);
});

test('the halo tells of the last day with music until one is chosen, by its name', () => {
  const row = (seconds, plays = 0) => ({ seconds, plays });
  assert.equal(latestHeard([row(5), row(60), row(0, 1), row(0)]), 2);
  assert.equal(latestHeard([row(0), row(0)]), 1);
  const at = new Date(2026, 11, 26, 12).getTime();
  assert.deepEqual([rayName('day', at, 0), rayName('day', at, 1), rayName('week', at, 0), rayName('week', at, 1), rayName('month', at, 0)], ['Hoy', 'Ayer', 'Esta semana', 'La semana pasada', 'Este mes']);
  assert.match(rayName('day', at, 5), /^Sáb.* 26 dic/);
  assert.match(rayName('week', at, 5), /^Semana del 26 dic/);
  assert.equal(rayName('month', at, 3), 'Diciembre de 2026');
});

test('the wall of artists has no hole in it, whatever the page and however many there are', () => {
  for (let width = 560; width <= 1680; width += 20) {
    for (let count = 3; count <= 10; count++) {
      const { columns, across, down, shown } = wallOf({ width, count, gap: 8, tallest: 196 });
      assert.equal(shown, 1 + 2 * (columns - 2), `${count} artists in ${width}`);
      assert.ok(shown <= count && across >= 140 && down <= 196);
      assert.ok(Math.abs(across * columns + 8 * (columns - 1) - width) < 1e-6);
    }
  }
  for (const width of [288, 353, 390, 400]) {
    const { first, height, side, half } = phoneWall(width, 8);
    assert.equal(first + 8 + side, width);
    assert.equal(half * 2 + 8, height);
    assert.ok(first > side * 1.4 && side >= 100);
  }
});

test('the row of artists fills the page with all of them, and every closed one can be pointed at', () => {
  for (let width = spinesFrom; width <= 1680; width += 20) {
    for (let count = 1; count <= 10; count++) {
      const { alike, open, closed, height } = spinesOf({ width, count, gap: 6 });
      assert.ok(Math.abs(open + closed * (count - 1) + 6 * (count - 1) - width) < 1e-6, `${count} artists in ${width}`);
      assert.ok(alike ? open === closed && open >= 132 : closed >= 40 && open >= closed * 1.8);
      assert.ok(height >= 300 && height <= 420);
    }
  }
});

test('the picture of an artist is cut to its place, and the one there is comes after it', () => {
  const urls = ['https://lh3.googleusercontent.com/abc=w226-h226-p-l90-rj', 'https://elsewhere.example/one.jpg'];
  assert.deepEqual(pictureAt({ artworkUrls: urls, artworkUrl: urls[0] }, 214, 268, 3),
    ['https://lh3.googleusercontent.com/abc=w660-h827-p-l90-rj', ...urls]);
  assert.deepEqual(pictureAt({}, 100, 100, 2), []);
  assert.match(pictureAt({ artworkUrl: urls[0] }, 900, 1200, 3)[0], /=w1200-h1500-/);
});

test('an album comes with the song of it that knows its page', () => {
  const song = (id, more) => ({ track: { id, title: id, artist: 'Alba', album: 'Norte', ...more }, seconds: 60, plays: 1 });
  const { albums } = rankedListening([song('file'), song('ytm:one', { providerId: 'youtube', albumId: 'MPREb_norte' }), song('ytm:two', { providerId: 'youtube', albumId: 'MPREb_other' })]);
  assert.deepEqual(albums.map(({ name, seconds, track }) => [name, seconds, track.id]), [['Norte', 180, 'ytm:one']]);
  assert.equal(rankedListening([song('file')]).albums[0].track.id, 'file');
});
