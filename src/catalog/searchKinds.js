/** What Buscar looks for, and what its field says while it is empty. */
export const searchKinds = Object.freeze([
  { id: 'songs', label: 'Canciones', placeholder: 'Canciones, artistas o géneros' },
  { id: 'albums', label: 'Álbumes', placeholder: 'Álbum o artista' },
  { id: 'artists', label: 'Artistas', placeholder: 'Artista o grupo' },
  { id: 'playlists', label: 'Playlists', placeholder: 'Nombre de la playlist' },
  { id: 'radio', label: 'Radio', placeholder: 'Emisora de radio' },
]);

/** @param {string} id */
export const searchKind = id => searchKinds.find(item => item.id === id) ?? searchKinds[0];
