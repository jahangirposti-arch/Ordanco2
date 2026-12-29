import assert from 'node:assert/strict';
import test from 'node:test';
import { libraryImages, libraryPictures, withRestoredImages } from '../src/library/backupImages.js';
import { initialLibrary, normalizeLibrary, restoreLibraryBackup, createLibraryBackup } from '../src/library/listeningLibrary.js';
import { picturesOfList, withCover, withoutWords } from '../src/library/playlistPictures.js';
import { mergeShared, picturesOf, sharedOf, withoutPictures } from '../src/sync/merge.js';

const designed = { id: 'mix', title: 'Noche', ids: ['a'], cover: 'mix-1.jpg', scene: 'mix-1s.jpg' };

test('a designed cover brings itself without words, and both go together', () => {
  assert.deepEqual(picturesOfList(designed), ['mix-1.jpg', 'mix-1s.jpg']);
  assert.equal(withoutWords(designed).cover, 'mix-1s.jpg');
  assert.deepEqual(withCover(designed, 'mix-2.jpg'), { id: 'mix', title: 'Noche', ids: ['a'], cover: 'mix-2.jpg' }, 'an image of the device has no other one');
  assert.deepEqual(withCover(designed), { id: 'mix', title: 'Noche', ids: ['a'] });
  const plain = { id: 'b', title: 'B', ids: [], cover: 'b-1.jpg' };
  assert.equal(withoutWords(plain), plain);
});

test('the one without words is kept, and taken off the device with its cover, but does not make a backup bigger', () => {
  const library = normalizeLibrary({ saved: [], lists: [designed, { id: 'odd', title: 'Rara', ids: [], scene: 'odd-1s.jpg' }, { id: 'bad', title: 'Mala', ids: [], cover: 'bad-1.jpg', scene: '../bad.jpg' }] }, true);
  assert.deepEqual(library.lists.map(list => list.scene), ['mix-1s.jpg', undefined, undefined]);
  assert.deepEqual(libraryImages(library), ['mix-1.jpg', 'bad-1.jpg']);
  assert.deepEqual(libraryPictures(library), ['mix-1.jpg', 'bad-1.jpg', 'mix-1s.jpg']);
  const backup = createLibraryBackup(library);
  assert.equal(restoreLibraryBackup(library, backup).lists[0].scene, 'mix-1s.jpg', 'on the same device both are there still');
  const other = withRestoredImages(restoreLibraryBackup(initialLibrary, backup), [{ owner: 'mix', filename: 'mix-3r.jpg' }]);
  assert.deepEqual([other.lists[0].cover, other.lists[0].scene], ['mix-3r.jpg', undefined]);
  assert.equal(withRestoredImages(library, [{ owner: 'mix', filename: 'mix-3r.jpg' }]).lists[0].scene, undefined);
});

test('between the phone and the computer the two pictures are always of the same cover', () => {
  const shared = list => sharedOf(normalizeLibrary({ saved: ['a'], lists: [list] }, true));
  const before = shared(designed);
  const redrawn = shared({ ...designed, cover: 'mix-2.jpg', scene: 'mix-2s.jpg' });
  const chosen = shared(withCover(designed, 'mix-3.jpg'));
  const both = (base, mine, theirs) => { const [list] = mergeShared(base, mine, theirs).lists; return [list.cover, list.scene]; };
  assert.deepEqual(both(before, before, redrawn), ['mix-2.jpg', 'mix-2s.jpg']);
  assert.deepEqual(both(before, redrawn, before), ['mix-2.jpg', 'mix-2s.jpg']);
  assert.deepEqual(both(before, before, chosen), ['mix-3.jpg', undefined]);
  assert.deepEqual(both(null, before, shared({ ...designed, scene: undefined })), ['mix-1.jpg', 'mix-1s.jpg']);
  assert.ok(picturesOf(before).has('mix-1s.jpg'), 'it goes to the other device');
  assert.deepEqual(withoutPictures(before, new Set(['mix-1s.jpg'])).lists[0], withCover(before.lists[0], 'mix-1.jpg'), 'without it the cover stays');
  assert.equal(withoutPictures(before, new Set(['mix-1.jpg'])).lists[0].scene, undefined);
});
