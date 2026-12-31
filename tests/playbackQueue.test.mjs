import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canAdvanceQueue, canContinueQueue, initialPlaybackQueue, normalizePlaybackQueue, playbackQueueReducer } from '../src/playback/playbackQueue.js';
import { sameRecording, uniqueRecordings } from '../src/playback/recordingIdentity.js';

const first = { id: 'first' };
const second = { id: 'second' };
const third = { id: 'third' };
const fourth = { id: 'fourth' };

test('autoplay expands the exhausted queue and preserves previous tracks across recommendations', () => {
  const started = playbackQueueReducer(initialPlaybackQueue, { type: 'play', track: first, tracks: [first, second] });
  const exhausted = playbackQueueReducer(started, { type: 'next', automatic: true, revision: started.revision });
  assert.equal(canAdvanceQueue(exhausted, true), false);

  const continued = playbackQueueReducer(exhausted, { type: 'continue', track: third, revision: exhausted.revision });
  const followed = playbackQueueReducer(continued, { type: 'continue', track: fourth, revision: continued.revision });
  assert.deepEqual(followed.history, [first, second, third]);
  assert.deepEqual(followed.order, [first, second, third, fourth]);
  assert.equal(followed.current, fourth);
  assert.equal(followed.revision, exhausted.revision + 2);
  assert.equal(canAdvanceQueue(followed, true), false);

  const previous = playbackQueueReducer(followed, { type: 'previous' });
  assert.equal(previous.current, third);
  assert.deepEqual(previous.upNext, [{ ...fourth, queued: true }]);
  assert.deepEqual(previous.heard, [first, second, third, fourth]);
  assert.equal(playbackQueueReducer(previous, { type: 'continue', track: fourth, revision: previous.revision }), previous);
});

test('after going back, the next song is the one that was left, and then the queue goes on', () => {
  const ids = songs => songs.map(song => song.id);
  let session = playbackQueueReducer(initialPlaybackQueue, { type: 'play', track: second, tracks: [first, second, third, fourth] });
  session = playbackQueueReducer(session, { type: 'next' });
  assert.equal(session.current, third);
  session = playbackQueueReducer(playbackQueueReducer(session, { type: 'previous' }), { type: 'previous' });
  assert.equal(session.current, first);
  assert.deepEqual(ids(session.upNext), ['second', 'third', 'fourth']);
  assert.deepEqual(session.history, []);
  // With nothing before it, a song starts again and the queue stays.
  const again = playbackQueueReducer(session, { type: 'previous' });
  assert.equal(again.current, first);
  assert.equal(again.upNext, session.upNext);
  for (const id of ['second', 'third', 'fourth']) {
    session = playbackQueueReducer(session, { type: 'next' });
    assert.equal(session.current.id, id);
  }
  assert.deepEqual(ids(session.history), ['first', 'second', 'third']);
  // Kept with the session, it is still there when the app opens again.
  session = playbackQueueReducer(playbackQueueReducer(session, { type: 'previous' }), { type: 'previous' });
  assert.deepEqual(ids(normalizePlaybackQueue(session).upNext), ['third', 'fourth']);
});

test('autoplay rejects stale suggestions and respects queued tracks', () => {
  const started = playbackQueueReducer(initialPlaybackQueue, { type: 'play', track: first });
  const restarted = playbackQueueReducer(started, { type: 'restart' });
  const suggestion = { type: 'continue', track: third, revision: started.revision };
  assert.equal(playbackQueueReducer(restarted, suggestion), restarted);
  const queued = playbackQueueReducer(started, { type: 'enqueue', track: second });
  assert.equal(playbackQueueReducer(queued, suggestion), queued);
  assert.equal(playbackQueueReducer(started, { ...suggestion, track: first }), started);
});

const original = { id: 'audius:Original', title: 'Dream Culture', artist: 'Kevin MacLeod', isrc: 'US-UAN-13-00046', duration: 196 };
const otherCatalog = { ...original, id: 'commons:108', isrc: 'USUAN1300046' };
const noCode = { ...original, id: 'catalog:alternate', title: ' DREAM  CULTURE ', isrc: undefined, duration: 197 };

test('recognizes a recording across catalogs and keeps alternate recordings and unrelated imports', () => {
  const live = { ...original, id: 'live', title: 'Dream Culture (Live)', isrc: undefined };
  const remaster = { ...original, id: 'remaster', isrc: 'USUAN1300047' };
  const differentArtist = { ...noCode, id: 'cover', artist: 'Another performer' };
  const stripped = { ...noCode, id: 'short', duration: 120 };
  assert.deepEqual(uniqueRecordings([original, otherCatalog, noCode, live, remaster, differentArtist, stripped]),
    [original, live, remaster, differentArtist, stripped]);
  assert.equal(sameRecording({ ...noCode, artist: 'Tu música' }, { ...original, artist: 'Tu música' }), false);
  assert.equal(sameRecording({ ...noCode, duration: undefined }, { ...original, isrc: undefined }), false);
  assert.deepEqual(uniqueRecordings([noCode, original, remaster]), [noCode, remaster]);
  assert.equal(sameRecording(original, { id: otherCatalog.id }), false);
});

