import { requireOptionalNativeModule } from 'expo';

let sequence = 0;

export function createLibraryId() {
  const nativeCrypto = requireOptionalNativeModule('ExpoCrypto');
  if (typeof nativeCrypto?.randomUUID === 'function') return nativeCrypto.randomUUID();

  // These identifiers name playlists and files stored on the device.
  return ['local', Date.now().toString(36), (sequence++).toString(36), Math.random().toString(36).slice(2)].join('-');
}
