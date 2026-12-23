/** What dragging a song to one side can do: chosen in Ajustes › Gestos, one for each side. */
export const swipeActions = Object.freeze([
  { id: 'queue', title: 'Añadir a la cola', icon: 'list', label: 'Cola' },
  { id: 'next', title: 'Reproducir a continuación', icon: 'corner-down-right', label: 'Siguiente' },
  { id: 'favorite', title: 'Añadir o quitar de favoritos', icon: 'heart', label: 'Favorita' },
  { id: 'playlist', title: 'Añadir a una playlist', icon: 'plus-circle', label: 'Playlist' },
  { id: 'none', title: 'Nada', icon: 'slash', label: '' },
]);

/** @param {unknown} id */
export function isSwipeAction(id) {
  return swipeActions.some(action => action.id === id);
}

/** The action of a side, or null when that side does nothing. @param {string | undefined} id */
export function swipeActionFor(id) {
  return swipeActions.find(action => action.id === id && action.id !== 'none') ?? null;
}
