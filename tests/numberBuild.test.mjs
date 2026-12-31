import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { nextCode, numberBuild } from '../scripts/number-build.mjs';

test('each build gets a higher number for Android', () => {
  assert.equal(nextCode('3.0.0'), 3000001);
  assert.equal(nextCode('3.0.0', 3000001), 3000002);
  assert.equal(nextCode('3.0.1', 3000002), 3000003, 'a small step of the version goes on with the count');
  assert.equal(nextCode('3.1.0', 3000003), 3010001);
  assert.equal(nextCode('3.0.0', 2009999), 3000001, 'over any build of the version before');
  assert.equal(nextCode('3.0.0', 3010005), 3010006, 'and never down, also if the version went back');
});

test('a version that the builds could not carry is refused', () => {
  for (const version of ['3', '3.0.0.0', '3.0.0-beta', '', undefined]) assert.throws(() => nextCode(version), /must look like/);
});

test('a build changes only that number in app.json: the version stays as it was written', t => {
  const folder = mkdtempSync(join(tmpdir(), 'ondarco-'));
  t.after(() => rmSync(folder, { recursive: true }));
  const file = join(folder, 'app.json');
  const original = readFileSync(new URL('../app.json', import.meta.url), 'utf8');
  writeFileSync(file, original);
  const before = JSON.parse(original);
  assert.equal(numberBuild(file), before.expo.version);
  const first = JSON.parse(readFileSync(file, 'utf8')).expo.android.versionCode;
  assert.equal(numberBuild(file), before.expo.version);
  const after = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(after.expo.android.versionCode, first + 1);
  delete before.expo.android.versionCode; delete after.expo.android.versionCode;
  assert.deepEqual(after, before);
});
