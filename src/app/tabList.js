/** The sections of the app, in the order they are shown. */
export const tabs = [
  { id: 'discover', label: 'Inicio', icon: 'home', symbol: 'home' },
  { id: 'library', label: 'Biblioteca', icon: 'layers', symbol: 'albums' },
  { id: 'profile', label: 'Perfil', icon: 'user', symbol: 'person-circle' },
  { id: 'search', label: 'Buscar', icon: 'search', symbol: 'search' },
];

const [home, library, profile, search] = tabs;
/**
 * The same ones along the side of the window of a computer. There what one looks for is written over the page (DeskStrip), so Buscar
 * is only what there is to explore, and the library comes last, over all that it holds.
 */
export const deskTabs = [home, { ...search, label: 'Explorar', icon: 'compass', symbol: 'compass' }, profile, library];
