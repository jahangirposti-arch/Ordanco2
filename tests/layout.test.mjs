import assert from 'node:assert/strict';
import test from 'node:test';
import { coverGrid, getDockMetrics, getLayoutMetrics, immersiveCoverHeight, immersiveStageHeight, paneHeader, sheetPicture, shelfEdge, shelfGap } from '../src/theme/layout.js';

test('a narrow phone keeps the transport accessible and respects safe areas', () => {
  const phone = getLayoutMetrics({width: 320, height: 568}, {top: 24, bottom: 28});
  assert.equal(phone.wide, false);
  assert.equal(phone.compactControls, true);
  assert.equal(phone.splitPlayer, false);
  assert.ok(phone.detailArtSize <= phone.contentWidth);
  assert.ok(phone.playerArtSize + 2 * phone.gutter <= 320);
  assert.ok(getLayoutMetrics({ width: 320, height: 568, fontScale: 1.8 }).playerArtSize < phone.playerArtSize);
});

test('a grid of covers fills its row, whatever the space there is', () => {
  for (const contentWidth of [280, 320, 372, 420, 600, 800, 1100]) for (const faces of [false, true]) for (const largeText of [false, true]) {
    const { columns, size } = coverGrid({ contentWidth, largeText }, faces);
    const used = columns * size + shelfGap * (columns - 1);
    assert.ok(used <= contentWidth && contentWidth - used < columns, `${contentWidth}: ${columns} of ${size}`);
  }
  assert.deepEqual([320, 420, 600, 800].map(contentWidth => coverGrid({ contentWidth }).columns), [2, 3, 4, 5]);
  assert.equal(coverGrid({ contentWidth: 372 }, true).columns, 3, 'faces take less');
  assert.deepEqual([240, 280, 372, 600, 800].map(contentWidth => coverGrid({ contentWidth, largeText: true }).columns), [1, 2, 2, 3, 4], 'large text: a cover is never as wide as a phone');
  assert.equal(coverGrid({ contentWidth: 900, desk: true, shelfCount: 6 }).columns, 6, 'as many as the shelves of the page');
});

test('the picture of a playlist lies beside its title in a window of a computer, unless it is as tall as a phone', () => {
  const window = (width, height, more) => getLayoutMetrics({ width, height, desk: true, ...more }, { top: 44 });
  const wide = window(1536, 816, { panel: true });
  assert.ok(wide.onTable && wide.lying);
  assert.equal(wide.sheetWidth, 1536 - wide.sideNavWidth - wide.sheetEnd);
  const narrow = window(720, 800);
  assert.ok(!narrow.onTable && narrow.lying);
  assert.ok(sheetPicture(narrow, 800) < 800 * .5);
  assert.ok(!window(440, 860).lying);
  // Neither a phone nor a tablet has it lying.
  for (const size of [{ width: 390, height: 844 }, { width: 1024, height: 800 }]) assert.ok(!getLayoutMetrics(size).lying);
});

test('the light of a page and its shelves go to its edges, also where the page is wider than what it shows', () => {
  const window = (width, more) => getLayoutMetrics({ width, height: 1000, desk: true, ...more }, { top: 44 });
  const usual = window(1536);
  assert.equal(usual.pageEdge, usual.gutter);
  // Its content stops growing, and stays in the middle.
  for (const wide of [window(1920, { folded: true }), window(2560), window(3840, { panel: true })]) {
    assert.ok(wide.pageEdge > 48);
    const around = wide.sheetWidth - 12 - (wide.frameWidth - wide.gutter * 2 + wide.pageEdge * 2);
    assert.ok(Math.abs(around) <= 2, String(around));
    assert.equal(shelfEdge(wide), wide.pageEdge);
  }
  // On a phone and a tablet a shelf goes out under the margin of the page.
  for (const size of [{ width: 390, height: 844 }, { width: 1600, height: 1000 }]) assert.equal(shelfEdge(getLayoutMetrics(size)), getLayoutMetrics(size).gutter);
  assert.equal(getLayoutMetrics({ width: 390, height: 844 }).pageEdge, 20);
  const tablet = getLayoutMetrics({ width: 1600, height: 1000 });
  assert.equal(tablet.pageEdge * 2 + tablet.contentWidth, 1600 - tablet.sideNavWidth);
});

