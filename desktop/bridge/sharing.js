import { showAlert } from '../../src/components/AppAlert.js';
import { windows } from './windows.js';

export const isAvailableAsync = async () => true;

/** expo-sharing, on Windows: an image is copied, to be pasted in a conversation, or saved. Resolves when one of them is done. */
export function shareAsync(address, { dialogTitle = 'Ondarco' } = {}) {
  const uri = address.replace(/^file:\/\/(?=app:)/, '');
  const extension = /\.([a-z0-9]+)$/i.exec(uri)?.[1] ?? 'png';
  const name = Array.from(dialogTitle, letter => (letter.charCodeAt(0) < 32 || '\\/:*?"<>|'.includes(letter) ? ' ' : letter)).join('').replace(/\s+/g, ' ').trim().slice(0, 80);
  return new Promise((resolve, reject) => {
    const after = task => () => { task().then(resolve, reject); };
    showAlert('La imagen está lista', 'Cópiala para pegarla en una conversación, o guárdala en el ordenador.', [
      { text: 'Cancelar', style: 'cancel', onPress: () => resolve(undefined) },
      { text: 'Guardar…', onPress: after(() => windows.saveAs(uri, `${name || 'Ondarco'}.${extension}`)) },
      { text: 'Copiar imagen', onPress: after(() => windows.copyImage(uri)) },
    ]);
  });
}
