// "npm run android:apk" (Windows): a signed release APK with a version of its own, in artifacts/android/Ondarco-<version>.apk.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { bumpVersion } from './bump-version.mjs';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const signer = 'credentials\\build-apk.ps1';
// Checked first, so a build that cannot start does not use up a version.
if (process.platform !== 'win32' || !existsSync(signer)) {
  console.error(`This needs Windows and ${signer}, which signs the APK and is kept out of the repository.`);
  process.exit(1);
}

function run(command) {
  const { status } = spawnSync(command, { stdio: 'inherit', shell: true });
  if (status !== 0) process.exit(status ?? 1);
}

const version = bumpVersion('app.json');
console.log(`Ondarco ${version}`);
run('npx expo prebuild --platform android --clean');
run(`powershell -ExecutionPolicy Bypass -File ${signer}`);
mkdirSync('artifacts/android', { recursive: true });
const apk = `artifacts/android/Ondarco-${version}.apk`;
copyFileSync('android/app/build/outputs/apk/release/app-release.apk', apk);
console.log(`APK: ${apk}`);