test('on its side a page goes to the edges of the glass, and what there is in it keeps clear of the camera', () => {
  for (const isIPhone of [true, false]) {
    const size = isIPhone ? { width: 852, height: 393, isIPhone } : { width: 720, height: 360 };
    for (const [left, right] of [[59, 59], [32, 0], [0, 48]]) {
      const layout = getLayoutMetrics(size, { left, right, bottom: 21 });
      assert.equal(layout.wide, false);
      assert.equal(layout.frameWidth, size.width);
      assert.equal(layout.sheetWidth, size.width);
      assert.equal(layout.margin, layout.gutter + Math.max(left, right));
      assert.equal(layout.contentWidth + layout.margin * 2, size.width);
      assert.equal(shelfEdge(layout), layout.margin);
      assert.equal(layout.pageEdge, layout.margin);
    }
  }
  // With the navigation at its side, that is what the camera is over.
  const beside = getLayoutMetrics({ width: 915, height: 412 }, { left: 40, right: 24 });
  assert.equal(beside.wide, true);
  assert.equal(beside.sheetWidth, 915 - beside.sideNavWidth - 40);
  assert.equal(beside.margin, beside.gutter + 24);
  assert.equal(beside.contentWidth + beside.margin * 2, beside.sheetWidth);
});

test('short landscape and tablets allocate separate control and navigation space', () => {
  const landscape = getLayoutMetrics({width: 640, height: 320}, {left: 16, right: 16});
  assert.equal(landscape.splitPlayer, true);
  assert.ok(landscape.playerArtSize + landscape.playerPanelWidth < landscape.playerWidth);
  assert.ok(landscape.playerArtSize < 320);
  const tablet = getLayoutMetrics({width: 1024, height: 800});
  assert.ok(tablet.sideNavWidth > 0);
  assert.ok(tablet.contentWidth + tablet.sideNavWidth + 2 * tablet.gutter <= 1024);
  assert.equal(tablet.splitPlayer, true);
});

test('portrait keeps the cover and controls aligned and reserves height for the controls on short phones', () => {
  const insets = {top: 48, bottom: 24};
  const tall = getLayoutMetrics({width: 390, height: 844}, insets);
  const short = getLayoutMetrics({width: 390, height: 640}, insets);
  assert.equal(tall.playerArtSize, tall.playerPanelWidth);
  assert.equal(short.playerPanelWidth, tall.playerPanelWidth);
  assert.ok(short.playerArtSize < tall.playerArtSize);
  assert.ok(short.playerArtSize < (640 - insets.top - insets.bottom) / 2);
});

// Width, height, and the insets at the top and at the bottom.
const phones = [
  ['iPhone SE', 375, 667, 20, 0], ['iPhone SE, zoomed', 320, 568, 20, 0], ['iPhone 13 mini', 375, 812, 50, 34], ['iPhone 14', 390, 844, 47, 34],
  ['iPhone 16', 393, 852, 59, 34], ['iPhone 17 Pro Max', 440, 956, 62, 34], ['Android 360 × 640, three buttons', 360, 640, 24, 48],
  ['Android 360 × 740', 360, 740, 24, 24], ['Android 360 × 780', 360, 780, 24, 24], ['Android 411 × 731', 411, 731, 24, 48], ['Android 412 × 915', 412, 915, 36, 24],
];
// What surrounds the cover, measured on screen: the header (52), the spaces, and the controls, from the chips over the title
// to the tools.
const controlsOf = compact => (compact ? 282 : 332);
const around = compact => 52 + controlsOf(compact) + (compact ? 4 + 10 + 6 : 8 + 20 + 8);
const note = 19;
const foot = compact => (compact ? 6 : 8);
const chips = compact => 32 + (compact ? 8 : 12);

test('Now Playing shows all its controls under a framed cover, as wide as them wherever it fits', () => {
  for (const [name, width, height, top, bottom] of phones) {
    const layout = getLayoutMetrics({ width, height, isIPhone: name.startsWith('iPhone') }, { top, bottom });
    const available = height - top - bottom, compact = layout.compactFramedPlayer;
    assert.ok(layout.playerArtSize + around(compact) <= available, name);
    // A title with a note only takes the space under the controls.
    assert.ok(layout.playerArtSize + around(compact) + note - foot(compact) <= available + 2, name + ' with a note');
    assert.ok(layout.playerArtSize >= 140, name + ' keeps a cover worth seeing');
  }
  const aligned = phones.filter(([, width, height, top, bottom]) => {
    const layout = getLayoutMetrics({ width, height }, { top, bottom });
    return layout.playerArtSize === layout.playerPanelWidth;
  }).map(([name]) => name);
  assert.deepEqual(aligned, ['iPhone 13 mini', 'iPhone 14', 'iPhone 16', 'iPhone 17 Pro Max', 'Android 360 × 780', 'Android 412 × 915']);
});

