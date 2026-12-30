import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import electron from 'electron';

/** Prepares what the window opens, in desktop/build: the app, packed for a page, and its two icons. */
const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '..');

/** The logo for Windows, out of the one of the phones. */
const icon = (from, to) => run(/** @type {any} */ (electron), [join(here, 'icon.mjs'), join(root, 'assets', 'branding', from), join(here, 'build', to)], { cwd: here });

const run = (command, values, options) => new Promise((resolve, reject) => {
  const child = spawn(command, values, { stdio: 'inherit', ...options });
  child.on('error', reject);
  child.on('exit', code => (code === 0 ? resolve(undefined) : reject(new Error(values.join(' ') + ': ' + code))));
});

export async function build() {
  await Promise.all([
    run(process.execPath, [join(root, 'node_modules', 'expo', 'bin', 'cli'), 'export', '--platform', 'web', '--output-dir', join(here, 'build', 'web')],
      { cwd: root, env: { ...process.env, CI: '1' } }),
    icon('icon.png', 'icon.ico'),
    icon('icon-day.png', 'icon-day.ico'),
  ]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await build();
