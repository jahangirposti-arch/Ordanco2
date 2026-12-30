import { useMemo } from 'react';
import { useFolioTheme } from '../theme/context.js';
import { playTone } from '../theme/coverTone.js';
import { usePictureTheme } from '../theme/pictureTone.js';

const noPicture = { urls: [], fallback: undefined };

/**
 * The colour of Reproducir on the page of a playlist, an album or an artist: the one the page takes from its picture, or that of `picture`
 * where the page keeps the colours of the app (tablets, solid surfaces). Whoever asks for more contrast has it in the ink of the theme.
 * @param {{ urls: string[], fallback?: string }} [picture]
 */
export function usePlayTone(picture) {
  const { color, highContrast, pictureColors: around } = useFolioTheme();
  const { theme } = usePictureTheme({ enabled: Boolean(picture) && !around, ...(picture ?? noPicture) });
  const pictureColors = highContrast ? null : around ?? theme.pictureColors;
  return useMemo(() => playTone(pictureColors, color), [color, pictureColors]);
}
