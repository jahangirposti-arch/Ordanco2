import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chorusParts, breakBeats, cardLines, mayHaveLyrics, pickLine, playFrom, withIntro } from '../src/playback/lyricLines.js';

test('the lines of a card are a run that grows, shrinks and starts again', () => {
  assert.deepEqual(pickLine(null, 4), [4, 4]);
  assert.deepEqual(pickLine([4, 4], 5), [4, 5]);
  assert.deepEqual(pickLine([4, 5], 3), [3, 5]);
  assert.deepEqual(pickLine([3, 5], 3), [4, 5]);
  assert.deepEqual(pickLine([4, 5], 5), [4, 4]);
  assert.equal(pickLine([4, 4], 4), null);
  assert.deepEqual(pickLine([3, 6], 12), [12, 12]);
  assert.deepEqual(pickLine([3, 6], 4), [4, 4]);
  assert.deepEqual(pickLine([1, cardLines], cardLines + 1), [cardLines + 1, cardLines + 1]);
});

test('a tapped line moves the song there, and starts it there when it is not loaded yet', () => {
  const calls = [];
  const audio = state => ({ ...state, seekTo: seconds => calls.push(['seek', seconds]), dispatchQueue: action => calls.push([action.type, action.seconds]) });
  playFrom(audio({ canSeek: true }), 42);
  playFrom(audio({ canSeek: false }), 42);
  // YouTube's visible player takes its own moves, also while it loads.
  playFrom(audio({ canSeek: false, videoMode: true }), 42);
  assert.deepEqual(calls, [['seek', 42], ['restart', 42], ['seek', 42]]);
});

test('a long introduction is a break of its own, and a short one is not', () => {
  const lines = [{ time: 9, text: 'Una' }, { time: 12, text: 'Otra' }];
  assert.deepEqual(withIntro(lines), [{ time: 0, text: '' }, ...lines]);
  const soon = [{ time: 2, text: 'Una' }];
  assert.equal(withIntro(soon), soon);
  // A file that writes the break itself keeps it.
  const written = [{ time: 5, text: '' }, { time: 9, text: 'Una' }];
  assert.equal(withIntro(written), written);
  assert.deepEqual(withIntro([]), []);
});

test('an instrumental break is counted in three beats up to the next line', () => {
  const lines = [{ time: 0, text: '' }, { time: 9, text: 'Una' }, { time: 12, text: '' }];
  assert.deepEqual(breakBeats(lines, 0).map(beat => beat.time), [0, 3, 6]);
  assert.deepEqual(breakBeats(lines, 1), [], 'a sung line');
  assert.deepEqual(breakBeats(lines, 2), [], 'the end of the song');
  assert.deepEqual(breakBeats(lines, -1), [], 'before the first line');
});

test('the chorus is the run of lines that fills most of the song by repeating', () => {
  const song = texts => texts.map((text, index) => ({ time: index * 5, text }));
  const lines = song(['Primera estrofa', 'que no vuelve', 'Dame la mano,', 'dame la vida', 'dame tu amor', '', 'Otra estrofa', 'distinta', '¡Dame la mano!', 'Dame la vida', 'dame tu amor']);
  assert.deepEqual(chorusParts(lines), [{ start: 9.7, end: 25 }, { start: 39.7, end: 55 }], 'whatever its case and punctuation, each time it is sung');
  assert.deepEqual(chorusParts(song(['Una', 'dos', 'tres', 'cuatro'])), [], 'nothing comes back');
  assert.deepEqual(chorusParts(song(['la la', 'la la', 'la la', 'la la'])), [], 'one line over and over is not a chorus');
  assert.deepEqual(chorusParts(song(['Dame la mano', 'dame la vida', 'Otra', 'Dame la mano', 'dame la vida'])).map(part => part.start), [0, 14.7], 'it never starts before the song');
  assert.deepEqual(chorusParts(song(['Dame la mano', 'dame la vida', 'Dame la mano', 'dame la vida', 'Otra'])), [{ start: 0, end: 20 }], 'twice over it is one part');
  assert.deepEqual(chorusParts([]), []);
});

test('stations and broadcasts are not looked up for lyrics', () => {
  assert.equal(mayHaveLyrics({ artist: 'Folio' }), true);
  assert.equal(mayHaveLyrics({ artist: 'Folio', live: true }), false);
  assert.equal(mayHaveLyrics({ artist: 'Folio', kind: 'station' }), false);
  assert.equal(mayHaveLyrics({ artist: '' }), false);
  assert.equal(mayHaveLyrics(null), false);
});
