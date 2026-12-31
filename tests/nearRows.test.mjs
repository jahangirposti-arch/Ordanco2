import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { rowsNear } from '../src/components/dragSlots.js';

const row = 64;
const phone = 914;

/** The part of FlashList that chooses which rows there are, as it is installed (patches/), without what it asks of the phone. */
async function tracker() {
  const code = readFileSync(new URL('../node_modules/@shopify/flash-list/dist/recyclerview/helpers/EngagedIndicesTracker.js', import.meta.url), 'utf8')
    .replace(/^import .*PlatformHelper.*$/m, 'const PlatformConfig = { defaultDrawDistance: 250 };')
    .replace(/^import .*ConsecutiveNumbers.*$/m, 'const ConsecutiveNumbers = { EMPTY: { equals: () => false } };');
  assert.ok(!/^import /m.test(code));
  const { RVEngagedIndicesTrackerImpl } = await import('data:text/javascript,' + encodeURIComponent(code));
  return new RVEngagedIndicesTrackerImpl();
}

/** How many rows of a list of two hundred there are with its first one `below` the top of the screen. */
async function drawn(below, drawDistance = 250) {
  const list = await tracker();
  list.drawDistance = drawDistance;
  const { from, to } = list.updateScrollOffset(-below, undefined, {
    getWindowsSize: () => ({ width: 411, height: phone }), isHorizontal: () => false, getLayoutSize: () => ({ width: 411, height: 200 * row }),
    getVisibleLayouts: (start, end) => ({ from: Math.floor(start / row), to: Math.ceil(end / row), equals: () => false }),
  });
  return to - from;
}

test('the head of a page is not taken for rows to have ready', async () => {
  const seen = below => Math.ceil(Math.max(0, phone - below) / row);
  const ahead = Math.ceil(500 / row) + 1;
  for (const below of [0, 200, 663, 900]) assert.ok(await drawn(below) <= seen(below) + ahead, `${below}: ${await drawn(below)} rows for ${seen(below)} in sight`);
  // While the page opens there are only the ones in sight (SlidingList.js).
  assert.equal(await drawn(663, 0), seen(663));
});

test('a long list in a page has the rows near the screen, wherever it has been scrolled to', () => {
  const head = 660;
  for (const offset of [0, 300, 3000, 60 * row]) {
    const { from, to } = rowsNear(offset - head, phone, row);
    const first = Math.max(0, Math.floor((offset - head) / row)), last = Math.ceil((offset - head + phone) / row);
    assert.ok(from <= first && to >= last, `${offset}: ${from} to ${to} for ${first} to ${last}`);
    assert.ok(to - from <= 48);
  }
});
