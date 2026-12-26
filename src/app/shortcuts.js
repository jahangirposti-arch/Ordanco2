import { deskTabs } from './tabList.js';

/**
 * What the keyboard and the mouse do on a computer, as it is written in its sheet (F1) and in Ajustes.
 * @type {readonly { title: string, list: readonly { keys: string, does: string }[] }[]}
 */
export const shortcutGroups = Object.freeze([
  { title: 'Música', list: [
    { keys: 'Espacio', does: 'Reproducir o pausar' },
    { keys: 'Ctrl + →', does: 'Canción siguiente' },
    { keys: 'Ctrl + ←', does: 'Canción anterior' },
    { keys: 'Mayús + →', does: 'Avanzar 10 segundos' },
    { keys: 'Mayús + ←', does: 'Retroceder 10 segundos' },
    { keys: 'Ctrl + ↑ / ↓', does: 'Subir o bajar el volumen' },
    { keys: 'M', does: 'Silenciar' },
    { keys: 'F', does: 'Añadir a favoritos lo que suena' },
    { keys: 'S', does: 'Aleatorio' },
    { keys: 'R', does: 'Repetir' },
  ] },
  { title: 'Ventana', list: [
    { keys: 'Ctrl + K / F', does: 'Buscar o dar una orden' },
    { keys: 'Ctrl + 1 … 4', does: 'Cambiar de sección' },
    { keys: 'Alt + ← / →', does: 'Página anterior o siguiente' },
    { keys: 'L', does: 'Letra' },
    { keys: 'Q', does: 'Cola' },
    { keys: 'Ctrl + B', does: 'Plegar la biblioteca' },
    { keys: 'Ctrl + Mayús + D', does: 'Disco flotante' },
    { keys: 'Ctrl + Mayús + S', does: 'Modo sala' },
    { keys: 'Ctrl + ,', does: 'Ajustes' },
    { keys: 'F11', does: 'Pantalla completa' },
    { keys: 'F5', does: 'Actualizar Inicio' },
    { keys: 'F1', does: 'Ver estos atajos' },
    { keys: 'Esc', does: 'Volver atrás' },
  ] },
  { title: 'Canciones', list: [
    { keys: 'Clic derecho', does: 'Opciones' },
    { keys: 'Clic con la rueda', does: 'Añadir a la cola, o lo que elijas en Ajustes' },
    { keys: 'Ctrl + clic', does: 'Elegir varias, de una en una' },
    { keys: 'Mayús + clic', does: 'Elegir desde la última hasta esta' },
    { keys: 'Ctrl + A', does: 'Elegirlas todas' },
    { keys: '↑ / ↓', does: 'Ir de una a otra' },
    { keys: 'Intro', does: 'Reproducir la canción señalada' },
    { keys: 'Supr', does: 'Quitar de la playlist las elegidas' },
    { keys: 'Arrastrar', does: 'Llevarlas a una playlist, a favoritos o a la cola' },
  ] },
  { title: 'Biblioteca', list: [
    { keys: 'Ctrl + N', does: 'Nueva playlist' },
    { keys: 'Ctrl + O', does: 'Añadir archivos de música' },
    { keys: 'Ctrl + V', does: 'Abrir el enlace copiado' },
    { keys: 'Ctrl + Z', does: 'Deshacer lo último' },
  ] },
]);

/** With Ctrl. The first ones also answer while something is being written. */
const held = { ArrowRight: 'next', ArrowLeft: 'previous', ArrowUp: 'louder', ArrowDown: 'quieter', KeyF: 'search', KeyK: 'commands', KeyR: 'refresh', KeyB: 'fold', KeyN: 'create',
  KeyO: 'files', Comma: 'settings' };
const heldInPage = { KeyA: 'all', KeyZ: 'undo' };
const heldWithShift = { KeyD: 'disc', KeyS: 'room' };
const alone = { KeyM: 'mute', KeyL: 'lyrics', KeyQ: 'queue', KeyF: 'favorite', KeyS: 'shuffle', KeyR: 'repeat', Delete: 'remove' };

/**
 * What a key asks for, or null. `writing` is whether something is being written, and `pressing` whether a button has the
 * keyboard, which the space bar then presses.
 * @param {{ code: string, key?: string, ctrlKey?: boolean, metaKey?: boolean, altKey?: boolean, shiftKey?: boolean, repeat?: boolean }} event
 * @param {{ writing?: boolean, pressing?: boolean }} [state]
 * @returns {{ type: string, tab?: string } | null}
 */
export function shortcutOf({ code, ctrlKey, metaKey, altKey, shiftKey, repeat }, { writing = false, pressing = false } = {}) {
  if (altKey) return null;
  if (code === 'F5') return { type: 'refresh' };
  if (code === 'F1') return repeat ? null : { type: 'shortcuts' };
  if (ctrlKey || metaKey) {
    if (shiftKey) return heldWithShift[code] && !repeat ? { type: heldWithShift[code] } : null;
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(code);
    if (digit) return deskTabs[digit[1] - 1] ? { type: 'tab', tab: deskTabs[digit[1] - 1].id } : null;
    // While writing, the arrows go from word to word, and what is chosen or undone is the text.
    if (writing && (code.startsWith('Arrow') || heldInPage[code])) return null;
    const type = held[code] ?? heldInPage[code];
    return type && !(repeat && type !== 'louder' && type !== 'quieter') ? { type } : null;
  }
  if (writing) return null;
  if (shiftKey) return code === 'ArrowRight' ? { type: 'forward' } : code === 'ArrowLeft' ? { type: 'back' } : null;
  if (repeat) return null;
  if (code === 'Space') return pressing ? null : { type: 'toggle' };
  return alone[code] ? { type: alone[code] } : null;
}
