import assert from 'node:assert/strict';
import test from 'node:test';
import { shortcutGroups, shortcutOf } from '../src/app/shortcuts.js';
import { deskColumns, deskControls, deskGap, getDockMetrics, getLayoutMetrics, shelfGap, videoLayout } from '../src/theme/layout.js';

const sizes = [[420, 560], [760, 600], [1000, 700], [1160, 720], [1336, 860], [1600, 900], [1920, 1032], [2560, 1400], [3440, 1400]];
const deskOf = (width, height, more = {}) => getLayoutMetrics({ width, height, desk: true, ...more });

test('the columns of Now Playing are in the middle of the window, whatever is open, and its cover leaves room for the controls', () => {
  for (const [width, height] of sizes) {
    const layout = deskOf(width, height);
    if (!layout.deskPlayer) continue;
    assert.ok(deskControls < height, `${width}x${height}`);
    for (const open of [{ lyrics: false, queue: false }, { lyrics: true, queue: false }, { lyrics: false, queue: true }, { lyrics: true, queue: layout.deskQueueWidth > 0 }]) {
      const { start, centre, lyricsAt, queueAt, queueWidth } = deskColumns(layout, width, open);
      const end = open.queue ? queueAt + queueWidth : open.lyrics ? lyricsAt + layout.deskPaneWidth : start + layout.playerPanelWidth;
      assert.ok(start >= 0 && Math.abs(start - (width - end)) <= 1, `${width}: ${start} and ${width - end}`);
      assert.equal(centre, start + layout.playerPanelWidth / 2);
      if (!open.lyrics && !open.queue) assert.ok(Math.abs(centre - width / 2) <= .5);
    }
  }
});

test('the shelves of a window go from one side of the page to the other with whole covers', () => {
  for (const [width, height] of sizes) for (const panel of [false, true]) {
    const { contentWidth, shelfCount, shelfArtSize } = deskOf(width, height, { panel });
    const taken = shelfCount * shelfArtSize + (shelfCount - 1) * shelfGap;
    assert.ok(taken <= contentWidth && contentWidth - taken < shelfCount, `${width} ${panel}: ${taken} of ${contentWidth}`);
    assert.ok(shelfArtSize >= 130 && shelfArtSize <= 240, `${width} ${panel}: covers of ${shelfArtSize}`);
  }
});

test('the library, the page and what sounds share the window without leaving it', () => {
  for (const [width, height] of sizes) {
    const { sideNavWidth, panelWidth, gutter, contentWidth, fitsPanel } = deskOf(width, height, { panel: true });
    assert.ok(sideNavWidth + panelWidth + contentWidth + 2 * gutter <= width, String(width));
    assert.equal(panelWidth > 0, fitsPanel);
  }
  assert.equal(deskOf(420, 800, { panel: true }).sideNavWidth, 0);
  assert.equal(deskOf(1100, 800, { panel: true }).panelWidth, 0);
  assert.ok(deskOf(1336, 860, { panel: true }).panelWidth > 0);
  assert.equal(deskOf(1336, 860).panelWidth, 0);
});

test('a wide window uses its width and a tablet keeps its measure', () => {
  const desk = deskOf(1920, 1032);
  assert.ok(desk.contentWidth > 1500);
  assert.ok(getLayoutMetrics({ width: 1920, height: 1032 }).contentWidth <= 1040);
});

test('the player of a window has the song, what opens beside it and, where they fit, the queue', () => {
  const small = deskOf(1000, 700);
  assert.equal(small.deskPlayer, true);
  assert.equal(small.deskQueueWidth, 0);
  const large = deskOf(1920, 1032);
  assert.ok(large.deskQueueWidth > 0);
  for (const [width, height] of sizes) {
    const { deskPlayer, playerPanelWidth, playerArtSize, deskPaneWidth, deskQueueWidth, gutter } = deskOf(width, height);
    if (!deskPlayer) { assert.equal(deskPaneWidth, 0); continue; }
    assert.ok(playerArtSize <= playerPanelWidth);
    assert.ok(deskPaneWidth >= 280, `${width}: ${deskPaneWidth}`);
    assert.ok(playerPanelWidth + deskGap + deskPaneWidth + (deskQueueWidth ? deskGap + deskQueueWidth : 0) <= width - 2 * gutter + 1, String(width));
  }
  assert.equal(getLayoutMetrics({ width: 1920, height: 1032 }).deskPlayer, false);
});

test('in a window the mini player floats over the foot of the page and only takes that from it', () => {
  const layout = deskOf(1336, 860);
  const playing = getDockMetrics(layout, { keyboardOpen: false, hasAccessory: true, height: 72 });
  assert.equal(playing.bar, true);
  assert.equal(playing.floating, false);
  assert.ok(playing.bottomInset >= 72 && playing.bottomInset <= 90);
  assert.equal(getDockMetrics(layout, { keyboardOpen: false, hasAccessory: false, height: 0 }).bottomInset, 0);
  assert.equal(getDockMetrics(getLayoutMetrics({ width: 1024, height: 800 }), { keyboardOpen: false, hasAccessory: true, height: 72 }).bar, false);
});

