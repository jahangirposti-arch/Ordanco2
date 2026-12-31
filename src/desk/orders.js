import { deskTabs } from '../app/tabList.js';

/** @typedef {import('./commands.js').Command} Command */

/** @param {string} title @param {string} icon @param {string} run @param {Partial<Command>} [more] @returns {Command} */
const order = (title, icon, run, more = {}) => ({ id: `${run}:${more.values?.join() ?? ''}`, kind: 'order', title, icon, run, ...more });

const settings = [
  ['', 'settings', 'Ajustes', 'configuración opciones preferencias tema fundido seguir sesión privada', 'Ctrl + ,'],
  ['appearance', 'droplet', 'Ajustes de apariencia', 'color fondo ambiente portadas animadas'],
  ['playback', 'play-circle', 'Ajustes de reproducción', 'volumen normalizar radio salida altavoces reanudar'],
  ['quality', 'bar-chart-2', 'Ajustes de calidad y datos', 'audio máxima ligera ahorro datos'],
  ['desk', 'mouse-pointer', 'Ajustes de ratón y teclado', 'clic rueda atajos teclas'],
  ['windows', 'monitor', 'Ajustes de Windows', 'arrancar inicio segundo plano cerrar'],
  ['library', 'layers', 'Ajustes de la biblioteca', 'secciones copia'],
  ['sources', 'activity', 'Estado del catálogo', 'fuentes servicios conexión funciona vídeo'],
  ['privacy', 'shield', 'Privacidad', 'historial borrar datos ocultas'],
  ['accessibility', 'eye', 'Accesibilidad', 'contraste movimiento animaciones transparencia'],
  ['storage', 'hard-drive', 'Almacenamiento', 'espacio caché archivos copia de seguridad restaurar'],
  ['sync', 'smartphone', 'Sincronizar con el móvil', 'qr iphone teléfono código'],
  ['account', 'user', 'Cuenta y perfil', 'nombre foto'],
  ['about', 'info', 'Acerca de Ondarco', 'versión licencias'],
];
const sections = [
  ['Playlists', 'list', 'Tus playlists', 'listas'], ['Canciones', 'heart', 'Tus favoritos', 'canciones guardadas'], ['Álbumes', 'disc', 'Tus álbumes', 'discos'],
  ['Artistas', 'users', 'Tus artistas', 'seguidos'], ['Archivos', 'hard-drive', 'Tus archivos', 'mp3 ordenador locales'],
];
const themes = [['light', 'sun', 'Tema claro', 'día blanco'], ['dark', 'moon', 'Tema oscuro', 'noche negro'], ['amoled', 'moon', 'Tema negro', 'amoled'], ['silver', 'moon', 'Tema plata', 'plateado negro gris'], ['system', 'monitor', 'Tema automático', 'windows día noche', 'Tema del sistema']];
const tabKeys = { discover: 'principal portada', library: 'colección', profile: 'estadísticas escuchas resumen', search: 'géneros ánimos catálogo' };

/**
 * All that can be asked of the app, by its name and with the key that does the same. What makes no sense now is not offered.
 * @param {{ track: any, playing: boolean, saved: boolean, shuffle: boolean, repeat: string, sleeping: boolean, waiting: number, privately: boolean, folded: boolean,
 *   lyrics: boolean, editable: boolean, muted: boolean, canNext: boolean }} now
 * @returns {Command[]}
 */
