import { useEffect, useState } from 'react';
import { windows } from '../app/windows.js';
import { createDeviceShelf, createSource } from './deviceShelf.js';
import { createHost } from './host.js';
import { hasNews } from './syncer.js';

const nobody = { on: false, failed: false, name: '', devices: [], port: 0, key: null, hosts: [] };

function createComputer() {
  const shelf = createDeviceShelf();
  const host = createHost(shelf);
  const status = createSource(nobody);
  const line = windows?.sync;
  let last = null;
  return {
    get: status.get, subscribe: status.subscribe,
    hold(library, setLibrary, onGone) {
      shelf.hold(library, setLibrary, onGone);
      if (library === last) return;
      line?.changed(last && !hasNews(last, library) ? 'heard' : 'lists').catch(() => {});
      last = library;
    },
    /** What the phone asks for, through the process of Windows (desktop/main/sync.js). */
    listen() {
      if (!line) return undefined;
      const answer = async (id, what, payload) => {
        let result;
        try {
          result = await host[what](payload);
        } catch (error) {
          line.answer(id, error.code ?? 'failed').catch(() => {});
          return;
        }
        line.answer(id, null, result).catch(() => {});
      };
      const stops = [line.onAsk(answer), line.onStatus(status.set)];
      line.status().then(status.set).catch(() => {});
      return () => { for (const stop of stops) stop(); };
    },
    /** The code is on the screen: from now on a phone can come. */
    open() {
      line?.open().then(status.set).catch(() => {});
      return () => { line?.close().catch(() => {}); };
    },
    forget: async () => { if (line) status.set(await line.forget()); },
    /** Only one of the phones. */
    remove: async id => { if (line) status.set(await line.remove(id)); },
    startOver: () => { line?.startOver().catch(() => {}); },
  };
}

/** The library of the computer, for the phone that has read its code: it waits here, and the phone comes (useSync.js). */
export function useSync({ library, setLibrary, ready, onGone }) {
  const [sync] = useState(createComputer);
  useEffect(() => { if (ready) sync.hold(library, setLibrary, onGone); }, [library, onGone, ready, setLibrary, sync]);
  useEffect(() => (ready ? sync.listen() : undefined), [ready, sync]);
  return sync;
}
