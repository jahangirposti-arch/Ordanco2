import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import * as fs from 'node:fs/promises';
import { createServer } from 'node:http';
import { hostname, networkInterfaces } from 'node:os';
import { join } from 'node:path';

/**
 * The same library on the phone: this side waits, and the phone comes. The code on the screen gives the phone where this computer
 * is and a key. With that key every message is closed with AES-256-GCM, in both directions, so that whoever else is in the same
 * network can neither read them nor write one, and the phone knows by the answer that this is its computer.
 *
 * What is of the library is answered by the page, which is the one that has it; the files go straight to and from the disk.
 */
const usualPort = 47613;
const messageLimit = 48 * 1024 * 1024;
const partSize = 1024 * 1024;
const fileLimit = 4 * 1024 ** 3;
const answerWait = 45_000;
const heldLimit = 30;
const sessionLimit = 24;
const portWait = 20_000;
const kinds = {
  music: { folder: 'music', name: /^[A-Za-z0-9_-]{1,80}\.(?:mp3|m4a|aac|wav|flac)$/i },
  cover: { folder: 'covers', name: /^[A-Za-z0-9_-]{1,80}\.(?:jpg|jpeg|png|webp|heic)$/i },
};
const nothing = new Uint8Array(0);

/** Closes and opens the messages with the key. `label` says what each is, so that one cannot be passed off as another. */
export function createSeal(key) {
  const secret = Buffer.from(key, 'base64url');
  return {
    close(bytes, label) {
      const nonce = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', secret, nonce).setAAD(Buffer.from(label));
      return Buffer.concat([nonce, cipher.update(bytes), cipher.final(), cipher.getAuthTag()]);
    },
    open(bytes, label) {
      if (bytes.length < 28) throw new Error('Un mensaje cortado.');
      const decipher = createDecipheriv('aes-256-gcm', secret, bytes.subarray(0, 12)).setAAD(Buffer.from(label)).setAuthTag(bytes.subarray(-16));
      return Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]);
    },
  };
}

// The same shape as src/sync/frame.js, which is not part of this program.
export function packMessage(head, body = nothing) {
  const text = Buffer.from(JSON.stringify(head));
  const size = Buffer.alloc(4);
  size.writeUInt32BE(text.length);
  return Buffer.concat([size, text, body]);
}

export function readMessage(bytes) {
  const end = 4 + bytes.readUInt32BE(0);
  if (end > bytes.length) throw new Error('Un mensaje cortado.');
  return { head: JSON.parse(bytes.toString('utf8', 4, end)), body: bytes.subarray(end) };
}

