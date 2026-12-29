import assert from 'node:assert/strict';
import { test } from 'node:test';
import { homeSeeds, interleave } from '../src/library/homeSeeds.js';
import { followTastes, initialLibrary, updatePreferences } from '../src/library/listeningLibrary.js';
import { addPicked, bringSimilar, bubbleSizes, enterBodies, moveBodies, nameOnBubble, nameRoom, openingStage, pickedArtists, roomFor, sendAway, showOthers, stageSize, togglePicked } from '../src/library/tasteBubbles.js';

const artist = (id, name = 'Artista ' + id) => ({ id, name, artworkUrl: `https://img.test/${id}.jpg` });
const chart = Array.from({ length: 60 }, (_, index) => artist(index + 1));
const steady = () => .5;
const ids = state => state.stage.map(entry => entry.id);

test('there are people of the chart and classics at first, and nobody who is not an artist', () => {
  const state = openingStage([artist(900, 'Grand Theft Auto VI'), artist(901, 'Hörbuch für Kinder'), ...chart], [], steady);
  assert.equal(state.stage.length, stageSize);
  assert.equal(new Set(ids(state)).size, stageSize);
  assert.ok(!ids(state).some(id => id >= 900 && id <= 901));
  assert.equal(ids(state).filter(id => id <= 60).length, stageSize / 2);
  assert.ok(state.stage.every(entry => !entry.picked && /^https:/.test(entry.artworkUrl)));
});

test('without the chart the classics are enough, and those already followed are not asked about', () => {
  const state = openingStage([], ['queen', 'Metallica'], steady);
  assert.equal(state.stage.length, stageSize);
  assert.ok(![...state.stage, ...state.pool].some(entry => entry.name === 'Queen' || entry.name === 'Metallica'));
});

test('one that is picked brings others like it, once, in the place of those not picked', () => {
  const first = openingStage(chart, [], steady);
  const [one] = ids(first);
  const related = [artist(first.stage[3].id), ...Array.from({ length: 9 }, (_, index) => artist(500 + index))];
  let state = bringSimilar(togglePicked(first, one), one, related);
  assert.equal(state.stage.length, stageSize);
  assert.ok(state.stage.find(entry => entry.id === one).picked);
  assert.deepEqual(ids(state).slice(-4), [500, 501, 502, 503]);
  assert.ok(state.stage.slice(-4).every(entry => entry.near === one));
  state = bringSimilar(state, one, related);
  assert.deepEqual(ids(state).slice(-4), [504, 505, 506, 507]);
  // By the time the answer comes the listener may have changed their mind.
  const undone = togglePicked(first, 500);
  assert.equal(bringSimilar(undone, one, related), undone);
});

test('however many are picked, none of them goes away and there are always others to pick', () => {
  let state = openingStage(chart, [], steady);
  for (let round = 0; round < 14; round++) {
    const { id } = state.stage.find(entry => !entry.picked);
    state = bringSimilar(togglePicked(state, id), id, Array.from({ length: 6 }, (_, index) => artist(1000 + round * 10 + index)));
  }
  assert.equal(pickedArtists(state).length, 14);
  assert.ok(state.stage.length - 14 >= 8);
});

test('one can be sent away, all the others changed, and one found by its name comes in picked', () => {
  const first = openingStage(chart, [], steady);
  const [one, two] = ids(first);
  const without = sendAway(first, two);
  assert.ok(!ids(without).includes(two));
  assert.equal(without.stage.length, stageSize);
  const others = showOthers(togglePicked(first, one));
  assert.equal(others.stage.length, stageSize);
  assert.deepEqual(others.stage.filter(entry => ids(first).includes(entry.id)).map(entry => entry.id), [one]);
  let round = others;
  for (let time = 0; time < 12; time++) round = showOthers(round);
  assert.equal(round.stage.length, stageSize, 'when there are no more, the first ones come back');
  const found = addPicked(first, artist(777));
  assert.ok(found.stage.find(entry => entry.id === 777).picked);
  assert.ok(addPicked(first, artist(two)).stage.find(entry => entry.id === two).picked);
});

