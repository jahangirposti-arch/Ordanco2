import test from 'node:test';
import assert from 'node:assert/strict';
import { rowChange, still } from '../src/components/rowChange.js';

const rows = letters => [...letters].map(id => ({ id }));
const change = (before, after, options) => rowChange(rows(before), rows(after), row => row.id, options);

test('a row that leaves lets the others close the gap, wherever it was', () => {
  for (const after of ['bcde', 'abde', 'abcd']) assert.deepEqual(change('abcde', after), { slides: true, by: -1, added: [] });
});

test('a row that comes is told apart from the ones that make room for it', () => {
  assert.deepEqual(change('abcd', 'xabcd'), { slides: true, by: 1, added: ['x'] });
  assert.deepEqual(change('abcd', 'abxcd'), { slides: true, by: 1, added: ['x'] });
  assert.deepEqual(change('abcd', 'abcdx'), { slides: true, by: 1, added: ['x'] });
});

test('a few rows can come or go at once, not many', () => {
  assert.deepEqual(change('abcdef', 'bdf'), { slides: true, by: -3, added: [] });
  assert.deepEqual(change('abc', 'xaybzc'), { slides: true, by: 3, added: ['x', 'y', 'z'] });
  assert.equal(change('abcdef', 'ab'), still);
  assert.equal(change('ab', 'abcdef'), still);
  assert.equal(change('abcdef', 'abc', { most: 2 }), still);
});

test('another order or another list is not a movement', () => {
  assert.equal(change('abcd', 'dcba'), still);
  assert.equal(change('abcd', 'dcb'), still);
  assert.equal(change('abcd', 'wxyz'), still);
  assert.equal(change('abcd', 'wxy'), still);
  assert.equal(change('a', 'xy'), still);
});

test('a row that comes while another goes is drawn as another list', () => {
  assert.equal(change('abcd', 'abxd'), still);
  assert.equal(change('abcd', 'axyzd'), still);
});

test('a list that fills up or is left empty has no rows to move', () => {
  assert.equal(change('', 'a'), still);
  assert.equal(change('a', ''), still);
});

test('what changes above the row that the list holds in its place moves nothing in sight', () => {
  // The list holds `c`: a row that comes before it, or one that goes from above it.
  assert.equal(change('abcde', 'xabcde', { held: 2 }), still);
  assert.equal(change('abcde', 'abxcde', { held: 2 }), still);
  assert.equal(change('abcde', 'bcde', { held: 2 }), still);
  assert.equal(change('abcde', 'bcd', { held: 2 }), still);
  // From there down, and when it is that row that goes.
  assert.deepEqual(change('abcde', 'abcxde', { held: 2 }), { slides: true, by: 1, added: ['x'] });
  assert.deepEqual(change('abcde', 'abde', { held: 2 }), { slides: true, by: -1, added: [] });
  assert.deepEqual(change('abcde', 'abce', { held: 2 }), { slides: true, by: -1, added: [] });
  // At the top, the list holds the first row.
  assert.equal(change('abc', 'xabc', { held: 0 }), still);
  assert.deepEqual(change('abc', 'bc', { held: 0 }), { slides: true, by: -1, added: [] });
});

test('the same rows, drawn again, leave a movement under way alone', () => {
  assert.equal(change('abcd', 'abcd'), null);
  assert.equal(change('', ''), null);
});