test('over an edge-to-edge cover the controls fit whole and start where it has faded', () => {
  for (const [name, width, height, top, bottom] of phones) {
    const { compactPlayer } = getLayoutMetrics({ width, height }, { top, bottom });
    const cover = immersiveCoverHeight(width, height, bottom);
    const stage = immersiveStageHeight(cover, top, compactPlayer);
    const available = height - top - bottom, controls = controlsOf(compactPlayer);
    assert.ok(stage + around(compactPlayer) <= available, name);
    assert.ok(stage + around(compactPlayer) + note - foot(compactPlayer) <= available, name + ' with a note');
    // The controls rest at the foot of the page. The veil of the cover is about .75 at 87 % of its height, where the title may
    // start, and .4 at 76 %, where the chips may, on a ground of their own.
    const start = height - bottom - foot(compactPlayer) - controls;
    assert.ok(start + chips(compactPlayer) >= cover * .865, name + ' keeps the title legible');
    assert.ok(start >= cover * .76, name + ' keeps the chips legible');
    assert.ok(cover >= height * .48, name + ' keeps a tall cover');
  }
  // Large text does not fit: it scrolls, and still starts over the faded foot of the cover.
  assert.equal(immersiveStageHeight(472, 59, true), 472 - 110 - 59 - 52 - 4 - 10);
  // A window split in two keeps some open space over the controls.
  assert.equal(immersiveStageHeight(immersiveCoverHeight(360, 390, 0), 24, true), 96);
});

test('on a phone held upright the player stays whole, with room for the lyrics and the queue over the controls', () => {
  for (const [name, width, height, top, bottom] of phones) {
    const layout = getLayoutMetrics({ width, height, isIPhone: name.startsWith('iPhone') }, { top, bottom });
    assert.equal(layout.stagedPlayer, true, name);
    // Between the small cover and the timeline: the line that is sung with the next one, or two songs and the start of a third.
    const title = 86, room = height - top - bottom - paneHeader.top - paneHeader.cover - paneHeader.gap - (controlsOf(layout.compactPlayer) - title) - foot(layout.compactPlayer);
    assert.ok(room >= 170, `${name}: ${room}`);
  }
  // Lying down, on a tablet, in a window split in two or with large text there is a page that scrolls instead.
  assert.equal(getLayoutMetrics({ width: 852, height: 393, isIPhone: true }, { left: 59, right: 59, bottom: 21 }).stagedPlayer, false);
  assert.equal(getLayoutMetrics({ width: 834, height: 1194 }).stagedPlayer, false);
  assert.equal(getLayoutMetrics({ width: 360, height: 390 }, { top: 24 }).stagedPlayer, false);
  assert.equal(getLayoutMetrics({ width: 393, height: 852, isIPhone: true, fontScale: 1.6 }, { top: 59, bottom: 34 }).stagedPlayer, false);
});

test('large text stacks content at phone and tablet widths', () => {
  for (const width of [320, 390, 768, 1024]) {
    const layout = getLayoutMetrics({width, height: 640, fontScale: 2});
    assert.equal(layout.largeText, true);
    assert.equal(layout.splitPlayer, false);
    assert.ok(layout.playerArtSize > 0);
  }
});

test('the volume bar and larger buttons take their room from the cover, and the page never overflows a phone', () => {
  for (const [width, height, top, bottom] of [[375, 667, 20, 0], [375, 812, 50, 34], [393, 852, 59, 34], [430, 932, 59, 34]]) {
    const usual = getLayoutMetrics({ width, height, isIPhone: true }, { top, bottom });
    const more = getLayoutMetrics({ width, height, isIPhone: true }, { top, bottom }, 60);
    assert.ok(more.playerArtSize <= usual.playerArtSize, `${width}x${height}`);
    assert.ok(usual.playerArtSize - more.playerArtSize <= 60, `${width}x${height}`);
    assert.ok(more.playerArtSize > 0);
    if (more.stagedPlayer) assert.equal(usual.stagedPlayer, true);
  }
});

test('the floating dock reserves scroll space in portrait and fits inline in short landscape', () => {
  const state = { keyboardOpen: false, hasAccessory: true, height: 154 };
  // iPhone and Android phones float the same dock, and neither folds its tab bar.
  for (const isIPhone of [true, false]) {
    const portrait = getLayoutMetrics({ width: 390, height: 844, isIPhone }, { top: 47, bottom: 34 });
    assert.deepEqual(getDockMetrics(portrait, state), { visible: true, floating: true, inline: false, bar: false, over: true, compact: false, bottomInset: 154, showTools: true });
    assert.equal(getDockMetrics(portrait, { ...state, keyboardOpen: true }).bottomInset, 0);
    assert.equal(getDockMetrics({ ...portrait, largeText: true }, state).floating, false);
  }

  const landscape = getLayoutMetrics({ width: 844, height: 390 }, { left: 47, right: 47, bottom: 21 });
  // On its side it floats in one row, and the page ends clear of it.
  assert.deepEqual(getDockMetrics(landscape, { ...state, height: 80 }), { visible: true, floating: false, inline: true, bar: false, over: true, compact: true, bottomInset: 80, showTools: false });
  assert.equal(getDockMetrics(landscape, { ...state, keyboardOpen: true }).bottomInset, 0);
  // With large text it keeps a place of its own, under the page.
  const large = getDockMetrics({ ...landscape, largeText: true }, state);
  assert.deepEqual([large.over, large.bottomInset], [false, 0]);
  assert.equal(getDockMetrics(landscape, { ...state, hasAccessory: false }).inline, false);
  // On a tablet the tabs are at the side, and the page goes on under the mini player too.
  const tablet = getDockMetrics(getLayoutMetrics({ width: 1024, height: 768 }, { top: 24, bottom: 20 }), { ...state, height: 96 });
  assert.deepEqual([tablet.over, tablet.floating, tablet.bar, tablet.bottomInset], [true, false, false, 96]);
  assert.equal(getDockMetrics({ ...landscape, contentWidth: 480 }, state).inline, false);
});

