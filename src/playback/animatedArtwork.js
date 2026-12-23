import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

/**
 * Animated artwork on the iOS 26 Lock Screen and in Now Playing (modules/folio-now-playing): a seamless loop made
 * from the cover, encoded natively only when the system shows it. Elsewhere, and in Expo Go, this does nothing.
 * @type {{ supportsAnimatedArtwork: boolean, setAnimatedArtwork: (id: string, url: string) => Promise<boolean>, clearAnimatedArtwork: () => void } | null}
 */
const nowPlaying = Platform.OS === 'ios' ? requireOptionalNativeModule('FolioNowPlaying') : null;
export const supportsAnimatedArtwork = Boolean(nowPlaying?.supportsAnimatedArtwork);

/** The largest cover the catalog offers for a track, as an https URL. */
export function lockScreenArtworkUrl(track) {
  const candidates = [...(track?.artworkLargeUrls ?? []).slice().reverse(), track?.artworkUrl, ...(track?.artworkUrls ?? [])];
  return candidates.find(url => typeof url === 'string' && url.startsWith('https://')) ?? null;
}

/** Shows the animated cover of `track` on the Lock Screen, replacing the previous one; clears it for a live stream. */
export function showAnimatedArtwork(track) {
  if (!supportsAnimatedArtwork) return;
  const url = !track?.live && lockScreenArtworkUrl(track);
  if (!url) {
    nowPlaying.clearAnimatedArtwork();
    return;
  }
  nowPlaying.setAnimatedArtwork(String(track.id), url).catch(() => {});
}

export function clearAnimatedArtwork() {
  if (supportsAnimatedArtwork) nowPlaying.clearAnimatedArtwork();
}
