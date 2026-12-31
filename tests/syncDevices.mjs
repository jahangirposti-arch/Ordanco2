import { Buffer } from 'node:buffer';
import { randomBytes, randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSeal, createSync, packMessage, readMessage } from '../desktop/main/sync.js';
import { initialLibrary, normalizeLibrary } from '../src/library/listeningLibrary.js';
import { createClient } from '../src/sync/client.js';
import { exchange } from '../src/sync/exchange.js';
import { createHost } from '../src/sync/host.js';
import { createShelf } from '../src/sync/shelf.js';

/** A phone and a computer in memory, which speak through the real server, on this same computer, with their files in a folder of the system. */
export const folder = () => fs.mkdtemp(join(tmpdir(), 'ondarco-sync-'));

export const idOf = id => 'youtube:' + id.padEnd(11, '_');
export const song = (id, title = 'Canción ' + id) => ({ id: idOf(id), title, artist: 'Artista ' + id, provider: 'youtube', providerId: 'youtube',
  artworkUrl: 'https://lh3.googleusercontent.com/' + id });

export function libraryWith({ saved = [], lists = [], history = [], ...more } = {}) {
  const titles = [...new Set([...saved, ...lists.flatMap(list => list.ids)])];
  const library = normalizeLibrary({ ...initialLibrary, saved: saved.map(idOf), lists: lists.map(list => ({ title: list.id, ...list, ids: list.ids.map(idOf) })), onlineTracks: titles.map(id => song(id)),
    history: history.map(([id, plays, at]) => ({ track: song(id), lastPlayedAt: at, lastActivityAt: at, position: 5, seconds: plays * 100, plays, completed: plays, skipped: 0, lastEventType: 'complete', lastEventId: `${id}:${at}` })) }, true);
  return { ...library, ...more };
}

export const patient = async (ready, time = 4000) => {
  const until = Date.now() + time;
  while (!await ready()) {
    if (Date.now() > until) throw new Error('No llegó a pasar: ' + ready);
    await new Promise(resolve => setTimeout(resolve, 5));
  }
};

/** Where a device keeps its music and its covers. */
function filesIn(root) {
  const at = (kind, name) => join(root, 'documents', kind === 'cover' ? 'covers' : 'music', name);
  return {
    at,
    put: async (kind, name, bytes) => { await fs.mkdir(join(at(kind, name), '..'), { recursive: true }); await fs.writeFile(at(kind, name), bytes); },
    get: (kind, name) => fs.readFile(at(kind, name)).catch(() => null),
  };
}

/** What Windows does with a secret, as far as a test can see it: what goes to the disk is not what it says. */
export const vaultOf = (user = 'ada') => ({
  close: async text => Buffer.from(user + '|' + text).toString('base64'),
  async open(closed) {
    const [owner, ...text] = Buffer.from(closed, 'base64').toString().split('|');
    if (owner !== user) throw new Error('It is of another user.');
    return text.join('|');
  },
});

export async function createComputer(library, { port = 0, sync: agreed = {}, times } = {}) {
  const root = await folder();
  const files = filesIn(root);
  let state = library;
  let kept = { sync: { port, devices: {}, ...agreed } };
  let vault = vaultOf();
  const shelf = createShelf({ save: async () => {}, deleteFile: entry => fs.rm(files.at('music', entry.filename), { force: true }), deletePicture: name => fs.rm(files.at('cover', name), { force: true }) });
  const host = createHost(shelf);
  const told = [];
  const make = () => {
    const sync = createSync({ root, times, address: '127.0.0.1', name: 'PC DE PRUEBA', vault: { close: text => vault.close(text), open: closed => vault.open(closed) }, preferences: { get: name => kept[name], set: changes => { kept = structuredClone({ ...kept, ...changes }); } }, send(channel, ...values) {
      if (channel === 'sync:status') { told.push(values[0]); return; }
      const [id, what, payload] = structuredClone(values);
      Promise.resolve().then(() => host[what](payload)).then(result => sync.calls.answer(id, null, structuredClone(result)), error => sync.calls.answer(id, error.code ?? 'failed'));
    } });
    return sync;
  };
  const computer = {
    root, files, host, told, sync: make(),
    library: () => state,
    kept: () => kept.sync,
    use: next => { vault = next; },
    set(update, what = 'lists') {
      const next = typeof update === 'function' ? update(state) : update;
      if (next === state) return;
      state = next;
      shelf.hold(state, computer.set);
      computer.sync.calls.changed(what);
    },
    link: () => { const { key, port: own, hosts, name } = computer.sync.calls.status(); return { key, port: own, hosts, name }; },
    async restart() {
      await computer.sync.stop();
      computer.sync = make();
      await computer.sync.start();
      computer.sync.calls.changed('lists');
    },
    async close() {
      await computer.sync.stop();
      await fs.rm(root, { recursive: true, force: true });
    },
  };
  shelf.hold(state, computer.set);
  await computer.sync.calls.open();
  computer.sync.calls.changed('lists');
  return computer;
}

