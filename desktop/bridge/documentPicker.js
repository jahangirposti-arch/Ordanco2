import { windows } from './windows.js';

const kindOf = type => {
  const types = [type ?? '*/*'].flat();
  if (types.some(name => name.startsWith('audio/'))) return 'audio';
  if (types.some(name => name.startsWith('image/'))) return 'image';
  return types.some(name => name.startsWith('text/')) ? 'text' : 'backup';
};

/** expo-document-picker, on Windows: its own dialog to open files. Only what is chosen there can be read afterwards. */
export async function getDocumentAsync({ type, multiple = false } = {}) {
  const assets = await windows.pick(kindOf(type), multiple);
  return assets.length ? { canceled: false, assets } : { canceled: true, assets: null };
}
