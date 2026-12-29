import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { createPreviews } from '../src/playback/previewDecks.js';

const song = (id, extra = {}) => ({ id, title: 'Canción ' + id, artist: 'Artista ' + id, duration: 200, ...extra });

/** A player with the manners of expo-audio's: it takes a while to load, and says where it is every quarter of a second. */
class Player {
  constructor(broken) {
    Object.assign(this, { broken, source: null, isLoaded: false, playing: false, currentTime: 0, duration: 0, volume: 1, error: null, listener: null, log: [] });
    setInterval(() => {
      if (!this.playing) return;
      this.currentTime += .25;
      const done = this.currentTime >= this.duration;
      if (done) this.playing = false;
      this.say({ didJustFinish: done });
    }, 250);
  }
  get currentStatus() { return { isLoaded: this.isLoaded, playing: this.playing, isBuffering: false, didJustFinish: false, currentTime: this.currentTime, duration: this.duration, error: this.error }; }
  say(extra) { this.listener?.({ ...this.currentStatus, ...extra }); }
  addListener(_, listener) { this.listener = listener; return { remove: () => { this.listener = null; } }; }
  replace(source) {
    Object.assign(this, { source, isLoaded: false, playing: false, currentTime: 0, duration: 0, error: null });
    this.log.push(source ? 'load ' + source.uri : 'empty');
    if (!source) return;
    setTimeout(() => {
      if (this.source !== source) return;
      if (this.broken?.has(source.uri)) this.error = 'No se abre';
      else Object.assign(this, { isLoaded: true, duration: 200 });
      this.say();
    }, 300);
  }
  play() { this.playing = true; this.log.push('play'); }
  pause() { if (this.playing) this.log.push('pause'); this.playing = false; }
  async seekTo(seconds) { this.currentTime = seconds; }
}

/** Lets time go by, with what is promised meanwhile. */
async function pass(ms) {
  for (let left = ms; left > 0; left -= 20) {
    mock.timers.tick(20);
    for (let turn = 0; turn < 12; turn++) await Promise.resolve();
  }
}

function stage({ broken = new Set(), clip = async () => ({ start: 50, end: 80, from: 'chorus' }), resolve, ...rest } = {}) {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  const players = [new Player(broken), new Player(broken)];
  const asked = [];
  const previews = createPreviews({ players, findClip: clip, resolve: resolve ?? (async track => { asked.push(track.id); return { nativeSource: { uri: track.id } }; }), ...rest });
  return { players, previews, asked, loud: () => players.filter(player => player.playing) };
}
test.afterEach(() => mock.timers.reset());

test('a song starts at its chorus and the next one is loaded meanwhile, silent', async () => {
  const { previews, players, loud } = stage();
  previews.show(song('a'), song('b'));
  assert.equal(previews.get().stage, 'loading');
  await pass(1200);
  assert.deepEqual([previews.get().id, previews.get().stage, previews.get().clip?.from], ['a', 'ready', 'chorus']);
  assert.equal(loud().length, 1);
  assert.ok(players[0].source.uri === 'a' && players[0].currentTime >= 50 && players[0].volume === 1);
  assert.ok(players[1].source.uri === 'b' && players[1].currentTime === 50 && !players[1].playing);
});

test('the song that was ready sounds at once, the one before goes silent, and its player takes the next', async () => {
  const { previews, players, loud } = stage();
  previews.show(song('a'), song('b'));
  await pass(1500);
  previews.show(song('b'), song('c'));
  assert.ok(players[1].playing);
  await pass(1500);
  assert.deepEqual(loud(), [players[1]]);
  assert.equal(players[0].source.uri, 'c');
  assert.equal(previews.get().id, 'b');
});

test('going past songs quickly leaves only the last one, and what was asked for the others is dropped', async () => {
  const signals = [];
  const { previews, loud } = stage({ resolve: async (track, signal) => { signals.push([track.id, signal]); return { nativeSource: { uri: track.id } }; } });
  for (const id of ['a', 'b', 'c', 'd']) { previews.show(song(id)); await pass(60); }
  await pass(1500);
  assert.deepEqual(loud().map(player => player.source.uri), ['d']);
  assert.deepEqual(signals.map(([id, signal]) => [id, signal.aborted]), [['a', true], ['b', true], ['c', true], ['d', false]]);
});

test('its piece ends in a fade, and then one is told', async () => {
  const { previews, players } = stage();
  let over = 0;
  previews.whenOver(() => { over++; });
  previews.show(song('a'));
  await pass(30_100);
  assert.ok(players[0].volume < 1 && players[0].playing && over === 0);
  await pass(1200);
  assert.equal(over, 1);
  assert.equal(previews.get().stage, 'over');
  assert.equal(players[0].playing, false);
  previews.replay();
  await pass(800);
  assert.ok(players[0].playing && players[0].volume === 1 && players[0].currentTime < 52);
});

