import { useSyncExternalStore } from 'react';
import { onlineManager } from '@tanstack/react-query';

const subscribe = listener => onlineManager.subscribe(listener);
const read = () => onlineManager.isOnline();

/** Whether the phone has a connection, kept up to date (catalogSession.js tells the query client). */
export function useOnline() {
  return useSyncExternalStore(subscribe, read);
}
