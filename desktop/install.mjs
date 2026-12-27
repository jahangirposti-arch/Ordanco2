import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, open } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from './build.mjs';
import { putApp, putEngine, versionOfApp } from './program.mjs';

/**
 * Installs Ondarco for whoever is at this computer, without asking for the administrator, in %LOCALAPPDATA%\Programs\Ondarco, or
 * brings the one that is there up to date; and opens it. The library is in %APPDATA%\Ondarco, and this does not touch it. The
 * first time, the app puts its shortcuts and asks Windows to open it with the session (main/settle.js). The setup, for a computer
 * without this code, does the same (setup.mjs, setup/Installation.cs).
 */
const target = join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Ondarco');
const program = join(target, 'Ondarco.exe');
const uninstall = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Ondarco';
const patience = 15000;

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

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
const version = await versionOfApp();
if (!process.argv.includes('--as-built')) await build();
const first = !existsSync(program);
await closeOpenOne();
await mkdir(target, { recursive: true });
// Windows keeps the pictures it has seen of a program, and would go on with the one from before.
if (await putEngine(target, version)) spawnSync('ie4uinit.exe', ['-show'], { windowsHide: true });
await putApp(target);
register(version);
const hidden = process.argv.includes('--hidden') ? ['--hidden'] : [];
spawn(program, [...(first ? ['--fresh'] : []), ...hidden], { cwd: target, detached: true, stdio: 'ignore' }).unref();
console.log((first ? 'Ondarco está instalada en ' : 'Ondarco está al día en ') + target);