test('shuffle and recommendations can never reintroduce recordings already heard in the active queue', () => {
  let session = playbackQueueReducer(initialPlaybackQueue, { type: 'toggle-shuffle', seed: 0.1 });
  session = playbackQueueReducer(session, { type: 'play', track: otherCatalog, tracks: [original, first, noCode, second], seed: 0.1 });
  assert.deepEqual(new Set(session.upNext), new Set([first, second]));
  assert.equal(playbackQueueReducer(session, { type: 'recommend', track: original }), session);
  session = playbackQueueReducer(session, { type: 'toggle-shuffle' });
  session = playbackQueueReducer(session, { type: 'next', automatic: true, revision: session.revision });
  assert.equal(session.current, first);
  session = playbackQueueReducer(session, { type: 'previous' });
  assert.equal(session.current, otherCatalog);
  assert.deepEqual(session.upNext, [{ ...first, queued: true }, second]);
  assert.equal(playbackQueueReducer(session, { type: 'recommend', track: first }), session);
  session = playbackQueueReducer(session, { type: 'next', automatic: true, revision: session.revision });
  assert.equal(session.current.id, first.id);
  session = playbackQueueReducer(session, { type: 'next', automatic: true, revision: session.revision });
  assert.equal(session.current, second);
  assert.equal(canAdvanceQueue(session), false);
  assert.equal(playbackQueueReducer(session, { type: 'continue', track: noCode, revision: session.revision }), session);
  assert.equal(playbackQueueReducer(session, { type: 'next', automatic: true }), session);
  assert.equal(playbackQueueReducer(session, { type: 'play', track: original }).current, original);
});

test('old saved queues migrate heard entries, remove repeat modes and collapse pending aliases', () => {
  for (const repeat of ['one', 'all']) {
    const session = playbackQueueReducer(initialPlaybackQueue, { type: 'restore', session: {
      current: first, history: [original], upNext: [otherCatalog, first, second, second], order: [original, first, second], repeat,
    } });
    assert.deepEqual(session.heard, [original, first]);
    assert.deepEqual(session.upNext, [second]);
    // A restored session never resumes a repeat mode chosen before the relaunch.
    assert.equal(session.repeat, 'off');
    const next = playbackQueueReducer(session, { type: 'next', automatic: true });
    assert.equal(next.current, second);
    assert.equal(canAdvanceQueue(next), false);
  }
});

test('Repeat One replays the recording when it ends but a manual skip still moves on', () => {
  const started = playbackQueueReducer(initialPlaybackQueue, { type: 'play', track: first, tracks: [first, second] });
  const looping = playbackQueueReducer(started, { type: 'set-repeat', repeat: 'one' });
  const replayed = playbackQueueReducer(looping, { type: 'next', automatic: true, revision: looping.revision });
  assert.equal(replayed.current, first);
  assert.equal(replayed.revision, looping.revision + 1);
  assert.deepEqual(replayed.upNext, [second]);
  const skipped = playbackQueueReducer(replayed, { type: 'next' });
  assert.equal(skipped.current, second);
  const last = playbackQueueReducer(skipped, { type: 'set-repeat', repeat: 'one' });
  assert.equal(canAdvanceQueue(last), false);
  assert.equal(canContinueQueue(last), true);
});

test('Repeat All wraps to the start of the selection and the repeat cycle visits every mode', () => {
  const started = playbackQueueReducer(initialPlaybackQueue, { type: 'play', track: first, tracks: [first, second, third] });
  const atEnd = playbackQueueReducer(playbackQueueReducer(started, { type: 'next' }), { type: 'next' });
  assert.equal(atEnd.current, third);
  assert.equal(canAdvanceQueue(atEnd), false);
  const all = playbackQueueReducer(atEnd, { type: 'cycle-repeat' });
  assert.equal(all.repeat, 'all');
  assert.equal(canAdvanceQueue(all), true);
  const wrapped = playbackQueueReducer(all, { type: 'next', automatic: true, revision: all.revision });
  assert.equal(wrapped.current, first);
  assert.deepEqual(wrapped.upNext, [second, third]);
  assert.deepEqual(wrapped.heard, [first]);
  assert.equal(wrapped.repeat, 'all');
  const one = playbackQueueReducer(wrapped, { type: 'cycle-repeat' });
  assert.equal(one.repeat, 'one');
  assert.equal(playbackQueueReducer(one, { type: 'cycle-repeat' }).repeat, 'off');
  assert.equal(playbackQueueReducer(one, { type: 'set-repeat', repeat: 'sometimes' }), one);
});

test('shuffle play starts from a random playable recording and turns shuffle on', () => {
  const unavailable = { id: 'gone', isPlayable: false };
  const session = playbackQueueReducer(initialPlaybackQueue, { type: 'play', tracks: [first, second, third, unavailable], shuffle: true, seed: 0.42 });
  assert.equal(session.shuffle, true);
  assert.ok([first, second, third].includes(session.current));
  assert.equal(session.upNext.length, 2);
  assert.ok(!session.upNext.includes(session.current));
  assert.ok(!session.upNext.includes(unavailable));
  assert.equal(playbackQueueReducer(initialPlaybackQueue, { type: 'play', tracks: [], shuffle: true }), initialPlaybackQueue);
});

