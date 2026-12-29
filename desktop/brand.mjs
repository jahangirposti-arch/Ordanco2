import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * The program is Electron's, and says so in the volume of Windows, in its list of what is running and in its icon. These put the
 * name and the icon of the app in it, as Windows keeps them inside a program: with its own functions, through PowerShell.
 */

const pad = buffer => Buffer.concat([buffer, Buffer.alloc((4 - buffer.length % 4) % 4)]);
const wide = text => Buffer.from(text + '\0', 'utf16le');

/** One block of what Windows tells of a program: its length, a name, a value and the blocks inside. */
function block(name, { text = undefined, data = Buffer.alloc(0), inside = [] } = {}) {
  const value = text === undefined ? data : wide(text);
  const head = Buffer.alloc(6);
  // Text is measured in letters, and anything else in bytes.
  head.writeUInt16LE(text === undefined ? value.length : value.length / 2, 2);
  head.writeUInt16LE(text === undefined && value.length ? 0 : 1, 4);
  const parts = [pad(Buffer.concat([head, wide(name)])), value];
  for (const child of inside) parts.splice(0, parts.length, pad(Buffer.concat(parts)), child);
  const whole = Buffer.concat(parts);
  whole.writeUInt16LE(whole.length, 0);
  return whole;
}

/** What Windows shows of a program: its name, its version and what it is. @param {Record<string, string>} texts */
export function versionBlock(version, texts) {
  const [major = 0, minor = 0, patch = 0] = version.split('.').map(Number);
  const numbers = Buffer.alloc(52);
  [0xFEEF04BD, 0x10000, (major << 16) | minor, patch << 16, (major << 16) | minor, patch << 16, 0x3F, 0, 0x40004, 1].forEach((value, at) => numbers.writeUInt32LE(value, at * 4));
  // Spanish, in Unicode.
  const language = Buffer.from([0x0A, 0x0C, 0xB0, 0x04]);
  return block('VS_VERSION_INFO', { data: numbers, inside: [
    block('StringFileInfo', { inside: [block('0C0A04B0', { inside: Object.entries(texts).map(([name, text]) => block(name, { text })) })] }),
    block('VarFileInfo', { inside: [block('Translation', { data: language })] }),
  ] });
}

// What Electron looks for in its own program to know what it may do, and the place of each thing after it: '0' is no and '1' is yes.
const fuseMark = Buffer.from('dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX');
// To be used as Node to run anything with the name of the app, to take options from the environment, and to be opened to a debugger.
const closedFuses = [0, 2, 3];

/** Takes away from a copy of Electron what is only for making programs. @param {Buffer} program it is changed in place */
export function closeFuses(program) {
  const at = program.indexOf(fuseMark);
  if (at < 0 || program.indexOf(fuseMark, at + 1) >= 0) throw new Error('No se encontraron los permisos de Electron.');
  const [version, count] = [program[at + fuseMark.length], program[at + fuseMark.length + 1]];
  if (version !== 1 || count <= Math.max(...closedFuses)) throw new Error('Los permisos de Electron son otros.');
  // One that is neither yes nor no was taken away from Electron.
  for (const fuse of closedFuses) if (program[at + fuseMark.length + 2 + fuse] === 0x31) program[at + fuseMark.length + 2 + fuse] = 0x30;
  return program;
}

// The pictures of the app get numbers of their own, and those that were in the program go.
const firstPicture = 500;

/** The pictures of an .ico file, and the table that says which one is for each size. */
export function iconParts(ico) {
  const count = ico.readUInt16LE(4);
  const table = Buffer.alloc(6 + count * 14);
  ico.copy(table, 0, 0, 6);
  const pictures = Array.from({ length: count }, (_, index) => {
    const at = 6 + index * 16;
    ico.copy(table, 6 + index * 14, at, at + 12);
    table.writeUInt16LE(firstPicture + index, 6 + index * 14 + 12);
    const start = ico.readUInt32LE(at + 12);
    return ico.subarray(start, start + ico.readUInt32LE(at + 8));
  });
  return { table, pictures };
}

