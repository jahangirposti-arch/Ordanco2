// Gives each build a version of its own: raises the last number of the version in app.json and Android's versionCode.
//
//   node scripts/bump-version.mjs            # 1.0.4 → 1.0.5
//   node scripts/bump-version.mjs --by 12    # CI: the committed version plus the run number, as nothing is committed back
//
// Major and minor are changed by hand in app.json. The app shows this version in Ajustes, as app.json goes in its bundle.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

export function nextVersion(version, by = 1) {
  const parts = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)?.slice(1).map(Number);
  if (!parts) throw new Error(`The version in app.json must look like 1.0.0, not "${version}"`);
  if (!Number.isInteger(by) || by < 1) throw new Error('--by needs a whole number from 1');
  const [major, minor, patch] = [parts[0], parts[1], parts[2] + by];
  // Android only installs an update whose versionCode is higher: 1.0.5 → 1000005, 1.1.0 → 1010000.
  if (minor > 99 || patch > 9999) throw new Error('Raise the major or minor number in app.json: this one is used up');
  return { version: `${major}.${minor}.${patch}`, versionCode: major * 1_000_000 + minor * 10_000 + patch };
}

export function bumpVersion(file, by = 1) {
  const text = readFileSync(file, 'utf8');
  const config = JSON.parse(text);
  const { version, versionCode } = nextVersion(config.expo.version, by);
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
