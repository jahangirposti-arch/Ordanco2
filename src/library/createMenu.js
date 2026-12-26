import { showMenu } from '../components/GlassMenu.js';

/**
 * What can be made or brought into the library, in a menu by the button that asked for it. `onFiles` adds audio files, and
 * `imports` leaves in it the way to bring a playlist from elsewhere, where that has no button of its own.
 * @param {{ nav: any, onFiles: () => void, filesDisabled?: boolean, imports?: boolean }} asked
 */
export function showCreateMenu({ nav, onFiles, filesDisabled = false, imports = false }) {
  showMenu('Crear o añadir', [
    { icon: 'add-circle-outline', label: 'Nueva playlist', onPress: () => nav.showDialog('create') },
    { icon: 'folder-outline', label: 'Nueva carpeta', onPress: () => nav.showDialog('folder-create', { onCreated: folder => nav.openFolder(folder.id) }) },
    imports && { icon: 'download-outline', label: 'Importar playlist', onPress: () => nav.showDialog('import') },
    { icon: 'musical-notes-outline', label: 'Añadir archivos de audio', disabled: filesDisabled, onPress: onFiles },
  ]);
}
