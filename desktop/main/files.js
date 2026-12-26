import { createReadStream } from 'node:fs';
import * as fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { basename, dirname, extname, isAbsolute, join } from 'node:path';
import { Readable } from 'node:stream';
import { fileParts, filePath, typeOf } from './paths.js';
import { parseRange, rangeOf } from './ranges.js';

const pickedPrefix = 'picked:';
const music = /\.(?:mp3|m4a|aac|wav|flac)$/i;
// Of a folder, what is inside down to here and up to so many songs.
const deepest = 8;
const mostSongs = 5000;
const missing = error => error?.code === 'ENOENT' || error?.code === 'ENOTDIR';

/** A file of the disk as an answer for the window, with the part of it that a player asks for. */
export async function fileResponse(path, request, headers = {}) {
  let stat;
  try { stat = await fs.stat(path); } catch { return new Response(null, { status: 404 }); }
  if (!stat.isFile()) return new Response(null, { status: 404 });
  const asked = parseRange(request.headers.get('range'));
  const part = rangeOf(asked, stat.size);
  const common = { 'Content-Type': typeOf(path), 'Accept-Ranges': 'bytes', ...headers };
  if (!part) return asked ? new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${stat.size}` } }) : new Response('', { headers: common });
  const body = Readable.toWeb(createReadStream(path, part));
  return new Response(/** @type {any} */ (body), { status: asked ? 206 : 200, headers: { ...common, 'Content-Length': String(part.end - part.start + 1),
    ...(asked ? { 'Content-Range': `bytes ${part.start}-${part.end}/${stat.size}` } : {}) } });
}

/**
 * The files of the listener (the music they import, the covers, the copies of the library), in a folder of the app. The window
 * names them by their address and never by a path; of the rest of the disk it can only read what the listener chooses in
 * the dialogs of Windows, by the name `remember` gives it.
 */
export function createFiles(root) {
  const chosen = new Map();
  const at = uri => filePath(root, uri);
  const readable = uri => {
    if (typeof uri === 'string' && uri.startsWith(pickedPrefix)) {
      const path = chosen.get(uri);
      if (!path) throw new Error('Ese archivo ya no está elegido.');
      return path;
    }
    return at(uri);
  };
  const forWriting = async uri => {
    const path = at(uri);
    await fs.mkdir(dirname(path), { recursive: true });
    return path;
  };
  /** A file the listener has chosen, as the window hears of it. */
  async function remember(path) {
    const { size, mtimeMs } = await fs.stat(path);
    const uri = pickedPrefix + randomUUID() + extname(path).toLowerCase();
    chosen.set(uri, path);
    return { uri, name: basename(path), size, mimeType: typeOf(path), lastModified: Math.round(mtimeMs) };
  }
  async function musicIn(folder, depth = 0, found = /** @type {string[]} */ ([])) {
    const entries = await fs.readdir(folder, { withFileTypes: true }).catch(() => []);
    entries.sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
    for (const entry of entries) {
      if (found.length >= mostSongs) break;
      const path = join(folder, entry.name);
      if (entry.isFile() && music.test(entry.name)) found.push(path);
      else if (entry.isDirectory() && depth < deepest) await musicIn(path, depth + 1, found);
    }
    return found;
  }
  return {
    remember,
    /** What was let go on the window, or a folder that was chosen: the file, or all the music there is in the folder. */
    async take(path) {
      if (typeof path !== 'string' || !isAbsolute(path)) return [];
      const stat = await fs.stat(path).catch(() => null);
      if (!stat) return [];
      return Promise.all((stat.isDirectory() ? await musicIn(path) : [path]).map(remember));
    },
    pathOf: at,
    calls: {
      async info(uri) {
        try {
          const stat = await fs.stat(readable(uri));
          return { exists: true, uri, isDirectory: stat.isDirectory(), size: stat.size, modificationTime: stat.mtimeMs / 1000 };
        } catch (error) {
          if (missing(error)) return { exists: false, uri, isDirectory: false };
          throw error;
        }
      },
      list: uri => fs.readdir(at(uri)),
      async makeDirectory(uri) { await fs.mkdir(at(uri), { recursive: true }); },
      read: (uri, encoding) => fs.readFile(readable(uri), encoding === 'base64' ? 'base64' : 'utf8'),
      async write(uri, data, encoding) { await fs.writeFile(await forWriting(uri), data, encoding === 'base64' ? 'base64' : 'utf8'); },
      async writeBytes(uri, bytes) { await fs.writeFile(await forWriting(uri), bytes); },
      async readBytes(uri, offset, length) {
        const handle = await fs.open(readable(uri), 'r');
        try {
          const { bytesRead, buffer } = await handle.read(Buffer.alloc(Math.min(length, 64 * 1024 * 1024)), 0, undefined, offset);
          return new Uint8Array(buffer.subarray(0, bytesRead));
        } finally {
          await handle.close();
        }
      },
      async copy(from, to) { await fs.copyFile(readable(from), await forWriting(to)); },
      async remove(uri, idempotent) {
        // The two places themselves stay.
        if ((fileParts(uri)?.length ?? 0) < 2) throw new Error('Esa carpeta no se puede borrar.');
        await fs.rm(at(uri), { recursive: true, force: Boolean(idempotent) });
      },
    },
    respond(request) {
      let path;
      try { path = at(request.url); } catch { return new Response(null, { status: 404 }); }
      return fileResponse(path, request, { 'Cache-Control': 'no-cache' });
    },
  };
}
