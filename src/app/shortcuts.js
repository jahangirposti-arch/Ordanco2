import { tabs } from './tabList.js';

/** The keys that move the app from anywhere on a computer, as they are written in Ajustes. */
export const shortcutList = Object.freeze([
  { keys: 'Espacio', does: 'Reproducir o pausar' },
  { keys: 'Ctrl + →', does: 'Canción siguiente' },
  { keys: 'Ctrl + ←', does: 'Canción anterior' },
  { keys: 'Mayús + →', does: 'Avanzar 10 segundos' },
  { keys: 'Mayús + ←', does: 'Retroceder 10 segundos' },
  { keys: 'Ctrl + ↑ / ↓', does: 'Subir o bajar el volumen' },
  { keys: 'M', does: 'Silenciar' },
  { keys: 'L', does: 'Letra' },
  { keys: 'Q', does: 'Cola' },
  { keys: 'F', does: 'Añadir a favoritos' },
  { keys: 'Ctrl + F', does: 'Buscar' },
  { keys: 'Ctrl + 1 … 4', does: 'Cambiar de sección' },
  { keys: 'F5', does: 'Actualizar Inicio' },
  { keys: 'Esc', does: 'Volver atrás' },
  { keys: 'F11', does: 'Pantalla completa' },
]);

const held = { ArrowRight: 'next', ArrowLeft: 'previous', ArrowUp: 'louder', ArrowDown: 'quieter', KeyF: 'search', KeyK: 'search', KeyR: 'refresh' };
const alone = { KeyM: 'mute', KeyL: 'lyrics', KeyQ: 'queue', KeyF: 'favorite' };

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
  if (ctrlKey || metaKey) {
    if (shiftKey) return null;
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(code);
    if (digit) return tabs[digit[1] - 1] ? { type: 'tab', tab: tabs[digit[1] - 1].id } : null;
    // While writing, the arrows go from word to word.
    if (writing && code.startsWith('Arrow')) return null;
    const type = held[code];
    return type && !(repeat && type !== 'louder' && type !== 'quieter') ? { type } : null;
  }
  if (writing) return null;
  if (shiftKey) return code === 'ArrowRight' ? { type: 'forward' } : code === 'ArrowLeft' ? { type: 'back' } : null;
  if (repeat) return null;
  if (code === 'Space') return pressing ? null : { type: 'toggle' };
  return alone[code] ? { type: alone[code] } : null;
}