test('the bubbles fill their place without standing on each other or leaving it, on a phone and in a window', () => {
  for (const [width, asked] of [[272, 300], [345, 360], [760, 420]]) {
    let height = asked;
    let state = openingStage(chart, [], steady);
    let bodies = [];
    let now = 0;
    const run = seconds => {
      height = Math.max(asked, roomFor(state.stage, width));
      bodies = enterBodies(bodies, bubbleSizes(state.stage, width, height), width, height);
      for (let at = 0; at < seconds; at += 1 / 60) bodies = moveBodies(bodies, width, height, 1 / 60, now += 1 / 60);
    };
    const checked = () => {
      let worst = 0;
      for (const [index, a] of bodies.entries()) {
        assert.ok(a.x - a.r >= -.5 && a.x + a.r <= width + .5 && a.y - a.r >= -.5 && a.y + a.r <= height + .5, `${width}: inside`);
        for (const b of bodies.slice(index + 1)) worst = Math.max(worst, a.r + b.r - Math.hypot(a.x - b.x, a.y - b.y));
      }
      assert.ok(worst < 3, `${width}: ${worst.toFixed(1)} over each other`);
      const covered = bodies.reduce((sum, body) => sum + Math.PI * body.r ** 2, 0) / (width * height);
      assert.ok(covered > .3, `${width}: ${covered.toFixed(2)} covered`);
      // Once they are in their place they sway: they do not run.
      assert.ok(bodies.every(body => Math.hypot(body.vx, body.vy) < width * .12), `${width}: calm`);
    };
    run(4);
    checked();
    const small = bodies[2].r;
    state = togglePicked(state, bodies[2].id);
    run(2);
    checked();
    assert.ok(bodies[2].r > small * 1.25, 'the one picked is larger');
    for (let round = 0; round < 15; round++) {
      const { id } = state.stage.find(entry => !entry.picked);
      state = bringSimilar(togglePicked(state, id), id, Array.from({ length: 4 }, (_, index) => artist(2000 + round * 10 + index)));
      run(1);
    }
    run(3);
    checked();
  }
});

test('one that comes with another is born beside it, and one that goes shrinks to nothing', () => {
  const bodies = enterBodies([], [{ id: 1, near: null, to: 40 }], 300, 300);
  const with2 = enterBodies(bodies, [{ id: 1, near: null, to: 0 }, { id: 2, near: 1, to: 30 }], 300, 300);
  assert.ok(Math.hypot(with2[1].x - with2[0].x, with2[1].y - with2[0].y) < 45);
  let state = with2;
  for (let frame = 0; frame < 25; frame++) state = moveBodies(state, 300, 300, 1 / 60, frame / 60);
  assert.ok(state[0].r < 5);
  assert.ok(state[1].r > 24);
});

test('a name fits in its bubble, and a very long word goes in two parts', () => {
  assert.deepEqual(nameOnBubble('Adele'), { text: 'Adele', size: 20 });
  assert.equal(nameOnBubble('Guitarricadelafuente').text, 'Guitarrica-\ndelafuente');
  for (const name of ['Guitarricadelafuente', 'BLACKPINK', 'Miles Davis', 'Bob Marley & The Wailers', 'Camarón de la Isla', 'Twenty One Pilots']) {
    const { text, size } = nameOnBubble(name);
    assert.ok(size >= 12 && size <= 20, name);
    // Half the size is less than what a letter takes on average: a line that did not fit like this would not fit at all.
    for (const word of text.split(/\s+/)) assert.ok(word.length * size * .5 <= nameRoom, name);
  }
});

test('Inicio is made of what is listened to and, until then, of the artists that were picked', () => {
  const followed = [{ id: 'UCaaaaaaaaaaaaaa', name: 'Queen' }, { id: 'abc12', name: 'Someone of Audius' }];
  assert.deepEqual(homeSeeds({ topArtists: [], followed, tastes: ['ABBA', 'queen'] }, 6), [{ id: 'UCaaaaaaaaaaaaaa', name: 'Queen' }, { name: 'ABBA' }]);
  const topArtists = Array.from({ length: 6 }, (_, index) => ({ id: 'UC' + 'b'.repeat(12) + index, name: 'Top ' + index, plays: 9 - index }));
  assert.deepEqual(homeSeeds({ topArtists, followed, tastes: ['ABBA'] }, 6), topArtists);
  assert.deepEqual(interleave([[1, 2, 3], [4], [5, 6]], 5), [1, 4, 5, 2, 6]);
});

test('the names picked wait until their page is found, and then they are followed', () => {
  const library = updatePreferences(initialLibrary, { tastes: ['Queen', 'ABBA', 'queen', ' ', 'Nadie'] });
  assert.deepEqual(library.preferences.tastes, ['Queen', 'ABBA', 'Nadie']);
  const queen = { id: 'UCqqqqqqqqqqqqqq', name: 'Queen', artworkUrl: 'https://img.test/q.jpg' };
  const next = followTastes(library, [{ name: 'Queen', artist: queen }, { name: 'Nadie', artist: null }]);
  assert.deepEqual(next.preferences.tastes, ['ABBA']);
  assert.deepEqual(next.followedArtists, [queen]);
  assert.deepEqual(followTastes(next, [{ name: 'ABBA', artist: queen }]).followedArtists, [queen], 'nobody is followed twice, nor let go');
});
