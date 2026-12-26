import { useEffect } from 'react';

/** expo-keep-awake, on Windows: the screen stays on while something that asks for it is shown, and the window is in sight. */
export function useKeepAwake() {
  useEffect(() => {
    let wanted = true;
    let lock = null;
    const hold = () => {
      if (!wanted || document.visibilityState !== 'visible') return;
      navigator.wakeLock?.request('screen').then(sentinel => {
        if (wanted) lock = sentinel;
        else sentinel.release().catch(() => {});
      }).catch(() => {});
    };
    hold();
    // Windows takes it back when the window is hidden.
    document.addEventListener('visibilitychange', hold);
    return () => {
      wanted = false;
      document.removeEventListener('visibilitychange', hold);
      lock?.release().catch(() => {});
    };
  }, []);
}