export function deskOrders({ track, playing, saved, shuffle, repeat, sleeping, waiting, privately, folded, lyrics, editable, muted, canNext }) {
  const song = track && !track.live;
  return /** @type {Command[]} */ ([
    track && order(playing ? 'Pausar' : 'Reproducir', playing ? 'pause' : 'play', 'toggle', { keys: 'Espacio', words: 'play pausa parar seguir', usual: true }),
    canNext && order('Canción siguiente', 'skip-forward', 'next', { keys: 'Ctrl + →', words: 'saltar pasar next', usual: true }),
    track && order('Canción anterior', 'skip-back', 'previous', { keys: 'Ctrl + ←', words: 'volver repetir' }),
    song && editable && order(saved ? 'Quitar de favoritos lo que suena' : 'Añadir a favoritos lo que suena', 'heart', 'favorite', { keys: 'F', words: 'me gusta corazón guardar', usual: true }),
    song && editable && order('Añadir a una playlist lo que suena', 'plus-circle', 'addCurrent', { words: 'guardar lista' }),
    song && order('Radio de lo que suena', 'radio', 'radio', { words: 'parecidas similares mix' }),
    song && track.creatorId && order('Ir al artista de lo que suena', 'user', 'artist', { words: track.artist }),
    song && track.albumId && order('Ir al álbum de lo que suena', 'disc', 'album', { words: track.album }),
    order('Poner Tu onda', 'activity', 'wave', { words: 'música cualquier cosa recomendaciones', usual: true }),
    track && order('Ver en grande lo que suena', 'maximize-2', 'player', { words: 'reproductor abrir' }),
    track && order('Disco flotante', 'disc', 'disc', { keys: 'Ctrl + Mayús + D', words: 'mini reproductor pequeño encima ventana', usual: true }),
    track && order('Modo sala', 'tv', 'room', { keys: 'Ctrl + Mayús + S', words: 'coche fiesta lejos tele pantalla grande', usual: true }),
    lyrics && order('Letra', 'align-left', 'lyrics', { keys: 'L', words: 'karaoke cantar' }),
    track && order('Cola', 'list', 'queue', { keys: 'Q', words: 'a continuación siguiente' }),
    waiting > 0 && editable && order('Guardar la cola como playlist', 'save', 'saveQueue', { words: 'lista' }),
    order(shuffle ? 'Quitar el aleatorio' : 'Activar el aleatorio', 'shuffle', 'shuffle', { keys: 'S', words: 'mezclar shuffle orden' }),
    order(repeat === 'off' ? 'Repetir la cola' : repeat === 'all' ? 'Repetir esta canción' : 'Dejar de repetir', 'repeat', 'repeat', { keys: 'R', words: 'bucle loop repetición' }),
    order(muted ? 'Volver a oír' : 'Silenciar', muted ? 'volume-2' : 'volume-x', 'mute', { keys: 'M', words: 'mute volumen sonido' }),
    order('Salida de audio', 'speaker', 'output', { words: 'altavoces auriculares cascos dispositivo bluetooth' }),
    ...(track ? [15, 30, 60].map(minutes => order(`Parar la música en ${minutes} minutos`, 'clock', 'sleep', { values: [minutes], words: 'temporizador dormir apagar' })) : []),
    song && order('Parar al acabar la canción', 'clock', 'sleep', { values: ['track'], words: 'temporizador dormir apagar' }),
    sleeping && order('Quitar el temporizador', 'clock', 'sleep', { values: [null], words: 'dormir apagar cancelar' }),
    editable && order('Nueva playlist', 'plus', 'create', { keys: 'Ctrl + N', words: 'crear lista', usual: true }),
    editable && order('Nueva carpeta', 'folder-plus', 'folder', { words: 'crear' }),
    editable && order('Importar una playlist', 'download', 'import', { words: 'spotify youtube enlace csv', usual: true }),
    editable && order('Escanear un código QR', 'maximize', 'scan', { words: 'cámara leer playlist' }),
    editable && order('Añadir archivos de música', 'file-plus', 'files', { keys: 'Ctrl + O', words: 'mp3 abrir ordenador importar', usual: true }),
    editable && order('Añadir una carpeta de música', 'folder', 'musicFolder', { words: 'mp3 abrir ordenador importar disco' }),
    ...deskTabs.map(({ id, label, icon }, at) => order(`Ir a ${label}`, icon, 'tab', { values: [id], keys: `Ctrl + ${at + 1}`, words: tabKeys[id] })),
    ...sections.map(([id, icon, title, words]) => order(title, icon, 'section', { values: [id], words })),
    order('Historial', 'clock', 'history', { words: 'escuchadas recientes' }),
    order('Emisoras de radio', 'radio', 'stations', { words: 'fm directo' }),
    ...(editable ? themes.map(([id, icon, title, words, also]) => order(title, icon, 'theme', { values: [id], also, words: 'cambiar color ' + words })) : []),
    editable && order(privately ? 'Salir de la sesión privada' : 'Sesión privada', 'lock', 'private', { words: 'incógnito sin rastro historial' }),
    order(folded ? 'Desplegar la biblioteca' : 'Plegar la biblioteca', 'sidebar', 'fold', { keys: 'Ctrl + B', words: 'barra lateral ocultar mostrar' }),
    order('Pantalla completa', 'maximize', 'fullScreen', { keys: 'F11', words: 'ventana' }),
    order('Actualizar Inicio', 'refresh-cw', 'refresh', { keys: 'F5', words: 'recargar' }),
    order('Atajos de teclado', 'command', 'shortcuts', { keys: 'F1', words: 'teclas ayuda', usual: true }),
    ...settings.map(([id, icon, title, words, keys]) => order(title, icon, 'settings', { values: [id], words: 'ajustes ' + words, ...(keys ? { keys } : null) })),
  ].filter(Boolean));
}
