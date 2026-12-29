import { useCallback, useMemo } from 'react';
import { Image } from 'expo-image';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFolioTheme } from './context.js';
import { pictureColors, rgbOf, tonedPalette, topLight } from './coverTone.js';
import { stylesFor } from './styles.js';

async function toneOf(urls) {
  for (const url of urls) {
    const hash = await Image.generateThumbhashAsync(url).catch(() => null);
    const { main: rgb, second } = pictureColors(hash);
    if (rgb) return { rgb, second, light: topLight(hash) };
  }
  return null;
}

/** How the colour of a picture is asked for: once, and then it is known for a while. */
function toneQuery(urls) {
  return { queryKey: ['picture-tone', urls.join('|')], staleTime: Infinity, gcTime: 30 * 60_000, retry: false,
    networkMode: /** @type {'always'} */ ('always'), queryFn: () => toneOf(urls) };
}

/** Has the colour of a picture ready for the page that is about to open with it: a cover asks as the finger goes down. */
export function useWarmTone() {
  const client = useQueryClient();
  return useCallback(({ urls }) => { if (urls.length) client.prefetchQuery(toneQuery(urls)); }, [client]);
}

/** The colour of a picture alone, as `[r, g, b]` from 0 to 1, or null while there is none. The one before stays until it is known. */
export function usePictureTone({ enabled, urls, fallback }) {
  const key = urls.join('|');
  const tone = useQuery({ ...toneQuery(urls), enabled: enabled && Boolean(key), placeholderData: keepPreviousData });
  const rgb = key ? tone.data?.rgb : undefined;
  const settled = !key || !tone.isPending;
  return useMemo(() => (!enabled ? null : rgb ?? (fallback && settled ? rgbOf(fallback) : null)), [enabled, fallback, rgb, settled]);
}

/**
 * The theme in the colours of a picture: the first of `urls` that loads, else `fallback` (#RRGGBB). Until it is known the
 * theme is the plain dark one, never a colour that is not the picture's. `ready` tells when the colour is known, and the theme's `pictureLight` how light the top of the picture is, from 0 to 1, and `pictureColors` its one or two colours. `keep` holds the previous picture's colours meanwhile, so that a new song does not flash.
 * @param {{ enabled: boolean, urls: string[], fallback?: string, keep?: boolean }} picture
 */
export function usePictureTheme({ enabled, urls, fallback, keep = false }) {
  const theme = useFolioTheme();
  const key = urls.join('|');
  const tone = useQuery({ ...toneQuery(urls), enabled: enabled && Boolean(key), placeholderData: keep ? keepPreviousData : undefined });
  const ready = !key || !tone.isPending;
  // Without a picture there is nothing to wait for, and what was kept belongs to the previous one.
  const known = key ? tone.data : undefined;
  const rgb = known?.rgb ?? null;
  const second = known?.second ?? null;
  const pictureLight = known?.light ?? .5;
  const toned = useMemo(() => {
    if (!enabled) return theme;
    const main = rgb ?? (fallback && ready ? rgbOf(fallback) : null);
    const color = tonedPalette(main);
    return { ...theme, scheme: 'dark', color, styles: stylesFor(color), pictureLight, pictureColors: main && { main, second } };
  }, [enabled, fallback, pictureLight, ready, rgb, second, theme]);
  return { theme: toned, ready };
}