const isPrivate = address => /^(?:10\.|127\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(address.replace(/^::ffff:/, ''));
// The networks that a program makes inside the computer, where no phone is.
const inside = /vethernet|virtual|vmware|vbox|hyper-v|wsl|docker|loopback|tailscale|zerotier|vpn|tap|tun/i;

/** Where the phone can find this computer, the likeliest first, and its name in the network, which stays when the addresses change. */
export function addressesOf(interfaces, name) {
  const found = Object.entries(interfaces).flatMap(([title, entries]) => (entries ?? [])
    .filter(entry => entry.family === 'IPv4' && !entry.internal && isPrivate(entry.address) && !entry.address.startsWith('169.254.'))
    .map(entry => ({ address: entry.address, rank: (inside.test(title) ? 2 : 0) + (entry.address.startsWith('192.168.') || entry.address.startsWith('10.') ? 0 : 1) })));
  const plain = name.toLowerCase().replace(/[^a-z0-9-]/g, '');
  return [...found.sort((one, other) => one.rank - other.rank).slice(0, 4).map(entry => entry.address), ...(plain ? [plain + '.local'] : [])];
}

/** What goes wrong in a way the phone has to know of. */
const trouble = code => Object.assign(new Error(code), { code });

/**
 * @param {{ preferences: { get: (name: string) => any, set: (changes: object) => void }, root: string, send: (channel: string, ...values: any[]) => void,
 *   address?: string, name?: string, addresses?: () => string[] }} options `root` is where the files of the listener are, and `send` speaks to the page
 */
export function createSync({ preferences, root, send, address = '0.0.0.0', name = hostname(), addresses = () => addressesOf(networkInterfaces(), hostname()) }) {
  /** @type {import('node:http').Server | null} */
  let server = null;
  let starting = Promise.resolve();
  let shown = false;
  let failed = false;
  let ended = false;
  let retry;
  /** Whether the page has its library and answers. */
  let present = false;
  let version = 0;
  let heard = 0;
  let asked = 0;
  const waiting = new Set();
  const questions = new Map();
  const sessions = new Map();
  // When each phone was last here. On the disk it is kept only with what it brings.
  const met = new Map();

  const kept = () => preferences.get('sync') ?? { key: null, port: usualPort, devices: {} };
  const keep = changes => preferences.set({ sync: { ...kept(), ...changes } });
  const devices = () => Object.entries(kept().devices).map(([id, device]) => ({ id, name: device.name, at: Math.max(device.at, met.get(id) ?? 0) }));
  const setDevice = (id, changes) => keep({ devices: { ...kept().devices, [id]: { ...kept().devices[id], ...changes } } });
  const status = () => ({
    on: Boolean(server?.listening), failed, name, devices: devices(), port: kept().port, key: kept().key, hosts: address === '127.0.0.1' ? ['127.0.0.1'] : addresses(),
  });
  const tell = () => send('sync:status', status());

  /** Asks the page, which has the library. */
  function ask(what, payload) {
    if (!present) return Promise.reject(trouble('busy'));
    const id = ++asked;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { questions.delete(id); reject(trouble('busy')); }, answerWait);
      questions.set(id, { resolve, reject, timeout });
      send('sync:ask', id, what, payload);
    });
  }

  const pathOf = (kind, file) => {
    const place = Object.hasOwn(kinds, kind) ? kinds[kind] : null;
    if (!place || typeof file !== 'string' || !place.name.test(file)) throw trouble('refused');
    return join(root, 'documents', place.folder, file);
  };
  const sizeOf = path => fs.stat(path).then(stat => stat.size, () => null);

  const does = {
    library: ({ device }) => ask('library', { device }).then(answer => ({ ...answer, token: kept().devices[device]?.token ?? null, version, heard })),
    details: ({ ids }) => ask('details', { ids }),
    async save({ device, token, shared, details, gone }) {
      await ask('save', { device, shared, details, gone });
      setDevice(device, { token: String(token).slice(0, 64), at: Date.now() });
      tell();
      return { version, heard };
    },
    adopt: ({ entry }) => ask('adopt', { entry }),
    /** Answers when there is something new here, or when it has waited enough. */
    wait({ device, version: known, heard: listened, seconds }) {
      met.set(device, Date.now());
      if (shown) tell();
      if (known !== version) return { version, heard };
      return new Promise(resolve => {
        const answer = () => {
          clearTimeout(timeout);
          waiting.delete(answer);
          resolve({ version, heard });
        };
        const timeout = setTimeout(answer, Math.max(0, Math.min(heldLimit, Number(seconds) || 0)) * (listened === heard ? 1000 : 500));
        waiting.add(answer);
      });
    },
    /** Whether a file is here already, or how much of it. */
    async have({ kind, name: file, size }) {
      const path = pathOf(kind, file);
      if (await sizeOf(path) === size) return { have: true };
      const part = await sizeOf(path + '.part') ?? 0;
      return { have: false, at: part < size ? part : 0 };
    },
    async push({ kind, name: file, at, size }, body) {
      const path = pathOf(kind, file);
      if (!(size > 0 && size <= fileLimit) || !(at >= 0) || at + body.length > size) throw trouble('refused');
      const part = path + '.part';
      if (!at) {
        await fs.mkdir(join(path, '..'), { recursive: true });
        await fs.writeFile(part, body);
      } else {
        if (await sizeOf(part) !== at) throw trouble('offset');
        await fs.appendFile(part, body);
      }
      const done = at + body.length === size;
      if (done) await fs.rename(part, path);
      return { done };
    },
    async pull({ kind, name: file, at }) {
      let handle;
      try {
        handle = await fs.open(pathOf(kind, file), 'r');
      } catch (error) {
        if (error.code === 'ENOENT') return { size: 0 };
        throw error;
      }
      try {
        const { size } = await handle.stat();
        const { buffer, bytesRead } = await handle.read(Buffer.alloc(partSize), 0, partSize, Math.max(0, Number(at) || 0));
        return { answer: { size }, body: buffer.subarray(0, bytesRead) };
      } finally {
        await handle.close();
      }
    },
    bye({ device }) {
      const { [device]: _gone, ...left } = kept().devices;
      keep({ devices: left });
      tell();
      // With the time to say so before it closes.
      setTimeout(settle, 300);
      return {};
    },
  };

  /** The phone says who it is; the number of its session goes in all it says after. */
  function greet({ device, name: called }) {
    if (typeof device !== 'string' || !/^[\w-]{8,64}$/.test(device)) throw trouble('refused');
    const session = randomBytes(12).toString('hex');
    sessions.set(session, { device, used: new Set(), top: 0 });
    // Those of before, which nobody uses any more.
    for (const old of sessions.keys()) if (sessions.size > sessionLimit) sessions.delete(old);
    const label = typeof called === 'string' && called.trim() ? called.trim().slice(0, 40) : 'Móvil';
    const known = kept().devices[device];
    if (known?.name !== label) {
      setDevice(device, { name: label, at: known?.at ?? 0 });
      tell();
    }
    return { session, name, hosts: status().hosts, version, heard };
  }

  /** A message is answered once: one that somebody in the network had kept, and sent again, is not. */
  function deviceOf({ session: id, n }) {
    const session = sessions.get(id);
    if (!session) throw trouble('session');
    if (!Number.isInteger(n) || session.used.has(n) || n <= session.top - 64) throw trouble('refused');
    session.used.add(n);
    session.top = Math.max(session.top, n);
    for (const old of session.used) if (old <= session.top - 64) session.used.delete(old);
    return session.device;
  }

  async function answer(bytes) {
    const seal = createSeal(kept().key);
    const { head, body } = readMessage(seal.open(bytes, 'ask'));
    let reply;
    try {
      const result = head.op === 'hello' ? greet(head)
        : Object.hasOwn(does, head.op) ? await does[head.op]({ ...head, device: deviceOf(head) }, body) : (() => { throw trouble('refused'); })();
      reply = result?.body ? packMessage(result.answer, result.body) : packMessage(result ?? {});
    } catch (error) {
      reply = packMessage({ error: error.code && /^[a-z]+$/.test(error.code) ? error.code : 'failed' });
    }
    return seal.close(reply, 'answer:' + head.id);
  }

  async function receive(request, response) {
    const close = code => { response.writeHead(code, { Connection: 'close' }); response.end(); };
    if (!isPrivate(request.socket.remoteAddress ?? '')) { request.socket.destroy(); return; }
    if (request.method !== 'POST' || request.url !== '/sync' || !kept().key) { close(404); return; }
    const parts = [];
    let size = 0;
    try {
      for await (const part of request) {
        size += part.length;
        if (size > messageLimit) { request.socket.destroy(); return; }
        parts.push(part);
      }
    } catch {
      return;
    }
    let reply;
    try {
      reply = await answer(Buffer.concat(parts));
    } catch {
      // It was not closed with the key of this computer.
      close(403);
      return;
    }
    response.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': reply.length, 'Cache-Control': 'no-store' });
    response.end(reply);
  }

  const listen = port => new Promise((resolve, reject) => {
    const next = createServer({ requestTimeout: 120_000, keepAliveTimeout: 60_000 }, (request, response) => {
      receive(request, response).catch(() => response.destroy());
    });
    next.maxConnections = 32;
    next.once('error', reject);
    next.listen(port, address, () => {
      next.off('error', reject);
      next.on('error', () => {});
      resolve(next);
    });
  });

  /** Listens while the code is on the screen or there is a phone to wait for, and only then. */
  function settle() {
    clearTimeout(retry);
    starting = starting.then(async () => {
      const wanted = !ended && (shown || devices().length > 0);
      if (!wanted && server) {
        const old = server;
        server = null;
        await new Promise(resolve => { old.close(resolve); old.closeAllConnections(); });
        tell();
      } else if (wanted && !server) {
        if (!kept().key) keep({ key: randomBytes(32).toString('base64url'), devices: {} });
        try {
          // The phones look for it in the port they were told: with one of them, another port would be no use.
          server = await listen(kept().port).catch(error => { if (devices().length) throw error; return listen(0); });
          failed = false;
          const { port } = /** @type {import('node:net').AddressInfo} */ (/** @type {import('node:http').Server} */ (server).address());
          if (port !== kept().port) keep({ port });
        } catch {
          failed = true;
          retry = setTimeout(settle, portWait);
        }
        tell();
      }
    });
    return starting;
  }

  function changed(what) {
    present = true;
    if (what === 'heard') { heard++; return; }
    version++;
    for (const answer of [...waiting]) answer();
  }

  return {
    /** With the program: goes on waiting for the phones it had. */
    start: settle,
    stop() {
      ended = true;
      for (const answer of [...waiting]) answer();
      return settle();
    },
    /** A page that opens again has not read its library yet. */
    reset() { present = false; },
    calls: {
      status,
      async open() {
        shown = true;
        await settle();
        return status();
      },
      close() {
        shown = false;
        settle();
      },
      changed,
      answer(id, error, result) {
        const question = questions.get(id);
        if (!question) return;
        questions.delete(id);
        clearTimeout(question.timeout);
        if (error) question.reject(trouble(error));
        else question.resolve(result);
      },
      /** The key is another one: the phones that had this one do not get in any more. */
      async forget() {
        sessions.clear();
        keep({ key: shown ? randomBytes(32).toString('base64url') : null, devices: {} });
        for (const answer of [...waiting]) answer();
        await settle();
        tell();
        return status();
      },
      /** The library is another one (a backup put back): what the two had in common no longer counts, and nothing is to be taken away for it. */
      startOver() {
        for (const [id] of Object.entries(kept().devices)) setDevice(id, { token: null });
        changed('lists');
      },
    },
  };
}
