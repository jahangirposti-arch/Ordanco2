import { origin, windows } from './windows.js';

/** expo-file-system/legacy, on Windows: the folders of the app, which the page also reads as addresses (covers, music). */
const { files } = windows;
export const documentDirectory = origin + '/files/documents/';
export const cacheDirectory = origin + '/files/cache/';

export const getInfoAsync = uri => files.info(uri);
export const readDirectoryAsync = uri => files.list(uri);
export const makeDirectoryAsync = uri => files.makeDirectory(uri);
export const copyAsync = ({ from, to }) => files.copy(from, to);
export const deleteAsync = (uri, { idempotent = false } = {}) => files.remove(uri, idempotent);
export const EncodingType = Object.freeze({ UTF8: 'utf8', Base64: 'base64' });
export async function readAsStringAsync(uri, { encoding = 'utf8', position = 0, length } = {}) {
  if (!length) return files.read(uri, encoding);
  const bytes = await files.readBytes(uri, position, length);
  return encoding === 'base64' ? btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join('')) : new TextDecoder().decode(bytes);
}
export const writeAsStringAsync = (uri, text, { encoding = 'utf8' } = {}) => files.write(uri, text, encoding);
