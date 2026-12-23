import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import { losslessAudioFormat } from '../src/playback/audioFormat.js';

test('the lossless badge requires a FLAC or uncompressed WAV header', () => {
  const flac = Buffer.alloc(42);
  flac.write('fLaC');
  flac[4] = 0x80;
  flac[7] = 34;
  assert.equal(losslessAudioFormat(flac), 'FLAC');
  assert.equal(losslessAudioFormat(Buffer.from('fLaC')), null);
  const wav = Buffer.alloc(36);
  wav.write('RIFF');
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(48000, 24);
  wav.writeUInt16LE(24, 34);
  assert.equal(losslessAudioFormat(wav), 'WAV');
  wav.writeUInt16LE(0x55, 20);
  assert.equal(losslessAudioFormat(wav), null);
});
