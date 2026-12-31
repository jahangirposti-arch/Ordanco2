/**
 * What the code on the computer says: `ondarco://sync?k=<key>&p=<port>&h=<addresses>&n=<name>`. The key is the secret with which the
 * phone comes in, once and within a few minutes (desktop/main/sync.js); the addresses are the ones the computer has at home, so nothing of
 * it leads out of there.
 * @typedef {{ key: string, port: number, hosts: string[], name: string }} SyncLink
 */
const prefix = 'ondarco://sync?';
// Windows, and some cameras, hand it over with a slash before the question mark.
const opening = /^\s*ondarco:\/\/sync\/?\?(\S*)\s*$/;
const keyShape = /^[A-Za-z0-9_-]{43}$/;
const nameShape = /^[a-z0-9](?:[a-z0-9-]{0,62})\.local$/i;
const hostLimit = 5;

/** Whether it has the shape of a key: 32 bytes, in letters. @param {unknown} key @returns {key is string} */
export const isKey = key => typeof key === 'string' && keyShape.test(key);

/** Whether an address is one of a network at home (or of this same device), never of the internet. @param {string} host */
export function isNearby(host) {
  if (nameShape.test(host)) return true;
  const parts = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)?.slice(1).map(Number);
  if (!parts || parts.some(part => part > 255)) return false;
  const [first, second] = parts;
  return first === 10 || first === 127 || (first === 192 && second === 168) || (first === 172 && second >= 16 && second < 32)
    || (first === 169 && second === 254) || (first === 100 && second >= 64 && second < 128);
}

/** @param {SyncLink} link */
export function syncLink({ key, port, hosts, name }) {
  return `${prefix}k=${key}&p=${port}&h=${hosts.join(',')}&n=${encodeURIComponent(name.slice(0, 40))}`;
}

/** The computer a code or a link speaks of, or null when it is not one of these. @param {unknown} text @returns {SyncLink | null} */
export function parseSyncLink(text) {
  const found = typeof text === 'string' && text.length < 2000 ? opening.exec(text) : null;
  if (!found) return null;
  const fields = new Map(found[1].split('&').map(part => /** @type {[string, string]} */ ([part.split('=', 1)[0], part.slice(part.indexOf('=') + 1)])));
  const key = fields.get('k') ?? '';
  const port = Number(fields.get('p'));
  const hosts = (fields.get('h') ?? '').split(',').filter(isNearby).slice(0, hostLimit);
  if (!isKey(key) || !Number.isInteger(port) || port < 1024 || port > 65535 || !hosts.length) return null;
  let name = '';
  try {
    name = decodeURIComponent(fields.get('n') ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  } catch {
    // A name that cannot be read does not keep the two apart.
  }
  return { key, port, hosts, name: name || 'PC' };
}
