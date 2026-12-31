import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { lastPress, menuGutter, menuPlace, menuTurn, notePress } from '../src/components/menuPlace.js';
import { menuGroups, menuMeasure } from '../src/components/menuShape.js';
import { totalDuration } from '../src/library/playlistText.js';
import { playsFrom } from '../src/playback/nowPlaying.js';
import { ringTurn } from '../src/playback/ringTurn.js';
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

test('a menu leaves the dock in sight, unless it needs that room to be whole', () => {
  const dock = 160;
  const song = { width: 266, height: 312 };
  for (const y of [100, 400, 473, 600, 700, 760, 843]) {
    const place = menuPlace({ x: 370, y }, song, screen, insets, dock);
    fits(place, song);
    assert.ok(place.top + place.height <= screen.height - dock, `${y}: ${place.top + place.height}`);
  }
  const long = { width: 266, height: 650 };
  const place = menuPlace({ x: 370, y: 400 }, long, screen, insets, dock);
  fits(place, long);
  assert.equal(place.height, 650);
});

test('a menu taller than the screen is cut to it, and one without a finger opens in the middle', () => {
  const tall = { width: 266, height: 2000 };
  fits(menuPlace({ x: 100, y: 400 }, tall, screen, insets), tall);
  const middle = menuPlace(null, menu, screen, insets);
  assert.equal(middle.left, (screen.width - menu.width) / 2);
  fits(middle);
});

test('a menu that takes the place of another stays over the corner by the finger', () => {
  const small = { width: 268, height: 180 };
  for (const [x, y] of [[80, 120], [340, 120], [80, 780], [340, 780], [200, 430]]) {
    const first = menuPlace({ x, y }, { width: 300, height: 600 }, screen, insets);
    const next = menuTurn({ ...first, width: 300 }, small, screen, insets);
    fits(next, small);
    // The finger is still where the menu grows from, as near as the new one reaches.
    const from = { x: first.left + first.origin.x, y: first.top + first.origin.y };
    assert.ok(Math.abs(next.left + next.origin.x - from.x) <= 32, `${x},${y}: ${next.left + next.origin.x} for ${from.x}`);
    assert.ok(first.origin.y > 300 ? next.top + next.height === first.top + first.height : next.top === first.top, `${x},${y}: the same edge`);
    // And back to the first one, which fits where it was.
    const again = menuTurn({ ...next, width: small.width }, { width: 300, height: 600 }, screen, insets);
    fits(again, { width: 300, height: 600 });
  }
});

test('the rows of a menu come in groups, and what is empty is not there', () => {
  const row = label => ({ icon: 'x', label });
  assert.deepEqual(menuGroups([row('a'), null, row('b'), [row('c'), false, undefined], [null, ''], row('d'), row('e')]).map(group => group.map(item => item.label)),
    [['a', 'b'], ['c'], ['d', 'e']]);
  assert.deepEqual(menuGroups([[], [false], null]), []);
});

test('a menu is as tall as what it holds, also with large text', () => {
  const size = { row: 48, padding: 12, rule: 13, side: 16, cover: 48, words: 40, under: 14, tile: 64 };
  assert.equal(menuMeasure({ groups: [3] }, size).height, 3 * 48 + 24);
  assert.equal(menuMeasure({ groups: [3, 2] }, size).height, 5 * 48 + 13 + 24);
  assert.equal(menuMeasure({ head: true, quick: true, groups: [1, 2] }, size).height, 16 + 48 + 14 + 64 + 13 + 48 + 13 + 96 + 12);
  assert.equal(menuMeasure({ back: true, groups: [1, 2] }, size).height, 48 + 13 + 48 + 13 + 96 + 24);
  const large = menuMeasure({ head: true, quick: true, groups: [1] }, size, 1.5);
  assert.deepEqual([large.row, large.words, large.tile], [72, 60, 86]);
  assert.equal(menuMeasure({ groups: [1] }, size, 9).row, Math.round(48 * 1.7));
});

test('there is one kind of menu in the app', () => {
  const source = new URL('../src/', import.meta.url);
  const files = readdirSync(source, { recursive: true }).map(name => String(name).replaceAll('\\', '/')).filter(name => /\.jsx?$/.test(name));
  for (const file of files) {
    const code = readFileSync(new URL(file, source), 'utf8');
    // The sheet is for forms and for choosing from a list: the options of a thing are never in it, nor behind another "more".
    assert.doesNotMatch(code, /(showDialog|onShow)\('(actions|playlist|folder|sort|move)'/, file);
    assert.doesNotMatch(code, /'Más opciones'/, file);
    assert.doesNotMatch(code, /ActionSheetIOS|<Menu\b/, file);
  }
  // Every option of a song is asked for in one place.
  const menus = files.filter(file => /label: 'Ir al álbum'|label: 'Añadir a una playlist'/.test(readFileSync(new URL(file, source), 'utf8')));
  assert.deepEqual(menus, ['app/useEntryMenus.js']);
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

test('the ring of the mini player fills one half and then the other, and never goes past the whole of it', () => {
  const turned = part => { const { first, second } = ringTurn(part); return first + second; };
  let before = turned(0) - 1;
  for (let part = 0; part <= 1.0001; part += .01) {
    assert.ok(turned(part) > before, `at ${part}`);
    before = turned(part);
  }
  // The second half waits for the first one to be whole.
  assert.equal(ringTurn(.3).second, ringTurn(0).second);
  assert.equal(ringTurn(.5).first, ringTurn(1).first);
  assert.equal(ringTurn(1).first - ringTurn(0).first, 180);
  assert.equal(ringTurn(1).second - ringTurn(0).second, 180);
  assert.deepEqual(ringTurn(7), ringTurn(1));
  assert.deepEqual(ringTurn(-1), ringTurn(0));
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
