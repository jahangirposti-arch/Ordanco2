import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, cp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brand, closeFuses } from './brand.mjs';

/** The program for Windows as a folder: Electron, with the name and the icon of the app, and the app inside. It goes to this computer (install.mjs) or into the setup (setup.mjs). */
const here = fileURLToPath(new URL('.', import.meta.url));
const engine = join(dirname(createRequire(import.meta.url).resolve('electron')), 'dist');
export const icon = join(here, 'build', 'icon.ico');

const textOf = path => readFile(path, 'utf8').catch(() => null);

export const versionOfApp = async () => JSON.parse(await readFile(join(here, '..', 'app.json'), 'utf8')).expo.version;

/** The engine is large and changes little: it is copied when it is another one, or when what the app puts in it is. Says whether it was. */
export async function putEngine(target, version) {
  const own = await textOf(join(engine, 'version'));
  const look = createHash('sha256').update(await readFile(icon)).update(await readFile(join(here, 'brand.mjs'))).digest('hex').slice(0, 12);
  const mark = `${own} ${version} ${look}`;
  const program = join(target, 'Ondarco.exe');
  if (existsSync(program) && await textOf(join(target, 'engine.txt')) === mark) return false;
  await cp(engine, target, { recursive: true, filter: source => !/[\\/](?:default_app\.asar|electron\.exe)$/.test(source) });
  const fresh = join(target, 'Ondarco.new.exe');
  const closed = closeFuses(await readFile(join(engine, 'electron.exe')));
  await writeFile(fresh, closed);
  try {
    brand(fresh, icon, version);
  } catch (error) {
    // It works the same with the name of Electron.
    console.warn('El programa se queda con el nombre de Electron: ' + error.message);
    await writeFile(fresh, closed);
  }
  await rename(fresh, program);
  await writeFile(join(target, 'engine.txt'), mark);
  return true;
}

/** The app goes in whole before it takes the place of the one before. */
export async function putApp(target) {
  const place = join(target, 'resources', 'app');
  await rm(place + '.new', { recursive: true, force: true });
  await mkdir(place + '.new', { recursive: true });
  await Promise.all(['package.json', 'preload.cjs', 'main', 'build'].map(name => cp(join(here, name), join(place + '.new', name), { recursive: true })));
  await rm(place, { recursive: true, force: true });
  await rename(place + '.new', place);
  await copyFile(join(here, 'uninstall.ps1'), join(target, 'uninstall.ps1'));
}

/** Runs something that comes with Windows, and says what it said if it did not go well. @param {string} command @param {string[]} values @param {import('node:child_process').SpawnSyncOptions} [options] */
export function runTool(command, values, options) {
  const { status, error, stdout, stderr } = spawnSync(command, values, { encoding: 'utf8', windowsHide: true, ...options });
  if (error) throw error;
  if (status !== 0) throw new Error(`${command}: ${status}\n${stdout}${stderr}`);
}
