import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import test from 'node:test';
import { closeFuses, iconParts, versionBlock } from '../desktop/brand.mjs';
import { createDatabases } from '../desktop/main/database.js';
import { createFiles, fileResponse } from '../desktop/main/files.js';
import { assetPath, fileParts, origin, typeOf } from '../desktop/main/paths.js';
import { createPatience } from '../desktop/main/patience.js';
import { createPreferences } from '../desktop/main/preferences.js';

const documents = origin + '/files/documents/';

async function inFolder(t) {
  const folder = await mkdtemp(join(tmpdir(), 'ondarco-test-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  return folder;
}

test('the window only reaches the files of the listener', () => {
  assert.deepEqual(fileParts(documents + 'artwork/una%20portada.png?v=2'), ['documents', 'artwork', 'una portada.png']);
  assert.deepEqual(fileParts(origin + '/files/cache/a'), ['cache', 'a']);
  for (const wrong of ['../a', '..%2Fa', '..%5C..%5Ca', 'a/%2e%2e/b', 'C%3A/a', 'a%00', 'a.', 'a%', 'con%7Cb']) assert.equal(fileParts(documents + wrong), null, wrong);
  for (const wrong of [origin + '/files/', origin + '/files/other/a', 'file:///C:/Windows/win.ini', 'https://ondarco/files/documents/a', null, undefined, 3]) assert.equal(fileParts(wrong), null, String(wrong));
});

test('the app is served from its folder and from nowhere else', () => {
  const root = join('web');
  assert.equal(assetPath(root, '/'), join(root, 'index.html'));
  assert.equal(assetPath(root, '/assets/a%20b.ttf'), join(root, 'assets', 'a b.ttf'));
  for (const wrong of ['/%2e%2e/package.json', '/..%5Cpackage.json', '/%zz']) assert.equal(assetPath(root, wrong), null, wrong);
  assert.equal(typeOf('a' + sep + 'song.M4A'), 'audio/mp4');
  assert.equal(typeOf('nothing'), 'application/octet-stream');
});

test('files are written, read by parts, listed, copied and taken away', async t => {
  const { calls, remember, pathOf } = createFiles(await inFolder(t));
  assert.equal((await calls.info(documents + 'a/b.txt')).exists, false);
  await calls.write(documents + 'a/b.txt', 'música', 'utf8');
  await calls.writeBytes(documents + 'a/c.bin', new Uint8Array([1, 2, 3, 4, 5]));
  assert.equal(await calls.read(documents + 'a/b.txt', 'utf8'), 'música');
  assert.equal(await calls.read(documents + 'a/c.bin', 'base64'), 'AQIDBAU=');
  assert.deepEqual([...await calls.readBytes(documents + 'a/c.bin', 3, 10)], [4, 5]);
  await calls.copy(documents + 'a/c.bin', origin + '/files/cache/new/d.bin');
  assert.equal((await calls.info(origin + '/files/cache/new/d.bin')).size, 5);
  assert.deepEqual((await calls.list(documents + 'a')).sort(), ['b.txt', 'c.bin']);
  assert.equal((await calls.info(documents + 'a')).isDirectory, true);
  await calls.remove(documents + 'a/b.txt', false);
  await calls.remove(documents + 'a/b.txt', true);
  await assert.rejects(calls.remove(documents + 'a/b.txt', false));
  await assert.rejects(calls.remove(documents, true));
  assert.throws(() => pathOf('file:///C:/a'));

  // What is chosen in a dialog has a name of its own, and the path stays on this side.
  const outside = join(await inFolder(t), 'Mi canción.MP3');
  await writeFile(outside, 'abc');
  const chosen = await remember(outside);
  assert.equal(chosen.name, 'Mi canción.MP3');
  assert.equal(chosen.mimeType, 'audio/mpeg');
  assert.ok(!chosen.uri.includes('canción'));
  await calls.copy(chosen.uri, documents + 'music/1.mp3');
  assert.equal(await calls.read(documents + 'music/1.mp3', 'utf8'), 'abc');
  await assert.rejects(calls.write(chosen.uri, 'otra cosa', 'utf8'));
  assert.equal(await readFile(outside, 'utf8'), 'abc');
  await assert.rejects(async () => calls.read('picked:something', 'utf8'));
});

test('a player gets the part of a file it asks for', async t => {
  const path = join(await inFolder(t), 'a.mp3');
  await writeFile(path, '0123456789');
  const ask = async range => {
    const response = await fileResponse(path, new Request('https://a.es/', range ? { headers: { range } } : {}));
    return [response.status, response.headers.get('content-range'), await response.text()];
  };
  assert.deepEqual(await ask(), [200, null, '0123456789']);
  assert.deepEqual(await ask('bytes=2-4'), [206, 'bytes 2-4/10', '234']);
  assert.deepEqual(await ask('bytes=7-'), [206, 'bytes 7-9/10', '789']);
  assert.deepEqual(await ask('bytes=-3'), [206, 'bytes 7-9/10', '789']);
  assert.deepEqual(await ask('bytes=8-99'), [206, 'bytes 8-9/10', '89']);
  assert.equal((await ask('bytes=10-'))[0], 416);
  assert.equal((await fileResponse(path + '.no', new Request('https://a.es/'))).status, 404);
});

test('the library is in a database that takes what the app gives it, and stays', async t => {
  const folder = await inFolder(t);
  const first = createDatabases(folder);
  first.calls.open('ondarco.db');
  first.calls.exec('ondarco.db', 'CREATE TABLE songs (id INTEGER PRIMARY KEY, title TEXT, liked INTEGER)');
  assert.deepEqual(first.calls.run('ondarco.db', 'INSERT INTO songs(title, liked) VALUES(?, ?)', ['Uno', true]), { changes: 1, lastInsertRowId: 1 });
  first.calls.run('ondarco.db', 'INSERT INTO songs(title, liked) VALUES(?, ?)', [undefined, false]);
  assert.deepEqual(first.calls.all('ondarco.db', 'SELECT * FROM songs ORDER BY id').map(row => ({ ...row })), [{ id: 1, title: 'Uno', liked: 1 }, { id: 2, title: null, liked: 0 }]);
  // The page was opened again in the middle of something.
  first.calls.exec('ondarco.db', 'BEGIN');
  first.calls.run('ondarco.db', 'DELETE FROM songs');
  first.calls.open('ondarco.db');
  assert.equal(first.calls.all('ondarco.db', 'SELECT * FROM songs').length, 2);
  assert.throws(() => first.calls.open('../ondarco.db'));
  assert.equal(first.storage.get('theme'), null);
  first.storage.set('theme', 'dark');
  first.storage.set('theme', 'light');
  first.storage.set('other', '');
  first.storage.remove('other');
  first.closeAll();

  const second = createDatabases(folder);
  assert.equal(second.storage.get('theme'), 'light');
  assert.deepEqual(second.storage.keys(), ['theme']);
  assert.equal(second.calls.all('ondarco.db', 'SELECT * FROM songs').length, 2);
  second.closeAll();
});

test('what the window writes in SQL does not leave its database', async t => {
  const folder = await inFolder(t);
  const databases = createDatabases(folder);
  databases.calls.exec('ondarco.db', 'CREATE TABLE songs (title TEXT)');
  const outside = join(folder, 'outside.db');
  for (const sql of [`ATTACH '${outside}' AS other`, `VACUUM INTO '${outside}'`, "ATTACH 'a' || 'b' AS other"]) {
    assert.throws(() => databases.calls.exec('ondarco.db', sql), /authoriz/, sql);
    assert.throws(() => databases.calls.run('ondarco.db', sql), /authoriz/, sql);
  }
  assert.equal(await stat(outside).catch(() => null), null);
  // What the library does ask for (sqliteLibrary.js) goes on.
  for (const sql of ['VACUUM', 'PRAGMA wal_checkpoint(TRUNCATE)', 'CREATE TEMP TABLE kept (id TEXT)', 'PRAGMA user_version=1']) databases.calls.exec('ondarco.db', sql);
  databases.closeAll();
});

test('the program cannot be used as Node nor opened to a debugger', () => {
  const states = text => Buffer.concat([Buffer.from('before dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX'), Buffer.from([1, text.length]), Buffer.from(text + ' after')]);
  assert.deepEqual(closeFuses(states('101100011')), states('000000011'));
  assert.deepEqual(closeFuses(states('r0110')), states('r0000'), 'what Electron took away stays away');
  assert.throws(() => closeFuses(Buffer.from('another program')));
  assert.throws(() => closeFuses(states('10')));
});

test('a page that breaks each time is given longer, until it holds', () => {
  let now = 0;
  const wait = createPatience([1, 5, 20], 100, () => now);
  assert.deepEqual([wait(), wait(), wait(), wait()], [1, 5, 20, 20]);
  now = 101;
  assert.equal(wait(), 1);
});

test('what the window remembers survives a file that was cut short', async t => {
  const path = join(await inFolder(t), 'deep', 'window.json');
  const preferences = createPreferences(path);
  assert.equal(preferences.get('keepRunning'), true);
  preferences.set({ keepRunning: false, bounds: { x: 1, y: 2, width: 900, height: 700 } });
  assert.equal(createPreferences(path).get('keepRunning'), false);
  assert.equal(createPreferences(path).get('bounds').width, 900);
  await writeFile(path, '{"keepRunning": fal');
  assert.equal(createPreferences(path).get('keepRunning'), true);
});

test('the program says its name and its version the way Windows reads them', () => {
  const block = versionBlock('1.12.3', { FileDescription: 'Ondarco', ProductName: 'Ondarco' });
  assert.equal(block.readUInt16LE(0), block.length);
  assert.equal(block.readUInt16LE(2), 52);
  assert.equal(block.subarray(6, 6 + 30).toString('utf16le'), 'VS_VERSION_INFO');
  assert.equal(block.readUInt32LE(40), 0xFEEF04BD);
  assert.deepEqual([block.readUInt32LE(48), block.readUInt32LE(52)], [(1 << 16) | 12, 3 << 16]);
  // Every block starts at a multiple of four.
  for (const name of ['StringFileInfo', '0C0A04B0', 'FileDescription', 'ProductName', 'VarFileInfo', 'Translation']) {
    const at = block.indexOf(Buffer.from(name + '\0', 'utf16le')) - 6;
    assert.ok(at > 0 && at % 4 === 0, name);
    assert.ok(at + block.readUInt16LE(at) <= block.length, name);
  }

  const picture = (size, letter) => ({ size, bytes: Buffer.from(letter.repeat(size)) });
  const pictures = [picture(16, 'a'), picture(32, 'b')];
  const head = Buffer.alloc(6 + 16 * 2);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(2, 4);
  let start = head.length;
  pictures.forEach(({ size, bytes }, index) => {
    const at = 6 + index * 16;
    head[at] = head[at + 1] = size;
    head.writeUInt32LE(bytes.length, at + 8);
    head.writeUInt32LE(start, at + 12);
    start += bytes.length;
  });
  const parts = iconParts(Buffer.concat([head, ...pictures.map(({ bytes }) => bytes)]));
  assert.deepEqual(parts.pictures.map(String), pictures.map(({ bytes }) => String(bytes)));
  assert.equal(parts.table.length, 6 + 14 * 2);
  assert.equal(parts.table[6 + 14], 32);
  assert.equal(parts.table.readUInt16LE(6 + 14 + 12), parts.table.readUInt16LE(6 + 12) + 1);
});
