import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readId3Header, readId3Metadata } from '../src/library/id3Metadata.js';

test('reads the original front artwork and text from the bundled ID3v2.2 recording', () => {
  const file = readFileSync(new URL('../assets/audio/as-i-figure.mp3', import.meta.url));
  const cover = readFileSync(new URL('../assets/artwork/as-i-figure-embedded.jpg', import.meta.url));
  const header = readId3Header(file.subarray(0, 10));
  const metadata = readId3Metadata(file.subarray(10, 10 + header.size), header);
  assert.equal(metadata.title, 'As I Figure');
  assert.equal(metadata.artist, 'Kevin MacLeod');
  assert.equal(metadata.album, 'Latin Sounds');
  assert.equal(metadata.cover.format, 'jpg');
  assert.deepEqual(metadata.cover.data, cover);
  assert.deepEqual(readId3Metadata(file.subarray(10, 100), header), {});
});

test('the artist of the album stands for that of a song which does not say it', () => {
  const makeFrame = (key, value) => Buffer.concat([Buffer.from(key), Buffer.from([0, 0, 0, value.length + 1, 0, 0, 3]), Buffer.from(value)]);
  const read = (...frames) => {
    const body = Buffer.concat(frames);
    return readId3Metadata(body, readId3Header(Buffer.from([73, 68, 51, 4, 0, 0, 0, 0, 0, body.length])));
  };
  assert.deepEqual(read(makeFrame('TPE2', 'Varios')), { artist: 'Varios', cover: undefined });
  assert.deepEqual(read(makeFrame('TPE2', 'Varios'), makeFrame('TPE1', 'Ana')), { artist: 'Ana', cover: undefined });
});

test('reads a UTF-8 title and picks the true front cover when multiple pictures are embedded', () => {
  const jpeg = Buffer.from([255, 216, 255, 224, 1, 2, 255, 217]);
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const makeFrame = (key, value) => Buffer.concat([Buffer.from(key), Buffer.from([0, 0, 0, value.length, 0, 0]), value]);
  const body = Buffer.concat([
    makeFrame('TIT2', Buffer.from('\x03Café')),
    makeFrame('APIC', Buffer.concat([Buffer.from('\x03image/jpeg\0\x00\0'), jpeg])),
    makeFrame('APIC', Buffer.concat([Buffer.from('\x03image/png\0\x03\0'), png])),
  ]);
  const header = readId3Header(Buffer.from([73, 68, 51, 4, 0, 0, 0, 0, 0, body.length]));
  const metadata = readId3Metadata(body, header);
  assert.equal(metadata.title, 'Café');
  assert.equal(metadata.cover.format, 'png');
  assert.deepEqual(metadata.cover.data, png);
  assert.equal(readId3Header(Buffer.from([73, 68, 51, 4, 0, 0, 127, 127, 127, 127])), null);
});
