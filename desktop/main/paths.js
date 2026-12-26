import { join } from 'node:path';

/** Where the app lives inside its window: a scheme of its own, that no web page can reach. */
export const scheme = 'app';
export const origin = scheme + '://ondarco';
const filesPrefix = origin + '/files/';
const places = new Set(['documents', 'cache']);
// What Windows does not take in a name, and what would leave the folder.
const wrong = /[\\/:*?"<>|]|[. ]$/;

const hasControl = text => Array.from(text).some(letter => letter.charCodeAt(0) < 32);

/** The parts of the address of a file of the listener, from its place on; null when it is not one. */
export function fileParts(uri) {
  if (typeof uri !== 'string' || !uri.startsWith(filesPrefix)) return null;
  let parts;
  try {
    parts = uri.slice(filesPrefix.length).split(/[?#]/, 1)[0].split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
  return places.has(parts[0]) && !parts.some(part => wrong.test(part) || hasControl(part)) ? parts : null;
}

/** The file on the disk behind an address, inside `root`. */
export function filePath(root, uri) {
  const parts = fileParts(uri);
  if (!parts) throw new Error('Esa dirección no es de un archivo de Ondarco.');
  return join(root, ...parts);
}

/** A file of the app itself by the path of its address: null when it would leave its folder. */
export function assetPath(root, pathname) {
  let parts;
  try {
    parts = pathname.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
  return parts.some(part => wrong.test(part) || hasControl(part)) ? null : join(root, ...(parts.length ? parts : ['index.html']));
}

const types = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8',
  map: 'application/json', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', heic: 'image/heic', ico: 'image/x-icon', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac',
  wav: 'audio/wav', flac: 'audio/flac', wasm: 'application/wasm',
};
export const typeOf = path => types[/\.([a-z0-9]+)$/i.exec(path)?.[1].toLowerCase()] ?? 'application/octet-stream';