test('a song that is liked goes on whole, even while it was saying goodbye', async () => {
  const { previews, players } = stage();
  let over = 0;
  previews.whenOver(() => { over++; });
  previews.show(song('a'));
  await pass(30_200);
  previews.keep('a', true);
  await pass(20_000);
  assert.ok(previews.get().whole && players[0].playing && players[0].volume === 1 && players[0].currentTime > 95);
  assert.equal(over, 0);
  await pass(110_000);
  assert.equal(over, 1);
});

test('how far it is goes from 0 to 1, over its piece or over the whole song', async () => {
  const { previews } = stage();
  const heard = [];
  previews.watch(share => heard.push(share));
  previews.show(song('a'));
  await pass(15_700);
  assert.ok(Math.abs(heard.at(-1) - .5) < .02);
  previews.keep('a', true);
  await pass(300);
  assert.ok(Math.abs(heard.at(-1) - 65 / 200) < .02);
});

test('a pause by hand lasts until the next song, and what holds it does not undo it', async () => {
  const { previews, loud } = stage();
  previews.show(song('a'), song('b'));
  await pass(1500);
  previews.toggle();
  await pass(300);
  assert.equal(loud().length, 0);
  previews.hold(true);
  previews.hold(false);
  await pass(300);
  assert.equal(loud().length, 0);
  previews.show(song('b'));
  await pass(300);
  assert.equal(loud().length, 1);
  previews.hold(true);
  await pass(300);
  assert.equal(loud().length, 0);
  previews.hold(false);
  await pass(300);
  assert.equal(loud().length, 1);
});

test('a kept address that does not open is asked for again, and a song that cannot be heard says so', async () => {
  const forgotten = [];
  let turn = 0;
  const one = stage({ broken: new Set(['old']), forget: uri => forgotten.push(uri), resolve: async () => ({ nativeSource: { uri: turn++ ? 'new' : 'old' }, untried: true }) });
  one.previews.show(song('a'));
  await pass(2000);
  assert.deepEqual([forgotten, one.previews.get().stage, one.players[0].source.uri], [['old'], 'ready', 'new']);
  mock.timers.reset();
  const two = stage({ broken: new Set(['bad', 'worse']), resolve: async () => ({ nativeSource: { uri: 'bad' }, fallbackUri: 'worse' }) });
  two.previews.show(song('a'));
  await pass(2000);
  assert.deepEqual([two.previews.get().id, two.previews.get().stage], ['a', 'failed']);
});

test('a song that cannot be heard does not keep the next one waiting, and is tried again when it is asked for', async () => {
  let working = false;
  const { previews, players } = stage({ broken: new Set(['bad']), resolve: async track => ({ nativeSource: { uri: track.id === 'a' && !working ? 'bad' : track.id } }) });
  previews.show(song('a'), song('b'));
  await pass(2500);
  assert.deepEqual([previews.get().stage, players[1].source?.uri], ['failed', 'b']);
  working = true;
  previews.show(song('a'), song('b'));
  assert.equal(previews.get().stage, 'loading');
  await pass(2000);
  assert.deepEqual([previews.get().id, previews.get().stage], ['a', 'ready']);
});

test('it does not wait for the lyrics for ever, nor for an audio that does not come', async () => {
  const slow = stage({ clip: () => new Promise(() => {}) });
  slow.previews.show(song('a'));
  await pass(4000);
  assert.deepEqual([slow.previews.get().stage, slow.previews.get().clip?.from, slow.loud().length], ['ready', 'middle', 1]);
  mock.timers.reset();
  const never = stage({ resolve: () => new Promise(() => {}) });
  never.previews.show(song('a'));
  await pass(16_500);
  assert.equal(never.previews.get().stage, 'failed');
});

test('the louder a song was made the lower it is played, under the volume of the app', async () => {
  const { previews, players } = stage({ gainOf: loudness => (loudness > 0 ? .5 : 1), resolve: async track => ({ nativeSource: { uri: track.id }, loudnessDb: 6 }) });
  previews.adjust({ volume: .8, ahead: true });
  previews.show(song('a'));
  await pass(1500);
  assert.ok(Math.abs(players[0].volume - .4) < .001);
  previews.adjust({ volume: .2, ahead: true });
  assert.ok(Math.abs(players[0].volume - .1) < .001);
});

test('while saving data the next song waits for its turn', async () => {
  const { previews, asked } = stage();
  previews.adjust({ volume: 1, ahead: false });
  previews.show(song('a'), song('b'));
  await pass(2000);
  assert.deepEqual(asked, ['a']);
});

test('it says where the song is, and leaves nothing sounding behind', async () => {
  const { previews, players } = stage();
  previews.show(song('a'), song('b'));
  await pass(3000);
  const { track, seconds, sounding } = previews.current();
  assert.ok(track.id === 'a' && seconds > 51 && sounding);
  previews.stop();
  await pass(400);
  assert.ok(players.every(player => !player.playing && !player.source));
  previews.release();
  assert.ok(players.every(player => !player.listener));
});
