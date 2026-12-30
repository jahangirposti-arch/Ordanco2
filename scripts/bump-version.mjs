// Numbers each build for the phone: raises Android's versionCode in app.json, and the last number of the version when it has three.
//
//   node scripts/bump-version.mjs            # 2.0 stays 2.0; 2.0.4 → 2.0.5
//   node scripts/bump-version.mjs --by 12    # CI: what is committed plus the run number, as nothing is committed back
//
// The version itself is changed by hand in app.json. With two numbers, its builds are told apart by their build number alone. The app shows this version in Ajustes, as app.json goes in its bundle.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** @param {string} version @param {number} [by] @param {number} [code] the versionCode of the build before */
export function nextVersion(version, by = 1, code = 0) {
  const parts = /^(\d+)\.(\d+)(?:\.(\d+))?$/.exec(version)?.slice(1);
  if (!parts) throw new Error(`The version in app.json must look like 2.0 or 2.0.1, not "${version}"`);
  if (!Number.isInteger(by) || by < 1) throw new Error('--by needs a whole number from 1');
  const [major, minor] = parts.map(Number);
  const first = major * 1_000_000 + minor * 10_000;
  // With two numbers the count goes on from the build before, or from the first of this version.
  const patch = parts[2] === undefined ? Math.max(0, code - first) + by : Number(parts[2]) + by;
  // Android only installs an update whose versionCode is higher: 1.0.5 → 1000005, 2.0 → 2000001, 2000002...
  if (minor > 99 || patch > 9999) throw new Error('Raise the major or minor number in app.json: this one is used up');
  return { version: parts[2] === undefined ? version : `${major}.${minor}.${patch}`, versionCode: first + patch };
}

export function bumpVersion(file, by = 1) {
  const text = readFileSync(file, 'utf8');
  const config = JSON.parse(text);
  const { version, versionCode } = nextVersion(config.expo.version, by, config.expo.android?.versionCode);
  config.expo.version = version;
  config.expo.android = { ...config.expo.android, versionCode };
  const next = JSON.stringify(config, null, 2) + '\n';
  writeFileSync(file, text.includes('\r\n') ? next.replaceAll('\n', '\r\n') : next);
  return version;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const at = process.argv.indexOf('--by');
  console.log(bumpVersion(fileURLToPath(new URL('../app.json', import.meta.url)), at < 0 ? 1 : Number(process.argv[at + 1])));
}
