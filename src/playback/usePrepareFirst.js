import { useEffect, useRef } from 'react';

const settle = 600;

/**
 * Have the first song of a page ready before anyone presses play: once the page has been open for a moment, its
 * link is resolved. Only that one, and only once per page, so YouTube is not asked for songs nobody plays.
 * @param {{ prepare?: (track: FolioTrack) => void }} nav @param {FolioTrack | undefined} track
 */
export function usePrepareFirst(nav, track) {
  const done = useRef(false);
  const { prepare } = nav;
  useEffect(() => {
    if (done.current || !track || !prepare) return undefined;
    const timer = setTimeout(() => {
      done.current = true;
      prepare(track);
    }, settle);
    return () => clearTimeout(timer);
  }, [prepare, track]);
}
