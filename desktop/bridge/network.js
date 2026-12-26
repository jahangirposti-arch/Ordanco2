import { useEffect, useState } from 'react';
import { windows } from './windows.js';

/** expo-network, on Windows. Its own for web pages asks a server for the address; the computer knows it. */
export const NetworkStateType = Object.freeze({ NONE: 'NONE', UNKNOWN: 'UNKNOWN', CELLULAR: 'CELLULAR', WIFI: 'WIFI', ETHERNET: 'ETHERNET', OTHER: 'OTHER' });

const current = () => {
  const online = navigator.onLine !== false;
  return { type: online ? NetworkStateType.WIFI : NetworkStateType.NONE, isConnected: online, isInternetReachable: online };
};

export const getNetworkStateAsync = async () => current();
export const getIpAddressAsync = () => windows.address();

export function addNetworkStateListener(listener) {
  const tell = () => listener(current());
  for (const event of ['online', 'offline']) window.addEventListener(event, tell);
  return { remove() { for (const event of ['online', 'offline']) window.removeEventListener(event, tell); } };
}

export function useNetworkState() {
  const [state, setState] = useState(current);
  useEffect(() => {
    const subscription = addNetworkStateListener(setState);
    return () => subscription.remove();
  }, []);
  return state;
}
