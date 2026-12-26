import { packFrame, readFrame } from './frame.js';
import { trouble } from './host.js';

const greetWait = 5000;
const atOnce = 1000;
const usualWait = 50_000;

/** Several letters nobody can guess before they are said. @param {(size: number) => Uint8Array} randomBytes */
const nonce = randomBytes => Array.from(randomBytes(12), byte => byte.toString(16).padStart(2, '0')).join('');

/**
 * The phone's side of the talk with the computer. It asks at all the addresses of the code at once, and goes on with the first
 * that answers with the key they share: any other machine there cannot.
 * @param {{ link: import('./link.js').SyncLink, device: { id: string, name: string }, seal: { close: Function, open: Function },
 *   randomBytes: (size: number) => Uint8Array, request?: typeof fetch }} options
 */
export function createClient({ link, device, seal, randomBytes, request = fetch }) {
  let session = '';
  let place = '';
  let hosts = link.hosts;
  let count = 0;

  async function post(host, head, body, wait, signal) {
    const id = nonce(randomBytes);
    const controller = new AbortController();
    const stop = () => controller.abort();
    const timeout = setTimeout(stop, wait);
    signal?.addEventListener('abort', stop);
    const release = () => {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', stop);
    };
    let response;
    let bytes;
    try {
      const message = await seal.close(packFrame({ ...head, id }, body), 'ask');
      response = await request(`http://${host}:${link.port}/sync`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: message, signal: controller.signal });
      bytes = new Uint8Array(await response.arrayBuffer());
    } catch {
      release();
      throw trouble(signal?.aborted ? 'stopped' : 'away');
    }
    release();
    if (!response.ok) throw trouble(response.status === 403 || response.status === 404 ? 'key' : 'away');
    let answer;
    try {
      answer = readFrame(await seal.open(bytes, 'answer:' + id));
    } catch {
      throw trouble('key');
    }
    if (answer.head.error) throw trouble(answer.head.error);
    return answer;
  }

  /** Finds the computer. What the others answered counts only when none of them is it. */
  function greet(signal) {
    const there = [...new Set([place, ...hosts].filter(Boolean))];
    const hello = host => post(host, { op: 'hello', device: device.id, name: device.name }, undefined, greetWait, signal);
    /** A connection of before may still seem open when the computer has started again: it fails at once, and the next one is new. */
    async function knock(host) {
      const from = Date.now();
      try {
        return await hello(host);
      } catch (error) {
        if (error.code !== 'away' || Date.now() - from > atOnce) throw error;
      }
      return hello(host);
    }
    return new Promise((resolve, reject) => {
      let left = there.length;
      let found = false;
      let reason = 'away';
      for (const host of there) {
        knock(host).then(({ head }) => {
          if (found) return;
          found = true;
          session = head.session;
          count = 0;
          place = host;
          if (Array.isArray(head.hosts) && head.hosts.length) hosts = head.hosts;
          resolve(head);
        }, error => {
          left--;
          if (error.code !== 'away') reason = error.code;
          if (!left && !found) reject(trouble(reason));
        });
      }
    });
  }

  /** What `op` answers, and the bytes that come with it. A computer that has started again is greeted again. */
  async function say(op, head = {}, { body, wait = usualWait, signal } = {}) {
    if (!session) await greet(signal);
    const ask = () => post(place, { ...head, op, session, n: ++count }, body, wait, signal);
    try {
      return await ask();
    } catch (error) {
      if (error.code === 'away') session = '';
      if (error.code !== 'session') throw error;
    }
    await greet(signal);
    return ask();
  }

  return {
    greet, say,
    ask: async (op, head, options) => (await say(op, head, options)).head,
    /** Where it was found, to look there first the next time. */
    where: () => ({ hosts: [...new Set([place, ...hosts].filter(Boolean))].slice(0, 5) }),
  };
}
