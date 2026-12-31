import { addClashes } from './clash.js';
import { exchange } from './exchange.js';
import { trouble } from './host.js';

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
 * `status` is `{ state, name, at, step, trouble, clashes }`: `off` without a computer, `pairing`, `working`, `idle`, `away` when it is not
 * found and `lost` when it does not know this phone any more. `clashes` is what both had changed and the listener has not read yet (clash.js).
 *
 * `store` keeps what was agreed by name, and among it the `key`, which is a secret and has a place of its own (keyVault.js).
 *
 * `onKept` is told why a code came to nothing (`old`, `unseen` or `vault`) when the phone goes on with the computer it had.
 */
export function createSyncer({ store, connect, shelf, files, newToken, tell, onClashes = () => {}, onKept = () => {}, now = Date.now, times = { soon, calm, held, pauses, pairing, again } }) {
  /** @type {any} */
  let paired = null;
  let kept = null;
  let common = [];
  let client = null;
  let active = false;
  /** @type {AbortController | null} */
  let running = null;
  /** The computer this phone has while it tries the code of another: it is not let go until that one has answered. @type {any} */
  let former = null;
  // Until when a code is being tried, and 0 when none is.
  let trying = 0;
  // What the two had when they were last put together, to know by it whether there is anything new.
  let seen = null;
  let asked = false;
  // Whether the computer has just been spoken to. If not, it is greeted first, which soon tells whether it is there.
  let met = false;
  let wake = () => {};
  let timer = null;
  let skip = new Set();
  let last = null;
  let status = { state: 'off', name: '', at: 0, step: null, trouble: '', clashes: [] };
  const set = changes => {
    status = { ...status, ...changes };
    tell(status);
  };

  /** The computer gives this phone a key of its own, instead of the one of the code: it is kept before it is used. */
  const takeKey = key => store.set('key', key);

  /** Until they are read they are also there the next time the app opens. */
  function noteClashes(found) {
    if (!paired) return;
    paired = { ...paired, clashes: addClashes(found, paired.clashes) };
    set({ clashes: paired.clashes });
    onClashes(found);
  }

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
      client, shelf, files, kept, held: common, newToken, skip, signal, onStep: step => { if (!signal.aborted) set({ step }); }, onClashes: noteClashes,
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
    trying = 0;
    met = false;
    clearTimeout(timer);
    timer = null;
    wake();
  }
  function leave() {
    halt();
    paired = null;
    kept = null;
    common = [];
    client = null;
    seen = null;
    skip = new Set();
  }
  async function drop() {
    leave();
    former = null;
    set({ state: 'off', name: '', at: 0, step: null, trouble: '', clashes: [] });
    await store.clear();
  }

  /** After a code that came to nothing: with the computer there was, as if it had not been read. */
  async function goBack() {
    const { key, ...before } = former;
    former = null;
    if (key) await takeKey(key).catch(() => {});
    ({ paired, kept, common, client } = before);
    set({ state: 'idle', name: paired.name, at: paired.at, step: null, trouble: '', clashes: paired.clashes ?? [] });
    run();
  }

  /**
   * What the two had in common, when only the key was lost: the same computer still knows which exchange it was left with, and says it
   * (exchange.js), so what was deleted in the meantime does not come back. With another computer it does not count.
   */
  async function pastOf() {
    const base = kept ?? await store.get('base');
    if (!base?.token) return null;
    // One that has never been in step says that it was left with none, and so does any other computer.
    return { kept: { ...base, before: base.before?.token ? base.before : null }, common: common.length ? common : await store.get('files') ?? [] };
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

  /** What was agreed with a computer before, when the app opens. */
  async function load() {
    const agreed = await store.get('link');
    if (!agreed || paired) return;
    const { key: open, ...link } = agreed;
    // Ondarco used to keep the key with the rest, in sight. Until it is in its place it stays there.
    if (open) await takeKey(open).then(() => store.set('link', link)).catch(() => {});
    const key = open ?? await store.get('key').catch(() => null);
    const about = { name: link.name, at: link.at ?? 0, clashes: link.clashes ?? [] };
    if (!key) {
      // A phone restored from a backup, where the key does not go: the computer has to show it a code.
      set({ ...about, state: 'lost', trouble: 'key' });
      return;
    }
    kept = await store.get('base');
    common = await store.get('files') ?? [];
    const found = await connect({ ...link, key }, takeKey);
    if (paired || running) return;
    paired = link;
    client = found;
    set({ ...about, state: 'idle', trouble: '' });
    run();
  }

  return {
    syncNow, load,
    /** Whether the app is in front, in a network where the computer may be. */
    setActive(on) {
      active = on;
      // A code goes on being tried, and has its time again on the way back: the listener may have gone to the settings for the Wi-Fi.
      if (trying) {
        if (!on) return;
        trying = now() + times.pairing;
        wake();
      } else if (!on) halt();
      // The app may have been opened by itself with the phone still locked, when nobody can read the key.
      else if (!paired && status.state === 'lost') load().catch(() => {});
      else run();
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
      const [past, own] = await Promise.all([pastOf(), store.get('key').catch(() => null)]);
      if (paired && status.state !== 'lost') former = { paired, kept, common, client, key: own };
      leave();
      const controller = new AbortController();
      running = controller;
      const { signal } = controller;
      set({ state: 'pairing', name: link.name, at: 0, step: null, trouble: '', clashes: [] });
      trying = now() + times.pairing;
      try {
        // Always the same for this phone, so that a computer it goes back to does not have it twice.
        const device = await store.get('device') ?? newToken();
        await store.set('device', device);
        let given = false;
        const found = await connect({ ...link, id: device }, async key => {
          if (signal.aborted) throw trouble('stopped');
          await takeKey(key);
          given = true;
        });
        for (;;) {
          try {
            await found.greet(signal);
            break;
          } catch (error) {
            if (signal.aborted) return false;
            if (error.code === 'key' || now() > trying) throw error;
          }
          await sleep(times.again, signal);
          if (signal.aborted) return false;
        }
        const { key, ...place } = link;
        // An older Ondarco on the computer has no other than the one of its code.
        if (!given) {
          await takeKey(key).catch(() => {
            // Without a safe place for it, it is not left in another one: the computer does not wait for this phone either.
            found.ask('bye', {}, { wait: 4000 }).catch(() => {});
            throw trouble('vault');
          });
        }
        if (signal.aborted) return false;
        paired = { ...place, id: device, at: 0 };
        client = found;
        kept = past?.kept ?? null;
        common = past?.common ?? [];
        await store.set('base', kept);
        await store.set('files', common);
        await store.set('link', paired);
      } catch (error) {
        if (!signal.aborted) {
          running = null;
          trying = 0;
          const why = error.code === 'key' ? 'old' : error.code === 'vault' ? 'vault' : 'unseen';
          if (former) {
            await goBack();
            onKept(why);
          } else set({ state: 'off', name: '', trouble: why });
        }
        return false;
      }
      former = null;
      running = null;
      trying = 0;
      set({ state: 'working' });
      if (active) run();
      else await syncNow();
      return true;
    },
    /** The listener does not wait any longer for the computer of a code. */
    async cancel() {
      if (!trying) return;
      halt();
      if (former) await goBack();
      else set({ state: 'off', name: '', trouble: '' });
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
    /** The listener has read what both had changed. */
    readClashes() {
      set({ clashes: [] });
      if (!paired?.clashes?.length) return;
      paired = { ...paired, clashes: [] };
      store.set('link', paired).catch(() => {});
    },
    status: () => status,
  };
}
