import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createListeningBuffer } from '../src/library/listeningBuffer.js';

function setup({ active = true } = {}) {
  const commits = [];
  const timers = [];
  const state = { active };
  const buffer = createListeningBuffer({
    commit: events => commits.push(events.map(event => event.type + (event.seconds ?? ''))),
    interval: 30_000,
    isActive: () => state.active,
    schedule: (callback, ms) => { const timer = { callback, ms, cancelled: false }; timers.push(timer); return timer; },
    cancel: timer => { if (timer) timer.cancelled = true; },
  });
  const fire = () => timers.filter(timer => !timer.cancelled).forEach(timer => { timer.cancelled = true; timer.callback(); });
  return { buffer, commits, timers, state, fire };
}

test('listening progress reaches the library together, once per interval', () => {
  const { buffer, commits, timers, fire } = setup();
  buffer.add({ type: 'progress', seconds: 8 });
  buffer.add({ type: 'progress', seconds: 8 });
  buffer.add({ type: 'progress', seconds: 8 });
  assert.deepEqual(commits, []);
  assert.equal(timers.length, 1, 'one timer covers the whole interval');
  assert.equal(timers[0].ms, 30_000);
  fire();
  assert.deepEqual(commits, [['progress8', 'progress8', 'progress8']]);
  fire();
  assert.equal(commits.length, 1, 'nothing is committed twice');
});

test('once the history is erased, the progress that was waiting does not come back', () => {
  const { buffer, commits, timers, fire } = setup();
  buffer.add({ type: 'progress', seconds: 8 });
  buffer.forget();
  assert.equal(timers[0].cancelled, true);
  fire();
  buffer.flush();
  assert.deepEqual(commits, []);
  buffer.add({ type: 'start' });
  assert.deepEqual(commits, [['start']], 'what is heard afterwards does count');
});

test('a start, skip or ending carries the waiting progress with it, in order', () => {
  const { buffer, commits, timers } = setup();
  buffer.add({ type: 'progress', seconds: 8 });
  buffer.add({ type: 'completed' });
  assert.deepEqual(commits, [['progress8', 'completed']]);
  assert.equal(timers[0].cancelled, true);
  buffer.add({ type: 'start' });
  assert.deepEqual(commits.at(-1), ['start']);
});

test('progress reported while the app is not in front is committed at once', () => {
  const { buffer, commits, state } = setup();
  buffer.add({ type: 'progress', seconds: 8 });
  state.active = false;
  buffer.add({ type: 'progress', seconds: 3 });
  assert.deepEqual(commits, [['progress8', 'progress3']]);
});

test('flush commits whatever waits, and nothing when the buffer is empty', () => {
  const { buffer, commits } = setup();
  buffer.flush();
  assert.deepEqual(commits, []);
  buffer.add({ type: 'progress', seconds: 5 });
  buffer.flush();
  assert.deepEqual(commits, [['progress5']]);
});

test('events wait until the buffer knows how to commit them', () => {
  const commits = [];
  const buffer = createListeningBuffer({ schedule: () => null, cancel: () => {} });
  buffer.add({ type: 'start' });
  assert.deepEqual(commits, []);
  buffer.setCommit(events => commits.push(events.map(event => event.type)));
  buffer.add({ type: 'completed' });
  assert.deepEqual(commits, [['start', 'completed']]);
});
