import { existsSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';
import { icon, putApp, putEngine, runTool, versionOfApp } from './program.mjs';

/**
 * Makes desktop/dist/Ondarco-Setup-<version>.exe: one file that installs Ondarco on any Windows of 64 bits, or brings the one that
 * is there up to date. It is made with what Windows already has: the compiler of .NET Framework, which every Windows since 10 can
 * run, and tar, which also makes .zip files. What it does and how it looks is in setup/.
 */
const here = fileURLToPath(new URL('.', import.meta.url));
const windows = process.env.SystemRoot ?? 'C:\\Windows';
const framework = join(windows, 'Microsoft.NET', 'Framework64', 'v4.0.30319');
// The name inside the file, which the pages of WPF look for their typefaces by. What the file is called does not matter to it.
const name = 'OndarcoSetup';

/** What Windows shows of the file, and the version of .NET it asks for. */
const about = version => `using System.Reflection;
[assembly: AssemblyTitle("Instalador de Ondarco")]
[assembly: AssemblyProduct("Ondarco")]
[assembly: AssemblyCompany("Ondarco")]
[assembly: AssemblyVersion("${version}.0")]
[assembly: AssemblyInformationalVersion("${version}")]
[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]
`;

/** The typefaces of the app, as WPF keeps them inside a program. */
const keepFaces = `
$ErrorActionPreference = 'Stop'
$writer = New-Object System.Resources.ResourceWriter $env:ONDARCO_OUT
foreach ($face in 'InstrumentSerif-Regular.ttf', 'IBMPlexMono-Medium.ttf') {
  $bytes = [IO.File]::ReadAllBytes((Join-Path $env:ONDARCO_FACES $face))
  $writer.AddResource("fonts/$face".ToLowerInvariant(), [IO.Stream](New-Object IO.MemoryStream (, $bytes)))
}
$writer.Close()
`;

if (process.platform !== 'win32') throw new Error('Esto prepara el instalador de Ondarco para Windows, en Windows.');
if (!existsSync(join(framework, 'csc.exe'))) throw new Error('Falta .NET Framework 4, que viene con Windows.');
const version = await versionOfApp();
if (!process.argv.includes('--as-built')) await build();
const made = join(here, 'dist', `Ondarco-Setup-${version}.exe`);
const work = await mkdtemp(join(tmpdir(), 'ondarco-setup-'));
try {
  const folder = join(work, 'Ondarco');
  await mkdir(folder);
  await putEngine(folder, version);
  await putApp(folder);
  const packed = join(work, 'ondarco.zip');
  runTool(join(windows, 'System32', 'tar.exe'), ['--format=zip', '-c', '-f', packed, '-C', folder, ...await readdir(folder)]);
  const faces = join(work, 'faces.resources');
  runTool('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', keepFaces], { env: { ...process.env, ONDARCO_OUT: faces, ONDARCO_FACES: join(here, '..', 'assets', 'fonts') } });
  await writeFile(join(work, 'about.cs'), about(version));
  const program = join(work, name + '.exe');
  runTool(join(framework, 'csc.exe'), ['/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/warnaserror+', '/codepage:65001', '/out:' + program,
    '/win32icon:' + icon, '/win32manifest:' + join(here, 'setup', 'app.manifest'),
    `/resource:${packed},ondarco.zip`, `/resource:${join(here, 'setup', 'Window.xaml')},Window.xaml`, `/resource:${faces},${name}.g.resources`,
    '/lib:' + join(framework, 'WPF'), ...['PresentationFramework', 'PresentationCore', 'WindowsBase', 'System.Xaml', 'System.IO.Compression'].map(library => `/reference:${library}.dll`),
    join(work, 'about.cs'), join(here, 'setup', 'Installation.cs'), join(here, 'setup', 'Setup.cs')]);
  await mkdir(join(here, 'dist'), { recursive: true });
  await copyFile(program, made);
} finally {
  await rm(work, { recursive: true, force: true });
}
console.log(`${made} (${Math.round((await stat(made)).size / 1e6)} MB)`);
