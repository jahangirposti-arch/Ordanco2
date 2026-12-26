import assert from 'node:assert/strict';
import test from 'node:test';
import { fullResolution, isVideoStill, keepCover, widescreenStills, withoutBands } from '../src/library/videoThumbnails.js';

test('a banded video still is replaced first by the widescreen stills of the same video', () => {
  const banded = 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg?sqp=abc&rs=def';
  assert.deepEqual(widescreenStills(banded, true), [
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg', 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg',
  ]);
  assert.deepEqual(withoutBands([banded]), [
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg', 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg', banded,
  ]);
});

test('square covers and stills that are already widescreen are left alone', () => {
  const square = 'https://lh3.googleusercontent.com/abc=w544-h544-l90-rj';
  assert.deepEqual(withoutBands([square]), [square]);
  assert.deepEqual(widescreenStills('https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg'), []);
  assert.deepEqual(widescreenStills(undefined), []);
});

test('video stills are told apart from square covers', () => {
  assert.equal(isVideoStill('https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg?sqp=x'), true);
  assert.equal(isVideoStill('https://yt3.googleusercontent.com/abc=w544-h544-l90-rj'), false);
});

test('a song keeps the cover of its album when what comes later is only a still of its video', () => {
  const square = 'https://lh3.googleusercontent.com/abc=w544-h544-l90-rj';
  const still = 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg';
  const album = { id: 'a', title: 'Una', artworkUrl: square, artworkUrls: [square], thumbnailUrl: square, album: 'Disco', albumId: 'MPREb_1' };
  const video = { id: 'a', title: 'Una (Vídeo)', artworkUrl: still, artworkUrls: [still], artworkLargeUrls: [still], thumbnailUrl: still, duration: 200 };
  const kept = keepCover(video, album);
  assert.deepEqual([kept.title, kept.duration, kept.artworkUrl, kept.thumbnailUrl, kept.album, kept.albumId], ['Una (Vídeo)', 200, square, square, 'Disco', 'MPREb_1']);
  assert.ok(!JSON.stringify(kept).includes('ytimg'));
  assert.equal(keepCover({ id: 'a', title: 'Una' }, album).artworkUrl, square, 'nor is it lost to nothing');
  // What brings a cover of its own is left as it comes, and so is one of which nothing better is known.
  assert.equal(keepCover(album, video), album);
  const other = { id: 'a', artworkUrl: square.replace('abc', 'xyz') };
  assert.equal(keepCover(other, album), other);
  assert.equal(keepCover(video, video), video);
  assert.equal(keepCover(video, undefined), video);
});

test('a cover at full quality asks for the original first and keeps the known links behind', () => {
  const square = 'https://yt3.googleusercontent.com/abc=w1200-h1200-l90-rj';
  assert.deepEqual(fullResolution([square]), ['https://yt3.googleusercontent.com/abc=w3000-h3000-l90-rj', square]);
  const cropped = 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg?sqp=abc&rs=def';
  assert.deepEqual(fullResolution([cropped]), [
    'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg', 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg', cropped,
  ]);
  const other = 'https://example.com/cover=1.jpg';
  assert.deepEqual(fullResolution([other]), [other]);
});
