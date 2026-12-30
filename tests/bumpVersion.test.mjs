import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { bumpVersion, nextVersion } from '../scripts/bump-version.mjs';

test('each build gets a higher version and a higher Android versionCode', () => {
  assert.deepEqual(nextVersion('1.0.0'), { version: '1.0.1', versionCode: 1000001 });
  assert.deepEqual(nextVersion('1.0.9'), { version: '1.0.10', versionCode: 1000010 });
  assert.equal(nextVersion('1.0.3', 12).version, '1.0.15', 'CI adds its run number to the committed version');
  assert.ok(nextVersion('1.1.0').versionCode > nextVersion('1.0.9998').versionCode);
  assert.throws(() => nextVersion('1'), /must look like/);
  assert.throws(() => nextVersion('2.0.0.0'), /must look like/);
  assert.throws(() => nextVersion('1.0.0', NaN), /--by/);
});

test('a version of two numbers stays as it is, and its builds are counted for Android', () => {
  assert.deepEqual(nextVersion('2.0'), { version: '2.0', versionCode: 2000001 });
  assert.deepEqual(nextVersion('2.0', 1, 2000001), { version: '2.0', versionCode: 2000002 });
  assert.deepEqual(nextVersion('2.0', 57), { version: '2.0', versionCode: 2000057 });
  // The first one goes over any build of the version before, and the next version over all of these.
  assert.equal(nextVersion('2.0', 1, 1000043).versionCode, 2000001);
  assert.ok(nextVersion('2.1').versionCode > nextVersion('2.0', 1, 2009998).versionCode);
  assert.throws(() => nextVersion('2.0', 1, 2009999), /used up/);
});

test('only what numbers the build changes in app.json', t => {
  const folder = mkdtempSync(join(tmpdir(), 'ondarco-'));
  t.after(() => rmSync(folder, { recursive: true }));
  const file = join(folder, 'app.json');
  const original = readFileSync(new URL('../app.json', import.meta.url), 'utf8');
  writeFileSync(file, original);
  const before = JSON.parse(original);
  bumpVersion(file);
  const first = JSON.parse(readFileSync(file, 'utf8')).expo.android.versionCode;
  const version = bumpVersion(file);
  const after = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(after.expo.android.versionCode, first + 1);
  assert.equal(after.expo.version, version);
  delete before.expo.version; delete after.expo.version;
  delete before.expo.android.versionCode; delete after.expo.android.versionCode;
  assert.deepEqual(after, before);
});