test('the keys of the computer move the music, and leave alone whoever is writing', () => {
  const type = (event, state) => shortcutOf(event, state)?.type ?? null;
  assert.equal(type({ code: 'Space' }), 'toggle');
  assert.equal(type({ code: 'Space' }, { pressing: true }), null);
  assert.equal(type({ code: 'Space' }, { writing: true }), null);
  assert.equal(type({ code: 'Space', repeat: true }), null);
  assert.equal(type({ code: 'ArrowRight', ctrlKey: true }), 'next');
  assert.equal(type({ code: 'ArrowRight', ctrlKey: true }, { writing: true }), null);
  assert.equal(type({ code: 'ArrowRight', ctrlKey: true, repeat: true }), null);
  assert.equal(type({ code: 'ArrowRight', shiftKey: true }), 'forward');
  assert.equal(type({ code: 'ArrowLeft', shiftKey: true }), 'back');
  assert.equal(type({ code: 'ArrowRight', shiftKey: true }, { writing: true }), null);
  assert.equal(type({ code: 'ArrowRight' }), null);
  assert.equal(type({ code: 'ArrowUp', ctrlKey: true, repeat: true }), 'louder');
  assert.equal(type({ code: 'KeyF' }), 'favorite');
  assert.equal(type({ code: 'KeyF', ctrlKey: true }), 'search');
  assert.equal(type({ code: 'KeyF', ctrlKey: true }, { writing: true }), 'search');
  assert.equal(type({ code: 'KeyL' }, { writing: true }), null);
  // AltGr is how @ and # are written on a Spanish keyboard.
  assert.equal(type({ code: 'KeyQ', ctrlKey: true, altKey: true }), null);
  assert.equal(type({ code: 'KeyC', ctrlKey: true }), null);
  assert.equal(type({ code: 'Digit9', ctrlKey: true }), null);
  const sections = ['Digit1', 'Digit2', 'Numpad3', 'Digit4'].map(code => shortcutOf({ code, ctrlKey: true })?.tab);
  assert.equal(new Set(sections).size, 4);
  assert.ok(sections.every(Boolean));
  const written = shortcutGroups.flatMap(({ list }) => list.map(({ keys }) => keys));
  assert.equal(new Set(written).size, written.length);
});

test('the keys of the window open what they say, and those of the text are left to whoever writes', () => {
  const type = (event, state) => shortcutOf(event, state)?.type ?? null;
  const ctrl = (code, more = {}, state) => type({ code, ctrlKey: true, ...more }, state);
  assert.deepEqual(['KeyK', 'KeyB', 'KeyN', 'KeyO', 'Comma', 'KeyA', 'KeyZ'].map(code => ctrl(code)), ['commands', 'fold', 'create', 'files', 'settings', 'all', 'undo']);
  // Orders are asked for from a field too, but there Ctrl + A and Ctrl + Z are of its text.
  assert.equal(ctrl('KeyK', {}, { writing: true }), 'commands');
  assert.equal(ctrl('KeyA', {}, { writing: true }), null);
  assert.equal(ctrl('KeyZ', {}, { writing: true }), null);
  assert.equal(ctrl('KeyV'), null);
  assert.equal(ctrl('KeyD', { shiftKey: true }), 'disc');
  assert.equal(ctrl('KeyS', { shiftKey: true }), 'room');
  assert.equal(ctrl('KeyS', { shiftKey: true, repeat: true }), null);
  assert.equal(ctrl('KeyF', { shiftKey: true }), null);
  assert.equal(type({ code: 'F1' }), 'shortcuts');
  assert.equal(type({ code: 'F1' }, { writing: true }), 'shortcuts');
  assert.equal(type({ code: 'KeyS' }), 'shuffle');
  assert.equal(type({ code: 'KeyR' }), 'repeat');
  assert.equal(type({ code: 'Delete' }), 'remove');
  assert.equal(type({ code: 'Delete' }, { writing: true }), null);
});

test('a video in the player takes what its controls leave of the window', () => {
  for (const [width, height] of sizes) {
    const layout = deskOf(width, height);
    const { playerWidth, playerArtSize, gutter } = videoLayout(layout);
    if (!layout.deskVideoWidth) { assert.equal(videoLayout(layout), layout); assert.ok(width < 1000, String(width)); continue; }
    assert.ok(playerArtSize >= 440, `${width}: ${playerArtSize}`);
    assert.ok(playerWidth <= width - 2 * gutter, String(width));
    assert.ok(playerArtSize * 9 / 16 <= height - 90, String(width));
  }
  const phone = getLayoutMetrics({ width: 390, height: 844 }, { top: 47, bottom: 34 });
  assert.equal(videoLayout(phone), phone);
});
