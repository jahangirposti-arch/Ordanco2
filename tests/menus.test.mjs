import assert from 'node:assert/strict';
import test from 'node:test';
import { lastPress, menuGutter, menuPlace, notePress } from '../src/components/menuPlace.js';
import { shareMessage, totalDuration } from '../src/library/playlistText.js';
import { lineClimb, lineReach } from '../src/playback/dockLine.js';
import { playsFrom } from '../src/playback/nowPlaying.js';
import { recordingIndex } from '../src/playback/recordingIdentity.js';

const screen = { width: 390, height: 844 };
const insets = { top: 47, bottom: 34, left: 0, right: 0 };
const menu = { width: 266, height: 230 };

/** The menu stays whole between the bars and the edges of the screen, and its origin is a point of it. */
function fits(place, size = menu) {
  assert.ok(place.left >= menuGutter && place.left + size.width <= screen.width - menuGutter, `left ${place.left}`);
  assert.ok(place.top >= insets.top + menuGutter, `top ${place.top}`);
  assert.ok(place.top + place.height <= screen.height - insets.bottom - menuGutter + .001, `bottom ${place.top + place.height}`);
  assert.ok(place.origin.x >= 0 && place.origin.x <= size.width && place.origin.y >= 0 && place.origin.y <= place.height);
}

test('a menu opens under the finger, over it near the foot of the screen, and never off it', () => {
  const under = menuPlace({ x: 80, y: 200 }, menu, screen, insets);
  assert.ok(under.top > 200);
  const over = menuPlace({ x: 80, y: 760 }, menu, screen, insets);
  assert.ok(over.top + over.height < 760);
  for (const x of [0, 40, 195, 350, 390]) for (const y of [0, 60, 300, 420, 600, 843]) fits(menuPlace({ x, y }, menu, screen, insets));
  // One asked for from the right opens towards the middle.
  assert.ok(menuPlace({ x: 370, y: 100 }, menu, screen, insets).left < 370 - menu.width / 2);
});

test('a menu taller than the screen is cut to it, and one without a finger opens in the middle', () => {
  const tall = { width: 266, height: 2000 };
  fits(menuPlace({ x: 100, y: 400 }, tall, screen, insets), tall);
  const middle = menuPlace(null, menu, screen, insets);
  assert.equal(middle.left, (screen.width - menu.width) / 2);
  fits(middle);
});

test('only the press of a moment ago says where the menu goes', () => {
  notePress({ pageX: 12, pageY: 34 }, 1000);
  assert.deepEqual(lastPress(1200), { x: 12, y: 34 });
  assert.equal(lastPress(9000), null);
  notePress({ pageX: 12 }, 9000);
  assert.equal(lastPress(9001), null);
  notePress(undefined, 9000);
  assert.equal(lastPress(9001), null);
});

test('the length of a list is only said when every song says its own', () => {
  assert.equal(totalDuration([{ duration: 200 }, { duration: 220 }]), '7 min');
  assert.equal(totalDuration([{ duration: 3600 }, { duration: 300 }]), '1 h 5 min');
  assert.equal(totalDuration([{ duration: 200 }, {}]), null);
  assert.equal(totalDuration([]), null);
});

test('a playlist as text lists its first forty songs and says how many are left', () => {
  const tracks = Array.from({ length: 43 }, (_, index) => ({ title: `Canción ${index + 1}`, artist: 'Alguien', audiusUrl: index ? undefined : 'https://audius.co/a' }));
  const lines = shareMessage('Mi lista', tracks, undefined).split('\n');
  assert.equal(lines[0], 'Mi lista');
  assert.ok(lines.includes('1. Canción 1 — Alguien https://audius.co/a'));
  assert.ok(lines.includes('40. Canción 40 — Alguien'));
  assert.equal(lines.at(-1), '… y 3 más');
  assert.ok(!lines.some(line => line.startsWith('41.')));
});

test('the line of the mini player goes from one end of the capsule to the other without going back', () => {
  for (const [width, height] of [[366, 64], [300, 48], [120, 60]]) {
    assert.ok(Math.abs(lineReach(1, width, height) + lineReach(0, width, height) - 1) < 1e-9, 'both ends climb the same');
    assert.ok(lineReach(0, width, height) >= 0 && lineReach(1, width, height) <= 1);
    assert.ok(Math.abs(lineReach(.5, width, height) - .5) < 1e-9);
    let before = -1;
    for (let part = 0; part <= 1.0001; part += .01) {
      const reach = lineReach(part, width, height);
      assert.ok(reach > before, `${width}x${height} at ${part}`);
      before = reach;
    }
  }
  // It starts part way up the round end, not at its foot nor at the edge of the capsule.
  const start = lineReach(0, 366, 64) * 366;
  assert.ok(start > 0 && start < 32);
  assert.ok(lineClimb > 0 && lineClimb < .5);
  // Before the capsule is measured it is a plain bar.
  assert.equal(lineReach(.4, 0, 0), .4);
  assert.equal(lineReach(7, 366, 64), lineReach(1, 366, 64));
});

test('a page pauses what plays only when it was started from its songs', () => {
  const songs = ['a', 'b', 'c'].map(id => ({ id: `audius:${id}`, title: `Song ${id}`, artist: 'Someone' }));
  const other = { id: 'audius:z', title: 'Other', artist: 'Nobody' };
  const index = recordingIndex(songs);
  const now = extra => ({ track: songs[1], order: songs, playing: true, toggle() {}, ...extra });
  assert.equal(playsFrom(now(), index), true);
  assert.equal(playsFrom(null, index), false);
  assert.equal(playsFrom(now({ track: null }), index), false);
  assert.equal(playsFrom(now({ order: [other, songs[1]] }), index), false, 'a song shared with another list');
  assert.equal(playsFrom(now({ track: other }), index), false);
  assert.equal(playsFrom(now({ track: { ...other, recommended: true } }), index), true, 'the radio that follows the list');
});
