// Gives each APK a number of its own, the versionCode of app.json: Android refuses an update whose number is lower than the installed one.
// The version that people see (3.0.0) is written there by hand, and no build changes it.
import { readFileSync, writeFileSync } from 'node:fs';

/** 3.0.0 → 3000001, 3000002... @param {string} version as app.json has it @param {number} [last] the number of the build before */
export function nextCode(version, last = 0) {
  const parts = /^(\d+)\.(\d+)(?:\.\d+)?$/.exec(version);
  if (!parts) throw new Error(`The version in app.json must look like 3.0.0, not "${version}"`);
  // Over any build of a version before, and over the last one of this.
  return Math.max(Number(parts[1]) * 1_000_000 + Number(parts[2]) * 10_000, last) + 1;
}

/** @param {string} file app.json @returns {string} the version, as it is written there */
export function numberBuild(file) {
  const text = readFileSync(file, 'utf8');
  const config = JSON.parse(text);
  const { version, android } = config.expo;
  config.expo.android = { ...android, versionCode: nextCode(version, android?.versionCode) };
  const next = JSON.stringify(config, null, 2) + '\n';
  writeFileSync(file, text.includes('\r\n') ? next.replaceAll('\n', '\r\n') : next);
  return version;
}