test('queue edits move a pending recording to any position, add several and clear what is next', () => {
  const started = playbackQueueReducer(initialPlaybackQueue, { type: 'play', track: first, tracks: [first, second, third, fourth] });
  const moved = playbackQueueReducer(started, { type: 'move-to', id: fourth.id, index: 0 });
  assert.deepEqual(moved.upNext, [fourth, second, third]);
  assert.deepEqual(moved.order, [first, fourth, second, third]);
  const back = playbackQueueReducer(moved, { type: 'move-to', id: fourth.id, index: 99 });
  assert.deepEqual(back.upNext, [second, third, fourth]);
  const cleared = playbackQueueReducer(back, { type: 'clear-up-next' });
  assert.deepEqual(cleared.upNext, []);
  assert.deepEqual(cleared.order, [first]);
  const extra = { id: 'extra' };
  const added = playbackQueueReducer(cleared, { type: 'enqueue-many', tracks: [second, extra, first] });
  // Songs added by hand are marked so, for the sections of the queue. The one that plays can be asked for again.
  assert.deepEqual(added.upNext.map(track => track.id), [second.id, extra.id, first.id]);
  assert.ok(added.upNext.every(track => track.queued));
});

const idsOf = tracks => tracks.map(track => track.id);
const run = (state, ...actions) => actions.reduce(playbackQueueReducer, state);

test('a song that already played can be queued again by hand, and sounds again', () => {
  let session = run(initialPlaybackQueue, { type: 'play', track: first, tracks: [first, second, third] }, { type: 'next' });
  assert.equal(session.current, second);
  session = run(session, { type: 'enqueue', track: first });
  assert.deepEqual(idsOf(session.upNext), ['first', 'third']);
  // Asked for twice it waits once, and "a continuación" only changes its place.
  assert.deepEqual(idsOf(run(session, { type: 'play-next', track: first }).upNext), ['first', 'third']);
  // Repeat All goes over the selection, which still has it once and where it was.
  assert.deepEqual(idsOf(session.order), ['first', 'second', 'third']);

  const again = run(session, { type: 'next', automatic: true, revision: session.revision });
  assert.equal(again.current.id, 'first');
  assert.deepEqual(idsOf(again.upNext), ['third']);
  assert.deepEqual(idsOf(again.order), ['first', 'second', 'third']);
});

test('a second time in the queue can be moved, taken out or emptied without touching the selection', () => {
  const session = run(initialPlaybackQueue, { type: 'play', track: first, tracks: [first, second, third] }, { type: 'next' }, { type: 'enqueue', track: first });
  for (const action of [{ type: 'remove', id: 'first' }, { type: 'move', id: 'first', direction: 1 }, { type: 'move-to', id: 'first', index: 1 }]) {
    const changed = run(session, action);
    assert.deepEqual(idsOf(changed.order), ['first', 'second', 'third'], action.type);
  }
  assert.deepEqual(idsOf(run(session, { type: 'remove', id: 'first' }).upNext), ['third']);
  const cleared = run(session, { type: 'clear-up-next' });
  assert.deepEqual(cleared.upNext, []);
  assert.deepEqual(idsOf(cleared.order), ['first', 'second']);
});

test('a queue kept for another day still has the songs asked for a second time, and only those', () => {
  const kept = normalizePlaybackQueue({ current: second, history: [first], heard: [first, second], shuffle: false,
    order: [first, second, third], upNext: [{ ...first, queued: true }, second, third] });
  assert.deepEqual(idsOf(kept.upNext), ['first', 'third']);
});

test('emptying the queue can be undone, with what was added meanwhile', () => {
  const full = run(initialPlaybackQueue, { type: 'play', track: first, tracks: [first, second, third] }, { type: 'enqueue', track: fourth });
  const snapshot = { type: 'put-back', upNext: full.upNext, order: full.order };
  const empty = run(full, { type: 'clear-up-next' });
  const back = run(empty, snapshot);
  assert.deepEqual(back.upNext, full.upNext);
  assert.deepEqual(back.order, full.order);
  assert.equal(back.revision, empty.revision, 'the song that plays goes on');

  const extra = { id: 'extra' };
  const later = run(empty, { type: 'enqueue', track: extra }, snapshot);
  assert.deepEqual(idsOf(later.upNext), ['fourth', 'extra', 'second', 'third']);
  // One that plays now does not come back to the queue.
  const playing = run(empty, { type: 'enqueue', track: second }, { type: 'next' }, snapshot);
  assert.equal(playing.current.id, 'second');
  assert.deepEqual(idsOf(playing.upNext), ['fourth', 'third']);
  // Nothing to put back changes nothing.
  assert.equal(run(empty, { type: 'put-back', upNext: [], order: [] }), empty);
});
