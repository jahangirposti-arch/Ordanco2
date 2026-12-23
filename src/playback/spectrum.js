/**
 * The analysis behind the visualizer: the strength of each band of the sound, its bass and its wave, read from the
 * samples the player hands out (see `sampleAudio` in usePlayback). Nothing here is invented: silence gives zeros.
 */
export const bandCount = 32;
export const windowSize = 1024;

const lowest = 40;
const highest = 16_000;
const bassLimit = 160;
// The quietest level drawn and the loudest, in dB below full scale. Music loses strength as it rises in pitch: each
// octave above 1 kHz is lifted a little (and each below lowered), so the whole range is seen moving.
const floorDb = -62;
const ceilingDb = -12;
const tiltDb = 2.6;

const clamp = value => Math.max(0, Math.min(1, value));

/** The spectrum of a real signal of `size` samples (a power of two), by an in-place radix-2 transform. */
function createTransform(size) {
  const bits = Math.log2(size);
  const order = new Uint16Array(size);
  for (let i = 0; i < size; i++) {
    for (let bit = 0; bit < bits; bit++) if (i & (1 << bit)) order[i] |= 1 << (bits - 1 - bit);
  }
  const cosines = new Float32Array(size / 2);
  const sines = new Float32Array(size / 2);
  for (let i = 0; i < size / 2; i++) {
    cosines[i] = Math.cos(2 * Math.PI * i / size);
    sines[i] = -Math.sin(2 * Math.PI * i / size);
  }
  const hann = new Float32Array(size);
  for (let i = 0; i < size; i++) hann[i] = .5 - .5 * Math.cos(2 * Math.PI * i / (size - 1));
  const real = new Float32Array(size);
  const imaginary = new Float32Array(size);
  const magnitudes = new Float32Array(size / 2);

  return (samples, start) => {
    for (let i = 0; i < size; i++) {
      real[order[i]] = (samples[start + i] || 0) * hann[i];
      imaginary[i] = 0;
    }
    for (let half = 1; half < size; half *= 2) {
      const stride = size / (2 * half);
      for (let k = 0; k < half; k++) {
        const c = cosines[k * stride];
        const s = sines[k * stride];
        for (let a = k; a < size; a += 2 * half) {
          const b = a + half;
          const re = real[b] * c - imaginary[b] * s;
          const im = real[b] * s + imaginary[b] * c;
          real[b] = real[a] - re;
          imaginary[b] = imaginary[a] - im;
          real[a] += re;
          imaginary[a] += im;
        }
      }
    }
    // A full-scale tone measures 1, whatever the window takes from it.
    for (let i = 0; i < size / 2; i++) magnitudes[i] = Math.hypot(real[i], imaginary[i]) * 4 / size;
    return magnitudes;
  };
}

/**
 * Returns `analyse(samples, start)`, which reads `windowSize` samples from `start` and gives
 * `{ levels, bass, wave }`: the level of each band, low to high, and of the bass, from 0 to 1, and the height of the
 * wave at `bandCount` moments, from -1 to 1.
 */
export function createAnalyser(sampleRate = 44_100) {
  const transform = createTransform(windowSize);
  const hertz = sampleRate / windowSize;
  const bands = Array.from({ length: bandCount }, (_, index) => {
    const edge = at => lowest * (highest / lowest) ** (at / bandCount);
    const centre = edge(index + .5);
    const from = Math.max(1, Math.round(edge(index) / hertz));
    return { from, to: Math.min(windowSize / 2, Math.max(from + 1, Math.round(edge(index + 1) / hertz))), lift: tiltDb * Math.log2(centre / 1000), bass: centre < bassLimit };
  });
  const step = Math.floor(windowSize / bandCount);

  return (samples, start = 0) => {
    const magnitudes = transform(samples, start);
    const levels = bands.map(({ from, to, lift }) => {
      let peak = 0;
      for (let bin = from; bin < to; bin++) peak = Math.max(peak, magnitudes[bin]);
      return peak > 0 ? clamp((20 * Math.log10(peak) + lift - floorDb) / (ceilingDb - floorDb)) : 0;
    });
    const low = levels.filter((_, index) => bands[index].bass);
    const wave = Array.from({ length: bandCount }, (_, index) => {
      let extreme = 0;
      for (let i = start + index * step; i < start + (index + 1) * step; i++) {
        const value = samples[i] || 0;
        if (Math.abs(value) > Math.abs(extreme)) extreme = value;
      }
      return Math.max(-1, Math.min(1, extreme));
    });
    return { levels, bass: low.reduce((sum, level) => sum + level, 0) / low.length, wave };
  };
}

/** The moments of a block of samples worth analysing: up to `count` windows, spread evenly over it. */
export function windowsOf(length, count = 2) {
  if (length < windowSize) return length > 0 ? [0] : [];
  const fits = Math.min(count, Math.floor(length / windowSize));
  return Array.from({ length: fits }, (_, index) => Math.round(index * length / fits));
}
