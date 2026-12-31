import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { CoverFlight, flightTo, inReach } from '../desktop/bridge/coverFlight.js';

const rect = (left, top, width, height = width) => ({ left, top, width, height, right: left + width, bottom: top + height });

/** What the flight asks of an element, and what it did with it. */
function element(place, extra = {}) {
  const runs = [];
  return {
    style: {}, dataset: {}, offsetWidth: place.width, runs, children: [], textContent: '',
    getBoundingClientRect: () => place, querySelectorAll: () => [], querySelector: () => null,
    addEventListener() {}, removeEventListener() {}, replaceChildren(...all) { this.children = all; },
    animate(frames, timing) { let arrive; const finished = new Promise(resolve => { arrive = resolve; }); const run = { frames, timing, finished, arrive, cancel() { run.cancelled = true; } }; runs.push(run); return run; },
    getAnimations: () => runs, ...extra,
  };
}

function page({ veil = 0, tilePlace = rect(300, 500, 180) } = {}) {
  const head = element(rect(700, 40, 400));
  head.dataset.landing = 'shown';
  const veiled = { opacity: veil };
  head.querySelector = () => veiled;
  const ground = element(rect(250, 40, 850), { querySelector: () => head });
  const tile = element(tilePlace);
  tile.cloneNode = () => element(tilePlace);
  const box = element(rect(250, 40, 180), { parentElement: ground });
  return { head, ground, tile, box, veiled };
}
const moves = box => box.runs.filter(run => run.frames[0].transform).map(run => run.frames.map(frame => frame.transform));

let before;
beforeEach(() => {
  before = { getComputedStyle: globalThis.getComputedStyle, requestAnimationFrame: globalThis.requestAnimationFrame };
  globalThis.getComputedStyle = of => ({ borderTopLeftRadius: '16px', opacity: String(of.opacity ?? 1), transform: 'matrix(1.5, 0, 0, 1.5, 200, 200)' });
  globalThis.requestAnimationFrame = act => setTimeout(act, 5);
});
afterEach(() => { Object.assign(globalThis, before); });

test('a box as large as the tile is drawn where the tile is, and where the picture of the page is', () => {
  assert.equal(flightTo(rect(300, 500, 180), rect(250, 40, 850), 180), 'translate(50px, 460px) scale(1)');
  assert.equal(flightTo(rect(700, 40, 400), rect(250, 40, 850), 200), 'translate(450px, 0px) scale(2)');
});

test('a tile is in reach while half of it is seen', () => {
  const ground = rect(250, 40, 850, 800);
  assert.equal(inReach(rect(300, 500, 180), ground), true);
  assert.equal(inReach(rect(170, 500, 180), ground), true);
  assert.equal(inReach(rect(150, 500, 180), ground), false);
  assert.equal(inReach(rect(300, 760, 180), ground), false);
  assert.equal(inReach(rect(0, 0, 0), ground), false);
});

test('there is one cover: the tile and the picture of the page wait while it goes, and are there when it arrives', async () => {
  const { box, tile, head } = page();
  const flight = new CoverFlight(box, tile);
  flight.out();
  assert.equal(head.style.visibility, 'hidden');
  await wait(20);
  assert.deepEqual(moves(box), [['translate(50px, 460px) scale(1)', 'translate(450px, 0px) scale(2.2222222222222223)']]);
  assert.equal(tile.style.visibility, 'hidden');
  await wait(340);
  assert.deepEqual([tile.style.visibility, head.style.visibility], ['', '']);
  assert.deepEqual(box.runs.at(-1).frames.at(-1), { opacity: 0 });
});

test('it goes back to its tile, from where it is if it had not arrived', async () => {
  const { box, tile, head } = page();
  const flight = new CoverFlight(box, tile);
  flight.out();
  await wait(20);
  assert.equal(flight.back(), true);
  assert.deepEqual(moves(box).at(-1), ['matrix(1.5, 0, 0, 1.5, 200, 200)', 'translate(50px, 460px) scale(1)']);
  await wait(340);
  assert.equal(tile.style.visibility, 'hidden');
  flight.end();
  assert.deepEqual([tile.style.visibility, head.style.visibility], ['', '']);
  assert.ok(box.runs.every(run => run.cancelled));
});

test('from down the page, or to a tile that is no longer in sight, nothing flies and nothing is left hidden', async () => {
  for (const change of [parts => { parts.veiled.opacity = 1; }, parts => { parts.tile.getBoundingClientRect = () => rect(0, 0, 0); }]) {
    const parts = page();
    const flight = new CoverFlight(parts.box, parts.tile);
    flight.out();
    await wait(20);
    change(parts);
    assert.equal(flight.back(), false);
    assert.deepEqual([parts.tile.style.visibility, parts.head.style.visibility], ['', '']);
  }
});

test('a page that has no picture yet is opened without a flight', async () => {
  const { box, tile, ground } = page();
  ground.querySelector = () => null;
  const flight = new CoverFlight(box, tile);
  flight.out();
  await wait(20);
  assert.equal(box.runs.length, 0);
  assert.equal(flight.back(), false);
});