const script = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Collections.Generic;
using System.ComponentModel;
using System.Runtime.InteropServices;
public static class Program {
  delegate bool Names(IntPtr module, IntPtr type, IntPtr name, IntPtr extra);
  delegate bool Languages(IntPtr module, IntPtr type, IntPtr name, ushort language, IntPtr extra);
  [DllImport("kernel32", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr LoadLibraryEx(string file, IntPtr none, uint flags);
  [DllImport("kernel32")] static extern bool FreeLibrary(IntPtr module);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern bool EnumResourceNames(IntPtr module, IntPtr type, Names each, IntPtr extra);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern bool EnumResourceLanguages(IntPtr module, IntPtr type, IntPtr name, Languages each, IntPtr extra);
  [DllImport("kernel32", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr BeginUpdateResource(string file, bool clean);
  [DllImport("kernel32", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool UpdateResource(IntPtr update, IntPtr type, IntPtr name, ushort language, byte[] data, uint size);
  [DllImport("kernel32", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool EndUpdateResource(IntPtr update, bool discard);
  static void Check(bool done) { if (!done) throw new Win32Exception(Marshal.GetLastWin32Error()); }
  // The pictures of the program that are not the app's, each in the language it is in.
  static List<KeyValuePair<IntPtr, ushort>> Others(string file, int first) {
    var others = new List<KeyValuePair<IntPtr, ushort>>();
    IntPtr module = LoadLibraryEx(file, IntPtr.Zero, 2);
    Check(module != IntPtr.Zero);
    EnumResourceNames(module, (IntPtr)3, (m, t, n, e) => {
      if (((long)n >> 16) == 0 && (long)n < first) EnumResourceLanguages(m, t, n, (m2, t2, n2, l, e2) => { others.Add(new KeyValuePair<IntPtr, ushort>(n, l)); return true; }, IntPtr.Zero);
      return true;
    }, IntPtr.Zero);
    FreeLibrary(module);
    return others;
  }
  // The first of a kind, which is the one Windows shows, and in what language it is.
  static void First(string file, int type, out IntPtr name, out ushort language) {
    IntPtr found = (IntPtr)1; ushort spoken = 1033;
    IntPtr module = LoadLibraryEx(file, IntPtr.Zero, 2);
    Check(module != IntPtr.Zero);
    EnumResourceNames(module, (IntPtr)type, (m, t, n, e) => {
      EnumResourceLanguages(m, t, n, (m2, t2, n2, l, e2) => { spoken = l; return false; }, IntPtr.Zero);
      found = ((long)n >> 16) == 0 ? n : Marshal.StringToHGlobalUni(Marshal.PtrToStringUni(n));
      return false;
    }, IntPtr.Zero);
    FreeLibrary(module);
    name = found; language = spoken;
  }
  public static void Write(string file, string folder, int first) {
    IntPtr icon, version; ushort iconLanguage, versionLanguage;
    First(file, 14, out icon, out iconLanguage);
    First(file, 16, out version, out versionLanguage);
    var others = Others(file, first);
    IntPtr update = BeginUpdateResource(file, false);
    Check(update != IntPtr.Zero);
    for (int at = 0; File.Exists(Path.Combine(folder, "picture-" + at)); at++) {
      byte[] picture = File.ReadAllBytes(Path.Combine(folder, "picture-" + at));
      Check(UpdateResource(update, (IntPtr)3, (IntPtr)(first + at), iconLanguage, picture, (uint)picture.Length));
    }
    foreach (var other in others) Check(UpdateResource(update, (IntPtr)3, other.Key, other.Value, null, 0));
    byte[] table = File.ReadAllBytes(Path.Combine(folder, "table"));
    Check(UpdateResource(update, (IntPtr)14, icon, iconLanguage, table, (uint)table.Length));
    byte[] told = File.ReadAllBytes(Path.Combine(folder, "version"));
    Check(UpdateResource(update, (IntPtr)16, version, versionLanguage, told, (uint)told.Length));
    Check(EndUpdateResource(update, false));
  }
}
'@
[Program]::Write($env:ONDARCO_PROGRAM, $env:ONDARCO_PARTS, ${firstPicture})
`;

/** Puts them in `program`, which nobody can be running. @param {string} program @param {string} icon @param {string} version */
export function brand(program, icon, version) {
  const parts = mkdtempSync(join(tmpdir(), 'ondarco-'));
  try {
    const { table, pictures } = iconParts(readFileSync(icon));
    pictures.forEach((picture, index) => writeFileSync(join(parts, 'picture-' + index), picture));
    writeFileSync(join(parts, 'table'), table);
    writeFileSync(join(parts, 'version'), versionBlock(version, { CompanyName: 'Ondarco', FileDescription: 'Ondarco', FileVersion: version, InternalName: 'Ondarco',
      OriginalFilename: 'Ondarco.exe', ProductName: 'Ondarco', ProductVersion: version }));
    const { status, stderr } = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '-'], { input: script + '\n', encoding: 'utf8',
      env: { ...process.env, ONDARCO_PROGRAM: program, ONDARCO_PARTS: parts }, windowsHide: true });
    if (status !== 0 || stderr.trim()) throw new Error(stderr.trim() || 'PowerShell: ' + status);
  } finally {
    rmSync(parts, { recursive: true, force: true });
  }
}
