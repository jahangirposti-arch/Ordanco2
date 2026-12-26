import { exchange } from './exchange.js';

// A change in a playlist goes at once, when no other follows it; what is being heard, now and then.
const soon = 2500;
const calm = 180_000;
// How long the computer holds a question until it has news, and what is waited after one that did not get there.
const held = 25;
const pauses = [4000, 10_000, 30_000, 60_000];
// iPhone asks for the local network the first time, and Windows for its firewall: the first attempts do not get anywhere.
const pairing = 60_000;
const again = 1500;

const lists = ['saved', 'lists', 'folders', 'hidden', 'savedAlbums', 'followedArtists', 'imports', 'profile'];
/** Whether the listener has changed something, beyond what they have heard. */
export function hasNews(before, now) {
  return lists.some(name => before[name] !== now[name]) || before.preferences.pinned !== now.preferences.pinned;
}

/**
 * Keeps this phone in step with its computer while the app is in front: it listens for what changes on either side, and puts
 * the two together (exchange.js). Everything it needs of the device comes from outside.
 *
 * `status` is `{ state, name, at, step, trouble }`: `off` without a computer, `pairing`, `working`, `idle`, `away` when it is not found
 * and `lost` when it has another key.
 */
export function createSyncer({ store, connect, shelf, files, newToken, tell, now = Date.now, times = { soon, calm, held, pauses, pairing, again } }) {
  /** @type {any} */
  let paired = null;
  let kept = null;
  let common = [];
  let client = null;
  let active = false;
  /** @type {AbortController | null} */
  let running = null;
  // What the two had when they were last put together, to know by it whether there is anything new.
  let seen = null;
  let asked = false;
  // Whether the computer has just been spoken to. If not, it is greeted first, which soon tells whether it is there.
  let met = false;
  let wake = () => {};
  let timer = null;
  let skip = new Set();
  let last = null;
  let status = { state: 'off', name: '', at: 0, step: null, trouble: '' };
  const set = changes => {
    status = { ...status, ...changes };
    tell(status);
  };

  const sleep = (time, signal) => new Promise(resolve => {
    const finish = () => {
      clearTimeout(timeout);
      signal.removeEventListener('abort', finish);
      if (wake === finish) wake = () => {};
      resolve(undefined);
    };
    const timeout = setTimeout(finish, time);
    signal.addEventListener('abort', finish);
    wake = finish;
  });
  const nudge = () => {
    asked = true;
    wake();
  };
  const later = time => {
    clearTimeout(timer);
    timer = setTimeout(() => { timer = null; nudge(); }, time);
  };

  async function once(signal) {
    asked = false;
    clearTimeout(timer);
    timer = null;
    set({ state: 'working', step: null, trouble: '' });
    if (!met) await client.greet(signal);
    met = true;
    const { version, heard } = await exchange({
      client, shelf, files, kept, held: common, newToken, skip, signal, onStep: step => { if (!signal.aborted) set({ step }); },
      keep: async next => { kept = next; if (paired) await store.set('base', next); },
      hold: async ids => { common = ids; if (paired) await store.set('files', ids); },
    });
    if (signal.aborted) return;
    seen = { version, heard };
    paired = { ...paired, at: now(), hosts: client.where().hosts };
    await store.set('link', paired);
    set({ state: 'idle', at: paired.at, step: null, trouble: '' });
  }

  /** Until one of the two has something new. */
  async function rest(signal) {
    while (!signal.aborted && !asked) {
      const waiting = new AbortController();
      const stop = () => waiting.abort();
      signal.addEventListener('abort', stop);
      let told = false;
      const mine = new Promise(resolve => { wake = () => { told = true; resolve(null); }; });
      const theirs = client.ask('wait', { version: seen.version, heard: seen.heard, seconds: times.held }, { signal: waiting.signal, wait: (times.held + 10) * 1000 });
      theirs.catch(() => {});
      let answer = null;
      try {
        answer = await Promise.race([mine, theirs]);
      } catch (error) {
        signal.removeEventListener('abort', stop);
        throw error;
      }
      signal.removeEventListener('abort', stop);
      wake = () => {};
      if (told || !answer) { stop(); return; }
      // It is there, and there is nothing new: the two are in step as of now.
      set({ at: now() });
      if (answer.version !== seen.version || (answer.heard !== seen.heard && now() - paired.at >= times.calm)) return;
    }
  }

  async function keepUp(signal) {
    let failures = 0;
    while (!signal.aborted) {
      try {
        await once(signal);
        failures = 0;
        await rest(signal);
      } catch (error) {
        if (signal.aborted || error.code === 'stopped') return;
        met = false;
        if (error.code === 'key') {
          set({ state: 'lost', step: null, trouble: 'key' });
          return;
        }
        set({ state: 'away', step: null, trouble: error.code ?? 'failed' });
        await sleep(times.pauses[Math.min(failures++, times.pauses.length - 1)], signal);
      }
    }
  }

  function run() {
    if (running || !paired || !client || !active) return;
    const controller = new AbortController();
    running = controller;
    keepUp(controller.signal).finally(() => { if (running === controller) running = null; });
  }
  function halt() {
    running?.abort();
    running = null;
    met = false;
    clearTimeout(timer);
    timer = null;
    wake();
  }
  async function drop() {
    halt();
    paired = null;
    kept = null;
    common = [];
    client = null;
    seen = null;
    skip = new Set();
    set({ state: 'off', name: '', at: 0, step: null, trouble: '' });
    await store.clear();
  }

  /** At once, also when it was not going to: with the data of the phone the computer can be in its own network. */
  async function syncNow() {
    if (!paired || !client) return;
    if (running) { nudge(); return; }
    const controller = new AbortController();
    running = controller;
    try {
      await once(controller.signal);
    } catch (error) {
      met = false;
      if (!controller.signal.aborted) set({ state: error.code === 'key' ? 'lost' : 'away', step: null, trouble: error.code ?? 'failed' });
    }
    if (running === controller) running = null;
    if (active) run();
  }

  return {
    syncNow,
    /** What was agreed with a computer before, when the app opens. */
    async load() {
      const link = await store.get('link');
      if (!link || paired) return;
      kept = await store.get('base');
      common = await store.get('files') ?? [];
      const found = await connect(link);
      if (paired) return;
      paired = link;
      client = found;
      set({ state: 'idle', name: link.name, at: link.at ?? 0 });
      run();
    },
    /** Whether the app is in front, in a network where the computer may be. */
    setActive(on) {
      active = on;
      if (on) run();
      else halt();
    },
    /** The library has changed on the screen. */
    noticed(library) {
      const before = last;
      last = library;
      if (!before || before === library || !running || !paired || shelf.made(library)) return;
      if (hasNews(before, library)) later(times.soon);
      else if (!timer) later(Math.max(0, paired.at + times.calm - now()));
    },
    /** Joins the computer of a code. It says whether it could. */
    async pair(link) {
      await drop();
      const controller = new AbortController();
      running = controller;
      const { signal } = controller;
      set({ state: 'pairing', name: link.name, trouble: '' });
      const until = now() + times.pairing;
      try {
        // Always the same for this phone, so that a computer it goes back to does not have it twice.
        const device = await store.get('device') ?? newToken();
        await store.set('device', device);
        const found = await connect({ ...link, id: device });
        for (;;) {
          try {
            await found.greet(signal);
            break;
          } catch (error) {
            if (signal.aborted) return false;
            if (error.code === 'key' || now() > until) throw error;
          }
          await sleep(times.again, signal);
          if (signal.aborted) return false;
        }
        paired = { ...link, id: device, at: 0 };
        client = found;
        await store.set('link', paired);
      } catch (error) {
        if (!signal.aborted) {
          running = null;
          set({ state: 'off', name: '', trouble: error.code === 'key' ? 'old' : 'unseen' });
        }
        return false;
      }
      running = null;
      set({ state: 'working' });
      if (active) run();
      else await syncNow();
      return true;
    },
    /** The two go their own way; each keeps what it has. */
    async forget() {
      const old = client;
      const wasPaired = paired;
      const leaving = drop();
      if (old && wasPaired) old.ask('bye', {}, { wait: 4000 }).catch(() => {});
      await leaving;
    },
    /** The library is another one (a backup put back): nothing is to be taken away for what is not in it. */
    startOver() {
      kept = null;
      common = [];
      if (paired) store.set('base', null).catch(() => {});
      if (paired) store.set('files', []).catch(() => {});
      if (running) later(times.soon);
    },
    status: () => status,
  };
}
