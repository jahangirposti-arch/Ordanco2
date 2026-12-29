import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import * as audioTags from '../src/library/audioTags.js';

const require = createRequire(import.meta.url);
const { transformSync } = require('@babel/core');
const code = transformSync(readFileSync(new URL('../src/library/musicFiles.js', import.meta.url), 'utf8'), {
  configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'],
}).code;
const asset = name => new Uint8Array(readFileSync(new URL('../assets/audio/' + name, import.meta.url)));
const documents = 'file:///documents/';

/** The files of a phone, in memory, and the app's import on top of them. */
function device(outside = {}) {
  const disk = new Map(Object.entries(outside));
  let made = 0;
  let open = 0;
  const effects = [];
  class File {
    constructor(...parts) { this.uri = parts.map(part => part.uri ?? part).join('/').replace(/([^:/])\/+/g, '$1/'); }
    open() {
      const bytes = disk.get(this.uri);
      if (!bytes) throw new Error('missing');
      open++;
      return { offset: 0, async readBytes(length) { const part = bytes.slice(this.offset, this.offset + length); this.offset += part.length; return part; }, close() { open--; } };
    }
    write(data) { disk.set(this.uri, data); }
  }
  const dependencies = {
    'react-native': { Platform: { OS: 'android' } },
    react: { useEffect: effect => { effects.push(effect); }, useMemo: make => make() },
    'expo-document-picker': { getDocumentAsync: async () => ({ canceled: true }) },
    'expo-file-system/legacy': {
      documentDirectory: documents,
      getInfoAsync: async uri => (disk.has(uri) ? { exists: true, size: disk.get(uri).length } : { exists: false }),
      makeDirectoryAsync: async () => {},
      copyAsync: async ({ from, to }) => { if (!disk.has(from)) throw new Error('missing'); disk.set(to, disk.get(from)); },
      deleteAsync: async uri => { disk.delete(uri); },
    },
    'expo-file-system': { File, FileMode: { ReadOnly: 'r' }, Directory: class { constructor(uri) { this.uri = uri; } create() {} } },
    './audioTags.js': audioTags,
    './createLibraryId.js': { createLibraryId: () => 'id' + ++made },
  };
  const exports = {};
  runInNewContext(code, { exports, require: name => dependencies[name], AbortController, console });
  return {
    ...exports, disk, own: () => [...disk.keys()].filter(uri => uri.startsWith(documents + 'music/')), get open() { return open; },
    /** Draws the hook once and waits for what it changes of the library. */
    async refresh(imports) {
      let library = { imports };
      const shown = exports.useImportedTracks(imports, true, change => { library = change(library); });
      effects.splice(0).forEach(effect => effect());
      for (let turn = 0; turn < 60; turn++) await new Promise(resolve => setImmediate(resolve));
      return { library, shown };
    },
  };
}
const asked = (...names) => names.map(name => ({ uri: 'content://' + name, name }));

test('a file that is already in the library is not kept twice, whatever it is called', async () => {
  const violet = asset('violet.wav');
  const changed = violet.slice();
  changed[changed.length - 10] ^= 1;
  const phone = device({ 'content://a.wav': violet, 'content://otra.wav': violet, 'content://b.wav': changed, 'content://notes.txt': violet, 'content://broken.mp3': new Uint8Array(0) });
  const first = await phone.importMusic(asked('a.wav', 'otra.wav', 'b.wav', 'notes.txt', 'gone.flac'));
  assert.deepEqual(Array.from(first.added, entry => entry.title), ['a', 'b'], 'the same weight is not the same file');
  assert.equal(first.repeated.length, 1);
  assert.equal(first.repeated[0].id, first.added[0].id);
  assert.equal(first.failed, 2);
  assert.ok(first.added.every(entry => entry.duration > 1 && entry.metadataRead));
  assert.equal(phone.own().length, 2, 'the copy that was not needed is gone');

  const again = await phone.importMusic(asked('otra.wav'), first.added);
  assert.deepEqual([again.added.length, again.repeated[0].id, phone.own().length], [0, first.added[0].id, 2]);
  // One of the library whose file is no longer there does not get in the way.
  phone.disk.delete(documents + 'music/' + first.added[0].filename);
  assert.equal((await phone.importMusic(asked('otra.wav'), first.added)).added.length, 1);
  assert.equal(phone.open, 0, 'every file is closed');
});

test('the files of before say what they had not said, once, and keep their name', async () => {
  const mp3 = asset('as-i-figure.mp3');
  const phone = device({ [documents + 'music/old.mp3']: mp3, [documents + 'music/plain.wav']: asset('gold.wav'), [documents + 'music/odd.flac']: new Uint8Array(900) });
  const imports = [{ id: '1', filename: 'old.mp3', title: 'Mi título', artist: 'Yo', metadataRead: true }, { id: '2', filename: 'plain.wav', title: 'gold' },
    { id: '3', filename: 'odd.flac', title: 'odd' }, { id: '4', filename: 'gone.mp3', title: 'gone' }, { id: '5', filename: '../out.mp3', title: 'out' }];
  const { library, shown } = await phone.refresh(imports);
  const [old, plain, odd, gone, out] = library.imports;
  assert.deepEqual([old.title, old.artist, old.coverFormat], ['Mi título', 'Yo', undefined]);
  assert.ok(old.duration > 30 && plain.duration > 1);
  assert.deepEqual([odd.duration, odd.metadataRead], [0, true], 'it has been looked at, and it does not say it');
  assert.equal(gone, imports[3]);
  assert.equal(out, imports[4]);
  assert.equal(shown[0].source.uri, documents + 'music/old.mp3');
  const later = await phone.refresh(library.imports);
  assert.ok(later.library.imports.slice(0, 3).every((entry, index) => entry === library.imports[index]), 'and it is not read again');
  assert.equal(later.shown[2].duration, undefined);
  assert.equal(phone.open, 0);
});

test('the cover of a file is kept beside it and shown, and goes with it', async () => {
  const mp3 = asset('as-i-figure.mp3');
  const phone = device({ 'content://song.mp3': mp3 });
  const { added: [song] } = await phone.importMusic(asked('song.mp3'));
  assert.deepEqual([song.title, song.artist, song.album, song.coverFormat], ['As I Figure', 'Kevin MacLeod', 'Latin Sounds', 'jpg']);
  const { shown: [entry] } = await phone.refresh([song]);
  assert.ok(phone.disk.has(entry.artworkUrl), entry.artworkUrl);
  await phone.deleteImportedFile(song);
  assert.deepEqual(phone.own(), []);
});
