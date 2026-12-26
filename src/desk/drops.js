import { useEffect, useEffectEvent, useState } from 'react';

/**
 * What comes into the window from another program: files, folders, links and texts. `take` receives them, with the place they are
 * let go on (`data-drop`). Gives what is over the window now, for the sheet that says what letting go will do. While what is open
 * has a use of its own for them, they are not `wanted` here.
 * @typedef {{ kind: 'audio' | 'image' | 'text' | 'link' | 'files', to: string | null }} Incoming
 * @param {(what: { files: File[], text: string, to: string | null }) => void} take
 * @param {boolean} wanted
 */
export function useDrops(take, wanted) {
  const [incoming, setIncoming] = useState(/** @type {Incoming | null} */ (null));
  const receive = useEffectEvent(take);
  useEffect(() => {
    if (!wanted) return undefined;
    let leaving = 0;
    const kindOf = data => {
      const items = [...(data?.items ?? [])];
      const files = items.filter(item => item.kind === 'file').map(item => item.type);
      const alone = type => files.length === 1 && type.test(files[0]);
      // To Windows an M3U is audio, and a CSV belongs to Excel.
      if (files.length) return alone(/^text\/|mpegurl|ms-excel$/) ? 'text' : files.every(type => type.startsWith('audio/')) ? 'audio' : alone(/^image\//) ? 'image' : 'files';
      return items.some(item => item.type === 'text/uri-list' || item.type === 'text/plain') ? 'link' : null;
    };
    const placeAt = event => /** @type {HTMLElement | null} */ (document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-drop]') ?? null)?.dataset.drop ?? null;
    const over = event => {
      const kind = kindOf(event.dataTransfer);
      if (!kind) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      clearTimeout(leaving);
      const to = placeAt(event);
      setIncoming(now => (now?.kind === kind && now.to === to ? now : { kind, to }));
    };
    // Going from one piece of the page to another also says it leaves.
    const leave = () => {
      clearTimeout(leaving);
      leaving = window.setTimeout(() => setIncoming(null), 120);
    };
    const drop = event => {
      clearTimeout(leaving);
      setIncoming(null);
      const { files, items } = event.dataTransfer;
      if (![...items].length) return;
      event.preventDefault();
      receive({ files: [...files], text: (event.dataTransfer.getData('text/uri-list') || event.dataTransfer.getData('text/plain')).trim(), to: placeAt(event) });
    };
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      clearTimeout(leaving);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
      setIncoming(null);
    };
  }, [wanted]);
  return incoming;
}
