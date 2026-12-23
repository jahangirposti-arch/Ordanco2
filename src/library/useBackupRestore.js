import { useCallback } from 'react';
import { showAlert } from '../components/AppAlert.js';
import { success } from '../components/haptics.js';
import { finishRestore, pickLibraryBackup } from './libraryBackup.js';

const counted = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/** "Restaurar una copia": choose the file, confirm, and put it in place. `onMessage` says how it went. */
export function useBackupRestore({ library, setLibrary, onMessage, onRestored }) {
  return useCallback(async () => {
    onMessage('');
    let backup;
    try {
      backup = await pickLibraryBackup(library);
    } catch (error) {
      onMessage(error?.message?.startsWith('Este archivo') ? error.message : 'No se pudo leer la copia.');
      return;
    }
    if (!backup) return;
    const { saved, lists } = backup.library;
    const restore = async () => {
      try {
        const { restored, missed } = await finishRestore(library, backup, setLibrary);
        success();
        onMessage(missed ? `Biblioteca restaurada, pero no se pudieron recuperar ${counted(missed, 'imagen', 'imágenes')}.` : 'Biblioteca restaurada.');
        onRestored?.(restored);
      } catch {
        onMessage('No se pudo restaurar la copia.');
      }
    };
    showAlert('¿Restaurar esta copia?',
      `Tu biblioteca actual se sustituye por la de la copia: ${counted(saved.length, 'favorito', 'favoritos')} y ${counted(lists.length, 'playlist', 'playlists')}, con su historial y ajustes. Tu música importada se queda como está.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Restaurar', style: 'destructive', onPress: () => { restore(); } },
      ]);
  }, [library, setLibrary, onMessage, onRestored]);
}
