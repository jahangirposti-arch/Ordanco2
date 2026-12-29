import assert from 'node:assert/strict';
import test from 'node:test';
import { withRequestTimeout } from '../src/catalog/requestTimeout.js';
import { after, beat, every } from '../src/services/steadyTimer.js';

/** A phone with the screen off: time goes on, and no timer of JavaScript runs. */
function asleep(t) {
  const real = Date.now;
  let ahead = 0;
  const [setTimeoutBefore, setIntervalBefore] = [globalThis.setTimeout, globalThis.setInterval];
  globalThis.setTimeout = () => 0;
  globalThis.setInterval = () => 0;
  Date.now = () => real() + ahead;
  t.after(() => {
    globalThis.setTimeout = setTimeoutBefore;
    globalThis.setInterval = setIntervalBefore;
    Date.now = real;
  });
  return ms => { ahead += ms; };
}

test('with the screen on they are the timers of always, and each runs once', async () => {
  const ran = [];
  after(10, () => ran.push('once'));
  after(10, () => ran.push('never'))();
  const stop = every(10, () => { if (ran.push('again') > 3) stop(); });
  await new Promise(resolve => setTimeout(resolve, 80));
  assert.equal(ran.filter(name => name === 'once').length, 1);
  assert.ok(ran.filter(name => name === 'again').length >= 2);
  assert.ok(!ran.includes('never'));
  const { length } = ran;
  beat();
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(ran.length, length, 'nothing is left behind');
});

test('with the screen off what is due runs with a beat, once, and what is not waits', t => {
  const pass = asleep(t);
  const ran = [];
  const stop = every(50, () => ran.push('step'));
  after(1000, () => ran.push('late'));
  // One that stops another as it runs.
  let stopOther = () => {};
  after(200, () => { ran.push('first'); stopOther(); });
  stopOther = after(200, () => ran.push('other'));
  beat();
  assert.deepEqual(ran, []);
  pass(500);
  beat();
  beat();
  assert.deepEqual(ran, ['step', 'first'], 'a step that is late runs once, not once for each that was missed');
  pass(500);
  stop();
  beat();
  assert.deepEqual(ran, ['step', 'first', 'late']);
});

test('a request that nobody answers has an end with the screen off', async t => {
  const pass = asleep(t);
  const asked = withRequestTimeout(null, 4000, signal => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(new Error('over')));
  }));
  pass(3000);
  beat();
  pass(1500);
  beat();
  await assert.rejects(asked, /over/);
});