test('iPhone starts with a mounted tab dock even if UIKit reports an already visible keyboard', () => {
  const portrait = getLayoutMetrics({ width: 390, height: 844, isIPhone: true }, { top: 47, bottom: 34 });
  const landscape = getLayoutMetrics({ width: 844, height: 390, isIPhone: true }, { left: 47, right: 47, bottom: 21 });
  // No player or measured dock height yet on the initial Home screen.
  const launch = { height: 0, hasAccessory: false };
  for (const keyboardOpen of [true, false]) {
    const state = { ...launch, keyboardOpen };
    const vertical = getDockMetrics(portrait, state);
    assert.equal(vertical.visible, true);
    assert.equal(vertical.floating, true);
    assert.equal(vertical.bottomInset, keyboardOpen ? 0 : 66);
    assert.equal(portrait.wide, false);
    const horizontal = getDockMetrics(landscape, state);
    assert.equal(horizontal.visible, true);
    assert.equal(horizontal.floating, false);
    assert.equal(horizontal.compact, true);
    assert.equal(landscape.wide, false);
  }
  const android = getLayoutMetrics({ width: 390, height: 844 });
  assert.equal(getDockMetrics(android, { ...launch, keyboardOpen: true }).visible, false);
  const iPad = getLayoutMetrics({ width: 834, height: 1194 });
  assert.equal(iPad.wide, true);
  assert.equal(getDockMetrics(iPad, { ...launch, keyboardOpen: true }).visible, false);
});

test('on a phone on its side, the picture of a record lies at the end of its page, over the dock', () => {
  for (const [width, height, side] of [[667, 375, 0], [852, 393, 59], [956, 440, 62]]) {
    const insets = { left: side, right: side, bottom: 21 };
    const layout = getLayoutMetrics({ width, height, isIPhone: true }, insets);
    assert.equal(layout.lying, true);
    const picture = sheetPicture(layout, height);
    assert.ok(picture <= height * .8 && picture <= width * .5, `${width}: ${picture}`);
    assert.ok(picture >= 240, `${width}: ${picture}`);
    assert.equal(getLayoutMetrics({ width: height, height: width, isIPhone: true }, { top: 59, bottom: 34 }).lying, false);
    // With very large letters the page is one column, with the picture over it.
    assert.equal(getLayoutMetrics({ width, height, isIPhone: true, fontScale: 2 }, insets).lying, false);
  }
});

test('rotating a large iPhone keeps all navigation at the bottom, including with a player or larger text', () => {
  const state = { height: 154, keyboardOpen: false, hasAccessory: true };
  for (const [width, height, sideInset] of [[932, 430, 59], [956, 440, 62]]) {
    const insets = { left: sideInset, right: sideInset, bottom: 21 };
    const landscape = getLayoutMetrics({ width, height, isIPhone: true }, insets);
    assert.equal(landscape.wide, false);
    assert.equal(landscape.sideNavWidth, 0);
    assert.ok(landscape.contentWidth + 2 * landscape.gutter <= width - 2 * sideInset);
    assert.equal(getDockMetrics(landscape, state).inline, true);
    assert.equal(getDockMetrics(landscape, { ...state, hasAccessory: false }).compact, true);
    const enlarged = getLayoutMetrics({ width, height, isIPhone: true, fontScale: 2 }, insets);
    assert.equal(enlarged.wide, false);
    assert.equal(getDockMetrics(enlarged, state).floating, false);
    const portrait = getLayoutMetrics({ width: height, height: width, isIPhone: true }, { top: 59, bottom: 34 });
    assert.equal(getDockMetrics(portrait, state).bottomInset, 154);
  }
  assert.equal(getLayoutMetrics({ width: 834, height: 1194 }, { bottom: 20 }).wide, true);
  assert.equal(getLayoutMetrics({ width: 600, height: 1024 }, { bottom: 20 }).wide, false);
});
