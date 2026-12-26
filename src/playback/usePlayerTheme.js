import { artworkTone } from '../components/Artwork.js';
import { useFolioTheme } from '../theme/appearance.js';
import { useDarkTheme } from '../theme/OnDark.js';
import { usePictureTheme } from '../theme/pictureTone.js';

/**
 * The player takes the colours of the cover, always dark, as the pages of albums and playlists do. A station keeps the
 * app's own dark colours; with solid surfaces or the ambient background off, it follows the app's theme.
 */
export function usePlayerTheme(track) {
  const { ambient, solidSurfaces } = useFolioTheme();
  const own = ambient !== false && !solidSurfaces;
  const dark = useDarkTheme(own);
  const coloured = own && Boolean(track) && track.kind !== 'station';
  const { theme } = usePictureTheme({ enabled: coloured, ...(coloured ? artworkTone(track) : { urls: [] }), keep: true });
  return coloured ? theme : dark;
}