export async function createPhone(library) {
  const root = await folder();
  const files = filesIn(root);
  let state = library;
  const gone = [];
  const heard = new Set();
  const shelf = createShelf({ save: async () => {}, deleteFile: entry => fs.rm(files.at('music', entry.filename), { force: true }), deletePicture: name => fs.rm(files.at('cover', name), { force: true }) });
  const sizeOf = path => fs.stat(path).then(stat => stat.size, () => null);
  const phone = {
    root, files, gone, shelf, id: randomUUID(), key: null, kept: null, held: [], listen: listener => heard.add(listener), written: [],
    library: () => state,
    set(update) {
      const next = typeof update === 'function' ? update(state) : update;
      if (next === state) return;
      state = next;
      shelf.hold(state, phone.set, ids => gone.push(...ids));
      for (const listener of heard) listener(state);
    },
    device: {
      has: async (kind, name) => Boolean(await sizeOf(files.at(kind, name))),
      room: async () => {},
      async reader(kind, name) {
        const size = await sizeOf(files.at(kind, name));
        if (!size) return null;
        const handle = await fs.open(files.at(kind, name), 'r');
        return { size, close: () => handle.close(), async read(at, length) {
          const { buffer, bytesRead } = await handle.read(Buffer.alloc(length), 0, length, at);
          return new Uint8Array(buffer.subarray(0, bytesRead));
        } };
      },
      async writer(kind, name) {
        const path = files.at(kind, name);
        await fs.mkdir(join(path, '..'), { recursive: true });
        const at = await sizeOf(path + '.part') ?? 0;
        const handle = await fs.open(path + '.part', at ? 'r+' : 'w+');
        return { at, write: (bytes, place) => { phone.written.push([name, place]); return handle.write(bytes, 0, bytes.length, place); }, close: () => handle.close(),
          async drop() { await handle.close(); await fs.rm(path + '.part'); }, async finish() { await handle.close(); await fs.rename(path + '.part', path); } };
      },
    },
    /** With the code of the computer or, when it is not showing any, with the key this phone has. */
    connect: (link, request, takeKey = async key => { phone.key = key; }) => createClient({ link, device: { id: link.id ?? phone.id, name: 'iPhone' }, seal: createSeal(link.key ?? phone.key),
      randomBytes: size => new Uint8Array(randomBytes(size)), request, renew: async key => { await takeKey(key); return createSeal(key); } }),
    /** One that was made before the computer could change its key. */
    connectAsBefore: (link, id = phone.id) => createClient({ link, device: { id, name: 'iPhone' }, seal: createSeal(link.key), randomBytes: size => new Uint8Array(randomBytes(size)),
      request: (url, options) => {
        const seal = createSeal(link.key);
        const { head, body } = readMessage(seal.open(Buffer.from(options.body), 'ask'));
        delete head.v;
        return fetch(url, { ...options, body: seal.close(packMessage(head, body), 'ask') });
      } }),
    /** Puts itself in step with the computer, once. */
    meet: (client, more = {}) => exchange({ client, shelf, files: phone.device, kept: phone.kept, held: phone.held, newToken: randomUUID,
      keep: async kept => { phone.kept = JSON.parse(JSON.stringify(kept)); }, hold: async ids => { phone.held = [...ids]; }, ...more }),
    close: () => fs.rm(root, { recursive: true, force: true }),
  };
  shelf.hold(state, phone.set, ids => gone.push(...ids));
  return phone;
}
