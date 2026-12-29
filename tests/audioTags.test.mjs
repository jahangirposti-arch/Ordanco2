import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { readAudioTags } from '../src/library/audioTags.js';

/** A file as the app opens it, which also says how much of it was read. */
function fileOf(bytes) {
  const file = {
    size: bytes.length, taken: 0,
    async read(offset, length) {
      assert.ok(offset >= 0 && length >= 0, `${offset}, ${length}`);
      const part = new Uint8Array(bytes.subarray(offset, offset + length));
      file.taken += part.length;
      return part;
    },
  };
  return file;
}
const asset = name => readFileSync(new URL('../assets/audio/' + name, import.meta.url));
const jpg = Buffer.from([255, 216, 255, 224, 1, 2, 3, 4, 255, 217]);
const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2]);
const big = (value, size = 4) => { const bytes = Buffer.alloc(size); bytes.writeUIntBE(value, 0, size); return bytes; };
const little = value => { const bytes = Buffer.alloc(4); bytes.writeUInt32LE(value); return bytes; };

const block = (kind, body, last = false) => Buffer.concat([Buffer.from([kind | (last ? 128 : 0)]), big(body.length, 3), body]);
const picture = (type, data) => Buffer.concat([big(type), big(10), Buffer.from('image/jpeg'), big(0), Buffer.alloc(16), big(data.length), data]);
const comments = list => Buffer.concat([little(4), Buffer.from('test'), little(list.length), ...list.flatMap(text => [little(Buffer.byteLength(text)), Buffer.from(text)])]);
function streamInfo(rate, samples) {
  const info = Buffer.alloc(34);
  info.writeUIntBE(rate * 16 + 2, 10, 3);
  info[13] = 0xf0 | Math.floor(samples / 2 ** 32);
  info.writeUInt32BE(samples % 2 ** 32, 14);
  return info;
}
const flac = (...blocks) => Buffer.concat([Buffer.from('fLaC'), ...blocks, Buffer.alloc(5000, 7)]);

test('a FLAC says its title, its artist, its album, its front cover and how long it is', async () => {
  const song = flac(block(0, streamInfo(44100, 44100 * 185.5)), block(1, Buffer.alloc(8000)), block(6, picture(4, png)), block(6, picture(3, jpg)),
    block(4, comments(['title=Canción de otoño', 'ARTIST=Los Nadie', 'Artist=Otro', 'ALBUM=Hojas', 'ALBUMARTIST=Varios', 'broken']), true));
  const file = fileOf(song);
  const { cover, ...tags } = await readAudioTags(file);
  assert.deepEqual(tags, { title: 'Canción de otoño', artist: 'Los Nadie', album: 'Hojas', duration: 185.5 });
  assert.equal(cover.format, 'jpg');
  assert.deepEqual(Buffer.from(cover.data), jpg);
  assert.ok(file.taken < 1000, 'neither the sound nor the empty space is read');
  // As Windows writes it: only whose the album is.
  assert.deepEqual(await readAudioTags(fileOf(flac(block(4, comments(['ALBUMARTIST=Los Nadie', 'TITLE=Uno']), true)))), { title: 'Uno', artist: 'Los Nadie' });
  // Some programs put before it the tag of the MP3.
  const id3 = Buffer.concat([Buffer.from([73, 68, 51, 4, 0, 0, 0, 0, 0, 16]), Buffer.from('TALB'), Buffer.from([0, 0, 0, 6, 0, 0]), Buffer.from('\x03Otras')]);
  assert.deepEqual(await readAudioTags(fileOf(Buffer.concat([id3, flac(block(0, streamInfo(48000, 48000 * 2)), block(4, comments(['TITLE=Dos']), true))]))),
    { title: 'Dos', album: 'Otras', duration: 2 });
});

const box = (name, ...inside) => { const body = Buffer.concat(inside); return Buffer.concat([big(body.length + 8), Buffer.from(name, 'latin1'), body]); };
const data = (kind, value) => box('data', big(kind), big(0), value);
function movie(length, scale, version = 0) {
  return version ? box('mvhd', Buffer.from([1, 0, 0, 0]), Buffer.alloc(16), big(scale), big(0), big(length)) : box('mvhd', big(0), Buffer.alloc(8), big(scale), big(length), Buffer.alloc(12));
}

test('an M4A says it too, though it says it after the sound', async () => {
  const about = box('ilst', box('\u00a9nam', data(1, Buffer.from('Noche'))), box('trkn', data(0, Buffer.alloc(8))), box('aART', data(1, Buffer.from('Varios'))),
    box('\u00a9ART', data(1, Buffer.from('Ana'))), box('\u00a9alb', data(1, Buffer.from('Luna'))), box('covr', data(14, png)));
  const song = version => Buffer.concat([box('ftyp', Buffer.from('M4A \0\0\0\0')), box('mdat', Buffer.alloc(200_000, 9)),
    box('moov', movie(90_500, 1000, version), box('trak', Buffer.alloc(3000)), box('udta', box('meta', big(0), box('hdlr', Buffer.alloc(24)), about)))]);
  for (const version of [0, 1]) {
    const file = fileOf(song(version));
    const { cover, ...tags } = await readAudioTags(file);
    assert.deepEqual(tags, { title: 'Noche', artist: 'Ana', album: 'Luna', duration: 90.5 });
    assert.equal(cover.format, 'png');
    assert.deepEqual(Buffer.from(cover.data), png);
    assert.ok(file.taken < 2000, String(file.taken));
  }
  // The sound of a very long one has its size in eight bytes, and an album of many only says whose it is.
  const long = Buffer.concat([box('ftyp', Buffer.from('M4A \0\0\0\0')), big(1), Buffer.from('mdat'), big(0), big(5016), Buffer.alloc(5000),
    box('moov', movie(2, 1), box('udta', box('meta', big(0), box('ilst', box('aART', data(1, Buffer.from('Varios')))))))]);
  assert.deepEqual(await readAudioTags(fileOf(long)), { duration: 2, artist: 'Varios' });
});

