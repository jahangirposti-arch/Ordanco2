import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, cp, mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brand } from './brand.mjs';
import { build } from './build.mjs';

/**
 * Installs Ondarco for whoever is at this computer, without asking for the administrator, in %LOCALAPPDATA%\Programs\Ondarco, or
 * brings the one that is there up to date; and opens it. The library is in %APPDATA%\Ondarco, and this does not touch it. The
 * first time, the app puts its shortcuts and asks Windows to open it with the session (main/settle.js).
 */
const here = fileURLToPath(new URL('.', import.meta.url));
const engine = join(dirname(createRequire(import.meta.url).resolve('electron')), 'dist');
const target = join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Ondarco');
const program = join(target, 'Ondarco.exe');
const uninstall = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Ondarco';
const patience = 15000;

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const textOf = path => readFile(path, 'utf8').catch(() => null);

/** Asks the one that is open to close, with the song and the second it is at written down, and waits until it has. */
async function closeOpenOne() {
  if (!existsSync(program)) return;
  spawnSync(program, ['--quit'], { timeout: patience, windowsHide: true });
  for (const until = Date.now() + patience; ;) {
    try {
      // Windows does not let anybody write in a program that is running.
      await (await open(program, 'r+')).close();
      return;
    } catch (error) {
      if (Date.now() > until) throw new Error('Ondarco sigue abierto. Ciérralo desde su icono junto al reloj y vuelve a intentarlo.', { cause: error });
      await wait(300);
    }
  }
}

/** The engine is large and changes little: it is copied when it is another one, or when what the app puts in it is. */
async function putEngine(version) {
  const own = await textOf(join(engine, 'version'));
  const icon = join(here, 'build', 'icon.ico');
  const look = createHash('sha256').update(await readFile(icon)).update(await readFile(join(here, 'brand.mjs'))).digest('hex').slice(0, 12);
  const mark = `${own} ${version} ${look}`;
  if (existsSync(program) && await textOf(join(target, 'engine.txt')) === mark) return;
  await cp(engine, target, { recursive: true, filter: source => !/[\\/](?:default_app\.asar|electron\.exe)$/.test(source) });
  const fresh = join(target, 'Ondarco.new.exe');
  await copyFile(join(engine, 'electron.exe'), fresh);
  try {
    brand(fresh, icon, version);
  } catch (error) {
    // It works the same with the name of Electron.
    console.warn('El programa se queda con el nombre de Electron: ' + error.message);
    await copyFile(join(engine, 'electron.exe'), fresh);
  }
  await rename(fresh, program);
  await writeFile(join(target, 'engine.txt'), mark);
  // Windows keeps the pictures it has seen of a program, and would go on with the one from before.
  spawnSync('ie4uinit.exe', ['-show'], { windowsHide: true });
}

/** The app goes in whole before it takes the place of the one before. */
async function putApp() {
  const place = join(target, 'resources', 'app');
  await rm(place + '.new', { recursive: true, force: true });
  await mkdir(place + '.new', { recursive: true });
  await Promise.all(['package.json', 'preload.cjs', 'main', 'build'].map(name => cp(join(here, name), join(place + '.new', name), { recursive: true })));
  await rm(place, { recursive: true, force: true });
  await rename(place + '.new', place);
  await copyFile(join(here, 'uninstall.ps1'), join(target, 'uninstall.ps1'));
}

/** Windows lists it with the programs that are installed, and can take it off from there. */
function register(version) {
  const remove = `powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "${join(target, 'uninstall.ps1')}"`;
  const values = [['DisplayName', 'Ondarco'], ['DisplayVersion', version], ['DisplayIcon', program], ['Publisher', 'Ondarco'], ['InstallLocation', target],
    ['UninstallString', remove], ['NoModify', 1], ['NoRepair', 1], ['EstimatedSize', 380000]];
  for (const [name, value] of values) {
    const { status } = spawnSync('reg.exe', ['add', uninstall, '/v', String(name), '/t', typeof value === 'number' ? 'REG_DWORD' : 'REG_SZ', '/d', String(value), '/f'], { windowsHide: true });
    if (status !== 0) console.warn('Windows no apuntó ' + name + ' en su lista de programas.');
  }
}

if (process.platform !== 'win32' || !process.env.LOCALAPPDATA) throw new Error('Esto instala Ondarco en Windows.');
const { version } = JSON.parse(await readFile(join(here, '..', 'app.json'), 'utf8')).expo;
if (!process.argv.includes('--as-built')) await build();
const first = !existsSync(program);
await closeOpenOne();
await mkdir(target, { recursive: true });
await putEngine(version);
await putApp();
register(version);
const hidden = process.argv.includes('--hidden') ? ['--hidden'] : [];
spawn(program, [...(first ? ['--fresh'] : []), ...hidden], { cwd: target, detached: true, stdio: 'ignore' }).unref();
console.log((first ? 'Ondarco está instalada en ' : 'Ondarco está al día en ') + target);
