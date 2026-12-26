import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const { parseSync, traverse } = createRequire(import.meta.url)('@babel/core');
const animations = /^with(Timing|Spring|Decay|Delay|Sequence|Repeat|Clamp)$/;

/** Where a file does sums with an animation, which is an object: `20 + withTiming(0)` is the text "20[object Object]". */
function sums(code, file) {
  const found = [];
  traverse(parseSync(code, { filename: file, babelrc: false, configFile: false, parserOpts: { plugins: ['jsx'] } }), {
    CallExpression(path) {
      if (!animations.test(path.node.callee.name)) return;
      let value = path;
      while (value.parentPath.isConditionalExpression() || value.parentPath.isLogicalExpression()) value = value.parentPath;
      const { parentPath: use } = value;
      if (use.isBinaryExpression() || use.isTemplateLiteral() || use.isUnaryExpression()) found.push(`${file}:${path.node.loc.start.line}`);
    },
  });
  return found;
}

// A browser ignores a style that makes no sense; the phone shows an error instead of the page.
test('no style adds a number to an animation', () => {
  assert.equal(sums('const a = () => ({ y: b + (c ? 0 : withTiming(1)) });', 'wrong').length, 1);
  assert.equal(sums('const a = () => ({ y: c ? 0 : withTiming(b + 1) });', 'right').length, 0);
  const source = fileURLToPath(new URL('../src/', import.meta.url));
  const files = readdirSync(source, { recursive: true }).map(String).filter(file => /\.jsx?$/.test(file));
  assert.ok(files.length > 100);
  assert.deepEqual(files.flatMap(file => sums(readFileSync(source + file, 'utf8'), file)), []);
});