test('a WAV says how long it is and, when it has them, its names', async () => {
  const violet = asset('violet.wav');
  const { duration } = await readAudioTags(fileOf(violet));
  assert.ok(duration > 1 && Math.abs(duration - (violet.length - 44) / violet.readUInt32LE(28)) < .5, String(duration));
  const chunk = (name, body) => Buffer.concat([Buffer.from(name), little(body.length), body, Buffer.alloc(body.length % 2)]);
  const format = Buffer.alloc(16);
  format.writeUInt32LE(1000, 8);
  const names = Buffer.concat([Buffer.from('INFO'), chunk('INAM', Buffer.from('Lluvia\0')), chunk('IART', Buffer.from('Jos\u00e9\0', 'latin1')), chunk('ICMT', Buffer.from('no'))]);
  const song = Buffer.concat([Buffer.from('RIFF'), little(0), Buffer.from('WAVE'), chunk('fmt ', format), chunk('LIST', names), chunk('data', Buffer.alloc(3000))]);
  assert.deepEqual(await readAudioTags(fileOf(song)), { title: 'Lluvia', artist: 'José', duration: 3 });
  // One that was cut short says it is longer than it is.
  assert.equal((await readAudioTags(fileOf(song.subarray(0, song.length - 1000)))).duration, 2);
});

test('an MP3 says how long it is, whether it weighs the same all along or not', async () => {
  const real = asset('as-i-figure.mp3');
  const { title, duration } = await readAudioTags(fileOf(real));
  assert.equal(title, 'As I Figure');
  assert.ok(duration > 30 && duration < 1200, String(duration));
  // 128 kbps at 44100 Hz: frames of 417 bytes, and 418 with the one that is added.
  const frame = Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x44]), Buffer.alloc(413)]);
  const even = Buffer.concat(Array.from({ length: 200 }, () => frame));
  assert.equal((await readAudioTags(fileOf(even))).duration, Math.round(even.length * 8 / 128) / 1000);
  const first = Buffer.from(frame);
  first.write('Xing', 36, 'latin1');
  first.writeUInt32BE(1, 40);
  first.writeUInt32BE(10_000, 44);
  assert.equal((await readAudioTags(fileOf(Buffer.concat([first, even])))).duration, Math.round(10_000 * 1152 / 44.1) / 1000);
  // Without anything that says it, one that changes is not guessed.
  const light = Buffer.concat([Buffer.from([0xff, 0xfb, 0x50, 0x44]), Buffer.alloc(204)]);
  assert.deepEqual(await readAudioTags(fileOf(Buffer.concat([frame, light, frame, light, even]))), {});
});

test('a damaged file, or one that is another thing, says nothing and never keeps the app reading', async () => {
  const whole = flac(block(0, streamInfo(44100, 44100)), block(4, comments(['TITLE=Uno', 'ARTIST=Dos']), true));
  const m4a = Buffer.concat([box('ftyp', Buffer.from('M4A ')), box('moov', movie(1000, 1000), box('udta', box('meta', big(0), box('ilst', box('\u00a9nam', data(1, Buffer.from('Uno')))))))]);
  const samples = [Buffer.alloc(0), Buffer.from('ID3'), Buffer.from('a page of text that somebody called .mp3'), whole, m4a, asset('gold.wav').subarray(0, 4000), asset('as-i-figure.mp3').subarray(0, 60_000)];
  // The same bytes go wrong in the same places each time.
  let seed = 7;
  const random = below => { seed = (seed * 1103515245 + 12345) % 2 ** 31; return seed % below; };
  for (const sample of samples) {
    for (let round = 0; round < 150; round++) {
      const bytes = Buffer.from(sample.subarray(0, round % 3 ? sample.length : random(sample.length + 1)));
      for (let hit = 0; hit < 6 && bytes.length; hit++) bytes[random(Math.min(bytes.length, 400))] = random(256);
      const file = fileOf(bytes);
      const tags = await readAudioTags(file);
      for (const [key, value] of Object.entries(tags)) {
        assert.ok(key === 'cover' ? value === undefined || value.data.length > 0 : key === 'duration' ? value === undefined || value > 0 : typeof value === 'string' && value, key);
      }
      assert.ok(file.taken < 40_000_000, 'it reads on without end');
    }
  }
  // A size of nothing would go round and round.
  assert.deepEqual(await readAudioTags(fileOf(Buffer.concat([box('ftyp'), big(8), Buffer.from('free'), big(4), Buffer.from('moov')]))), {});
});
